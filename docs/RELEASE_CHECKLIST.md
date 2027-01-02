# Release checklist — OpenGrid

For whoever cuts a release. It states what has to be true before a version is
tagged and published.

## 1. Gates (must all pass on `main`)

| # | Gate | Command | Passes when |
| --- | :--- | :--- | :--- |
| G1 | Build | `npm run build` | `tsc -b` reports no error and Vite writes `dist/` |
| G2 | Tests | `npm test` | Every Vitest unit and UI test is green |
| G3 | Hygiene | `npm run hygiene` | `[ZERO-LEAK-GUARD] PASS (self-test, --worktree, --history)` |
| G4 | Visual proof | `npm run proof` | Playwright desktop & mobile verification passes with `"status": "PASS"` |
| G5 | Buyer veto | `npm run veto` | All end-to-end buyer checks pass against `dist/` |
| G6 | Dependencies | `npm audit --omit=dev --audit-level=high` and `npm audit --audit-level=low` | Zero known vulnerabilities, in the bundle and in the toolchain |
| G7 | Lockfile | `npm ci` | Installs deterministically without modifying `package-lock.json` |
| G8 | DCO | `npm run dco` | `[DCO] PASS (self-test, --history, … commits, … in baseline)` |
| G9 | Wiki | `npm run docs:check-wiki` | `[wiki] PASS (the published wiki and origin/main say the same, … pages)` |
| G10 | Dependency watch | `npm run deps:watch` | `[sheetjs] PASS (the pinned 0.20.3 is the latest release)` |

## 2. Pre-Tag Checks

- [ ] `git status` is clean and CI on GitHub is green — the checks `ci` and `hygiene` are green on `main`, and `main` asks for both of them before a merge
- [ ] The version of the spreadsheet library is the latest one of the vendor (`npm run deps:watch`); it is not on the npm registry, so neither Dependabot nor `npm audit` sees a new release of it
- [ ] Hooks are armed locally: `git config core.hooksPath .githooks`
- [ ] Every commit carries a DCO sign-off: `npm run dco` passes, and `scripts/dco-baseline.txt` names only commits that are still in the history
- [ ] `docs/ACCEPTANCE_TESTS.md` traceability (`src/core/acceptanceCoverage.test.ts`) is green
- [ ] `THIRD_PARTY_NOTICES.md` matches `package-lock.json` (`src/core/thirdPartyNotices.test.ts`)
- [ ] The published wiki says what `main` says: `npm run docs:publish-wiki` moved the pages of a merge that changed `docs/wiki`, and `npm run docs:check-wiki` passes

## 3. Known Limits

- No server, no backend, no accounts — files and calculations stay 100% in the browser.
- Encrypted workbooks and legacy SYLK/DIF/RTF/SocialCalc inputs are rejected cleanly (convert to CSV/XLSX first).
- See [SECURITY.md](../SECURITY.md) for full import hardening and size bounds.
