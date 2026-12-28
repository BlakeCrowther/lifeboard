// Every version has release notes: fails when package.json's version is not semver, has no docs/releases/<version>.md,
// or that file breaks the format a board copy's update relies on (docs/releases/README.md).
// `--ref <rev>` checks the files as committed at <rev> (the release skill runs it on the commit it is about to tag).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const REQUIRED_SECTIONS = [
  "Summary",
  "Game-rule changes",
  "Data migrations",
  "Risky items",
  "Upgrade notes",
] as const;

const SEMVER = /^\d+\.\d+\.\d+$/;

/** The `## <name>` sections of a notes file (headings inside code fences don't count), each with its trimmed body. */
export const sections = (text: string): Map<string, string> => {
  const found = new Map<string, string>();
  let name: string | null = null;
  let body: string[] = [];
  const close = (): void => {
    if (name !== null) found.set(name, body.join("\n").trim());
  };
  let fenced = false;
  for (const line of text.split("\n")) {
    if (line.startsWith("```")) fenced = !fenced;
    const heading = fenced ? null : /^## (.+?)\s*$/.exec(line);
    if (heading) {
      close();
      name = heading[1] ?? "";
      body = [];
    } else if (name !== null) body.push(line);
  }
  close();
  return found;
};

/** What is wrong with the notes for `version` (`notes` null when the file is missing), or nothing. */
export const releaseNotesProblems = (
  version: string | undefined,
  notes: string | null,
): string[] => {
  if (version === undefined || !SEMVER.test(version))
    return [
      `package.json version ${JSON.stringify(version)} is not MAJOR.MINOR.PATCH`,
    ];
  const file = `docs/releases/${version}.md`;
  if (notes === null)
    return [
      `${file} is missing: every version needs release notes (RELEASING.md)`,
    ];
  const found = sections(notes);
  const problems = REQUIRED_SECTIONS.filter((name) => !found.get(name)).map(
    (name) => `${file}: section "## ${name}" is missing or empty`,
  );
  const summary = found.get("Summary");
  if (summary?.includes("\n"))
    problems.push(
      `${file}: "## Summary" must be one line (run reports quote it)`,
    );
  for (const bullet of (found.get("Game-rule changes") ?? "")
    .split("\n")
    .filter((line) => line.startsWith("- "))) {
    if (!/on by default|opt-in/i.test(bullet))
      problems.push(
        `${file}: game-rule change must say "on by default" or "opt-in": ${bullet.slice(0, 60)}`,
      );
  }
  return problems;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const refAt = process.argv.indexOf("--ref");
  const ref = refAt === -1 ? undefined : process.argv[refAt + 1];
  const read = (path: string): string | null => {
    try {
      return ref === undefined
        ? readFileSync(root + path, "utf8")
        : execFileSync("git", ["show", `${ref}:${path}`], {
            cwd: root,
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
          });
    } catch {
      return null;
    }
  };
  const version = (
    JSON.parse(read("package.json") ?? "{}") as { version?: string }
  ).version;
  const problems = releaseNotesProblems(
    version,
    read(`docs/releases/${String(version)}.md`),
  );
  if (problems.length) {
    console.error(
      `check-release-notes${ref ? ` (${ref})` : ""}:\n  ${problems.join("\n  ")}`,
    );
    process.exit(1);
  }
  console.log(
    `check-release-notes: ok (${String(version)}${ref ? ` at ${ref}` : ""})`,
  );
}
