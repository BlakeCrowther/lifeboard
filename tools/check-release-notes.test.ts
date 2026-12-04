import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { REQUIRED_SECTIONS, releaseNotesProblems } from './check-release-notes.ts';

const notes = (skip?: string, summary = 'Adds a thing.'): string =>
  ['# lifeboard 1.2.3', ...REQUIRED_SECTIONS.filter((s) => s !== skip).flatMap((s) => [`## ${s}`, s === 'Summary' ? summary : 'None.', ''])].join('\n');

describe('check-release-notes', () => {
  it('passes complete notes', () => {
    expect(releaseNotesProblems('1.2.3', notes())).toEqual([]);
  });

  it('fails a missing notes file and a version that is not semver', () => {
    expect(releaseNotesProblems('1.2.3', null)).toEqual(['docs/releases/1.2.3.md is missing: every version needs release notes (RELEASING.md)']);
    expect(releaseNotesProblems(undefined, notes())).toHaveLength(1);
    expect(releaseNotesProblems('1.2', notes())).toHaveLength(1);
  });

  it('fails each missing or empty section, and a summary over one line', () => {
    for (const section of REQUIRED_SECTIONS) {
      expect(releaseNotesProblems('1.2.3', notes(section))).toEqual([`docs/releases/1.2.3.md: section "## ${section}" is missing or empty`]);
    }
    expect(releaseNotesProblems('1.2.3', notes(undefined, ''))).toHaveLength(1);
    expect(releaseNotesProblems('1.2.3', notes(undefined, 'line one\nline two'))).toHaveLength(1);
  });

  it('ignores headings inside code fences', () => {
    expect(releaseNotesProblems('1.2.3', `${notes()}\n\`\`\`markdown\n## Summary\n\`\`\``)).toEqual([]);
  });

  it('the template in docs/releases/README.md has every section', () => {
    const readme = readFileSync(new URL('../docs/releases/README.md', import.meta.url), 'utf8');
    const template = /```markdown\n([\s\S]*?)\n```/.exec(readme)?.[1] ?? '';
    expect(releaseNotesProblems('1.2.3', template)).toEqual([]);
  });
});
