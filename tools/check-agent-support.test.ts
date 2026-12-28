import { describe, expect, it } from "vitest";
import { agentSupportProblems, DOC } from "./check-agent-support.ts";

const row = (feature: string, status = "not tested"): string =>
  `| ${feature} | Claude | ChatGPT | ${status} | — | 2026-12-28 | — |`;
const table = (section: string, rows: string[]): string =>
  [
    `## ${section}`,
    "",
    "| Feature | Claude today | ChatGPT equivalent | Status | How tested | Checked | Proof |",
    "| - | - | - | - | - | - | - |",
    ...rows,
    "",
  ].join("\n");
const doc = (skills: string[], themes: string[], page = [row("Today")]) =>
  [table("Page", page), table("Skills", skills), table("Themes", themes)].join(
    "\n",
  );

describe("check-agent-support", () => {
  it("passes a row for every skill and theme", () => {
    const text = doc([row("`check-in`")], [row("Ember (`ember`), default")]);
    expect(agentSupportProblems(text, ["check-in"], ["ember"])).toEqual([]);
  });

  it("fails a missing row and a row for a folder that is gone", () => {
    const text = doc([row("`old-skill`")], [row("Ember (`ember`)")]);
    expect(agentSupportProblems(text, ["check-in"], ["ember", "sumi"])).toEqual(
      [
        `${DOC}: Skills has no row for \`check-in\``,
        `${DOC}: Skills row \`old-skill\` names no folder`,
        `${DOC}: Themes has no row for \`sumi\``,
      ],
    );
  });

  it("lets a board copy's own skills and themes go without a row", () => {
    const text = doc([row("`check-in`")], [row("Ember (`ember`)")]);
    expect(
      agentSupportProblems(text, ["check-in", "mine"], ["ember", "own"], false),
    ).toEqual([]);
  });

  it("fails a status outside the four", () => {
    const text = doc(
      [row("`check-in`")],
      [row("Ember (`ember`)")],
      [row("Today", "maybe")],
    );
    expect(agentSupportProblems(text, ["check-in"], ["ember"])).toEqual([
      `${DOC}: "Today" has status "maybe", not one of: not tested, works, works with differences, not possible`,
    ]);
  });

  it("fails a missing section", () => {
    expect(agentSupportProblems(table("Page", [row("Today")]), [], [])).toEqual(
      [
        `${DOC}: no table under "## Skills"`,
        `${DOC}: no table under "## Themes"`,
      ],
    );
  });
});
