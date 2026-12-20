/* The board log under the Ecosystem (SPEC.md Board log): the newest lines of the last BOARD_LOG_DAYS days, and the
   whole history behind a toggle. Lines come from deriveGame; nothing here is stored. */
import {
  BOARD_LOG_DAYS,
  recentLog,
  type BoardLogKind,
} from "../../game/index.ts";
import { relativeDay } from "../shared/clock.ts";
import { escapeHtml } from "../shared/format.ts";
import { icon } from "../shared/icons.ts";
import { viewState } from "../shared/state.ts";
import { currentGame } from "./game.ts";

/** lines the feed shows before "Full history" */
const FEED_LINES = 5;
const ROW_CLASS: Readonly<Record<BoardLogKind, string>> = {
  good: "good",
  warning: "warn",
  loss: "bad",
  hint: "hint",
};

export function boardLogFeed(): string {
  const game = currentGame();
  if (!game?.log.length) return "";
  const full = !!viewState.expanded["board-log"];
  const lines = (
    full ? game.log : recentLog(game.log, game.today).slice(-FEED_LINES)
  )
    .slice()
    .reverse();
  const rows = lines
    .map(
      (line) =>
        `<li class="${ROW_CLASS[line.kind]}" data-what="${line.what}"><span class="num">${escapeHtml(relativeDay(line.date))}</span><span>${escapeHtml(line.text)}</span></li>`,
    )
    .join("");
  return `<section class="card pad blog${full ? " full" : ""}" aria-label="Board log"><h3 class="blog-h">Log</h3>
    ${rows ? `<ol class="lbk" data-keep-scroll="log">${rows}</ol>` : `<p class="empty">Nothing in the last ${String(BOARD_LOG_DAYS)} days.</p>`}
    <button class="disc" data-act="exp" data-val="board-log" aria-expanded="${String(full)}">${icon(full ? "chevD" : "chevR", 16)}${full ? "Recent only" : `Full history (${String(game.log.length)})`}</button></section>`;
}
