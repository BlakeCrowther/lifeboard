// Every version has release notes: fails when package.json's version is not semver, has no docs/releases/<version>.md,
// or that file lacks a section a board copy's update needs (format: docs/releases/README.md).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const REQUIRED_SECTIONS = ['Summary', 'Game-rule changes', 'Data migrations', 'Risky items', 'Upgrade notes'] as const;

const SEMVER = /^\d+\.\d+\.\d+$/;

/** The `## <name>` sections of a notes file, each with its trimmed body. */
const sections = (text: string): Map<string, string> => {
  const found = new Map<string, string>();
  let name: string | null = null;
  let body: string[] = [];
  const close = (): void => { if (name !== null) found.set(name, body.join('\n').trim()); };
  let fenced = false;
  for (const line of text.split('\n')) {
    if (line.startsWith('```')) fenced = !fenced;
    const heading = fenced ? null : /^## (.+?)\s*$/.exec(line);
    if (heading) { close(); name = heading[1] ?? ''; body = []; } else if (name !== null) body.push(line);
  }
  close();
  return found;
};

/** What is wrong with the notes for `version` (`notes` null when the file is missing), or nothing. */
export const releaseNotesProblems = (version: string | undefined, notes: string | null): string[] => {
  if (version === undefined || !SEMVER.test(version)) return [`package.json version ${JSON.stringify(version)} is not MAJOR.MINOR.PATCH`];
  const file = `docs/releases/${version}.md`;
  if (notes === null) return [`${file} is missing: every version needs release notes (RELEASING.md)`];
  const found = sections(notes);
  const problems = REQUIRED_SECTIONS.filter((name) => !found.get(name)).map((name) => `${file}: section "## ${name}" is missing or empty`);
  const summary = found.get('Summary');
  if (summary && summary.includes('\n')) problems.push(`${file}: "## Summary" must be one line (run reports quote it)`);
  return problems;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version?: string }).version;
  let notes: string | null = null;
  try { notes = readFileSync(`docs/releases/${String(version)}.md`, 'utf8'); } catch { /* missing: reported below */ }
  const problems = releaseNotesProblems(version, notes);
  if (problems.length) {
    console.error(`check-release-notes:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`check-release-notes: ok (${String(version)})`);
}
