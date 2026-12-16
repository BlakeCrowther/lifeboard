// Lifeboard Today: the next task on a card in the board's theme, the rest of today's tasks below, and what is at stake
// tonight. Its data.json comes from the board (checks/game_status and today's committed tasks): see the widget-setup skill.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const hourOf = (now, zone) => +formatOf("en-US", { timeZone: zone, hour: "numeric", hourCycle: "h23" }).format(new Date(now));

// The board's theme. `pnpm widgets <theme>` rewrites this block from themes/<id>/theme.md.
// theme:start
const THEME = {"id":"ember","name":"Ember","ground":{"light":"#FFFCF6","dark":"#32302D"},"ink":{"light":"#16130D","dark":"#F3EFE9"},"muted":{"light":"#6B6152","dark":"#B5B0A8"},"accent":{"light":"#B33F02","dark":"#FFA774"},"accent2":{"light":"#E0A526","dark":"#F0C04A"},"card":{"light":"#C44A04","dark":"#893404"},"onCard":{"light":"#FFFFFF","dark":"#FFFFFF"},"warn":{"light":"#C47D00","dark":"#FFB84D"},"empty":{"light":"#16130D40","dark":"#F3EFE940"},"daily":{"d":[["M",0.5,0],["C",0.5,0,0.063,0.45,0.063,0.65],["C",0.063,0.843,0.258,1,0.5,1],["C",0.742,1,0.938,0.843,0.938,0.65],["C",0.938,0.45,0.5,0,0.5,0],["Z"]],"aspect":1.25,"fill":{"light":"#4F8FB3","dark":"#4F8FB3"},"deep":{"light":"#1F5F8A","dark":"#8CC3E6"}},"weekly":{"d":[["M",0.5,0],["L",1,0.25],["L",1,0.75],["L",0.5,1],["L",0,0.75],["L",0,0.25],["Z"]],"aspect":1.25,"fill":{"light":"#E9A93A","dark":"#E9A93A"},"deep":{"light":"#D48A12","dark":"#D48A12"}}};
// theme:end
const GROUND = THEME.ground, INK = THEME.ink, GRAY = THEME.muted, ACCENT = THEME.accent, CARD = THEME.card, LABEL = THEME.onCard;
const LEFT = { maxWidth: "infinity", frameAlign: "leading", textAlign: "leading" };
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const ICONS = ["plant", "pill", "coins", "ticket", "cat", "diamond", "house", "heart", "briefcase", "book-open", "barbell", "users", "gift", "car", "fork-knife", "music-note", "star", "envelope", "phone", "wrench"];
const text = v => (typeof v === "string" ? v.trim() : "");
const item = x => ({ title: text(x && x.title), note: text(x && x.note), icon: ICONS.includes(x && x.icon) ? x.icon : "circle" });

// What is at stake, worded for the hour: the egg needs `more` tasks before the day ends.
const stakes = (s, now, zone) => {
  const more = Math.max(0, s.target - s.done.length), h = hourOf(now, zone);
  if (!more) return { more, words: "Ring full · egg safe", warn: false };
  const egg = s.egg ? s.egg + " egg" : "egg";
  if (!s.eggAtRisk) return { more, words: more + " more to fill the ring", warn: false };
  return { more, warn: true, words: h >= s.lastChanceAt ? "Last chance · " + more + " more" : h >= s.warnAt ? more + " more or lose the " + egg : more + " more for the " + egg };
};
const isToday = (s, ctx) => s.day !== "" && dayOf(s.day, ctx.timeZone) === dayOf(ctx.now, ctx.timeZone);

const link = (s, kid) => (s.board ? Link(s.board, kid) : kid);
// an open task has an empty ring, a done one a check. 1 size in a row: z
const row = (s, x, done, h, z, note) => link(s, HStack({ spacing: 10, height: h, ...LEFT },
  Icon(done ? "check-circle" : "circle", { font: 17, style: done ? "fill" : undefined, color: done ? GRAY : ACCENT, label: done ? "Done" : "Open" }),
  VStack({ align: "leading", spacing: 2, ...LEFT },
    t(x.title, z, "semibold", { lineLimit: note && x.note ? 1 : h < 44 ? 1 : 2, color: done ? GRAY : INK, ...LEFT, privacy: true }),
    note && x.note ? t(x.note, z, "regular", { color: GRAY, ...LEFT }) : null)));

// the stakes line on the card: short in small and medium, whole in large
const foot = (s, ctx, big) => {
  const st = stakes(s, ctx.now, ctx.timeZone);
  return HStack({ spacing: 4, ...LEFT }, Icon("egg", { font: 17, style: st.warn ? "fill" : undefined, color: LABEL, label: st.warn ? "Egg at risk" : "Egg" }),
    Text(big ? st.words : st.more ? st.more + " more" : "Safe", { font: 15, weight: "semibold", color: LABEL, lineLimit: 1 }));
};
// the card: next up, then the stakes at its foot
const card = (s, ctx, x, o) => link(s, VStack({ align: "leading", spacing: 4, padding: 12, background: CARD, cornerRadius: "concentric", ...FULL, ...o.box },
  o.label === false ? null : Text("Next up", { font: 15, weight: "semibold", color: LABEL }),
  Text(x.title, { font: o.z, weight: "bold", color: LABEL, lineLimit: o.lines, minScale: 0.75, ...LEFT, privacy: true }),
  Spacer({ minLength: 0 }),
  foot(s, ctx, o.big)));

// no data, a new day with no run yet, or all done: a calm card in the same place
const calm = (ctx, head, words, icon) => VStack({ align: "leading", spacing: 6, ...FULL, padding: 4 },
  Icon(icon, { font: ctx.family === "small" ? 28 : 34, style: "duotone", color: ACCENT, fill: THEME.accent2, label: head }),
  Spacer({ minLength: 0 }),
  t(head, ctx.family === "small" ? 17 : 20, "bold", LEFT),
  t(words, 15, "regular", { color: GRAY, lineLimit: 2, ...LEFT }));

widget = {
  layout: 2,
  initialState: { at: 0, day: "", target: 0, egg: "", eggAtRisk: false, hungry: 0, warnAt: 18, lastChanceAt: 21, board: "", tasks: [], done: [] },
  refreshMinutes: 60,
  async load(ctx) {
    const d = storage.get("data", null), s = ctx.state, at = d && typeof d.at === "string" ? Date.parse(d.at) : NaN;
    s.at = isNaN(at) ? 0 : at;
    s.day = d && typeof d.day === "string" ? d.day : "";
    s.target = d && Number.isFinite(d.target) ? d.target : 0;
    s.egg = d ? text(d.egg) : "";
    s.eggAtRisk = !!(d && d.eggAtRisk);
    s.hungry = d && Number.isFinite(d.hungry) ? d.hungry : 0;
    s.warnAt = d && Number.isFinite(d.warnAt) ? d.warnAt : 18;
    s.lastChanceAt = d && Number.isFinite(d.lastChanceAt) ? d.lastChanceAt : 21;
    s.board = d && /^https:\/\//.test(text(d.board)) ? text(d.board) : "";
    s.tasks = (d && Array.isArray(d.tasks) ? d.tasks : []).map(item).filter(x => x.title).slice(0, 20);
    s.done = (d && Array.isArray(d.done) ? d.done : []).map(item).filter(x => x.title).slice(0, 20);
  },
  // the dusk warnings and the new day, by the iPhone's clock
  timeline(ctx) {
    const d = new Date(ctx.now), at = (day, h) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, h).getTime() + 1000;
    return [at(0, ctx.state.warnAt), at(0, ctx.state.lastChanceAt), at(1, 0), at(1, ctx.state.warnAt), at(2, 0)].filter(x => x > ctx.now).map(x => ({ at: x, state: {} }));
  },
  relevantNow(ctx) {
    const s = ctx.state;
    return isToday(s, ctx) && s.tasks.length > 0 && hourOf(ctx.now, ctx.timeZone) >= s.warnAt && stakes(s, ctx.now, ctx.timeZone).more > 0;
  },
  render(ctx) {
    const s = ctx.state, f = ctx.family, H = ctx.height, root = { containerBackground: GROUND, tint: ACCENT, color: INK, lineGap: 3, ...FULL };
    if (!s.at) return VStack(root, calm(ctx, "No list yet", "Your board fills this soon.", "list-checks"));
    if (!isToday(s, ctx)) return VStack(root, calm(ctx, "New day", "Open your board to plan it.", "sun-horizon"));
    if (!s.tasks.length) return VStack(root, calm(ctx, s.done.length ? "All done" : "Clear day", s.done.length ? "Rest easy tonight." : "Add a task on your board.", "check-circle"));
    const [next, ...rest] = s.tasks, all = [...s.tasks.map(x => [x, false]), ...s.done.map(x => [x, true])];
    const old = ctx.now - s.at > 2 * 60 * 60000, age = Text({ date: s.at, style: "relative", font: 15, color: LABEL, lineLimit: 1 });
    if (f === "small") {
      // all card: 1 task fills a page, the next one first, then the rest on the page buttons
      const one = ([x, done]) => VStack({ align: "leading", spacing: 2, height: H - 68, ...LEFT, frameAlign: "topLeading" },
        Text(x.title, { font: 17, weight: "bold", color: LABEL, lineLimit: 3, ...LEFT, privacy: true }),
        Spacer({ minLength: 0 }), old ? age : done ? Text("Done", { font: 15, weight: "semibold", color: LABEL }) : foot(s, ctx, false));
      return VStack({ ...root, containerBackground: CARD, color: LABEL, tint: LABEL, padding: { horizontal: 4, bottom: 4 } }, List({ id: "today", spacing: 0 },
        Header({ height: 32 }, Text(s.tasks.length + " left", { font: 15, weight: "semibold", color: LABEL, lineLimit: 1, minScale: 0.9, ...LEFT })), all.map(one)));
    }
    const after = [...rest.map(x => [x, false]), ...s.done.map(x => [x, true])];
    if (f === "medium") {
      const h = (H - 64) / 2;
      return HStack({ ...root, spacing: 16, padding: 4 },
        card(s, ctx, next, { z: 20, lines: 3, label: false, box: { width: 150, maxWidth: 150, margin: { leading: -4, vertical: -4 } } }),
        VStack({ spacing: 0, ...FULL }, List({ id: "rest", spacing: 0 }, after.map(([x, done]) => row(s, x, done, h, 13, false)))));
    }
    const xl = f === "extraLarge", n = xl ? 8 : 6, rh = xl ? 44 : 34, ch = H - 40 - 12 - 32 - n * rh;
    return VStack({ ...root, spacing: 12, padding: 4 },
      card(s, ctx, next, { big: true, label: xl, z: xl ? 28 : 20, lines: xl ? 3 : 1, box: { height: ch, maxHeight: ch, spacing: 2, padding: { horizontal: 12, vertical: 10 }, margin: { horizontal: -4, top: -4 } } }),
      List({ id: "rest", spacing: 0 }, Header({ height: 32 }, t(rest.length ? "Then " + rest.length + " more" : "Last one today", 17, "semibold", { minScale: 0.9, ...LEFT }),
        old ? Text({ date: s.at, style: "relative", font: 15, color: GRAY, lineLimit: 1, fixedSize: true }) : null),
        after.map(([x, done]) => row(s, x, done, rh, 15, false))));
  },
  lockScreen: {
    circular: ctx => {
      const s = ctx.state, ok = s.at && isToday(s, ctx) && s.target > 0, done = ok ? Math.min(s.done.length, s.target) : 0;
      return Gauge({ value: done, min: 0, max: ok ? s.target : 1, valueLabel: ok ? String(s.tasks.length) : "–", label: "Left", style: "circularCapacity" });
    },
    rectangular: ctx => {
      const s = ctx.state, ok = s.at && isToday(s, ctx);
      if (!ok || !s.tasks.length) return VStack({ align: "leading", spacing: 0, ...LEFT }, Text("Today", { font: 15, weight: "semibold" }), Text(ok ? "All done" : "Open your board", { font: 15, lineLimit: 1, color: "secondary" }));
      const st = stakes(s, ctx.now, ctx.timeZone);
      return VStack({ align: "leading", spacing: 0, ...LEFT },
        Text(s.tasks[0].title, { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.7, privacy: true }),
        Text(st.words, { font: 15, lineLimit: 1, minScale: 0.6, color: "secondary" }),
        Progress({ value: Math.min(s.done.length, s.target), total: Math.max(1, s.target) }));
    },
    inline: ctx => {
      const s = ctx.state, ok = s.at && isToday(s, ctx);
      if (!ok) return Text("Lifeboard: new day");
      const more = Math.max(0, s.target - s.done.length);
      return Text(!s.tasks.length ? "All tasks done" : more && s.eggAtRisk ? more + " more · egg at risk" : s.tasks.length + " tasks left today", { lineLimit: 1, minScale: 0.6 });
    },
  },
};
