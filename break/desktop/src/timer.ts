/* The break timer's decisions, with no Electron and no clock of its own: every call takes `now` (ms since epoch)
   and returns the effects the shell must carry out. Each break type (settings.ts) has its own countdown; when two
   come due together the longer break wins, and a break that ends resets every type no longer than it. */
import type { BreakSettings, BreakType } from "./settings.ts";

export type EndReason =
  "done" | "skip" | "postpone" | "escape" | "away" | "skip-page" | "done-page";

export type Effect =
  | { kind: "start"; type: BreakType }
  | { kind: "end"; reason: EndReason; type: BreakType }
  /** once a second during a break: whole seconds left, and seconds until Skip unlocks (0 = unlocked, null = never) */
  | { kind: "tick"; secondsLeft: number; skipInSeconds: number | null };

export type Status =
  /** `next`: the type whose break comes first */
  | { kind: "work"; minutesLeft: number; next: BreakType }
  | { kind: "break"; type: BreakType }
  | { kind: "paused" }
  | { kind: "away" };

export type AwayOutcome =
  /** away long enough to count as a break: full work period again */
  | { kind: "resetWork" }
  /** short absence: push the next break out by the time away */
  | { kind: "resume"; shiftByMs: number }
  /** was on a break overlay: the break is over */
  | { kind: "endBreak" };

/** Gap between 1 s ticks above which the process must have been suspended. */
export const SUSPEND_GAP_MS = 5_000;
/** Absence during an overlay break that ends it (the user already rested; never make them wait). */
export const MIN_AWAY_ENDS_BREAK_MS = 30_000;

export function afterAway(
  awayMs: number,
  breakMs: number,
  onBreak: boolean,
): AwayOutcome {
  if (onBreak)
    return awayMs >= MIN_AWAY_ENDS_BREAK_MS
      ? { kind: "endBreak" }
      : { kind: "resume", shiftByMs: awayMs };
  return awayMs >= breakMs
    ? { kind: "resetWork" }
    : { kind: "resume", shiftByMs: awayMs };
}

const MINUTE = 60_000;
const breakMs = (t: BreakType): number => t.breakMinutes * MINUTE;

interface Countdown {
  /** when this type's next break is due */
  next: number;
  postponesLeft: number;
  /** the work length `next` was counted with: a type whose length changes starts a full work period with it */
  workMinutes: number;
}

export class BreakTimer {
  /** one per break type, by id; kept in step with the settings on every call */
  private readonly countdowns = new Map<string, Countdown>();
  /** the type on a break now */
  current: BreakType | null = null;
  breakEnds: number | null = null;
  breakStarted = 0;
  pausedUntil: number | null = null;
  /** set while asleep or locked: no break may start until the machine is back */
  awaySince: number | null = null;
  lastTick: number;

  constructor(
    private readonly settings: () => BreakSettings,
    now: number,
  ) {
    this.lastTick = now;
    this.resetWork(now);
  }

  private get types(): BreakType[] {
    return this.settings().types;
  }

  /** The countdown of `t`; a type added since the last call, or whose work length changed, starts a full work
      period now. */
  private countdown(t: BreakType, now: number): Countdown {
    const c = this.countdowns.get(t.id);
    if (c?.workMinutes === t.workMinutes) return c;
    return this.resetType(t, now);
  }

  /** Drops the countdowns of removed types. */
  private prune(): void {
    for (const id of this.countdowns.keys())
      if (!this.types.some((t) => t.id === id)) this.countdowns.delete(id);
  }

  get onBreak(): boolean {
    return this.breakEnds !== null;
  }

  /** When `t`'s next break is due (ms). */
  nextOf(t: BreakType, now: number): number {
    return this.countdown(t, now).next;
  }

  postponesLeft(t: BreakType, now: number): number {
    return this.countdown(t, now).postponesLeft;
  }

  /** A full work period again for one type. */
  resetType(t: BreakType, now: number): Countdown {
    const c = {
      next: now + t.workMinutes * MINUTE,
      postponesLeft: t.maxPostpones,
      workMinutes: t.workMinutes,
    };
    this.countdowns.set(t.id, c);
    return c;
  }

  /** A full work period again for every type. */
  resetWork(now: number): void {
    this.countdowns.clear();
    for (const t of this.types) this.resetType(t, now);
  }

  /** Reset timer and Start: also lift a pause or a stop. */
  reset(now: number): void {
    this.pausedUntil = null;
    this.resetWork(now);
  }

  pause(now: number, ms: number): void {
    // a board that hasn't caught up with a Stop may still send its Pause
    if (this.stopped) return;
    this.pausedUntil = now + ms;
  }

  /** A pause with no end: only `reset` lifts it. */
  stop(): void {
    this.pausedUntil = Infinity;
  }

  get stopped(): boolean {
    return this.pausedUntil === Infinity;
  }

  /** The machine went away (sleep, lock, user switch). Overlapping signals keep the earliest time. */
  leave(now: number): void {
    this.awaySince ??= now;
  }

  /** The machine is back, or the tick loop noticed a suspend: decide what the time away means, type by type. */
  returned(now: number, from?: number): Effect[] {
    const since = this.awaySince ?? from;
    if (since === undefined) return [];
    this.awaySince = null;
    this.lastTick = now;
    const away = now - since;
    // every type first: time away as long as a type's break counts as that break, whatever was on screen
    for (const t of this.types) {
      const outcome = afterAway(away, breakMs(t), false);
      if (outcome.kind === "resetWork") this.resetType(t, now);
      else this.countdown(t, now).next += away;
    }
    if (this.breakEnds !== null && this.current) {
      const outcome = afterAway(away, breakMs(this.current), true);
      if (outcome.kind === "endBreak") return this.end("away", now);
      this.breakEnds += away;
    }
    return [];
  }

  /** Seconds until Skip unlocks on the break now: 0 = unlocked, null = this type is never skipped. */
  skipIn(now: number): number | null {
    const skip = this.current?.skip ?? 0;
    if (skip === "never") return null;
    return Math.max(
      0,
      Math.ceil((skip * 1000 - (now - this.breakStarted)) / 1000),
    );
  }

  /** Call once a second. `idleSeconds`: time since the last keyboard or mouse input. */
  tick(now: number, idleSeconds: number): Effect[] {
    const effects: Effect[] = [];
    this.prune();
    if (now - this.lastTick > SUSPEND_GAP_MS)
      effects.push(...this.returned(now, this.awaySince ?? this.lastTick));
    this.lastTick = now;
    if (this.awaySince !== null) return effects;
    if (this.breakEnds !== null) {
      const left = this.breakEnds - now;
      if (left <= 0) return [...effects, ...this.end("done", now)];
      return [
        ...effects,
        {
          kind: "tick",
          secondsLeft: Math.ceil(left / 1000),
          skipInSeconds: this.skipIn(now),
        },
      ];
    }
    if (this.pausedUntil !== null) {
      if (now < this.pausedUntil) return effects;
      this.pausedUntil = null;
      this.resetWork(now);
    }
    // Away from the keyboard for a break's length counts as that break.
    for (const t of this.types)
      if (idleSeconds * 1000 >= breakMs(t)) this.resetType(t, now);
    const due = this.types.filter((t) => now >= this.nextOf(t, now));
    const longest = due.reduce<BreakType | null>(
      (a, t) => (a && a.breakMinutes >= t.breakMinutes ? a : t),
      null,
    );
    if (longest) effects.push(...this.startBreak(now, longest.id));
    return effects;
  }

  /** Starts a break of the type `id` (default: the first type, as Break now does). */
  startBreak(now: number, id?: string): Effect[] {
    if (this.breakEnds !== null) return [];
    const type = this.types.find((t) => t.id === id) ?? this.types[0];
    if (!type) return [];
    this.current = type;
    this.breakStarted = now;
    this.breakEnds = now + breakMs(type);
    return [
      { kind: "start", type },
      {
        kind: "tick",
        secondsLeft: Math.ceil(breakMs(type) / 1000),
        skipInSeconds: this.skipIn(now),
      },
    ];
  }

  /** Ends the break now; it counts for its own type and every type no longer than it. */
  end(reason: EndReason, now: number): Effect[] {
    const type = this.current;
    if (this.breakEnds === null || !type) return [];
    this.breakEnds = null;
    this.current = null;
    if (reason !== "postpone")
      for (const t of this.types)
        if (t.id === type.id || t.breakMinutes <= type.breakMinutes)
          this.resetType(t, now);
    return [{ kind: "end", reason, type }];
  }

  /** Skip from the bar or the page: refused while Skip is still locked, and always for a type that is never skipped. */
  skip(reason: "skip" | "skip-page" | "done-page", now: number): Effect[] {
    if (this.skipIn(now) !== 0) return [];
    return this.end(reason, now);
  }

  /** "N more min": ends this break and brings it back after its postponeMinutes, using up one postpone. Any other
      type due before then waits for it, so the person isn't covered again in the meantime. */
  postpone(now: number): Effect[] {
    const type = this.current;
    // a stopped timer never brings a postponed break back
    if (!type || this.breakEnds === null || this.stopped) return [];
    const c = this.countdown(type, now);
    if (c.postponesLeft <= 0) return [];
    const effects = this.end("postpone", now);
    c.postponesLeft -= 1;
    c.next = now + type.postponeMinutes * MINUTE;
    for (const t of this.types) {
      const other = this.countdown(t, now);
      if (other !== c && other.next < c.next) other.next = c.next;
    }
    return effects;
  }

  status(now: number): Status {
    if (this.breakEnds !== null && this.current)
      return { kind: "break", type: this.current };
    if (this.awaySince !== null) return { kind: "away" };
    if (this.pausedUntil !== null && now < this.pausedUntil)
      return { kind: "paused" };
    const [first, ...rest] = this.types;
    if (!first) return { kind: "paused" };
    const next = rest.reduce(
      (a, t) => (this.nextOf(t, now) < this.nextOf(a, now) ? t : a),
      first,
    );
    return {
      kind: "work",
      minutesLeft: Math.max(
        0,
        Math.ceil((this.nextOf(next, now) - now) / MINUTE),
      ),
      next,
    };
  }
}
