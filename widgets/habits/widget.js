// Lifeboard Habits: this week's sessions of each habit (today's, for a daily habit), drawn as the theme's session marks.
// Filled mark = a session; dashed mark = a floor slot not met yet; a deep mark past the target = a bonus session.
// Its data.json comes from the board (habits and habit_sessions): see the widget-setup skill.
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
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);

// The board's theme. `pnpm widgets <theme>` rewrites this block from themes/<id>/theme.md.
// theme:start
const THEME = {"id":"ember","name":"Ember","ground":{"light":"#FFFCF6","dark":"#32302D"},"ink":{"light":"#16130D","dark":"#F3EFE9"},"muted":{"light":"#6B6152","dark":"#B5B0A8"},"accent":{"light":"#B33F02","dark":"#FFA774"},"accent2":{"light":"#E0A526","dark":"#F0C04A"},"card":{"light":"#C44A04","dark":"#893404"},"onCard":{"light":"#FFFFFF","dark":"#FFFFFF"},"warn":{"light":"#C47D00","dark":"#FFB84D"},"empty":{"light":"#16130D40","dark":"#F3EFE940"},"daily":{"d":[["M",0.5,0],["C",0.5,0,0.063,0.45,0.063,0.65],["C",0.063,0.843,0.258,1,0.5,1],["C",0.742,1,0.938,0.843,0.938,0.65],["C",0.938,0.45,0.5,0,0.5,0],["Z"]],"aspect":1.25,"fill":{"light":"#4F8FB3","dark":"#4F8FB3"},"deep":{"light":"#1F5F8A","dark":"#8CC3E6"}},"weekly":{"d":[["M",0.5,0],["L",1,0.25],["L",1,0.75],["L",0.5,1],["L",0,0.75],["L",0,0.25],["Z"]],"aspect":1.25,"fill":{"light":"#E9A93A","dark":"#E9A93A"},"deep":{"light":"#D48A12","dark":"#D48A12"}},"flourish":{"w":240,"h":240,"right":0,"top":0,"layers":[{"d":[["M",1,0],["L",1,0.886],["C",0.511,0.886,0.114,0.489,0.114,0],["Z"]],"tone":"accent2","opacity":0.08,"fill":true},{"d":[["M",1,0],["L",1,0.686],["C",0.621,0.686,0.314,0.379,0.314,0],["Z"]],"tone":"accent","opacity":0.07,"fill":true},{"d":[["M",1,0],["L",1,0.486],["C",0.732,0.486,0.514,0.268,0.514,0],["Z"]],"tone":"accent2","opacity":0.12,"fill":true},{"d":[["M",1,0],["L",1,0.286],["C",0.842,0.286,0.714,0.158,0.714,0],["Z"]],"tone":"accent","opacity":0.12,"fill":true}]},"header":{"mark":"spark","after":false},"iconStyle":"duotone","design":null};
// theme:end
const GROUND = THEME.ground, INK = THEME.ink, GRAY = THEME.muted, WARN = THEME.warn, EMPTY = THEME.empty;
const LEFT = { maxWidth: "infinity", frameAlign: "leading", textAlign: "leading" };
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
// 1 cell in a mark (THEME.daily or THEME.weekly): a session, a bonus, a floor slot still open (dashed) or an open slot (faint)
const cell = (kind, w, mark) => {
  const h = Math.round(w * mark.aspect);
  if (kind === "done" || kind === "bonus") return Path({ d: mark.d, width: w, height: h, fill: kind === "bonus" ? mark.deep : mark.fill });
  return Path({ d: mark.d, width: w, height: h, stroke: kind === "floor" ? WARN : EMPTY, lineWidth: 1.5, dash: kind === "floor" ? [2.5, 2] : undefined });
};
const cells = (x, w) => {
  const n = Math.max(x.target, x.done), mark = x.daily ? THEME.daily : THEME.weekly;
  return HStack({ spacing: Math.round(w / 4) }, Array.from({ length: n }, (_, i) => cell(i < x.done ? (i < x.target ? "done" : "bonus") : i < x.floor ? "floor" : "open", w, mark)));
};
// The theme's look beyond color (THEME, from pnpm widgets): its corner flourish, its section headers, its icon style.
// flourish: the board's faint corner shapes at scale k, in a slot of sw x sh pt that holds nothing else. The shapes are
// placed as on the board from the corner of their container, bx right of and by above the slot's top right, and may run
// past the slot into that corner, never under words.
const flourish = (sw, sh, k, bx, by, onCard) => {
  const f = THEME.flourish;
  if (!f) return null;
  const w = f.w * k, h = f.h * k, left = sw + bx - f.right * k - w, top = f.top * k - by, tone = n => (onCard && n === "ink" ? THEME.onCard : THEME[n]);
  const fit = d => d.map(([c, ...v]) => [c, ...v.map((n, i) => (i % 2 ? (top + n * h) / sh : (left + n * w) / sw))]);
  return ZStack({ width: sw, height: sh }, f.layers.map(l => Path({ d: fit(l.d), width: sw, height: sh, opacity: l.opacity,
    ...(l.fill ? { fill: tone(l.tone) } : { stroke: tone(l.tone), lineWidth: Math.max(0.75, l.lineWidth * k), lineCap: l.lineCap }) })));
};
const MARKS = {
  spark: () => Capsule({ width: 14, height: 4, fill: THEME.accent }),
  leaf: () => Path({ d: [["M", 0, 1], ["Q", 0, 0, 1, 0], ["Q", 1, 1, 0, 1], ["Z"]], width: 9, height: 9, fill: THEME.accent, rotation: -12 }),
  play: () => Path({ d: [["M", 0, 0], ["L", 1, 0.5], ["L", 0, 1], ["Z"]], width: 8, height: 10, fill: THEME.accent }),
  sign: () => Path({ d: [["M", 0, 0], ["L", 0.65, 0], ["L", 1, 0.5], ["L", 0.65, 1], ["L", 0, 1], ["Z"]], width: 14, height: 10, fill: THEME.accent }),
  dot: () => RoundedRectangle({ width: 7, height: 7, radius: 1, fill: THEME.accent2 }),
  rule: () => Rectangle({ height: 1, maxWidth: "infinity", fill: THEME.empty }),
};
// a list header with the mark the board puts beside its section headers, before or after the words; bare: no mark
const head = (words, font, bare) => {
  const h = THEME.header, mark = h.mark && !bare ? MARKS[h.mark]() : null;
  return HStack({ spacing: 6, maxWidth: "infinity", frameAlign: "leading" }, h.after ? null : mark,
    Text(words, { font, weight: "semibold", color: THEME.ink, lineLimit: 1, minScale: 0.75, layoutPriority: 1 }), h.after ? mark : null);
};
const iconLook = (color, fill) => ({ color, ...(THEME.iconStyle ? { style: THEME.iconStyle } : {}), ...(THEME.iconStyle === "duotone" ? { fill } : {}) });
const DESIGN = THEME.design ? { design: THEME.design } : {};
const say = x => x.done + " of " + x.target;
// the week so far: live (this week's data, not yet past its end), sessions counted toward targets, and the targets
const tally = (s, ctx) => ({
  live: !!s.at && dayOf(ctx.now, ctx.timeZone) <= dayOf(s.weekEnd, ctx.timeZone),
  done: s.habits.reduce((a, x) => a + Math.min(x.done, x.target), 0), goal: s.habits.reduce((a, x) => a + x.target, 0),
});
const link = (s, kid) => (s.board ? Link(s.board, kid) : kid);

// a habit row. two: name and count over the cells (small, medium); else 1 line
const row = (s, x, h, two, tap = true) => (tap ? link : (_, k) => k)(s, two
  ? VStack({ align: "leading", spacing: 4, height: h, ...LEFT },
      t(x.name, 13, "semibold", LEFT),
      HStack({ spacing: 6, ...LEFT }, cells(x, 12), t(say(x), 13, "regular", { color: GRAY, fixedSize: true })))
  : HStack({ spacing: 10, height: h, ...LEFT },
      t(x.name, 15, "semibold", LEFT), cells(x, 15), t(say(x), 15, "regular", { color: GRAY, width: 46, textAlign: "trailing", frameAlign: "trailing" })));

const calm = (ctx, head, words) => VStack({ align: "leading", spacing: 6, ...FULL, padding: 4 },
  HStack({ spacing: 6 }, cell("done", 20, THEME.weekly), cell("floor", 20, THEME.weekly), cell("open", 20, THEME.weekly)),
  Spacer({ minLength: 0 }),
  t(head, ctx.family === "small" ? 17 : 20, "bold", LEFT),
  t(words, 15, "regular", { color: GRAY, lineLimit: 2, ...LEFT }));

widget = {
  layout: 2,
  initialState: { at: 0, weekStart: "", weekEnd: "", board: "", habits: [] },
  refreshMinutes: 60,
  async load(ctx) {
    const d = storage.get("data", null), s = ctx.state, at = d && typeof d.at === "string" ? Date.parse(d.at) : NaN, num = v => (Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
    s.at = isNaN(at) ? 0 : at;
    s.weekStart = d && typeof d.weekStart === "string" ? d.weekStart : "";
    s.weekEnd = d && typeof d.weekEnd === "string" ? d.weekEnd : "";
    s.board = d && typeof d.board === "string" && /^https:\/\//.test(d.board) ? d.board : "";
    s.habits = (d && Array.isArray(d.habits) ? d.habits : []).filter(x => x && typeof x.name === "string" && x.name.trim())
      .map(x => { const target = Math.min(Math.max(1, num(x.target)), 7); return { name: x.name.trim(), daily: x.daily === true, done: Math.min(num(x.done), 9), target, floor: Math.min(num(x.floor), target) }; })
      .slice(0, 20);
  },
  // the new week, by the iPhone's clock
  timeline(ctx) {
    const d = new Date(ctx.now), at = n => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime() + 1000;
    return [1, 2, 3].map(n => ({ at: at(n), state: {} }));
  },
  render(ctx) {
    const s = ctx.state, f = ctx.family, H = ctx.height, root = { containerBackground: GROUND, tint: THEME.weekly.fill, color: INK, lineGap: 3, ...DESIGN, ...FULL };
    const { live, done, goal } = tally(s, ctx);
    if (!s.at) return VStack(root, calm(ctx, "No habits yet", "Your board fills this soon."));
    if (!live) return VStack(root, calm(ctx, "New week", "Every cell is open again."));
    if (!s.habits.length) return VStack(root, calm(ctx, "No habits", "Add one on the board."));
    const left = dayOf(s.weekEnd, ctx.timeZone) - dayOf(ctx.now, ctx.timeZone) + 1, old = ctx.now - s.at > 2 * 60 * 60000;
    // habits whose floor is still open come first
    const list = [...s.habits].sort((a, b) => (a.done >= a.floor) - (b.done >= b.floor));
    if (f === "small" || f === "medium") {
      const h = (H - 68) / 2;
      return VStack({ ...root, padding: { horizontal: 4, bottom: 4 } }, List({ id: "habits", spacing: 0 },
        Header({ height: 32 }, f === "small" ? t(done + " done", 15, "semibold", { minScale: 0.9, ...LEFT }) : head(count(done, "session") + " this week", 15)),
        list.map(x => row(s, x, h, f === "small", f !== "small"))));
    }
    const n = f === "extraLarge" ? 11 : 6, rh = Math.floor((H - 40 - 74 - 32) / n);
    return VStack({ ...root, padding: { horizontal: 4, bottom: 4, top: 4 } }, VStack({ spacing: 0, ...FULL },
      HStack({ align: "top", spacing: 8, height: 74, ...LEFT, frameAlign: "topLeading" }, VStack({ align: "leading", spacing: 2, ...LEFT },
        t("Habits this week", 15, "regular", { color: GRAY }),
        HStack({ spacing: 8, ...LEFT }, t(done + " of " + goal, 34, "bold", { accentable: true, contentTransition: "numericText", minScale: 0.7, layoutPriority: 1 }),
          old ? Text({ date: s.at, style: "relative", font: 15, color: GRAY, lineLimit: 1 }) : t(count(left, "day") + " left", 15, "regular", { color: GRAY }))),
        flourish(72, 74, 0.35, 20, 20, false)),
      List({ id: "habits", spacing: 0 }, Header({ height: 32 }, head(count(s.habits.length, "habit"), 17)),
        list.map(x => row(s, x, rh, false)))));
  },
  lockScreen: {
    circular: ctx => {
      const { live, done, goal } = tally(ctx.state, ctx), ok = live && goal > 0;
      return Gauge({ value: ok ? done : 0, min: 0, max: ok ? goal : 1, valueLabel: ok ? String(done) : "–", label: "Habits", style: "circularCapacity" });
    },
    rectangular: ctx => {
      const s = ctx.state, { live, done, goal } = tally(s, ctx);
      if (!live || !goal) return VStack({ align: "leading", spacing: 0, ...LEFT }, Text("Habits", { font: 15, weight: "semibold" }), Text("New week", { font: 15, color: "secondary" }));
      const open = s.habits.filter(x => x.done < x.floor).length;
      return VStack({ align: "leading", spacing: 0, ...LEFT },
        Text("Habits: " + done + " of " + goal, { font: 15, weight: "semibold", lineLimit: 1 }),
        Text(open ? count(open, "floor") + " still open" : "Every floor met", { font: 15, lineLimit: 1, minScale: 0.6, color: "secondary" }),
        Progress({ value: done, total: Math.max(1, goal) }));
    },
    inline: ctx => {
      const { live, done, goal } = tally(ctx.state, ctx);
      return Text(live && goal ? "Habits " + done + " of " + goal : "Habits: new week", { lineLimit: 1, minScale: 0.6 });
    },
  },
};
