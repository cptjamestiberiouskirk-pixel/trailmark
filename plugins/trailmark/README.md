# Trailmark

Trailmark gives Claude Code a memory for each project. A short handoff note says where the work stands, what to do next, which decisions were made and which questions are still open. Claude updates it at milestones, and every new session starts from it, so you don't have to explain the project again after a `/clear`, a restart or a compaction. The Codex and Antigravity copies of Trailmark read and write the same note, so you can switch agents in one repo.

![A new session's view: the handoff from the last session, then the commits made since it was written, with the next step one of them may already cover](docs/session-start.svg)

That's what a fresh session receives: the handoff, then the commits made since it was written, with the next step one of them may already cover. The [project page](https://github.com/cptjamestiberiouskirk-pixel/trailmark#what-happens-in-a-session) shows four more screens: parallel sessions across agents, compaction recovery, commit tracking and the security model.

## What it does

- **Session start.** Every new session gets the repo's handoff, kept under 8,500 characters so it fits inside Claude Code's 10,000-character hook limit. When the note runs long, the cut says which sections were left out and where the full file is. After it come the newest 10 commits on `HEAD` since the handoff's `HEAD`, any next step one of them may already cover, and the other sessions active in the repo in the last 3 hours.
- **Resumed sessions.** A resumed session gets one line with the handoff's age. If another session wrote the handoff since, the line names it and asks Claude to re-read the note before acting.
- **Commit tracking.** The hooks read Bash and PowerShell commands (`cd`, `pushd`, `Set-Location`, `git -C`, subshells, heredocs and scripts the command wrote) so each commit is logged from the folder it ran in. Commits no hook saw, such as one made by a script or a git alias, are found in the reflog at the next checkpoint, resume or compaction and logged as `(found later)`.
- **Milestone reminders.** After a commit, a `gh pr merge` or a subagent's result, Claude is reminded to update the note, at most once in 20 minutes when its last checkpoint is over 3 minutes old.
- **Context watch.** As the session's context nears the point where Claude Code auto-compacts it, Claude is asked to update the note at 85%, 90% and 95% of that point. `"contextWatch": {"on": false}` in `.jbmem.json` turns it off.
- **Compaction.** Before a compaction, the branch, `HEAD` and changed tracked files are saved to `snapshots/<session>.md`. Right after it, the handoff, commits on `HEAD` since the handoff's `HEAD`, and that snapshot come back into the session.
- **Pause watch.** When your prompt says you are about to reboot, restart or close the session ("pause for reboot"), Claude is asked to update the note before the turn ends. "restart the server" and "don't reboot" don't match.
- **Parallel sessions and worktrees.** Every session in the repo, and every linked worktree, shares one note (worktrees of a bare repo each get their own). Every write (`write-handoff`, plus the in-place quick patches `mark-done`, `add-decision` and `set-next`) names the version it started from: if another session wrote in between, the write is refused with exit code 3 and Claude merges. On `write-handoff` and `set-next`, a write that leaves out lines added by another session seen since this one started is refused with exit code 4 unless kept, marked `[done]` or approved with `write-handoff --drop-others` (`mark-done` closes a single item directly into `archive/<YYYY-MM-DD>.md`, and `add-decision` appends to `## Decisions`). Read-modify-write updates to `handoff.md` and the state file run under `.jbmem.lock`.
- **Other agents.** If you also use Codex (`trailmark-codex`) or Antigravity (`trailmark-antigravity`) in the same repo, all three read and write the same note. Its `Updated:` line names the agent, session and worktree (outside the main checkout) of the last write.

## What it doesn't do

Trailmark runs no background model and makes no network requests, and there's no telemetry. Each hook starts a small launcher: it runs git with hardened settings to look up commits and status, and writes only a few files of its own (SECURITY.md lists them). The part that writes runs under Node's permission model, which lets it write only in the repo's memory folder and start no programs. Nothing is written inside your repo, unless you approve moving a stable rule into `.claude/rules` or CLAUDE.md during `/trailmark:memory-prune`.

## Install

You need Claude Code 2.1.304 or later and Node.js 24.22.1 or later (22.23.4 or 26.12.1 on those release lines). git is recommended.

```text
claude plugin marketplace add cptjamestiberiouskirk-pixel/trailmark
claude plugin install trailmark@trailmark-claude
```

Up to 0.6.3 the id was `trailmark@trailmark`. The [manual](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/MANUAL.md#3-install) (section 3) says how to move to the new one.

You can also [download a release](https://github.com/cptjamestiberiouskirk-pixel/trailmark/releases) and run `./trailmark install` (`.\trailmark.cmd install` on Windows, or `./install.sh` / `install.cmd`), which checks your Node version and proves the sandbox works on your machine before it installs anything. Add `--claude` (`-Claude` with `install.cmd` or `install.ps1`) to install for Claude Code only: with no tool named it installs for each tool it finds, Codex and Antigravity included. `"<release folder>/trailmark" doctor` (`& "<release folder>\trailmark.cmd" doctor` in PowerShell) inside a repo runs the read-only environment, sandbox and repo checks.

This is the Claude Code plugin. The Codex copy (`trailmark-codex`) and the Antigravity copy (`trailmark-antigravity`) install from a downloaded release, as well or instead. Their READMEs have the steps: [Codex](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/plugins/trailmark-codex/README.md), [Antigravity](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/plugins/trailmark-antigravity/README.md).

## Set up a repo

Trailmark does nothing until you turn it on for a repo. Open Claude Code in the repo and run:

```text
/trailmark:memory-setup
```

Then start a new session. A status line starting `[trailmark]` and ending with `sandbox on` means it's working. A repo set up here is set up for the Codex and Antigravity copies too, since they use the same folder.

## Day to day

Most of it happens on its own. These are the skills you call:

| Skill | When to use it |
|---|---|
| `/trailmark:checkpoint` | Bring the handoff up to date with a full rewrite or an in-place quick patch (`mark-done`, `add-decision`, `set-next`). Finished items move to an archive word for word |
| `/trailmark:session-end` | Before you stop. It recovers anything the checkpoints missed and asks you to approve the final note |
| `/trailmark:park` | Save an idea for later without cluttering the handoff |
| `/trailmark:recall` | Search memory with BM25 and recency ranking (`--scope`, `--since`, `--limit`, `--json`), read archived items, check the size budget, undo this session's last write |
| `/trailmark:memory-prune` | Shrink what loads every session |
| `/trailmark:memory-setup` | Turn Trailmark on for a repo, or check that its hooks fire |

Type the full name. Claude Code's own `/rewind` also answers to `checkpoint`, so `/checkpoint` alone may open that instead.

For read-only lookups (`tm_handoff`, `tm_search`, `tm_timeline`, `tm_read`) in Claude Code or external MCP clients, you can optionally register `node "<release folder>/plugins/trailmark/scripts/trailmark.js" --mcp --repo="<abs repo path>"` as a stdio MCP server ([MANUAL.md](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/MANUAL.md), section 18; live host registration is untested in a host). No `.mcp.json` is shipped, so nothing runs unless you opt in.

## Your data

Everything lives in Claude Code's own memory folder for the repo, under `~/.claude/projects/`, shared by all of the repo's linked worktrees (the worktrees of a bare repo each get their own) and by the Codex and Antigravity copies:

- `handoff.md` is the note itself, with the previous version kept for undo and a history of the last 20.
- `archive/` and `parked/` hold finished items and parked ideas, which are never loaded unless you ask.
- `notes/` is a daily log of events: session starts, commits (short SHA and subject), merges, compactions (with a line of its own for an automatic one that the context watch made no request before), refused handoff writes and writes that left another session's lines out. It keeps no prompt or reply text, each day's file is deleted after 90 days, and `"notes": false` in `.jbmem.json` turns it off.

To stop using Trailmark in a repo, delete `.jbmem.json` from its memory folder; that stops it for Codex and Antigravity in that repo too. To remove the plugin, run `claude plugin uninstall trailmark@trailmark-claude` and `claude plugin marketplace remove trailmark-claude`; your notes stay where they are.

## Learn more

- [Manual](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/MANUAL.md): installing by hand, every setting, the Codex and Antigravity copies, the optional Windows watchdog, troubleshooting
- [How it works](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/docs/how-it-works.md): each hook, how commits are traced, parallel sessions, the sandbox, exactly what is read and written
- [Codex copy](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/plugins/trailmark-codex/README.md) and [Antigravity copy](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/plugins/trailmark-antigravity/README.md): their install steps and how they differ from this plugin
- [Security](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/SECURITY.md): the threat model, its limits, and how to report a problem
- [Changelog](https://github.com/cptjamestiberiouskirk-pixel/trailmark/blob/main/CHANGELOG.md)
- [Issues](https://github.com/cptjamestiberiouskirk-pixel/trailmark/issues): questions and bug reports

## License

MIT. Trailmark began as a rewritten fork of [memory-toolkit](https://github.com/IlyaGorsky/memory-toolkit) 1.9.15 by Ilya Gorsky, also MIT.
