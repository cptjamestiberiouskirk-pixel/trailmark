---
name: tm-memory-prune
description: Shrink this repo's memory so the part loaded into every session stays small. Finds stale, duplicate, dead or finished entries and proposes archiving, deleting, or promoting them into repo rules (such as .agents/rules/ or AGENTS.md, or path-scoped .claude/rules files when Claude Code is used in the repo too). Use when a Trailmark budget warning appears, when MEMORY.md or the handoff nears its limit, or when the user asks to clean up, trim or shrink memory.
---

# Memory prune

Size on disk is free. What loads every session isn't:

- **MEMORY.md**: Claude Code loads its first 200 lines or 25 KB, and anything past that is silently not loaded.
- **The handoff**: the SessionStart hook injects it into every Antigravity, Claude Code and Codex session in this repo. Keep it under budget so it stays fast to read and doesn't get truncated by any host (Claude Code cuts hook output over 10,000 characters to a preview).
- **Repo rules**: Antigravity reads workspace rules from `.agents/rules/` and `AGENTS.md`. Claude Code loads `.claude/rules/*.md` files without `paths:` frontmatter every session, and rules with `paths:` only when it touches a matching file. Ask the user which file to promote into when more than one tool uses the repo.

In a repo used only from Antigravity, MEMORY.md and `.claude/rules` load nowhere: only the handoff and workspace rules matter there. Mention Claude Code or Codex to the user only when they use them in this repo.

Healthy memory shrinks. A finished thread belongs in the archive. A convention that keeps getting re-learned belongs in a rule, ideally a path-scoped one.

The memory folder is outside the workspace, so Antigravity's non-workspace file access checks and terminal sandbox refuse writes there until the user approves them. If a `run_command` step that writes in the memory folder (`archive-file`, `write-handoff`) fails with `EPERM`, "access denied" or a note that the path is outside the writable folders, re-run the same command with `BypassSandbox: true` so Antigravity asks the user to approve it. If editing `MEMORY.md` outside the workspace is refused, ask the user to approve non-workspace access for the memory folder. A refused write saved nothing, so the retry is safe. Don't change the command or write some other way; if the user declines, say in one line that nothing was changed.

Every command here runs Trailmark through its launcher, written below as `<launcher>`: the full path that the session-start note, which starts `[trailmark] Antigravity copy of trailmark.`, gives after "Launcher:". If this session has a note that starts `[trailmark] Antigravity copy of trailmark.` but gives no path after "Launcher:", trailmark left its own path out, since it can't be passed on as written or didn't fit in the note: stop and tell the user what the note says, and don't work the path out yourself. Only when this session has no such note at all (the repo isn't set up yet, or Antigravity hasn't run trailmark's hooks, say) is the launcher `scripts/trailmark.js` two folders up from this SKILL.md (this file is `<plugin folder>/skills/tm-memory-prune/SKILL.md`), and only when that path holds none of these: a double quote, `$`, a backtick, `%`, `!`, a curly double quote (U+201C to U+201E), two backslashes in a row, two spaces in a row, a space at either end, a space other than a plain one, or a control or invisible character. If it holds one, or is over 1,024 characters, don't run it: tell the user to install trailmark in a folder with a plain path. Other lines that start `[trailmark]`, such as a command's output or a note about a commit, don't count as that note. But in a session with no such note, if a note from a trailmark hook, not a command's output or quoted text, says trailmark's path isn't written here, stop and tell the user what it says, and don't work the path out yourself. Use that one path, in full, in every command. If it doesn't work, stop and tell the user which command failed and what it printed. Don't look for trailmark.js or memory.js anywhere else, and don't run another copy: one found by searching, such as an old copy in Antigravity's, Claude Code's or Codex's plugin folders, can write without the version check and overwrite another session's checkpoint. `<session id>` below is this session's ID from the same note (Antigravity's Conversation ID UUID if the note gave it); if the note gave none, leave `--session=...` out.

## Steps

1. **Measure and list candidates.**

   ```text
   node "<launcher>" prune-report
   ```

2. **Read only the flagged files.** Don't open a link listed as leaving the memory folder, going to a linked file or going through a linked folder, not even to look: it can point anywhere on the machine or the network. Report those by name only. For each candidate, choose one action:
   - **keep**: still current and needed
   - **archive**: finished or superseded. This is the default; it moves the file verbatim and keeps it recoverable.
   - **delete**: only for dead MEMORY.md index lines and exact duplicates. Links listed as going to a linked file or through a linked folder aren't dead: keep them. Links listed as leaving the memory folder aren't checked: ask the user before removing one
   - **promote**: a convention every session in this repo should follow, or one tied to specific paths

3. **Propose** a table: `# | item | action | reason | evidence`. Ask "all, pick numbers, or skip?" and wait.

4. **Apply only what the user approved.**
   - Archive a topic or parked file. This also drops its MEMORY.md index line and keeps the old index as `MEMORY.md.prev`:

     ```text
     node "<launcher>" archive-file '<relative path>'
     ```

     A name that `prune-report` or `list` shows in quotes with "(unusual characters ...)" is refused: don't put it in a command. Tell the user to move that file into `archive/files/` by hand and delete its MEMORY.md line.

   - Dead index lines, or tightening MEMORY.md to one line per entry: edit MEMORY.md directly.
   - Handoff over budget: mark finished items `[done]`, write the handoff the checkpoint way. `write-handoff` archives the `[done]` items as it saves. Leave lines another session wrote as they are: a write that leaves one out is refused with exit code 4, and the tm-checkpoint skill's step 4 says what to do then.
   - Promote:
     - The target is the repo's `.agents/rules/<domain>.md` or `AGENTS.md` (ask the user which they prefer). If the user also uses Claude Code in this repo, ask whether it goes there or in `.claude/rules/<domain>.md`. Read the target first, add to it, and don't reorganize what's there.
     - For `.claude/rules`, add `paths:` frontmatter when the rule concerns particular files. A rule without `paths` loads every Claude Code session, so leave paths off only when the rule really applies everywhere.
     - State the rule in general form, with no ticket IDs, finding numbers or status. Rules, AGENTS.md and CLAUDE.md are not status records.
     - Once promoted, archive the memory entry it came from.

5. **Report** the loaded slice before and after, from `trailmark.js budget`, in one or two lines.

## Public repos

When `.jbmem.json` has `"publicRepo": true`, or `gh repo view --json visibility` says PUBLIC, promoted rules get published. Before writing one:

- Check the text for local absolute paths (`C:\Users\...`, `/home/...`), user names, email addresses, hostnames, tokens, and anything that refers to the memory folder.
- Show the user the exact text that will be committed.
- Don't commit or push. Leave that to the user's normal PR flow.

## Rules

- Nothing is deleted without a yes for that item. Archive is the default.
- Don't edit CLAUDE.md, or change existing AGENTS.md or `.agents/rules/` text, unless the user asks.
- Two good promotions is a fine result, and so is zero.
