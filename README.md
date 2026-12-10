<div align="center">

<img src="docs/icon-animated.svg" alt="Trailmark icon" width="96" height="96">

# Trailmark

**Shared per-project memory for Claude Code, Codex and Antigravity. Parallel sessions and linked worktrees share one version-checked `handoff.md` with full checkpoints, in-place quick patches and BM25 `recall` search. Writes run through a zero-daemon `node --permission` writer, with a release-folder `trailmark` CLI for install, setup and health checks (see [Host differences](#host-differences)).**

[![tests](https://github.com/cptjamestiberiouskirk-pixel/trailmark/actions/workflows/tests.yml/badge.svg)](https://github.com/cptjamestiberiouskirk-pixel/trailmark/actions/workflows/tests.yml)
[![License: MIT](docs/badges/license-mit.svg)](LICENSE)
[![Claude Code](docs/badges/agent-claude-code.svg)](plugins/trailmark/README.md)
[![Codex](docs/badges/agent-codex.svg)](plugins/trailmark-codex/README.md)
[![Antigravity](docs/badges/agent-antigravity.svg)](plugins/trailmark-antigravity/README.md)

[Why](#why) | [How it differs](#how-trailmark-differs-from-background-observer-memory-plugins) | [Features](#features) | [Architecture](#architecture) | [What you need](#what-you-need) | [Install](#install) | [Quick start](#quick-start) | [Host differences](#host-differences) | [Documentation](#documentation)

</div>

<div align="center">
  <img src="docs/hero-demo.svg" alt="Animated terminal walkthrough of Trailmark: SessionStart prints the handoff status and sandbox state, two sessions checkpoint against the same handoff.md, a stale write is refused with exit code 3, a write that leaves out the other session's line is refused with exit code 4, the merged write is saved with a new version, and mark-done closes item 1 in place into the daily archive" width="880">
  <p><em>Two sessions sharing one <code>handoff.md</code>: version check (exit code 3), per-session line guard (exit code 4), atomic save, and in-place <code>mark-done</code> quick patch.</em></p>
</div>

## Why

A new Claude Code, Codex or Antigravity session starts cold. After a `/clear`, a restart or a compaction you explain the project again, or the agent rereads the code and sometimes redoes a fix that was already committed. And when you run more than one session or agent in the same repo at once, one agent has no safe way to see what the other just changed without overwriting its notes.

Claude Code's own memory keeps stable facts about a project. Trailmark adds the live state register that changes from session to session: what was just done, what comes next, the decisions behind it and the questions still open. Hooks remind the agent to update the note at milestones and before reboots (and before compaction in Claude Code and Antigravity), version and line guards keep parallel sessions from clobbering each other, and every session starts with the note checked against recent git commits.

## How Trailmark differs from background-observer memory plugins

Background-observer memory plugins hook into tool calls across a session and run a second model in the background to summarize prompts and outputs into a database. Trailmark keeps one plain-Markdown working-state note per repo instead:

| Area | Typical background-observer plugins | Trailmark |
|---|---|---|
| **What is stored** | Continuous stream of tool calls summarized by a background model into a database or vector store | One `handoff.md` per repo in `~/.claude/projects/<project>/memory/` (120 lines / 7,000 characters and `SessionStart` injection under 8,500 characters by default), with `[done]` items moved verbatim to `archive/<YYYY-MM-DD>.md` |
| **Background processes** | Long-lived worker daemon or local server, often with database or embedding sidecars | No background daemon or listening port. Hooks and skills run short-lived Node.js commands and exit; the optional `--mcp` stdio server runs only as a read-only `node --permission` child of an MCP client while that client keeps `stdin` open |
| **Runtime dependencies** | External npm packages, secondary runtimes or embedding models | Zero npm dependencies: the hooks and writer use Node.js built-in modules only, plus optional `git` |
| **Extra model cost** | Separate observer model calls on tool batches and session summaries | Zero background model calls. Hooks record git and session facts directly; only the active session authors checkpoints or quick patches (`write-handoff`, `mark-done`, `add-decision`, `set-next`) |
| **Network and telemetry** | Observer model calls, plus optional cloud sync or telemetry | Zero network requests or telemetry (`handoff-checks.test.js` checks that no script loads a network module or calls `fetch`), and no promotional messages in hook output |
| **Write boundary** | Worker process runs with normal user rights | Opt-in per repo; the launcher runs hardened `git` (repo hooks, filters, transports, pagers and signing off) and starts the writer under `node --permission` with write access limited to the repo's memory folder and child processes, worker threads, native addons and WASI off ([SECURITY.md](SECURITY.md)) |
| **Parallel sessions** | Database locking over append-only observation rows | One shared `handoff.md` across Claude Code, Codex and Antigravity (and a non-bare repo's linked git worktrees), guarded by 12-hex SHA-256 `--base` version checks (exit code 3) and per-session line-ownership checks on rewrites (`write-handoff` and `set-next`, exit code 4) |
| **Fact checking** | Model-written summaries stored without provenance tags | `SessionStart` checks the handoff's `HEAD` against recent `git` commits, and skills tag claims `CONFIRMED`, `INFERRED` or `HYPOTHESIZED` and decisions `[user YYYY-MM-DD]` or `[proposed]` |

## Features

Each screen below marks which hosts support each part. [Host differences](#host-differences) has the full table.

### 1. Several agents and worktrees share one note safely

<div align="center">
  <img src="docs/screen-1-collaboration.svg" alt="Animated parallel session timeline: one shared handoff.md across Claude Code, Codex, and Antigravity, peer awareness for sessions active in the last 3 hours, exit code 3 for a stale base version, exit code 4 for dropping another session's lines, and atomic save under .jbmem.lock" width="880">
  <p><em>One note for every agent and linked worktree. A write based on an older version is refused with exit code 3, and a write that drops another session's lines is refused with exit code 4.</em></p>
</div>

- **One `handoff.md` per repo:** Claude Code, Codex, and Antigravity read and write the same file in `~/.claude/projects/<project>/memory/`, and so do the repo's linked git worktrees (worktrees of a bare repo each get their own). Its `Updated:` line records the branch, `HEAD`, worktree folder when outside the main checkout, short session ID and agent of the last write.
- **Peer and resume awareness:** A fresh session is told which other sessions were active in the repo in the last 3 hours. When you resume a session after another session updated `handoff.md`, Trailmark tells the resumed session who wrote it and asks it to re-read the note before acting.
- **Version check (exit code 3):** `handoff` prints a 12-hex SHA-256 version, and every write (`write-handoff`, plus the quick patch commands `mark-done`, `add-decision` and `set-next`) must pass `--base=<version>`. If another session wrote in between, the command refuses with exit code 3 and prints the other session's `+` / `-` changes plus the current text so the writer merges instead of overwriting.
- **Per-session line guard (exit code 4):** Even on the latest version, `write-handoff` or `set-next` refuses with exit code 4 if it drops lines added by another session seen since this one started, listing each missing line behind its writer's session ID until kept or marked `[done]` (`write-handoff --drop-others` archives them first when you ask for it, and `mark-done` closes an item directly into `archive/`). Shared files are updated atomically under `.jbmem.lock` (with lock age capped by the monotonic clock if the system clock moves).
- **Structured quick patches (`mark-done`, `add-decision`, `set-next`):** When a single item closed, one decision landed or `Next actions` changed (outside compaction recovery and session end), `checkpoint` can patch an existing `handoff.md` in place with `--base=<version>` instead of rewriting the whole file.
  - `mark-done --base=<version> --item=<n>` (`--section=next|state|deliverables|decisions|risks`, default `next`, plus optional single-line `--evidence`) moves the item verbatim to `archive/<YYYY-MM-DD>.md`.
  - `add-decision --base=<version> --by=user|proposed` adds a `[user YYYY-MM-DD]` or `[proposed]` entry under `## Decisions` (creating the section if missing, or exiting unchanged if already present).
  - `set-next --base=<version>` replaces `## Next actions` (creating it if missing) while enforcing per-session line ownership (exit code 4).
  - Handoffs with non-flat Markdown in the touched section or in `[done]` blocks refuse the patch and fall back to a full `write-handoff`. Saved quick patches update `version`, `handoff.prev.md` and `archive/handoff-history/` without advancing `lastWrite` or running the reflog sweep.

### 2. Context-window awareness and compaction recovery

<div align="center">
  <img src="docs/screen-2-compaction.svg" alt="Animated context watch gauge climbing past 80 percent to 85, 90 and 95 percent checkpoint prompts, PreCompact git snapshot, session-scoped transcript recovery, and post-compaction hand-back" width="880">
  <p><em>Claude Code asks for a checkpoint before auto-compaction summarizes the session, saves a git snapshot on PreCompact, and brings both back right after compaction.</em></p>
</div>

- **Context watch before auto-compaction (Claude Code and Antigravity):** In Claude Code, after each tool call and prompt, Trailmark estimates context tokens from the session's transcript (exiting immediately with no git call below 80% of the compaction point) and asks Claude to run `/trailmark:checkpoint` at 85%, 90% and 95% of auto-compaction. In Antigravity, `PreInvocation` reads the conversation's transcript before each model call and asks at the same steps of the model's compaction point, for models whose point is known (see the [Antigravity README](plugins/trailmark-antigravity/README.md)). `"contextWatch": {"on": false}` in `.jbmem.json` turns off the checkpoint requests; in Antigravity the hand-back after a compaction stays.
- **Snapshot before compaction (Claude Code and Codex):** The `PreCompact` hook writes the branch, `HEAD` and uncommitted tracked file status (with repo-defined git filters turned off) to `snapshots/<session>.md`.
- **Automatic re-injection after compaction:** In Claude Code, `SessionStart` fires right after compaction and re-injects the budget-capped `handoff.md`, commits on `HEAD` since the handoff's `HEAD`, and that session's own compaction snapshot. The Codex desktop app runs the same hook after compaction, though whether the text reaches the compacted chat has not been checked yet. Antigravity has no compaction hook: its context watch hands the handoff back once, with the commits since its `HEAD`, when no more than two model calls have run since a compaction, with no snapshot.
- **Session-scoped transcript recovery:** `transcript --since=checkpoint --tail --session=<id>` reads this session's own transcript since its own last checkpoint, and warns if it cannot find that file and has to fall back to the newest transcript in the folder.

### 3. Cold-start git reconciliation, shell-traced commits and pause watch

<div align="center">
  <img src="docs/screen-3-session-and-watches.svg" alt="Animated SessionStart listing commits made since the handoff and matching them to next steps, shell-aware commit logging with reflog sweep, and pause watch matching reboot prompts while ignoring server restarts" width="880">
  <p><em>Commits made since the handoff are checked against its next steps so the agent verifies them before redoing work, and prompts about rebooting or closing ask for a checkpoint before you leave.</em></p>
</div>

- **Commits since the last handoff:** Session start lists the newest 10 commits on `HEAD` since the handoff's recorded `HEAD`, and names any next-step item sharing two or more words with one of them, so the agent checks before redoing finished work.
- **Shell-aware commit tracking and reflog sweep:** Hooks parse Bash and PowerShell commands (`cd`, `pushd`, `Set-Location`, `git -C`, subshells, heredocs and inline scripts) to log each commit in the repo it ran in, throttle checkpoint reminders after commits and `gh pr merge` (plus subagent completion in Claude Code; queued for the next `PreInvocation` in Antigravity), and sweep the reflog at checkpoints and resumes to catch unhooked commits as `(found later)`.
- **Pause, reboot and shutdown watch:** Prompts like `"pause for reboot"`, `"shutting down for the night"` or `"commit this, then I'll restart my pc"` ask the agent to checkpoint before the turn ends, while `"restart the server"`, `"don't reboot"`, `"I rebooted"` and quoted or backticked text do not match. Raw prompt text never enters the sandboxed hook.

### 4. Archiving finished work and `node --permission` security

<div align="center">
  <img src="docs/screen-4-lifecycle-and-security.svg" alt="Animated done item archiving verbatim to daily archive files, park and BM25 recall search, 8,500-character budget meter, Node permission model grants, and hardened git settings" width="880">
  <p><em>Finished items move out of the token budget into daily archives automatically, while every write runs under Node's permission model with no network access.</em></p>
</div>

- **Hard size budgets with transparent cuts:** `handoff.md` targets 120 lines / 7,000 characters and the `SessionStart` injection stays under 8,500 characters (inside Claude Code's 10,000-character hook limit and Codex/Antigravity's 9,000-character inline caps). If the note runs long, the cut line lists the omitted section headings and the full file path.
- **Archive, park, prune and undo:** Saving a handoff moves `- [done] ...` items verbatim to `archive/<YYYY-MM-DD>.md` (never injected, zero per-session token cost). `park` saves side ideas to `parked/` (only the count loads at start), `memory-prune` trims stale or duplicate entries, and `undo-handoff` restores `handoff.prev.md` (only for the session that wrote the current version, while keeping the last 20 copies in `archive/handoff-history/`).
- **Ranked BM25 and recency search (`recall`):** `recall` runs `search` across `handoff.md`, `MEMORY.md`, topic files, `archive/`, `parked/` and 90-day `notes/` by default (skipping `handoff.prev.md`, `archive/handoff-history/` and Trailmark's own `incoming-*` drop files), ranking hits by BM25 and recency. Optional flags filter by `--scope=handoff,archive,parked,notes,topics`, `--since=<YYYY-MM-DD|ISO timestamp>`, `--limit=<1..200>` and `--json`, and matched lines are printed as data with control characters collapsed to spaces and invisible characters shown as `<U+...>`.
- **Unified release-folder CLI (`./trailmark` and `.\trailmark.cmd`):** In a downloaded release folder, `./trailmark` (macOS and Linux, `/bin/sh`) and `.\trailmark.cmd` (Windows) invoke `tools/trailmark-cli.js`:
  - `trailmark install` installs or uninstalls (`--uninstall`) per tool (`--claude`, `--codex`, `--antigravity`) or for every tool found on `PATH`, with `--check`, `--preflight`, `--repoint` and `--allow-old-node` (plus `--watchdog` and `--set-no-cwd-lookup` on Windows).
  - `trailmark init` (`--repo=<dir>`, `--public`, `--force`, `--allow-old-node`) sets up a repository in a terminal outside an agent session after you type the repository folder's name to confirm (or non-interactively with `JBMEM_CLI_INIT=1`, adding `--force` when Claude Code has not opened the repo yet).
  - `trailmark doctor` (`--repo=<dir>`, `--claude`, `--codex`, `--antigravity`, `--repoint`, `--allow-old-node`, `--json`) runs read-only release-folder, host, `--sandbox-check` and repository memory-folder checks.
- **Sandboxed writes and hardened git:** Nothing happens in a repo until you opt in there. Trailmark runs no background model, makes no network requests and sends no telemetry. `scripts/trailmark.js` runs git by full path without a shell (`--no-optional-locks`, repo hooks/filters/transports/pagers/signing off, network-share `.git` paths refused), frames injected text between random per-session markers, and runs the writer under `node --permission` so it can write only in `~/.claude/projects/<project>/memory/` and start no programs. [SECURITY.md](SECURITY.md) has the full model and its limits.

## Architecture

<div align="center">
  <img src="docs/architecture-flow.svg" alt="Animated Trailmark architecture data-flow diagram: SessionStart hook injects framed handoff.md, commits since HEAD, 3-hour active peers and PreCompact snapshot; agent work triggers commit, PR merge, pause, context and PreCompact hooks; checkpoint and session-end skills run full write-handoff rewrites or quick patches (mark-done, add-decision, set-next) through node --permission scripts/memory.js under .jbmem.lock, checking --base version (Exit 3 merge loop) and per-session line ownership on write-handoff and set-next (Exit 4 keep or done loop) before saving to ~/.claude/projects/.../memory/ for the next session" width="880">
</div>

The diagram follows one session in any of the three hosts. [Host differences](#host-differences) lists which hooks each host has.

**Session start.** The `SessionStart` hook injects `handoff.md` framed between random per-session markers as notes from earlier sessions, keeping the whole injection under 8,500 characters. After the handoff come the newest 10 commits on `HEAD` since the `HEAD` the handoff recorded (with any next step one of them may already cover) and the other sessions active in the repo in the last 3 hours. After a compaction in Claude Code it adds that session's own `PreCompact` snapshot. A resumed session gets one line with the handoff's age instead of the whole note, and a request to re-read it when another session wrote it in the meantime.

**While the agent works.** In Claude Code and Codex, a hook before each commit command records where it started; in Antigravity, where each `run_command` starts a fresh shell and `PreToolUse` `"allow"` would auto-approve the command, only `PostToolUse` runs on `run_command`. After the command, the hook reads the Bash or PowerShell text (`cd`, `pushd`, `Set-Location`, `git -C`, subshells, heredocs, inline scripts) so each commit is logged from the folder it ran in. After a commit or a `gh pr merge` (and a subagent result in Claude Code), the agent is reminded to checkpoint, at most once in 20 minutes and only when its last checkpoint is over 3 minutes old. Antigravity queues that reminder and shows it on the next `PreInvocation`. The pause watch asks for a checkpoint when a prompt says you are about to reboot, shut down or close the session. In Claude Code and Antigravity (for models with a known or learned point) the context watch asks at 85%, 90% and 95% of the compaction point, and in Claude Code and Codex the `PreCompact` hook saves the branch, `HEAD` and changed tracked files to `snapshots/<session>.md`.

**Checkpoint.** The `checkpoint` and `session-end` skills read the handoff with its version (the first 12 hex digits of its SHA-256), have the agent rewrite it, and pass the new text to `write-handoff` with `--base=<version>`. When only one item closed, one decision landed or `Next actions` changed (and the turn does not follow a compaction or end the session), `checkpoint` can also send a quick patch (`mark-done`, `add-decision` or `set-next`) with `--base=<version>`. The writer takes `.jbmem.lock` and checks before it saves:

- If another session wrote since `--base`, `write-handoff` and the quick patch commands exit with code 3 and print that session's `+` / `-` changes and the current text. The agent merges (or re-picks the item number) and runs again with the new version.
- On `write-handoff` and `set-next`, if the text leaves out a line added by another session seen since this one started, the writer exits with code 4 and lists each missing line behind its writer's session ID. The agent puts the line back or marks it `- [done]` (`mark-done` closes a matched item directly into `archive/<YYYY-MM-DD>.md`, and `add-decision` appends to `## Decisions`). On `write-handoff`, `--drop-others`, used only when you say those lines can go, copies them to the archive and writes anyway.

A saved write moves `[done]` items verbatim to `archive/<YYYY-MM-DD>.md` and keeps the version it replaced as `handoff.prev.md` and in `archive/handoff-history/` (the last 20); a full `write-handoff` also records this session's last-checkpoint time (`lastWrite`, used by `transcript --since=checkpoint` and reminder throttling) and logs as `(found later)` any commit in the session's folders that a reflog sweep finds and no hook logged.

**Launcher, CLI and writer.** In a downloaded release folder, `./trailmark` (`.\trailmark.cmd` on Windows) runs `tools/trailmark-cli.js` for `install`, `init` (setting up a repo outside agent chat) and `doctor` (read-only checks of the release folder, host tools, sandbox and repo memory folder). Every hook and skill command enters through the copy's launcher, `scripts/trailmark.js`, which runs outside the sandbox. It finds the repo's memory folder and runs git by full path without a shell, with repo-controlled hooks, filters, transports, pagers and signing programs turned off. Writes to the memory folder (`scripts/memory.js` for checkpoints, quick patches, archives and parked ideas; `scripts/hook-*.js` for snapshots, logs and reminders) run under `node --permission`. That lets them write only in `~/.claude/projects/<project>/memory/`, with child processes, worker threads, native addons and WASI turned off.

## What you need

Install these yourself first. The installers check for them and stop or warn, as the last column says. They install none of them, and they download nothing.

| What | Needed for | Notes | When it's missing, the installer |
|---|---|---|---|
| Node.js 24.22.1 or later (22.23.4 or 26.12.1 on those release lines) | All three copies, on Windows, macOS and Linux | Every hook starts `node` from PATH. Use an even-numbered release line: 23 and 25 get no security releases | Stops. On an older Node, or on line 23 or 25, it stops too, unless you pass `--allow-old-node` (`-AllowOldNode`) |
| git | All three copies | Recommended. Without it the handoff still works, but no commits are logged and the note shows no branch or HEAD | Warns |
| Claude Code 2.1.304 or later | The Claude Code plugin | Windows, macOS and Linux | When it installs for Claude Code: stops without the `claude` command, and warns on an older version |
| The ChatGPT desktop app with Codex mode | The Codex copy | Tested with the app on Windows. With the app on macOS and Linux it is untested, though CI runs the copy's own tests on all three | Doesn't check |
| The Codex CLI (`codex`) | The Codex copy, to add its marketplace | | With `--codex` (`-Codex`): warns and leaves that step out |
| Antigravity (the IDE or the `agy` CLI) | The Antigravity copy | The installer runs `agy plugin install` for it; by hand, `agy plugin install ./plugins/trailmark-antigravity`, run from the release folder, installs it | When it installs for Antigravity: stops without the `agy` command |
| bash | `trailmark install` and `trailmark doctor` on macOS and Linux (`./trailmark` and `./install.sh` themselves run under `/bin/sh`) | `install.sh` also uses `getent` and `getfacl` for its permission checks when they are there; neither is required | `trailmark install` and `trailmark doctor` stop without `bash`; `./install.sh` runs under `/bin/sh` |
| PowerShell 7 (`pwsh`) | On Windows, the typed commands for `install.ps1` and the optional scripts in `tools/windows` | Not part of Windows: `winget install --id Microsoft.PowerShell --source winget` installs it next to Windows PowerShell 5.1, which stays. Every `pwsh` command in these docs needs it. `.\trailmark.cmd` and double-clicking `install.cmd` need nothing extra, since they start the built-in Windows PowerShell 5.1 (`trailmark.cmd` uses `pwsh` for `install` and `doctor` when it is on PATH, and falls back to 5.1). The optional watchdog needs 5.1, so its commands use `powershell.exe` | Doesn't check which PowerShell runs it |

Trailmark itself needs nothing else: no WSL, no Windows Sandbox and no other package. Its skills run their commands in the shell Claude Code, Codex or Antigravity already uses.

<details>
<summary><strong>About "the sandbox" (Node permission model vs host sandboxes)</strong></summary>

In these docs "the sandbox" means Node's permission model (`node --permission`), a part of Node.js itself. It is not the Windows Sandbox feature, and there is nothing to install or turn on for it. It works the same on Windows, macOS and Linux, and CI runs the sandbox check on all three with Node 22, 24 and 26. The installer runs that check on your machine for each copy it installs (`node plugins/trailmark/scripts/trailmark.js --sandbox-check` is the Claude Code plugin's; the Codex and Antigravity copies have the same one) and stops if it fails.

Codex has a sandbox of its own that decides where the agent may write; the docs call that one "Codex's sandbox". Antigravity also has a terminal sandbox that asks for approval before commands write outside the workspace.

Installed straight from GitHub, no installer runs. `/trailmark:memory-setup` then checks Node and runs the sandbox check when you set up a repo, and session start warns about a Node that is too old.

</details>

## Install

| Host | Source | Install command | Guide |
|---|---|---|---|
| **Claude Code** | GitHub marketplace or release zip | `claude plugin marketplace add cptjamestiberiouskirk-pixel/trailmark` then `claude plugin install trailmark@trailmark-claude` | [Below](#claude-code), [MANUAL.md](MANUAL.md) section 3 |
| **Codex** | Downloaded release zip | `./trailmark install --codex` (`.\trailmark.cmd install --codex` on Windows), or `codex plugin marketplace add <release folder>`, then install in the ChatGPT app (or `codex plugin add`) | [Below](#codex), [MANUAL.md](MANUAL.md) section 8 |
| **Antigravity** | Downloaded release zip | `./trailmark install --antigravity` (`.\trailmark.cmd install --antigravity` on Windows), or `agy plugin install ./plugins/trailmark-antigravity` from the release folder | [Below](#antigravity), [MANUAL.md](MANUAL.md) section 17 |

### With the installer

[Download a release](https://github.com/cptjamestiberiouskirk-pixel/trailmark/releases), check it against its `.sha256` file, unzip it somewhere permanent that only you can write to, and run `./trailmark install` (`.\trailmark.cmd install` on Windows) or the installer script from that folder. It installs Trailmark for each tool whose command it finds on PATH: `claude` (Claude Code), `codex` (Codex) and `agy` (Antigravity). To install for some of them only, name them: `--claude`, `--codex`, `--antigravity` (`-Claude`, `-Codex`, `-Antigravity` with `install.ps1` or `install.cmd`). No tool needs another one: `--antigravity` alone needs neither Claude Code nor Codex. The installer checks Node and git, and proves the sandbox works on your machine for each copy before it installs anything.

| Platform | Command |
|---|---|
| macOS, Linux | `./trailmark install` (or `./install.sh`), adding for example `--codex --antigravity` |
| Windows | `.\trailmark.cmd install`, or double-click `install.cmd` (neither needs PowerShell 7). Or, with PowerShell 7 installed ("What you need" above says how to get it), `pwsh -NoProfile -ExecutionPolicy Bypass -File install.ps1`, adding for example `-Codex -Antigravity` |

`--check` (`-Check` with `install.ps1`) runs the installer checks without changing anything, and `"<release folder>/trailmark" doctor` (`& "<release folder>\trailmark.cmd" doctor` in PowerShell), run inside a repo, checks the release folder, host tools, sandbox and that repo's memory folder, reporting whether the repo is set up (`--json` prints a JSON report). For Codex, part of the install happens in the ChatGPT app (Codex, step 3, below). For a repo you use without Claude Code, the installer prints the `trailmark init` and `init --force` commands that set it up (Quick start, below).

### Claude Code

Straight from GitHub:

```text
claude plugin marketplace add cptjamestiberiouskirk-pixel/trailmark
claude plugin install trailmark@trailmark-claude
```

Up to 0.6.3 the id was `trailmark@trailmark`: [MANUAL.md](MANUAL.md) section 3 says how to move to the new one.

Or run `./trailmark install --claude` (`.\trailmark.cmd install --claude` on Windows, or `./install.sh --claude` / `install.ps1 -Claude`). With no tool named it installs for every tool it finds, Codex and Antigravity included.

### Codex

Part of the install happens in the app, so there is no single command for it.

1. [Download a release](https://github.com/cptjamestiberiouskirk-pixel/trailmark/releases), check it against its `.sha256` file, and unzip it somewhere permanent that only you can write to.
2. Add the Codex marketplace: from the release folder, run `./trailmark install --codex` (`.\trailmark.cmd install --codex` on Windows, or `./install.sh --codex` / `install.ps1 -Codex`, also through `install.cmd`), which needs neither Claude Code nor Antigravity. Or add it by hand:

   ```text
   codex plugin marketplace add <release folder>
   ```

3. Restart the ChatGPT desktop app, open Plugins, choose the `trailmark-codex` marketplace and install `trailmark-codex`. Review and trust its hooks when the app asks (or under Settings, Hooks configuration, when it does not ask). `codex plugin add trailmark-codex@trailmark-codex` installs it from the command line instead ([MANUAL.md](MANUAL.md), section 8).
4. On Windows, set `NoDefaultCurrentDirectoryInExePath` ([MANUAL.md](MANUAL.md), section 9) and restart the app once more.

The [Codex copy's README](plugins/trailmark-codex/README.md) and [MANUAL.md](MANUAL.md), section 8, have every step in full, with what has and hasn't been tested.

### Antigravity

1. [Download a release](https://github.com/cptjamestiberiouskirk-pixel/trailmark/releases), check it against its `.sha256` file, and unzip it somewhere permanent that only you can write to.
2. From the release folder, run `./trailmark install --antigravity` (`.\trailmark.cmd install --antigravity` on Windows, or `./install.sh --antigravity` / `install.ps1 -Antigravity`), which needs neither Claude Code nor Codex. Or, from the release folder, install the plugin by hand:

   ```text
   agy plugin install ./plugins/trailmark-antigravity
   ```

3. On Windows, set `NoDefaultCurrentDirectoryInExePath` ([MANUAL.md](MANUAL.md), section 9) and restart Antigravity.

The [Antigravity copy's README](plugins/trailmark-antigravity/README.md) and [MANUAL.md](MANUAL.md), section 17, cover the install, repo setup and differences in full. This plugin ships no `mcp_config.json`, so no MCP server starts unless you register `scripts/trailmark.js --mcp` yourself ([MANUAL.md](MANUAL.md), section 18).

### Moving from jb-memory

<details>
<summary><strong>Upgrading from jb-memory (Trailmark's name before 0.5.0)</strong></summary>

Run `node tools/migrate-from-jb-memory.js --dry-run` from the release folder (or `migrate-from-jb-memory.cmd --dry-run` on Windows) to see the plan, then run it without `--dry-run` instead of the installer. It removes jb-memory, installs Trailmark and leaves your notes where they are. [MANUAL.md](MANUAL.md), section 15, has the details, with the steps left for you in the ChatGPT app when jb-memory-codex is installed.

</details>

### Updating and uninstalling

[MANUAL.md](MANUAL.md) covers both for Claude Code, Codex and Antigravity: section 12 for updating and section 14 for uninstalling. Neither deletes your notes.

## Quick start

| Step | Claude Code | Codex | Antigravity |
|---|---|---|---|
| **1. Set up a repo** | `/trailmark:memory-setup` | `/trailmark:memory-setup` in Claude Code, or run `"<release folder>/trailmark" init` (`& "<release folder>\trailmark.cmd" init` in PowerShell) from the repo's top folder in a terminal outside Codex ([MANUAL.md](MANUAL.md), section 8, step 6) | `/trailmark:memory-setup` in Claude Code, or run `"<release folder>/trailmark" init` (`& "<release folder>\trailmark.cmd" init` in PowerShell) from the repo's top folder in a terminal outside Antigravity ([MANUAL.md](MANUAL.md), section 17) |
| **2. Verify session start** | A new session shows `[trailmark] handoff ..., sandbox on` | In a new chat, run `$tm-memory-setup` or ask the agent to run `tm-memory-setup` (Codex shows `[trailmark]` only for a warning) | In a new conversation, run `/tm-memory-setup` |
| **3. Save a checkpoint** | `/trailmark:checkpoint` | Run `$tm-checkpoint` (or ask the agent to run `tm-checkpoint`), and approve its write outside the workspace | `/tm-checkpoint`, and approve the terminal sandbox prompt |
| **4. Wrap up a session** | `/trailmark:session-end` | Run `$tm-session-end` (or ask the agent to run `tm-session-end`) | `/tm-session-end` |

<details>
<summary><strong>Steps for each tool</strong></summary>

**In Claude Code:**

1. Open Claude Code in a repo and run `/trailmark:memory-setup`.
2. Start a new session. Look for a status line like `[trailmark] handoff 2 h old, ~900 tokens injected, sandbox on`.
3. Work as usual. Run `/trailmark:checkpoint` whenever you want the note brought up to date, and `/trailmark:session-end` before you stop.

**In Codex:**

1. Set the repo up. If you also use Claude Code in it, run `/trailmark:memory-setup` there. For a repo you use only from Codex, run `"<release folder>/trailmark" init` (`& "<release folder>\trailmark.cmd" init` in PowerShell) from the repo's top folder in a terminal outside Codex and type the repo folder's name when asked, or run the `JBMEM_CODEX_INIT=1` `init --force` command in [MANUAL.md](MANUAL.md), section 8, step 6.
2. Start a new Codex chat in the repo and run `$tm-memory-setup` (or ask the agent to run the `tm-memory-setup` skill). It runs the sandbox check and confirms the chat got the handoff. Codex shows a `[trailmark]` message only when there is a warning, so don't wait for a status line.
3. Work as usual. Run `$tm-checkpoint` (or ask the agent to run `tm-checkpoint`) whenever you want the note brought up to date, and `$tm-session-end` before you stop. Codex asks you to approve each checkpoint's write, since the note lives outside the workspace. Parking an idea, a note and a search ask too: each first saves its text in a file there.

**In Antigravity:**

1. Set the repo up. If you also use Claude Code in it, run `/trailmark:memory-setup` there. For a repo you use only from Antigravity, run `"<release folder>/trailmark" init` (`& "<release folder>\trailmark.cmd" init` in PowerShell) from the repo's top folder in a terminal outside Antigravity and type the repo folder's name when asked, or run `init --force` with `JBMEM_ANTIGRAVITY_INIT=1` ([MANUAL.md](MANUAL.md), section 17).
2. Start a new Antigravity conversation in the repo and run `/tm-memory-setup`. It runs the sandbox check and confirms the session-start note arrived.
3. Work as usual. Run `/tm-checkpoint` whenever you want the note brought up to date, and `/tm-session-end` before you stop. Each write to the shared memory folder is outside the workspace, so Antigravity's terminal sandbox asks you to approve it.

</details>

### Day-to-day skills

Most of the work happens in hooks. These are the skills you call, under each host's name:

| Skill | Claude Code | Codex (`$` and the name, or ask the agent) | Antigravity | What it does |
|---|---|---|---|---|
| Checkpoint | `/trailmark:checkpoint` | `$tm-checkpoint` | `/tm-checkpoint` | Updates `handoff.md` from the version it read: a full `write-handoff` rewrite (moving `[done]` items verbatim to the day's archive and logging unhooked commits in `notes/` as `(found later)`) or an in-place quick patch (`mark-done`, `add-decision`, `set-next`) when a single item, decision or `Next actions` list changed |
| Session end | `/trailmark:session-end` | `$tm-session-end` | `/tm-session-end` | Recovers what the checkpoints missed, shows you the final note to approve, archives finished items and reports memory size |
| Park | `/trailmark:park` | `$tm-park` | `/tm-park` | Saves a side idea to `parked/`. Only the count loads at session start |
| Recall | `/trailmark:recall` | `$tm-recall` | `/tm-recall` | Searches memory files (`handoff.md`, `MEMORY.md`, topic files, archives, parked ideas and the 90-day log, with BM25 + recency ranking and `--scope`, `--since`, `--limit`, `--json`), checks the size budget, and undoes the last write when this session wrote it |
| Memory prune | `/trailmark:memory-prune` | `$tm-memory-prune` | `/tm-memory-prune` | Finds stale, duplicate or finished entries and proposes archiving or deleting them, or moving a stable rule into `.claude/rules`, `.agents/rules` or `AGENTS.md` (only with your approval) |
| Memory setup | `/trailmark:memory-setup` | `$tm-memory-setup` | `/tm-memory-setup` | In Claude Code, turns Trailmark on for the repo. In all three, runs the sandbox check and confirms the hooks work |

In Claude Code, type the full `/trailmark:` name: Claude Code's own `/rewind` also answers to `checkpoint`. Codex and Antigravity ask you to approve each write to the memory folder, since it is outside the workspace (unless the folder is configured as a `writable_roots` entry in Codex).

### Working across agents and worktrees

Claude Code, Codex and Antigravity sessions in one repo all use the same memory folder, so you can switch agents in the middle of a task or run several at once.

- **One folder per repo.** The folder is found from the repo's shared `.git` (`git rev-parse --git-common-dir`), so the main checkout and every linked worktree use the same `handoff.md`. A separate clone gets its own folder, and so does each worktree of a bare repo.
- **Who wrote last.** The `Updated:` line names the branch, `HEAD`, the worktree folder when it isn't the main checkout, the short session ID and the agent (`by Claude Code`, `by Codex` or `by Antigravity`).
- **At start.** Each new session lists the other sessions active in the repo in the last 3 hours, and the commits on its own `HEAD` since the handoff's `HEAD`. If that `HEAD` is on another branch or isn't in this checkout, the note says so.
- **When two sessions write.** The first write is saved. The second gets exit code 3 with the first one's changes and the current text, merges, and writes again on the new version. A write that leaves out lines added by another session seen since this one started gets exit code 4 and has to keep them, mark them `[done]`, or have you approve `--drop-others`. A refused write saves nothing, and each refusal goes in the day's log in `notes/` (unless `"notes": false` turns the log off).
- **On resume.** When another session has written the handoff since a resumed session last saw it, the resumed session is told who wrote it and asked to re-read it with `recall` before acting. Commits made in its folders in the meantime that no hook logged are found in the reflog and logged as `(found later)`. Claude Code and Codex report a resume to the hook; whether Antigravity does has not been checked.
- **Sharing the work.** Any session can checkpoint, or one lead session can own the handoff while the others use `park` for side ideas. `undo-handoff` works only for the session that wrote the current version, so one session can't throw away another's write.

## Host differences

All three copies read and write the same `handoff.md` inside `~/.claude/projects/<project>/memory/`, so any of the three agents can pick up where another stopped.

| Feature | Claude Code (`plugins/trailmark`) | Codex (`plugins/trailmark-codex`) | Antigravity (`plugins/trailmark-antigravity`) |
|---|---|---|---|
| **Skill names** | `/trailmark:checkpoint`, `session-end`, `park`, `recall`, `memory-prune`, `memory-setup` | `tm-checkpoint`, `tm-session-end`, `tm-park`, `tm-recall`, `tm-memory-prune`, `tm-memory-setup` (`$` and the name, or ask the agent) | `tm-checkpoint`, `tm-session-end`, `tm-park`, `tm-recall`, `tm-memory-prune`, `tm-memory-setup` (`/tm-...`) |
| **Shared handoff, version check (exit 3) & line guard (exit 4)** | Yes | Yes | Yes |
| **Quick patches (`mark-done`, `add-decision`, `set-next`)** | Yes (heredoc in Bash, or drop file with `--from` in PowerShell; bare `mark-done` needs no input) | Yes (drop file with `--from`; bare `mark-done` needs no file) | Yes (drop file with `--from`; bare `mark-done` needs no file) |
| **BM25 + recency search (`recall`)** | Yes (`--scope`, `--since`, `--limit`, `--json`) | Yes (`--scope`, `--since`, `--limit`, `--json`) | Yes (`--scope`, `--since`, `--limit`, `--json`) |
| **Release-folder CLI (`trailmark install`, `init`, `doctor`)** | Optional (also installs directly from GitHub marketplace); `doctor` checks release folder, sandbox and repo | `install --codex`, `init` (for Codex-only repos) and `doctor` | `install --antigravity`, `init` (for Antigravity-only repos) and `doctor` |
| **Commits since the handoff & active-session list at start** | Yes | Yes | Yes |
| **Milestone reminders** | Commits, PR merges and subagent results (`PostToolUse`, with `PreToolUse` start-folder record) | Commits and PR merges (`PostToolUse`, with `PreToolUse` start-folder record; no subagent reminder) | Commits and PR merges, queued on `PostToolUse` and injected on the next `PreInvocation` (no `PreToolUse` hook and no subagent reminder) |
| **Pause / reboot watch** | `UserPromptSubmit`, with a `[trailmark]` line shown to you | `UserPromptSubmit`, asks the agent with no message shown (tested in `codex exec`; desktop app not yet checked) | `PreInvocation`, checked once per new input |
| **Context watch** | Requests a checkpoint at 85%, 90% and 95% of auto-compaction | Not available | Requests a checkpoint on `PreInvocation` at 85%, 90% and 95% of the model's compaction point, for models with a known or learned point |
| **Compaction snapshot** | `PreCompact` git-state snapshot (`snapshots/<session>.md`) | `PreCompact` git-state snapshot (`snapshots/<session>.md`) | No `PreCompact` hook |
| **Handoff after compaction** | `SessionStart` re-injects handoff, commits on `HEAD` since the handoff's `HEAD`, and snapshot | Desktop app runs `SessionStart` after compaction; whether text reaches the compacted chat is not yet checked | No compaction hook: the context watch hands back the handoff and the commits since its `HEAD` when no more than two model calls have run since a compaction; no snapshot |
| **Memory writes** | Sandboxed writer (`node --permission`) | Sandboxed writer (`node --permission`), plus approval per write unless memory folder is a writable root | Sandboxed writer (`node --permission`), plus Antigravity terminal sandbox approval (`BypassSandbox`) |

- See the [Codex copy's README](plugins/trailmark-codex/README.md) for every difference and what has been tested.
- None of the three copies ships a plugin MCP config (`.mcp.json`, `mcp.json` or `mcp_config.json`); each copy's launcher supports an opt-in read-only stdio MCP server via `node "<copy>/scripts/trailmark.js" --mcp [--repo=<abs dir>]` ([MANUAL.md](MANUAL.md), section 18). The [Antigravity copy's README](plugins/trailmark-antigravity/README.md) covers its details.

## Optional: the Windows watchdog

`tools/windows` in the downloaded release (not the GitHub marketplace install, which has no release folder of its own) holds `trailmark-watchdog`, a separate tool that watches the release folder, and what Claude Code's settings run, for changes and for content that looks malicious. It runs as a scheduled task under your account, needs no admin rights, and never changes anything it watches. None of the three copies installs it. See [MANUAL.md](MANUAL.md), section 10.

## Documentation

| Document | Contents |
|---|---|
| [MANUAL.md](MANUAL.md) | Installing by hand, setup, every setting, Codex, Antigravity, the optional read-only MCP server, the watchdog, troubleshooting, uninstalling, moving from jb-memory |
| [docs/how-it-works.md](docs/how-it-works.md) | Each hook in detail, how commits are traced, parallel sessions, the sandbox, the size budget, exactly what is read and written |
| [Codex README](plugins/trailmark-codex/README.md), [Antigravity README](plugins/trailmark-antigravity/README.md) | Each copy's install, its hooks, how it differs from the Claude Code plugin and what has been tested |
| [SECURITY.md](SECURITY.md) | The threat model, known limits, and how to report a vulnerability |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each release |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Running the tests, keeping the plugin copies in step, sending changes |

Questions and bug reports go to [GitHub issues](https://github.com/cptjamestiberiouskirk-pixel/trailmark/issues). Security problems go through the private route in [SECURITY.md](SECURITY.md).

## Repository layout

| Path | Purpose |
|---|---|
| `plugins/trailmark/` | The Claude Code plugin (`hooks/hooks.json`, `scripts/`, `skills/`, `tests/`) |
| `plugins/trailmark-codex/` | The Codex copy |
| `plugins/trailmark-antigravity/` | The Antigravity copy (`hooks.json` at its root) |
| `docs/` | `how-it-works.md`, the animated emblem (`icon-animated.svg`), hero terminal (`hero-demo.svg`), four feature screens (`screen-1..4-*.svg`), architecture diagram (`architecture-flow.svg`) and local badges (`badges/`) |
| `tools/windows/` | `trailmark-watchdog` and the Windows diagnostic scripts |
| `trailmark`, `trailmark.cmd`, `tools/trailmark-cli.js` | The release-folder CLI (`install`, `init` and `doctor`) |
| `tools/install-check.js`, `install.*` | The installers |
| `migrate-from-jb-memory.cmd`, `tools/migrate-from-jb-memory.*` | Moves a jb-memory install to Trailmark |
| `.claude-plugin/`, `.agents/plugins/` | The Claude Code and Codex marketplace files |
| `SHA256SUMS` | Checksums of every file in the release zip except `SHA256SUMS` itself |
| `.github/workflows/` | CI (`tests.yml`), the PR review gate (`auto-review.yml`), draft releases (`release-draft.yml`) and review evals (`review-evals.yml`) |

## License

MIT, see [LICENSE](LICENSE). Trailmark began as a rewritten fork of [memory-toolkit](https://github.com/IlyaGorsky/memory-toolkit) 1.9.15 by Ilya Gorsky, also MIT. It used to be called jb-memory; [MANUAL.md](MANUAL.md), section 15, covers moving from it.
