# Trailmark for Codex

trailmark-codex gives Codex a memory for each project. Each repo gets a short handoff note on where the work stands, what to do next, the decisions behind it and the questions still open. The agent is reminded to refresh it after commits and PR merges, a snapshot of the repo's git state is saved before Codex compacts a long chat, and every new chat starts with the note, so you don't have to explain the project again or dig back through old chats.

It's the Codex copy of [Trailmark](https://github.com/cptjamestiberiouskirk-pixel/trailmark), tested with the ChatGPT desktop app on Windows. Install it in the app (below), or with the Codex CLI's `codex plugin add`: with Codex 0.169 on Windows, the app and `codex exec` both ran its hooks installed that way.

## What it does

- Every new chat in a repo you've set up starts with that repo's handoff, kept under 8,500 characters so Codex doesn't move it out of the chat into a file. After it come the newest 10 commits on `HEAD` since the handoff's `HEAD`, any next step one of them may already cover, and the other sessions active in the repo in the last 3 hours.
- After a commit or a merged PR, the agent is reminded to bring the note up to date. The hook reads the PowerShell or Bash command (`cd`, `Set-Location`, `git -C`, subshells, heredocs) so each commit is logged from the folder it ran in. Commits no hook saw are found in the reflog at the next checkpoint, resume or compaction and logged as `(found later)`.
- Before Codex compacts a chat, the branch, `HEAD` and changed tracked files are saved to `snapshots/<session>.md`. The desktop app runs the chat-start hook again after the compaction; whether its text reaches the compacted chat hasn't been checked.
- When your prompt says you are about to reboot, restart, shut down or close the chat ("pause for reboot", "restarting now"), the agent is asked to run `tm-checkpoint` before the turn ends, and to ignore the request when the word was about something else, such as restarting a server. It reads English only and prompts of up to 2,000 characters, so some phrasings are missed. `"pauseWatch": {"on": false}` in `.jbmem.json` turns it off.
- Every write (`write-handoff`, plus the in-place quick patches `mark-done`, `add-decision` and `set-next`) names the handoff version it started from. If another chat or session wrote in between, the write is refused with exit code 3, and the agent merges the other session's changes and writes again. On `write-handoff` and `set-next`, a write that leaves out lines added by another session seen since this one started is refused with exit code 4 unless kept, marked `[done]` or approved with `write-handoff --drop-others` (`mark-done` closes a single item directly into `archive/<YYYY-MM-DD>.md`, and `add-decision` appends to `## Decisions`).
- A resumed chat is told when another session wrote the handoff since it last saw it, and asked to re-read the note before acting.
- If you also use Claude Code or Antigravity with Trailmark in the same repo, all three read and write the same note, and so does every linked git worktree of the repo (worktrees of a bare repo each get their own). The note's `Updated:` line names the agent, session and worktree (outside the main checkout) of the last write.

## What it doesn't do

It runs no background model, makes no network requests and sends no telemetry. Each hook starts a small launcher that runs git with hardened settings and writes only a few files of its own (SECURITY.md lists them). The part that writes runs under Node's permission model, which lets it write only in the repo's memory folder and start no programs. That is what "the sandbox" means here: it is part of Node.js, works the same on Windows, macOS and Linux, and needs nothing installed besides Node. It isn't the Windows Sandbox feature, and it is separate from Codex's own sandbox. The launcher's own files include a small log of hook payload shapes in the plugin's own data folder (see "Checking how the hooks ran").

## Install

You need Node.js 24.22.1 or later (22.23.4 or 26.12.1 on those release lines), the ChatGPT desktop app with Codex mode, and the Codex CLI for the marketplace command. Install from a [downloaded release](https://github.com/cptjamestiberiouskirk-pixel/trailmark/releases), unzipped somewhere permanent that only you can write to. Steps 1 and 5 are checked against Codex's documentation and in the ChatGPT app on Windows, step 2 against the documentation only, and step 3 says what hasn't been checked yet. The handoff, its budget, the commit log, parking, pruning and the sandbox work as [docs/how-it-works.md](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/docs/how-it-works.md) describes for Claude Code; the differences are below.

1. **Add the marketplace.** The release folder holds `.agents/plugins/marketplace.json`, which lists this plugin. With the Codex CLI on PATH:

   ```text
   codex plugin marketplace add <release folder>
   ```

   The release's CLI and installer run that command for you: `./trailmark install --codex` (`.\trailmark.cmd install --codex` on Windows, or `./install.sh --codex` / `install.ps1 -Codex`). It needs neither Claude Code nor Antigravity. With no tool named, it installs for each tool whose command it finds on PATH.

   Restart the ChatGPT desktop app, open the Plugins directory, choose the **trailmark-codex** marketplace and install the plugin. Newer Codex CLIs can install it instead with `codex plugin add trailmark-codex@trailmark-codex`. With Codex 0.169 on Windows, the app (after a restart) and `codex exec` ran its hooks installed that way.

2. **Trust the hooks.** Codex runs a plugin's hooks only after you review and trust them, and again after any change to them. Each hook should read `node -e "...PLUGIN_ROOT..." trailmark --hook <name>`. In the Codex CLI, `/hooks` lists them. In the ChatGPT app they are under Settings, Hooks configuration, where you can also trust them when the app doesn't ask.

3. **Writes to the memory folder.** A checkpoint writes the handoff in Claude Code's memory folder for the repo, which is outside the workspace, so Codex asks you to approve each checkpoint write (the skills retry a refused write with escalated permissions, which is what makes Codex ask). Parking an idea, a note and a search ask too: each first saves its text in a file in that folder. That's the default and the safer choice: the approval shows the command, so you can see it's the launcher writing.

   To skip the prompts you can make the memory folder a writable root, but know the cost first: every command the agent runs may then write there, not only the launcher. A prompt-injected turn could edit `handoff.md` or `MEMORY.md` directly, past the version check, and that text is injected into every later Codex, Claude Code and Antigravity session in the repo. (It couldn't switch the sandbox off: this copy ignores `"sandbox": false` in `.jbmem.json`.) If you accept that, get the folder from the first line of `node "<launcher>" dir` and add it to `~/.codex/config.toml` (`%USERPROFILE%\.codex\config.toml` on Windows):

   ```toml
   [sandbox_workspace_write]
   writable_roots = ['<memory folder, as dir printed it>']
   ```

   Single quotes keep Windows backslashes as they are. Add one entry per repo, and don't add the whole `projects` folder, which also holds Claude Code's transcripts. If the file already has a `[sandbox_workspace_write]` table, add the entry to its list. With Codex 0.169 on Windows, Codex's unelevated sandbox honored this setting in `codex exec`; its elevated sandbox and the app weren't tried. Approving each write works too.

   On Windows a writable root has a second cost: the checkpoint then runs inside Codex's sandbox, where git can't run for it (with Codex 0.171's unelevated sandbox, a program started with its output read through a pipe fails to start). The Updated line reads `git: no facts` in place of the branch and HEAD, and the checkpoint can't look for commits no hook logged. The next checkpoint run outside the sandbox logs those, marked `(found later)`, and its Updated line has the branch and HEAD again.

4. **Windows: keep `node` from being found in a repo folder.** Every hook starts `node` by name. If Codex runs hooks through cmd.exe, cmd looks in the current folder (the repo) before PATH, so a `node.exe` or `node.cmd` committed to a repo would run in place of Node. One user setting turns that lookup off:

   ```powershell
   [Environment]::SetEnvironmentVariable('NoDefaultCurrentDirectoryInExePath', '1', 'User')
   ```

   It takes effect for programs started after the ChatGPT app restarts (next step). PowerShell doesn't do this lookup. `tools/windows/test-node-lookup.ps1` shows which lookups on a PC use the working folder, and session start warns if the Node running Trailmark lives inside the session's folder or repo.

5. **Restart the ChatGPT desktop app.** The app copies the plugin to `~/.codex/plugins/cache/<marketplace>/trailmark-codex/<version>/` and runs it from there, so it picks up new files only after a restart. The same goes after every update.

6. **Set up a repo.** If you also use Claude Code in the repo, set it up from there with `/trailmark:memory-setup`. A repo already set up from Claude Code or the Antigravity copy uses the same folder and needs nothing more. If you use only Codex in it, run the release CLI yourself in a terminal outside Codex, from the repo's top folder (`& "<release folder>\trailmark.cmd" init` in PowerShell on Windows, `"<release folder>/trailmark" init` on macOS or Linux, adding `--public` for a public repo) and type the repo folder's name when asked, or run `init --force` directly with the script in the release folder:

   ```powershell
   $env:JBMEM_CODEX_INIT = '1'
   node "<release folder>\plugins\trailmark-codex\scripts\trailmark.js" init --force
   Remove-Item Env:\JBMEM_CODEX_INIT
   ```

   On macOS or Linux: `JBMEM_CODEX_INIT=1 node "<release folder>/plugins/trailmark-codex/scripts/trailmark.js" init --force`. Keep the variable to that one command: set permanently, it would let a Codex session set up any repo on its own. `--force` is needed because, with no Claude Code session ever in the repo, the folder comes from Claude Code's naming formula and can't be confirmed. Claude Code uses the same formula, so it finds the same folder if you open the repo there later.

7. **Check it.** Start a new Codex chat in the repo and run `$tm-memory-setup` (or ask the agent to run the `tm-memory-setup` skill). It runs the sandbox check, finds the memory folder, writes a test note and confirms the session-start note arrived. From a terminal inside the repo, `"<release folder>/trailmark" doctor` (`& "<release folder>\trailmark.cmd" doctor` in PowerShell) runs the read-only release-folder, sandbox and repo checks without starting a chat.

[MANUAL.md](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/MANUAL.md), section 8, walks through the same install with more detail.

## Updating

Replace the release folder's contents with the new release, keeping the same path. Restart the ChatGPT app, open Plugins and choose Upgrade for trailmark-codex when it is offered. Codex runs its own cached copy until then. Then open the app's Settings, then Hooks configuration, and trust each hook again. Don't wait for the app to ask: on Windows, after a reinstall from the CLI (`codex plugin remove`, then `codex plugin add`), it didn't.

## Uninstalling

Uninstall trailmark-codex in the ChatGPT app first, since the app shows a plugin only through its marketplace. Then remove the marketplace:

```text
codex plugin marketplace remove trailmark-codex
```

The release's CLI and installer do that second step too: `./trailmark install --uninstall --codex` (`.\trailmark.cmd install --uninstall --codex` on Windows, or `./install.sh --uninstall --codex` / `install.ps1 -Uninstall -Codex`). Without `--codex` it uninstalls for each tool it finds, Claude Code and Antigravity included. Your notes stay in the memory folder either way. To stop using Trailmark in one repo only, delete `.jbmem.json` from that repo's memory folder. That stops it for Claude Code and Antigravity in that repo too, since all three share the folder.

## Day to day

Most of it happens on its own. To run one of these skills, type `$` and its name in a Codex chat (`$tm-checkpoint`), or ask the agent to run it by name. They have no `/` command in Codex:

| Skill | When to use it |
|---|---|
| `tm-checkpoint` | Bring the handoff up to date with a full rewrite or an in-place quick patch (`mark-done`, `add-decision`, `set-next`). Finished items move to an archive word for word |
| `tm-session-end` | Before you stop. It recovers anything the checkpoints missed and asks you to approve the final note |
| `tm-park` | Save an idea for later without cluttering the handoff |
| `tm-recall` | Search memory with BM25 and recency ranking (`--scope`, `--since`, `--limit`, `--json`), read archived items, check the size budget, undo this session's last write |
| `tm-memory-prune` | Shrink what loads in every chat |
| `tm-memory-setup` | Check that Trailmark works in this repo, or troubleshoot it |

After a long chat compacts, run `$tm-recall` (or ask the agent to run `tm-recall`) if the agent seems to have lost the thread. Whether the app puts the handoff back into a compacted chat hasn't been checked on its own.

For read-only lookups (`tm_handoff`, `tm_search`, `tm_timeline`, `tm_read`) without writing an `incoming-search-*.md` drop file, you can optionally register `node "<release folder>/plugins/trailmark-codex/scripts/trailmark.js" --mcp --repo="<abs repo path>"` as a stdio MCP server ([MANUAL.md](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/MANUAL.md), section 18; live host registration is untested in a host). No `mcp.json` is shipped, so nothing runs unless you opt in.

## Your data

The note lives in Claude Code's memory folder for the repo, under `~/.claude/projects/`, the same folder the Claude Code plugin and the Antigravity copy use, so all three share it and its `.jbmem.json`. Every linked worktree of the repo uses that folder too, while a separate clone or a worktree of a bare repo gets its own. The handoff, the archive, parked ideas and the daily log work as in the Claude Code plugin: the log keeps events (chat starts, commits, merges, compactions, refused handoff writes) and no prompt or reply text, each day's file is deleted after 90 days (`"notesKeepDays"`), and `"notes": false` in `.jbmem.json` turns it off.

Outside the memory folder, this copy:

- reads folder names in Codex's plugin cache (`%USERPROFILE%\.codex\plugins\cache`, or under `CODEX_HOME`), three levels down, to warn about a leftover `jb-memory-codex`, this plugin's name before 0.5.0. It opens no files there.
- reads Codex's own chat records (`%USERPROFILE%\.codex\sessions` and `archived_sessions`) by session ID only, and only for a chat that started in this repo, for the exit code of a commit command and for the checkpoint skill. It never reads a Claude Code transcript.
- writes `payload-shapes.log` in the plugin's data folder (see below).

## How it differs from the Claude Code plugin

| Area | Claude Code plugin | This copy |
|---|---|---|
| Skill names | `trailmark:checkpoint` and so on | `tm-checkpoint`, `tm-recall`, `tm-park`, `tm-session-end`, `tm-memory-prune`, `tm-memory-setup` |
| Setup | `trailmark:memory-setup` creates the folder | Set the repo up from Claude Code, or run `"<release folder>/trailmark" init` (`& "<release folder>\trailmark.cmd" init` in PowerShell) inside the repo in a terminal outside Codex (or `init --force` with `JBMEM_CODEX_INIT=1`) for a Codex-only repo (Install, step 6). `init` in this copy's own launcher is refused without `JBMEM_CODEX_INIT=1`, since a folder guessed inside a chat could split the handoff in two |
| Finding trailmark.js | `${CLAUDE_PLUGIN_ROOT}` in skills | Codex doesn't fill in skill text, so the chat-start note gives the launcher's full path and the session ID, and the skills use those |
| Hooks | `args` arrays, `if` filters, PostToolUseFailure | One command string per hook, the same for PowerShell, cmd and sh. The PostToolUse hook starts on every shell command and leaves at once unless it's a commit or a PR merge |
| Writing text | heredoc, or a drop file in PowerShell | Always a drop file in the memory folder (`incoming-handoff-<session id>.md`, `incoming-done-...`, `incoming-decision-...`, `incoming-next-...`, `incoming-park-...`, `incoming-note-...` or `incoming-search-...`), then `--from` (a bare `mark-done` needs no file) |
| Failed commands | PostToolUseFailure | Codex runs PostToolUse after a failed command too. Its exit code, read from the chat's record, decides: a failed commit command still logs the commits it made, with no reminder; a failed PR merge isn't logged |
| Shell | Bash or PowerShell tool | Codex calls its shell tool Bash whatever runs it. On Windows a command is read as PowerShell, the agent's default. Set `JBMEM_CODEX_SHELL=bash` if the agent runs in Git Bash or WSL |
| Chat-start message | Always shown | Codex shows it as a warning, so it's sent only for a real warning (an old Node, other Trailmark copies, a handoff cut short) |
| Size cap | 10,000 characters | 9,000: Codex moves hook output past about 2,500 tokens to a file instead of the chat |
| Commit sweep | A commit command whose hook never ran stops holding the sweep once the same thread (main conversation or subagent) finishes a later one | It holds the sweep until its 11 minutes pass, since Codex gives no subagent ID |
| After a compaction | The SessionStart hook brings the handoff and the session's snapshot back | The same SessionStart hook, which the desktop app runs after a compaction. Codex's PostCompact hook can't add text to the chat, so this copy doesn't use it |
| Commit-folder check | An `END_MISMATCH` diagnostic | None: each Codex command runs in a fresh shell and the chat's folder never moves |
| Subagent results | A reminder after a subagent's result | None: the tool hooks start only on shell commands |
| Context watch | Asks for a checkpoint as the context nears the point where Claude Code auto-compacts | None: where Codex compacts by default isn't established |
| Pause watch | Asks Claude to checkpoint when a prompt says you are about to stop, and shows you `[trailmark] Your prompt may say you are about to stop ...` | The same words ask the agent, with no message shown, since Codex shows one as a warning |

## Checking how the hooks ran

In a repo set up for Trailmark, each hook run that gets past its first checks (a chat start, a compaction, a commit or PR merge command, or a prompt the pause watch matched) adds one line to `payload-shapes.log` in the plugin's data folder (`PLUGIN_DATA`). The line has the event, the tool name, the payload's field names and types, the first word of the command when it's a common program name (git, gh, node, powershell and a few others; anything else shows as `other`), the exit code, and whether `CODEX_THREAD_ID` matches the session ID. It keeps no command text or output, nothing is logged for other repos, and the file stops growing at 256 KB. Setting `JBMEM_SHAPES` to `off`, `0`, `false` or `no`, in any case (`OFF` and `Off` count), turns it off, and nothing is written when `PLUGIN_DATA` is not an absolute path or is a network path. To find it:

```powershell
Get-ChildItem "$env:USERPROFILE\.codex" -Recurse -Filter payload-shapes.log -ErrorAction SilentlyContinue | Select-Object FullName, Length, LastWriteTime
```

Each line also has `resp=`, which describes how a tool result is built (its length, first character, which known markers it holds such as an `exit_code` field, and its JSON keys), and `transcript=`, which names the first two folders under your home that the chat record's path points into (for example `~/.codex/sessions`) and whether it has the `\\?\` prefix. Neither quotes the result or the path in full.

To see one tool result in full, create an empty file named `dump-next-tool-result` in that same folder. The result of the next commit or PR merge command in a repo set up for Trailmark is written to `tool-result-dump.txt` there (the first 3,000 characters of the command and of its result, which can hold anything the command printed), and the request file is removed. Until such a command runs, the request stays armed. The dump and the log are never written through a link or into a file with other hard links. Delete the dump once you've read it.

## What's been tested

With the ChatGPT desktop app on Windows:

- The app's Codex mode runs the plugin's hooks. SessionStart (after a new chat, a resume, a fork and a compaction), PreToolUse, PostToolUse and PreCompact all fired, run by the installed Node with the sandbox on.
- The agent's commands run in PowerShell 7. The shell tool is named `Bash` in the hooks, with the command as a string.
- A tool result is only what the command printed, with no exit code. The chat record holds each command with its exit code just before the hook runs, and the hook reads it from there, waiting briefly if the line isn't written yet. When it can't, a `gh pr merge` counts only if gh printed that it merged the pull request.
- A commit was logged, the reminder reached the agent (it checkpointed unasked), and the checkpoint skill wrote the shared handoff.
- Some paths come with the `\\?\` long-path prefix; the hook removes it before its folder checks.
- The app starts short `fork` chats next to a chat. Each gets the handoff and logs a start; they do no harm.
- `CODEX_THREAD_ID` isn't set in the hooks' environment, so the skills take the session ID from the chat-start note.

With `codex exec` 0.169 on Windows: a prompt that said "Pausing for a reboot now." got the pause watch's note, and the agent ran `tm-checkpoint` and saved the handoff. In that run git gave the hook no facts, so the saved Updated line kept the template's placeholders for the date, branch and HEAD; such a line now says `git: no facts` instead. A prompt about not restarting a server got no note.

Not checked yet: whether `writable_roots` applies under Codex's elevated sandbox on Windows or in the app (the unelevated sandbox honored it in `codex exec`, step 3), whether a compacted chat gets the handoff text back, the pause watch in the app, and anything on macOS or Linux, where the same hooks and skills are expected to work.

## Tests

```text
node --test "tests/*.test.js"
```

CONTRIBUTING.md in the repository covers keeping this copy in step with the Claude Code plugin.

## License

MIT. See LICENSE.
