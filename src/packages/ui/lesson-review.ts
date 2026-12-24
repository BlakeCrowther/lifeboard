/* Reviewing a typed Recall answer: the page compares it with the stored answer and only hints. The owner decides
   (Got it or Again), optionally after asking Claude to explain it. Pure: the prompt Claude gets and how its reply is read. */
/* Loaded on demand, so it imports nothing the page's own bundle shares: a shared import makes esbuild emit an
   unhashed shared chunk that collides with another (LESSONS.md, 2026-12-02). */

export type ReviewChoice = "advance" | "again";

/** A typed answer waiting for the owner's call. */
export interface ReviewState {
  rung: { prompt: string; answer?: unknown };
  typed: string;
  /** the page's own comparison with the stored answer; a hint, never the verdict */
  matches: boolean;
  /** whether this view has Claude to ask */
  canAsk: boolean;
  /** the page's sample capability, kept once the probe finds it */
  sample: ReviewSample | null;
  asking: boolean;
  error: string;
  claude: Review | null;
}

export const FEEDBACK_MAX = 600;

export interface ReviewCard {
  prompt: string;
  /** the stored answer; accepted alternatives are separated by `|` */
  answer: string;
  typed: string;
}

/** `voice` is the board's voice line (voiceSuffix), appended last. */
export const reviewPrompt = (card: ReviewCard, voice = ""): string =>
  `You review one flashcard answer on a personal life dashboard.
Card: ${JSON.stringify(card.prompt)}
Stored answer (accepted answers are separated by "|"): ${JSON.stringify(card.answer)}
The person typed: ${JSON.stringify(card.typed)}
Decide whether the answer is right in substance. A typo, a missing accent or a different but correct wording still counts as right: say so, and point out the typo or accent. If it is wrong, say what is wrong. Never add facts the card does not support.
Write two or three plain sentences in English that make it stick: what was right, what to fix, and one tip to remember it. Keep any words from another language as they are.
Reply with JSON only: {"feedback": string, "suggest": "got_it" | "again"}${voice}`;

export interface Review {
  feedback: string;
  /** Claude's suggestion, or null when its reply gave none we can read */
  suggest: ReviewChoice | null;
}

/** Claude's reply as a review; null when it has no feedback text. */
export function readReview(raw: unknown): Review | null {
  const o =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;
  const feedback =
    typeof o?.["feedback"] === "string"
      ? o["feedback"].trim().slice(0, FEEDBACK_MAX)
      : "";
  if (!feedback) return null;
  const suggest = o?.["suggest"];
  return {
    feedback,
    suggest:
      suggest === "got_it" ? "advance" : suggest === "again" ? "again" : null,
  };
}

/** The slice of the page's `sample` capability the review needs. */
export interface ReviewSample {
  json(prompt: string, options: { modelTier?: string }): Promise<unknown>;
}

/** Asks Claude about one typed answer at `modelTier`; throws when the reply has no usable feedback. */
export async function askAboutAnswer(
  sample: ReviewSample,
  card: ReviewCard,
  voice: string,
  modelTier: string,
): Promise<Review> {
  const review = readReview(
    await sample.json(reviewPrompt(card, voice), { modelTier }),
  );
  if (!review) throw new Error("bad reply");
  return review;
}

/** The card body while an answer is under review. `esc` escapes text for HTML; `note` is the card's own note, already HTML.
    The button Claude suggested is highlighted, else the one the page's comparison points to. */
export function reviewHtml(
  rv: ReviewState,
  esc: (s: string) => string,
  note: string,
): string {
  const pick: ReviewChoice =
      rv.claude?.suggest ?? (rv.matches ? "advance" : "again"),
    button = (c: ReviewChoice, label: string): string =>
      `<button class="btn${c === pick ? " primary" : ""}" data-act="les-decide" data-val="${c}">${label}</button>`,
    stored = String(rv.rung.answer).split("|").map(esc).join(" / "),
    hint = rv.claude
      ? ""
      : `<p class="les-n">${rv.matches ? "Matches" : "Differs from"} the stored answer.</p>`,
    ask =
      rv.canAsk && !rv.claude
        ? `<button class="btn" data-act="les-ask"${rv.asking ? " disabled" : ""}>${rv.asking ? "Asking Claude…" : "Ask Claude"}</button>`
        : "";
  return `<p class="les-p">${esc(rv.rung.prompt)}</p><p class="les-n">You wrote: <b>${esc(rv.typed)}</b></p><p class="les-n">Stored answer: <b>${stored}</b></p>${hint}${rv.claude ? `<p class="les-fb" role="status">${esc(rv.claude.feedback)}</p>` : ""}${rv.error ? `<p class="les-fb bad" role="alert">${esc(rv.error)}</p>` : ""}${note}<div class="les-acts">${button("advance", "Got it")}${button("again", "Again")}${ask}</div>`;
}
