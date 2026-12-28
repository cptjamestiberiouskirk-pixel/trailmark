<div align="center">

<img src="docs/icon-animated.svg" alt="Trailmark icon" width="96" height="96">

# Trailmark

**Keeps one short, shared note per project about where the work stands, so that a new session of an AI coding agent (Claude Code, Codex or Antigravity) can pick up where the last one stopped. Two sessions can't overwrite each other's changes to the note.**

[![tests](https://github.com/cptjamestiberiouskirk-pixel/trailmark/actions/workflows/tests.yml/badge.svg)](https://github.com/cptjamestiberiouskirk-pixel/trailmark/actions/workflows/tests.yml)
[![License: MIT](docs/badges/license-mit.svg)](LICENSE)
[![Claude Code](docs/badges/agent-claude-code.svg)](plugins/trailmark/README.md)
[![Codex](docs/badges/agent-codex.svg)](plugins/trailmark-codex/README.md)
[![Antigravity](docs/badges/agent-antigravity.svg)](plugins/trailmark-antigravity/README.md)

[What it does](#what-problem-this-solves) | [Words used here](#words-used-in-this-readme) | [What it keeps](#what-trailmark-keeps-and-where) | [A session with Trailmark](#what-happens-in-a-session) | [What you need](#what-you-need-before-you-start) | [Install](#install) | [Set up a project](#set-up-a-project) | [Commands](#the-commands-you-use) | [Host differences](#host-differences) | [Security](#security) | [Documentation](#documentation)

</div>

<div align="center">
  <img src="docs/hero-demo.svg" alt="Animated terminal recording: a session starts and Trailmark prints the age of the handoff and that the sandbox is on. Two sessions save to the same handoff.md. A save made from an out-of-date copy is refused with exit code 3. A save that leaves out a line the other session added is refused with exit code 4. The merged save goes through with a new version number, and mark-done moves item 1 out of the note into the day's archive file" width="880">
  <p><em>Two sessions saving to one <code>handoff.md</code>. A save from an out-of-date copy is refused (exit code 3), a save that drops the other session's line is refused (exit code 4), and the merged save goes through.</em></p>
</div>

> This README describes the code on the `main` branch. The newest published release is 0.6.3, and `main` has changes made after it. The ones you'll meet in this README are the Antigravity copy, the `trailmark` command in the top folder (`trailmark install`, `trailmark init` and `trailmark doctor`), the plugin's new name in Claude Code (`trailmark@trailmark-claude`), the quick patches (`mark-done`, `add-decision` and `set-next`), the ranked search and the optional read-only MCP server. The 0.6.3 release zip has none of them. [Install](#install) says how to get them until a newer release is published.

## What problem this solves

An AI coding agent doesn't remember anything from one session to the next. When a session ends or the app shortens it to make room (called compaction, explained [below](#words-used-in-this-readme)), what the agent knew about the work is gone. Clearing a session has the same effect. The next session has to be told again where the work stands. If nobody tells it, it reads the code again, and it can redo a fix that was already committed.

It gets worse when two sessions work in the same project at once, for example one in Claude Code and one in Codex. Neither one knows what the other just did. If both keep notes in the same file, the one that saves last can wipe out what the other wrote.

Trailmark keeps a short note for each project, in a file called `handoff.md`. The note says what was just done, what comes next, which decisions were made and which questions are still open. When a new session starts, Trailmark gives it the note automatically. While the session works, Trailmark reminds the agent to bring the note up to date at the right moments: after a commit, before you restart your computer, and before the app compacts the conversation. When two sessions save to the note, Trailmark checks that neither one throws away the other's changes.

Claude Code has its own memory file, `MEMORY.md`, for facts about a project that rarely change. Trailmark doesn't replace it. The handoff is for what changes from one session to the next.

Trailmark is a plugin. It comes in three copies, one for each app it works with: Claude Code, Codex (in the ChatGPT desktop app) and Antigravity. All three read and write the same note, so you can stop in one app and carry on in another.

## Words used in this README

| Word | What it means here |
|---|---|
| Repo | Short for repository: the folder of your project, tracked with git. |
| Agent | An AI program that can read and change the files in your project. |
| Host | The app the agent runs in. Trailmark works with three hosts: Claude Code (from Anthropic), Codex (from OpenAI, used here through the ChatGPT desktop app) and Antigravity (from Google). |
| Session | One conversation with an agent, from when you start it until you close it. Codex calls this a chat, and Antigravity calls it a conversation. |
| Handoff | The file `handoff.md`: the note Trailmark keeps for each repo about where the work stands. |
| Checkpoint | Bringing the handoff up to date. The agent rewrites the note and Trailmark saves it. |
| Hook | A small program that the host runs by itself at set moments, for example when a session starts, or after the agent runs a command. Trailmark's hooks are what give a new session the note and what remind the agent to save it. |
| Skill | A set of instructions that the agent follows when you call it by name. Trailmark's checkpoint is a skill. |
| Plugin | An add-on you install into a host. It brings hooks and skills. |
| MCP server | A small helper program that an agent talks to over standard input and output (Model Context Protocol) to call named tools. |
| Marketplace | A list of plugins that a host can install from. Trailmark's marketplace is a file in this repo. |
| Context window | How much text a session can hold at once: everything you wrote, everything the agent wrote, and what it read. It's measured in tokens. |
| Token | The unit a model counts text in. One token is about four characters of English. |
| Compaction | When a session's context window is nearly full, the host replaces the older part of the conversation with a short summary. Details that weren't in the summary are lost. |
| Commit | A saved snapshot of the repo's files in git, with a short ID like `9f8e7d6`. |
| `HEAD` | git's name for the commit you are on right now. |
| Branch | A named line of commits in git. |
| Worktree | A second working folder for the same git repo, made with `git worktree add`, so that you can have two branches checked out at once. |
| Memory folder | The folder where Trailmark keeps a repo's handoff and its other files. It's outside the repo, under your home folder. [What Trailmark keeps](#what-trailmark-keeps-and-where) says where. |
| Node.js | A program that runs JavaScript files on your computer. Every part of Trailmark runs on it. |
| Terminal | The window where you type commands: Terminal on macOS, PowerShell or Windows Terminal on Windows, or any shell on Linux. |
| Release folder | The folder that holds Trailmark's files on your computer, either unzipped from a release or cloned with git. The installer and the `trailmark` command run from it. |
| Exit code | A number a command gives back when it ends. 0 means it worked. Trailmark uses other numbers to say why a save was refused. |

## What Trailmark keeps, and where

Trailmark doesn't write files inside your repo. (The one exception is the memory-prune skill, which can offer to move a rule into a file such as `AGENTS.md`, and does it only when you say yes.) It keeps everything in a memory folder for the repo, inside Claude Code's own folder in your home folder:

```text
~/.claude/projects/<project>/memory/
```

`~` means your home folder (for example `/home/jim` on Linux, `/Users/jim` on macOS, `C:\Users\Jim` on Windows). `<project>` is a name that Claude Code makes from the repo's full path. On Linux, a repo at `/home/jim/code/app` gets the folder `~/.claude/projects/-home-jim-code-app/memory/`. You don't need to work the name out yourself: the setup skill and `trailmark doctor` print the folder they found. If you moved Claude Code's folder with the `CLAUDE_CONFIG_DIR` environment variable, the memory folder moves with it. If you set Claude Code's `autoMemoryDirectory` setting, Trailmark uses the folder that setting names. If the `CLAUDE_CODE_PROJECT_DIR_NAME` environment variable is set, Trailmark uses that name in place of `<project>`.

The Codex and Antigravity copies use this same folder, even when Claude Code isn't installed. That is how all three share one note.

What's in the memory folder:

| File or folder | What it is |
|---|---|
| `.jbmem.json` | The switch that turns Trailmark on for this repo, and where its settings go. Setup creates it. Trailmark does nothing in a repo that doesn't have one. Delete it to turn Trailmark off for the repo, in all three hosts. (The `jbmem` in the name is left from Trailmark's old name, jb-memory.) |
| `handoff.md` | The note itself. |
| `handoff.prev.md` | The version of the note from before the last save. |
| `archive/<date>.md` | One file per day, for example `archive/2026-12-12.md`. When an item in the note is marked finished, it moves here word for word, so it no longer takes room in the note. |
| `archive/handoff-history/` | Copies of the last 20 versions of the note, one for each save. |
| `parked/` | Side ideas you asked the agent to set aside for later. A new session is told only how many there are, not what they say. |
| `notes/` | A log with one file per day: commits, saves, refused saves, reminders, and automatic compactions that Trailmark made no request before. Files older than 90 days are deleted. `"notes": false` in `.jbmem.json` turns the log off. |
| `snapshots/<session>.md` | The branch, `HEAD` and changed files at the moment before a compaction, one file per session. Kept for 7 days. |
| `MEMORY.md` | Claude Code's own memory file, if Claude Code made one, with the other note files it points to. Trailmark searches them, measures them and checks the links in `MEMORY.md`. It changes `MEMORY.md` in one case: when memory-prune archives one of those note files with your approval, it removes that file's line from `MEMORY.md` and keeps the old copy as `MEMORY.md.prev`. |
| `.jbmem-state.json` | Trailmark's own records: which sessions it has seen, which version of the note each one read and, for the context watch with no window size set, sizes at which sessions were compacted. |
| `.jbmem-state.json.large-<number>` | Only there if `.jbmem-state.json` ever grew past 2 MB, which normal use doesn't reach (700 sessions in two weeks take 1.1 MB). Trailmark then renames the file to this name, starts a new one, and tells you once. It never deletes the renamed file; you can. |
| `.jbmem.lock`, `incoming-*` | Short-lived files. The lock stops two saves from happening at the same moment, and `incoming-*` files hold text a skill passes to a command. |

### What a handoff looks like

The checkpoint skill writes the note in these sections. A section with nothing in it is left out.

```text
# Handoff: app
Updated: 2026-12-12 17:24 | branch main | HEAD 9fbe1d2 | session 1a2b3c4d | by Claude Code

## Bootstrap
Run the failing export test first: node --test tests/export.test.js

## Current state
- Export writes UTF-8 with a BOM (CONFIRMED: tests/export.test.js output, 17:10)

## Deliverables and locations
- Export fix -- branch fix/export-bom, PR 42 -- draft

## Next actions
1. Remove the BOM and rerun the export test -- owner: Claude

## Decisions
- [user 2026-12-12] Keep the CSV header in English
- [proposed] Add a test for an empty export

## Open questions and risks
- Does the importer on the other side accept a file with no BOM? Asking the team settles it.
```

The `Updated:` line is written by Trailmark when it saves, not by the agent. It holds the date and time, the branch, `HEAD`, the short ID of the session that saved, and which host it was. The branch and `HEAD` are those of the folder the save was made in. There is one exception: when the session's last commit that a hook logged went to another repo (another clone counts), and git has recorded nothing newer for `HEAD` in this folder, the line gives that repo's branch and `HEAD`. Git records a commit, a pull or merge that brings commits, a switch of branch, and a `git reset` or `git stash` of the whole folder. It records no checkout, reset or stash of single files. When the folder isn't the main checkout, the line names it, after `in`. A branch or `HEAD` that git had no time to give is written as `unknown`, and so is a branch that git failed on for another reason. When there are no facts from git for another reason (it wasn't found, was kept out of the folder, or this is no git repo), the line says `git: no facts`, and a branch or `HEAD` that is already on the line stays on it: what the agent wrote there in a full save, or what the last save left there when only one item is patched.

The skills tell the agent to label each claim in Current state as CONFIRMED (seen in code, output or logs), INFERRED (follows from confirmed facts) or HYPOTHESIZED (plausible, not checked). Under Decisions, `[user <date>]` marks a decision you made or confirmed, and `[proposed]` marks a suggestion of the agent's that you haven't confirmed. This is so that a later session doesn't treat a guess as a fact or a suggestion as your decision.

The note is meant to stay short: 120 lines and 7,000 characters at most by default (about 1,750 tokens). A save that goes over still goes through, but the command says `OVER BUDGET` and ends with exit code 2, so that the agent shortens the note next time. What a new session receives is cut at 8,500 characters, and the cut says which sections were left out and where the whole file is.

## How Trailmark differs from other memory plugins

Many memory plugins for coding agents work by watching everything a session does. They send each tool call to a second AI model running in the background, which writes summaries into a database. Trailmark works differently:

| Question | Plugins that watch in the background | Trailmark |
|---|---|---|
| What is stored? | A stream of summaries of what the session did, in a database or search index. | One short note per repo, in plain text (`handoff.md`), plus a daily archive of finished items. |
| Does something keep running in the background? | Usually a program that runs all the time, sometimes with a database server. | No background service runs on its own. Each hook starts, does its job in a fraction of a second, and ends. The optional read-only MCP server runs only when you register it in a host, and stops when that host closes its input. |
| Does it need other software? | Often packages from npm, another language's runtime, or a model for search. | Only Node.js, and git if you have it. Trailmark uses no npm packages: its scripts use only what comes with Node.js. |
| Does it cost extra model calls? | Yes, for the background model's summaries. | No. Only the session you are working in writes the note, as part of its normal work. The hooks record git facts directly. |
| Does it send anything over the network? | It sends text to the background model, and some sync to a cloud service. | No. None of Trailmark's scripts loads a network module or calls `fetch`, and a test checks that. It shows no advertising in its messages either. |
| What can it change on your computer? | The background program runs with your normal rights. | The part that writes runs under Node.js's permission model, which lets it write only in the repo's memory folder and start no other programs. [Security](#security) has the details. |
| What happens when two sessions work at once? | The database stores both sets of summaries. | Both share one note. Trailmark refuses a save that would wipe out the other session's changes, and shows the agent what to merge. |
| How do you know what's true? | The summaries are a model's words, with no source. | At the start of each session Trailmark lists the commits made since the note was written. The skills label claims and decisions as described above. |

## What happens in a session

The diagram below follows one session from start to end. The sections under it explain each part in order.

<div align="center">
  <img src="docs/architecture-flow.svg" alt="Animated diagram of how Trailmark works. At session start the SessionStart hook gives the agent handoff.md between markers, the commits since the HEAD the note recorded, the other sessions active in the last 3 hours and, after a compaction, the snapshot. While the agent works, hooks react to commits, PR merges, prompts about restarting, a filling context window and compaction. The checkpoint and session-end skills save the note with write-handoff, or with a quick patch (mark-done, add-decision, set-next), through memory.js running under node --permission and the lock file. The save is refused with exit code 3 when the note changed since it was read, and with exit code 4 when it drops another session's lines. A saved note is in the memory folder for the next session. The release-folder command (install, init, doctor) is a separate box" width="880">
</div>

### 1. When a session starts

The host runs Trailmark's start hook. In a repo where Trailmark is turned on, the hook gives the agent:

- The handoff, placed between two marker lines that say it is saved notes from earlier sessions, and data, not instructions. The markers are made of random characters each time, so text inside the note can't pretend to be one of them.
- Up to 10 of the newest commits on `HEAD` made since the commit the note recorded. If a commit shares two or more words of four letters or more with an item under Next actions, Trailmark names that item (up to 3 of them), so the agent checks whether the work is already done before it does it again. If this folder is only behind the note's commit, Trailmark says so, and by how many commits. If the note's commit is on another branch, or isn't in this folder, it says that.
- The other sessions that worked in the repo in the last 3 hours (up to 4 of them), so the agent knows it isn't alone.
- How many ideas are parked.

In Claude Code you also see a status line like this one:

```text
[trailmark] handoff 2 h old, ~900 tokens injected, sandbox on
```

When you resume an earlier session instead of starting a new one, it gets only one line with the note's age, not the whole note. If another session saved the note since this one last saw it, the line says who saved it and asks the agent to read it again before doing anything. Claude Code and Codex tell the hook when a session is resumed. Whether Antigravity does hasn't been checked. At every session start, new or resumed, commits that no hook saw are found in git's own record of commits (the reflog) and added to the log as `(found later)`.

### 2. Several sessions and worktrees share one note

<div align="center">
  <img src="docs/screen-1-collaboration.svg" alt="Animated timeline of two sessions in one repo: they share one handoff.md across Claude Code, Codex and Antigravity, each is told about sessions active in the last 3 hours, a save from an out-of-date copy is refused with exit code 3, a save that drops the other session's lines is refused with exit code 4, and the merged save is written under .jbmem.lock" width="880">
  <p><em>One note for every session and worktree of a repo. A save made from an out-of-date copy is refused with exit code 3. A save that drops another session's lines is refused with exit code 4.</em></p>
</div>

Every Claude Code, Codex and Antigravity session in the same repo uses the same memory folder. The folder is found from the repo's shared `.git` folder (`git rev-parse --git-common-dir`), so the main folder and every linked worktree of the repo share one note. A separate clone of the repo gets a folder of its own, and so does each worktree of a bare repo (a repo with no main working folder).

Two checks stop one session from wiping out another's changes:

**The version check (exit code 3).** When the agent reads the note, Trailmark gives it a version: the first 12 characters of a SHA-256 hash of the note, for example `0d93a6e1c552`. A hash is a short code worked out from the file's contents, so any change to the file gives a different one. Every save has to say which version it started from, with `--base=<version>`. If another session saved in between, the versions don't match. Trailmark then saves nothing, ends with exit code 3, and prints what the other session added (lines starting with `+`) and removed (lines starting with `-`), followed by the note as it is now. The agent merges its own changes into that and saves again with the new version.

**The line guard (exit code 4).** Even when the version matches, a full rewrite of the note (`write-handoff`) or of its Next actions (`set-next`) is refused when it leaves out a line that another session added. Trailmark saves nothing, ends with exit code 4, and lists each missing line with the ID of the session that wrote it. The agent puts each line back word for word, or marks it finished as `- [done] <its text>` so that it moves to the archive. Only when you say that those lines can go does the agent use `--drop-others`, which copies them to the archive and saves anyway.

A refused save changes nothing in the note, and each refusal is written in the day's log. Saves happen one at a time: the writer holds the lock file `.jbmem.lock` while it saves, and it writes the new note to a temporary file first, then puts it in place in one step, so that a reader never sees half a file.

How sessions can share the work: any session can save, or one session can own the note while the others park their side ideas. Only the session that made the last save can undo it, so one session can't throw away another's save. (`undo-handoff --force` skips that check. The skills never use it.)

### 3. Saving: checkpoints and quick patches

You save the note by running the checkpoint skill (`/trailmark:checkpoint` in Claude Code, `$tm-checkpoint` in Codex, `/tm-checkpoint` in Antigravity). The agent also runs it when a reminder asks it to. There are two ways to save:

**A full checkpoint.** The agent reads the note and its version, rewrites the whole note, and saves it with `write-handoff --base=<version>`. Before saving, Trailmark moves every item marked `- [done]` to the day's archive file, word for word. It keeps the version it replaces as `handoff.prev.md` and in `archive/handoff-history/`. It also records when this session last saved (used by the reminders and by transcript recovery, below), and it looks through git's reflog for commits that no hook saw and logs them as `(found later)`.

**A quick patch.** When only one thing changed, the agent can change just that part of the note instead of rewriting it. Each patch also needs `--base=<version>`:

| Patch | What it does |
|---|---|
| `mark-done --item=<n>` | Takes item number `n` out of a section (Next actions unless you name another with `--section=next`, `state`, `deliverables`, `decisions` or `risks`) and moves it to the day's archive file, tagged `[done]`. With `--evidence`, it adds one line saying how you know it's done. If the section is left empty, its heading goes too. |
| `add-decision --by=user` or `--by=proposed` | Adds a decision under `## Decisions`, marked `[user <today's date>]` or `[proposed]`. It creates the section if it isn't there, and changes nothing if the same decision is already there. |
| `set-next` | Replaces the whole `## Next actions` list, or creates it. The line guard (exit code 4) applies, as for a full rewrite. |

Every patch except a bare `mark-done` needs some text from the agent. In Claude Code with Bash, the agent writes the text inside the command itself (a block of text inside a Bash command, called a heredoc). In PowerShell, in Codex and in Antigravity, the agent first saves the text to a file and names that file with `--from=<file>`.

The checkpoint skill doesn't use a quick patch right after a compaction or at the end of a session: those times call for a full rewrite. A patch is refused when the part of the note it would change is formatted in a way it can't change safely (for example, nested lists or blocks of code). The command then ends with exit code 1 and says to run a full checkpoint instead. A quick patch keeps the previous version in `handoff.prev.md` and in the history, like a full save. Unlike a full save, it doesn't record this session's save time or look through the reflog.

### 4. Long sessions and compaction

<div align="center">
  <img src="docs/screen-2-compaction.svg" alt="Animated gauge of a context window filling past 80 percent, with requests to save at 85, 90 and 95 percent, a git snapshot taken by the PreCompact hook, recovery of this session's own transcript since its last checkpoint, and the note handed back after compaction" width="880">
  <p><em>Claude Code asks for a checkpoint before it compacts the session, a snapshot of git is saved right before compaction, and both come back right after it.</em></p>
</div>

When a session's context window fills up, the host compacts it. Anything that was only in the conversation, and not in the summary, is lost. Trailmark does four things about that.

**It asks for a save before compaction (Claude Code and Antigravity).** This is called the context watch. In Claude Code, after each tool call and each prompt you send, Trailmark estimates how many tokens the session holds, from the session's transcript file. It asks the agent to save when the session reaches 85%, then 90%, then 95% of the point where Claude Code compacts. If you set a window size, Trailmark works that point out from it. If you set none, Claude Code chooses the point, and Trailmark learns it from the automatic compactions of this repository's sessions, under the same model and settings. While it has none to go by, or after a session has grown well past the learned point, it uses an estimate, and its messages say `(estimate, not measured)`. The 90% and 95% requests come only if the session hasn't saved since the first one. With a window size set, the check ends at once, without running git, while the session is well below that point. With none set, it does so only below about 120,000 tokens (less with a percentage override below 75): the points it learned are in the memory folder, and finding that takes git. So when the learned point is below about 141,000 tokens, the first request comes later than 85%, and when it is below about 120,000 there is usually none, because Claude Code compacts first (both with no such override). In Antigravity, the same requests come before each model call, for models whose compaction point Trailmark knows or has learned. `"contextWatch": {"on": false}` in `.jbmem.json` turns these requests off. In Antigravity it doesn't turn off the hand-back after a compaction (next paragraph). Codex has no context watch.

**It takes a snapshot right before compaction (Claude Code and Codex).** The host runs Trailmark's `PreCompact` hook just before compacting. The hook writes the branch, `HEAD` and the list of changed tracked files to `snapshots/<session>.md`. Antigravity has no such hook, so it gets no snapshot.

**It gives the note back right after compaction.** In Claude Code, the start hook runs again after a compaction and gives the agent the note, the commits since the note's `HEAD`, and this session's own snapshot. The Codex desktop app also runs the start hook after a compaction, but whether its text reaches the compacted chat hasn't been checked. Antigravity has no hook for compaction, so the context watch gives the note and the commits back once, on one of the first model calls after a compaction (no snapshot).

**It can recover what was lost.** A Claude Code session's transcript file still holds the whole conversation. `transcript --since=checkpoint --tail --session=<id>` reads this session's own transcript from its last save onward, so the agent can find decisions made after that save and put them in the note. If it can't find this session's transcript, it says so and reads the newest transcript in the folder instead.

### 5. Commits, merges, and restarting your computer

<div align="center">
  <img src="docs/screen-3-session-and-watches.svg" alt="Animated example of a session start that lists the commits made since the handoff and names a next action one of them may cover, a commit logged from the folder it ran in, a sweep of the reflog that finds a commit no hook saw, and the pause watch asking for a checkpoint on a prompt about rebooting while ignoring a prompt about restarting a server" width="880">
  <p><em>Commits made since the note are checked against its next actions, and a prompt that says you are about to reboot or close the session asks for a checkpoint first.</em></p>
</div>

**Commits are logged where they happened.** After the agent runs a command, Trailmark's hook reads the command text to work out which folder each `git commit` ran in. It follows `cd`, `pushd`, `Set-Location`, `git -C <folder>`, subshells and scripts written inline, in Bash and in PowerShell. Each commit goes in the day's log under the right repo. In Claude Code and Codex, a second hook runs before the command and records the folder it starts in. In Antigravity each command starts in a fresh shell, and only the hook after the command runs. Commits that no hook saw (for example ones you made yourself in a terminal) are found later in git's reflog, when a session starts or makes a full save, and logged as `(found later)`.

**The agent is reminded to save after milestones.** After a `git commit`, after `gh pr merge` (merging a pull request with GitHub's command line program), and in Claude Code after a subagent (a helper session) finishes, the agent gets a reminder to save. A reminder comes at most once every 20 minutes, and not at all if the session saved in the last 3 minutes. Both times can be changed in `.jbmem.json`. In Antigravity the reminder waits until the next model call.

**The agent is asked to save before you stop (pause watch).** When you send a prompt that says you are about to reboot, shut down, log off or close the session, Trailmark asks the agent to save before it finishes its turn. For example, `pause for reboot`, `shutting down for the night` and `commit this, then I'll restart my pc` ask for a save. `restart the server`, `don't reboot` and `I rebooted` don't. Words between backticks (`` ` ``) and lines that start with `>` are skipped, so a quoted command doesn't count. Words in ordinary quotation marks do count. Only prompts of 2,000 characters or less are read. The text of your prompt never reaches the part of Trailmark that writes: only the matched word, from a fixed list, does. In Claude Code you see a `[trailmark]` line when it asks. In Codex the agent is asked with no message shown to you. `"pauseWatch": {"on": false}` in `.jbmem.json` turns it off.

### 6. Keeping the note small, and finding older things

<div align="center">
  <img src="docs/screen-4-lifecycle-and-security.svg" alt="Animated example of a finished item moving word for word into the day's archive file, an idea being parked, a ranked search of the memory files, a meter of the 8,500-character limit on what a session receives, the rights the Node.js permission model gives the writer, and git run with the repo's own programs turned off" width="880">
  <p><em>Finished items move out of the note into daily archive files, and every save runs under Node.js's permission model.</em></p>
</div>

**Finished work is archived.** When the agent marks an item `- [done]`, the next save moves it word for word to the day's archive file. Archive files are never given to a new session, so they cost no tokens. They are still searched.

**Side ideas are parked.** The park skill saves an idea to `parked/` so that it doesn't clutter the note. A new session is told only how many ideas are parked.

**Old entries are pruned.** The memory-prune skill looks for entries older than 30 days (`staleDays` in `.jbmem.json`), duplicates, entries that point to things that no longer exist, and finished items. It proposes what to archive or delete, or which stable rule to move into a file the host reads every session. It changes nothing until you approve.

**A save can be undone.** `undo-handoff` puts back `handoff.prev.md`. Only the session that made the current save can undo it, unless `--force` is given.

**Everything can be searched.** The recall skill searches `handoff.md`, `MEMORY.md`, other notes in the memory folder, the archive, parked ideas, the daily logs and the snapshots. It skips `handoff.prev.md`, the history copies and `incoming-*` files. Results are ranked by how well they match (a ranking method called BM25) and by how recent they are. You can narrow a search to some places with `--scope=handoff,archive,parked,notes,topics`, to entries after a date with `--since=<date>`, and to a number of results with `--limit=<1 to 200>`, and get the results as JSON with `--json`. Matched lines are printed as data, with control characters turned into spaces and characters you can't see shown as `<U+...>`.

## What you need before you start

1. **Node.js 24.22.1 or later.** Version 22.23.4 or later on the 22 line, or 26.12.1 or later on the 26 line, also works. Odd-numbered lines (23 and 25) are refused, because they get no security fixes. To check what you have, open a terminal, type `node --version` and press Enter. If it prints an error such as "command not found", or a version lower than the ones above, download an installer from [nodejs.org](https://nodejs.org/), run it, close the terminal, open a new one, and check again.
2. **git** (recommended). To check, type `git --version`. Without git the note still works, but no commits are logged and the note shows no branch or `HEAD`.
3. **At least one of the three hosts:**
   - **Claude Code 2.1.304 or later.** `claude --version` shows yours.
   - **Codex**, through the ChatGPT desktop app. It has been tested with the app on Windows. With the app on macOS and Linux it hasn't been tried, though the Codex copy's own tests run on all three systems. To add Trailmark's marketplace from a terminal you also need the Codex command line program, `codex`.
   - **Antigravity**, the app or its command line program `agy`.
4. **On macOS and Linux, bash**, for `trailmark install` and `trailmark doctor`. It's already there on nearly every system. `install.sh` also uses the `getent` and `getfacl` programs for its permission checks when they are there. Neither is required.
5. **On Windows, nothing more is required.** `install.cmd` uses the Windows PowerShell 5.1 that comes with Windows. `trailmark.cmd` uses PowerShell 7 (`pwsh`) for `install` and `doctor` when `pwsh` is on your PATH, and Windows PowerShell 5.1 when it isn't. PowerShell 7 is needed only if you want to run `install.ps1` yourself, and the docs write every such command with `pwsh` (for example `pwsh -NoProfile -ExecutionPolicy Bypass -File install.ps1`). The optional [watchdog](#optional-the-windows-watchdog) needs Windows PowerShell 5.1, so its commands use `powershell.exe`. `winget install --id Microsoft.PowerShell --source winget` installs it next to the built-in one, which stays.

What the installer does when something is missing:

| What | When it's missing, the installer |
|---|---|
| Node.js | Stops. It also stops on a version that is too old, or on line 23 or 25, unless you pass `--allow-old-node` (`-AllowOldNode` with `install.ps1`). Line 27 and later pass. |
| git | Warns, and goes on. |
| Claude Code (`claude`) | When it is installing for Claude Code: stops without the `claude` command, and warns on a version older than 2.1.304. |
| Codex (`codex`) | When you name Codex (`--codex`): warns and leaves out adding the marketplace. It doesn't check for the ChatGPT app. |
| Antigravity (`agy`) | When it is installing for Antigravity: stops without the `agy` command. |
| bash (macOS and Linux) | `trailmark install` stops. `trailmark doctor` reports its installer check as failed and its summary as FAILED. `./install.sh` itself runs under `/bin/sh` and doesn't need bash. |

Neither the installer nor Trailmark installs any of these, and nothing downloads anything. Trailmark needs no WSL, no Windows Sandbox and no other package.

<details>
<summary><strong>What "the sandbox" means in these docs</strong></summary>

In these docs, "the sandbox" means Node.js's permission model: a mode you turn on with `node --permission`, in which a script can touch only the files it has been given rights to. It's part of Node.js. It isn't the Windows Sandbox feature, and there's nothing to install or turn on. It works the same on Windows, macOS and Linux. The tests run the sandbox check on all three, with Node.js 22, 24 and 26.

The installer runs the sandbox check on your computer for each copy it installs, and stops if it fails. You can run it yourself: `node plugins/trailmark/scripts/trailmark.js --sandbox-check` in the release folder checks the Claude Code copy. The Codex and Antigravity copies have the same check in their own `scripts/trailmark.js`. Installed straight from GitHub, no installer runs, so the setup skill runs the check when you set up a repo, and the start hook warns about a Node.js that is too old.

The hosts have sandboxes of their own, which are something else. Codex's sandbox decides where the agent may write, and Antigravity's terminal sandbox asks you before a command writes outside the project. Both of them ask you to approve each time Trailmark saves, because the memory folder is outside the project. In Codex, parking an idea, adding a note and searching ask too, because each one first puts its text in a file in that folder.

</details>

## Install

### Getting the files

Claude Code can install Trailmark straight from GitHub, with no files on your computer first ([In Claude Code](#in-claude-code), below).

Codex and Antigravity install it from a folder on your computer, the release folder. The usual way to get one is to download a zip from the [Releases page](https://github.com/cptjamestiberiouskirk-pixel/trailmark/releases), check it against its `.sha256` file, and unzip it. But the newest release there is 0.6.3, which has no Antigravity copy and no `trailmark` command. Until a newer release is published, get the files from the `main` branch with git instead:

```text
git clone https://github.com/cptjamestiberiouskirk-pixel/trailmark.git
```

This makes a folder named `trailmark` inside the folder your terminal is in. Wherever the files come from, keep the folder somewhere it can stay, because the hosts run Trailmark from it, and somewhere only you can write to, because anyone who can change its files can change what runs in every session. Then open a terminal in that folder (`cd trailmark`).

### With the installer

From the release folder, run:

| System | Command |
|---|---|
| macOS, Linux | `./trailmark install` |
| Windows | `.\trailmark.cmd install`, or double-click `install.cmd` |

With no host named, it installs Trailmark for each host whose command it finds on your PATH (the list of folders your terminal looks in for commands): `claude` for Claude Code, `codex` for Codex and `agy` for Antigravity. To install for some of them only, name them: `--claude`, `--codex`, `--antigravity`. No host needs another one: `./trailmark install --antigravity` needs neither Claude Code nor Codex.

Before it changes anything, the installer checks Node.js and git and runs the sandbox check for each copy it will install. `./trailmark install --check` runs only those checks and changes nothing. When it has installed for Codex or Antigravity but not for Claude Code, it prints the commands that set up a repo for them ([Set up a project](#set-up-a-project)).

The same installer can also be run as `./install.sh` (macOS and Linux), or as `install.ps1` in PowerShell, where the host names are `-Claude`, `-Codex` and `-Antigravity`. [The commands you use](#the-commands-you-use) lists every option.

### In Claude Code

Open a terminal and run these two commands, one at a time. The first adds Trailmark's marketplace to Claude Code. The second installs the plugin named `trailmark` from the marketplace named `trailmark-claude`.

```text
claude plugin marketplace add cptjamestiberiouskirk-pixel/trailmark
claude plugin install trailmark@trailmark-claude
```

Or, from the release folder, run `./trailmark install --claude` (`.\trailmark.cmd install --claude` on Windows).

Up to 0.6.3, the plugin was installed as `trailmark@trailmark`. If you have that, [MANUAL.md](MANUAL.md), section 3, says how to move to the new name. Running the installer once does it for you.

### In Codex

Part of the install happens inside the ChatGPT desktop app, so there's no single command for it.

1. Get the release folder ([Getting the files](#getting-the-files), above).
2. Add Trailmark's Codex marketplace. From the release folder, run `./trailmark install --codex` (`.\trailmark.cmd install --codex` on Windows). Or add it by hand, with the folder's full path in place of `<release folder>`:

   ```text
   codex plugin marketplace add <release folder>
   ```

3. Restart the ChatGPT desktop app. Open Plugins, choose the `trailmark-codex` marketplace and install `trailmark-codex`. Or install it from a terminal with `codex plugin add trailmark-codex@trailmark-codex`.
4. Codex doesn't run a plugin's hooks until you say you trust them. Review and trust Trailmark's hooks when the app asks. If it doesn't ask, open the app's Settings, then Hooks configuration, and trust each Trailmark hook there.
5. On Windows only, turn on the setting that stops programs from being looked for in the current folder first, then restart the app again. [MANUAL.md](MANUAL.md), section 9, explains why. Either run `.\trailmark.cmd install --set-no-cwd-lookup` from the release folder, or run this in PowerShell:

   ```powershell
   [Environment]::SetEnvironmentVariable('NoDefaultCurrentDirectoryInExePath', '1', 'User')
   ```

The [Codex copy's README](plugins/trailmark-codex/README.md) and [MANUAL.md](MANUAL.md), section 8, have every step in full, with what has and hasn't been tested.

### In Antigravity

1. Get the release folder ([Getting the files](#getting-the-files), above).
2. From the release folder, run `./trailmark install --antigravity` (`.\trailmark.cmd install --antigravity` on Windows). Or install the plugin by hand, from the release folder:

   ```text
   agy plugin install ./plugins/trailmark-antigravity
   ```

   On Windows, `agy plugin install` sometimes stops with `Access is denied`. [MANUAL.md](MANUAL.md), section 17, says which leftover folder to delete before you try again.
3. On Windows only, turn on the same setting as in step 5 for Codex, then restart Antigravity.

The [Antigravity copy's README](plugins/trailmark-antigravity/README.md) and [MANUAL.md](MANUAL.md), section 17, cover the install, setup and differences in full.

### Checking an install

From inside a repo, run the release folder's `trailmark doctor`: `"<release folder>/trailmark" doctor` on macOS and Linux, or `& "<release folder>\trailmark.cmd" doctor` in PowerShell. It checks the release folder, the hosts it finds, the sandbox and the repo's memory folder, and says whether the repo is set up. It changes nothing. `--json` prints the report as JSON. If none of `claude`, `codex` or `agy` is on your PATH, name the host you use (for example `doctor --codex`), or doctor reports a failure.

### Moving from jb-memory

Trailmark was called jb-memory before version 0.5.0. To move, quit Claude Code and the ChatGPT app, then run `node tools/migrate-from-jb-memory.js --dry-run` from the release folder, in a terminal of its own (`migrate-from-jb-memory.cmd --dry-run` on Windows), to see the plan. Then run it again without `--dry-run`, instead of the installer. It removes jb-memory from Claude Code and Codex, runs Trailmark's installer, and leaves your notes where they are. It doesn't install the Antigravity copy. [MANUAL.md](MANUAL.md), section 15, has the details, with the steps left for you in the ChatGPT app.

### Updating and uninstalling

To update, first replace the release folder's files with the new release's files, and keep the folder at the same path. Then do the step for each host you use:

- **Claude Code:** run `/reload-plugins`, or start a new session. Claude Code reads the plugin straight from the release folder, so nothing needs reinstalling. If you are coming from version 0.6.3 or earlier, run the installer once first, because the plugin's id changed after 0.6.3.
- **Codex:** restart the ChatGPT app, open Plugins and choose Upgrade for trailmark-codex. Until you do, Codex keeps running its own copy of the old version. Then open the app's Settings, then Hooks configuration, and trust each Trailmark hook again. Don't wait for the app to ask you to: it may not.
- **Antigravity:** run `agy plugin install ./plugins/trailmark-antigravity` again, from the release folder. Antigravity keeps its own copy of the plugin, and this command replaces that copy. The installer doesn't do this step for you.

If you installed the [watchdog](#optional-the-windows-watchdog), it reports the changed files after an update. [MANUAL.md](MANUAL.md), section 12, step 3, says how to check and accept them.

To uninstall, run `./trailmark install --uninstall` from the release folder (`.\trailmark.cmd install --uninstall` on Windows). It uninstalls Trailmark from each host it finds. For Codex, uninstall trailmark-codex in the ChatGPT app first (Plugins), then run the command. If Codex's settings file, `config.toml`, still lists trailmark-codex, the command leaves Codex's marketplace in place and tells you to uninstall the plugin in the app and run the command again. The watchdog has its own uninstall step: [MANUAL.md](MANUAL.md), section 14, step 3.

Neither updating nor uninstalling deletes your notes. They stay in the memory folder until you delete them yourself. [MANUAL.md](MANUAL.md) has the full steps: section 12 for updating and section 14 for uninstalling.

## Set up a project

Installing the plugin doesn't turn Trailmark on anywhere. You turn it on for each repo, once. Setup creates the repo's memory folder, with `.jbmem.json`, a first `handoff.md`, and empty `archive/`, `parked/` and `notes/` folders. It changes nothing inside the repo.

**If you use Claude Code in the repo,** set it up from Claude Code, even if you will mostly use another host there:

1. Start Claude Code in the repo's top folder.
2. Type `/trailmark:memory-setup` and press Enter. The skill checks Node.js, git and the sandbox, and shows you the memory folder it found. It works out whether the repo is public, with GitHub's `gh` command if you have it, or by asking you. (A public repo gets extra checks before memory-prune copies anything out of the memory folder into files you commit.) Then it shows you what it will create and waits for your yes.
3. Start a new session. Look for the status line `[trailmark] handoff ..., sandbox on`. If you see it, the hooks work.

Setting up from Claude Code matters because Claude Code decides the memory folder's name. Another host can only work the name out with the same formula, which may not match in unusual cases.

**If you use the repo only from Codex or Antigravity,** set it up yourself from a terminal outside the app, not from inside a chat. This is on purpose: an agent can't turn Trailmark on for a repo by itself.

1. Open a terminal in the repo's top folder.
2. Run the release folder's `init`: `"<release folder>/trailmark" init` on macOS and Linux, or `& "<release folder>\trailmark.cmd" init` in PowerShell. Add `--public` if the repo is public.
3. When it asks, type the repo folder's name to confirm.
4. Start a new chat (Codex) or conversation (Antigravity) in the repo and run the memory-setup skill: `$tm-memory-setup` in Codex, `/tm-memory-setup` in Antigravity. In these two hosts the skill doesn't turn Trailmark on: it checks that the sandbox works, saves a test line to the memory folder (the app asks you to approve it), and then asks you to start one more new chat to confirm that the start hook's note arrives. Codex shows a `[trailmark]` message only when something is wrong, so don't wait for a status line there.

[MANUAL.md](MANUAL.md), section 8 (Codex) and section 17 (Antigravity), also give a way to run `init` from your own scripts without typing the name.

**To turn Trailmark off for a repo,** delete `.jbmem.json` from its memory folder. The note and the archive stay.

## The commands you use

### Skills

Most of the work happens in hooks, with nothing for you to do. These are the skills you call yourself. Each host names them differently.

| Skill | Claude Code | Codex | Antigravity | What it does |
|---|---|---|---|---|
| Checkpoint | `/trailmark:checkpoint` | `$tm-checkpoint` | `/tm-checkpoint` | Brings the note up to date, with a full rewrite or a quick patch ([Saving](#3-saving-checkpoints-and-quick-patches)). |
| Session end | `/trailmark:session-end` | `$tm-session-end` | `/tm-session-end` | Run before you stop. It finds what the checkpoints missed, shows you the final note to approve, archives finished items and reports how big the memory folder is. |
| Park | `/trailmark:park` | `$tm-park` | `/tm-park` | Saves a side idea to `parked/`. |
| Recall | `/trailmark:recall` | `$tm-recall` | `/tm-recall` | Searches the memory folder ([section 6](#6-keeping-the-note-small-and-finding-older-things)), checks the note's size, and undoes the last save when this session made it. |
| Memory prune | `/trailmark:memory-prune` | `$tm-memory-prune` | `/tm-memory-prune` | Proposes what to archive or delete, or which stable rule to move into a file the host reads every session. It changes nothing until you approve. The rule goes into `.claude/rules/` in Claude Code, `AGENTS.md` or `.claude/rules/` in Codex, and `.agents/rules/`, `AGENTS.md` or `.claude/rules/` in Antigravity. |
| Memory setup | `/trailmark:memory-setup` | `$tm-memory-setup` | `/tm-memory-setup` | In Claude Code, turns Trailmark on for the repo. In all three, checks the sandbox and that the hooks work. |

In Codex you can also ask the agent in plain words to run a skill by its name, for example "run tm-checkpoint".

In Claude Code, type the whole `/trailmark:` name. Claude Code's own `/rewind` command also answers to `checkpoint`, so `/checkpoint` alone may not run Trailmark's skill.

Codex and Antigravity ask you to approve each save, because the memory folder is outside the project. In Codex you can skip these prompts by adding the memory folder to Codex's `writable_roots` setting. The [Codex copy's README](plugins/trailmark-codex/README.md), step 3, explains how, and what that costs.

### The `trailmark` command in the release folder

The release folder has a command named `trailmark` (`trailmark.cmd` on Windows) for installing, setting up repos and checking. It runs `tools/trailmark-cli.js` with Node.js. You don't need it if you installed Claude Code's plugin straight from GitHub.

| Command | What it does | Options |
|---|---|---|
| `trailmark install` | Installs Trailmark for each host it finds, or for the ones you name. | `--claude`, `--codex`, `--antigravity` name the hosts. `--uninstall` removes Trailmark instead, and keeps the memory folders. `--check` runs the checks and changes nothing. `--repoint` points an existing `trailmark-claude` marketplace at this folder. `--preflight` runs the checks the jb-memory migration needs, for Claude Code. `--allow-old-node` goes on with a Node.js older than the versions above. On Windows only, `--watchdog` also installs the [watchdog](#optional-the-windows-watchdog), and `--set-no-cwd-lookup` turns on the setting from Codex step 5. |
| `trailmark init` | Sets up the repo your terminal is in, after you type its folder's name to confirm. | `--repo=<folder>` sets up another repo. `--public` marks it public. `--force` goes ahead when the memory folder's name can't be confirmed, because Claude Code has never opened the repo. When you type the name, `init` adds it for you. `--allow-old-node`. |
| `trailmark doctor` | Checks the release folder, the hosts, the sandbox and the repo's memory folder. Changes nothing. | `--repo=<folder>` checks another repo. `--claude`, `--codex`, `--antigravity` limit the host checks to those hosts. `--repoint` accepts a marketplace that points at another folder. `--allow-old-node` makes an old Node.js a warning. `--json` prints one JSON report. |

### Settings

Settings go in `.jbmem.json` in the repo's memory folder. Every setting is optional. The ones you are most likely to change:

| Setting | Default | What it does |
|---|---|---|
| `budgets.handoffLines`, `budgets.handoffChars` | 120, 7000 | How long the note should be at most. |
| `budgets.injectChars` | 8500 | The most characters a new session receives. Claude Code cuts a hook's output past 10,000 characters. The Codex and Antigravity copies keep it to 8,500 at most. |
| `hints.minMinutesBetween` | 20 | The least time between two reminders to save. |
| `hints.freshCheckpointMinutes` | 3 | No reminder this soon after a save. |
| `contextWatch` | on, at 85, 90 and 95 percent | The requests to save before compaction. `{"on": false}` turns them off. |
| `pauseWatch` | on | The request to save before you stop. `{"on": false}` turns it off. |
| `notes`, `notesKeepDays` | true, 90 | The daily log, and how many days of it to keep. |
| `staleDays` | 30 | How old an entry is before memory-prune calls it stale. |

For example, this `.jbmem.json` turns the pause watch off and keeps the settings setup wrote (setup also writes a `createdAt` date, left out here):

```json
{
  "version": 1,
  "publicRepo": false,
  "pauseWatch": { "on": false }
}
```

[MANUAL.md](MANUAL.md), section 7, lists every setting with its allowed range, and the environment variables.

## Host differences

All three copies read and write the same `handoff.md`, so any of them can pick up where another stopped. The hosts don't offer the same hooks, so some parts work only in some of them:

| Part | Claude Code (`plugins/trailmark`) | Codex (`plugins/trailmark-codex`) | Antigravity (`plugins/trailmark-antigravity`) |
|---|---|---|---|
| Skill names | `/trailmark:checkpoint` and the others | `$tm-checkpoint` and the others | `/tm-checkpoint` and the others |
| Shared note, version check (exit 3) and line guard (exit 4) | Yes | Yes | Yes |
| Quick patches and ranked search | Yes | Yes | Yes |
| Commits since the note, and other sessions, at start | Yes | Yes | Yes |
| Reminder to save after a commit or a PR merge | Yes | Yes | Yes, shown on the next model call |
| Reminder after a subagent finishes | Yes | No | No |
| Request to save before you stop (pause watch) | Yes, with a `[trailmark]` line shown to you | Yes, with no message shown to you (tested with `codex exec`, not yet checked in the desktop app) | Yes, checked once for each new message you send |
| Requests to save before compaction (context watch) | Yes | No | Yes, for models whose compaction point is known or learned |
| Snapshot before compaction | Yes | Yes | No |
| Note given back after compaction | Yes, with the snapshot | The desktop app runs the start hook, but whether the text reaches the chat hasn't been checked | Yes, without a snapshot |
| Saves | Sandboxed writer | Sandboxed writer, and you approve each save | Sandboxed writer, and you approve each save in Antigravity's terminal sandbox |
| Hooks it uses | `SessionStart`, `PreCompact`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `UserPromptSubmit` | `SessionStart`, `PreCompact`, `PreToolUse`, `PostToolUse`, `UserPromptSubmit` | `SessionStart`, `PostToolUse`, `PreInvocation` |

The [Codex copy's README](plugins/trailmark-codex/README.md) and the [Antigravity copy's README](plugins/trailmark-antigravity/README.md) list every difference and what has been tested. None of the three copies ships a plugin MCP config file (`.mcp.json`, `mcp.json` or `mcp_config.json`), so no MCP server runs by default. If you want an agent to read the memory folder through MCP tools (`tm_handoff`, `tm_search`, `tm_timeline` and `tm_read`), you can register `node "<copy>/scripts/trailmark.js" --mcp --repo="<full path to repo>"` in your host's own MCP settings ([MANUAL.md](MANUAL.md), section 18; live registration is untested in a host).

## Security

Trailmark does nothing in a repo until you turn it on there. It makes no network requests and sends no telemetry.

Every hook and skill command goes through one starting script per copy, `scripts/trailmark.js`. This script runs with your normal rights. It finds the memory folder and runs git, and then starts the part that writes.

**The part that writes runs in the sandbox.** The scripts that change files (`scripts/memory.js` for saves, archives and parked ideas, and `scripts/hook-*.js` for snapshots, logs and reminders) run under `node --permission`. They are given the right to write only in the repo's memory folder. They can't start other programs, start extra threads (worker threads), load native add-ons or use WASI. To turn the sandbox off, set `JBMEM_SANDBOX=off`, and then every session start warns you. The optional MCP server (`scripts/mcp-server.js`, started with `scripts/trailmark.js --mcp`) also runs under `node --permission`, with read-only access and no write rights, and refuses to start when `JBMEM_SANDBOX=off` is set. On Node.js 22 the permission model doesn't block network access, so the sandbox isn't what keeps Trailmark off the network: it's that no script loads anything that could reach it.

**git is run with the repo's own programs turned off.** A repo's settings can make git run other programs: hooks, filters, pagers, signing programs and transports. When Trailmark runs git, it runs it by its full path, without a shell, with all of those turned off, and with `--no-optional-locks` so that reading the repo doesn't rewrite git's index file. It refuses a `.git` folder on a network share.

**Text from the note is marked as data.** The note goes to the agent between random markers that say it is saved notes, not instructions.

[SECURITY.md](SECURITY.md) has the whole model, its known limits, and how to report a problem privately.

## Optional: the Windows watchdog

`tools/windows/` in the release folder holds `trailmark-watchdog`, a separate tool for Windows covering the Claude Code, Codex and Antigravity copies. It watches the release folder for changes and for content that looks malicious, because Claude Code runs Trailmark's hooks from there every session and Codex and Antigravity install from it. It also watches Trailmark's copies in Claude Code's plugin cache, the hooks, plugins, marketplaces and MCP servers in Claude Code's user settings, and Antigravity's installed copy under `~/.gemini/config/plugins/trailmark-antigravity`. It runs as two scheduled tasks under your account: one checks every 15 minutes, and one reminds you of what it found when you sign in or unlock. It needs no administrator rights and never changes anything it watches. None of the three copies installs it: `.\trailmark.cmd install --watchdog` does, or the steps in [MANUAL.md](MANUAL.md), section 10.

## Documentation

| Document | What's in it |
|---|---|
| [MANUAL.md](MANUAL.md) | Installing by hand, setup, every setting, Codex, Antigravity, the watchdog, the optional read-only MCP server, troubleshooting, updating, uninstalling, moving from jb-memory |
| [docs/how-it-works.md](docs/how-it-works.md) | Each hook in detail, how commits are traced, parallel sessions, the sandbox, the size limits, and exactly what is read and written |
| [Codex README](plugins/trailmark-codex/README.md), [Antigravity README](plugins/trailmark-antigravity/README.md) | Each copy's install, its hooks, how it differs from the Claude Code plugin and what has been tested |
| [SECURITY.md](SECURITY.md) | The threat model, its known limits, and how to report a vulnerability |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each release |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Running the tests, keeping the plugin copies the same, sending changes |

Questions and bug reports go to [GitHub issues](https://github.com/cptjamestiberiouskirk-pixel/trailmark/issues). Security problems go through the private route in [SECURITY.md](SECURITY.md).

## Repository layout

| Path | What it holds |
|---|---|
| `plugins/trailmark/` | The Claude Code plugin: `hooks/hooks.json`, `scripts/`, `skills/` and `tests/` |
| `plugins/trailmark-codex/` | The Codex copy |
| `plugins/trailmark-antigravity/` | The Antigravity copy (its `hooks.json` is in its top folder) |
| `docs/` | `how-it-works.md`, the animated icon (`icon-animated.svg`), the animated terminal at the top of this README (`hero-demo.svg`), the four screens (`screen-1` to `screen-4`), the diagram (`architecture-flow.svg`) and the badges (`badges/`) |
| `trailmark`, `trailmark.cmd`, `tools/trailmark-cli.js` | The `trailmark` command (`install`, `init` and `doctor`) |
| `install.sh`, `install.ps1`, `install.cmd`, `tools/install-check.js` | The installer |
| `migrate-from-jb-memory.cmd`, `tools/migrate-from-jb-memory.*` | Moves a jb-memory install to Trailmark |
| `tools/windows/` | `trailmark-watchdog` and the Windows diagnostic scripts |
| `.claude-plugin/`, `.agents/plugins/` | The Claude Code and Codex marketplace files |
| `SHA256SUMS` | Checksums of every file in the release zip except `SHA256SUMS` itself |
| `.github/workflows/` | The automated checks: tests (`tests.yml`), the review of pull requests (`auto-review.yml`), draft releases (`release-draft.yml`) and the review's own tests (`review-evals.yml`) |
| `dev/` | Tools and notes for working on Trailmark itself. Not part of a release. |

## License

MIT, see [LICENSE](LICENSE). Trailmark began as a rewritten fork of [memory-toolkit](https://github.com/IlyaGorsky/memory-toolkit) 1.9.15 by Ilya Gorsky, also MIT. It used to be called jb-memory. [MANUAL.md](MANUAL.md), section 15, covers moving from it.
