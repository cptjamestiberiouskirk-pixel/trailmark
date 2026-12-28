# Trailmark manual

Trailmark keeps one short state file per repository (`handoff.md`) and injects it at the start of every session in Claude Code, Codex and Antigravity. As you work, hooks track commits, pull request merges, approaching compactions and shutdown prompts, and remind the active agent to update the note through full checkpoints or single-item quick patches. All three agents and every linked git worktree of a repository read and write the same file under version and line-ownership guards, so sessions can run side by side or hand work off across tools without overwriting each other.

Sections 2 to 7 cover requirements, installation, repository setup, daily commands, the handoff format and configuration across all three hosts. Section 8 covers Codex-specific setup in the ChatGPT desktop app, sections 9 to 11 cover the Windows `PATH` lookup setting, optional watchdog and diagnostic scripts, sections 12 to 16 cover updating, troubleshooting, uninstalling, migrating from jb-memory and git skip reasons, section 17 covers Antigravity-specific setup and hook behavior, and section 18 covers the optional read-only MCP server. Internals live in [docs/how-it-works.md](docs/how-it-works.md) and the threat model lives in [SECURITY.md](SECURITY.md).

Covers Claude Code, Codex and Antigravity (with optional trailmark-watchdog 1.7.0 on Windows). MIT licensed.

## Contents

1. [What's in the package](#1-whats-in-the-package)
2. [Requirements](#2-requirements)
3. [Install](#3-install)
4. [Set up a repo](#4-set-up-a-repo)
5. [Day to day](#5-day-to-day)
6. [The handoff](#6-the-handoff)
7. [Configuration](#7-configuration)
8. [Codex (ChatGPT desktop app)](#8-codex-chatgpt-desktop-app)
9. [Windows: the working-folder lookup](#9-windows-the-working-folder-lookup)
10. [trailmark-watchdog (Windows)](#10-trailmark-watchdog-windows)
11. [Diagnostic scripts (Windows)](#11-diagnostic-scripts-windows)
12. [Updating](#12-updating)
13. [Troubleshooting](#13-troubleshooting)
14. [Uninstall](#14-uninstall)
15. [Moving from an older install](#15-moving-from-an-older-install)
16. [Reference: why git or the file list is skipped](#16-reference-why-git-or-the-file-list-is-skipped)
17. [Antigravity](#17-antigravity)
18. [Optional read-only MCP server](#18-optional-read-only-mcp-server)

## 1. What's in the package

| Path | What it is |
|---|---|
| `trailmark`, `trailmark.cmd`, `tools/trailmark-cli.js` | Release-folder command-line wrapper for `install`, `init` and `doctor` (sections 3, 4 and 13) |
| `install.sh` | Installer for macOS and Linux |
| `install.ps1`, `install.cmd` | Installer for Windows (`install.cmd` runs the `.ps1` without changing the execution policy) |
| `migrate-from-jb-memory.cmd`, `tools/migrate-from-jb-memory.*` | Moves an install of jb-memory, the name before 0.5.0, to Trailmark (section 15) |
| `.claude-plugin/marketplace.json` | The Claude Code marketplace, named `trailmark-claude` (`trailmark` up to 0.6.3) |
| `plugins/trailmark/` | The Claude Code plugin: hooks, six skills, the launcher, the optional read-only MCP server (section 18) and its tests |
| `.agents/plugins/marketplace.json` | The Codex marketplace, named `trailmark-codex` |
| `plugins/trailmark-codex/` | The same plugin adapted to Codex, sharing each repo's handoff with Claude Code and Antigravity (section 8) |
| `plugins/trailmark-antigravity/` | The same plugin adapted to Antigravity, sharing each repo's handoff with Claude Code and Codex (section 17) |
| `tools/windows/` | trailmark-watchdog, its installer and test, and the diagnostic scripts |
| `tools/install-check.js` | Small checks the installers run |
| `README.md`, `MANUAL.md`, `SECURITY.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `LICENSE` | Documentation |
| `docs/how-it-works.md` | The technical reference: how commits are found in command text, the lock, the size budget. This manual doesn't repeat it |
| `SHA256SUMS` | A checksum for every file in the release (`sha256sum -c SHA256SUMS`) |
| `.github/` | The tests run for each change (CI) |

## 2. Requirements

| | Needed | Notes |
|---|---|---|
| Node.js | 22.23.4, 24.22.1 or 26.12.1, or later in the same line | Every hook runs `node`. Older releases miss two fixes to the permission model the sandbox relies on, and the installer refuses them unless you pass `--allow-old-node` / `-AllowOldNode`. Lines before 22, and odd-numbered lines before 26, are refused the same way, since they get no security releases |
| Claude Code | 2.1.304 or later (the oldest tested) | The hooks use the `args` and `if` options, which 2.1.42 ignores. Versions between the two are untested. The installer warns on an older one. The installers need the `claude` command only when they install for Claude Code (section 3) |
| git | Any current release | Optional. Without it nothing breaks, but no commits are logged and the handoff's `Updated:` line has no branch or HEAD |
| Windows | Windows 10 or 11. PowerShell 7 (`pwsh`) for the commands this manual gives | PowerShell 7 isn't part of Windows: `winget install --id Microsoft.PowerShell --source winget` installs it next to Windows PowerShell 5.1, which stays. Every `pwsh` command in this manual needs it. `install.cmd`, `trailmark.cmd` and the other `.cmd` files need nothing extra, since they start the built-in Windows PowerShell 5.1 (`trailmark.cmd` uses `pwsh` for `install` and `doctor` when it is on PATH, and falls back to 5.1). trailmark-watchdog is the exception: it needs 5.1, which its scheduled scans run under, so its commands in section 10 use `powershell.exe` and need no PowerShell 7 |
| macOS, Linux | bash | The plugin's tests run in CI on Linux, macOS and Windows. `trailmark install` and `trailmark doctor` start `install.sh` with `bash`; `./trailmark` and `./install.sh` themselves run under `/bin/sh`. The installer is tested on Linux |
| Codex copy | The ChatGPT desktop app with Codex mode, and the Codex CLI for the marketplace command (the installer warns and leaves that step out without it) | Tested with the desktop app on Windows. macOS and Linux are untested there, though CI runs the copy's own tests on all three |
| Antigravity copy | Antigravity IDE or the Antigravity CLI (`agy`) | The installer needs `agy` when it installs for Antigravity, and runs `agy plugin install` (section 17) |

You install these yourself. The installers check for them and install none (section 3 says which check stops the install and which only warns).

"The sandbox" in this manual is Node's permission model (`node --permission`), built into Node.js on Windows, macOS and Linux. It is not the Windows Sandbox feature and needs nothing installed besides Node. Two hosts also run their own command sandboxes: "Codex's sandbox" (section 8) and "Antigravity's terminal sandbox" (section 17) restrict where agent shell commands may write, so writes to the shared memory folder outside the workspace ask for your approval.

## 3. Install

Put the extracted release folder somewhere permanent that only you can write to, such as `~/tools/trailmark` or `%USERPROFILE%\tools\trailmark`. Claude Code loads `plugins/trailmark` from that folder in place, Codex registers the folder as a local marketplace and caches `trailmark-codex` under `~/.codex/plugins/cache/`, and Antigravity copies `plugins/trailmark-antigravity` into `~/.gemini/config/plugins/trailmark-antigravity`. Moving or deleting the release folder breaks Claude Code's in-place load and Codex's marketplace path, and anyone who can write to that folder can change what runs.

The installer sets up Trailmark for each tool whose CLI it finds on `PATH`: `claude` (Claude Code), `codex` (Codex) and `agy` (Antigravity). Pass `--claude`, `--codex` or `--antigravity` (`-Claude`, `-Codex`, `-Antigravity` in `install.ps1`) to install for specific tools only. No tool requires another one. For Codex, finish installing the plugin inside the ChatGPT app (section 8).

### With the installer

macOS or Linux:

```bash
cd ~/tools/trailmark
./trailmark install
```

(`./install.sh` runs the installer script directly.)

Windows: in `%USERPROFILE%\tools\trailmark`, run `.\trailmark.cmd install`, or double-click `install.cmd` (neither needs PowerShell 7). To run `install.ps1` directly in PowerShell 7 (section 2):

```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File "$env:USERPROFILE\tools\trailmark\install.ps1"
```

The release-folder CLI (`./trailmark` on macOS and Linux, `.\trailmark.cmd` on Windows, both running `tools/trailmark-cli.js`) provides one command across platforms for `install`, `init` (section 4) and `doctor` (section 13). Before starting a subcommand, it sets `NoDefaultCurrentDirectoryInExePath=1` and strips `PATH` down to verified local absolute directories, excluding the release folder (and its subfolders) and the current working folder itself.

The installer downloads nothing and edits no file inside the release folder. It stops at the first failed check and prints what to fix. Afterwards, enable Trailmark in each repository you want covered (section 4). When Claude Code was not installed, the installer prints the `trailmark init` and `init --force` commands for repositories used only with Codex or Antigravity (section 8, step 6, and section 17, step 4).

The installer runs these steps in order:

1. **Sanitize `PATH` and check tools.** It drops `PATH` entries that are not absolute local directories (`.`, empty entries, relative or drive-relative paths, and network paths or links to them; `install.sh` also drops the working folder, refuses a slashless `$0` such as `bash install.sh` without `./`, and stops if no absolute local `PATH` directory remains; on Windows `install.ps1` keeps existing verified-local folders only). It warns when relative entries are dropped (or empty, `//` network and network-linked entries in `install.sh`), checks the Node version against the security floor, and looks up `git` plus the CLI for each selected host (`claude`, `codex`, `agy`).
2. **Verify release-folder ownership and links.** It refuses a release folder that another account could modify or that contains symbolic links or junctions ("Folder permissions" below).
3. **Check Windows CWD lookup.** On Windows, it checks `NoDefaultCurrentDirectoryInExePath` (section 9).
4. **Verify Node's permission model.** It runs `--sandbox-check` for each plugin copy being installed.
5. **Check existing Claude Code installs.** For Claude Code, it refuses while `jb-memory` (the name before 0.5.0) is installed at any scope, when Trailmark is already installed from another marketplace, or when `trailmark-claude` points at a different folder.
6. **Install for Claude Code.** It runs `claude plugin validate` (also run during `--check` and `--preflight`), `claude plugin marketplace add <folder>` and `claude plugin install trailmark@trailmark-claude` at user scope. If `trailmark@trailmark` (the ID up to 0.6.3) is installed from this folder at user scope, it migrates it automatically: uninstalls the old ID, removes the `trailmark` marketplace unless another plugin uses it, installs `trailmark@trailmark-claude`, preserves its enabled/disabled state, and removes orphaned `plugins/cache/trailmark/trailmark` directories that Claude Code marked unused. If the old ID came from another folder or GitHub, it stops unless `--repoint` is passed. Re-running finishes an interrupted migration; memory folders are untouched.
7. **Add the Codex marketplace.** For Codex, it runs `codex plugin marketplace add <folder>` and prints the remaining ChatGPT app steps (or warns and skips if `codex` is not on `PATH`).
8. **Install for Antigravity.** For Antigravity, it runs `agy plugin validate --strict` (also run during `--check`). If validation fails, `agy plugin list --json` fails or cannot be parsed, or `trailmark-antigravity` is already installed, it stops when `--antigravity` was passed explicitly; when `agy` was only auto-detected on `PATH`, it warns, skips Antigravity and continues with the remaining tools. It never overwrites an existing Antigravity install, printing the update command instead (section 12). Otherwise it runs `agy plugin install <folder>/plugins/trailmark-antigravity`. If every auto-detected tool was skipped, it exits with code 1 (`--check` included).

Options:

| trailmark install | install.sh | install.ps1 | Effect |
|---|---|---|---|
| `--check` | `--check` | `-Check` | Run the checks only; change nothing |
| (`trailmark doctor`) | `--doctor` | `-Doctor` | Run the checks for `trailmark doctor`; an already-installed Antigravity copy counts as ok |
| `--claude` | `--claude` | `-Claude` | Install for Claude Code. Naming any tool installs for the named ones only; with none named, the installer picks each one whose command is on PATH |
| `--codex` | `--codex` | `-Codex` | Install for Codex: add the Codex marketplace (section 8) |
| `--antigravity` | `--antigravity` | `-Antigravity` | Install for Antigravity (section 17) |
| `--preflight` | `--preflight` | `-Preflight` | The same checks, with jb-memory not counted as another copy. With no tool named, for Claude Code only. The migration script (section 15) runs this before it removes anything |
| `--watchdog` (Windows only) | (none) | `-Watchdog` | Also install trailmark-watchdog (section 10) |
| `--set-no-cwd-lookup` (Windows only) | (none) | `-SetNoCwdLookup` | Set `NoDefaultCurrentDirectoryInExePath=1` for your user |
| `--allow-old-node` | `--allow-old-node` | `-AllowOldNode` | Continue on a Node below the security floor |
| `--repoint` | `--repoint` | `-Repoint` | Let an existing `trailmark-claude` marketplace that points elsewhere point here, or move `trailmark@trailmark` installed from another folder or from GitHub to this folder |
| `--uninstall` | `--uninstall` | `-Uninstall` | Uninstall for the named tools, or for each one found (section 14) |

Exit codes:

| Code | Meaning |
|---|---|
| 0 | Done |
| 1 | Stopped at a failed check. The FAIL line says why |
| 2 | Invalid usage or a failed `--uninstall` step. Usage errors include an unknown subcommand or flag (such as `--watchdog` or `--set-no-cwd-lookup` on macOS and Linux, or `--repo` missing a path or passed twice), or combining `--uninstall` / `-Uninstall` with `--check` / `-Check`, `--doctor` / `-Doctor` or `--preflight` / `-Preflight`. During `--uninstall` / `-Uninstall`, exit 2 also occurs if a removal command fails for a reason other than already being absent; if `claude`, `agy` or (for Antigravity uninstall) a local `node` outside the release folder is missing from `PATH` (missing `codex` only warns, while an unsafe `codex` link on `PATH` in `install.sh` exits 2); if `trailmark-codex` is still installed in the ChatGPT app (its marketplace is kept until you remove it there); or if Codex's `config.toml` cannot be read or verified as a local plain file, or its location is unknown (`HOME` and `CODEX_HOME` unset on macOS/Linux; `USERPROFILE` and `CODEX_HOME` unset on Windows) |
| 3 | From `install.ps1`: Trailmark was installed but trailmark-watchdog wasn't. The watchdog installer's output says why |

#### Folder permissions

The installer refuses the release folder, or any folder above it, when someone other than you can write to it or replace it. A folder above it must belong to you or to root (Administrators and the system accounts on Windows). A file or the release folder owned by another user is refused on Windows and gets a warning on macOS and Linux.

On macOS and Linux, a group named after you counts as yours only while nobody else is in it, either as a listed member or as their main group. Any other group with write access counts as shared. On Linux, access-list entries (setfacl) that let others write are refused as well. Folders above the release may also belong to root.

On Windows, only you, Administrators, SYSTEM, TrustedInstaller and CREATOR OWNER may hold write rights, compared by SID. An owner or an access rule that can't be identified is refused too.

### By hand

From the release folder, you can validate and install each host copy directly.

**Claude Code:**

```text
node plugins/trailmark/scripts/trailmark.js --sandbox-check
claude plugin validate <release folder>
claude plugin marketplace add <release folder>
claude plugin install trailmark@trailmark-claude
```

User scope (the default) covers the terminal, the desktop app's local sessions and VS Code, since they share the same settings. `claude plugin list` should list `trailmark@trailmark-claude` as enabled from `<release folder>/plugins/trailmark`.

**Codex:** run `node plugins/trailmark-codex/scripts/trailmark.js --sandbox-check` and `codex plugin marketplace add <release folder>`, then complete the ChatGPT app steps in section 8.

**Antigravity:**

```text
node plugins/trailmark-antigravity/scripts/trailmark.js --sandbox-check
agy plugin validate --strict ./plugins/trailmark-antigravity
agy plugin install ./plugins/trailmark-antigravity
```

See section 17 for Windows notes and repository setup.

### From a git host (Claude Code only)

Claude Code can also install straight from GitHub without a local release folder:

```text
claude plugin marketplace add cptjamestiberiouskirk-pixel/trailmark
claude plugin install trailmark@trailmark-claude
```

Claude Code then caches a copy instead of loading a folder in place, and `claude plugin marketplace update trailmark-claude` pulls updates. The release-folder CLI (`trailmark`), installers, `trailmark-watchdog` and Windows diagnostic scripts require a downloaded release folder, and both Codex (section 8) and Antigravity (section 17) install from a downloaded release folder.

Up to 0.6.3 the Claude Code plugin ID was `trailmark@trailmark`. To move a GitHub install to the new ID:

```text
claude plugin uninstall trailmark@trailmark
claude plugin marketplace remove trailmark
claude plugin marketplace add cptjamestiberiouskirk-pixel/trailmark
claude plugin install trailmark@trailmark-claude
```

Skip the second command if another plugin comes from the `trailmark` marketplace, and run `claude plugin disable trailmark@trailmark-claude` afterwards if the old plugin was disabled. When migrating a local release-folder install by hand, delete any leftover `plugins/cache/trailmark/trailmark` folder under `~/.claude` (or `CLAUDE_CONFIG_DIR`) so session start does not warn about a duplicate cached copy. (A GitHub-hosted move has not been tested; remove that cache folder if it remains.)

## 4. Set up a repo

Trailmark stays inactive in a repository until you opt that repository in. All three copies share the same memory folder (`~/.claude/projects/<key>/memory`), so setting a repository up once enables it for Claude Code, Codex and Antigravity together, as well as every linked git worktree of that repository. (Worktrees of a bare repository have no shared main checkout and therefore get separate memory folders.)

### Repositories used with Claude Code

1. Open Claude Code at the repository root and run `/trailmark:memory-setup`.
2. The skill checks Node, runs `--sandbox-check`, resolves `~/.claude/projects/<key>/memory`, asks whether the repository is public (enabling extra checks before `memory-prune` promotes rules into tracked files), and creates `.jbmem.json`, `handoff.md` and the memory subfolders.
3. Start a new session (or run `/clear`) and confirm the `[trailmark] ... sandbox on` status line appears. Test the terminal and the Claude desktop app separately if you use both. If you also use Codex or Antigravity in that repository, no second `init` is needed.

### Repositories used only with Codex or Antigravity

Open a standalone terminal outside the agent at the repository's top folder and run `trailmark init`:

- **macOS or Linux:** `"<release folder>/trailmark" init` (or `"<release folder>/trailmark" init --repo=<dir>` from elsewhere)
- **Windows PowerShell:** `cd` to the repository root first, then run `& "<release folder>\trailmark.cmd" init` (do not pass `--repo=` to `trailmark.cmd` from PowerShell)

Add `--public` for a public repository, or `--allow-old-node` to continue below the Node security floor. `trailmark init` requires an interactive terminal (TTY on standard input and output) where you type the repository folder's name to confirm. For non-interactive setup scripts outside an agent session, set `JBMEM_CLI_INIT=1` for that single command and pass `--force` when Claude Code has never opened the repository. You can also invoke the host copy's launcher directly with `JBMEM_CODEX_INIT=1` (section 8, step 6) or `JBMEM_ANTIGRAVITY_INIT=1` (section 17, step 4). `trailmark init` refuses to run whenever an agent session environment variable is set to a non-whitespace value (`CLAUDECODE`, `CLAUDE_CODE_ENTRYPOINT`, `CODEX_SANDBOX`, `CODEX_SANDBOX_NETWORK_DISABLED`, `CODEX_THREAD_ID`, `ANTIGRAVITY_AGENT` or `ANTIGRAVITY_CONVERSATION_ID`).

Then verify the setup inside your host: run `$tm-memory-setup` in a new Codex chat (section 8, step 7), run `/tm-memory-setup` in a new Antigravity conversation (section 17, step 5), or run `"<release folder>/trailmark" doctor` (`& "<release folder>\trailmark.cmd" doctor` in PowerShell) from a terminal inside the repository (section 13).

### Turning Trailmark off for a repo

Delete `.jbmem.json` from the repository's memory folder. Every copy's hooks stop acting in that repository while your existing `handoff.md`, `archive/`, `parked/` and `notes/` files remain intact.

## 5. Day to day

Hooks handle most state tracking automatically once a repository is set up:

| Event | Claude Code | Codex | Antigravity |
|---|---|---|---|
| **New session / chat / conversation** | Injects budget-capped `handoff.md`, commits since `HEAD` and 3-hour peers; shows `[trailmark] ...` status line | Same injection; `[trailmark]` message shown only on warnings | Same injection with `[trailmark] Antigravity copy of trailmark.` banner; warnings sent in `metadata.user_markdown` |
| **Resumed session** | Injects handoff age (and asks to re-read if another session wrote since); sweeps unlogged commits | Same | Same if Antigravity reports a resume (not yet verified in a live host) |
| **`git commit` or `gh pr merge`** | Logs commits from the folder they ran in (`PreToolUse` + `PostToolUse` / `PostToolUseFailure`) and throttles checkpoint reminders | Logs commits and merges (`PreToolUse` + `PostToolUse`) and throttles reminders | `PostToolUse` on `run_command` logs commits/merges and queues a reminder for the next `PreInvocation` |
| **Subagent finishes** | Throttled checkpoint reminder (`Agent` / `Task`) | Not available | Not available |
| **Context nears compaction** | `PostToolUse` / `UserPromptSubmit` asks at 85%, 90% and 95% of auto-compaction | Not available | `PreInvocation` asks at 85%, 90% and 95% for models with a known or learned compaction point |
| **Before compaction (`PreCompact`)** | Writes git branch, `HEAD` and tracked status to `snapshots/<session>.md` | Same | No `PreCompact` hook |
| **After compaction** | `SessionStart` re-injects `handoff.md`, commits since `HEAD` and session snapshot | Desktop app runs `SessionStart` (chat delivery unverified; run `$tm-recall` if needed) | `PreInvocation` hands back `handoff.md` and commits since `HEAD` on the next model call (or while at most two model calls have run since compaction) |
| **Pause, reboot or shutdown prompt** | `UserPromptSubmit` asks for a checkpoint and shows `[trailmark] Your prompt may say you are about to stop ...` | `UserPromptSubmit` asks the agent silently | `PreInvocation` checks `lastUserInput` once per new input and asks the agent |

At session start, Trailmark compares the newest 10 commits on `HEAD` since the handoff's recorded `HEAD` against `## Next actions` and flags items sharing two or more words with a commit, so the agent verifies completed work instead of redoing it. It also lists other sessions active in the repository within the last 3 hours and warns if two different repositories map to the same memory folder key.

Milestone reminders are rate-limited (`hints.minMinutesBetween`, 20 minutes by default) and suppressed when this session checkpointed within `hints.freshCheckpointMinutes` (3 minutes by default).

The context watch is not rate-limited because it guards the window right before compaction summarizes the conversation. In Claude Code and Antigravity, it asks at 85% of the compaction point, then at 90% and 95% only if this session has not written the handoff since the first request. In Claude Code with no window size set, it does not ask before about 120k tokens (less with a percentage override below 75), so for a measured point below about 141k the first request comes later than 85%, and for one below about 120k there is usually none, because Claude Code compacts first. It resets after a compaction, when context falls below 75% of the compaction point (or shrinks by a fifth in Claude Code), or once context reaches a step of a larger compaction point. Section 7 covers `contextWatch` settings.

The pause watch is also unthrottled (except when a checkpoint was saved within `hints.freshCheckpointMinutes`). English clauses up to 2,000 characters such as `"pause for reboot"`, `"restarting now"` or `"closing this session"` ask the agent to checkpoint before ending the turn, whereas `"restart the server"`, `"don't reboot"`, text between backticks and lines that start with `>` are ignored. Text in ordinary quotation marks still counts. Raw prompt text never enters the sandboxed hook. Section 7 covers `pauseWatch.on`.

### Skills across hosts

| Claude Code | Codex (`$` + name, or ask by name) | Antigravity | When to use it |
|---|---|---|---|
| `/trailmark:checkpoint` | `$tm-checkpoint` | `/tm-checkpoint` | Update `handoff.md` via a full `write-handoff` rewrite or a quick patch (`mark-done`, `add-decision`, `set-next`); archives `[done]` items verbatim |
| `/trailmark:session-end` | `$tm-session-end` | `/tm-session-end` | Recover anything missed since the last checkpoint, review and approve the final handoff, archive `[done]` items and check memory size |
| `/trailmark:park` | `$tm-park` | `/tm-park` | Save a side idea to `parked/` without adding per-session token cost (only the parked count loads at start) |
| `/trailmark:recall` | `$tm-recall` | `/tm-recall` | Search memory with BM25 + recency ranking (`--scope`, `--since`, `--limit`, `--json`), inspect archives, measure budgets or undo this session's last write |
| `/trailmark:memory-prune` | `$tm-memory-prune` | `/tm-memory-prune` | Archive or remove stale/duplicate entries, or promote stable rules to `.claude/rules`, `.agents/rules` or `AGENTS.md` with your approval |
| `/trailmark:memory-setup` | `$tm-memory-setup` | `/tm-memory-setup` | Enable Trailmark for a repository (Claude Code), or run `--sandbox-check` and verify hook delivery (all three hosts) |

In Claude Code, always include the `/trailmark:` prefix because `/checkpoint` is an alias for Claude Code's built-in `/rewind`. In Codex and Antigravity, writes to `~/.claude/projects/<key>/memory/` target a folder outside the workspace, so each checkpoint, quick patch, park, note or search prompts for write approval (section 8, step 4, and section 17).

### Quick patches and ranked search

- **In-place quick patches (`mark-done`, `add-decision`, `set-next`):** When a single item closed, one decision landed or `## Next actions` changed (outside compaction recovery and session end), the checkpoint skill can patch an existing `handoff.md` with `--base=<12-hex version>` instead of rewriting the entire file.
  - `mark-done --base=<version> --item=<n>` (`--section=next|state|deliverables|decisions|risks`, default `next`, plus optional single-line `--evidence`) marks the item `[done]` and moves it verbatim to `archive/<YYYY-MM-DD>.md`, removing the section heading if no other live content remains.
  - `add-decision --base=<version> --by=user|proposed` appends `- [user YYYY-MM-DD] <text>` or `- [proposed] <text>` under `## Decisions` (creating the section if absent, or exiting unchanged if that decision text is already present).
  - `set-next --base=<version>` replaces `## Next actions` (creating it if absent) while enforcing per-session line ownership (exit code 4).
  - If the touched section or any `[done]` block uses nested or non-flat Markdown outside the accepted top-level subset, the patch exits 1 and asks for a full `write-handoff`. Saved quick patches update `version`, `handoff.prev.md` and `archive/handoff-history/`, while `lastWrite` (`transcript --since=checkpoint` and reminder throttling) and the reflog commit sweep stay tied to full `write-handoff` checkpoints.
- **BM25 + recency memory search (`search`, used by `recall` and `park`):** By default, `search` scans `handoff.md`, `MEMORY.md`, topic files, `archive/`, `parked/` and 90-day `notes/` (skipping `handoff.prev.md`, `archive/handoff-history/` and Trailmark's own `incoming-*` drop files), matching exact words, English suffix stems, 4+-character prefixes and literal substrings while folding active ATX section headings into line matches. Hits are ranked by BM25 plus exact-phrase and 30-day recency boosts. Optional flags restrict `--scope=handoff,archive,parked,notes,topics`, `--since=<YYYY-MM-DD|ISO timestamp>`, `--limit=<1..200>` (default 40) and `--json`, and output escapes tag-like markup, collapses control characters in matched lines to spaces, and renders invisible characters (and any control characters in file names) as `<U+...>`.

### Parallel sessions

Multiple sessions across Claude Code, Codex, Antigravity and linked git worktrees can work in one repository concurrently. Every `write-handoff` and quick patch passes `--base=<version>`; if another session wrote in the meantime, the writer refuses with exit code 3 and prints the other session's `+` / `-` diff plus the current handoff so the caller merges and retries. On `write-handoff` and `set-next`, dropping a line added by another session active since this session started is refused with exit code 4 until the line is kept, closed as `[done]` (or via `mark-done`), or explicitly archived with `write-handoff --drop-others`.

## 6. The handoff

The checkpoint skill writes the handoff to a fixed template:

```text
# Handoff: <repo>
Updated: <time> | branch <branch> | HEAD <sha7> | session <id> | by <agent>

## Bootstrap
<one line a fresh session can act on first>

## Current state
- <fact> (CONFIRMED | INFERRED | HYPOTHESIZED: <evidence>)

## Deliverables and locations
- <artifact> -- <path, branch or PR> -- <status>

## Next actions
1. <action> -- owner: <Claude or user>

## Decisions
- [user YYYY-MM-DD] <decision the user made or explicitly confirmed>
- [proposed] <suggestion of Claude's that the user has not confirmed>

## Open questions and risks
- <question or risk, with what would settle it>
```

Two rules in that template do most of the work.

Every state claim carries an evidence label. CONFIRMED means it was seen in code, output or logs. INFERRED means it follows from confirmed facts. HYPOTHESIZED means it is plausible and unverified. A label is carried forward only while it holds, and evidence from an earlier session says so ("CONFIRMED 10-14, not re-checked"). This keeps a guess from turning into a fact as it passes from session to session.

Decisions carry provenance. Only what you decided or explicitly confirmed is written as `[user ...]`. Claude's own suggestions stay `[proposed]` even when you reacted well, because a wrong attribution would be repeated by every later session as your decision.

Test and build results are written only from output seen in that session, with the time. The handoff stays under 120 lines and 7,000 characters by default, and points at files for detail. When only one item closed, one decision landed or Next actions changed, the checkpoint skill can run `mark-done`, `add-decision` or `set-next` against the current `--base=<version>` instead of rewriting the whole file (`transcript --since=checkpoint` and checkpoint reminders still measure from the session's last full `write-handoff`).

### Changing the conventions

The skill instructions are plain Markdown files:

- **Claude Code:** `plugins/trailmark/skills/*/SKILL.md` (loaded in place at the next session start; `trailmark-watchdog` reports edits if installed).
- **Codex:** `plugins/trailmark-codex/skills/tm-*/SKILL.md` (Codex runs its cached copy under `~/.codex/plugins/cache/`, section 8; how release-folder edits reach that cache without an upgrade has not been checked).
- **Antigravity:** `plugins/trailmark-antigravity/skills/tm-*/SKILL.md` (Antigravity runs its installed copy under `~/.gemini/config/plugins/trailmark-antigravity`; re-run `agy plugin install ./plugins/trailmark-antigravity` from the release folder to apply edits; `trailmark-watchdog` reports edits to both copies if installed).

Two project preferences belong in the repository's own instruction files (`CLAUDE.md`, `AGENTS.md` or `.agents/rules/`) so the plugin skills can stay unmodified:

- **A model policy.** The checkpoint skill adds a `-- model:` note to a next action only when the repository or you set a policy, for example `"Planning and review: Opus at high effort. Executing a written plan: Sonnet."`
- **A custom provenance tag,** such as your name in place of `user`. Declare it in `CLAUDE.md` or `AGENTS.md` and keep it consistent across sessions. The recall skill treats either form as a confirmed decision.

Keep the `CONFIRMED` / `INFERRED` / `HYPOTHESIZED` evidence labels unless you have a specific reason to drop them; they let the next session separate verified facts from open assumptions.

## 7. Configuration

`.jbmem.json` in the repo's memory folder holds the per-repo settings. Every value is optional. A value outside its range is clamped, and anything that isn't a number falls back to the default.

| Key | Default | Range | Meaning |
|---|---|---|---|
| `budgets.handoffChars` | 7000 | 500 to 100000 | Handoff size limit in characters |
| `budgets.handoffLines` | 120 | 10 to 5000 | Handoff size limit in lines |
| `budgets.injectChars` | 8500 | 2000 to 9500 (2000 to 8500 in the Codex and Antigravity copies) | Maximum characters in the `SessionStart` injection. Claude Code truncates hook output past 10,000 characters; Codex moves hook output past ~2,500 tokens (~10,000 characters) to a file, and both the Codex and Antigravity copies cap hook output at 9,000 characters |
| `budgets.memoryMdLines` | 150 | 10 to 1000 | Warning level for Claude Code's own MEMORY.md |
| `budgets.memoryMdBytes` | 20000 | 1000 to 200000 | Same, in bytes |
| `hints.minMinutesBetween` | 20 | 0 to 1440 | Least time between checkpoint reminders |
| `hints.freshCheckpointMinutes` | 3 | 0 to 1440 | No reminder this soon after a checkpoint |
| `staleDays` | 30 | 1 to 3650 | Age at which prune calls an item stale |
| `publicRepo` | false | true or false | Extra checks before anything is promoted into committed files |
| `notes` | true | true or false | `false` turns off the daily log in `notes/` |
| `notesKeepDays` | 90 | 1 to 3650 | Days a daily log file is kept. Older ones are deleted when a new day's log starts |
| `contextWatch.on` | true | true or false | `false` turns the context watch's checkpoint requests off (Claude Code and Antigravity), and in Claude Code the measuring and the log lines below the table too. In Antigravity the handoff is still handed back after a compaction |
| `contextWatch.steps` | `[85, 90, 95]` | One to three whole numbers, each 80 to 99 | When the agent is asked to checkpoint, in percent of the point where the session is compacted |
| `contextWatch.reserve` | 33000 | 20000 to 50000 | Claude Code only: how many tokens below its window Claude Code compacts. 33000 is what transcripts showed with 400k and 1M windows; Claude Code doesn't document it. Not used for a measured point (below the table) |
| `contextWatch.points` | `{}` | Model names, each to a whole number from 100000 to 2000000 (up to 20 names) | Antigravity only: the compaction point of a model, in tokens. Built in: `gemini-4-carbon-medium` at 510000. A model with neither gets its point from how far it ran before the conversation's latest compaction, when the watch sees that compaction within two model calls of it and the model call before it in the transcript's last 8 MB (100000 to 2000000 tokens), and until then has no requests |
| `pauseWatch.on` | true | true or false | `false` turns the pause watch off, in all copies |

In Claude Code, to find the compaction point, the context watch reads the window from `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, then from the `env` block of a settings file, then from `modelSettings.<model>.autoCompactWindow` or `autoCompactWindow`. The settings files checked are Claude Code's user `settings.json` and the project's `.claude/settings.json` and `.claude/settings.local.json`, with later files overriding earlier ones. A size set there is capped at the model's own window by its transcript name: 1M for models that support 1M (unless `CLAUDE_CODE_DISABLE_1M_CONTEXT=1` is set) and 200k otherwise. The cap is lifted only while the session's last request is bigger than it (for example with `[1m]`, which transcripts do not label). Compaction is then taken to come `reserve` tokens below that window, or at `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` percent of it when earlier.

With no size set (`"auto"`, or nothing), Claude Code chooses where it compacts, and that can be far below the model's own window and can change. The context watch then measures it:

- **Measured:** each automatic compaction leaves its size in the session's transcript. Once the session has grown past 120k tokens again (less with a percentage override below 75), the watch saves that size in the repository's state file, under the model and the settings in force. It uses only points saved under the same model and settings: this session's first, then those from the same Claude Code version, then others, newest first. It goes by the middle one of the first three, or the lower of two. Some are not saved, such as a `/compact` you type, a compaction from before a settings file last changed that the watch hadn't read yet, and one that a request to another model follows (`docs/how-it-works.md` lists more). For a model whose name gives 200k, a size above 200k usually counts only while the session's last request is bigger than 200k.
- **Estimated:** until something was measured, it starts from a window of 200k and doubles it, up to 1M, when the last request is bigger. The compaction point is then worked out from that window as above, with the `reserve` or the percentage. If the watch has counted a bigger compaction of this session since it last saw the model or its window settings change, the point is raised to that size. The message to you and the request to Claude then say `(estimate, not measured)`. If a session's request passes a measured point by more than a tenth, that session usually goes by the estimate for that model and those settings until it has measured two more points itself.

When the watch made no request before an automatic compaction (since the compaction before that), it usually writes `CONTEXT_WATCH_MISSED tokens=<size> minutes_ago=<minutes>` to the day's log, with the session's short ID. It does so once the session has grown back to where the watch runs: past 120k tokens with no size set, and with one past 120k for a 200k window, 280k for 400k or 760k for 1M (less with a low percentage override). A session that ends first leaves no line, and neither does a compaction from before `.jbmem.json` last changed.

Environment variables:

| Variable | Effect |
|---|---|
| `JBMEM_SANDBOX=off` | Runs without Node's permission model. Set it in the `env` block of `~/.claude/settings.json` only if the sandbox check fails and you accept the risk. Every session start then warns. `"sandbox": false` in `.jbmem.json` is ignored on purpose |
| `JBMEM_CODEX_SHELL=bash` | Codex copy: read commands as bash on Windows (for an agent running in Git Bash or WSL) |
| `JBMEM_ANTIGRAVITY_SHELL=bash` | Antigravity copy: read `run_command` strings as bash on Windows (or `powershell` on macOS and Linux) |
| `JBMEM_CLI_INIT=1` | Release-folder CLI (`trailmark init`): allow non-interactive `init` without a TTY prompt, for your own setup scripts outside an agent session (add `--force` when Claude Code has not opened the repo yet). Refused when an agent session variable is set to a non-whitespace value; set it for that one command only, never permanently |
| `JBMEM_CODEX_INIT=1` | Codex copy: allow `init`, for a repo used only from Codex. Set it for that one command (section 8, step 6), never permanently |
| `JBMEM_SHAPES=off` | Codex copy: stop the payload-shape log |
| `JBMEM_ANTIGRAVITY_INIT=1` | Antigravity copy: allow `init`, for a repo used only from Antigravity. Set it for that one command (section 17), never permanently |

## 8. Codex (ChatGPT desktop app)

The Codex copy shares the same `handoff.md` and `~/.claude/projects/<key>/memory/` folder as the Claude Code and Antigravity copies, with the same version and line-ownership guards. A repository already set up in Claude Code works immediately (section 4); a repository used only in Codex is initialized in step 6 below.

1. Add the marketplace from the release folder (section 3 says where to keep it). `./trailmark install --codex` (`.\trailmark.cmd install --codex` on Windows), `./install.sh --codex` or `install.ps1 -Codex` adds it, with or without Claude Code. By hand: `codex plugin marketplace add <release folder>`.
2. Restart the ChatGPT desktop app, open Plugins, choose the `trailmark-codex` marketplace and install `trailmark-codex`. Newer Codex CLIs can install it instead with `codex plugin add trailmark-codex@trailmark-codex`. With Codex 0.169 on Windows, the app (after a restart) and `codex exec` ran the hooks of the Codex copy installed that way.
3. Review and trust the hooks when the app asks. Each should read `node -e "...PLUGIN_ROOT..." trailmark --hook <name>`. Codex asks again after any change to them. If the app doesn't ask, open its Settings, then Hooks configuration, and trust each hook there.
4. Checkpoints and handoff patches write outside the workspace, so Codex's sandbox refuses the first try and the skill asks you to approve the write. Parking an idea, a note and a search do the same: each command that takes text first saves it in a drop file in the memory folder. That is the safer default. `plugins/trailmark-codex/README.md`, step 3, explains how to skip the prompts with a writable root and what that costs.
5. On Windows, set `NoDefaultCurrentDirectoryInExePath` (section 9), then restart the app once more so Codex's commands get it.
6. Set the repo up, if Claude Code hasn't. For a repo used only from Codex, run the release CLI yourself in a terminal outside Codex, from the repo's top folder (add `--public` for a public repo), and type the repo folder's name when asked:

   ```powershell
   & "<release folder>\trailmark.cmd" init
   ```

   On macOS or Linux: `"<release folder>/trailmark" init`. Or run `init --force` directly with the Codex copy's launcher:

   ```powershell
   $env:JBMEM_CODEX_INIT = '1'
   node "<release folder>\plugins\trailmark-codex\scripts\trailmark.js" init --force
   Remove-Item Env:\JBMEM_CODEX_INIT
   ```

   On macOS or Linux: `JBMEM_CODEX_INIT=1 node "<release folder>/plugins/trailmark-codex/scripts/trailmark.js" init --force`.

   The variable is for that one command only. Set permanently, it would let a Codex session set up any repo on its own. `--force` is needed with the launcher (and with `JBMEM_CLI_INIT=1`) because, with no Claude Code session ever in the repo, the folder comes from Claude Code's naming formula and can't be confirmed; interactive `trailmark init` notes `formula-unverified` and passes `--force` once you type the repo folder's name. Claude Code uses the same formula, so it finds the same folder if you open the repo there later.
7. Start a new Codex chat in the repo and run `$tm-memory-setup` (or ask the agent to run `tm-memory-setup`).

The Codex skills are named `tm-checkpoint`, `tm-recall`, `tm-park`, `tm-session-end`, `tm-memory-prune` and `tm-memory-setup`. To run one, type `$` and its name in a chat (`$tm-checkpoint`), or ask the agent to run it by name. They have no `/` command in Codex.

Codex installs a copy of the plugin in `~/.codex/plugins/cache/`. After updating the release folder, restart the app and trust the hooks again in its Settings, Hooks configuration (section 12, step 4).

After Codex compacts a long chat, the handoff comes back through the SessionStart hook, which the desktop app runs with source `compact`. Codex's PostCompact hook can't add text to a chat, and the Codex copy doesn't use it. Whether the app puts the SessionStart text into the compacted chat hasn't been checked on its own. If the agent seems to have lost the thread after a compaction, run `$tm-recall` (or ask the agent to run `tm-recall`).

## 9. Windows: the working-folder lookup

Every hook starts `node` by name. On Windows, cmd.exe and Node's own child_process look in the current folder before PATH. A `node.exe` committed to a repo (or, through cmd, a `node.cmd` or `node.bat`) could then run in place of Node at every hook, as you. One user setting turns that lookup off for cmd and for programs that honor it:

```powershell
[Environment]::SetEnvironmentVariable('NoDefaultCurrentDirectoryInExePath', '1', 'User')
```

`install.ps1 -SetNoCwdLookup` (or `.\trailmark.cmd install --set-no-cwd-lookup`) does the same. It applies to programs started afterwards, so restart Claude Code, the desktop app, the ChatGPT app and Antigravity. To undo it, set the value to `$null` the same way.

With the setting on Windows 11, Claude Code in the terminal and in the desktop app runs the installed Node (tested). `tools\windows\test-node-lookup.ps1` shows which lookups use the working folder on your PC. Separately from the setting, session start warns if the Node running Trailmark sits in the session's folder or repo, and Trailmark runs git by full path.

macOS and Linux shells don't search the current folder unless PATH holds `.` or an empty entry. The installer warns about both.

## 10. trailmark-watchdog (Windows)

trailmark-watchdog watches the release folder for changes and for content that looks malicious, covering all three plugin copies (`trailmark`, `trailmark-codex` and `trailmark-antigravity`), Antigravity's root `hooks.json` (`trailmark` key with `SessionStart`, `PostToolUse` and `PreInvocation`; the watchdog's `PostToolUse` allowlist also permits `queue-reminder`, which Antigravity's `hooks.json` does not invoke), unexpected `.mcp.json` / `mcp.json` / `mcp_config.json` files, and `package.json` (`{"private":true,"type":"commonjs"}`). It also watches what decides which code runs outside that folder: copies of Trailmark in Claude Code's plugin cache, the hooks, helpers, plugins, marketplaces and MCP servers in Claude Code's user settings, and Antigravity's installed `trailmark-antigravity` copy (`-AntigravityDir`, default `~/.gemini/config/plugins/trailmark-antigravity`). It runs as you, with no admin rights, and never changes anything it watches.

It is a separate, opt-in tool. None of the three copies installs or starts it, and nothing in a plugin folder creates a scheduled task. Only the steps below do.

### Install

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "<release folder>\tools\windows\install-trailmark-watchdog.ps1"
```

You can also run `install.ps1 -Watchdog` (or `.\trailmark.cmd install --watchdog`), or double-click `tools\windows\install-trailmark-watchdog.cmd`.

The commands in this section use Windows PowerShell 5.1 (`powershell.exe`) on purpose. The scheduled scans run under 5.1, and a scan under another PowerShell version than the one that accepted is reported, because the two can read some values differently. The watchdog's installer stops when 5.1 isn't there.

The installer copies the watchdog to `%LOCALAPPDATA%\trailmark-watchdog` and shows a summary of the folder. It asks you to type `yes` to record that as known-good. Then it adds two scheduled tasks (`trailmark-watchdog` every 15 minutes, `trailmark-watchdog-reminder` at logon and unlock), runs each once and sends a test notification. Run from `tools\windows`, it watches the release folder two levels up. `-Root <folder>` names another.

### Using it

| Task | Command (Windows PowerShell) |
|---|---|
| See the current state | `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\trailmark-watchdog\trailmark-watchdog.ps1" -Status` |
| Accept the changes after checking them | The same, with `-Accept` |
| Read the log | `%LOCALAPPDATA%\trailmark-watchdog\watchdog.log` |
| Remove it | `install-trailmark-watchdog.ps1 -Uninstall` (the log and known-good list stay) |

Always accept with the installed copy, as above. The known-good list records the hash of the copy that accepted it, and a scan by a different copy is itself reported.

An unaccepted change is notified again every 24 hours and at logon or unlock (at most once every 10 minutes).

### What the levels mean

| Level | Examples | What to do |
|---|---|---|
| HIGH | Any change to plugin files (including `package.json` or Antigravity's root `hooks.json`), removing `package.json`, or an oversized or unreadable structural file (`package.json`, `hooks.json`, `plugin.json`, `marketplace.json` or MCP config); a script that downloads and runs code; a new hook that runs something other than trailmark.js; a new or changed Trailmark copy in Claude Code's plugin cache or `~/.gemini/config/plugins/trailmark-antigravity` that differs from the watched plugin (after initial baseline for Antigravity); a link at or inside either copy, or a truncated or unreadable scan of either; a network path (UNC, mapped drive, or link to a network share) for the watched folder, Claude Code's folder, or Antigravity (while Antigravity watching is on); an unexpected `.mcp.json`, `mcp.json` or `mcp_config.json`; something added to what Claude Code's settings run; Defender real-time protection off | Find out where it came from before you accept. A HIGH notification stays on screen until dismissed |
| MEDIUM | A changed script outside the plugin; an archive; a removed settings hook; a stale installed copy in Claude Code's plugin cache or `~/.gemini/config/plugins/trailmark-antigravity` that still holds earlier code after the watched plugin changed; a pre-upgrade baseline notice when an older known-good list lacks `outside.antigravity` and the installed copy differs from the watched plugin | Check it, then accept |
| LOW | Other files | Accept when convenient |

Updating the release folder (section 12) shows as a set of HIGH changes. That is expected: check that the changes match the release notes, then accept. Upgrading from an older watchdog whose known-good list does not yet record `outside.antigravity` reports a MEDIUM notice when the installed copy differs from the watched plugin, until you accept with `-Accept` or reinstall.

### What it doesn't cover

It doesn't watch repo settings (`.claude/settings*.json` and `.mcp.json` in each repo), what other plugins run, the Codex plugin cache under `~/.codex`, other Antigravity plugins under `~/.gemini/config/plugins` (only `trailmark-antigravity` is watched), anything behind a link once you've accepted it, or Antigravity when turned off with `-Init -NoAntigravity` or `-Accept -NoAntigravity`. It runs as you, so malware running as you could change it or its known-good list. It adds to Defender and doesn't replace it.

### Details

The known-good list also records the folder's layout: `root` for this release (the folder is the marketplace), or `nested` for an older setup with a `jb-memory-marketplace` subfolder. Accepting never switches it on its own, so planting a manifest can't move the watch. If you really did reorganize the folder, accept with `-SetLayout root` or `-SetLayout nested`.

For Antigravity's installed copy (`-AntigravityDir`), local ancestor links above `~/.gemini/config/plugins/trailmark-antigravity` (junctions, symlinks, or local volume mount points) are resolved so the installed copy is still hashed and its resolved path is recorded, while a link at or inside the copy itself is flagged HIGH and not followed. Network paths (UNC paths, mapped network drives, or links pointing to a network share) are never walked and stay HIGH on every scan; `-Accept` alone does not clear a network Antigravity alert. To opt out of watching Antigravity persistently across scheduled scans, run `-Init -NoAntigravity` or `-Accept -NoAntigravity` (re-enable with `-Accept -WatchAntigravity`; passing `-NoAntigravity` on `-Scan` or `-Status` skips that run only). If `USERPROFILE` lives on a network share, set the user environment variable `CLAUDE_CONFIG_DIR` to a local folder so scheduled scans read Claude Code's folder locally (`-ClaudeDir` applies only to a single manual run).

A file over 64 MB is checked by its first and last 8 MB, its size and its time, so one huge file can't make every scan run out of time. Adding one is HIGH. If a scan starts and never finishes, the next one says so in a notification.

## 11. Diagnostic scripts (Windows)

All of these live in `tools\windows`. Run each with `pwsh -NoProfile -ExecutionPolicy Bypass -File <script>`, which needs PowerShell 7 (section 2 says how to get it). Each writes a `.log` next to itself, which trailmark-watchdog ignores. The read-only ones take `-Repo <path>` and default to the current folder; `trace-handoff-writes.ps1` also needs `-Session <id>`.

The scripts that read or start sessions target Claude Code sessions. `check-trailmark-checkpoints.ps1`, `inspect-last-checkpoint.ps1` and `trace-handoff-writes.ps1` recognize `mark-done`, `add-decision` and `set-next` handoff patches, and `test-trailmark-roundtrip.ps1` and `test-trailmark-sessions.ps1` accept `by Antigravity` on the handoff's `Updated:` line (matching `check-trailmark-checkpoints.ps1`, which already accepts any agent name on `Updated:`). `test-trailmark-watchdog.ps1` also checks the Codex and Antigravity copies (`hooks.json`, `package.json` and the installed Antigravity copy), and `test-node-lookup.ps1` has an optional Codex step. For Codex chats, see `payload-shapes.log` (`plugins/trailmark-codex/README.md`, "Checking how the hooks ran"). None of these PowerShell scripts drives Antigravity conversations; in Antigravity, use `trailmark doctor --antigravity` and `/tm-memory-setup` (section 17).

| Script | Changes anything | Model calls | Use it to |
|---|---|---|---|
| `check-trailmark-checkpoints.ps1` | No | No | List, per session, the milestones next to the checkpoints, and flag gaps (a compaction with no checkpoint after it, a refused write never redone, a write that skipped the version check) |
| `inspect-last-checkpoint.ps1` | No | No | See how the latest checkpoints were written and what each call returned |
| `trace-handoff-writes.ps1` | No | No | Find what touched the handoff in a time window. Its log keeps command text until the next run |
| `test-node-lookup.ps1` | Its own throwaway folders only | No (Part 2 needs you to start a session) | Check whether a `node` in the working folder can run in place of Node (section 9) |
| `test-trailmark-sessions.ps1` | A throwaway repo, deleted after | Two, or none with `-CliOnly` | Prove two sessions can't undo each other's checkpoints |
| `test-trailmark-roundtrip.ps1` | A throwaway repo, deleted after | Four | Prove a checkpoint written in one session reaches the next |
| `verify-trailmark-hooks.ps1` | A throwaway repo, deleted after | Several | Check every mid-session hook end to end on your machine |
| `test-trailmark-watchdog.ps1` | A throwaway folder under `%TEMP%`, deleted after | No | Check trailmark-watchdog against real Windows features. It shows one real notification |

The test scripts that call the model use `claude -p`, which uses your Claude Code account. Their throwaway repos live in the temp folder, outside the folder trailmark-watchdog watches.

## 12. Updating

1. Replace the release folder's contents with the new release, keeping the same path.
2. In Claude Code, run `/reload-plugins` or start new sessions. Nothing needs reinstalling, since the plugin is read in place. Coming from 0.6.3 or earlier, run the installer once first: it moves the plugin from `trailmark@trailmark` to its new id, `trailmark@trailmark-claude` (section 3).
3. If trailmark-watchdog is installed, check the changes it reports against `CHANGELOG.md`, then accept. If the new release has a new `trailmark-watchdog.ps1`, run `install-trailmark-watchdog.ps1` again so the scheduled copy is the new one, then accept with the installed copy.
4. For Codex, restart the ChatGPT app, open Plugins and choose Upgrade for trailmark-codex when it is offered. Codex runs its own cached copy until then. Then trust the hooks again: open the app's Settings, then Hooks configuration, and trust each Trailmark hook. Don't wait for the app to ask: on Windows, after a reinstall from the CLI (`codex plugin remove`, then `codex plugin add`), it didn't.
5. For Antigravity, re-run `agy plugin install ./plugins/trailmark-antigravity` from the updated release folder (section 17). The installer doesn't do this step: it stops or warns instead of installing over a copy that is already there, and prints this command.

## 13. Troubleshooting

Run `trailmark doctor` from inside a repository to check the release folder, host tools, Node permission model (`--sandbox-check`), memory folder resolution (`dir`) and repository setup (`status`) in one read-only pass:

- **macOS or Linux:** `"<release folder>/trailmark" doctor` (or pass `--repo=<dir>`)
- **Windows PowerShell:** `cd` into the repository first, then run `& "<release folder>\trailmark.cmd" doctor` (do not pass `--repo=` to `trailmark.cmd` from PowerShell)

`dir` and `status` exit 0 even when a repository is not opted in yet, while `trailmark doctor` exits non-zero if any check fails. Add `--json` for a single JSON report, `--claude`, `--codex` or `--antigravity` to scope the installer check to specific hosts, `--allow-old-node` to treat an older Node release as a warning, or `--repoint` to allow marketplace path differences.

| Symptom | Likely cause | Fix |
|---|---|---|
| No `[trailmark]` line at session start | The repo isn't set up; the plugin isn't enabled; Node isn't on PATH for that app; Claude Code is too old | Run `/trailmark:memory-setup`; check `claude plugin list`; run `node --version` in a new terminal; update Claude Code |
| No `[trailmark]` line at session start, or `trailmark: <script> took too long and was stopped` (a machine whose CPU is near 100% with far more busy processes than cores) | Starting Node and git took longer than the hook's time, 10 seconds at session start. Claude Code stops the hook at 10 seconds, and the launcher gives its script 9 seconds minus the time already used (at least 0.3 seconds). Seen at about three busy processes per core, not at one per core | Nothing in Trailmark can shorten the machine's own start-up. Start a new session once the load drops, or run `/trailmark:recall` to read the handoff |
| The line says `sandbox off` or warns about the sandbox | `JBMEM_SANDBOX=off` is set in user or repo settings | Remove it unless you set it on purpose |
| "Sandbox check failed" or "SANDBOX UNAVAILABLE" | Node is too old or was built without the permission model | Install a current Node LTS and rerun the check. Only if that's impossible, set `JBMEM_SANDBOX=off` (section 7) |
| Warning that Node is older than the security release | Node is below its line's floor | Update Node |
| Warning about another copy of Trailmark | A stale copy in Claude Code's plugin cache | Remove that folder. If it is jb-memory, Trailmark's name before 0.5.0, move off it as section 15 says. The warning gives a command, `node "<launcher>" --copies --show-names` with the launcher's path filled in, that lists the folders. Without `--show-names`, `--copies` gives only the counts. If that path holds a character a shell would act on (`$`, a backtick, `%`, `!`, a curly double quote, two backslashes in a row), or one Trailmark changes in text it passes on, or is over 1,024 characters, the path isn't filled in and the warning says so |
| `WARNING: trailmark is installed in a folder whose path holds a character a shell can act on or that trailmark doesn't pass on, or is too long, so its skills' commands may fail or do something else. Install trailmark in a folder with a plain path` at session start (Claude Code copy only) | Trailmark's own install path holds a character a shell would act on (`$`, a backtick, `%`, `!`, a curly double quote, two backslashes in a row), or one Trailmark changes in text it passes on, or is over 1,024 characters. Claude Code fills that path into the skills' commands itself, so they still use it as it is. The warning doesn't change that | Uninstall (section 14), move the release folder to a plain path, and install again (section 3). Installed from a git host, there is no release folder and the path is in Claude Code's plugin cache: install from a release folder with a plain path instead. Your handoffs stay. The Codex and Antigravity copies have no such warning: their session-start notes say when the path isn't written |
| `/checkpoint` opens the rewind menu | Claude Code's `/rewind` has that alias | Use `/trailmark:checkpoint` |
| A checkpoint write is refused with exit code 3 | Another session wrote the handoff first | Nothing: the skill merges and writes again. Three refusals in a row means two sessions are checkpointing at the same moment |
| A checkpoint write is refused with exit code 4 | The new text leaves out lines another session added, and that session has been at work since this one started | Nothing: the skill puts the lines back and writes again. If you want them gone, tell Claude: it then writes with `--drop-others`, which copies them to the archive |
| `handoff guard off for this write: state file unreadable: <reason>` after a checkpoint write | The check for lines another session added could not read the state file at that moment: another program had it open, it was over its size limit of 2 MiB, or it did not hold a JSON object. The handoff was saved without that check, and the day's log has the same line | With one session in the repo, nothing. With several, ask Claude to compare the handoff with the version before that write (the recall skill lists the older versions) and to put back another session's lines that went missing |
| `The session record (.jbmem-state.json) was larger than 2 MiB, so it was not read.` at session start or after a checkpoint, once, with the same line in the day's log | Something other than normal use made the file that large (700 sessions in two weeks take 1.1 MB). Trailmark renamed it to `.jbmem-state.json.large-<number>` in the memory folder and started a new record. The handoff is not touched | Nothing, for Trailmark to work. Until each session has saved again, a save can't tell which lines other sessions wrote, so with several sessions in the repo, look over the next checkpoint, and `undo-handoff` refuses until the session's next save. Commits since the last sweep that no hook logged may be missing from the day's log; git has them. If you don't know what filled the file, look into the renamed one. Delete it when you no longer need it: Trailmark never does |
| `The session record (.jbmem-state.json) is larger than 2 MiB, so it is not read, and it could not be set aside yet.` at each session start and after each checkpoint | The file is too large, as in the row above, and renaming it failed: another program has it open, or the folder can't be written | Close what has the file open. The next session start or checkpoint tries again. Until then the handoff is still saved and shown, but `undo-handoff` refuses, and a save can't tell which lines other sessions wrote |
| `.jbmem.json is larger than 1 MiB, so none of its settings count` at session start and in `status` | Something wrote a lot into the settings file. A normal one has less than 2 KB | Look at the file in the memory folder and take out what doesn't belong there, or restore it from a backup. Until then the default settings hold, but no old day log is deleted |
| `commit sweep: more commits were found than one sweep can log` at session start or after a checkpoint | The session's folders had more commits that no hook logged than one sweep hands on | Nothing: the next sweep, at a checkpoint or the next session start, logs the rest if it comes within a day |
| Exit code 2 | Over budget | The skill tightens the text, leaving other sessions' lines as they are, and writes again |
| "another trailmark command is using the memory folder" | The lock was busy for over 10 seconds | Wait and retry. The message names what holds it |
| Warning that the memory folder was first used for another repo | Two repo paths that differ only in punctuation map to one folder name (`C:\a-b` and `C:\a\b` both give `C--a-b`), so they share one handoff | Rename or move one repo so the paths differ in letters or digits. The warning gives `node "<launcher>" dir`, with the launcher's path filled in, which shows the two paths when run in the repo's folder. Once the other path no longer holds a repo, the next session start takes the record over and the warning stops |
| A list of commits since the handoff, or a note that its HEAD is on another branch | Work was committed after the last checkpoint, or the branch changed | Nothing to fix. It is there so Claude checks the next steps against what was committed before redoing anything. A checkpoint records the new HEAD |
| A note that this checkout is only behind the handoff's HEAD, by a number of commits | The handoff was written at a commit this checkout's branch hasn't reached: an older branch or commit is checked out, or the branch was moved back | Check that you are on the branch you mean to work on, and bring it up to date if it should have those commits. Until then the files may lack work the handoff describes |
| Commits aren't logged | git isn't on PATH; the commit ran through a tool other than Bash, PowerShell or Antigravity's `run_command`; a hook didn't fire | On Windows, `check-trailmark-checkpoints.ps1` shows what each session ran next to what was logged |
| The installer says Trailmark is installed as another id | An older install from a different marketplace | See section 15 |
| The installer refuses the folder's permissions | A broad group can write there (a second drive's root often lets Authenticated Users modify it) | Move the folder under your user profile, or fix the permissions (section 3, "Folder permissions") |
| "git is kept out of this repo (...)" at session start, or `not read (git kept out: ...)` in a snapshot | Something in the repo's `.git` leads to a network path, or the check can't be sure it doesn't. The word in brackets is the reason (section 16; SECURITY.md, "Known limits", lists what the check looks at) | Fix what the reason names (for example a link in `.git` to a network share, or an include more than ten deep), or work in another clone. The handoff still loads; only commit and branch facts are off |
| A snapshot says `not read (<reason>)` | `git status` was skipped for the reason named (section 16) | Only the list of changed files is missing; the rest of the snapshot is there |
| `status` says a file is a link, or `init` refuses | A dotfile manager (stow and the like) linked `.jbmem.json`, `handoff.md` or the state file into the memory folder. Trailmark never reads through links, so the file counts as missing, and `init` won't set up over it. A linked `MEMORY.md` (Claude Code's own index) doesn't stop `init`, but `status`, `budget`, `prune-report` and `archive-file` say it isn't read | Replace the link with a plain copy of the file it points to |
| A checkpoint, handoff patch or park says a line starts with `JBMEM_EOF` | That is the end marker of the heredoc the Claude Code skills pass text in. A line starting with it could end the heredoc early when the handoff is copied forward. The message names the line by its number. The test takes out every character but a tab and printable ASCII first (and an ASCII character with combining marks after it, with the marks), so a line that starts on screen with a curly quote, an accented letter or a character that shows as nothing is refused too | The skill indents the line by two spaces and writes again. `handoff`, session start, the list of lines an exit code 4 refusal prints and the lines an exit code 3 refusal lists show such a line indented, also the part of a line after a U+2028 or U+2029 |
| Each worktree of a bare repo has its own handoff | Worktrees share a memory folder through a main checkout's `.git`, and a bare repo has none | Nothing to fix. Set up each worktree you use |
| Codex never shows the handoff | The hooks aren't trusted (they must be trusted again after an update that changes them); the app wasn't restarted | Trust the hooks in the app's Settings, Hooks configuration; restart it |
| Codex shows no `[trailmark]` line at a chat's start | Nothing, when the chat has the handoff: Codex shows that message as a warning, so the Codex copy sends it only when there is one. When the chat doesn't have the handoff, see the row above | Run `$tm-memory-setup` (or ask the agent to run `tm-memory-setup`), whose step 4 checks that a new chat gets the handoff |
| Codex asks you to approve every checkpoint, handoff patch, park, note or search | The memory folder is outside the workspace, so Codex's sandbox refuses the write until you approve it (a search writes its words to a file there first) | Nothing to fix. Section 8, step 4, says how to skip the prompts and what that costs |
| Antigravity never shows the handoff at conversation start | The repo isn't set up; `trailmark-antigravity` isn't installed or is disabled; `node` isn't on `PATH` for Antigravity; or the hook payload had no `workspacePaths` | Run `& "<release folder>\trailmark.cmd" doctor --antigravity` (or `"<release folder>/trailmark" doctor --antigravity`), check `agy plugin list`, set up the repo (section 17, step 4), and run `/tm-memory-setup` in a new conversation |
| Antigravity asks for terminal sandbox (`BypassSandbox`) or non-workspace file approval on writes | `~/.claude/projects/<project>/memory/` is outside the workspace, so Antigravity blocks writes there until approved | Approve each launcher write prompt so write access stays scoped to that command (section 17) |
| Antigravity milestone reminder doesn't appear right after a commit or PR merge | Antigravity's `PostToolUse` hook cannot inject steps directly, so it queues the reminder inside the memory folder | Nothing to fix: the next `PreInvocation` model call within 30 minutes drains and injects the queued reminder |
| `agy plugin install` fails on Windows with `Access is denied` under `.install-<id>` | A leftover staging folder under `~/.gemini/config/plugins/` blocked the rename | In `pwsh`, run `Remove-Item -Recurse -Force ~/.gemini/config/plugins/.install-*` and re-run the install (section 17, step 2) |
| A quick patch (`mark-done`, `add-decision`, `set-next`) exits 1 asking for a full checkpoint | `handoff.md` does not exist yet, `--item` is out of range or ambiguous, or the touched section or a `[done]` block uses nested or non-flat Markdown outside the accepted flat subset | Nothing is lost: the skill falls back to a full `write-handoff` checkpoint |
| `trailmark init` refuses to run | Run inside an agent session (`CLAUDECODE`, `CODEX_*` or `ANTIGRAVITY_*` set), run without an interactive TTY and without `JBMEM_CLI_INIT=1`, or the typed folder name didn't match | Open a standalone terminal outside Claude Code, Codex and Antigravity, `cd` to the repo root, run `trailmark init`, and type the exact repo folder name |
| trailmark-watchdog reports two names that differ only by case | A case-sensitive folder holds both | Remove one. The pair can't be accepted |

## 14. Uninstall

1. For Codex, uninstall trailmark-codex in the ChatGPT app first. The app shows a plugin only through its marketplace, so the marketplace has to outlive the plugin.
2. Run `./trailmark install --uninstall` (`.\trailmark.cmd install --uninstall` on Windows), or `./install.sh --uninstall` / `install.ps1 -Uninstall`. It uninstalls for each tool it finds, or for each one you name (`--claude`, `--codex`, `--antigravity`). For Claude Code it runs `claude plugin uninstall trailmark@trailmark-claude` and `claude plugin marketplace remove trailmark-claude`, then the same for `trailmark@trailmark` and `trailmark`, the names up to 0.6.3; for Antigravity, `agy plugin uninstall trailmark-antigravity`. While Codex's `config.toml` still lists trailmark-codex, it keeps the `trailmark-codex` marketplace and says so; run it again after step 1 to remove that too.
3. If you installed trailmark-watchdog, run `install-trailmark-watchdog.ps1 -Uninstall`. It stays until you do.
4. For Antigravity, step 2 does it. By hand, run `agy plugin uninstall trailmark-antigravity` (section 17).

The installer's uninstall needs the command of each tool it uninstalls for, except Codex, where it also works from `config.toml` alone. By hand, step 2 is `claude plugin uninstall trailmark@trailmark-claude` and `claude plugin marketplace remove trailmark-claude` for Claude Code (`trailmark@trailmark` and `trailmark` for an install from 0.6.3 or earlier), and `codex plugin marketplace remove trailmark-codex` for Codex once step 1 is done. With Codex alone, do step 1 and then that last command. Newer Codex CLIs also have `codex plugin remove`; with Codex 0.169 on Windows, `codex plugin remove trailmark-codex@trailmark-codex` removed the plugin's entry in `config.toml` and its cached copy, and left the marketplace and the hook-trust records. Whether the app still lists the plugin after that hasn't been checked.

Nothing in your repos or memory folders is deleted. Each repo's handoff, archive and logs stay in `~/.claude/projects/<key>/memory`; delete them by hand if you want them gone. After that you can delete the release folder.

## 15. Moving from an older install

### From jb-memory (before 0.5.0)

Trailmark was called jb-memory up to 0.4.5 (for Claude Code and Codex; `trailmark-antigravity` arrived after 0.6.3 and needs no migration). The memory folders, handoffs and `.jbmem.json` settings carry over unchanged: they keep their file names, and so do the `JBMEM_*` environment variables. What changes is the plugin, marketplace and skill names, so the move is one uninstall and one install.

#### With the migration script

The migration script does the whole move, for Claude Code and Codex, and installs this release with its installer. Extract the release where you'll keep it (section 3) and quit Claude Code and the ChatGPT app. Then run it from a terminal of its own:

```text
node tools/migrate-from-jb-memory.js --dry-run    see what it would do
node tools/migrate-from-jb-memory.js              do it (it shows the plan and asks)
```

On Windows you can double-click `migrate-from-jb-memory.cmd` instead, or pass options to it (`migrate-from-jb-memory.cmd --dry-run`).

In short, it:

- runs the installer's own checks first (`--preflight`), so nothing is removed when the installer would refuse;
- uninstalls jb-memory at every scope Claude Code lists it in, and removes the old marketplace;
- moves old copies out of Claude Code's plugin cache into a backup folder;
- keeps the old Codex marketplace until you have uninstalled jb-memory-codex in the ChatGPT app, then removes it on the next run;
- runs this release's installer;
- checks the result and lists what is left for you, such as installing trailmark-codex in the ChatGPT app.

When Codex's home folder is on a network path, or its `config.toml` can't be read, it leaves every Codex step alone and says so; do those steps by hand ("By hand", below).

It never touches memory folders, handoffs or `.jbmem.json`. The only settings file it changes itself is Codex's `config.toml`, and only with `--clean-codex-trust`. (`claude plugin uninstall` and the installer change Claude Code's settings, and a repo's own settings for a project or local install, as described below.)

Running it again is safe: what is done already is skipped. It refuses to run inside a Claude Code or Codex session, though a `--dry-run` is allowed there.

| Option | Effect |
|---|---|
| `--dry-run` | Show what would be done; change nothing |
| `--yes`, `-y` | Don't ask before changing things |
| `--claude-only` | Leave Codex alone |
| `--codex-only` | Leave Claude Code alone (it still adds Trailmark's Codex marketplace, but not the Claude Code plugin) |
| `--no-install` | Only remove the old install |
| `--keep-project-scopes` | Leave project and local scope installs as they are |
| `--keep-cache` | Don't move old cache copies |
| `--watchdog`, `--no-watchdog` | Windows: install trailmark-watchdog or not (by default, only when the old jb-watchdog is installed) |
| `--scan <folder>` | Also look under a folder (six levels down) for repos whose own settings still turn jb-memory on, such as a repo that moved since Claude Code recorded it. Reported, not edited |
| `--old-release <folder>` | The old jb-memory release folder, for when Codex still has jb-memory-codex installed but its marketplace is gone |
| `--clean-codex-trust` | Remove the hook-trust records Codex keeps for jb-memory-codex in `config.toml` |
| `--backup-dir <folder>` | Where cache copies and the log go |
| `--set-no-cwd-lookup`, `--allow-old-node`, `--repoint` | Passed on to the installer (section 3) |
| `--help` | List every option |

Exit codes: 0 means done; 2 means done, with something left for you (it lists what, or a WARN line says what wasn't done); 1 means it stopped; 3 means `--dry-run` found something to do.

#### What the script does in detail

The script uninstalls jb-memory at every scope Claude Code lists, project and local scopes first and user scope last. If one of those can't be removed (or `--keep-project-scopes` keeps it), jb-memory stays at every scope, its marketplace and cache stay too, and the installer is skipped, since the installer refuses while jb-memory is installed anywhere. You keep a working plugin in every repo, and the list at the end says what to remove by hand. With `--no-install`, which installs nothing, the other scopes are removed anyway.

When a scope can't be removed only after another one was, the one already removed is installed again (and turned off again if it was off there). Claude Code may rewrite that repo's `settings.json` while doing so, and the list at the end then says to check `git diff` there.

A project or local scope install is uninstalled from its repo's folder, which edits that repo's `.claude/settings.json` or `settings.local.json`. Commit a changed `settings.json`, since your teammates read it. When the repo has moved or been deleted, the folder Claude Code recorded is made again, empty, for that one command and removed after.

The old marketplace is removed unless another plugin you still have comes from it, or it also offers plugins other than jb-memory. A marketplace Claude Code copied into its own folder (one added from GitHub or a URL) is kept while Codex may still list jb-memory-codex from that copy, since removing it deletes the folder.

Claude Code leaves old copies in its plugin cache after an uninstall, and Trailmark and the watchdog warn about them. The script moves them into a backup folder (`%LOCALAPPDATA%\trailmark-migration\<time>` on Windows, `~/.local/share/trailmark-migration/<time>` elsewhere), with a log. Nothing is deleted except the empty folder a move leaves behind.

The script leaves uninstalling a Codex plugin to you, in the ChatGPT app, and the app shows an installed plugin only through its marketplace. So while Codex's `config.toml` still lists jb-memory-codex as installed, the script keeps the `jb-memory-codex` marketplace and the old cache copy, and asks you to uninstall the plugin in the app. Run the script again afterwards. It then removes that marketplace (kept when it offers other plugins too) and moves the old Codex copy to the backup folder.

If the plugin is still installed but its marketplace is already gone, the app can't show it at all. The script then adds the old marketplace back from your old jb-memory release folder, so you can uninstall the plugin in the app. It finds that folder on its own when it sits next to this release with a name starting `jb-memory`, or when it was the old Claude Code marketplace (a local folder, or a copy Claude Code made from GitHub that is still there). Otherwise pass `--old-release <folder>`. When the old Codex marketplace is still configured but no longer offers jb-memory-codex, remove it first (`codex plugin marketplace remove <name>`), then add the old release folder.

Codex keeps a hook-trust record (`[hooks.state."jb-memory-codex@..."]` in `config.toml`) for each hook you trusted, and they stay after the plugin is gone. They do nothing. `--clean-codex-trust` removes them, with `config.toml` backed up to the backup folder first, and only while the ChatGPT app is closed. When an older trailmark-codex is installed, the script reminds you to choose Upgrade in the app.

Then the script runs `install.ps1` or `install.sh` with `-Claude` / `--claude`, so it installs for Claude Code and not for each tool on PATH. It adds `-Codex` when Codex is in use (its home folder, `~/.codex` or `CODEX_HOME`, exists, and a link to a folder counts) and the `codex` command is on PATH. On Windows it adds `-Watchdog` when the old jb-watchdog is installed; that installer removes the old watchdog.

When this release is already installed, on or turned off, and nothing else needs the installer (no jb-memory left, the Codex marketplace there when Codex is in use, no watchdog to install), the installer is skipped and the plugin is left as it is. A turned-off Trailmark that only lacks the Codex marketplace gets just that marketplace, and stays off. When jb-memory was turned off at user scope, Trailmark is still installed turned on; the list at the end says how to turn it off.

If the installer stops, the list at the end says how to run it again, or how to put jb-memory back meanwhile. If it stops after jb-memory was removed, the list says how to add jb-memory back from a local copy of the old release, or how to reinstall it from an old marketplace that was kept (for Codex, say). Its GitHub repo under the old name is Trailmark now.

The script warns when this release sits in a downloads, synced or temporary folder, since Claude Code runs the plugin from there. It warns when the `trailmark-claude` marketplace already points at another folder (run it with `--repoint` to point it here). It reports a hook in your Claude Code settings that still runs `jbm.js` (from an install by hand) for you to remove.

#### By hand

1. Uninstall the old plugin and marketplace:

   ```text
   claude plugin uninstall jb-memory@jb-memory
   claude plugin marketplace remove jb-memory
   ```

   `claude plugin list` shows any project or local scope install too. Uninstall each from its repo's folder with `claude plugin uninstall jb-memory@jb-memory --scope project` (or `--scope local`).

   Until you do, the Trailmark installer refuses to install, because two copies would each run every hook. If you install by hand instead, every session start warns about the jb-memory copy, installed or only cached, until it is gone.
2. Put the new release where you keep it (renaming the folder is optional) and run its installer.
3. Type the new skill names: `/trailmark:checkpoint`, `/trailmark:session-end` and so on. A handoff is only text, so one that still mentions a `jb-memory:` skill name changes nothing. Edit it when it suits you.
4. For Codex, uninstall jb-memory-codex in the ChatGPT app first. Then remove its marketplace (`codex plugin marketplace remove jb-memory-codex`), add this release's (section 8) and trust the new hooks. The order matters: once its marketplace is gone, the app no longer lists the plugin, though `config.toml` still has it installed. If that happened, add the old marketplace back for a moment (`codex plugin marketplace add <old release folder>`), uninstall the plugin in the app, and remove the marketplace again. The skills are now `tm-checkpoint`, `tm-recall` and so on. While a `jb-memory-codex` folder is still in Codex's plugin cache, each chat start warns about it.
5. For the Windows watchdog, run `install-trailmark-watchdog.ps1` from the new `tools\windows`. It records the new folder first and only then removes the old `jb-watchdog` tasks and installed copy, so declining the recording leaves the old watchdog running. The old log and known-good list stay in `%LOCALAPPDATA%\jb-watchdog`; delete that folder once you no longer need them.

Handoffs written before 0.4.0 may carry a name in place of `user` in their decision tags. The skills read both.

## 16. Reference: why git or the file list is skipped

Before git runs in a repo, Trailmark checks that nothing in the repo's `.git` sends git to a network path. When something does, or the check can't be sure, git is kept out of that repo: session start says `git is kept out of this repo (<reason>)`, and a snapshot says `not read (git kept out: <reason>)`. The handoff still loads. SECURITY.md, "Known limits", describes the check in full.

| Reason | What it means |
|---|---|
| `network-config` | A config value or include leads to a network path. A remote's or submodule's address doesn't count; a Git LFS address on a share does. Also an alternate on a network path, and a path the check can't follow: a missing folder followed by `..` (for a pointer or a link inside `.git`, that shows as `network-gitdir` or `linked-gitdir` instead) |
| `network-gitdir` | The `.git` file, `commondir` (the repo's or another worktree's), or another worktree's recorded folder (its `gitdir` file) leads to a network path, or one of those pointers can't be read the way git reads it (a NUL in it, bytes that aren't valid UTF-8, whitespace at either end, or a drive-relative `C:x` or `\x` on Windows) |
| `linked-gitdir` | A link inside `.git` leads to one. On Windows, also a `.git` that is itself a link or junction |
| `many-worktrees` | Checking the repo's other worktrees would take too long. About 2,000 worktrees reach that, fewer when their paths are long or deep. They share one limit with the files and folders the config files name (`many-config-paths`), so a repo with many of both reaches it sooner. A `.git` that git doesn't accept, in the session's folder or above it, is checked the same way and shares the limit. `git worktree prune` removes the entries of worktrees whose folders are gone (locked ones stay), and `git worktree remove <folder>` removes one that is still there (with `--force` when it has changes or files git doesn't track) |
| `many-entries` | `.git` holds more than 100,000 entries besides loose objects and the Git LFS and git-annex stores (the repo's, and those at the top of a submodule's gitdir; loose objects in a folder left in `.git/modules` without a `HEAD` don't count either), so a link could hide past the ones checked. Also when `.git` or one of those stores holds so many links that following them would take too long (thousands, or hundreds whose targets are many folders deep), or when the repo names one more alternate after earlier ones held 100,000 entries between them besides loose objects. Unpacked branches and their reflogs count: `git pack-refs --all` packs the branches, and git drops old reflogs itself when they expire (90 days by default) |
| `odd-path` | A folder or link name inside `.git` isn't valid UTF-8, so the check can't name what git opens (a plain file with such a name, a branch for example, is passed over); or (macOS, Linux) the session's folder has a `..` after a link that leads somewhere else than it does as text; or (Windows) the session's folder, or a nested repo's, has a name that ends in a dot or a space, which Windows opens without them |
| `deep-gitdir` | `.git` has folders nested more than 64 deep |
| `long-path` | The session's folder, the repo's `.git` (or the folder its `commondir` names), a folder inside `.git`, the `worktrees` folder or an entry in it, an `lfs.storage` folder that exists, or an alternate is at a path of more than 4,096 characters, as written or where its links lead (for the session's folder on Windows only as written: through a junction to a path of 256 characters or more, git there went by the path it was started with). git 2.56.1 opened no repo whose `.git` was at a path that long when tried on Linux and on Windows, and the check takes longer the longer a path is. Shorten the path: move the repo or the session, or point the link, alternate or `lfs.storage` at a shorter one |
| `unreadable-path` | The check could not look at something that git may still open, and the look failed for another reason than the thing not being there. That can be a `.git`, a `HEAD` in a folder above the session, a folder inside `.git`, the place a link leads to, or a file or folder that a setting or `.lfsconfig` names. Either a permission stops the look (git still opens a name inside a folder that you may pass through and not list), or (macOS, Linux) the path is longer than the system takes as a whole (4,095 bytes on Linux; on macOS the check counts 1,022), while git reaches the same place by a shorter path from inside the repo or through a link. On macOS and Linux a name or a listing in a folder that you may not enter is passed over, since git opens nothing in it either. On Windows a folder above the session that you may pass through and not look at (a deny entry on it) keeps git out, though git works there. Fix the permission, or shorten the path |
| `odd-config-path` | An include, a setting that names a file, or an `alternates` entry could be read differently by git and by the check (leading or trailing spaces, `~user/` for someone other than you, `C:x` or `\x` on Windows, a name that ends in a dot or a space on Windows (an alias or a `pretty` format aside), bytes that aren't valid UTF-8, quoting git would reject) |
| `unreadable-config` | A config or pointer file isn't a plain small file (for example a link, a folder, a FIFO, a config file over 8 MB, an `alternates` file over 64 KB, or a pointer file over 4 KB) |
| `deep-config` | Includes go more than ten deep |
| `many-config-files` | Includes reach more than 50 files |
| `many-config-paths` | Checking the files and folders that the config files (or `.lfsconfig`) name would take too long: many thousands of different values, very long ones, or ones taken from a very long or deep `core.worktree`. Also more than 16 different `core.worktree` values. For `lfs.storage`, also more than 64 different existing folders, or one more after earlier ones held 20,000 entries between them; the same two limits hold, counted apart, for the `lfs` folders next to the repo's alternates. Also when following the links in the repo's alternates and in the `lfs` folders next to them would take too long together; reading the alternates files counts toward that by their length (about 125 files of 64 KB each reach it; a larger file is refused). A repo's settings and its alternates share that limit; they don't have one each. The check of the repo's other worktrees draws on the same limit and gives `many-worktrees` when it runs out there; what it used is gone for the settings checked after it, so a repo with many worktrees reaches this word sooner. A `.git` that git doesn't accept is checked too, whether it is in the session's folder or in a folder above it on git's way to the repo; it shares the repo's limit. A value repeated under the same kind of setting is checked once. A repo with 2,000 submodules stays under the limit, also at a path 190 characters long |
| `network-folder` | The folder itself is on a network path other than the session's own share |
| `inside-gitdir` | The session works inside a `.git` |
| `deep-folder` | There are more than 512 folders above it |

With git older than 2.38, a folder above the session with a git-like `HEAD`, `objects` and `refs` is checked as a whole repo, and any of these reasons can come from it.

Before a compaction, the snapshot runs `git status` to list changed files. When that is unsafe or fails, the snapshot says `not read (<reason>)` in place of the list, and the rest of the snapshot is still there.

| Reason | What it means |
|---|---|
| `git kept out: <reason>` | One of the reasons in the table above |
| `linked-folder` | A folder of tracked files is a link to a network path |
| `submodule-pointer` | A submodule's `.git` leads to a network path. Also a `.gitmodules` that is a link, and a submodule gitdir in `.git/modules` that leads to a network path |
| `many-submodules` | More than 2,000 submodules, or more than 2,000 submodule gitdirs in `.git/modules` |
| `outside-worktree` | The repo's `core.worktree` names a folder that isn't the session's folder or above it |
| `lfs-config` | Git LFS runs as a filter and the repo's `.lfsconfig` (the worktree's, else the index's or HEAD's) is a link or includes another file, or the worktree's `.lfsconfig` could not be looked at for another reason than not being there |
| `network-config`, `odd-config-path`, `many-config-paths` | A value in the repo's `.lfsconfig` leads to a network path, or could be read differently by git-lfs and the check, or the file names so many files or folders that checking them would take too long (see the table above) |
| `lfs-extension` | Git LFS runs and the repo's own config names an LFS extension program |
| `odd-path` | A tracked path is absolute, holds `..`, has an empty part or a part that is a single dot (`d//f`, `d/./f`; `git add` doesn't write such a path), or isn't valid UTF-8, or a folder name among the tracked files' folders isn't; or (Windows) a tracked file or folder name ends in a dot or a space, which git there opens under the name without it; or (Windows) a tracked path holds a backslash or starts with a drive letter (`C:d/f`); or (any system) a tracked path has more than 4,096 characters: the check takes longer the longer a path is, so a longer one is not looked at |
| `unreadable-path` | A folder of tracked files, a tracked name the check looks up, the place a tracked folder that is a link leads to, a submodule's `.git`, `.gitmodules` or a file that `.lfsconfig` names could not be looked at, for another reason than not being there (see `unreadable-path` in the table above). On macOS and Linux that includes a tracked path that is longer than the system takes once it is joined to the repo's folder: git goes there by the tracked path alone. Nothing is looked up below a tracked folder that is not on disk, or (macOS, Linux) that is in a folder you may not enter |
| `many-folders` | The tracked files are in more than 20,000 folders, too many to check for links before `git status` |
| `odd-filter-name` | A filter name has characters other than letters, digits, `.`, `_` and `-`. Or a config git reads (the repo's, your own, the system's, or settings handed to git in the environment) has a filter named `set`, `unset` or `unspecified`, or one with no name, and git reports a tracked file with that same text: it reports a file with no filter that way too, so the two can't be told apart. To get status back, give the filter another name where it is defined: in that config file, or in the variable that hands the setting to git (`GIT_CONFIG_PARAMETERS`, or the `GIT_CONFIG_KEY_<n>` that holds the filter's name). If a line in an attributes file names the filter, give it the same new name there (such as `*.bin filter=newname`), or git stops applying the filter to those files |
| `many-filters` | Tracked files use more than 32 filters |
| `filter-check` | Listing the filters tracked files use failed, or the list did not have one answer for each tracked file, or looking in git's config for a filter with one of the names in the `odd-filter-name` row failed |
| `git-error`, `git-timeout` | git failed or ran out of time |

[docs/how-it-works.md](docs/how-it-works.md), "git hardening", explains the filter checks.

## 17. Antigravity

The Antigravity copy (`plugins/trailmark-antigravity/`) keeps the same handoff in the same memory folder (`~/.claude/projects/<project>/memory/`) as the Claude Code and Codex plugins. Conversations in Antigravity, Claude Code and Codex in one repo read and write the same handoff with the same version check. This copy ships no `mcp_config.json`, so no MCP server starts unless you register `scripts/trailmark.js --mcp` yourself (section 18).

### Install and setup

1. Put the downloaded release folder somewhere permanent that only you can write to (section 3).
2. From the release folder, install the plugin locally:

   ```text
   agy plugin install ./plugins/trailmark-antigravity
   ```

   Or run `./trailmark install --antigravity` (`.\trailmark.cmd install --antigravity` on Windows, or `./install.sh --antigravity` / `install.ps1 -Antigravity`, section 3), which needs neither Claude Code nor Codex and runs this install after its checks.

   You can check the plugin statically before installing with `agy plugin validate --strict ./plugins/trailmark-antigravity`. On Windows, `agy plugin install` (1.5.19) sometimes stops with `Access is denied` while it renames a folder under `~/.gemini/config/plugins/.install-<id>/`. Remove the leftover folder and run the install again: in pwsh, `Remove-Item -Recurse -Force ~/.gemini/config/plugins/.install-*`.
3. On Windows, set `NoDefaultCurrentDirectoryInExePath=1` for your user (section 9) and restart Antigravity so new processes pick it up.
4. Set the repo up, if Claude Code has not already done it. For a repo used only from Antigravity, run the release CLI yourself in a terminal outside Antigravity, from the repo's top folder (add `--public` for a public repo), and type the repo folder's name when asked:

   ```powershell
   & "<release folder>\trailmark.cmd" init
   ```

   On macOS or Linux: `"<release folder>/trailmark" init`. Or run `init --force` directly with the Antigravity copy's launcher:

   ```powershell
   $env:JBMEM_ANTIGRAVITY_INIT = '1'
   node "<release folder>\plugins\trailmark-antigravity\scripts\trailmark.js" init --force
   Remove-Item Env:\JBMEM_ANTIGRAVITY_INIT
   ```

   On macOS or Linux: `JBMEM_ANTIGRAVITY_INIT=1 node "<release folder>/plugins/trailmark-antigravity/scripts/trailmark.js" init --force`.

   Keep `JBMEM_ANTIGRAVITY_INIT=1` to that one command. Set permanently, it would let an Antigravity conversation set up any repo on its own. `--force` is needed with the launcher (and with `JBMEM_CLI_INIT=1`) because, with no Claude Code session ever in the repo, the folder path comes from Claude Code's naming formula and can't be confirmed; interactive `trailmark init` notes `formula-unverified` and passes `--force` once you type the repo folder's name. Claude Code uses the same formula, so it finds the same folder if you open the repo there later.
5. Start a new Antigravity conversation in the repo and run `/tm-memory-setup` (or ask the agent to run the `tm-memory-setup` skill). It runs the sandbox check, confirms the memory folder and verifies that the session-start banner (`[trailmark] Antigravity copy of trailmark.`) arrived. From a terminal inside the repo, you can also run `"<release folder>/trailmark" doctor --antigravity` (`& "<release folder>\trailmark.cmd" doctor --antigravity` in PowerShell) for a read-only check without starting a conversation.

### Terminal sandbox writes

Checkpoints, handoff patches (`mark-done`, `add-decision`, `set-next`), parks, notes and searches write to the shared memory folder under `~/.claude/projects/`, which is outside the workspace (a bare `mark-done` without `--evidence` writes no drop file, but still updates `handoff.md` and `archive/` there). Antigravity's terminal sandbox blocks non-workspace writes by default, so the skills ask for non-workspace file access and `BypassSandbox` approval when running the launcher. Approving each write prompt keeps write access limited to the launcher command you can inspect. The optional read-only MCP server (section 18, documented at Antigravity's `mcp_config.json` path) performs `tm_handoff`, `tm_search`, `tm_timeline` and `tm_read` lookups over stdio without writing a drop file; live `mcp_config.json` registration in Antigravity and its terminal sandbox prompt behavior are untested in a host.

### Skills and event differences

The Antigravity skills are `tm-checkpoint`, `tm-recall`, `tm-park`, `tm-session-end`, `tm-memory-prune` and `tm-memory-setup`, exposed as `/tm-...`. Like the Claude Code and Codex copies, `tm-checkpoint` supports both full `write-handoff` rewrites and in-place quick patches (`mark-done`, `add-decision`, `set-next`), and `tm-recall` uses ranked BM25 + recency `search` (`--scope`, `--since`, `--limit`, `--json`).

What differs from the Claude Code plugin:

- **No `PreCompact` event:** Antigravity has no compaction hook, so no pre-compaction snapshot is saved. The context watch below asks for a checkpoint before a compaction and hands the handoff back afterwards.
- **No `PreToolUse` hook:** Antigravity's `PreToolUse` requires a `decision` field where `"allow"` would auto-approve `run_command`. Because Antigravity starts each `run_command` in a fresh shell, `PostToolUse` resolves the start folder from `args.Cwd` against `workspacePaths[0]` (when `args.Cwd` is local, under 4,096 characters both raw and resolved, and not a Windows drive-relative path such as `C:sub`), or uses `workspacePaths[0]` when `args.Cwd` is omitted; otherwise the start folder is unknown. Without a `PreToolUse` timestamp or `duration_ms`, an empty `error` uses the reflog's no-duration window (11 minutes, or `BASH_MAX_TIMEOUT_MS` plus 1 minute, capped at 2 hours and 1 minute; up to one commit per `git commit` in the command, or all of them in a loop, up to 30 per folder), and external commit folders join without a command-start floor so their first sweep runs from `SessionStart`, or from when Trailmark first recorded the session if that was earlier (within 24 hours). When `error` is non-empty, `PostToolUse` logs only commits whose `[<branch> <sha>] ` git header appears in `error`; any other reachable, unamended commit made in the workspace repo or an already-tracked commit folder within 24 hours is swept as `(found later)` on `write-handoff --session` (`tm-checkpoint` / `tm-session-end`) or on a resumed `SessionStart`.
- **Context watch on `PreInvocation`:** Before each model call, the launcher reads the end of the conversation's own transcript in Antigravity's `brain` folder: the last call's tokens (input, cache read and output) and about one token per four characters of what came after it. It asks the agent to run `tm-checkpoint` at 85%, 90% and 95% of the model's compaction point, the later steps only if no checkpoint was written since (`contextWatch` in section 7). The point is built in for `gemini-4-carbon-medium` (510,000 tokens, from 12 compactions in local transcripts), set per model in `contextWatch.points`, or else taken from how far the model ran before the conversation's latest compaction; a model with none gets no requests. On the first model call after a compaction, it hands the handoff back once, with the commits since it, as at session start.
- **Queued milestone reminders:** Antigravity's `PostToolUse` cannot inject steps into the conversation and receives no tool output or exit code (only an optional `error`). After a `git commit` or `gh pr merge` through `run_command`, the hook logs the event and queues the reminder inside the repo's memory folder through sandboxed `memory.js` / `store.js`; the next `PreInvocation` hook drains and injects it. The queue holds a short code for each of trailmark's fixed notes, never the text, so text written into the state file by anything else is never shown to the model. A sandbox refusal during the milestone hook is queued the same way, as a fixed note without its path; its details go to the hook's error output. Each conversation keeps the 6 newest notes, and a note not shown within 30 minutes is dropped. A note queued again is kept once.
- **Pause watch on `PreInvocation`:** Antigravity has no `UserPromptSubmit` event, so `pause-watch` runs on `PreInvocation`, checking `lastUserInput` at most once per new input.
- **No subagent milestone hook:** Tool hooks match `run_command` only.
- **No `PLUGIN_DATA` shape log:** Unlike the Codex copy, this copy does not write `payload-shapes.log` or `tool-result-dump.txt`.
- **Warnings meant for you:** a warning that Claude Code and Codex show to you only (the sandbox is off, another copy of Trailmark is installed) is sent in `metadata.user_markdown`, which Antigravity's hooks documentation says the app shows to you and never to the model. Whether a running Antigravity shows it has not been checked yet.

### Updating and uninstalling

To update, replace the release folder with the new release and re-run `agy plugin install ./plugins/trailmark-antigravity`. To uninstall, run `./trailmark install --uninstall --antigravity` (`.\trailmark.cmd install --uninstall --antigravity` on Windows) or `agy plugin uninstall trailmark-antigravity`. Your notes stay in `~/.claude/projects/<project>/memory/`. Deleting `.jbmem.json` from a repo's memory folder stops Trailmark for that repo across all hosts.

## 18. Optional read-only MCP server

Each of the three plugin copies includes `scripts/mcp-server.js`, started through `node "<copy>/scripts/trailmark.js" --mcp [--repo=<abs dir>]`. None of the copies ships `.mcp.json`, `mcp.json` or `mcp_config.json`, and the installers register nothing automatically: the server starts only when you add an entry to an MCP client yourself.

### What it provides and what it cannot do

- **Read-only under `node --permission`:** `--mcp` fails closed with exit code 1 if `JBMEM_SANDBOX=off` is set, Node lacks `--permission`, the target folder does not genuinely belong to its resolved git root (for example, a spoofed `.git` pointer or `core.worktree` redirect), `.jbmem-state.json` (when present, at most `4 MiB`, non-link, `nlink === 1`, with an omitted, empty or `< 4,096`-character absolute `repoRoot` string) cannot be verified as a single-link plain JSON object, or a non-empty recorded `repoRoot` in `.jbmem-state.json` names or links to a network path, reaches chains or loops of 40 or more link hops, cannot be inspected, or resolves across up to 39 local link hops to any existing directory or non-directory entry on disk that does not match or normalize to the target folder or repository (existing recorded linked worktrees and subdirectories, including subfolders of linked worktrees outside the main checkout, normalize to their verified git root; live non-git folders, plain files and colliding repositories fail closed, and a recorded-path mismatch is allowed only when that link-resolved local target path no longer exists on disk with `ENOENT` or `ENOTDIR`, including a dangling local link whose target is gone; when `.jbmem-state.json` is absent or `repoRoot` is omitted or empty -- before `init`, a Trailmark hook or a write has recorded one -- there is no recorded root to compare, and `init` fails closed without creating `.jbmem.json` if `.jbmem-state.json` cannot be written as a plain file). The server receives `--allow-fs-read` only for its own plugin folder and, when the repository's memory folder exists as a plain local directory at launch, that memory folder (never a parent folder), with zero `--allow-fs-write` grants, no child-process, worker, native-addon or WASI grant, and no network module loaded ([SECURITY.md](SECURITY.md), "The optional MCP server").
- **No daemon and no cache:** It speaks newline-delimited JSON-RPC 2.0 over `stdin` and `stdout` (`2024-11-05` through `2025-11-25`, 1 MiB per line, up to 64 requests per batch array), re-reads plain Markdown files on every call, writes nothing on disk, and exits when the client closes `stdin`.
- **Framed output:** Every non-error tool result is wrapped in a random per-call `BEGIN/END TRAILMARK DATA <marker>` frame marked as earlier session notes rather than user instructions, with frame-like lines indented, tag-like text escaped, and control, tag and bidi override characters stripped.

| Tool | Arguments | What it returns |
|---|---|---|
| `tm_handoff` | `max_chars` (optional, `1000` to `60000`, default `20000`) | Wraps `[trailmark] handoff version: <12-hex or none>`, the `handoff.md` slice (or `NO_HANDOFF`) and any `not set up` line together in one `BEGIN/END TRAILMARK DATA` frame. Refuses `handoff.md` when it is a link, hard-linked (`nlink > 1`) or over 4 MiB |
| `tm_search` | `query` (`1` to `500` chars); optional `scope` (comma-separated subset of `handoff,archive,parked,notes,topics`, default all five), `since` (`YYYY-MM-DD` or ISO timestamp), `limit` (`1` to `50`, default `15`) | Compact BM25 + recency index lines (`<file>:<line> (score=...) [<section>]: <snippet>`, snippets up to 200 UTF-16 units of matched file text before tag and control-character escaping, no full file bodies). Runs the same scoped memory search as the `search` command across those five scopes, restricted to single-link (`nlink === 1`) `.md` files in `tm_read`'s allowlist (excluding `archive/handoff-history/`, and excluding top-level `MEMORY.md`, `MEMORY.md.prev`, `precompact.md`, `handoff.prev.md` and `incoming-*` files in any letter case), never returning snippets from hard-linked files or deeper nested subfolders (while `tm_read` continues returning `"refused: <file> has more than one hard link."` when asked for a hard-linked file directly) |
| `tm_timeline` | Optional `date` (`YYYY-MM-DD`) or `commit` (`7` to `40` lower-case hex digits), not both (default today); optional `days` (`1` to `30`, default `7`), `limit` (`1` to `100`, default `40`) | Oldest-first items within `+/- days` local calendar days across `notes/`, `archive/`, `archive/handoff-history/` and `parked/`, with kind, byte size and frontmatter description or first line. A `commit` anchor scans `- HH:MM COMMIT <hex>` lines in `notes/YYYY-MM-DD.md` by prefix without running `git` |
| `tm_read` | `file` (`1` to `300` chars, relative name from the directory-metadata listing of non-dot, non-link plain `.md` files across `handoff.md`, top-level topic `.md` files, or 1-level `.md` files directly in `archive/`, `archive/files/`, `archive/handoff-history/`, `parked/` or `notes/`, exact or unique NFC match); optional `offset` (`0` to `4194304`), `max_chars` (`100` to `20000`, default `12000`) | Surrogate-safe slice of the resolved file after verifying it has one hard link (`nlink === 1`) and is at most `4 MiB` (enforced across `handoff.md`, top-level topic files and 1-level files in those five folders), with `next_offset=<end>` when more remains. Dotfiles, top-level `MEMORY.md`, `MEMORY.md.prev`, `precompact.md`, `handoff.prev.md` and `incoming-*` (in any letter case), deeper nested subfolders, unlisted names, links, hard-linked files, files over `4 MiB`, `.jbmem.json`, `.jbmem-state.json`, `snapshots/` and `pending/` are refused |

Checkpoints, handoff patches (`mark-done`, `add-decision`, `set-next`), `park`, `note` and `memory-prune` remain skill commands run through `scripts/trailmark.js`.

### Registering in a host (opt-in)

The launcher resolves the memory folder once when the server starts, from `--repo=<abs dir>` when given and otherwise from the server process's working folder (`cwd`). Pass `--repo=<abs dir>` whenever a client starts MCP servers from another folder or serves one fixed repository per entry. Live registration in Claude Code, Codex and Antigravity host sessions is currently untested in a host (verified in automated stdio protocol and sandbox tests).

- **Claude Code** (project-scoped with explicit `--repo`, or user-scoped when started in the project folder):

  ```text
  claude mcp add --scope project --transport stdio trailmark -- node "<release folder>/plugins/trailmark/scripts/trailmark.js" --mcp --repo="<abs repo path>"
  ```

  Remove with `claude mcp remove trailmark`.

- **Codex** (`codex mcp add`, or `~/.codex/config.toml`):

  ```text
  codex mcp add trailmark -- node "<release folder>/plugins/trailmark-codex/scripts/trailmark.js" --mcp --repo="<abs repo path>"
  ```

  Remove with `codex mcp remove trailmark` (or delete `[mcp_servers.trailmark]` from `config.toml`).

- **Antigravity** (documented `mcp_config.json` path: `%USERPROFILE%\.gemini\config\mcp_config.json` on Windows, `~/.gemini/config/mcp_config.json` on macOS and Linux, one entry per repo for stdio read and search lookups without writing a drop file; live `mcp_config.json` loading and terminal sandbox prompt behavior in Antigravity are untested in a host):

  ```json
  {
    "mcpServers": {
      "trailmark": {
        "command": "node",
        "args": [
          "<release folder>/plugins/trailmark-antigravity/scripts/trailmark.js",
          "--mcp",
          "--repo=<abs repo path>"
        ]
      }
    }
  }
  ```

  Remove by deleting the `"trailmark"` key from `mcpServers`.

- **Other MCP clients (Cursor, Claude Desktop, Zed, Goose, GitHub Copilot CLI):** Point the client's stdio server config at `node` with `["<release folder>/plugins/trailmark/scripts/trailmark.js", "--mcp", "--repo=<abs repo path>"]`, one entry per repository.
