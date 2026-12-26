# Post-Change Cross-Audit (`19f194d` / PR #71)

- **Target:** `main` @ `19f194dbce22dc66c52534ae59db4aaafe03fafc` (Merge PR #71)
- **Scope:** Full 5-stage closed-loop QA cross-audit (Gate S cross-cutting scan, unit/integration tests, production build, Playwright visual & privacy proofs, buyer veto, DCO & Zero-Leak hygiene, and visual inspection of desktop/tablet/phone screenshots).

## Verification Matrix

| Check | Command | Outcome | Notes |
| --- | --- | --- | --- |
| Build | `npm run build` | PASS | `tsc -b` + `vite build` succeeded |
| Unit & UI Tests | `npm test` | FAIL (1/1952) | 1951 passed; `src/core/wikiSync.test.ts:156` failed on Windows (see #73) |
| Visual Proof | `npm run proof` | PASS | Desktop, tablet (portrait/landscape), phone (portrait/landscape, 320px) & notice 44px touch targets passed |
| Privacy Proof | `npm run proof:privacy` | PASS | Local persistence opt-in OFF by default, 1-click Delete-All verified |
| Buyer Veto | `npm run veto` | PASS | 41 of 41 objections overruled against `dist/` |
| Zero-Leak Hygiene | `npm run hygiene` | PASS | Worktree + published history + `HEAD` clean |
| DCO Sign-Off | `npm run dco` | PASS | 31 commits checked, 2 in baseline |
| Docs Drift | `npm run docs:check-drift` | PASS | App and documentation in step |
| Wiki Sync | `npm run docs:check-wiki` | PASS (note) | Reports GitHub Wiki not yet initialized (#65) |

## New Confirmed Findings (GitHub Issues)

1. **`#72` — `[qa-key:editor-core-io:integer-percent-breaks-de-thousands]`**
   - `src/engine/io/textLocale.ts`: `EN_PERCENT_HINT = /^-?\d+(?:\.\d+)?\s*%$/` matches language-neutral integer percentages (`19%`, `100%`) because `(?:\.\d+)?` is optional.
   - In a German text/CSV file containing German signals (e.g. `01.05.2026`) and an integer percentage (`19%`), `detectTextLocale` sets `hasEnSignal = true`, flipping `preferDeNumbers` to `false` and `hasEnNumbers` to `true`, which disables both single-group (`10.000`) and multi-group (`1.234.567`) German thousands parsing.

2. **`#73` — `[qa-key:wiki-sync:windows-missing-wiki-git-error]`**
   - `scripts/wiki-sync.mjs`: `wikiMissing(error)` only checks `/not found|does not exist/i`.
   - On Windows (Git for Windows), cloning a missing local bare repository fails with `does not appear to be a git repository` / `Could not read from remote repository`, causing `src/core/wikiSync.test.ts:156` to fail (`expected 2 to be +0`) and `wiki-sync.mjs` to exit `2` instead of `0` (`--check`) or `1` (`--publish`).

## Open Pre-Existing Issues Checked

- `#64`, `#66`, `#67`, `#68`, `#69`, `#70`: Fixes landed in PR #71 (`19f194d`); verified via `noticeProof` (53px desktop, 90px tablet, 160px phone, 44px touch target), `csv.test.ts`, `dco-check.mjs`, and `git grep`.
- `#65`: GitHub Wiki still has no initialized `Home` page (`docs:check-wiki` prints the manual browser step).
