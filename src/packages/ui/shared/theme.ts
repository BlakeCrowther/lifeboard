/* The board's theme (themes package), density and sound. A theme is picked per board (checks/ui_prefs.themeId) and
   remembered per device (localStorage `lb-theme-id`) so the page's first-paint script can apply it before the bundle
   loads. The stylesheet keys on root `data-*` slot attributes; this module sets them and everything CSS cannot:
   the theme's fonts, SVG filters, backdrop flourish, favicon, browser bar color, and the ring-close celebration. */
import { DEFAULT_THEME_ID, INSTALLED_THEMES, THEME_FILTERS, flourish, sessionMarkPath, slotAttributes, type InstalledTheme } from '../../themes/index.ts';
import { setIconStyle } from './icons.ts';

const root = document.documentElement;
const stored = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const remember = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* private mode: this visit only */ } };
const themeOf = (id: string | null | undefined): InstalledTheme => INSTALLED_THEMES.find((t) => t.id === id) ?? INSTALLED_THEMES.find((t) => t.id === DEFAULT_THEME_ID) ?? (INSTALLED_THEMES[0] as InstalledTheme);

let current = themeOf(stored('lb-theme-id'));
export const currentTheme = (): InstalledTheme => current;
export const installedThemes = (): readonly InstalledTheme[] => INSTALLED_THEMES;
/** True when the page is showing its dark palette (the Mode setting, else the device). */
export const darkNow = (): boolean => (root.dataset['theme'] ? root.dataset['theme'] === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);

function drawAppIcon(): void {
  const style = getComputedStyle(root), paper = style.getPropertyValue('--bg').trim(), text = style.getPropertyValue('--text').trim();
  if (!paper) return;
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) { m.removeAttribute('media'); m.content = paper; }
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), w = current.wordmark;
  if (!c) return;
  canvas.width = canvas.height = 64;
  c.fillStyle = paper;
  c.beginPath(); c.roundRect(0, 0, 64, 64, 14); c.fill();
  c.fillStyle = text;
  c.font = `${w.style === 'italic' ? 'italic ' : ''}${String(w.weight)} 40px ${w.family}`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(w.case === 'uppercase' ? 'LB' : 'lb', 32, 35, 56);
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.append(link); }
  link.href = canvas.toDataURL('image/png');
}
/** Redraws what follows the palette but lives outside CSS (favicon, browser bar): call after the theme or mode changes. */
export function refreshThemeChrome(): void {
  drawAppIcon();
  void document.fonts.ready.then(drawAppIcon);
}

/** Shows a theme (unknown ids fall back to the default) and remembers it on this device. */
export function applyTheme(id: string | null | undefined): void {
  current = themeOf(id);
  for (const [name, value] of Object.entries(slotAttributes(current))) root.dataset[name] = value;
  remember('lb-theme-id', current.id);
  let fonts = document.querySelector<HTMLLinkElement>('#themeFonts');
  if (current.fontsHref) {
    if (!fonts) { fonts = document.createElement('link'); fonts.rel = 'stylesheet'; fonts.id = 'themeFonts'; document.head.append(fonts); }
    if (fonts.getAttribute('href') !== current.fontsHref) fonts.href = current.fontsHref;
  } else fonts?.remove();
  if (!document.querySelector('#lbFx')) document.body.insertAdjacentHTML('beforeend', THEME_FILTERS);
  let backdrop = document.querySelector<HTMLElement>('#themeFlourish');
  if (!backdrop) { backdrop = document.createElement('div'); backdrop.id = 'themeFlourish'; backdrop.setAttribute('aria-hidden', 'true'); document.body.prepend(backdrop); }
  backdrop.innerHTML = flourish(current.slots.flourish);
  setIconStyle(current.icons.style);
  refreshThemeChrome();
}

export type Density = 'roomy' | 'compact';
export const density = (): Density => (root.dataset['density'] === 'compact' ? 'compact' : 'roomy');
export function setDensity(value: string): void {
  if (value === 'compact') root.dataset['density'] = 'compact'; else delete root.dataset['density'];
  remember('lb-density', density());
}

let sound = stored('lb-sound') === 'on';
export const soundOn = (): boolean => sound;
export function setSound(on: boolean): void {
  sound = on;
  remember('lb-sound', on ? 'on' : 'off');
}

/** Fills a voice template's {done}, {of} and {left}. */
export const voiceLine = (template: string, done: number, of: number): string => template.replaceAll('{done}', String(done)).replaceAll('{of}', String(of)).replaceAll('{left}', String(of - done));

let audio: AudioContext | null = null;
function chime(theme: InstalledTheme): void {
  if (!sound) return;
  try {
    audio ??= new AudioContext();
    const ac = audio;
    theme.sound.notes.forEach((frequency, i) => {
      const osc = ac.createOscillator(), gain = ac.createGain(), start = ac.currentTime + i * 0.11;
      osc.type = theme.sound.wave;
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.1, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      osc.connect(gain).connect(ac.destination);
      osc.start(start);
      osc.stop(start + 0.5);
    });
  } catch { /* no audio on this device */ }
}

/** True when closing the ring leaves a stamp on the ring card rather than a burst: the theme's choice, or reduced motion. */
export const ringCloseStamps = (): boolean => current.slots.celebration === 'stamp' || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The stamp's markup; the ring card carries it in its own HTML so a redraw keeps it. */
export const ringStamp = (done: number, of: number): string => `<span class="fx-stamp">${voiceLine(current.voice.stamp, done, of).replace(/[&<>]/g, '')}</span>`;

/** Plays the theme's ring-close celebration over the ring card, from today's ring: the chime, then either the stamp
    landing (already in the card, see `ringStamp`) or a burst of the theme's weekly marks. */
export function celebrateRingClose(): void {
  const card = document.querySelector<HTMLElement>('.card.rings'), day = card?.querySelector<HTMLElement>('.wr.now .wc');
  if (!card || !day) return;
  const theme = current, kind = theme.slots.celebration;
  chime(theme);
  card.querySelector('.fx-burst')?.remove();
  if (ringCloseStamps()) {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) card.querySelector('.fx-stamp')?.animate([{ transform: 'rotate(-6deg) scale(1.9)', opacity: 0 }, { transform: 'rotate(-6deg) scale(1)', opacity: 1 }], { duration: 150, easing: 'steps(3)' });
    return;
  }
  const c = card.getBoundingClientRect(), d = day.getBoundingClientRect(), ox = d.left - c.left + d.width / 2 - 7, oy = d.top - c.top + d.height / 2 - 9, R = Math.random;
  const burst = document.createElement('div');
  burst.className = 'fx-burst';
  card.append(burst);
  for (let i = 0; i < 18; i++) {
    burst.insertAdjacentHTML('beforeend', `<svg viewBox="2 2 16 20" aria-hidden="true"><path d="${sessionMarkPath(theme.slots.weekly)}"/></svg>`);
    const particle = burst.lastElementChild;
    if (!particle) continue;
    let frames: Keyframe[];
    const timing: KeyframeAnimationOptions = { duration: 1100, easing: theme.ease, fill: 'both' };
    if (kind === 'fall') {
      const x = R() * c.width;
      frames = [{ transform: `translate(${String(x)}px,-14px) rotate(0deg)`, opacity: 0 }, { opacity: 1, offset: 0.12 }, { transform: `translate(${String(x + R() * 70 - 35)}px,${String(c.height * 0.9)}px) rotate(${String(R() * 540 - 270)}deg)`, opacity: 0 }];
      Object.assign(timing, { duration: 1500 + R() * 1200, delay: R() * 500, easing: 'ease-in' });
    } else if (kind === 'rise') {
      const x = ox + R() * 110 - 55;
      frames = [{ transform: `translate(${String(x)}px,${String(oy + 34)}px) scale(.4)`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translate(${String(x + R() * 40 - 20)}px,${String(oy - 80 - R() * 50)}px) scale(1.2)`, opacity: 0 }];
      Object.assign(timing, { duration: 1400 + R() * 800, delay: R() * 400, easing: 'ease-out' });
    } else if (kind === 'twinkle') {
      const at = `translate(${String(R() * (c.width - 16))}px,${String(R() * c.height * 0.8)}px)`;
      frames = [{ transform: at + ' scale(0)', opacity: 0 }, { transform: at + ' scale(1.4)', opacity: 1 }, { transform: at + ' scale(0)', opacity: 0 }];
      Object.assign(timing, { duration: 900, delay: R() * 900, easing: 'ease-in-out' });
    } else {
      const angle = R() * 6.283, reach = 40 + R() * 85;
      frames = [{ transform: `translate(${String(ox)}px,${String(oy)}px) scale(.3)`, opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: `translate(${String(ox + Math.cos(angle) * reach)}px,${String(oy + Math.sin(angle) * reach)}px) rotate(${String(R() * 360)}deg) scale(1)`, opacity: 0 }];
    }
    particle.animate(frames, timing);
  }
  setTimeout(() => { burst.remove(); }, 3400);
}
