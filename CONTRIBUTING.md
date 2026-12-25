# Contributing to OpenGrid

Thank you for your interest in contributing. We keep this repository focused, verifiable, and free of unverified bloat.

You can see the current state of `main` running at [opengrid.ralle1976.cloud](https://opengrid.ralle1976.cloud/) — but verify your own changes locally (`npm run dev`) before proposing them; the demo is a deployment of `main`, not a staging area.

## Ground Rules

1. **One Issue = One Focused PR:** Open or claim an issue before submitting non-trivial changes.
2. **DCO Sign-Off Required:** Sign every commit with `git commit -s` (Developer Certificate of Origin) and arm the hooks once in a clone (`git config core.hooksPath .githooks`). The `commit-msg` hook refuses a `git commit` without the trailer; `cherry-pick`, `revert` and `rebase` do not run that hook, so pass them `-s` as well. The `pre-push` hook, CI and `npm run dco` refuse a published history with an unsigned commit — the remote-tracking refs, the tags, `HEAD` and the commits a push names; a local branch that was never pushed is not read. Merge commits are left out; the commits made before the gate existed are listed in `scripts/dco-baseline.txt`, which never covers a commit made after it. A squash merge is a new commit and carries a sign-off line of its own.
3. **Clean-Room Standard:** Never submit proprietary code, copied binaries, trademarks, or copyrighted third-party assets.
4. **Tests & Reproduction Required:** Include automated tests and reproducible verification steps for every fix or feature.
5. **Zero-Leak Hygiene Gate:** Run `npm run hygiene` locally before opening a PR. The guard tests its own rules first and then scans the worktree and the history that is published or about to be (the remote-tracking refs, the tags, `HEAD` and the commits a push names), so a local branch that was never pushed blocks no push; use relative paths and keep agent workspace files out of the repository.
6. **CI and Release Gates:** `.github/workflows/ci.yml` runs build, test, the documentation drift gate, hygiene and the DCO check on every push — all must pass before review or merge. `npm run proof` and `npm run veto` need a browser and are run before a release (`docs/RELEASE_CHECKLIST.md`). Nothing is tagged, deployed or published by automation.
7. **Install from the lockfile:** Use `npm ci`. The spreadsheet library `xlsx` is not on the public npm registry in the version OpenGrid uses; the lockfile points at a tarball on the vendor's registry `cdn.sheetjs.com`, so installing needs to reach that host.
8. **Node line:** `package.json` names `engines.node` as `^22.12.0 || ^24.0.0 || >=26.0.0`, the range that `vite` 7 and `vitest` 5 accept. An older Node installs the dependencies but fails the tool chain — use a supported line.
9. **The documentation is built from the app:** The help centre, the manual pages (`public/hilfe.html`, `public/help.html`), the wiki under `docs/wiki` and the walkthroughs come from the sources in `src/help`. Write the content there, not in the pages. Run `npm run docs:build` to write the pages and `npm run docs:check-drift` to prove that the app and its documentation still say the same — the gate fails when a walkthrough, a feature of the waves G2 to G4, a wiki page or a link of the manual has drifted away from the app.
