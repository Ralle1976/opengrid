## What this changes

<!-- Describe the user-visible workbook, formula, UI, or export behaviour changed by this PR. -->

Closes #

## The gates

- [ ] `npm run build` passes (`tsc -b && vite build`)
- [ ] `npm test` passes
- [ ] `npm run docs:check-drift` passes (the app and its documentation say the same)
- [ ] `npm run hygiene` passes (`zero-leak-guard --worktree --history`)
- [ ] `npm run dco` passes (every commit carries a `Signed-off-by` trailer; merge commits are left out)
- [ ] `npm run proof` renders clean visual verification screenshots

```
build:
tests:
drift:
hygiene:
dco:
proof:
```

## Notes for the reviewer

<!-- Note any formula compatibility assumptions, edge cases, or trade-offs. -->
