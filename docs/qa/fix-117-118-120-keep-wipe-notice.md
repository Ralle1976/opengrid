# Fix Record — #117, #118, #120 (and the landing blocker of #119): the wipe of the keep switch

- **Issues:** [#117](https://github.com/Ralle1976/opengrid/issues/117), [#118](https://github.com/Ralle1976/opengrid/issues/118), [#120](https://github.com/Ralle1976/opengrid/issues/120); [#119](https://github.com/Ralle1976/opengrid/issues/119) describes a fix attempt that never merged and holds nothing on `main` — this change lands the corrected form of what that attempt meant to do.
- **Base:** `main` @ `d9264b5` (merge of the actions-update pull requests; the page-copy fix of #116 is in).
- **Tier-2 rules:** **R2** — turning the opt-in off takes the content with it, and only while it is off; **R3** — stale state without opt-in is discarded at start (unchanged, pinned again).
- **Scope:** the deferred wipe behind the saves on their way, the notice that names what the wipe takes, the tests that pin both, and the real-browser privacy proof that was already green.

## Root causes

1. **#118 — the queued wipe never looked at the switch again.** `handleToggleKeepLocal` (`src/hooks/usePrivacyControls.ts`) wrote the switch and, for OFF, handed `discardStoredWorkbookCopy()` to `afterPending` behind the saves that were on their way. Neither the deferred closure nor the wipe read `isKeepEnabled()` again, so a quick OFF-then-ON let the wipe run with the switch back on: it took the custom sort lists with the workbook copy, and only the workbook was written back by the on-click's save.
2. **#117 — the notice named only the stored copy.** Since #115 the switch-off also deletes `opengrid:sortLists`, but `privacy.keptOffDone` said only "the stored copy was deleted". A silent, irreversible loss of user-made content with a notice that hid it.
3. **#120 / #119 — what the failed attempt got wrong.** It guarded `discardOwnLists()` itself (`if (!keepIsEnabled()) return;` — the inverse of its own comment, and the wrong place: the same function also serves "Delete all" and the start that finds the switch off), renamed the import while two call sites kept the old name (build broken, 46 tests failing), and added no test. `discardOwnLists()` stays unconditional here; the guard sits where the wipe is deferred.

## Fix

- `src/hooks/usePrivacyControls.ts` — the deferred switch-off closure reads `isKeepEnabled()` when it is its turn: with the switch back on it skips both the wipe and `privacy.keptOffDone`. Likewise, the switch-on path confirms `privacy.keptOnDone` only when `isKeepEnabled()` still holds after `saveNow()`, and `handleDeleteEverything` runs its full reset (`wipeAllSuiteLocalState`, `setKeepEnabled(false)`, `setKeepLocalCopy(false)`, `forgetCopy`, `handleResetEmpty`, `privacy.wipedDone`) inside `afterPending` so a same-breath click on the keep switch cannot leave the button (`aria-pressed="true"`) or the status banner falsely claiming keeping is on after storage was wiped. `discardOwnLists()` itself stays unconditional.
- `src/i18n/catalogues/en/shell.ts` — `privacy.keptOffDone` now reads "Keeping a local copy is off; the stored copy and your custom sort lists were deleted."
- `src/i18n/catalogues/de/shell.ts` — "Lokales Speichern ist aus; die gespeicherte Kopie und Ihre eigenen Sortierlisten wurden gelöscht." (formal address, as the German catalogue speaks everywhere else).

## Tests

New file `src/App.privacyKeepWipe.test.tsx`, all shown red before the fix and green with it:

| Test | Pins | Before the fix |
| --- | --- | --- |
| "lets the wipe of the switch off skip when the switch is back on before an in-flight save finishes" | an async IndexedDB save held in flight across separate OFF and ON clicks — the lists stay, the switch stays on, the status confirms keeping is on | fails on base: lists deleted |
| "names the lists of the user in the notice of the switch off, in both languages" | the full English and the full German sentence, addressed formally | fails on base: old wording |
| "deletes everything even when the switch is turned on again in the same breath, keeping button and banner honest" | Delete all wins the race cleanly: storage empty, blank workbook, `aria-pressed="false"`, and `privacy.wipedDone` banner preserved | fails without the `handleDeleteEverything` / `keptOnDone` guard: button stayed pressed and banner falsely claimed keeping was on |

## Cross-cutting scan (Tier-2 gate)

- **Zero server uploads:** no `fetch`/`XMLHttpRequest`/`WebSocket`/`sendBeacon`/`EventSource` in `src` (sweep re-run on this branch); the app footer and the proof both state and check "runs locally".
- **Opt-in off by default:** `isKeepEnabled()` reads `'1'` alone; nothing writes before the user turns the switch on (`sessionStore.save`, `storeOwnLists`).
- **Stale state discarded at start:** unchanged by this fix and pinned by `App.privacy.test.tsx` ("throws away what an earlier version stored…", "throws away the sort lists an earlier version left behind…") and by the proof's `bootAfterSeed` stage on desktop and phone.
- **One-click delete-all:** wipes sort lists, undo/clipboard state and the whole session database (pinned by the existing `App.privacy.test.tsx` cases and the proof), now also pinned for the race with a same-breath switch-on.

## Real-browser proof (`npm run proof:privacy`)

PASS, unchanged from #115/#116 — the stage "the keep off takes the lists with the copy" covers the fixed path at normal timing, where the wipe runs before the switch could be turned on again (the race of #118 needs a save held across the two clicks, which only the unit-level test can stage deterministically). Eight screenshots inspected (desktop 1440×900, phone 390×844).

## Verification matrix

| Check | Command | Outcome |
| --- | --- | --- |
| Unit & UI tests | `npm test` | PASS — 221 files, 2092 tests |
| Production build | `npm run build` | PASS (`tsc -b && vite build`) |
| Tier-2 privacy proof | `npm run proof:privacy` | PASS — evidence above |
| Zero-leak hygiene | `npm run hygiene` | PASS (self-test, worktree, history) |
| DCO sign-off | `npm run dco` | PASS |
| Docs drift | `npm run docs:check-drift` | PASS — manual, in-app help, paths and secrets in step |

## Documents brought in step

- `CHANGELOG.md` — entry under Unreleased.
- `docs/wiki/Datenschutz-und-Architektur.md` — already said "the switch off takes the lists with the workbook"; stays as it is, per #117.
