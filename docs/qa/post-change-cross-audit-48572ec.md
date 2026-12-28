# Post-Change Cross-Audit (`48572ec`)

- **Target:** `main` @ `48572ec` (`Merge docs/qa post-change cross-audit (c2624ec)`)
- **Scope:** Full 5-stage closed-loop QA cross-audit of the repository at `48572ec`:
  Gate S cross-cutting scan (storage, network, responsive CSS, modal/keyboard/touch surfaces),
  production build, full unit/UI test suite, buyer-veto E2E suite, privacy proof, guided E2E
  workflow & multi-viewport DOM/bounding-box audit (Desktop QHD/FHD, Tablet portrait/landscape,
  Smartphone portrait/landscape, `light` and `dark` color schemes, English and German UI),
  visual inspection of rendered screenshots, documentation drift gate, Zero-Leak hygiene guard,
  and DCO check.
- **Change under audit:** `docs/qa/post-change-cross-audit-c2624ec.md` and two audit screenshots
  (no application source or build configuration changes in `48572ec`).

## Verification Matrix

| Check | Command | Outcome | Notes |
| --- | --- | --- | --- |
| Build | `npm run build` | PASS | `tsc -b && vite build` clean (`5.76s`) |
| Unit & UI Tests | `npm test` | PASS | 213 files, 1958 tests, 0 failures |
| Buyer Veto E2E | `npm run veto` | PASS | 41 of 41 objections overruled against production build |
| Privacy Proof | `npm run proof:privacy` | PASS | Opt-in local persistence OFF by default, legacy remains discarded, 1-click Delete All verified in Chromium (desktop & phone) |
| Guided E2E & Layout | Playwright (preview) | PASS (known open issues) | 6 viewports (`2560x1440`, `1920x1080`, `820x1180`, `1180x820`, `393x852`, `852x393`) + DE/dark workflow: 0 console/page errors, 0 horizontal overflow, 0 `elementFromPoint` obstructions; version badge `v0.3.0 · 48572ec` visible |
| Docs Drift | `npm run docs:check-drift` | PASS | App and documentation in step |
| Zero-Leak Hygiene | `npm run hygiene` | PASS | Worktree + published history + `HEAD` clean |
| DCO Sign-Off | `npm run dco` | PASS | 37 commits checked, 2 in baseline |
| Wiki Sync | `npm run docs:check-wiki` | PASS (note) | Reports the GitHub Wiki as not initialized yet (`#65`) |

## Visual & Layout Findings

- Rendered screenshots inspected in `post-change-cross-audit-48572ec/`:
  - `desktop-fhd.png` (`1920x1080`, English, light)
  - `desktop-dark-workflow.png` (`1440x900`, German, `prefers-color-scheme: dark`, sample workbook + added sheet + `=SUMME(10;20)`)
  - `tablet-portrait.png` (`820x1180`, English)
  - `phone-portrait.png` (`393x852`, English)
  - `phone-landscape.png` (`852x393`, English)
- No clipped text, overlapping chrome bars, or horizontal page overflow observed in any viewport.
- `prefers-color-scheme: dark` renders with the light palette (`--os-canvas: #fafaf8`), preserving contrast and legibility.

## Open Pre-Existing Issues Confirmed (No New Issues)

No new regressions were introduced by `48572ec`. Previously filed open issues remain tracked:

- `#64`, `#66`–`#70`: previously resolved in `19f194d` (PR `#71`); still open in issue tracker.
- `#65`: GitHub Wiki `Home` page not yet initialized.
- `#74`: `--og-text-muted` contrast on `--og-header` below WCAG AA 4.5:1.
- `#75`: Tablet (`820x1180`, `1180x820`) and phone-landscape (`852x393`) touch targets under 44x44 px (confirmed in DOM measurement: 18–20 controls at 28–34 px; phone portrait `393x852` has 0 controls under 44 px).
- `#76`: `CommandPalette` has no clickable Close button (Escape-only on touch).
- `#77`: `viewport-fit=cover` in `index.html` without `env(safe-area-inset-*)` CSS.
- `#79`–`#81`: Text-import dot-grouped percent locale (`#79`), wiki-sync clone-failure classification (`#80`), and integer percent format loss on text import (`#81`).
