<div align="center">

<img src="plugins/trailmark/.claude-plugin/icon.png" alt="Trailmark icon" width="96" height="96">

# Trailmark

**Per-project session handoffs for Claude Code, Codex, and Antigravity, backed by git history and Node's permission sandbox.**

[![tests](https://github.com/cptjamestiberiouskirk-pixel/trailmark/actions/workflows/tests.yml/badge.svg)](https://github.com/cptjamestiberiouskirk-pixel/trailmark/actions/workflows/tests.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Claude Code](https://img.shields.io/badge/Agent-Claude_Code-D97757)](plugins/trailmark/README.md)
[![Codex](https://img.shields.io/badge/Agent-Codex-10A37F)](plugins/trailmark-codex/README.md)
[![Antigravity](https://img.shields.io/badge/Agent-Antigravity-4285F4)](plugins/trailmark-antigravity/README.md)

[Why](#why) | [Features](#features) | [Architecture](#architecture) | [What you need](#what-you-need) | [Install](#install) | [Quick start](#quick-start) | [Host differences](#host-differences) | [Documentation](#documentation)

</div>

<div align="center">
  <img src="plugins/trailmark/docs/session-start.png" alt="A new session's view: the handoff from the last session, then the commits made since it was written, with the next step one of them may already cover" width="880">
  <p><em>What a fresh session receives: the saved handoff followed by commits made since it was written, highlighting any next step those commits may already cover.</em></p>
</div>

## Why

A new Claude Code, Codex or Antigravity session starts cold. After a `/clear` or a compaction you explain the project again, or the agent rereads the code and sometimes redoes a fix that was already committed. Claude Code's own memory keeps stable facts about a project. Trailmark adds the part that changes from one session to the next: what was just done, what comes next, the decisions behind it and the questions still open.

The agent updates the note at milestones (a commit, a merged PR, a subagent's result in Claude Code, or before a compaction), and Trailmark hands it to the next session within a fixed size budget. It checks the note against git first, so a session sees the commits made since the note was written.

## Features

- **Bounded session-start handoff:** Injected in every new session and kept under 8,500 characters so it fits inside Claude Code's 10,000-character hook limit (and stays inline in Codex). When the note runs long, a cut note says which sections were left out.
- **Git commit delta since last write:** Commits made since the handoff's recorded `HEAD` are listed at session start, along with any next-step item they may already cover.
- **Milestone reminders and snapshots:** Reminds the agent to checkpoint after commits and PR merges (in Claude Code, after subagent results too), and saves a git-state snapshot before each compaction in Claude Code and Codex.
- **Pre-compaction context watch:** Requests a checkpoint as the session nears auto-compaction, so the note is current before Claude Code summarizes the session (Claude Code only).
- **Version-checked writes:** Parallel sessions and worktrees cannot silently overwrite each other's notes. Writes that omit lines added by another session are refused until merged or approved.
- **Shared multi-agent store:** One shared note in `~/.claude/projects/<project>/memory/` for Claude Code, Codex and Antigravity in the same repo; its `Updated:` line names the agent that wrote it last.
- **Opt-in per repo:** Nothing happens in a repo until you set it up there.

Trailmark runs no background model and makes no network requests, and there is no telemetry. Each hook starts a small launcher: it runs git with hardened settings to look up commits and status, and writes only a few files of its own. The part that writes runs under Node's permission model, which lets it write only in the repo's memory folder and start no programs. [SECURITY.md](SECURITY.md) has the full model and its limits.

## Architecture

```mermaid
flowchart LR
    Store["Shared Memory (~/.claude/projects/<project>/memory/handoff.md)"]
    GitLog["Hardened git log (commits since handoff HEAD)"]
    Start["SessionStart Hook (scripts/trailmark.js)"]
    Payload["Injected Context (<8,500-char handoff + git commit delta)"]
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

Every hook and skill command enters through the copy's launcher (`scripts/trailmark.js`). Outside the sandbox, the launcher resolves the repo's shared memory folder and runs hardened `git` commands (fsmonitor, hooks, transports, signing programs, pagers and repo-configured filters disabled) to inspect `HEAD` and recent commits. Memory-folder writes (`scripts/memory.js` for checkpoints, archives and parked ideas, and `scripts/hook-*.js` for snapshots and event logs) run under `node --permission`, restricted to `~/.claude/projects/<project>/memory/` with child processes, worker threads, native addons and WASI disabled.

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

| Host | Source | Primary install path | Full guide |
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
| **1. Enable in a repo** | `/trailmark:memory-setup` | `/trailmark:memory-setup` in Claude Code, or run `init` in a terminal ([MANUAL.md](MANUAL.md), section 8, step 6) | `/trailmark:memory-setup` in Claude Code, or run `init --force` with `JBMEM_ANTIGRAVITY_INIT=1` ([MANUAL.md](MANUAL.md), section 17) |
| **2. Verify session start** | New session shows `[trailmark] handoff ..., sandbox on` | New chat, ask agent to run `tm-memory-setup` (Codex shows `[trailmark]` only on warnings) | New conversation, run `/tm-memory-setup` |
| **3. Save a checkpoint** | `/trailmark:checkpoint` | Ask agent to run `tm-checkpoint` (approving write outside workspace) | `/tm-checkpoint` (approving terminal sandbox write) |
| **4. Wrap up a session** | `/trailmark:session-end` | Ask agent to run `tm-session-end` | `/tm-session-end` |

<details>
<summary><strong>Detailed walkthrough per host</strong></summary>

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

| Capability | Claude Code (`plugins/trailmark`) | Codex (`plugins/trailmark-codex`) | Antigravity (`plugins/trailmark-antigravity`) |
|---|---|---|---|
| **Skill names** | `/trailmark:checkpoint`, `session-end`, `park`, `recall`, `memory-prune`, `memory-setup` | `tm-checkpoint`, `tm-session-end`, `tm-park`, `tm-recall`, `tm-memory-prune`, `tm-memory-setup` (ask agent) | `tm-checkpoint`, `tm-session-end`, `tm-park`, `tm-recall`, `tm-memory-prune`, `tm-memory-setup` (`/tm-...`) |
| **Milestone reminders** | Commits, PR merges and subagent results (`PostToolUse`) | Commits and PR merges (`PostToolUse`; no subagent reminder) | Queued on `PostToolUse` and injected on the next `PreInvocation` (no subagent reminder) |
| **Compaction snapshot** | `PreCompact` git-state snapshot | `PreCompact` git-state snapshot | No `PreCompact` hook |
| **Context watch** | Requests a checkpoint as auto-compaction nears | Not available | Not available |
| **Memory writes** | Sandboxed writer (`node --permission`) | Approval per write, unless memory folder is a writable root | Antigravity terminal sandbox approval (`BypassSandbox`) |

- **Codex details:** See the [Codex copy's README](plugins/trailmark-codex/README.md) for every difference and what has been tested.
- **Antigravity details:** Trailmark has no MCP server, so `trailmark-antigravity` ships no `mcp_config.json`. See the [Antigravity copy's README](plugins/trailmark-antigravity/README.md) for full details.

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
