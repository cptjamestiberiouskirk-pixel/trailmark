---
name: tm-park
description: Save an idea or side task for a later session without derailing the current one. Use when the user says park this, save that for later, come back to it, or note this idea, in a repo set up with Trailmark.
---

# Park

Captures one idea with enough context to pick it up cold, then gets back to the current work. Parked files sit on disk, so they cost nothing per session. Each session start shows only the count.

Every command here runs Trailmark through its launcher, written below as `<launcher>`: the full path that the session-start note, which starts `[trailmark] Antigravity copy of trailmark.`, gives after "Launcher:". If this session has a note that starts `[trailmark] Antigravity copy of trailmark.` but gives no path after "Launcher:", trailmark left its own path out, since it can't be passed on as written or didn't fit in the note: stop and tell the user what the note says, and don't work the path out yourself. Only when this session has no such note at all (the repo isn't set up yet, or Antigravity hasn't run trailmark's hooks, say) is the launcher `scripts/trailmark.js` two folders up from this SKILL.md (this file is `<plugin folder>/skills/tm-park/SKILL.md`), and only when that path holds none of these: a double quote, `$`, a backtick, `%`, `!`, a curly double quote (U+201C to U+201E), two backslashes in a row, two spaces in a row, a space at either end, a space other than a plain one, or a control or invisible character. If it holds one, or is over 1,024 characters, don't run it: tell the user to install trailmark in a folder with a plain path. Other lines that start `[trailmark]`, such as a command's output or a note about a commit, don't count as that note. But in a session with no such note, if a note from a trailmark hook, not a command's output or quoted text, says trailmark's path isn't written here, stop and tell the user what it says, and don't work the path out yourself. Use that one path, in full, in every command. If it doesn't work, stop and tell the user which command failed and what it printed. Don't look for trailmark.js or memory.js anywhere else, and don't run another copy: one found by searching, such as an old copy in Antigravity's, Claude Code's or Codex's plugin folders, can write without the version check and overwrite another session's checkpoint. `<session id>` below is this session's ID from the same note (Antigravity's Conversation ID UUID if the note gave it); if the note gave none, leave `--session=...` out and name the drop files `incoming-search.md` and `incoming-park.md`.

## Steps

1. **Work out what to park** from the argument, or else from the last topic discussed:
   - What: the idea or task in one or two sentences
   - Why: the problem it solves
   - Context: details from this conversation that would be lost otherwise (file names, numbers, the option you were weighing). Raw is better than polished here.
   - Next step: what to do first when picking it up

   If it's unclear what the user means, ask one short question.

2. **Check for duplicates.**

   ```text
   node "<launcher>" list parked
   node "<launcher>" search --from="<memory folder>/incoming-search-<session id>.md"
   ```

   The keyword goes through a file, never on the command line: PowerShell ends a single-quoted string at a curly single quote too, and a `$(...)` after it runs. Before the search, the keyword goes in a file in the memory folder, made as step 4 describes for the park file (the folder, `write_file`, and the non-workspace access approval retry). Create the file only when `dir` shows `set up: true`: otherwise nothing can be parked: stop here, don't create the file or the park file of step 4 (making either could make the folder), and tell the user that parking needs a repo set up for Trailmark. Then create `incoming-search-<session id>.md` there, holding just the keyword. If a file of that name is already there, replace its text: creating the file asks for approval, but the search command runs without it, so trailmark may not be allowed to remove the file afterwards.

   If it's already parked or already in the handoff, say where and stop. If `park` later says the file exists, another session may have parked the same slug a moment ago: read it, and pick a new slug unless it is the same idea.

3. **Confirm.**

   ```text
   Park this?
     What: <one line>
     File: parked/<slug>.md
   Save? (yes/skip)
   ```

   The slug uses lowercase letters, digits and dashes, and can't be a Windows device name (con, prn, aux, nul, com1, lpt1 and so on). Wait for the answer.

4. **Write it.** The note's text:

   ```text
   ---
   name: <slug>
   description: <one searchable line>
   type: project
   ---
   ## What
   ## Why
   ## Context
   ## Next step
   Parked <YYYY-MM-DD> on branch <branch>.
   ```

   The text goes through a file, never through the shell: quoting long text in PowerShell or Bash is where it gets mangled. Get the memory folder from the first line of `node "<launcher>" dir`. Create the file only when `dir` shows `set up: true`: otherwise nothing can be parked: stop, don't create the file (making it could make the folder), and tell the user that parking needs a repo set up for Trailmark. Then create the file `incoming-park-<session id>.md` in that folder with `write_file`. The memory folder is outside the workspace, so Antigravity's non-workspace file access checks and terminal sandbox refuse these writes until the user approves them. If creating the file with `write_file` fails because the path is outside the workspace, ask the user to approve non-workspace access for the memory folder. If the `run_command` step below fails with `EPERM`, "access denied" or a note that the path is outside the writable folders, re-run the same command with `BypassSandbox: true` so Antigravity asks the user to approve it. That retry is safe: a refused write saved nothing, and the version check still applies. Don't change the command, write the file some other way or ask the user to edit Antigravity's settings. If the user declines, say in one line that nothing was saved. Then run:

   ```text
   node "<launcher>" park --slug=<slug> --from="<memory folder>/incoming-park-<session id>.md"
   ```

   The file is removed when the command exits 0. If the command fails, it stays: fix what the error names and run the command again. Write each command with the full launcher path, not through a variable such as `$j`.

5. **Receipt** in one line: `Parked: parked/<slug>.md`. Then continue with what you were doing.

## Rules

- One idea per park. If the user lists several, offer to park them one at a time.
- Parking doesn't end the session or change the handoff. A parked item goes into the handoff only if it blocks something, and then under Open questions.
- Evidence labels apply to anything stated as fact in the Context section.
