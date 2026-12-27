# QA Module Audit — Toolbar, Dialogs, Contrast & Layout

- **Module ID:** `toolbar-dialogs-omniparser`
- **Baseline Commit:** `19f194d` (PR #71)
- **Date:** 2026-12-27
- **Tooling:** Deterministic Gate S scan, `tsc -b && vite build`, `vitest run`, Playwright Chromium (`--mute-audio`) DOM bounding-box / `elementFromPoint` / contrast / screenshot inspection across Universal Device Matrix (`393x852`, `852x393`, `820x1180`, `1180x820`, `1920x1080`, `2560x1440`, light & `prefers-color-scheme: dark`). Note: OmniParser V2 and SubQ are not installed on this runner; visual & bounding-box checks were performed directly via Playwright DOM measurements and `read_file` screenshot inspection.

## 1. Build & Unit Tests
- `npm run build` (`tsc -b && vite build`): **PASS**
- `npm test` (`vitest run`): **211/212 files passed (1951/1952 tests)**; the single failure in `src/core/wikiSync.test.ts` is the already-tracked Windows error-string issue (#73).

## 2. E2E Visual & Layout Summary
- **Desktop (`1920x1080`, `2560x1440`, `1440x900` dark):** Zero horizontal/vertical document overflow, zero sibling button occlusion, clean `1px` hairline borders, `#1b5e3f` Forest Emerald accent, zero console/page errors.
- **Mobile & Tablet (`393x852`, `852x393`, `820x1180`, `1180x820`):** Zero horizontal document overflow and zero console/page errors, but 4 concrete accessibility/layout gaps were confirmed and filed as GitHub issues.

## 3. Confirmed Findings & Filed Issues

| Issue | QA Key | Summary |
| :--- | :--- | :--- |
| #74 | `qa-key:a11y:text-muted-contrast-below-aa-on-header` | `--os-text-muted` / `--og-text-muted` (`#71706a`) has `4.43:1` contrast on `--og-header` (`#f3f2ee`, e.g. `.og-build-version`) and `4.05:1` on `--og-header-hover` (`#eae8e1`), below WCAG AA `4.5:1`. |
| #75 | `qa-key:a11y:tablet-and-landscape-touch-targets-under-44px` | Touch-target sizing (`>= 44x44 px`) is missing for coarse-pointer Tablets (`820x1180`, `1180x820` — 48-51 controls at `24-28px`), Phone Landscape (`852x393` — 30-49 controls at `24-30px`), `.og-swatch` (`32x32 px` on phone), and `.og-validation-type-btn` (`38.5x44 px` on phone). |
| #76 | `qa-key:a11y:command-palette-escape-only-no-close` | `src/components/CommandPalette.tsx` only renders `<span className="og-kbd">Esc</span>` and has no clickable Close/Cancel button (`>= 44x44 px` on touch), creating an Escape-only trap on touch devices. |
| #77 | `qa-key:layout:missing-safe-area-insets-with-viewport-fit-cover` | `index.html` declares `viewport-fit=cover`, but `src/styles/` has zero `env(safe-area-inset-*)` rules for `.og-topbar`, `.og-statusbar`, `.og-popover-backdrop`, and `.og-tour`. |
