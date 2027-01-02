# Fix Record — Security Audit Batch 4: #122, #123, #124, #125

- **Issues:** [#122](https://github.com/Ralle1976/opengrid/issues/122), [#123](https://github.com/Ralle1976/opengrid/issues/123), [#124](https://github.com/Ralle1976/opengrid/issues/124), [#125](https://github.com/Ralle1976/opengrid/issues/125)
- **Base:** `main` @ `7f8c4e3` ("Merge the fix for a sort list made with Keep off (#116)")
- **Merge:** pull request [#130](https://github.com/Ralle1976/opengrid/pull/130), merge commit `e603ac6`
- **Scope:** the deploy template, the dependency tree, the zero-leak guard, the workflows of the repository — and the gates of the repository that hold all four of them.

## Root cause

Four findings, one habit: the repository describes what it does in prose, and the prose is one step ahead of the machine. The deploy template served the app over plain HTTP while the live target terminated TLS at nginx and sent the header of the strict transport — the template was a copy of an older state of the same server. The dependency tree was watched by a person who remembers to run an audit, and the one dependency that is not on the registry was watched by nobody at all. The zero-leak guard knew four names of a key and demanded quotes around a value, so the shapes a credential takes in a config file, a compose file or a workflow all passed it. And the workflows of the repository honoured the skip markers of GitHub, while `main` asked for no result — so the gates were opt-out.

## Gate S — cross-cutting scan

| Lens | Result |
| --- | --- |
| Common cause | The gates of the repository were described in `SECURITY.md`, `CONTRIBUTING.md` and `docs/SPEC_WALL.md`, and the machine kept an older state. The four findings touch four different files and one habit; the habit is fixed in the places where it was written down: the ledger of the gates (`docs/ACCEPTANCE_TESTS.md`, AT-86), the release checklist and the contribution guide. |
| Sibling routes | The template has a second port and a fourth location (the videos, the file that names the commit the bundle was built from) that the finding named only in part — all of them are refused or answered with a 404 now. The guard has a second scanner (`scripts/lib/drift.mjs`) with a list of secrets of its own; it is narrower than the guard and stays so, the drift gate watches the app and its documentation, the guard watches the repository. The wiki check, the DCO check and the hygiene check read the same history and are untouched. |
| Auth / RBAC | Not applicable: the app is local-first and has no accounts. The permission of the jobs stays at `contents: read`, and the token of the job no longer stays in the checkout. |
| Side effects | The nightly run of the workflows costs two minutes of runner time a day. The audit of the tree stops the build on an advisory in a package that does not ship — the repository has done that before, with the advisory of the toolchain of #88. A missing file of the site is answered with a 404 instead of the page of the app: an uptime check that counted the answer of the app as an answer of the file sees the truth now. |
| Import cycle | None: the new files stand beside the old ones (`src/core/zeroLeakGuardHarness.ts` is used by the two tests of the guard, and by neither of them alone). |

## Fix

| File | Change |
| --- | --- |
| `deploy/nginx.conf` | Two blocks: the plain port sends every request to the encrypted one (apart from the challenge of the certificate authority), the encrypted port carries TLS 1.2 and TLS 1.3 and the header of the strict transport. A dotfile is refused with a 404; the hashed files of the bundle, the videos and the file that names the commit the bundle was built from are answered with a 404. |
| `.github/dependabot.yml` | The npm tree is watched as well; the spreadsheet library is left out, because a version of it cannot be pulled from the registry. |
| `.github/workflows/ci.yml` | The audit of the dependency tree (the bundle and the toolchain), a schedule and a run by hand, and the token of the job out of the checkout. |
| `.github/workflows/zero-leak-hygiene.yml` | A schedule and a run by hand, and the token of the job out of the checkout. |
| `.github/workflows/dependency-watch.yml` | New: the watch of the dependency that is not on the registry, once a week. |
| `scripts/sheetjs-version-check.mjs` | New: reads the version out of the tarball of the latest release of the vendor and names the release that is newer. The tarball is read in the memory of the script. |
| `scripts/zero-leak-guard.mjs` | The rule of a written credential knows the names of a password, a client secret and a bearer token, takes the value with or without quotes and with the characters a generated password is made of; a rule of its own for a JSON Web Token and for the tokens of npm, of GitLab and of Google; the internal hostnames of a corporate network are refused. The self-test asks every sample of a rule to be caught, not one of them. |
| `src/core/zeroLeakGuardShapes.test.ts`, `src/core/zeroLeakGuardHarness.ts` | New: the shapes a credential takes, and the harness both tests of the guard run in. |
| `src/core/cspPolicy.test.ts` | Pins the transport, the header, the redirect, the refusal of the dotfile and the 404 of a missing file. |
| `src/core/ciGates.test.ts`, `src/core/sheetjsVersion.test.ts` | New: the triggers, the permission and the audit of the workflows, and the watch of the vendor against a server of its own. |
| `SECURITY.md`, `CONTRIBUTING.md`, `docs/RELEASE_CHECKLIST.md`, `docs/SPEC_WALL.md`, `CHANGELOG.md`, `docs/ACCEPTANCE_TESTS.md` | The description of the gates follows the machine: the header table of the live target with the date of the read (2027-01-02), the policy of the template and how it is stricter, the audit and the watch of the dependencies, the checks `ci` and `hygiene` that `main` asks for, and the new criterion AT-86. |

No UI, layout, CSS or i18n string changed.

## Tests

| Test | Without the fix |
| --- | --- |
| `src/core/cspPolicy.test.ts` — the transport of the deploy template | The template had no encrypted port, no header of the strict transport, no redirect, no refusal of a dotfile and no 404 for a missing file. |
| `src/core/zeroLeakGuardShapes.test.ts` — the shapes a credential takes | A password, a client secret, a bearer token, a JSON Web Token, a token of npm, of GitLab or of Google and a hostname of a corporate network all passed the guard. |
| `src/core/ciGates.test.ts` — the workflows | Neither workflow ran on a schedule, neither left the token of the job out of the checkout, and no workflow audited the dependency tree. |
| `src/core/sheetjsVersion.test.ts` — the watch of the vendor | Nothing compared the pinned version with the latest release of the vendor. |
| `src/core/acceptanceCoverage.test.ts` | AT-86 had no entry and no evidence. |

## Gates

| Gate | Command | Result |
| --- | --- | --- |
| Tests | `npm test` | 220 files, 2088 tests, green |
| Build | `npm run build` | green |
| Zero-leak | `npm run hygiene` | `[ZERO-LEAK-GUARD] PASS (self-test, --worktree, --history)` |
| Documentation drift | `npm run docs:check-drift` | "the app and its documentation say the same" |
| Wiki | `npm run docs:check-wiki` | the wiki of the repository has no pages yet; the gate names that one step and passes |
| Audit of the dependencies | `npm audit --omit=dev --audit-level=high`, `npm audit --audit-level=low` | 0 known vulnerabilities, in the bundle and in the toolchain |
| Rendered proof | `npm run proof` | `"status": "PASS"` |

## Deliberate deviations

Three points of the findings were not carried out as they were written, and the reasons belong here.

- **`test` is not one of the internal hostnames.** The repository names its own test files `*.test.ts(x)`, and `SECURITY.md` and `docs/RELEASE_CHECKLIST.md` quote those paths. A rule that caught `example.test` would flag the documentation of the repository itself; `corp`, `intranet` and `private` are refused, `test` is not.
- **No comment above the spreadsheet library in `package.json`.** `scripts/build-wiki-pages.mjs` reads the manifest with `JSON.parse`, and so does the build; a comment in the file would break both. The reason why the registry version is not used stands in `CONTRIBUTING.md`, in `SECURITY.md` and in the head of the script that watches the library.
- **No rule for the identifier of an internal run.** Such an identifier is in the message of the merge commits of the published history and in the reports of the earlier audit batches, so a rule that caught it would refuse every scan of the history until that history is written anew. The identifiers are kept out of the documents of this batch by hand, and the finding names the question as one for the maintainer.

## One thing that was broken before and had to be repaired

The build of the repository was red before this batch: the DCO gate reads every commit a remote holds, and a branch of an earlier audit run that was never merged into `main` carried one commit without a sign-off. The gate refused the history, and with it every push and every pull request — the runs of the workflows on `main` have been red since 2027-01-01. The commit was signed and the branch was pushed again, with the same content and the same message; the gate is green now and no commit of the history of `main` was touched.
