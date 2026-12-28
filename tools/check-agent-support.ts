// docs/agent-support.md has one row per skill in .agents/skills/ and per theme in themes/, and every status is one of
// the four the doc defines. Page features have no list to check against, so they are left to review.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { inPublicTemplate } from "./check-public-board.ts";
import { sections } from "./check-release-notes.ts";

export const DOC = "docs/agent-support.md";
const STATUSES: readonly string[] = [
  "not tested",
  "works",
  "works with differences",
  "not possible",
];

/** The body rows of each `## <section>`'s table: each row's cells, trimmed. */
const tableRows = (body: string | undefined): string[][] =>
  (body ?? "")
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) =>
      line
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim()),
    )
    .filter((cells) => !cells.every((c) => /^:?-+:?$/.test(c))) // the divider
    .slice(1); // the header

/** What is wrong with the doc for these skill and theme ids, or nothing. Not `strict` (a board copy), rows aren't matched
    to folders: the doc is upstream's, and a copy adds or removes its own skills and themes without touching it. */
export const agentSupportProblems = (
  doc: string,
  skills: readonly string[],
  themes: readonly string[],
  strict = true,
): string[] => {
  const problems: string[] = [];
  const found = sections(doc);
  const tables: [string, readonly string[] | null][] = [
    ["Page", null],
    ["Skills", skills],
    ["Themes", themes],
  ];
  for (const [section, ids] of tables) {
    const rows = tableRows(found.get(section));
    if (!rows.length) {
      problems.push(`${DOC}: no table under "## ${section}"`);
      continue;
    }
    if (ids && strict) {
      const named = rows.map((cells) => /`([^`]+)`/.exec(cells[0] ?? "")?.[1]);
      for (const id of ids)
        if (!named.includes(id))
          problems.push(`${DOC}: ${section} has no row for \`${id}\``);
      for (const id of named)
        if (id === undefined || !ids.includes(id))
          problems.push(
            `${DOC}: ${section} row \`${id ?? "?"}\` names no folder`,
          );
    }
    for (const cells of rows) {
      const status = cells[3] ?? "";
      if (!STATUSES.includes(status))
        problems.push(
          `${DOC}: "${cells[0] ?? ""}" has status "${status}", not one of: ${STATUSES.join(", ")}`,
        );
    }
  }
  return problems;
};

const folders = (dir: string, marker: string): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(`${dir}/${d.name}/${marker}`))
    .map((d) => d.name);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = agentSupportProblems(
    readFileSync(DOC, "utf8"),
    folders(".agents/skills", "SKILL.md"),
    folders("themes", "theme.md"),
    inPublicTemplate(),
  );
  for (const p of problems) console.error(p);
  process.exit(problems.length ? 1 : 0);
}
