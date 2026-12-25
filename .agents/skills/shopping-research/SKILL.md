---
name: shopping-research
description: Research a physical product the owner wants to buy and give one durable pick, live prices across retailers, a buy-now-or-wait verdict with a target price, and links, then write the result onto the matching wish list or gift idea on the board. Use when the owner mentions wanting, buying or shopping for a product, asks "is this a good price", pastes a product link, or says "research my wish list". Not for groceries, services, travel or hotels.
---

# Shopping research

Find the item that fits the owner's priorities, check whether today's price is real, say where to buy it, and put the answer where the owner will see it again: the board's wish list. Research only. Never add to a cart, buy, sign in to a store, or enter payment or address details; when the owner wants to buy, give the link.

## 0. Buyer profile

Read `checks/shopping_profile` on the live board (the board data tool, as `lesson-make` does). Shape of `value`:

```json
{
  "country": "US",
  "currency": "USD",
  "memberships": ["<store membership>", "<delivery subscription>"],
  "priorities": ["lasts", "price", "repairable"],
  "open_to_used": true,
  "budget_style": "pay once for the durable one",
  "avoid": ["<brands or shops to skip>"],
  "style": "<e.g. formal, casual, slangy, or \"no preference\">",
  "writes_pre_approved": true
}
```

- `priorities` is ordered, most important first. Common ones: `lasts` (durability, warranty, repairability), `price`, `repairable`, `small` (carry or space), `ethical`, `design`.
- `style` is the wording of the write-ups (the chat reply and the board notes): `formal`, `casual`, `slangy`, the owner's own words, or `"no preference"`, which follows the board's voice (GLOSSARY "Voice": `checks/profile.voice`, else the theme's `voice.tone`; empty is plain). A set `style` wins over the voice for this skill. Wording only: prices, models and facts stay exact.
- If there is no profile, ask these questions in one message, offer defaults (country from the board's profile, durable first, open to used), and save the answer with `set` and an `updated_at` in ms.
- If the profile has no `style`, ask once, alongside any question step 1 asks, or on its own without holding up the research: "Do you have a preferred style for these write-ups, such as formal, casual or slangy?" Save the answer, even `"no preference"`, with `update` and `if_version` from your read, sending the whole `value` with `style` added and a fresh `updated_at`. If the owner has already said they want none, save `"no preference"` without asking. The owner can change it any time by asking.
- Everything below that says "durable" means "the owner's top priority"; if they put price first, flip the emphasis, not the method.

## 1. Pick the items

- Items named in the message: research those.
- "Research my wish list" with no items named: read `buy_list_items` where `status` is `waiting`, list them (name, tag), and let the owner pick. Do not guess.
- Vague needs are fine: research the category and pick a product.
- Ask one question only when an ambiguity changes the answer (size, use, budget ceiling). Otherwise assume the common case and say what you assumed.
- When one name covers several kinds of product ("lamp or sconce"), give one pick per kind, two at most.
- **Check the premise first.** If the request rests on something that does not work the way the owner hopes ("waterproof" vs "water resistant", a spec that does not exist at the price), say so in one line and research what gets closest.
- **Scale effort to price.** Under about 75 in the owner's currency: one pick, two or three prices, skip price history and say so. Over that: the full research below.

## 2. Research

### Tools

Retailers and review sites often block plain fetchers, and prices from search snippets are often stale or for a different variant. Prefer, in order: a real browser session if one is connected, any built-in browser tool, then web search and fetch (use whichever your agent has). Read pages only; never sign in. Never quote a price from memory: every price cites a page opened today, otherwise mark it "unverified". With no browser at all, say once at the top that prices were not checked live.

If a page shows a bot check, wait a few seconds; never click through or solve it, skip that source instead.

### Durability (or the top priority)

- Long-term ownership reports beat launch reviews: forum and community threads, "after 5 years" write-ups, and testers with a track record for the category.
- Warranty: length, transferable or not, exclusions, whether people report it being honored.
- Repairability: spare parts, repair guides, resoleable or rebuildable.
- Brand decline: search `<brand> quality decline` and `<brand> acquired`. An old reputation may not survive a buyout or a move of manufacturing.
- Simple goods (furniture, shelves, stands) rarely have long-term reports; judge by material and build (solid wood, welded steel and real joinery over particleboard and cam locks) and say that is the basis.
- Skip affiliate "best 8 X of the year" lists; many are rewritten marketplace listings.

### Fake and inflated reviews

- Count over stars: 4.7 from thousands beats 4.9 from sixty; under about 100 ratings, treat the stars as unknown.
- Prefer a brand with its own site, other retailers and a history over a marketplace-only name.
- Watch for ratings carried over from a different product, bursts of five-star reviews, and "contact us for a gift card" reviews.
- Safety claims ("UL listed") in a title are easy to fake; for cords, chargers, heaters and batteries prefer an established brand and say when the listing is the only evidence.
- When a no-name and an established brand are within a few dollars, pick the established one and say why.

### Price

- Current price at three to six sellers: the brand direct, the big marketplaces, the owner's memberships from the profile, category specialists, and used or refurbished if `open_to_used`.
- Price history where a tracker exists for the retailer; otherwise recent deal threads for the exact model.
- Flag dynamic-pricing traps: a "was" price the item never sold at, a cheap price on a different variant or older model year, third-party sellers far from the normal price, and prices that appear only in the cart or with a subscription.
- Know the sale calendar for the category (big shopping events, back-to-school, end-of-season) and the retailer's return and price-adjustment windows.

### Verdict

- **Buy now**: today is at or near the typical low, or the owner needs it soon.
- **Wait**: well above the typical low and a sale is likely. Give a target price (a typical sale price, not a one-off glitch) and when.
- **Buy used**: used is plentiful, the item does not wear out, and used saves 30 percent or more.

Pick one winner and give the reason in one line. Name a budget alternative only when the pick costs a lot more and the cheaper one is still decent.

## 3. Reply in chat

Short lines, no filler, in the profile's `style` (wording only; keep the layout below). Per item:

```
### <Item> → <Pick: brand + model>
Verdict: Buy now at <seller> <price> | Wait for ~<target> (<likely sale>) | Buy used ~<price>
Why it fits: <one line: warranty, repairable, long-term reports>
Prices today:
- [<Seller>](url) <price>: <note>
History: typical <x>, low <y> (<source>)
Watch out: <trap or brand decline, if any>
Budget alt: [<model>](url) <price>: <trade-off>
Board: updated <list> "<item name>" | not on board
```

Then one line naming the sources leaned on most.

## 4. Update the board

Match each researched item against `buy_list_items` where `status` is `waiting` (fields `name`, `price`, `url`, `notes`, `links`, `tag`) and `gift_ideas` where `status` is `idea` (`person`, `idea`, `url`, `links`). Match on meaning, not exact text. If two could match, take the closer one and say so. If nothing matches, do not add one: say "not on board" and offer to add it.

Unless `writes_pre_approved` is true in the profile, show the planned write and ask first.

Write with a `merge` op so other fields stay untouched (every write to an existing doc needs `ifVersion` from your read).

**Wish list item**

- `url`: the link to the recommended seller.
- `price`: a plain string such as `"249"` or `"$249"`, nothing else in it (the board sorts by its digits).
- `notes`: short markdown (`- ` bullets, `**bold**`, `[label](https://…)` links). Keep anything the owner wrote. Replace any earlier block starting `Research ` with a new one at the end, after a blank line, under about 400 characters:
  ```
  Research <YYYY-MM-DD>: **<Pick>**. <Buy now | Wait for ~X by <month> | Buy used ~X>.
  - Why it fits: <one clause>
  - Watch: <trap, if any>
  ```
  Add `Price unverified.` when no opened page confirmed it.
- `links`: the whole array, replacing any earlier one: the pick first, then whichever you found of a budget alt, a splurge, a second kind, a used listing, one review worth reading (3 to 8 in all). Each is `{ "url", "label", "price", "note" }` with `note` at most 24 characters ("Top pick", "Budget", "Used", "Review"); leave `price` out for reviews. Leave `image` out; the card shows the site's initial.
- Leave `name`, `tag`, `status` and `added_date` alone. Choosing to buy is the owner's call.

**Gift idea**: set `url` and `links` (up to 4: the pick, a budget alt, a review). The verdict stays in chat.

## Notes

- Keep the owner's profile and past purchases out of search queries and anything sent to a retailer.
- Offer a standalone briefing page only when the owner asks for one.
