/* Keyboard for every role="tablist" on the board (ARIA tabs): Left and Right, or Up and Down where the list stands
   as a column (the side menus on wide screens), plus Home and End select a neighbouring tab. Only the selected tab is
   a Tab stop (the views render tabindex="-1" on the rest). Selecting re-renders the view, so focus follows the new tab
   by its list's aria-label, which must be unique on the page. */
const ACROSS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
};
const DOWN: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1 };

export function moveAlongTabs(e: KeyboardEvent): void {
  const edge = e.key === "Home" || e.key === "End";
  if (!(e.key in ACROSS || e.key in DOWN || edge)) return;
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const tab = (e.target as HTMLElement | null)?.closest<HTMLElement>(
      '[role="tab"]',
    ),
    list = tab?.closest<HTMLElement>('[role="tablist"]');
  if (!tab || !list) return;
  const step =
    getComputedStyle(list).flexDirection === "column"
      ? DOWN[e.key]
      : ACROSS[e.key];
  if (!step && !edge) return;
  const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')],
    n = tabs.length,
    to =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? n - 1
          : (tabs.indexOf(tab) + (step ?? 0) + n) % n,
    next = tabs[to];
  if (!next || next === tab) return;
  e.preventDefault();
  next.click();
  if (next.isConnected) {
    next.focus();
    return;
  }
  const label = list.getAttribute("aria-label") ?? "";
  document
    .querySelector<HTMLElement>(
      `[role="tablist"][aria-label="${CSS.escape(label)}"] [role="tab"][aria-selected="true"]`,
    )
    ?.focus();
}
