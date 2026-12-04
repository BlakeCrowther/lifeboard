import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { releaseNotesProblems } from "./check-release-notes.ts";

const complete = `# lifeboard 1.2.3

## Summary
Adds a thing.

## Game-rule changes
- Hunger: residents get hungry. On by default.
- Hard mode: they die instead. Opt-in: Settings.

## Data migrations
None.

## Risky items
None.

## Upgrade notes
- \`a.ts\`: take upstream's.
`;
const file = "docs/releases/1.2.3.md";

describe("check-release-notes", () => {
  it("passes complete notes", () => {
    expect(releaseNotesProblems("1.2.3", complete)).toEqual([]);
  });

  it("fails a missing notes file and a version that is not semver", () => {
    expect(releaseNotesProblems("1.2.3", null)).toEqual([
      `${file} is missing: every version needs release notes (RELEASING.md)`,
    ]);
    expect(releaseNotesProblems(undefined, complete)).toEqual([
      "package.json version undefined is not MAJOR.MINOR.PATCH",
    ]);
    expect(releaseNotesProblems("1.2", complete)).toEqual([
      'package.json version "1.2" is not MAJOR.MINOR.PATCH',
    ]);
  });

  it("fails a missing or empty section, and a summary over one line", () => {
    expect(
      releaseNotesProblems(
        "1.2.3",
        complete.replace("## Risky items\nNone.", ""),
      ),
    ).toEqual([`${file}: section "## Risky items" is missing or empty`]);
    expect(
      releaseNotesProblems("1.2.3", complete.replace("Adds a thing.", "")),
    ).toEqual([`${file}: section "## Summary" is missing or empty`]);
    expect(
      releaseNotesProblems(
        "1.2.3",
        complete.replace("Adds a thing.", "one\ntwo"),
      ),
    ).toEqual([
      `${file}: "## Summary" must be one line (run reports quote it)`,
    ]);
  });

  it("fails a game-rule change that says neither on by default nor opt-in", () => {
    expect(
      releaseNotesProblems("1.2.3", complete.replace(" On by default.", "")),
    ).toEqual([
      `${file}: game-rule change must say "on by default" or "opt-in": - Hunger: residents get hungry.`,
    ]);
  });

  it("ignores headings inside code fences", () => {
    expect(
      releaseNotesProblems(
        "1.2.3",
        `${complete}\n\`\`\`markdown\n## Summary\n\`\`\``,
      ),
    ).toEqual([]);
  });

  it("the template in docs/releases/README.md has every section", () => {
    const readme = readFileSync(
      new URL("../docs/releases/README.md", import.meta.url),
      "utf8",
    );
    const template = /```markdown\n([\s\S]*?)\n```/.exec(readme)?.[1] ?? "";
    expect(releaseNotesProblems("1.2.3", template)).toEqual([]);
  });
});
