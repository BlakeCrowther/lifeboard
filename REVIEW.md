# Review

<!-- dev-home:standards:start -->
<!-- Managed by dev-home sync-standards.sh. Edit review-rules.md in dev-home, not here. -->

What a reviewer (human, `/code-review`, or a CI bot) checks in this repo. Add repo-specific lines below the managed block.

## What failure looks like

- Correctness: the change does not do what its PR says, or breaks a caller.
- Data and secrets: real data, secrets, tokens, or personal details in tracked files.
- Missing proof: a bug fix without a test that fails without it, or a new check never shown to fail.

## How to review

- Report at most 5 nitpicks (style, naming, taste). The formatter owns style.
- Back every finding with evidence: `file:line` and what goes wrong. No evidence, no finding.
- Skip generated files, lockfiles, vendored code, and build output.
- Open the summary with a finding count ("0 findings", "2 blocking, 1 nit"). When there is nothing to fix, say so plainly.
- Say what was not checked.

<!-- dev-home:standards:end -->
