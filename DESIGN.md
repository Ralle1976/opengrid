# DESIGN.md — OpenGrid

## Aesthetic Direction
- **Domain & Visual Reference:** Desktop-grade spreadsheet workbench (inspired by Microsoft Excel, LibreOffice Calc, and crisp accounting ledgers with Swiss tabular typography).
- **Surface Mode:** Crisp light desktop paper with `#1b5e3f` Forest Emerald spreadsheet accent.

## Tokens
- **Canvas / Grid Surface / Header Surface:** `#fafaf8` / `#ffffff` / `#f3f2ee`
- **Border (Hairline 1px):** `#e2e0d8` (Gridlines: `#d4d8dd`, Strong divider: `#cfccc2`)
- **Text Primary / Secondary / Muted:** `#18181b` / `#474642` / `#71706a`
- **Single Accent:** `#1b5e3f` (Forest Emerald — used for top window crown, active cell ring, fill handle, active row/column header highlights, active ribbon tab, primary Export CTA, active sheet tab indicator, brand mark, selection chart SVG, and focus outlines; soft selection tint `rgba(27, 94, 63, 0.08)`, header active tint `#e3efe8`)
- **Signals (Status Only):** Success `#15803d` | Warning `#b45309` | Danger `#b91c1c`

## Typography
- **UI & Headings:** `'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif`, `600` weight on toolbar/sheet headers, `-0.02em` tracking on brand title, `10px` ribbon group captions.
- **Body / Cells:** `'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif`, `13px`, `1.4` line-height.
- **Data / Formulas / Addresses:** `'Cascadia Code', 'Consolas', 'SFMono-Regular', monospace`, `font-variant-numeric: tabular-nums`.

## Layout & Elevation
- **Desktop Workbench Stack:** Quick-Access Title Bar (`42px` with `#1b5e3f` 3px crown, Undo/Redo QAT, document title, file/privacy/palette/help actions) -> Tabbed Desktop Ribbon (`Home` | `Insert` | `Formulas` | `Data` | `View` with labeled command groups separated by `1px` vertical dividers) -> Classic Formula Bar (`32px`: Name Box + `✕` Cancel / `✓` Commit / `fx` Function Guide + monospace input) -> Full-bleed Scrollable Grid with sticky `A, B, C` / `1, 2, 3` headers, Select-All corner cell, `#d4d8dd` gridlines, `2px` active cell outline + fill handle (plus optional Find & Replace bar and Selection Chart side rail) -> Bottom Multi-Sheet Tab Strip (`30px` clean sheet tabs without inline close clutter, `+` sheet button, `Ready` status + selection telemetry + build badge) -> Local-only Privacy Footer.
- **Startup Ergonomics:** Zero unsolicited popups or blocking onboarding tours on initial load; the quick tour remains accessible on demand from Help (`?`).
- **Border & Radius Scale:** `1px` crisp hairline borders everywhere; `4px` radius on buttons/inputs, `3px` on ribbon/sheet tabs, `6px` on dialogs/popovers, `0px` on grid cells. Restrained shadows (`0 1px 3px rgba(24,24,27,0.08)` on floating bars, `0 4px 16px rgba(24,24,27,0.12)` on modal popovers).
- **Motion Rule:** `transition-colors duration-150` on interactive controls only; respect `prefers-reduced-motion`.
- **Accessibility & Contrast:** Primary text `#18181b` on `#ffffff` (`17.7:1`) and `#f3f2ee` (`15.8:1`), and accent `#1b5e3f` on `#ffffff` (`7.8:1`) exceed WCAG AA (`>= 4.5:1`). All primary state indicators pair color with text, icon, or border geometry.

## Forbidden in This Repo
- Zero blue/purple/indigo gradients, zero ambient glow orbs, zero Sparkle-Hero + 3-card clones, zero `rounded-2xl` card stacks, zero `transition-all`.
