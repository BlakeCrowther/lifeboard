// The public template never commits a board's own files: fails when git tracks anything under models/board/ (its models)
// or watch/apps/ (its Apple Watch apps) in a checkout of
// the public repo (origin BlakeCrowther/lifeboard exactly, so a board copy such as my-lifeboard passes; or GITHUB_REPOSITORY in CI).
// A board's own copy of the repo passes and commits both as that board's history.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const isPublicTemplate = (
  origin: string,
  githubRepository: string | undefined,
): boolean =>
  githubRepository === "BlakeCrowther/lifeboard" ||
  /[:/]BlakeCrowther\/lifeboard(\.git)?\/?$/.test(origin.trim());

const git = (...args: string[]): string => {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
};

/** True when this checkout is the public template (its origin, or GITHUB_REPOSITORY in CI). */
export const inPublicTemplate = (): boolean =>
  isPublicTemplate(
    git("remote", "get-url", "origin"),
    process.env["GITHUB_REPOSITORY"],
  );

const BOARD_DIRS = ["models/board/", "watch/apps/"];

/** Tracked board files that must not be in this checkout, or none. */
export const forbiddenBoardFiles = (
  tracked: string[],
  origin: string,
  githubRepository: string | undefined,
): string[] =>
  isPublicTemplate(origin, githubRepository)
    ? tracked.filter((file) => BOARD_DIRS.some((dir) => file.startsWith(dir)))
    : [];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const origin = git("remote", "get-url", "origin");
  const bad = forbiddenBoardFiles(
    git("ls-files", ...BOARD_DIRS)
      .split("\n")
      .filter(Boolean),
    origin,
    process.env["GITHUB_REPOSITORY"],
  );
  if (bad.length) {
    console.error(
      `check-public-board: the public template tracks ${String(bad.length)} board file(s) (models/board/, watch/apps/); a board's models and watch apps belong in its own copy of the repo:\n  ${bad.slice(0, 10).join("\n  ")}`,
    );
    process.exit(1);
  }
  console.log(
    `check-public-board: ok (${isPublicTemplate(origin, process.env["GITHUB_REPOSITORY"]) ? "public template" : "board copy"})`,
  );
}
