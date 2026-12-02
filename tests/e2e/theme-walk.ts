/* Theme walk: opens the board on the synthetic fixture once per installed theme and mode at phone width and fails when
   a theme does not show as its file says (paper color), overflows sideways, leaves text unreadable on its card, draws
   daily and weekly sessions alike, throws, or skips its ring-close celebration (a stamp alone under reduced motion).
   The Ecosystem and Garden are switched off: they are 3D scenes no theme touches, and slow to draw headless.
   Also drives the theme picker in Settings. Screenshots and a one-page contact sheet land in .artifacts/theme-walk/.
   Run after `pnpm build`: node tests/e2e/theme-walk.ts. Exit 0 pass, 1 fail. */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import { createStaticServer } from '../../models/shared/tools/static-server.ts';
import { INSTALLED_THEMES, type InstalledTheme } from '../../src/packages/themes/index.ts';
import { contrastRatio } from '../../src/packages/themes/schema.ts';
import { board } from './fixture.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, '.artifacts', 'theme-walk');
const MODES = ['light', 'dark'] as const;
type Mode = (typeof MODES)[number];
const server = createStaticServer(ROOT);
setTimeout(() => { console.error('theme-walk: FAIL, timed out after 240s'); process.exit(1); }, 240000).unref();

const failures: string[] = [];
const hex = (rgb: string): string | null => {
  const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(rgb);
  if (!m || m[4] === '0') return null;
  return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
};

async function open(browser: Browser, base: string, theme: InstalledTheme, mode: Mode, reducedMotion: boolean, errors: string[]): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 400, height: 860 }, reducedMotion: reducedMotion ? 'reduce' : 'no-preference', colorScheme: mode });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|net::ERR/.test(m.text())) errors.push(`console: ${m.text()}`); });
  await page.addInitScript({ content: `window.MOCK = ${JSON.stringify(board)}; try { localStorage.setItem('lb-theme-id', ${JSON.stringify(theme.id)}); localStorage.setItem('lb-theme', ${JSON.stringify(mode)}); localStorage.setItem('lb-ui', '{"eco":false,"garden":false}'); } catch (e) {}` });
  await page.addInitScript({ path: path.join(ROOT, 'dist/fake-db.js') });
  await page.goto(`${base}/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.wr.now', { timeout: 10000 });
  return page;
}

/** What the page shows, read in the browser: paper color, sideways overflow, text against its nearest painted background. */
const inspect = (page: Page): Promise<{ themeId: string; paper: string; overflow: number; texts: { what: string; color: string; ground: string }[]; daily: string; weekly: string; mark: string }> => page.evaluate(() => {
  const root = document.documentElement;
  const ground = (el: Element | null): string => {
    for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && !/, 0\)$|transparent/.test(c)) return c; }
    return getComputedStyle(root).getPropertyValue('--bg');
  };
  const texts = ['.task .ttl', '.wmsg', '.wr.now .wn', '.sec-t .lb', '.rt-tile b'].flatMap((what) => { const el = document.querySelector(what); return el ? [{ what, color: getComputedStyle(el).color, ground: ground(el) }] : []; });
  const probe = document.createElement('i');
  probe.style.color = 'var(--bg)';
  root.append(probe);
  const paper = getComputedStyle(probe).color;
  probe.remove();
  return {
    themeId: root.dataset['themeId'] ?? '', paper, overflow: root.scrollWidth - innerWidth, texts,
    daily: document.querySelector('.pips.dly path')?.getAttribute('d') ?? '', weekly: document.querySelector('.pips.wk path')?.getAttribute('d') ?? '',
    mark: document.querySelector('.wr.now .wc svg')?.innerHTML ?? '',
  };
});

/** Finishes today's tasks until the ring closes, then reports which celebration pieces are on the ring card. */
async function closeRing(page: Page): Promise<{ closed: boolean; stamp: boolean; burst: boolean }> {
  if (await page.$('[data-act="ring-tasks"][aria-expanded="false"]')) await page.click('[data-act="ring-tasks"]');
  for (let i = 0; i < 10 && !(await page.$('.wr.now.full')); i++) {
    const tick = await page.$('.rt-body [data-bucket="urgent"] .task:not(.done) .tick');
    if (!tick) break;
    await tick.click();
    await page.waitForTimeout(350);
  }
  await page.waitForTimeout(120);
  return { closed: !!(await page.$('.wr.now.full')), stamp: !!(await page.$('.card.rings .fx-stamp')), burst: !!(await page.$('.card.rings .fx-burst')) };
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  const browser = await chromium.launch(process.env['CHROMIUM_PATH'] ? { executablePath: process.env['CHROMIUM_PATH'] } : {});
  const shots: { theme: InstalledTheme; mode: Mode; png: Buffer }[] = [], marks = new Map<string, string>();
  try {
    for (const theme of INSTALLED_THEMES) {
      for (const mode of MODES) {
        const errors: string[] = [], at = `${theme.id} ${mode}`, page = await open(browser, base, theme, mode, false, errors);
        const seen = await inspect(page), paper = theme.swatch[mode][0] ?? '';
        if (seen.themeId !== theme.id) failures.push(`${at}: the page shows theme "${seen.themeId}"`);
        if (hex(seen.paper) !== paper.toLowerCase()) failures.push(`${at}: paper is ${seen.paper}, the theme file says ${paper}`);
        if (seen.overflow > 0) failures.push(`${at}: the page scrolls sideways by ${String(seen.overflow)}px at 400px wide`);
        for (const t of seen.texts) {
          const fg = hex(t.color), bg = hex(t.ground);
          const ratio = fg && bg ? contrastRatio(fg, bg) : null;
          if (ratio != null && ratio < 3) failures.push(`${at}: ${t.what} is ${ratio.toFixed(2)}:1 on its background (${String(fg)} on ${String(bg)}), needs 3:1`);
        }
        if (!seen.mark) failures.push(`${at}: today has no progress mark`);
        if (seen.daily && seen.daily === seen.weekly) failures.push(`${at}: daily and weekly sessions draw the same mark`);
        marks.set(theme.slots.progress, seen.mark);
        shots.push({ theme, mode, png: await page.screenshot() });
        if (mode === 'light') {
          const party = await closeRing(page);
          if (!party.closed) failures.push(`${at}: could not close today's ring`);
          else if (theme.slots.celebration === 'stamp' ? !party.stamp : !party.burst) failures.push(`${at}: closing the ring played no ${theme.slots.celebration} celebration`);
        }
        failures.push(...errors.map((e) => `${at}: ${e}`));
        await page.context().close();
      }
      const calmErrors: string[] = [], calm = await open(browser, base, theme, 'light', true, calmErrors), party = await closeRing(calm);
      if (!party.stamp || party.burst) failures.push(`${theme.id}: under reduced motion the ring close must show the stamp alone (stamp ${String(party.stamp)}, burst ${String(party.burst)})`);
      await calm.context().close();
    }
    if (new Set(marks.values()).size !== marks.size) failures.push('two different progress marks draw the same picture');

    const pickErrors: string[] = [], first = INSTALLED_THEMES[0], other = INSTALLED_THEMES[1];
    if (first && other) {
      const page = await open(browser, base, first, 'light', false, pickErrors);
      await page.click('#displayBtn');
      for (const theme of INSTALLED_THEMES) {
        await page.click(`[data-act="set-theme"][data-val="${theme.id}"]`);
        await page.waitForTimeout(150);
        const cut = await page.evaluate(() => {
          const menu = document.querySelector('#sheet form') ?? document.querySelector('#sheet');
          const names = [...document.querySelectorAll<HTMLElement>('.th-list button')].filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent.trim());
          return menu && menu.scrollWidth > menu.clientWidth ? [...names, 'Settings scrolls sideways'] : names;
        });
        if (cut.length) failures.push(`theme picker in ${theme.id}: cut off: ${cut.join(', ')}`);
      }
      await page.click(`[data-act="set-theme"][data-val="${other.id}"]`);
      await page.waitForTimeout(200);
      const picked = await page.evaluate(() => [document.documentElement.dataset['themeId'], localStorage.getItem('lb-theme-id'), document.querySelector('[data-act="set-theme"][aria-pressed="true"]')?.getAttribute('data-val')]);
      if (picked.some((v) => v !== other.id)) failures.push(`theme picker: picking ${other.id} left the page on ${picked.join(', ')}`);
      await page.click('[data-act="set-density"][data-val="compact"]');
      if ((await page.evaluate(() => document.documentElement.dataset['density'])) !== 'compact') failures.push('density: picking Compact did not set it');
      failures.push(...pickErrors.map((e) => `theme picker: ${e}`));
      await page.context().close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  for (const s of shots) writeFileSync(path.join(OUT, `${s.theme.id}-${s.mode}.png`), s.png);
  const cells = shots.map((s) => `<figure><img alt="${s.theme.name}, ${s.mode}" src="data:image/png;base64,${s.png.toString('base64')}"><figcaption>${s.theme.name} · ${s.mode}</figcaption></figure>`).join('');
  writeFileSync(path.join(OUT, 'index.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Theme walk</title><style>body{margin:0;padding:16px;font:14px system-ui;background:#1c1c1c;color:#eee}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}figure{margin:0}img{width:100%;display:block;border-radius:8px}figcaption{padding:6px 2px}</style><h1>Theme walk: every installed theme, light and dark, on the synthetic fixture</h1><main>${cells}</main>`);
  if (failures.length) { console.error(`theme-walk: FAIL\n  ${failures.join('\n  ')}`); process.exit(1); }
  console.log(`theme-walk: PASS (${String(INSTALLED_THEMES.length)} themes x ${String(MODES.length)} modes; contact sheet .artifacts/theme-walk/index.html)`);
}

main().catch((e: unknown) => { console.error('theme-walk: FAIL', e); process.exit(1); });
