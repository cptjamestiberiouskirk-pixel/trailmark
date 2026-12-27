# Contributing

Bug reports and fixes are welcome. For anything that could let a repo, a web page or another program run code or change memory through Trailmark, don't open a public issue. Report it privately as [SECURITY.md](SECURITY.md) describes.

## Running the tests

The tests use Node's built-in test runner, so there are no dependencies to install. Use a Node release at or above the security floor (22.23.4, 24.22.1 or 26.12.1); on an older one the sandbox check warns. From the repository root:

```text
node --test "plugins/trailmark/tests/*.test.js"
node --test "plugins/trailmark-codex/tests/*.test.js"
node plugins/trailmark/scripts/trailmark.js --sandbox-check
node plugins/trailmark-codex/scripts/trailmark.js --sandbox-check
node --test "plugins/trailmark-antigravity/tests/*.test.js"
node plugins/trailmark-antigravity/scripts/trailmark.js --sandbox-check
```

Running `node --test "tests/*.test.js"` from inside a plugin folder does the same for that copy.

The tests create throwaway repos in the temp folder and never touch your own Claude Code settings. Set `TMPDIR` (or `TEMP` on Windows) to put them somewhere else. Some tests skip themselves, most of them saying why:

- On Windows, tests that need a shell script run in place of git, or that make symbolic links (which needs Developer Mode), are skipped. So are the bash and sh steps when Git's `bin` folder isn't on PATH.
- Two tests need a filesystem that keeps raw bytes in file names, so they skip on Windows and macOS.
- The Git LFS test skips when git-lfs isn't installed.
- One test needs POSIX permissions and a user other than root.

CI (`.github/workflows/tests.yml`) runs on Linux, macOS and Windows with Node 22, 24 and 26. Every job runs each copy's test suites and the sandbox check for all three copies; the sandbox check fails the job if it prints a WARN line. The Antigravity copy's two test steps fail the job like the others. A test step also fails when a test file made more tests than reported a result: its log has a `test counts:` line for each file with both numbers. CI's test steps make this check, and so does any run of `.github/run-tests.sh` in its enforce mode, such as those of CI's "Test limits check" step. `dev/release-check.sh` and a plain `node --test` don't, so a file that passes there can still fail in CI. So write tests as top-level `test()` calls from `require('node:test')`, with `t.test()` for a subtest. The step fails for a test file that calls `describe()` or `suite()` (their `.skip`, `.todo`, `.only` and `.expectFailure` too), that loads `node:test` with `import`, that calls `test()` inside a running test, or that makes no test at all. `dev/release-check.sh` compares no counts, but it prints a WARN that names each test file that did not report its end (a test called `process.exit(0)`, say). Results can then be missing, a failed test's too, while the suite's line still reads PASS. Another WARN says when it could not check that. On Windows, CI also parses every PowerShell script with Windows PowerShell 5.1 and PowerShell 7, and runs the watchdog's own test (it reports without failing the job, since two of its checks need a desktop).

Once per run, on Linux with Node 24, a "Repository checks" step:

- checks `SHA256SUMS` (`sha256sum --quiet -c SHA256SUMS`);
- parses `install.sh` (`bash -n`);
- checks that `tools/migrate-from-jb-memory.js` parses and that its `--help` runs;
- compares the files the plugin copies share word for word (see below).

The same job also runs the PR gate's own tests, `dev/review-gate.test.js` (among other things the tiers and lenses of `dev/risk-tiers.json`, `dev/tier.js`, `dev/review-gate.js`, `dev/sign-ship.sh`, the values `auto-review.yml` shares with `review-evals.yml`, and the WARN of `dev/release-check.sh` about a test file that did not report its end), in the step "Gate tests (reports only)". Its checkout has the whole history, which one of those tests reads. For now a failing gate test adds error annotations to the job that name the test, but the job and the step's own result still read as passed; a later change makes it fail the job. Locally, run it with `dev/release-check.sh --only dev/review-gate.test.js`.

The root release CLI wrappers (`./trailmark` and `trailmark.cmd`, invoking `tools/trailmark-cli.js` for `install`, `init` and `doctor`) are covered in `tests/handoff-checks.test.js` across all three copies.

The scripts in `tools/windows` that call the model (`test-trailmark-roundtrip.ps1`, `test-trailmark-sessions.ps1`, `verify-trailmark-hooks.ps1`) check the hooks end to end with a real Claude Code. They use `claude -p` and your own account, so they aren't part of CI. MANUAL.md, section 11, lists every script and what it changes.

## The plugin copies

`plugins/trailmark-codex` and `plugins/trailmark-antigravity` are separate copies of the Claude Code plugin's code. A fix to shared code needs the same fix in every copy, and every copy's test suites must pass.

These files must be identical in all three copies, and CI fails when one differs (the list is the `for f in ...` loop in the "Repository checks" step of `.github/workflows/tests.yml`; keep it in step when you add a shared file):

```text
LICENSE
package.json
scripts/hook-milestone.js
scripts/hook-precompact.js
scripts/lib/commands.js
scripts/lib/gitbin.js
scripts/lib/gitfacts.js
scripts/lib/health.js
scripts/lib/hookio.js
scripts/lib/pausewords.js
scripts/lib/plainfile.js
scripts/mcp-server.js
tests/handoff-checks.test.js
```

The other files differ on purpose. Host-specific code lives in `scripts/lib/host.js` (Codex and Antigravity copies), `scripts/hook-context-watch.js` and `scripts/lib/contextwatch.js` (Claude Code copy), `scripts/hook-queue-reminder.js` and `scripts/lib/agywatch.js` (Antigravity copy), and the lines of `scripts/trailmark.js` marked `"Codex:"` or `"Antigravity:"`. `scripts/lib/transcript.js`, the hooks manifest (`hooks/hooks.json`, or `hooks.json` at the plugin root in the Antigravity copy), the skills (`skills/<name>` in the Claude Code copy, `skills/tm-<name>` in the other two) and the test files other than `tests/handoff-checks.test.js` differ more. Smaller host adjustments appear in `hook-session-start.js`, `hook-commit-start.js` (Claude Code and Codex copies only), `hook-pause-watch.js`, `memory.js`, `lib/paths.js` and `lib/store.js`. When you change one of these, check whether the other copies need the corresponding change.

## Sending a change

- Keep each pull request to one change, with a test that fails without it.
- Leave the version and the CHANGELOG alone: the maintainer raises the version and writes the CHANGELOG entry at the release step, for all the changes since the last release. (The plugin directory picks up a new version only when the number in `plugin.json` changes.) The Codex copy has its version in both `plugins/trailmark-codex/plugin.json` and `plugins/trailmark-codex/.codex-plugin/plugin.json`. The Antigravity copy has its version in `plugins/trailmark-antigravity/.antigravity-plugin/plugin.json`.
- Run `claude plugin validate .`, `claude plugin validate plugins/trailmark` and `claude plugin validate plugins/trailmark-codex`. With Antigravity's `agy` installed, also run `agy plugin validate --strict plugins/trailmark-antigravity`.
- Regenerate `SHA256SUMS` from the repository root, after your change is staged or committed so that `git ls-files` lists every file:

  ```text
  git ls-files | grep -v '^SHA256SUMS$' | git check-attr --stdin export-ignore | grep -v ': export-ignore: set$' | sed 's/: export-ignore: .*$//' | sort | sed 's|^|./|' | xargs sha256sum > SHA256SUMS
  ```

  `dev/release-check.sh --sums` does this and then runs CI's repository checks, sandbox checks and test suites (`--quick` skips the three long suites, one for each copy), with one summary at the end. It does not run CI's gate tests in `dev/` (run those with `--only dev/review-gate.test.js`), its test limits check, or its Windows-only PowerShell parse and watchdog steps. `CLAUDE.md`, `PLAYBOOK.md`, `LESSONS.md` and `dev/` are kept out of the release zip and out of `SHA256SUMS`.

- Keep the sandbox rule: the launcher (`scripts/trailmark.js`) writes only the few files SECURITY.md lists, and everything else is written by the script it starts under Node's permission model, inside the repo's memory folder. A new write in the launcher goes on that list. Anything new that reads a path from the memory folder or from command text treats it as untrusted, as SECURITY.md describes.

## Docs

Write plainly, in short sentences. Say what something does and what it doesn't. When a behavior was seen only on one platform or one version, say which.

Other files point at MANUAL.md by section number (sections 3, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16 and 17) and at SECURITY.md's "Known limits", so keep those numbers and headings when you edit, or update the references too.
