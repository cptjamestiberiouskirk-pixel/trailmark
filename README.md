<div align="center">

<img src="plugins/trailmark/.claude-plugin/icon.png" alt="Trailmark icon" width="96" height="96">

# Trailmark

**Shared per-project memory for Claude Code, Codex, and Antigravity. Sessions and worktrees share one version-checked handoff without stepping on each other, and checkpoints keep state current across restarts and compactions (see [Host differences](#host-differences)).**

[![tests](https://github.com/cptjamestiberiouskirk-pixel/trailmark/actions/workflows/tests.yml/badge.svg)](https://github.com/cptjamestiberiouskirk-pixel/trailmark/actions/workflows/tests.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Claude Code](https://img.shields.io/badge/Agent-Claude_Code-D97757)](plugins/trailmark/README.md)
[![Codex](https://img.shields.io/badge/Agent-Codex-10A37F)](plugins/trailmark-codex/README.md)
[![Antigravity](https://img.shields.io/badge/Agent-Antigravity-4285F4)](plugins/trailmark-antigravity/README.md)

[Why](#why) | [Features](#features) | [Architecture](#architecture) | [What you need](#what-you-need) | [Install](#install) | [Quick start](#quick-start) | [Host differences](#host-differences) | [Documentation](#documentation)

</div>

## Why

A new Claude Code, Codex or Antigravity session starts cold. After a `/clear`, a restart or a compaction you explain the project again, or the agent rereads the code and sometimes redoes a fix that was already committed. And when you run more than one session or agent in the same repo at once, one agent has no safe way to see what the other just changed without overwriting its notes.

Claude Code's own memory keeps stable facts about a project. Trailmark adds the live state register that changes from session to session: what was just done, what comes next, the decisions behind it and the questions still open. Hooks remind the agent to update the note at milestones and before reboots (and before auto-compaction in Claude Code), version and line guards keep parallel sessions from clobbering each other, and every session starts with the note checked against recent git commits.

## Features

Each screen below marks which hosts support each part. [Host differences](#host-differences) has the full table.

### 1. Several agents and worktrees share one note safely

<div align="center">
  <img src="docs/screen-1-collaboration.png" alt="One shared handoff.md across Claude Code, Codex, and Antigravity, peer awareness for sessions active in the last 3 hours, and two refused writes: exit code 3 for a stale base version and exit code 4 for dropping another session's lines" width="880">
  <p><em>One note for every agent and linked worktree. A write based on an older version is refused with exit code 3, and a write that drops another session's lines is refused with exit code 4.</em></p>
</div>

- **One `handoff.md` per repo:** Claude Code, Codex, and Antigravity read and write the same file in `~/.claude/projects/<project>/memory/`, and so do the repo's linked git worktrees (worktrees of a bare repo each get their own). Its `Updated:` line records the branch, `HEAD`, worktree folder when outside the main checkout, short session ID and agent of the last write.
- **Peer and resume awareness:** A fresh session is told which other sessions were active in the repo in the last 3 hours. When you resume a session after another session updated `handoff.md`, Trailmark tells the resumed session who wrote it and asks it to re-read the note before acting.
- **Version check (exit code 3):** `handoff` prints a 12-hex SHA-256 version, and every write must pass `--base=<version>`. If another session wrote in between, `write-handoff` refuses with exit code 3 and prints the other session's `+` / `-` changes plus the current text so the writer merges instead of overwriting.
- **Per-session line guard (exit code 4):** Even on the latest version, a write that drops lines added by another session seen since this one started is refused with exit code 4, listing each missing line behind its writer's session ID until kept or marked `[done]` (`--drop-others` archives them first when you ask for it). Shared files are updated atomically under `.jbmem.lock` (with lock age capped by the monotonic clock if the system clock moves).

### 2. Context-window awareness and compaction recovery

<div align="center">
  <img src="docs/screen-2-compaction.png" alt="Context watch checkpoint prompts at 85, 90 and 95 percent of auto-compaction, PreCompact git snapshot, and post-compaction SessionStart re-injection of handoff, commits and snapshot" width="880">
  <p><em>Claude Code asks for a checkpoint before auto-compaction summarizes the session, saves a git snapshot on PreCompact, and brings both back right after compaction.</em></p>
</div>

- **Context watch before auto-compaction (Claude Code only):** After each tool call and prompt, Trailmark estimates context tokens from the session's transcript (exiting immediately with no git call below 80% of the compaction point) and asks Claude to run `/trailmark:checkpoint` at 85%, 90% and 95% of auto-compaction. `"contextWatch": {"on": false}` in `.jbmem.json` turns it off.
- **Snapshot before compaction (Claude Code and Codex):** The `PreCompact` hook writes the branch, `HEAD` and uncommitted tracked file status (with repo-defined git filters turned off) to `snapshots/<session>.md`.
- **Automatic re-injection after compaction:** In Claude Code, `SessionStart` fires right after compaction and re-injects the budget-capped `handoff.md`, commits on `HEAD` since the handoff's `HEAD`, and that session's own compaction snapshot. The Codex desktop app runs the same hook after compaction, though whether the text reaches the compacted chat has not been checked yet. Antigravity has no compaction hook: run `/tm-checkpoint` before compacting and `/tm-recall` after.
- **Session-scoped transcript recovery:** `transcript --since=checkpoint --tail --session=<id>` reads this session's own transcript since its own last checkpoint, and warns if it cannot find that file and has to fall back to the newest transcript in the folder.

### 3. Cold-start git reconciliation, shell-traced commits and pause watch

<div align="center">
  <img src="docs/screen-3-session-and-watches.png" alt="SessionStart listing commits made since the handoff and matching them to next steps, shell-aware commit logging with reflog sweep, and pause watch matching reboot prompts while ignoring server restarts" width="880">
  <p><em>Commits made since the handoff are checked against its next steps so the agent verifies them before redoing work, and prompts about rebooting or closing ask for a checkpoint before you leave.</em></p>
</div>

- **Commits since the last handoff:** Session start lists the newest 10 commits on `HEAD` since the handoff's recorded `HEAD`, and names any next-step item sharing two or more words with one of them, so the agent checks before redoing finished work.
- **Shell-aware commit tracking and reflog sweep:** Hooks parse Bash and PowerShell commands (`cd`, `pushd`, `Set-Location`, `git -C`, subshells, heredocs and inline scripts) to log each commit in the repo it ran in, throttle checkpoint reminders after commits and `gh pr merge` (plus subagent completion in Claude Code; queued for the next `PreInvocation` in Antigravity), and sweep the reflog at checkpoints and resumes to catch unhooked commits as `(found later)`.
- **Pause, reboot and shutdown watch:** Prompts like `"pause for reboot"`, `"shutting down for the night"` or `"commit this, then I'll restart my pc"` ask the agent to checkpoint before the turn ends, while `"restart the server"`, `"don't reboot"`, `"I rebooted"` and quoted or backticked text do not match. Raw prompt text never enters the sandboxed hook.

### 4. Archiving finished work and `node --permission` security

<div align="center">
  <img src="docs/screen-4-lifecycle-and-security.png" alt="Auto-archiving done items verbatim to archive, park and recall search, budget output, Node permission model grants, and hardened git settings" width="880">
  <p><em>Finished items move out of the token budget into daily archives automatically, while every write runs under Node's permission model with no network access.</em></p>
</div>

- **Hard size budgets with transparent cuts:** `handoff.md` targets 120 lines / 7,000 characters and the `SessionStart` injection stays under 8,500 characters (inside Claude Code's 10,000-character hook limit and Codex/Antigravity's 9,000-character inline caps). If the note runs long, the cut line lists the omitted section headings and the full file path.
- **Archive, park, recall and undo:** Saving a handoff moves `- [done] ...` items verbatim to `archive/<YYYY-MM-DD>.md` (never injected, zero per-session token cost). `park` saves side ideas to `parked/` (only the count loads at start), `recall` searches the handoff, archives, parked ideas and 90-day event logs, `memory-prune` trims stale entries, and `undo-handoff` restores `handoff.prev.md` (only for the session that wrote the current version, while keeping the last 20 copies in `archive/handoff-history/`).
- **Sandboxed writes and hardened git:** Nothing happens in a repo until you opt in there. Trailmark runs no background model, makes no network requests and sends no telemetry. `scripts/trailmark.js` runs git by full path without a shell (`--no-optional-locks`, repo hooks/filters/transports/pagers/signing off, network-share `.git` paths refused), frames injected text between random per-session markers, and runs the writer under `node --permission` so it can write only in `~/.claude/projects/<project>/memory/` and start no programs. [SECURITY.md](SECURITY.md) has the full model and its limits.

## Architecture

```mermaid
flowchart LR
    Store["Handoff file (~/.claude/projects/<project>/memory/handoff.md)"]
    GitLog["Hardened git log (commits since handoff HEAD)"]
    Start["SessionStart Hook (scripts/trailmark.js)"]
    Payload["Session-start note (<8,500 chars + new commits)"]
    Agent["Agent Session (Claude Code / Codex / Antigravity)"]
    Skill["Checkpoint Skill (/trailmark:checkpoint or tm-checkpoint)"]
    Writer["Sandboxed Writer (node --permission scripts/memory.js)"]

    Store --> Start
    GitLog --> Start
    Start --> Payload
    Payload --> Agent
    Agent --> Skill
    Skill --> Writer
    Writer --> Store
```

Every hook and skill command enters through the copy's launcher (`scripts/trailmark.js`). Outside the sandbox, the launcher finds the repo's memory folder and runs git to check `HEAD` and recent commits, with repo-controlled hooks, filters, transports, pagers, and signing programs turned off. Writes to the memory folder (`scripts/memory.js` for checkpoints, archives, and parked ideas; `scripts/hook-*.js` for snapshots and logs) run under `node --permission`. That lets them write only in `~/.claude/projects/<project>/memory/`, with child processes, worker threads, native addons, and WASI turned off.

## What you need

Install these yourself first. The installers check for them and stop or warn, as the last column says. They install none of them, and they download nothing.

| What | Needed for | Notes | When it's missing, the installer |
|---|---|---|---|
| Node.js 24.22.1 or later (22.23.4 or 26.12.1 on those release lines) | All three copies, on Windows, macOS and Linux | Every hook starts `node` from PATH. Use an even-numbered release line: 23 and 25 get no security releases | Stops. On an older Node, or on line 23 or 25, it stops too, unless you pass `--allow-old-node` (`-AllowOldNode`) |
| git | All three copies | Recommended. Without it the handoff still works, but no commits are logged and the note shows no branch or HEAD | Warns |
| Claude Code 2.1.304 or later | The Claude Code plugin, and the installers themselves | Windows, macOS and Linux | Stops without the `claude` command. Warns on an older version |
| The ChatGPT desktop app with Codex mode | The Codex copy | Tested with the app on Windows. With the app on macOS and Linux it is untested, though CI runs the copy's own tests on all three | Doesn't check |
| The Codex CLI (`codex`) | The Codex copy, to add its marketplace | | With `--codex` (`-Codex`): warns and leaves that step out |
| Antigravity IDE or the Antigravity CLI (`agy`) | The Antigravity copy | Install locally with `agy plugin install ./plugins/trailmark-antigravity` | Doesn't check |
| bash | `install.sh` on macOS and Linux | It uses `getent` and `getfacl` for its permission checks when they are there. Neither is required | Can't run without it |
| PowerShell 7 (`pwsh`) | On Windows, the typed commands for `install.ps1` and the optional scripts in `tools/windows` | Not part of Windows: `winget install --id Microsoft.PowerShell --source winget` installs it next to Windows PowerShell 5.1, which stays. Every `pwsh` command in these docs needs it. Double-clicking `install.cmd` needs nothing extra, since it starts the built-in Windows PowerShell 5.1. The optional watchdog needs 5.1, so its commands use `powershell.exe` | Doesn't check which PowerShell runs it |

Trailmark itself needs nothing else: no WSL, no Windows Sandbox and no other package. Its skills run their commands in the shell Claude Code, Codex or Antigravity already uses.

<details>
<summary><strong>About "the sandbox" (Node permission model vs host sandboxes)</strong></summary>

In these docs "the sandbox" means Node's permission model (`node --permission`), a part of Node.js itself. It is not the Windows Sandbox feature, and there is nothing to install or turn on for it. It works the same on Windows, macOS and Linux, and CI runs the sandbox check on all three with Node 22, 24 and 26. The installer runs that check (`node plugins/trailmark/scripts/trailmark.js --sandbox-check`, the Claude Code plugin's; the Codex and Antigravity copies have the same one) on your machine and stops if it fails.

Codex has a sandbox of its own that decides where the agent may write; the docs call that one "Codex's sandbox". Antigravity also has a terminal sandbox that asks for approval before commands write outside the workspace.

Installed straight from GitHub, no installer runs. `/trailmark:memory-setup` then checks Node and runs the sandbox check when you set up a repo, and session start warns about a Node that is too old.

</details>

## Install

| Host | Source | Install command | Guide |
|---|---|---|---|
| **Claude Code** | GitHub marketplace or release zip | `claude plugin marketplace add cptjamestiberiouskirk-pixel/trailmark` then `claude plugin install trailmark@trailmark` | [Below](#claude-code), [MANUAL.md](MANUAL.md) section 3 |
| **Codex** | Downloaded release zip | `codex plugin marketplace add <release folder>` then install in the ChatGPT app (or `codex plugin add`) | [Below](#codex), [MANUAL.md](MANUAL.md) section 8 |
| **Antigravity** | Downloaded release zip | `agy plugin install ./plugins/trailmark-antigravity` from the release folder | [Below](#antigravity), [MANUAL.md](MANUAL.md) section 17 |

### Claude Code

Straight from GitHub:

```text
claude plugin marketplace add cptjamestiberiouskirk-pixel/trailmark
claude plugin install trailmark@trailmark
```

Or [download a release](https://github.com/cptjamestiberiouskirk-pixel/trailmark/releases), check it against its `.sha256` file, unzip it somewhere permanent that only you can write to, and run the installer. It checks Node, git and Claude Code, and proves the sandbox works on your machine before it installs anything.

| Platform | Command |
|---|---|
| macOS, Linux | `./install.sh` |
| Windows | double-click `install.cmd`, which needs nothing extra. Or, with PowerShell 7 installed ("What you need" above says how to get it), `pwsh -NoProfile -ExecutionPolicy Bypass -File install.ps1` |

`--check` (`-Check` on Windows) runs the checks without changing anything.

### Codex

Part of the install happens in the app, so there is no single command for it.

1. [Download a release](https://github.com/cptjamestiberiouskirk-pixel/trailmark/releases), check it against its `.sha256` file, and unzip it somewhere permanent that only you can write to.
2. Add the Codex marketplace. If you use Claude Code too, run the installer with `--codex` (`-Codex` on Windows, also through `install.cmd`): it installs the Claude Code plugin, then adds the Codex marketplace. The installer needs Claude Code, so for Codex alone add the marketplace by hand:

   ```text
   codex plugin marketplace add <release folder>
   ```

3. Restart the ChatGPT desktop app, open Plugins, choose the `trailmark-codex` marketplace and install `trailmark-codex`. Review and trust its hooks when the app asks (or under Settings, Hooks configuration, when it does not ask). `codex plugin add trailmark-codex@trailmark-codex` installs it from the command line instead ([MANUAL.md](MANUAL.md), section 8).
4. On Windows, set `NoDefaultCurrentDirectoryInExePath` ([MANUAL.md](MANUAL.md), section 9) and restart the app once more.

The [Codex copy's README](plugins/trailmark-codex/README.md) and [MANUAL.md](MANUAL.md), section 8, have every step in full, with what has and hasn't been tested.

### Antigravity

1. [Download a release](https://github.com/cptjamestiberiouskirk-pixel/trailmark/releases), check it against its `.sha256` file, and unzip it somewhere permanent that only you can write to.
2. From the release folder, install the plugin locally:

   ```text
   agy plugin install ./plugins/trailmark-antigravity
   ```

3. On Windows, set `NoDefaultCurrentDirectoryInExePath` ([MANUAL.md](MANUAL.md), section 9) and restart Antigravity.

The [Antigravity copy's README](plugins/trailmark-antigravity/README.md) and [MANUAL.md](MANUAL.md), section 17, cover the install, repo setup and differences in full. Trailmark ships no MCP server, so this plugin has no `mcp_config.json`.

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
| **1. Set up a repo** | `/trailmark:memory-setup` | `/trailmark:memory-setup` in Claude Code, or run `init` in a terminal ([MANUAL.md](MANUAL.md), section 8, step 6) | `/trailmark:memory-setup` in Claude Code, or run `init --force` with `JBMEM_ANTIGRAVITY_INIT=1` ([MANUAL.md](MANUAL.md), section 17) |
| **2. Verify session start** | New session shows `[trailmark] handoff ..., sandbox on` | New chat, ask agent to run `tm-memory-setup` (Codex shows `[trailmark]` only on warnings) | New conversation, run `/tm-memory-setup` |
| **3. Save a checkpoint** | `/trailmark:checkpoint` | Ask agent to run `tm-checkpoint` (approving write outside workspace) | `/tm-checkpoint` (approving terminal sandbox write) |
| **4. Wrap up a session** | `/trailmark:session-end` | Ask agent to run `tm-session-end` | `/tm-session-end` |

<details>
<summary><strong>Steps for each tool</strong></summary>

**In Claude Code:**

1. Open Claude Code in a repo and run `/trailmark:memory-setup`.
2. Start a new session. Look for a status line like `[trailmark] handoff 2 h old, ~900 tokens injected, sandbox on`.
3. Work as usual. Run `/trailmark:checkpoint` whenever you want the note brought up to date, and `/trailmark:session-end` before you stop.

**In Codex:**

1. Set the repo up. If you also use Claude Code in it, run `/trailmark:memory-setup` there. For a repo you use only from Codex, run the `init` command in [MANUAL.md](MANUAL.md), section 8, step 6, yourself in a terminal.
2. Start a new Codex chat in the repo and ask the agent to run the `tm-memory-setup` skill. It runs the sandbox check and confirms the chat got the handoff. Codex shows a `[trailmark]` message only when there is a warning, so don't wait for a status line.
3. Work as usual. Ask the agent to run `tm-checkpoint` whenever you want the note brought up to date, and `tm-session-end` before you stop. Codex asks you to approve each checkpoint's write, since the note lives outside the workspace. Parking an idea, a note and a search ask too: each first saves its text in a file there.

**In Antigravity:**

1. Set the repo up. If you also use Claude Code in it, run `/trailmark:memory-setup` there. For a repo you use only from Antigravity, run `init --force` with `JBMEM_ANTIGRAVITY_INIT=1` in a terminal ([MANUAL.md](MANUAL.md), section 17).
2. Start a new Antigravity conversation in the repo and run `/tm-memory-setup`. It runs the sandbox check and confirms the session-start note arrived.
3. Work as usual. Run `/tm-checkpoint` whenever you want the note brought up to date, and `/tm-session-end` before you stop. Antigravity's terminal sandbox asks for non-workspace file access approval on writes to the shared memory folder.

</details>

## Host differences

All three copies read and write the same `handoff.md` inside `~/.claude/projects/<project>/memory/`, so any of the three agents can pick up where another stopped.

| Feature | Claude Code (`plugins/trailmark`) | Codex (`plugins/trailmark-codex`) | Antigravity (`plugins/trailmark-antigravity`) |
|---|---|---|---|
| **Skill names** | `/trailmark:checkpoint`, `session-end`, `park`, `recall`, `memory-prune`, `memory-setup` | `tm-checkpoint`, `tm-session-end`, `tm-park`, `tm-recall`, `tm-memory-prune`, `tm-memory-setup` (ask agent) | `tm-checkpoint`, `tm-session-end`, `tm-park`, `tm-recall`, `tm-memory-prune`, `tm-memory-setup` (`/tm-...`) |
| **Shared handoff, version check (exit 3) & line guard (exit 4)** | Yes | Yes | Yes |
| **Commits since the handoff & active-session list at start** | Yes | Yes | Yes |
| **Milestone reminders** | Commits, PR merges and subagent results (`PostToolUse`) | Commits and PR merges (`PostToolUse`; no subagent reminder) | Commits and PR merges, queued on `PostToolUse` and injected on the next `PreInvocation` (no subagent reminder) |
| **Pause / reboot watch** | `UserPromptSubmit`, with a `[trailmark]` line shown to you | `UserPromptSubmit`, asks the agent with no message shown (tested in `codex exec`; desktop app not yet checked) | `PreInvocation`, checked once per new input |
| **Context watch** | Requests a checkpoint at 85%, 90% and 95% of auto-compaction | Not available | Not available |
| **Compaction snapshot** | `PreCompact` git-state snapshot (`snapshots/<session>.md`) | `PreCompact` git-state snapshot (`snapshots/<session>.md`) | No `PreCompact` hook |
| **Handoff after compaction** | `SessionStart` re-injects handoff, commits on `HEAD` since the handoff's `HEAD`, and snapshot | Desktop app runs `SessionStart` after compaction; whether text reaches the compacted chat is not yet checked | No compaction hook: run `/tm-checkpoint` before compacting and `/tm-recall` after |
| **Memory writes** | Sandboxed writer (`node --permission`) | Sandboxed writer (`node --permission`), plus approval per write unless memory folder is a writable root | Sandboxed writer (`node --permission`), plus Antigravity terminal sandbox approval (`BypassSandbox`) |

- See the [Codex copy's README](plugins/trailmark-codex/README.md) for every difference and what has been tested.
- Trailmark has no MCP server, so the Antigravity copy ships no `mcp_config.json`. The [Antigravity copy's README](plugins/trailmark-antigravity/README.md) covers its details.

## Optional: the Windows watchdog

`tools/windows` in the downloaded release (not the GitHub marketplace install, which has no release folder of its own) holds `trailmark-watchdog`, a separate tool that watches the release folder, and what Claude Code's settings run, for changes and for content that looks malicious. It runs as a scheduled task under your account, needs no admin rights, and never changes anything it watches. Neither plugin installs it. See [MANUAL.md](MANUAL.md), section 10.

## Documentation

| Document | Contents |
|---|---|
| [MANUAL.md](MANUAL.md) | Installing by hand, setup, every setting, Codex, Antigravity, the watchdog, troubleshooting, uninstalling, moving from jb-memory |
| [docs/how-it-works.md](docs/how-it-works.md) | Each hook in detail, how commits are traced, parallel sessions, the sandbox, exactly what is read and written |
| [SECURITY.md](SECURITY.md) | The threat model, known limits, and how to report a vulnerability |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each release |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Running the tests, keeping the plugin copies in step, sending changes |

Questions and bug reports go to [GitHub issues](https://github.com/cptjamestiberiouskirk-pixel/trailmark/issues). Security problems go through the private route in [SECURITY.md](SECURITY.md).

## Repository layout

| Path | Purpose |
|---|---|
| `plugins/trailmark/` | The Claude Code plugin |
| `plugins/trailmark-codex/` | The Codex copy |
| `plugins/trailmark-antigravity/` | The Antigravity copy |
| `tools/windows/` | `trailmark-watchdog` and the Windows diagnostic scripts |
| `tools/install-check.js`, `install.*` | The installers |
| `migrate-from-jb-memory.cmd`, `tools/migrate-from-jb-memory.*` | Moves a jb-memory install to Trailmark |
| `.claude-plugin/`, `.agents/plugins/` | The Claude Code and Codex marketplace files |

## License

MIT, see [LICENSE](LICENSE). Trailmark began as a rewritten fork of [memory-toolkit](https://github.com/IlyaGorsky/memory-toolkit) 1.9.15 by Ilya Gorsky, also MIT. It used to be called jb-memory; [MANUAL.md](MANUAL.md), section 15, covers moving from it.
