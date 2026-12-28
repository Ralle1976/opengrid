# Post-Change Cross-Audit (`c2624ec` / PR #78)

- **Target:** `main` @ `c2624ec` (Merge PR #78, "fix(qa): resolve batch #72-#73")
- **Scope:** Full 5-stage closed-loop QA cross-audit of the audited change and its neighbours:
  Gate S cross-cutting scan (callers, sibling modules, CI steps, gates, docs), the guided E2E
  workflow of a text-file import on desktop and phone in the German and the English interface,
  the full test suite, the rendered visual proof with a visual inspection of the screenshots,
  the documentation drift gate, the Zero-Leak hygiene guard and the DCO check.
- **Change under audit:** `src/engine/io/textLocale.ts` (percent signals, #72),
  `scripts/wiki-sync.mjs` (missing-wiki wording, #73), `.github/workflows/ci.yml` (wiki credential),
  `src/core/acceptanceEvidence.*` (evidence markers), `docs/ACCEPTANCE_TESTS.md` (AT-18, AT-28),
  `docs/wiki/Import-Export-XLSX-ODS.md`, `CHANGELOG.md`.

## Verification Matrix

| Check | Command | Outcome | Notes |
| --- | --- | --- | --- |
| Unit & UI Tests | `npm test` | PASS | 213 files, 1958 tests, 0 failures |
| Visual Proof | `npm run proof` | PASS | 171 rendered artifacts; desktop, tablet, phone (390 px and 320 px), German and English |
| Guided E2E (import) | Playwright, own script | PASS with findings | German/English text import on 1440x900 and 390x844; no console errors, no horizontal page overflow |
| Docs Drift | `npm run docs:check-drift` | PASS | App and documentation in step |
| Zero-Leak Hygiene | `npm run hygiene` | PASS | Worktree + published history + `HEAD` clean |
| DCO Sign-Off | `npm run dco` | PASS | 35 commits checked, 2 in baseline |
| Wiki Sync | `npm run docs:check-wiki` | PASS (note) | Reports the GitHub Wiki as not initialized yet (#65) |
| Build | `npm run build` | not re-run | `npm test` compiles the sources; the audited change touches no component |

## New Confirmed Findings (GitHub Issues)

1. **`#79` — `[qa-key:editor-core-io:dot-grouped-percent-decides-english]`**
   - `src/engine/io/textLocale.ts`: `EN_PERCENT_HINT = /^-?\d+\.\d+\s*%$/` still matches a dot that
     may close a group of three (`1.234%`). #72 made the comma form (`1,234%`) neutral; the dot form
     is the mirror of that case and was left alone.
   - `detectTextLocale` returns `preferDeNumbers: hasDeSignal && !hasEnSignal`, so one such percentage
     cancels the German signal of the whole file: in `Datum;Betrag;Steuer` / `01.05.2026;10.000;1.234%`
     the amount `10.000` is read as **10** instead of **10000**, and `1.234%` as **0.01234** (English
     reading) instead of **12.34** (German reading: 1234 %).
   - Verified in the engine and end to end in the app (Import button, German interface): cell B2 shows
     `10`, cell C2 shows `0,01234` — see `post-change-cross-audit-c2624ec/de-dot-grouped-percent-desktop.png`
     and `…/de-dot-grouped-percent-phone.png`. Without that percentage the same file reads `10000` and `0,19`.
   - The same signal also reaches the reading path: `parseTextLocaleValue` knows the comma form of a
     percent, but a dot group matches no branch, so the English reading of the library stands.

2. **`#80` — `[qa-key:wiki-sync:clone-failure-counts-as-missing-wiki]`**
   - `scripts/wiki-sync.mjs`: `wikiMissing()` now also matches "does not appear to be a git repository"
     — the wording Git uses for a location that exists but is not a repository, not the answer of the
     remote that the wiki does not exist.
   - Same input, same ref: before the change `--check` exited **2** ("[wiki] FAILED — fatal: … does not
     appear to be a git repository"), after it exits **0** and reports "[wiki] NOTE — the wiki of the
     repository has no pages yet". A wiki URL that points at a location that is not a repository passes
     the gate the same way.
   - The gate (AT-28) is the only thing that holds the published wiki to `docs/wiki`; with the widened
     classification every clone failure that Git words that way passes silently — including the Windows
     clone failure #73 was made for, whose root cause (the drive letter of the clone destination) is
     still in the code.

3. **`#81` — `[qa-key:editor-core-io:percent-format-lost-on-text-import]`**
   - `src/engine/io/sheetRead.ts`: a percentage gets the `percent` format only when the app parses the
     value itself (`parseTextLocaleValue`, the comma form `19,5%`). A percent without a decimal
     separator (`19%`) is read by the library as 0.19, and a text table carries no format of its own,
     so the cell keeps `General`.
   - Verified in the app: one and the same imported file shows `0,19` beside `19,5 %` (German interface),
     `0.19` beside `19.5%` (English). The values are right in both cells; only the format is missing.

## Open Pre-Existing Issues Checked

- `#64`, `#66`, `#67`, `#68`, `#69`, `#70`: fixes landed in PR #71 (`19f194d`); the notice proof, the
  CSV round trip and the DCO gate were re-run and hold.
- `#65`: the GitHub Wiki still has no initialized `Home` page; `docs:check-wiki` names that one step.
- `#72`, `#73`: the fixes of PR #78 were re-checked. #72 holds for the integer percent and for the comma
  group; the dot group is the mirror that is still open (#79). #73 makes the gate pass where it used to
  fail, which is the finding of #80.
- `#74` to `#77`: outside the audited change (contrast, touch targets, command palette, safe-area insets);
  not touched by PR #78 and not re-measured here.

## Notes for the Fixer

- #79, #80 and #81 are new findings of this audit and are not fixed by the branch under audit — the
  audit only diagnoses and files.
- The screenshots in this folder are rendered by the audit's own Playwright run (German interface,
  390 px phone and 1440 px desktop); no path of the machine they were made on is in them.
