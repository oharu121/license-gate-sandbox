# license-gate-sandbox

A test bed for blocking pull requests that add a dependency with a license you
cannot use commercially. It runs two checks side by side on every pull request
and opens one pull request per case, so each check's verdict is visible on the
case it was built for.

| Check | Workflow | What it reads |
| --- | --- | --- |
| `dependency-review` | [dependency-review.yml](.github/workflows/dependency-review.yml) | GitHub's dependency graph diff, through [`actions/dependency-review-action`](https://github.com/actions/dependency-review-action) with an `allow-licenses` list |
| `license-check` | [license-check.yml](.github/workflows/license-check.yml) | `pnpm -r licenses list --json` after a frozen install, judged by [scripts/license-check.ts](scripts/license-check.ts) against [scripts/license-policy.json](scripts/license-policy.json) |

Dependency review is free only on public repositories; a private one needs
GitHub Code Security. The `license-check` workflow runs anywhere Actions does.

## Cases

Both checks use the same allowlist: MIT, MIT-0, ISC, BSD-2-Clause,
BSD-3-Clause, Apache-2.0, 0BSD, Zlib, Unlicense, CC0-1.0, CC-BY-4.0,
BlueOak-1.0.0 and Python-2.0.

| Pull request | Adds | `dependency-review` | `license-check` | What it shows |
| --- | --- | --- | --- | --- |
| [#1](https://github.com/oharu121/license-gate-sandbox/pull/1) | `ms` (MIT) | pass | pass | The baseline. |
| [#2](https://github.com/oharu121/license-gate-sandbox/pull/2) | `ffmpeg-static` (GPL-3.0-or-later) | fail | fail | A direct copyleft dependency is caught by both. |
| [#3](https://github.com/oharu121/license-gate-sandbox/pull/3) | `b@2.0.1`, no `license` field | pass | pass | Both fall back to the `LICENSE` file in the package, which is MIT. |
| [#4](https://github.com/oharu121/license-gate-sandbox/pull/4) | `ffmpeg-static` behind the MIT workspace package `wrapper` | fail | pass, then fail | `pnpm licenses list` without `-r` stops at a `workspace:` link. The first run passed; the second ran after the fix. |
| [#5](https://github.com/oharu121/license-gate-sandbox/pull/5) | `ffmpeg-static` with a named exception in both checks | pass | fail | The exception works in both. `license-check` still fails on the transitive `parse-cache-control`, whose license field is the bare string `BSD`; GitHub reads it as BSD-3-Clause. |
| [#6](https://github.com/oharu121/license-gate-sandbox/pull/6) | `@ffmpeg-installer/linux-x64`, license field `GPLv3` | fail | fail | GitHub turns the free-text license into `GPL-3.0-only`. |
| [#7](https://github.com/oharu121/license-gate-sandbox/pull/7) | `ffmpeg-static` as a devDependency | fail | fail | Both cover the development scope. This workflow sets `fail-on-scopes: runtime, development, unknown`; the action's default is `runtime`. |

## Setup gotcha

Every `dependency-review` run failed on its first attempt with:

```
##[error]Forbidden - https://docs.github.com/rest/dependency-graph/dependency-review#get-a-diff-of-the-dependencies-between-commits
```

The dependency graph was off on the newly created repository. Turning on
Dependabot alerts (Settings → Advanced Security) enabled it, and every second
attempt ran normally.

## Evidence

GitHub keeps Actions logs for 90 days on a public repository, so every attempt
of every run is saved under [evidence/](evidence/), one folder per case, with
timestamps and colour codes stripped. The first line of each file links the run.
