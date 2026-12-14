/* The lists the Lists tab shows, the grocery aisle guess, and the wish list's cooling-off timer. Pure. */
import { addDays, daysBetween, type DateString } from "../dates/index.ts";
import { BUY_LIST_TAGS } from "../tasks/icons.ts";
import {
  GROCERY_AISLES,
  type BuyListItem,
  type Grocery,
  type GroceryAisle,
  type ShopLink,
} from "./board-model.ts";
import { escapeHtml, externalLink } from "./shared/format.ts";

export interface ListKind {
  key: string;
  title: string;
  icon: string;
  /** what a finished item is called: Read, Watched… (list_items lists) */
  done?: string;
  /** the author field's label */
  by?: string;
  /** placeholder of a notes field on the add sheet; unset = no notes field (list_items lists) */
  notes?: string;
  /** a line under the list's tabs saying what it is for */
  intro?: string;
}
/** The list_key of the pantry: ingredients on hand to use up soon. */
export const PANTRY_KEY = "pantry";
/* list_items keep the original app's list_key values */
const BASE_LISTS: readonly ListKind[] = [
  { key: "groceries", title: "Groceries", icon: "cart" },
  { key: "wish", title: "Wish list", icon: "star" },
  { key: "recipes", title: "Recipes", icon: "pot" },
  {
    key: PANTRY_KEY,
    title: "Pantry",
    icon: "leaf",
    done: "Used",
    notes: "Opened, in the fridge",
    intro:
      "Special ingredients on hand to use up soon. Recipes show which ones they use, and planning meals starts from these without being limited to them. Tick one when it's used.",
  },
  { key: "gifts", title: "Gifts", icon: "gift" },
  {
    key: "books",
    title: "Books",
    icon: "book",
    done: "Read",
    by: "Author",
    notes: "Recommended by…",
  },
  {
    key: "movies",
    title: "Movies",
    icon: "film",
    done: "Watched",
    notes: "Recommended by…",
  },
  {
    key: "shows",
    title: "Shows",
    icon: "tv",
    done: "Finished",
    notes: "Recommended by…",
  },
  { key: "halloween-costumes", title: "Costumes", icon: "spark", done: "Worn" },
];
/** The built-in lists, then one per other list_key the board has. */
export const listKindsFor = (listKeys: readonly string[]): ListKind[] => [
  ...BASE_LISTS,
  ...listKeys
    .filter((k) => !BASE_LISTS.some((l) => l.key === k))
    .map((k) => ({
      key: k,
      title: k.replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase()),
      icon: "list",
      done: "Done",
    })),
];

/* amounts, units and filler that say nothing about what the ingredient is */
const FILLER = new Set(
  "a an and of the half whole fresh can jar bag box bunch cup tbsp tsp g kg ml l oz lb pinch".split(
    " ",
  ),
);
const singular = (w: string): string =>
  w.length < 4
    ? w
    : w
        .replace(/ies$|ie$/, "y")
        .replace(/oes$/, "o")
        .replace(/([^s])s$/, "$1");
/** The words that name an ingredient, singular, without amounts, units or anything after a comma or bracket ("2 lemons, juiced" is [lemon]). */
const nameWords = (s: string): string[] =>
  (s.toLowerCase().split(/[,(]/)[0] ?? "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !FILLER.has(w) && !/\d/.test(w))
    .map(singular);
const within = (part: string[], whole: string[]): boolean =>
  part.every((w) => whole.includes(w));
/**
 * Whether the recipe's `ingredient` is the pantry `item`. Both must end in the same word (the thing itself), and one's
 * words must all be in the other's; a one-word ingredient matches only an item named just as broadly, so "milk" is
 * never "Coconut milk" and "rice vinegar" is never "Rice". Errs toward no match: a miss only adds an item to Groceries.
 */
export const pantryMatch = (ingredient: string, item: string): boolean =>
  wordsMatch(nameWords(ingredient), nameWords(item));
function wordsMatch(a: string[], b: string[]): boolean {
  if (!a.length || !b.length || a.at(-1) !== b.at(-1)) return false;
  return within(b, a) || (a.length > 1 && within(a, b));
}
/** A recipe's ingredients split by what the pantry already holds: `from` pairs each covered ingredient with the pantry item it uses. */
export function splitByPantry(
  ingredients: readonly string[],
  pantry: readonly string[],
): { from: { ingredient: string; item: string }[]; rest: string[] } {
  const from: { ingredient: string; item: string }[] = [],
    rest: string[] = [];
  const items = pantry.map((item) => ({ item, words: nameWords(item) }));
  for (const ingredient of ingredients) {
    const words = nameWords(ingredient);
    const item = items.find((p) => wordsMatch(words, p.words))?.item;
    if (item) from.push({ ingredient, item });
    else rest.push(ingredient);
  }
  return { from, rest };
}

const AISLE_GUESSES: readonly (readonly [RegExp, GroceryAisle])[] = [
  [
    /apple|banana|lemon|lime|avocado|onion|garlic|spinach|kale|tomato|pepper|berr|herb|cilantro|potato|carrot|lettuce|ginger|scallion/i,
    "Produce",
  ],
  [/milk|yogurt|cheese|butter|egg|cream/i, "Dairy"],
  [/chicken|beef|salmon|fish|shrimp|pork|turkey|tofu/i, "Meat & seafood"],
  [/bread|tortilla|bagel|bun/i, "Bakery"],
  [
    /rice|pasta|bean|oil|flour|sugar|sauce|spice|oat|cereal|coffee|tea|stock|broth|lentil|curry|coconut/i,
    "Pantry",
  ],
  [/frozen|ice cream/i, "Frozen"],
  [/water|juice|soda|beer|wine|kombucha/i, "Drinks"],
  [
    /soap|towel|detergent|sponge|trash bag|litter|dog food|cat food/i,
    "Household",
  ],
];
/** The aisle a grocery name probably belongs in: the first matching guess, else 'Other'. */
export const guessAisle = (name: string): GroceryAisle =>
  AISLE_GUESSES.find(([re]) => re.test(name))?.[1] ?? "Other";

export interface WishTimer {
  /** the tag's wait in days; null = no timer */
  days: number | null;
  /** the day it settles */
  ready: DateString | null;
  /** days left to settle */
  left: number | null;
  isReady: boolean;
  /** share of the wait gone, 0..1 */
  pct: number;
}
/** A wish list item's cooling-off timer on `today`. */
export function wishTimer(
  item: Pick<BuyListItem, "tag" | "added">,
  today: DateString,
): WishTimer {
  const days = BUY_LIST_TAGS[item.tag].days;
  const ready = days == null ? null : addDays(item.added, days);
  const left = ready ? Math.max(0, daysBetween(today, ready)) : null;
  return {
    days,
    ready,
    left,
    isReady: days === 0 || (!!ready && ready <= today),
    pct: days
      ? Math.max(0, Math.min(1, daysBetween(item.added, today) / days))
      : 1,
  };
}

/** The ASIN of an Amazon product link (/dp/, /gp/product/, /gp/aw/d/), else null. */
export function amazonAsin(url: string | null | undefined): string | null {
  if (!url || !/^https?:\/\/([\w-]+\.)*amazon\.[a-z.]+\//i.test(url.trim()))
    return null;
  return (
    /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?=[/?#]|$)/i
      .exec(url)?.[1]
      ?.toUpperCase() ?? null
  );
}

export interface ResearchLink {
  label: string;
  href: string;
  /** a link about the item's Amazon listing (price history, review check) */
  amazon?: boolean;
}
/** Where to read up on a wish list item before buying: review sites by name, plus Amazon tools when its link is an Amazon product. */
export function researchLinks(
  item: Pick<BuyListItem, "name" | "url">,
): ResearchLink[] {
  const name = item.name.trim();
  if (!name) return [];
  const q = encodeURIComponent(name);
  const links: ResearchLink[] = [
    {
      label: "Reddit",
      href: `https://www.reddit.com/search/?q=${encodeURIComponent("best " + name)}`,
    },
    {
      label: "BuyItForLife",
      href: `https://www.reddit.com/r/BuyItForLife/search/?q=${q}&restrict_sr=1`,
    },
    {
      label: "Wirecutter",
      href: `https://www.nytimes.com/wirecutter/search/?s=${q}`,
    },
    { label: "RTINGS", href: `https://www.rtings.com/search?q=${q}` },
    {
      label: "Consumer Reports",
      href: `https://www.consumerreports.org/search/?query=${q}`,
    },
  ];
  const asin = amazonAsin(item.url);
  if (asin)
    links.push(
      {
        label: "Price history",
        href: `https://keepa.com/#!product/1-${asin}`,
        amazon: true,
      },
      {
        label: "Review check",
        href: `https://reviewmeta.com/amazon/${asin}`,
        amazon: true,
      },
    );
  return links;
}

const siteOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};
/** example.com, or example.com/… when the link goes deeper */
const shortUrl = (url: string): string =>
  siteOf(url) + (/^https?:\/\/[^/]+\/./i.test(url) ? "/…" : "");

/* [label](url) | **bold** | bare url */
const INLINE =
  /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*\n]+)\*\*|(https?:\/\/[^\s<>"']+)/gi;
function inlineHtml(text: string): string {
  let out = "",
    last = 0;
  for (const m of text.matchAll(INLINE)) {
    out += escapeHtml(text.slice(last, m.index));
    last = m.index + m[0].length;
    const [, label, href, bold, bare] = m;
    if (label && href) out += externalLink(href, escapeHtml(label), "");
    else if (bold) out += `<b>${inlineHtml(bold)}</b>`;
    else if (bare) {
      const url = bare.replace(/[.,;:!?)\]*]+$/, "");
      out +=
        externalLink(url, escapeHtml(shortUrl(url)), "") +
        escapeHtml(bare.slice(url.length));
    }
  }
  return out + escapeHtml(text.slice(last));
}

/** Notes as HTML: `- ` bullets, [label](url) and bare http(s) links (new tab), **bold**, line breaks; a blank line starts a new paragraph. All else escaped. */
export function notesHtml(notes: string): string {
  const blocks: string[] = [];
  let para: string[] = [],
    items: string[] = [];
  const flush = (): void => {
    if (para.length) blocks.push(`<p>${para.map(inlineHtml).join("<br>")}</p>`);
    if (items.length)
      blocks.push(
        `<ul>${items.map((i) => `<li>${inlineHtml(i)}</li>`).join("")}</ul>`,
      );
    para = [];
    items = [];
  };
  for (const line of notes.split(/\r?\n/)) {
    const bullet = /^\s*[-*•]\s+(.*\S)/.exec(line)?.[1];
    if (bullet) {
      if (para.length) flush();
      items.push(bullet);
    } else if (!line.trim()) flush();
    else {
      if (items.length) flush();
      para.push(line.trim());
    }
  }
  flush();
  return blocks.join("");
}

/** Shop links as bookmark cards (picture, site, label, price), each opening in a new tab; '' when there are none. Inline markup, so it fits in a row's span. */
export function linkCardsHtml(links: readonly ShopLink[]): string {
  if (!links.length) return "";
  return `<span class="lcards">${links
    .map((l) => {
      const site = siteOf(l.url);
      const pic = l.image
        ? `<img class="lc-pic" src="${escapeHtml(l.image)}" alt="" loading="lazy">`
        : `<span class="lc-pic lc-tile" aria-hidden="true">${escapeHtml(site.charAt(0).toUpperCase())}</span>`;
      return externalLink(
        l.url,
        `${pic}<span class="lc-txt"><span class="lc-site">${l.note ? `<b class="lc-note">${escapeHtml(l.note)}</b> · ` : ""}${escapeHtml(site)}</span><span class="lc-ttl">${escapeHtml(l.label || site)}</span></span>${l.price ? `<span class="lc-price num">${escapeHtml(l.price)}</span>` : ""}`,
        "lcard",
      );
    })
    .join("")}</span>`;
}

/** The grocery list as plain text to paste or share: items still needed, grouped by aisle in store order. */
export function groceryListText(
  groceries: readonly Pick<Grocery, "name" | "aisle" | "done">[],
): string {
  const open = groceries.filter((g) => !g.done);
  if (!open.length) return "";
  const aisles = [
    ...GROCERY_AISLES,
    ...new Set(
      open
        .map((g) => g.aisle)
        .filter((a) => !(GROCERY_AISLES as readonly string[]).includes(a)),
    ),
  ];
  const groups = aisles
    .map((a) => ({ a, xs: open.filter((g) => g.aisle === a) }))
    .filter((x) => x.xs.length);
  return (
    "Groceries\n\n" +
    groups
      .map(({ a, xs }) => `${a}\n${xs.map((g) => "- " + g.name).join("\n")}`)
      .join("\n\n") +
    "\n"
  );
}
