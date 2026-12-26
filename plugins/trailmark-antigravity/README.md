# Trailmark for Antigravity

`trailmark-antigravity` gives Antigravity a memory for each project. Each repo gets a short handoff note on where the work stands, what to do next, the decisions behind it and the questions still open. The agent is reminded to refresh it after commits and PR merges, and every new conversation starts with it, so you don't have to explain the project again or dig back through old conversations.

It is the Antigravity copy of [Trailmark](https://github.com/cptjamestiberiouskirk-pixel/trailmark). This plugin ships no `mcp_config.json`, so no MCP server starts unless you register `scripts/trailmark.js --mcp` yourself ([MANUAL.md](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/MANUAL.md), section 18). It also ships no `agents/`, `commands/` or `rules/` folders.

## What it does

- Every new conversation in a repo you have set up starts with that repo's handoff note, injected through `SessionStart` with a banner starting `[trailmark] Antigravity copy of trailmark.`. After the handoff come the newest 10 commits on `HEAD` since the handoff's `HEAD`, any next step one of them may already cover, and the other sessions active in the repo in the last 3 hours.
- After a `git commit` or `gh pr merge` through `run_command`, the hook logs the event and queues a checkpoint reminder for the next `PreInvocation` model call. It reads the command text (`cd`, `Set-Location`, `git -C`, subshells, heredocs) so each commit is logged from the folder it ran in. Commits no hook saw are found in the reflog at the next checkpoint and logged as `(found later)`.
- When your input says you are about to reboot, restart, shut down or close the session ("pause for reboot", "restarting now"), `PreInvocation` asks the agent to run `tm-checkpoint` before the turn ends, and to ignore the request when the word was about something else, such as restarting a server. It checks each new input once, reads English only and inputs up to 2,000 characters. `"pauseWatch": {"on": false}` in `.jbmem.json` turns it off.
- Every write (`write-handoff`, plus the in-place quick patches `mark-done`, `add-decision` and `set-next`) names the handoff version it started from. If another conversation or session wrote in between, the write is refused with exit code 3, and the agent merges the other session's changes and writes again. On `write-handoff` and `set-next`, a write that leaves out lines added by another session seen since this one started is refused with exit code 4 unless kept, marked `[done]` or approved with `write-handoff --drop-others` (`mark-done` closes a single item directly into `archive/<YYYY-MM-DD>.md`, and `add-decision` appends to `## Decisions`).
- If you also use Claude Code or Codex with Trailmark in the same repo, all three share the same handoff note in the same memory folder, and so does every linked git worktree of the repo (worktrees of a bare repo each get their own). The note's `Updated:` line names the agent that wrote it last (`by Antigravity`, `by Claude Code` or `by Codex`), with its session and worktree (outside the main checkout).
- A resumed conversation is told when another session wrote the handoff since it last saw it, if Antigravity reports the start as a resume. Whether it does has not been checked yet.
- Before each model call, `PreInvocation` reads the conversation's context size from its transcript and asks the agent to run `tm-checkpoint` as it nears the point where Antigravity compacts it: at 85%, 90% and 95% of that point by default, or at the percentages `contextWatch.steps` in `.jbmem.json` gives. The point is built in for `gemini-4-carbon-medium` (510,000 tokens); for another model set it in `.jbmem.json` (`"contextWatch": {"points": {"<model>": <tokens>}}`), or it is taken from how far that model ran before the conversation's latest compaction. After a compaction, the next model call gets the handoff back once, with the commits since it. `"contextWatch": {"on": false}` turns the requests off.
- Antigravity has no compaction hook, so no snapshot is saved before a compaction.

## What it doesn't do

It runs no background model, makes no network requests and sends no telemetry. No `mcp_config.json` is bundled; `scripts/mcp-server.js` runs only if you opt in by registering `scripts/trailmark.js --mcp`, under `node --permission` with read-only grants and zero write access. Each hook starts a small launcher that runs git with hardened settings and passes writes to a sandboxed script running under Node's permission model (`node --permission`), which lets it write only in the repo's memory folder and start no programs.

Queued milestone reminders and the `PreInvocation` once-per-input marker are stored inside the repo's memory folder through the sandboxed writer (`memory.js` and `store.js`). Unlike the Codex copy, this copy does not write `payload-shapes.log` or `tool-result-dump.txt` to `PLUGIN_DATA`.

## Install

You need Node.js 24.22.1 or later (22.23.4 or 26.12.1 on those release lines), Antigravity (the desktop IDE or the `agy` CLI) and git (recommended). Install from a [downloaded release](https://github.com/cptjamestiberiouskirk-pixel/trailmark/releases), unzipped somewhere permanent that only you can write to. The handoff, its budget, the commit log, parking, pruning and the Node sandbox work as [docs/how-it-works.md](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/docs/how-it-works.md) describes; the Antigravity differences are below.

1. **Install the plugin locally.** From the release folder, run:

   ```text
   agy plugin install ./plugins/trailmark-antigravity
   ```

   Or run `./trailmark install --antigravity` (`.\trailmark.cmd install --antigravity` on Windows, or `./install.sh --antigravity` / `install.ps1 -Antigravity`). It needs neither Claude Code nor Codex. It checks Node and the folder's permissions, runs the sandbox check and `agy plugin validate --strict`, then runs that install. It doesn't install over a copy that is already there: it stops, or only warns when `agy` was found rather than named, and gives the update command (Updating, below).

   You can verify the plugin layout before installing with `agy plugin validate --strict ./plugins/trailmark-antigravity`. On Windows, `agy plugin install` (1.5.19) sometimes stops with `Access is denied` while it renames a folder under `~/.gemini/config/plugins/.install-<id>/`. Remove the leftover folder and run the install again: in pwsh, `Remove-Item -Recurse -Force ~/.gemini/config/plugins/.install-*`.

2. **Writes to the memory folder (Antigravity terminal sandbox).** Trailmark stores each repo's handoff in Claude Code's shared memory folder under `~/.claude/projects/<project>/memory/`, which is outside the workspace. Antigravity's terminal sandbox blocks writes outside the workspace by default, so checkpoints, parks, notes and searches ask for non-workspace file access approval (`BypassSandbox`) when running the launcher. Approving each write prompt keeps write access limited to the launcher command you can see.

3. **Windows: keep `node` from being found in a repo folder.** Every hook starts `node` by name. Set `NoDefaultCurrentDirectoryInExePath=1` for your user ([MANUAL.md](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/MANUAL.md), section 9) and restart Antigravity so new processes pick it up:

   ```powershell
   [Environment]::SetEnvironmentVariable('NoDefaultCurrentDirectoryInExePath', '1', 'User')
   ```

4. **Set up a repo.** If you also use Claude Code in the repo, set it up from Claude Code with `/trailmark:memory-setup`; Antigravity shares that same memory folder automatically. If you use only Antigravity in the repo, run the release CLI from the repo's top folder in a terminal outside Antigravity (`& "<release folder>\trailmark.cmd" init` in PowerShell on Windows, `"<release folder>/trailmark" init` on macOS or Linux, adding `--public` for a public repo) and type the repo folder's name when asked, or run `init --force` directly with the script in the release folder:

   ```powershell
   $env:JBMEM_ANTIGRAVITY_INIT = '1'
   node "<release folder>\plugins\trailmark-antigravity\scripts\trailmark.js" init --force
   Remove-Item Env:\JBMEM_ANTIGRAVITY_INIT
   ```

   On macOS or Linux:

   ```bash
   JBMEM_ANTIGRAVITY_INIT=1 node "<release folder>/plugins/trailmark-antigravity/scripts/trailmark.js" init --force
   ```

   Keep `JBMEM_ANTIGRAVITY_INIT=1` to that one command. Set permanently, it would let an Antigravity conversation set up any repo on its own. `--force` is needed because, with no Claude Code session ever in the repo, the folder path comes from Claude Code's naming formula and can't be confirmed. Claude Code uses the same formula, so it finds the same folder if you open the repo there later.

5. **Check it.** Start a new Antigravity conversation in the repo and run `/tm-memory-setup` (or ask the agent to run the `tm-memory-setup` skill). It runs the sandbox check, finds the memory folder, writes a test note and confirms the session-start note arrived. From a terminal inside the repo, `"<release folder>/trailmark" doctor` (`& "<release folder>\trailmark.cmd" doctor` in PowerShell) runs the read-only release-folder, sandbox and repo checks without starting a conversation.

[MANUAL.md](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/MANUAL.md), section 17, covers the same install and daily use.

## Updating

Replace the release folder's contents with the new release, keeping the same path, and re-run:

```text
agy plugin install ./plugins/trailmark-antigravity
```

Antigravity installs a copy of the plugin into its plugin directory, so re-running install updates the active copy.

## Uninstalling

```text
agy plugin uninstall trailmark-antigravity
```

The release's CLI and installer do the same with `./trailmark install --uninstall --antigravity` (`.\trailmark.cmd install --uninstall --antigravity` on Windows, or `./install.sh --uninstall --antigravity` / `install.ps1 -Uninstall -Antigravity`). Your notes stay in `~/.claude/projects/<project>/memory/`. To stop using Trailmark in one repo only, delete `.jbmem.json` from that repo's memory folder. That stops Trailmark for Claude Code and Codex in that repo too, since all share the folder.

## Day to day

Most of it happens on its own. Antigravity exposes each skill as `/<skill-name>`, or you can ask the agent to run it:

| Skill | When to use it |
|---|---|
| `tm-checkpoint` | Bring the handoff up to date with a full rewrite or an in-place quick patch (`mark-done`, `add-decision`, `set-next`). Finished items move to an archive word for word |
| `tm-session-end` | Before you stop. It checks what recent checkpoints may have missed and asks you to approve the final note |
| `tm-park` | Save an idea for later without cluttering the handoff |
| `tm-recall` | Search memory with BM25 and recency ranking (`--scope`, `--since`, `--limit`, `--json`), read archived items, check the size budget, undo this session's last write |
| `tm-memory-prune` | Shrink what loads in every conversation |
| `tm-memory-setup` | Check that Trailmark works in this repo, or troubleshoot it |

For read-only stdio lookups (`tm_handoff`, `tm_search`, `tm_timeline`, `tm_read`) without writing an `incoming-search-*.md` drop file, [Antigravity's MCP page](https://antigravity.google/docs/mcp) gives the global file `~/.gemini/config/mcp_config.json` (`%USERPROFILE%\.gemini\config\mcp_config.json` on Windows), where you can optionally register `node` with `["<release folder>/plugins/trailmark-antigravity/scripts/trailmark.js", "--mcp", "--repo=<abs repo path>"]` ([MANUAL.md](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/MANUAL.md), section 18; live `mcp_config.json` loading and terminal sandbox prompt behavior in Antigravity are untested in a host).

## Your data

The handoff lives in Claude Code's shared memory folder for the repo under `~/.claude/projects/`, the same folder the Claude Code and Codex plugins use, so all share it and its `.jbmem.json`. Every linked worktree of a repo resolves to the same memory folder through the repo's shared `.git` (`git rev-parse --git-common-dir`), while a separate clone, or a worktree of a bare repo, gets its own.

The daily log in `notes/` records events (conversation starts, commits, merges, refused handoff writes) and no prompt or reply text. Each day's file is deleted after 90 days (`"notesKeepDays"`), and `"notes": false` in `.jbmem.json` turns it off.

Outside the memory folder, the `transcript` command reads only this conversation's own folder under Antigravity's brain folders (`$ANTIGRAVITY_HOME/brain`, default `~/.gemini/antigravity/brain`, and non-link `~/.gemini/antigravity*/brain` folders (up to 32 brain folders in all, counting the first; the others are looked for among the first 1,024 entries in `~/.gemini`)), never Claude Code or Codex transcripts. This copy writes no `PLUGIN_DATA` shape log.

## Event gaps and how it differs from the Claude Code plugin

| Area | Claude Code plugin | This copy |
|---|---|---|
| Skill names | `trailmark:checkpoint` and so on | `tm-checkpoint`, `tm-recall`, `tm-park`, `tm-session-end`, `tm-memory-prune`, `tm-memory-setup` (invoked as `/tm-...`) |
| Hooks file | `hooks/hooks.json` | `hooks.json` at the plugin root, using relative `./scripts/trailmark.js` paths |
| Setup | `trailmark:memory-setup` creates the folder | Set the repo up from Claude Code, or run `"<release folder>/trailmark" init` (`& "<release folder>\trailmark.cmd" init` in PowerShell) inside the repo (or `init --force` with `JBMEM_ANTIGRAVITY_INIT=1`) for an Antigravity-only repo (Install, step 4) |
| Finding trailmark.js | `${CLAUDE_PLUGIN_ROOT}` in skills | The session-start note includes a `Launcher:` line with the full path and session ID, and the skills use those |
| Writing text | Heredoc, or a drop file in PowerShell | Always a drop file in the memory folder (`incoming-handoff-<session id>.md`, `incoming-done-...`, `incoming-decision-...`, `incoming-next-...`, `incoming-park-...`, `incoming-note-...`, `incoming-search-...`), then `--from` (a bare `mark-done` needs no file) |
| Start-folder record (`PreToolUse`) | Records where a commit command starts (`pending/<id>.json`) | None. Antigravity's `PreToolUse` requires a `decision` field where `"allow"` would auto-approve `run_command`, and each `run_command` runs in a fresh shell. `PostToolUse` instead resolves `args.Cwd` against `workspacePaths[0]` (when local, under 4,096 characters both raw and resolved, and not Windows drive-relative such as `C:sub`), or uses `workspacePaths[0]` when `args.Cwd` is omitted; otherwise the start folder is unknown. Without a `PreToolUse` time or `duration_ms`, an empty `error` uses the 11-minute (default) no-duration reflog window (and external commit folders join without a command-start floor). On a non-empty `error`, `PostToolUse` logs only commits with git's `[<branch> <sha>] ` header in `error`; other reachable, unamended commits within 24 hours in the workspace repo or tracked commit folders are swept on `write-handoff --session` (`tm-checkpoint` / `tm-session-end`) or a resumed `SessionStart` |
| Milestone reminders (`PostToolUse`) | Injected immediately on `PostToolUse` | Antigravity's `PostToolUse` cannot inject steps and receives no tool output or exit code (only an optional `error`). The hook logs the commit and queues the reminder inside the memory folder; the next `PreInvocation` hook drains and injects it. Each conversation keeps the 6 newest notes, and a note not shown within 30 minutes is dropped. A sandbox refusal while the hook logs is queued as a fixed note, without its path |
| Pre-compaction (`PreCompact`) | Saves a git-state snapshot before compaction | Not available: Antigravity has no compaction hook event. The context watch asks for a checkpoint before a compaction and hands the handoff back after one |
| Context watch | Asks for a checkpoint as context nears Claude Code's auto-compaction point | On `PreInvocation`, from Antigravity's own transcript: asks at the `contextWatch.steps` percentages (85%, 90% and 95% by default) of the model's compaction point (built in for `gemini-4-carbon-medium`, set in `contextWatch.points`, or learned from the conversation's latest compaction), and hands the handoff back after a compaction |
| Pause watch | Fires on `UserPromptSubmit` | Fires on `PreInvocation`, checking `lastUserInput` at most once per new input |
| Subagent results | Reminder after a subagent finishes | None: tool hooks match `run_command` only |
| Missing `workspacePaths` | Uses hook payload `cwd` | Plugin hooks run with their process cwd at the plugin folder. If `workspacePaths` is missing or empty, the hook exits 0 with `{}` and never falls back to `process.cwd()` |
| Commit sweep | Clears a stalled `PreToolUse` record once the same thread finishes a later commit | Writes no `PreToolUse` records of its own; when sweeping a shared memory folder, a Codex record without a subagent ID (or a record left by an older Antigravity copy) holds the sweep until its 11 minutes pass |
| Warnings meant for you | Sent as `systemMessage`, shown to you only | Sent in `metadata.user_markdown`, which Antigravity's hooks documentation says the app shows to you and never to the model. Not yet checked in a running Antigravity |

## Tests

From the root of a clone of the repository (the release zip has no `dev/` folder), run tests in Git Bash through `dev/release-check.sh --only <test file>`:

```bash
dev/release-check.sh --only plugins/trailmark-antigravity/tests/handoff-checks.test.js
node plugins/trailmark-antigravity/scripts/trailmark.js --sandbox-check
```

## License

MIT. See [LICENSE](LICENSE).
