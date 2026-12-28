# LESSONS

A dated log, newest first. For development only: `export-ignore` in `.gitattributes` keeps it out of the release zip and out of `SHA256SUMS`.

Add an entry each time something breaks, needs a redo or retry, surprises you, or the user corrects you. A lesson seen a second time, or clearly general, moves into `PLAYBOOK.md` as a checklist step and is marked "promoted to PLAYBOOK". A lesson whose rule no longer holds, because what it speaks of was changed or removed, is marked "superseded" with what took its place: `dev/lessons.sh` counts it and no longer prints it. No entry is deleted.

Format:

```
## YYYY-MM-DD: short title
- What went wrong:
- Why:
- Rule going forward:
- Status: open | promoted to PLAYBOOK | superseded (by what)
```

## 2026-12-28: A fix that moved a cut back took thousands of characters along

- What went wrong: a cut behind `<user` in the text `<user, ` left an open tag, so the fix moved the cut to before the `<`. With one `<` and 9,000 letters behind it, 6 characters of the handoff were shown where 7,840 fit, after 2.9 seconds of tries. The next reviewer found it.
- Why: the test repeated short tags, where each step back is a few characters. The step's length depends on the text, and nobody asked for its longest.
- Rule going forward: a fix that gives something up (a cut that moves, an item that goes) is run with the input that makes it give up the most, and the test checks how much is left and how long it took. Here a backslash after the `<` keeps the text.
- Status: open

## 2026-12-28: A line said that a path had no room, and the next text named it

- What went wrong: at a small limit the reminder after a compaction said that there was no room for the launcher's path and that it can't be run. In the Antigravity copy the queued reminders behind it in the same output named that path. The form looked for the path in its own part of the output only.
- Why: `buildInjection` got the length of the caller's other texts and not the texts.
- Rule going forward: before a text says that something is missing or can't be done, each part of the same output that can hold it is listed, and the test reads the whole output through the real caller.
- Status: open

## 2026-12-28: A test failed for a reason of its own and so seemed to catch planted faults

- What went wrong: 12 faults were planted, and 11 runs showed a failure. In 8 of them the only failure, or one of two, was a counter in a new test that also failed without a fault, since the clones' longer paths moved its budgets. With the counter fixed, five faults passed.
- Why: the run without a fault had been made in another folder.
- Rule going forward: a run with planted faults starts with one without, in a clone made the same way and with a path of the same length, and the failure of each fault is read for its message.
- Status: open

## 2026-12-28: The limit on the whole was tested only where a handoff is given

- What went wrong: a resumed session, and one with no handoff yet, put the notes behind their line with no look at `injectChars`. The Codex copy printed 3,659 characters at a limit of 2,000. The docs said that the whole stays inside it.
- Why: those ways out of `buildInjection` (one with no handoff, two for a resumed session) stand before the part that fits. All sweeps gave it a handoff and source startup or compact.
- Rule going forward: for a promise about a function's result, each `return` in it is listed, and the sweep prints how many cases ended at each.
- Status: open

## 2026-12-27: A comparison at round path lengths missed a loss between them

- What went wrong: at `injectChars` near 2,000 the step to 140 took the launcher's path out of a note that main kept at 150 characters, in the Codex copy at launcher paths of 81 to 87 characters. The comparisons with main had run at paths of 80, 120, 170 and 250 characters, and the notes said that no path was lost only here. A reviewer found it on random lengths.
- Why: the lengths were round numbers. What decides is where a path ends against each fixed cut (150 and 140), and that window is ten characters wide.
- Rule going forward: for each fixed length in the code, a comparison runs at each input length that puts the item's end within that window, one by one, and the figure it gives names the lengths it ran at.
- Status: open

## 2026-12-27: A merged tree's check ran on a copy without dev/

- What went wrong: `--sums --quick` for the merge of main passed in a clone that `git archive` had filled. `dev/`, `CLAUDE.md`, `PLAYBOOK.md`, `REVIEW.md` and this file were still the branch's own. The script printed "same tree" only when the trees matched, and that line was missing from its output; the run went on all the same.
- Why: `export-ignore` leaves those files out of an archive (the lesson of 2026-11-23, a second time). The compare of the two trees only printed, it did not stop the script.
- Rule going forward: a tree to check is made with `git checkout` of its commit, and a compare that a run depends on ends the script when it fails.
- Status: open

## 2026-12-27: A fix for a cut note shortened that note where nothing had to give way

- What went wrong: at launcher paths near 950 characters the note about a shared folder lost its "don't run it yourself" to the 1,200-character limit on each note. The fix used the short form for any note over that limit. That limit is applied before anything is measured, so the Codex and Antigravity notes that name the launcher went short from a path of 413 characters on, also with thousands of characters free, where main showed them whole. The next review found it.
- Why: the fix was compared with main for stops lost and texts over the limit, and not for how much of each note is shown when there is room.
- A second fault of the same day in the same place: two written short forms were up to 19 characters longer than the cut they took the place of, so a small handoff that had fit beside them was cut.
- Rule going forward: a comparison of two versions of a text that has to fit counts what each part shows, with room and without, and not only what is lost. A text written in place of a cut is measured against that cut's length.
- Status: open

## 2026-12-27: A planted fault landed in the clone another run was using

- What went wrong: a run of the Q101 tests at every temp folder length showed 23 failures in one of its three clones. A script that plants faults had been started in that clone meanwhile, and left its last fault there. The failures were that fault being caught, and those 23 lengths had not been tested at all.
- Why: both scripts had the clone's name written into them, and nothing in either looked whether the other was running.
- Rule going forward: a script that changes a clone takes it for itself first (`mkdir <clone>.busy`, removed at its end) and stops when it is taken. A failure that shows in one clone only starts with a comparison of that clone's files with the ones under test.
- Status: open

## 2026-12-27: A small file stood in for a large one that had one line more

- What went wrong: a new test looks for the budget where a search needs many tries. Looking with the handoff of 200,000 characters took 27 seconds, so a small one with the same headings was used to find it. The test then failed with the right code and with the planted fault: the large one was over `handoffChars`, so its text had a line about that which the small one's didn't, and the budget was another one.
- Why: the two were compared by what the test needs (their headings) and not by the text the code makes from them.
- Rule going forward: when a cheap input finds a value for a costly one, print the value for both once and compare, before the test relies on it.
- Status: open

## 2026-12-27: A test took its expected values from the code's own other answers

- What went wrong: a test named "a cut shows as much of the handoff as fits" passed while a cut left up to 922 characters empty beside a long line. It compared each cut with the cuts seen at other budgets. The code never showed that place at any budget, so nothing in the test could name it. The regression reviewer found it with a search over each place.
- Why: comparing the code with itself was easy to write, and the planted faults it caught were all of the kind that shows at some budgets.
- Rule going forward: a test that says "as much as fits" or "the best" works the expected value out from the input, or tries each place. Comparing the code's answers with each other only shows that they agree.
- Status: open

## 2026-12-27: The comparison looked for four of the five stops, at budgets too far apart

- What went wrong: a comparison with main said that no stop sentence was lost over 14,400 cases. The security reviewer found one that was: the note about a Node program in the session's folder lost its "never run it". The script's list of stops did not have that one. With it added, and 14 budgets in place of 5, the same version lost it in 510 of 40,320 cases, and lost the launcher's path in 45.
- Why: the list of stops was written from the notes over 300 characters, the ones the change was about. The budgets were round numbers, and a reviewer measured the range where main keeps the stop at 14 to 19 characters wide.
- Rule going forward: a list of what has to survive is made from each place that writes such a text (here each `notes.push`), and the script counts them. Before a sweep's result is written down as "none", its steps are compared with the narrowest range a boundary can make.
- Status: open

## 2026-12-26: One letter in a folder name looked like a difference between two versions

- What went wrong: a random comparison said that one form of a fix shows more of the handoff in 1,527 of 53,652 inputs. The forms gave the same text in each input once their folders had names of the same length. The Codex and Antigravity copies print their install path, and `any` is one letter shorter than `grow`.
- A second time the same day: a folder named `grow2` beside names of four letters gave false differences in the same two copies.
- Why: the first time the names were made equal and nothing in the script held them to it.
- Rule going forward: a script that compares versions of code that prints a path checks that their folders have paths of the same length, and stops when they don't.
- Seen twice, so it is due as a step in `PLAYBOOK.md` "Testing", in a PR of its own.
- Status: open

## 2026-12-26: A limit on the tries counted each search and not the start

- What went wrong: the search for the last place that fits had a limit on its tries, by the size of the handoff. A later change let it run up to three times in one start, each with the full limit, and a handoff of 3 MB was read up to 22 times where main reads it 12 times. The security reviewer counted it.
- Why: the limit stood inside the function, and the change that added calls was read for its results only. The lesson of 2026-11-09 ("Limits on three counts missed their product") says to bound the work where it is done.
- Rule going forward: when a function with a limit gets a further call, the work of a whole run is counted again beside main's, at a small size, at the size where the limit bites and far above it. The limit stands where the run starts.
- Status: open

## 2026-12-26: A fault this change brought in was put on the deferred list

- What went wrong: a cut handoff could show up to 655 characters less than on main (Q101-manyheadings). It was CONFIRMED, new on the branch, and it went on the list for the next version with the reason that one more try at the cut didn't take all cases away. It was taken back and fixed before the push.
- Why: the one more try was aimed at the symptom. The cause is that the cut takes off a length the cut note no longer has at the new place, so it ends short of what fits. Looking for the last place that fits, from the top down, took about 15 lines and ended each case found, and the room that the last step makes went to the handoff with the same lines.
- Rule going forward: a fault that the change itself brings in is not deferred. The list is for faults that the parent commit has too. If a first fix leaves cases over, the cause is written down before the item is.
- Status: open

## 2026-12-26: A check loosened for one known case also let a different fault pass

- What went wrong: a new test failed with a long TMPDIR, and I put the cases that end at the last step in a count of their own, with no check on them. The reviewer planted a fault that is not the known one (a 450-character handoff that fits was shown as 0 characters), and it ended in that count and passed. My mutation list had run in `/tmp` only, where that fault could not show at all, and its results for a first cut that is too long were wrong for longer paths.
- Why: I took the assertion out without asking why it failed there. It failed because the last step shortens one more line than the check counted. With that line counted the assertion holds in each of those cases.
- The same day the next review planted three faults that cut the notes to 150 characters where that was not needed, and the corrected check passed them: it looked at how much of the handoff was shown and not at whether the step was needed at all. An assertion for that is in the test now.
- Rule going forward: a check that fails in a known case is first made to count what that case does. A case goes out of a check only after a planted fault of another kind in the same case is still caught. Where the text under test holds a path, the mutation list also runs with a TMPDIR of about 50 and about 120 characters, or the test sets the path's length itself.
- Status: open

## 2026-12-26: A second pass over the same text could undo what the first had won

- What went wrong: a fix from the regression review fits the handoff a second time once a line under it was left out. In some texts that second fit ended at the 300-character floor and still over the limit, and the step after it then showed less of the handoff (167 characters) than before the fix (234). The security reviewer of the next round found it. The first two versions of its test never reached the fault: one used another session's snapshot, which is not shown, and counted the cut note as part of the handoff.
- Why: the second pass was taken to be at least as good as the first, since it has more room. A cut that goes back to a line's end does not promise that.
- Then the first fix kept the old result beside the new one and took the better. It worked, and it was eight lines around the symptom. The cause was one character: the loop stopped at exactly 300 (`> 300`) while still over the limit, on main too. With `>= 300` the eight lines and the guard before them could go. That showed only once three findings of two reviewers were read side by side.
- Rule going forward: before a fix compares two results and keeps the better, the reason the worse one can happen is found and removed. The test of a cut sweeps the place of a line's end by one character around each fixed number in the code.
- Status: open

## 2026-12-26: Notes shortened first lost their "don't run it yourself" at the default budget

- What went wrong: the first Q101 commit moved the notes' short form ahead of the handoff's cut and used the short form that was there, the first 300 characters. Three of the hook's notes say what not to run after that, so a handoff of about 7,400 characters was enough to lose it. The security and the regression reviewer both found it.
- Why: the short form had been reached only when almost nothing of the handoff was left, so nobody had read what each note keeps in it. The change made it common, and the notes tried were made of filler words.
- Rule going forward: when a change makes a cut or shortened text reachable more often, each real text that can be cut there is printed in its cut form and read for what it no longer says, before the first commit.
- Status: open

## 2026-12-26: A fixed reserve covered two things besides the one it was removed for

- What went wrong: with the 1,100 characters gone, four tries at the cut were no longer enough among many headings (a line under the handoff was left out with thousands of characters of it still shown), and with long lines a note was shortened though the cut fell where it had before. The regression reviewer found both.
- Why: the reserve also held room for the longest cut note and for the end of a long line. Its removal was tested with lines of 70 characters and one heading.
- Rule going forward: before a fixed margin is removed, each thing that ever used it is listed, and the inputs that use it most (many headings, lines of 1,000 characters) are run on the old and the new code.
- Status: open

## 2026-12-26: A new test for a reviewer's finding passed on the faulty code

- What went wrong: the test for the cut among many headings swept the length of the first line and still passed on 9b5afe3. The fill after that line brought the headings back to the same place each time, so the sweep moved nothing.
- Why: the swept value was not the one the fault depends on, and nothing in the test printed where the headings start.
- Rule going forward: `PLAYBOOK.md` "Testing" step 8 caught it (the new test is run on the faulty commit first). In a sweep, the value the fault depends on is the loop's own variable.
- Status: open

## 2026-12-26: An existing test broke with the fix and was found only by the full handoff-checks run

- What went wrong: the Q101 fix was written, mutated, probed in a host and documented before `--sums --quick` showed that `commits since the handoff: no hint names a git command, full or short` fails with it. Its set-up counts on the old order, in which the commit list is dropped while two long notes are still whole.
- Why: only the new tests were in the `--only` pattern. `PLAYBOOK.md` "Planning a change" step 5 says to grep the tests that call the function and put their names in the pattern from the first run on; 9 lines of the file on d83140a call `buildInjection`, this test's among them.
- Rule going forward: before the first run of a change to a function, the names of the tests that call it are listed with a grep and run with the new tests. For a change to a text a hook prints, the tests are searched for that text's words too: a test that starts the hook as a process names no function.
- A second time the same day: a note's new short form said "Never run the trailmark.js or memory.js of the other copy", and `session start: a huge handoff plus the copies note still fits the size cap` in `copies.test.js` reads "Never run their trailmark.js". That test starts the hook as a process, so a grep for `buildInjection` does not find it; a grep for the note's words does.
- Seen twice, so it is due as an addition to `PLAYBOOK.md` "Planning a change" step 5, in a PR of its own ("The lessons check" step 7). It was first written into this branch's change, and taken out before the push.
- Status: open

## 2026-12-26: A wildcard pathspec showed an empty diff after a real change

- What went wrong: `git diff -- 'plugins/*/scripts'` printed nothing after `store.js` had changed in the three copies. The same pathspec had been used just before as the check that the scripts were unchanged for the run on the parent, so that check had read nothing. `git status --short` beside it is what showed that only the test files had changed.
- Why: with a wildcard in it, git (2.43.0) matches the pathspec against whole file paths, so `plugins/*/scripts` names no file: 0 files, where `plugins/*/scripts/*` gave 3 and `plugins/trailmark/scripts` gave 1. A folder's name stands for the files under it only when it is written out.
- Rule going forward: a check that something did not change names the folders in full, or uses `git status --short`, and prints how many files it looked at (`PLAYBOOK.md` "Writing" step 21).
- Status: open

## 2026-12-26: Code and test edits went in through a script, and rule names were cited from memory

- What went wrong: the Q101 change to two of the three `store.js`, and later one assertion's bound in a new test, went in through a script of old/new pairs, where `PLAYBOOK.md` "Writing" step 20 wants the Edit or Write tool. One `Lessons checked:` line named rules that don't exist. The diffs were read afterwards and held only the intended lines.
- Why: the script felt like the wording-pairs script of "Writing" step 4, which is for docs. After a compaction the session went on from its summary without reading the playbook again.
- Rule going forward: after a compaction, `bash dev/lessons.sh` and the playbook's checklists are read before the next edit or test run, as step 1 of the lessons check says, and a `Lessons checked:` line names only what was read there.
- A second time (2026-12-28): in the first independent review of PR #220 nearly all code and test edits went in through scripts of old/new pairs, where each old text had to occur once. The final diff was read by five reviewers. The step was read at the start of that session and not again after its compaction.
- Status: open

## 2026-12-26: A probe reported texts over the budget from facts that can't occur together

- What went wrong: a compare of the old and new `buildInjection` found 288 texts over `injectChars`. Each paired a handoff with no HEAD and a list of commits since that HEAD, which the launcher never hands over together (`sinceHandoff` returns null without a HEAD).
- Why: the probe took every mix of its lists, with no check of which mixes the callers can make.
- Rule going forward: before a probe's finding is written down as a fault, each input of the case is traced to the caller that makes it, and a mix no caller makes is taken out or named as such.
- Status: open

## 2026-12-26: A new gate test passed in the release check and would have failed in CI's gate step

- What went wrong: the first version of the test of `dev/release-check.sh`'s new WARN (Q290) passed with `--only dev/review-gate.test.js` on two Node versions. In the gate step's own command it failed: "7 failed of 11" where it expects 1 of 5. The docs reviewer found it before the push. The gate step does not fail its job, so CI would have stayed green.
- Why: the gate step runs `.github/run-tests.sh` in enforce mode, which exports `TRAILMARK_TEST_COUNTS` as a relative path. The test starts a `node --test` in a scratch repo and passed its own environment on, so each inner file tried to write its count into a folder that is not there.
- Rule going forward: a test that starts `node --test`, or a script that does, removes `NODE_TEST_CONTEXT` and every `TRAILMARK_TEST_*` variable it does not set itself. A new test in `dev/review-gate.test.js` runs with `--only dev/review-gate.test.js` as `CLAUDE.md` says. Before the push it is also tried once under the gate step's settings: `TRAILMARK_TEST_LIMIT_MS=240000 TRAILMARK_TEST_LIMITS=enforce bash .github/run-tests.sh tap-gate.txt dev/review-gate.test.js`, from the top of a scratch clone, with `TMPDIR`, `TEMP` and `TMP` set to a folder the session made for it, and clone and folder removed after. The tap file is a bare name, as in CI: with a full path there, `TRAILMARK_TEST_COUNTS` is a full path too, and this fault does not show. The script sets no temp folder of its own, so without that a failed test's folders land in the system temp folder. This does not loosen the rule against a plain `node --test`.
- Status: open

## 2026-12-26: "Nothing is lost in an after() hook" was written from one shape

- What went wrong: a comment of `.github/test-ended.js` and the Q290 notes said that a test file which exits in an `after()` hook has lost no result. With an exit at once in that hook, right after a quick failed test, the failure was lost, and `--only '<pattern>'` said PASS (`--only <file>` said "no test ran"). The second review found it; the first review's example, which the sentence was built on, waited 300 ms before the exit.
- Why: the wait was dropped when the example became a general sentence, and the shape without it was not run, though the new test already held it (with a passing test, so nothing showed).
- Rule going forward: a reviewer's example is taken over with every condition it states. Before a sentence says that a loss can't happen in some case, that case runs with a failed test in it, with and without each wait (`PLAYBOOK.md` "Writing code and docs" step 12 asks for the neighbor shapes).
- Status: open

## 2026-12-26: A test expected the order a shell glob lists files in

- What went wrong: the Q290 test compared the files a WARN names with a list in a fixed order. With `LC_ALL=en_US.UTF-8` the script's glob lists `way-afterfail.test.js` before `way-after.test.js`, and the test failed. The third review found it. A first try to reproduce it here showed nothing, because the container has no such locale: it was built into a scratch folder with `localedef` and named in `LOCPATH`.
- Why: bash sorts a glob by the locale's rules, and every run until then had a C locale.
- Rule going forward: a test that compares a list whose order comes from a glob, `ls` or `sort` sorts both sides, or runs the script with `LC_ALL=C`. Before a run "under a locale" counts, `locale -a` lists it, or a control shows that the order changes.
- Status: open

## 2026-12-26: `--sums` on Linux rewrote every line of `SHA256SUMS`

- What went wrong: `dev/release-check.sh --sums` in a Linux session changed all 188 old lines, where two files had changed. Seen in `git diff --cached --stat` before the commit.
- Why: `sha256sum` there puts two spaces before the name, and the committed file, made in Git Bash on Windows, has a space and a `*`. Both forms verify, so no check says a word.
- Rule going forward: after `--sums` on Linux or macOS, put the ` *` back (`sed 's|^\([0-9a-f]\{64\}\)  \./|\1 *./|'`), and read `git diff --stat -- SHA256SUMS` against the files changed before staging it.
- Status: open

## 2026-12-26: A new test's first runs went through a plain `node --test`

- What went wrong: the first four runs of the Q290 test for `dev/release-check.sh` used `node --test --test-name-pattern`, which `CLAUDE.md` "Checking a change" and `PLAYBOOK.md` "Do not attempt" rule out. Nothing was left behind (the temp folder was set by hand and was empty after), and the runs were made again with `--only`.
- Why: `--only <file>` runs the whole gate file and `--only '<pattern>'` does not read `dev/`, so one gate test alone has no `--only` form, and the short way was taken without saying so.
- Rule going forward: one test of `dev/review-gate.test.js` runs with `--only dev/review-gate.test.js` (about 20 s on Linux), or is copied with the lines it needs into a file of a scratch clone and run there with `--only <that file>`.
- Status: open

## 2026-12-25: CI passed runs whose test results never arrived (Q290)

- What went wrong: `dev/review-gate.test.js` has 131 tests, and CI's gate step counted 104, 117 and 126 on three heads of PR #207, each with 0 failed. Nothing compared the count with the file.
- Why: a test file's results reach `node --test` through a pipe, which Node writes to asynchronously on Linux and macOS, and `--test-force-exit` ends the process with some still queued. `node --test` counts only what arrives. A test that calls `process.exit(0)` loses the results not yet written, which is all of them when the tests before it are quick and synchronous: `node --test` then passes the file, a failed test included. With a test that waits 200 ms between the failed one and the exit, the failure was reported, and only the two results after it were lost (CONFIRMED on Windows, Node 26.15.1).
- Rule going forward: a check that sums up results also says how many it expected, from a source that does not pass through the channel that can lose them. A script that prints to a pipe sets `process.exitCode` and returns; `process.exit()` right after a print can cut it (`.github/test-limits-check.js` printed its results and ended with such a call until this change; it still makes one after the line that says it was started from the wrong folder).

- Status: open

## 2026-12-16: Q227 cited line numbers without re-reading the line, twice in one session

- What went wrong: On 2026-12-07, the Q227 session (branch `claude/q227-cli-lens`, transcript `100bc65f-24de-44ec-bf4d-73ea1749f948.jsonl`) wrote wrong line numbers into `dev/release-state.md` twice. First (record 357): `trailmark.cmd` line 59 at 79f9c07 as the line that starts `tools/trailmark-cli.js`; the docs review of round 1 marked it WRONG (record 599): line 59 only sets `TM_CLI`, and line 128 starts node. Second (record 887): `install.ps1` lines 133 and 237 at d776e81 (the branch's base, the copy Q227 read, record 1131; its `install.ps1` is the same blob as cbe36a5's, the last commit to change the file before it) as running `tools/install-check.js` and line 502 as running the watchdog installer; the docs review of round 2 marked both WRONG (record 1077): 133 only sets `$checkJs`, 237 is a `Fail` message, 502 sets `$ps51`, and the runs are lines 139, 372 and 503. Both were corrected where they went: in the notes (the first after the session confirmed it in record 616, recorded in the "Docs WRONG" sentence of the Q227 section's "Review round 1" bullet; the second in record 1104), and for the second also in a message to the Supervisor (record 1131). The session's closing message (record 1942) deferred this entry until after PR B, to avoid a merge conflict in this file.
- Why: The first number came from `git show feat/trailmark-cli:$f | grep -n "trailmark-cli\|permission\|exec "` over both launchers (record 262, output in record 263). In `trailmark` it found the run lines through `exec `, but `trailmark.cmd` starts node with no `exec`, so there it found only lines that name the file (`59:set "TM_CLI=%~dp0tools\trailmark-cli.js"`), not the line that runs it (`"%TM_NODE%" "%TM_CLI%" %*`). INFERRED for the second, which has the same shape: at d776e81, lines 133 and 237 name `install-check.js` and do not run it. The round 2 reviewer called both "a citation copied without re-reading the line" (record 1077).
- Same family as: 2026-12-06, "Round 7 Docs review (`116eb96`) caught stale `fencedOwners` prose, fenced `Updated:` scope, and compaction-summary line numbers in `dev/release-state.md`" (re-read every `commit:file:line` with `git show <commit>:<file>`), and `PLAYBOOK.md` "Committing" step 3.
- Rule going forward: the 2026-12-06 entry's rule and `PLAYBOOK.md` "Committing" step 3 hold, plus one addition: a line cited for what it does ("starts node", "runs X") is found by searching for that action at the commit named, and read there before its number is written; a search for the file's name finds only where the file is named.
- Status: open

## 2026-12-13: Un-realpathed `os.tmpdir()` base in an `fs.lstatSync` path-equality stub missed `localPath`'s `/var -> /private/var` hop on macOS

- What went wrong: On PR #199 head `2e602ba` (run `49187767816`), all three `ubuntu-latest` jobs and `windows-latest, Node 26` passed, while all three `macos-latest` jobs (`Node 22`, `24` and `26`) failed `[PR1-audit] Finding #2` Case D at `plugins/trailmark-antigravity/tests/antigravity-hooks.test.js:1092` (`expected 0 lstatSync calls strictly below netLinkHome`).
- Why: `makeTempRepo()` (`antigravity-hooks.test.js:78`) returned raw `fs.mkdtempSync(path.join(os.tmpdir(), ...))` (`/var/folders/...` on macOS, unlike `codex.test.js`'s `realTemp`), so `localPath('/var/folders/.../net-link-home/.gemini')` followed macOS's `/var -> private/var` symlink first and called `fs.lstatSync('/private/var/folders/.../net-link-home')`, which missed `patchedNetLstat`'s `path.resolve(target) === netLinkHome` (`/var/folders/...`) check and fell through to `fs.lstatSync('/var/folders/.../net-link-home/.gemini')`.
- Rule going forward: Whenever an `fs` stub matches a simulated link or target path by lexical `path.resolve` equality against `localPath` (or any top-down symlink walker), anchor the test path under `fs.realpathSync.native(...)` first (and exercise a symlinked ancestor prefix in the stub) so OS-level temp-directory symlinks such as macOS `/var -> /private/var` do not shift the walked prefix away from the stub's key.
- Status: open

## 2026-12-13: Wrapping Codex `trailmark.js` main dispatch in `if (require.main === module)` disabled `hooks.json` `node -e` hooks

- What went wrong: On `fix/pre-release-audit-pr1` commit `3b3c649`, isolated Round 3 Security review reproduced that wrapping `plugins/trailmark-codex/scripts/trailmark.js`'s top-level CLI and hook dispatch in `if (require.main === module)` (mirroring `plugins/trailmark-antigravity/scripts/trailmark.js`) caused every `plugins/trailmark-codex/hooks/hooks.json` command to exit `0` with empty stdout without running `hookMode(...)`.
- Why: Unlike Antigravity (`hooks.json` runs `node ./scripts/trailmark.js ...`, where `require.main === module` is `true`), Codex `hooks.json` runs `node -e "...; process.argv[1]=p.join(r,'scripts','trailmark.js'); require(process.argv[1])" trailmark --hook <name>`, where `require.main` is `undefined`; and `codex.test.js`'s `sh` wrapper test skips on Windows when `sh` is absent from `PATH` and lay outside `--only "PR1-audit"`.
- Rule going forward: Keep `plugins/trailmark-codex/scripts/trailmark.js` unconditional at top level (never guard it on `require.main === module` or `require()` it in-process from unit tests), and exercise `hooks.json`'s inline `node -e` bootstrap directly via `process.execPath` (`['-e', ...]`) in tests so Windows runs without `sh` in `PATH` verify it too.
- Status: open

## 2026-12-12: Using `S.inside(encRoot, realRec)` and non-git liveness exemptions in `checkMcpRecordedRoot` bypassed recorded-root ownership for external linked-worktree subfolders and live non-git folders

- What went wrong: On PR #195 head `2a4c5fd`, `auto-review` Round 3 (`security-1`, `PullComment id=4901589524`) reproduced that when repository A initialized its memory folder from a subdirectory inside an external linked git worktree (`../wt-a/sub`, outside main checkout `.../team-secret`), `checkMcpRecordedRoot` (`2a4c5fd:plugins/trailmark/scripts/trailmark.js:1154`, `2a4c5fd:plugins/trailmark-codex/scripts/trailmark.js:1472`, `2a4c5fd:plugins/trailmark-antigravity/scripts/trailmark.js:1072`) evaluated `!S.inside(path.resolve(encRoot), realRec)` as `true` and accepted the mismatch, letting a colliding repository B (`.../team/secret`) open repository A's memory folder; in addition, `2a4c5fd` returned `true` when `realRec` was a live non-git folder (`!encRoot`) or a non-directory plain file (`!recSt.isDirectory()` at `2a4c5fd:plugins/trailmark/scripts/trailmark.js:1138`, `2a4c5fd:plugins/trailmark-codex/scripts/trailmark.js:1456`, `2a4c5fd:plugins/trailmark-antigravity/scripts/trailmark.js:1056`).
- Why: A linked git worktree normally resides outside the main checkout (`encRoot`), so a subdirectory inside that worktree has no `.git` entry of its own (`hasRecGit === false`), resolves `localRepoRoot(realRec)` to `encRoot` through the worktree's `.git` pointer, and sits outside `encRoot` lexically (`S.inside(encRoot, realRec) === false`); meanwhile, carrying `SessionStart`'s soft `.git`-existence exemption into a fail-closed headless check allowed existing non-git folders and plain files at the recorded path to pass as moved repositories.
- Rule going forward: Never test whether a path belongs to a git repository with `S.inside(repoRoot, folder)` when linked worktrees are supported (call `verifyMcpTargetBelongsToRoot(folder, repoRoot)` so subdirectories of external linked worktrees walk to `wtTop` and verify the bidirectional `<repoRoot>/.git/worktrees/<id>/gitdir` back-pointer); and in fail-closed recorded-root checks (`Option B`), walk the recorded path across up to 39 local link hops first (`walkMcpLocal`, rejecting network targets and chains or loops of 40 or more link hops) and allow a mismatch only when `lstatSync` on that link-resolved local target path fails with `ENOENT` or `ENOTDIR` (including a dangling local link whose target is gone), refusing any existing directory or non-directory entry on disk that does not match or normalize to the target folder or repository.
- Status: open

## 2026-12-12: Running `dev/release-check.sh --sums` with an unmerged (`UU`) file in the index wrote three duplicate lines into `SHA256SUMS`

- What went wrong: During `git merge --no-commit --no-ff origin/main`, `README.md` was resolved in the working tree and `dev/release-check.sh --sums --quick` was run before `git add README.md`. `release-check.sh` reported `PASS  SHA256SUMS matches the files (and lists them all)`, yet `git diff origin/main -- SHA256SUMS` showed three identical `*./README.md` lines.
- Why: While a file remains unmerged (`UU`) in the git index, `git ls-files` outputs its path three times (once for each merge stage 1, 2 and 3). Because `dev/release-check.sh` uses `sums_list` (which wraps `git ls-files` without `-u` deduplication) both to generate `SHA256SUMS` and to compare `$(sums_list | wc -l) = $(wc -l < SHA256SUMS)`, both counts include the two extra stage lines until `git add` collapses the index stages, at which point `SHA256SUMS` becomes two lines too long and fails CI.
- Rule going forward: Always `git add` every resolved file (`git status --short` must show zero `U` status letters) before running `dev/release-check.sh --sums` or `--sums --quick`, and inspect `git diff origin/main -- SHA256SUMS` afterward to verify that only the branch's shipped files changed.
- Status: open

## 2026-12-09: Headless `trailmark.js --mcp` resolved memory folders without single-descriptor `repoRoot` verification and bidirectional worktree binding

- What went wrong: On PR #195 head `c2367e4`, Codex Security Review (`discussion_r4865590739`) reproduced that registering `trailmark.js --mcp` for a repository whose path normalizes to the same Claude Code project slug as an initialized repository (`.../team-secret` vs `.../team/secret`) accepted the shared memory folder and served the first repository's `handoff.md` and `archive/` over stdio; and Isolated Round 4 reviews (`197c0642` Security, `d0917e9b` Regression, `11186fb5` Docs) on the initial `rootSeen` fix (`ee76855`) caught three neighbor gaps: (1) an unrelated folder with a spoofed `.git` pointer (`gitdir: ../team-secret/.git`) or `core.worktree` redirect made `repoRoot(realTarget)` return `team-secret`; (2) reading `.jbmem-state.json` once with `S.readPlain` and again inside `rootSeen` (`S.readState` -> `readText`) lacked `S.retryWin` on the first read and failed open on any second-read error, and `rootSeen` treated `EACCES`/`EPERM` on `<repoRoot>/.git` as `exists: false`; and (3) initializing under `autoMemoryDirectory` or `CLAUDE_CODE_PROJECT_DIR_NAME` from a linked worktree or subdirectory stored that checkout path in `state.repoRoot`, which mismatched `repoRoot(realTarget)` until normalized.
- Why: `findMemoryDir` (`c2367e4:plugins/trailmark/scripts/lib/paths.js:239-242`, `c2367e4:plugins/trailmark-codex/scripts/lib/paths.js:239-242`, `c2367e4:plugins/trailmark-antigravity/scripts/lib/paths.js:235-238`, with `candidateKeys` at `c2367e4:plugins/*/scripts/lib/paths.js:62-67`) resolves existing `~/.claude/projects/<key>/memory` folders by normalized slug (`root.replace(/[^a-zA-Z0-9]/g, '-')`), relying on `SessionStart` (`rootSeen` + `store.checkRepoRoot`, which checks `.git` liveness) and `memory.js dir` (which warns on plain-text `repoRoot` mismatches without checking liveness) to surface collisions interactively; a headless MCP server runs no `SessionStart` banner, and helpers built for soft `SessionStart` warnings (`S.readState`, `rootSeen`, `repoRoot`) favor availability over fail-closed target ownership.
- Rule going forward: Any headless or non-interactive entry point that resolves a repository memory folder through `findMemoryDir` must verify the target folder genuinely belongs to `repoRoot(realTarget)` (the root itself, a subdirectory with no intervening `.git`, or a linked worktree registered back under `<root>/.git/worktrees/<id>/gitdir`), read `.jbmem-state.json` (when present) once through a single `store.retryWin` open descriptor (`O_NOFOLLOW`, `<= 4 MiB`, `nlink === 1`, omitted/empty or `< 4,096`-char absolute `repoRoot`), normalize existing recorded linked worktrees and subdirectories (including subfolders of linked worktrees outside the main checkout) to their verified git root, and fail closed with fixed stderr text when a non-empty recorded `repoRoot` is or links to a network path, reaches chains or loops of 40 or more link hops, cannot be inspected (`EACCES`/`EPERM`/`ENAMETOOLONG`), or resolves via `walkMcpLocal` (up to 39 local link hops) to any existing directory or non-directory entry on disk that does not match or normalize to the target folder or repository (allowing a recorded-path mismatch only when that link-resolved local target path no longer exists with `ENOENT` or `ENOTDIR`, including a dangling local link whose target is gone).
- Status: open

## 2026-12-09: Length-sorting `expectedReads` in a `JBMEM_SHOW_GRANTS` test hid behind Windows and macOS temp-folder lengths and failed on Linux `/tmp`

- What went wrong: On PR #195 head `07044cd`, `macos-latest` and `windows-latest` passed while `ubuntu-latest` (Node 22, 24 and 26, run `48418403235`) failed Test 5 (`07044cd:plugins/*/tests/handoff-checks.test.js:17484`) in `trailmark-codex` and `trailmark-antigravity` at `trailmark grants: read=...`.
- Why: `permissionFlags` (`07044cd:plugins/trailmark/scripts/trailmark.js:206`, `07044cd:plugins/trailmark-codex/scripts/trailmark.js:207`, `07044cd:plugins/trailmark-antigravity/scripts/trailmark.js:128`) sorts a `reads.slice()` copy by path length when building `--allow-fs-read` CLI flags, leaving `reads` itself in fixed `[PLUGIN_ROOT, loc.dir]` order for `JBMEM_SHOW_GRANTS=1` (`07044cd:plugins/trailmark/scripts/trailmark.js:252, 1092`, `07044cd:plugins/trailmark-codex/scripts/trailmark.js:253, 1410`, `07044cd:plugins/trailmark-antigravity/scripts/trailmark.js:165, 1005`). Test 5 (`07044cd:plugins/*/tests/handoff-checks.test.js:17530-17533`) copied `.sort((a, b) => a.length - b.length)` into `expectedReads`, which happened to match `[ROOT, s.memdir]` whenever the temp memory path was longer than `ROOT` (Windows, macOS `/private/var/folders/...` and Ubuntu `plugins/trailmark` at 55 chars vs 60 chars) and reversed `expectedReads` on Ubuntu for `plugins/trailmark-codex` (61 chars) and `plugins/trailmark-antigravity` (67 chars).
- Rule going forward: Never sort expected `JBMEM_SHOW_GRANTS` `read=` lists by string length (`trailmark.js` prints `reads` in declaration order while `permissionFlags` sorts a shallow copy); whenever a test compares two filesystem paths whose relative length depends on `os.tmpdir()` vs the checkout path, test both `pathA.length > pathB.length` and `pathA.length < pathB.length` explicitly.
- Status: open

## 2026-12-09: Tracking open numeric descriptors in a test `Set` without hooking `fs.closeSync` misattributed bytes from a recycled `fd`

- What went wrong: On `--only '\(P1-2\)'` run `20261209-161037-25975` (`15/18` pass), Test 5's `parked/oversize.md` check failed at `in-window tm_timeline rejects oversize file at fstatSync before reading bytes` with `302 !== 0`.
- Why: `readSingleLink` opened `parked/oversize.md` (`oversizeFds.add(fd)`), rejected it at `fstatSync` with 0 bytes read, and closed `fd` in `finally`; when `tm_timeline` next opened `notes/<today>.md` (`302` bytes), the OS recycled the same numeric `fd`, which was still in `oversizeFds` because `fs.closeSync` was not wrapped.
- Rule going forward: Any test spy that records numeric file descriptors from `fs.openSync` in a `Set` must also wrap `fs.closeSync` (and restore it in `finally`) to remove closed descriptors immediately before the OS recycles the descriptor number.
- Status: open

## 2026-12-09: Reusing `store.listDir` and `store.topicFiles` for an allowlist read oversized files before byte/link checks, and 1-copy mutations were masked by a 3-copy byte-identity test

- What went wrong: In P1-2 Round 1, `listAllowedFiles` and `toolTimeline` in `mcp-server.js` delegated directory enumeration to `store.listDir` and `store.topicFiles`: `store.listDir` read every `.md` file in full (`max = 0`, no `nlink > 1` check) to parse frontmatter before `readSingleLink` or date filtering ran, and `store.topicFiles` matched `RESERVED` and `incoming-*` case-sensitively. Separately, three behavioral mutants (`M08a`, `M08b`, `M11`) in an early mutation pass modified only 1 of the 3 `mcp-server.js` copies and were caught by Test 1's `Buffer.compare` byte-identity check (`1 failed of 6`) instead of their behavioral test.
- Why: Helpers written for trusted internal CLI listing (`listDir`, `topicFiles`) open file contents eagerly and assume exact canonical casing (`RESERVED` holds `MEMORY.md` and `MEMORY.md.prev`), whereas an MCP allowlist needs metadata-only (`readdirSync` + `lstatSync`) case-insensitive filtering; and mutating 1 copy of a file pinned for 3-copy byte identity lets `Buffer.compare` mask a surviving behavioral mutant.
- Rule going forward: Enumerate untrusted file allowlists with `readdirSync` and `lstatSync` metadata only (checking case-insensitive reserved names, byte caps, and `nlink` before reading any file bytes); and when running behavioral mutation tests on files pinned for multi-copy byte identity, apply each behavioral mutant across all copies and assert `1 failed of 1` on the targeted behavioral test.
- Status: open

## 2026-12-09: `ChildProcess` `'exit'` destroys `proc.stdin` asynchronously and precedes `ProcessWrap` `'close'`

- What went wrong: On the second `--only '\(P1-2\)'` run (`20261209-135409-10976`, `17/18` pass), the `orphanCheck` sub-case passed in `trailmark` and `trailmark-codex` (`6.4 s`) but timed out in `trailmark-antigravity` (`timed out waiting for MCP stdout line`), and two `handoff-checks.test.js` suites emitted `WARN ... open at exit: ProcessWrap`.
- Why: When `process.kill(proc.pid, 'SIGKILL')` kills the launcher, Node's `ChildProcess` `onexit` cleanup destroys `proc.stdin` asynchronously; if `stdin` closes before a post-kill `proc.stdin.write()` runs, the inherited child receives EOF immediately and closes `stdout`, leaving a `nextLine()` promise without a `stdout` `'close'` listener waiting on its timer. In addition, awaiting `proc.once('exit')` instead of `proc.once('close')` returns before libuv closes `stderr` and unrefs `ProcessWrap`.
- Rule going forward: In async `child_process.spawn` tests, wire `stdout.on('close')` to settle pending line readers immediately, close `proc.stdin.end()` after `SIGKILL` of a parent launcher rather than racing `proc.stdin.write()` against `ChildProcess` `onexit` teardown, and await `proc.once('close')` on every spawned child so inherited stdio handles (`stdout` and `stderr`) and `ProcessWrap` are fully closed before the test returns.
- Status: open

## 2026-12-09: First P1-2 `--only` run hit `notesKeepDays` written from memory, `tm_search` query echo matching the canary secret, and bare `--allow-fs-write=*` in `NODE_OPTIONS`

- What went wrong: On the first `--only '\(P1-2\)'` run (`20261209-135134-10722`, `9/18` pass), three test assertions failed across all three copies: (1) the `tm_timeline` missing-commit check matched `/pruned after 14 days/` instead of `DEFAULTS.notesKeepDays` (`90 days`); (2) the junction-link negative check passed `'TOP_SECRET_OUTSIDE_MEMORY_778899'` itself as `tm_search`'s `query`, so `query: "TOP_SECRET_OUTSIDE_MEMORY_778899" (0 matches)` echoed the query string and tripped `assert.doesNotMatch(stdout, /TOP_SECRET_OUTSIDE_MEMORY_778899/)`; and (3) `NODE_OPTIONS: '--allow-fs-write=*'` without `--permission` caused Node 26 `pre_execution.js` to abort the outer launcher with `ERR_MISSING_OPTION: --permission is required` before `cleanEnv()` ran.
- Why: `14 days` (the `.jbmem-state.json` session retention) was written from memory instead of reading `S.DEFAULTS.notesKeepDays`; `tm_search` prints the sanitized query header even on 0 matches; and Node parses `NODE_OPTIONS` for the outer launcher process before user JavaScript executes.
- Rule going forward: Read numeric config defaults from `S.DEFAULTS` rather than memory; in negative data-leak tests against search tools that echo the query string, search for a benign keyword stored alongside a distinct canary token and assert absence of the canary token; and when testing `cleanEnv()` stripping of `NODE_OPTIONS` permission flags on a launcher subprocess, include `--permission --allow-fs-read=* --allow-child-process` so the outer Node process starts cleanly while verifying the child still receives zero extra grants.
- Status: open

## 2026-12-09: Updating `README.md` without auditing `MANUAL.md` and sibling docs left Antigravity absent from main manual sections, and shortening `MANUAL.md` clauses altered `--uninstall` and `search` semantics

- What went wrong: Two documentation gaps surfaced on `docs/surface-recent-features`: (1) the initial pass updated `README.md`, `docs/hero-demo.svg` and `plugins/*/README.md` without auditing `MANUAL.md`, `docs/how-it-works.md`, `SECURITY.md` and `CONTRIBUTING.md`, leaving `MANUAL.md` sections 1 to 15 framed around Claude Code and Codex alone with Antigravity isolated in section 17; and (2) during the `MANUAL.md` rewrite, Round 1 docs review caught `collapseSearchWs` (`store.js:3385-3389, 3469`) collapsing control characters in matched lines to spaces before `visibleName` runs, `install.sh` / `install.ps1` exiting 0 (not 2) when Codex's `config.toml` is missing rather than unreadable, `SHRINK = 0.8` applying only in Claude Code (`agywatch.js` uses `FORGET_BELOW = 0.75`), `applyMarkDone` checking all live non-blank lines rather than list items alone, `trailmark-cli.js:753` checking `.trim() !== ''` on agent env vars, and `MAX_AFTER = 2` allowing post-compaction hand-back while at most two model calls have run.
- Why: Incremental feature PRs had appended host sections without harmonizing shared tables across `MANUAL.md`, `docs/how-it-works.md`, `SECURITY.md` and `CONTRIBUTING.md`, and rewriting dense paragraphs for readability paraphrased multi-stage conditions (`collapseSearchWs` -> `visibleName`, `missing` vs `! -r` / `$cfgUnread`) before re-checking every branch of the underlying functions.
- Rule going forward: Whenever syncing documentation for a host or feature set, audit every shipped Markdown file (`README.md`, `MANUAL.md`, `docs/how-it-works.md`, `SECURITY.md`, `CONTRIBUTING.md` and `plugins/*/README.md`) in the same pass, and verify every rewritten clause branch-by-branch against the full pipeline in the code before running `release-check.sh --sums --quick`.
- Status: open

## 2026-12-09: Shortening `--no-optional-locks` to `--no-locks` in an SVG diagram card produced an invalid git flag

- What went wrong: On PR #193 head `fbda93c`, `auto-review` (`docs-1`) flagged `Hardened git (--no-locks)` in `docs/architecture-flow.svg`, where `--no-optional-locks` had been shortened to fit three lines inside Node 1 (`SessionStart Hook`).
- Why: Git has `--no-optional-locks` (`plugins/*/scripts/lib/gitbin.js`), not `--no-locks`, so shortening a literal CLI option to save horizontal space turned a valid flag into a non-existent one.
- Rule going forward: Never abbreviate or rename literal CLI flags, subcommands or option names to fit an SVG card or table column; adjust line breaks, card height or surrounding prose instead, and verify every flag in changed docs and SVGs against the code.
- Status: open

## 2026-12-08: macOS BSD `readlink` omits its trailing newline on targets ending in `\n`, and copied Windows system tools trigger Defender ASR `C0033C00`

- What went wrong: On PR #190 head `c2dd6e0`, `ubuntu-latest` and `windows-latest` passed while all three `macos-latest` CI jobs failed `rNlNode` (`entry -> "sub\n"` walked to `sub/node`), and fails-on-parent `4f9b249` runs on Windows triggered Microsoft Defender ASR rule `C0033C00` ("Block use of copied or impersonated system tools", `Id=1121`) when `4f9b249:trailmark.cmd` executed a temp copy of `C:\Windows\System32\cmd.exe` under `fake-win-real\System32\cmd.exe`.
- Why: Unlike GNU `readlink`, BSD `/usr/bin/readlink` on macOS (`usr.bin/stat/stat.c`) suppresses its trailing `\n` when the symlink target already ends in `\n`, so calling bare `readlink` and stripping `${RAW%?}` truncated `"sub\n"` to `"sub"`; and Defender ASR rule `C0033C00` blocks both copied `%SystemRoot%\System32` binaries and PE `.exe` binaries placed at `*\System32\cmd.exe` outside `C:\Windows`.
- Rule going forward: Always invoke `readlink -n "<path>" 2>/dev/null && printf x` and strip only `${RAW%x}` (never strip a trailing `\n` from `readlink -n`); and never copy Windows system tools (`cmd.exe`, `powershell.exe`, `whoami.exe`, `hostname.exe`) or `node.exe` into temp folders in tests when a non-PE marker-writing stand-in file works.
- Status: open

## 2026-12-08: PR #190 class-wide audit and Rounds 14-15 caught non-`-FindNode` installer paths, eager `cd -P` before `readlink`, PowerShell `.ps1` `PATH` priority, `Join-Path` `PSDrive` probes, and POSIX `..` pre-collapse

- What went wrong: Auditing the full class across PR #190's 19 files and running Round 14-15 reviews (`d5f99a79`/`5977295a` security, `9914154d`/`949fb4ef` regression, `a75ec34f`/`10ee8f3d` docs) uncovered same-class and neighbor edge cases: (1) `install.ps1`'s main flow initially used `Get-Command`, `[IO.File]::Exists` and `Join-Path` (which probes PowerShell's `PSDrive` table before `QueryDosDeviceW`), omitted `.PS1` from `Resolve-TmCommand` and `$LASTEXITCODE` resets before `.ps1` shims, checked `$nodePath` inside `$here` after running `node`, and `trailmark.cmd` `%%~aA` rejected `l` on hydrated OneDrive `IO_REPARSE_TAG_CLOUD*` release files; (2) `install.sh` used `#!/usr/bin/env bash`, set `SELF_DIR=.` on slashless `$0`, built `SAFE_PRE_PATH` eagerly with `cd -P` before `readlink` (as did `./trailmark`), omitted `cwd` and `*:*` filtering on `NEWPATH`, treated `! -x` unsearchable parent folders as `missing`, and stripped trailing `\n` from `readlink`/`pwd -P`; and (3) `tools/trailmark-cli.js` trimmed/unquoted POSIX `PATH` entries, pre-collapsed POSIX `..` before `lstatSync`, and kept missing `PATH` subfolders on mapped network drives (`Z:\missing-bin`).
- Why: Fixing a review finding at the flagged function alone misses sibling entry points (`install.ps1` main flow vs `-FindNode`, `install.sh` vs `trailmark`, `trailmark-cli.js` startup vs `resolveTargetRepo`); `cd -P` traverses kernel symlinks unless prefix segments are checked with `[ -L ]` + `readlink` first; PowerShell `Join-Path` and command discovery add `PSDrive` and `.ps1` rules absent in Win32 `CreateProcess`; `cmd.exe` `%%~aA` reports `l` for OneDrive cloud tags; and POSIX `[ -e ]` returns false on `EACCES` under an unsearchable parent directory.
- Rule going forward: For every review finding, audit the entire class across all files in `git diff --name-only origin/main...HEAD`; in PowerShell avoid `Join-Path` on unverified env paths, include `.PS1` in `PATH` command scans while resetting `$global:LASTEXITCODE = 0` and executing verified full paths (checking release-folder containment before running `node`), and inspect reparse tags via `FSCTL_GET_REPARSE_POINT`; in POSIX `sh` use `#!/bin/sh`, never run `cd -P` before checking prefix segments with `[ -L ]` + `readlink -n`, preserve trailing `\n` on `readlink -n` (stripping only `x`) and `pwd -P` via `printf x`, reject `*:*` on resolved `PATH` targets and `[ ! -x "$parent" ]` on missing paths, and never pre-collapse `..` before an `lstatSync` symlink walk; and run `sh` script tests across Linux, macOS, and Windows Git Bash.
- Status: open

## 2026-12-07: PR B Round 11 caught PowerShell `$(...)` 1-element array unwrapping, fail-open `$cwdFinal`, and `DriveInfo` before `QueryDosDeviceW`

- What went wrong: Isolated Round 11 Security (`626a886d`), Regression (`8a30a0fa`), and Docs (`376a1334`) reviews on `4f9b249..2e25b50` caught four edge cases in `install.ps1 -FindNode`: (1) `$parts = $(if (...) { ...Split('\'[0]) })` unwrapped 1-segment drive-root paths (`C:\nodejs`, `C:\trailmark`) into a scalar `[string]` whose `.Length` was character count; (2) `$cwdFinal = ''` (reproduced with a 41-hop junction `cwd`) did not exit 1, letting a shorter `PATH` alias execute `cwd\node.exe`; (3) `[IO.DriveInfo].DriveType` (`GetDriveTypeW`) ran before `QueryDosDeviceW` (and non-`\Device\` DOS targets fell through); and (4) `for ($hop = 0; $hop -lt 40; $hop++)` allowed 39 hops rather than 40 because the terminal pass consumes one iteration.
- Why: PowerShell's `$(...)` subexpression unboxes a single-element pipeline array unless wrapped in `@(...)` with `[string[]]`; excluding `cwd` from `PATH` fails open whenever `cwd`'s physical target is omitted; `GetDriveTypeW("X:\")` opens `\??\X:\` whereas `QueryDosDeviceW("X:")` queries the Object Manager symlink without opening the target; and a loop that validates the terminal non-reparse target inside the same counter needs `$hop -le $maxHops`.
- Rule going forward: In PowerShell path walkers, bind split segments as `[string[]]$parts = @(if (...) { ... })` and test a 1-segment drive-root path; fail closed (`exit 1`) when `cwd` cannot be resolved physically (allowing in-place local `IO_REPARSE_TAG_CLOUD*` directories); run `QueryDosDeviceW` before P/Invoked `GetDriveTypeW` (requiring `^\\Device\\` on non-`\??\` targets); and test both `$maxHops` and `$maxHops + 1` on disk.
- Status: open

## 2026-12-07: PR B Round 6 caught Pass-1 `ABS_PATH` on `readlink`, empty `PATH=""` `.` lookup, and `/b` slash overlap in `M31`

- What went wrong: Isolated Round 6 Security (`14dda280`) and Regression (`eac5d06d`) reviews caught `resolve_file_phys` running `PATH="${ABS_PATH:+$ABS_PATH:}/usr/bin:/bin" readlink` (putting Pass-1 `ABS_PATH`, which still held `cwd` and `$HERE`, ahead of `/usr/bin:/bin`) and exporting `PATH=""` when all entries were dropped (confirmed in WSL `dash` and `bash --posix` to search `.`); and on the 34-mutant run (`task-1045`, `33/34` caught), `M31_cmd_raw_sr_quote` survived because `badSr[0]` contained `exit /b 97`, whose `/` also tripped `if not "%TM_SR:/=%"=="%TM_SR%"`.
- Why: External helpers called during `PATH` bootstrap (`readlink`) must resolve from fixed system paths (`/usr/bin/readlink`, `/bin/readlink`) before any `cwd`/`HERE`-filtered fallback, POSIX shells treat an empty `PATH` segment (including `PATH=""`) as `.`, and an injection fixture that embeds `/` hits a slash filter even when the quote filter is mutated away (`PLAYBOOK.md` Testing step 8).
- Rule going forward: In POSIX `sh` wrappers, resolve `readlink` from `/usr/bin/readlink` or `/bin/readlink` first, never export `PATH=""`, and preserve `argv[0]` on multicall `node` shims (`Volta`, `Snap`); and ensure every single-rule test input avoids characters (`/`, `\..\`) that neighbor guards also reject.
- Status: open

## 2026-12-07: PR B Round 5 caught `for /f` second-pass `%VAR%` expansion, PowerShell `-File` stdout copyright banner, and `#!/usr/bin/env sh` `PATH` lookup

- What went wrong: Isolated Round 5 Security review (`c5543fa7`) found three wrapper issues: (1) `trailmark.cmd` expanded `%SystemRoot%` and `%~dp0` in Pass 1 into the `for /f` backtick command string, so `%ComSpec% /c` (Pass 2) ran a second `%VAR%` expansion pass when `SystemRoot` held `C:\%EVIL%\..\Windows` or `%~dp0` held `%VAR%`; (2) when `powershell.exe -File` failed to open `install.ps1` (e.g. a partial copy missing `install.ps1`), Windows PowerShell 5.1 wrote its two-line copyright banner to stdout, setting `TM_NODE=Copyright (C) Microsoft Corporation. All rights reserved.` and searching raw `%PATH%`; and (3) `trailmark` opened with `#!/usr/bin/env sh`, causing `/usr/bin/env` to search the caller's unsanitized `PATH` (`.`, relative, `//*` network, `cwd`) for `sh` before line 1 of `trailmark` ran (plus file-level symlinks on `node` were not chased in POSIX `sh`).
- Why: `for /f` spawns `%ComSpec% /c <backtick-cmd>` which parses `%VAR%` a second time unless variable expansion is deferred to Pass 2 via `%%VAR%%`; Windows PowerShell 5.1 prints banner lines to stdout on `-File` startup errors even with `-NoProfile`; and `/usr/bin/env` relies on `execvp` over raw `PATH` whereas POSIX guarantees `/bin/sh` directly.
- Rule going forward: In `.cmd` `for /f` wrappers, clear internal `TM_*` variables first, reject `\..\`, trailing `\..`, `/`, and length `> 240` on `SystemRoot`, defer path variables to Pass 2 via `%%TM_PS%%` and `%%TM_PS1%%`, and require a protocol prefix (`TM_NODE_OK:`), drive root, `.exe` suffix, and `if exist` on captured stdout (and in `.cmd` test drivers that run `call` under a poisoned `ERRORLEVEL=0` env var, clear `set "ERRORLEVEL="` in the driver too because the callee's `endlocal` restores the outer env var, and match `PATH` decoys to the subtest's own `cwd`); in POSIX `sh` wrappers that sanitize `PATH`, use `#!/bin/sh` directly and resolve file-level symlinks with `readlink` + `cd -P --`.
- Status: open

## 2026-12-07: PR B Round 4 caught raw `%SystemRoot%` RHS quote expansion, unpinned `ComSpec`, and inherited `DelayedExpansion` in `trailmark.cmd`

- What went wrong: Isolated Round 4 Security review (`1226a117`) found that `if not "%SystemRoot:"=%"=="%SystemRoot%"` in `trailmark.cmd` still expanded raw `%SystemRoot%` on the RHS (allowing `SystemRoot=C:\" echo ...` to break out of quotes), bare `setlocal` inherited `DelayedExpansion` under `cmd.exe /v:on`, and `for /f` used unpinned `%ComSpec%` before `-FindNode` ran (plus `trailmark` POSIX `cd --` lacked `-P` for `<symlink>/..` paths).
- Why: Checking quotes in `cmd.exe` must substitute `"` on both sides (`if not "%VAR:"=X%"=="%VAR:"=Y%"`) before any raw or substring expansion, `setlocal` without `DisableDelayedExpansion` preserves `/v:on`, and `for /f` spawns `%ComSpec% /c`.
- Rule going forward: In `.cmd` wrappers, open with `setlocal EnableExtensions DisableDelayedExpansion`, test `if not defined SystemRoot`, test quotes via `if not "%SystemRoot:"=X%"=="%SystemRoot:"=Y%"` before `if not "%SystemRoot:~1,2%"==":\"`, and pin `set "ComSpec=%SystemRoot%\System32\cmd.exe"` before any `for /f` subshell; in POSIX `sh`, pass `cd -P --`.
- Status: open

## 2026-12-06: PR B Round 3 caught `cmd.exe` `%PSModulePath%` quote-breaking, `for /f` outer quote pairing on `)`/`&` paths, and `doctorUsage()` `-Doctor` wording

- What went wrong: Isolated Round 3 reviews (`Security` `3be31276`, `Regression` `a90a75b6`, `Docs` `4ff59af0`) found: (1) `set "TM_OLD_PSMOD=%PSModulePath%"` in `trailmark.cmd` broke quotes and executed commands when `PSModulePath` contained a quoted path holding `&`, `|`, `<`, or `>` (`"C:\R&D\Modules"`), even though `trailmark.cmd` already ran under `setlocal` and needed no save/restore; (2) `for /f ... in (`""%SystemRoot%\..." ... -File "%~dp0install.ps1" -FindNode"`)` left `%~dp0install.ps1` outside paired quotes during `in (...)` parsing, failing when `%~dp0` held `)` or `&` (`trailmark (1)`); and (3) `doctorUsage()` still cited `-Check / --check` after `parseDoctorArgs` switched to `-Doctor / --doctor`.
- Why: `cmd.exe` expands `%VAR%` before parsing quotes and pairs unescaped `"` left-to-right inside `for /f ... in (...)` (requiring caret-escaped outer quotes `` `^""..." ... "..."^"` ``), and `doctorUsage()` was not updated alongside `parseDoctorArgs`.
- Rule going forward: In `.cmd` wrappers running under `setlocal`, clear variables with plain `set "VAR="` without expanding `%VAR%`; caret-escape outer wrapper quotes inside `for /f ... in (`^""..." ... "..."^"`)` and test with a folder path containing `(1) & 2` and a quoted `&` entry in `PSModulePath`; and grep `--help` text whenever changing a delegated subcommand flag.
- Status: open

## 2026-12-06: Mutation run `task-629` caught duplicate Windows `PATH` guard, `try/catch` swallowing a throwing `process.stdin` getter, and missing `.git` in `bidiRepo`

- What went wrong: On the 29-mutant run (`task-629`, `26/29` caught), three mutants survived: (1) `M19` survived because `sanitizePathEntries` had an outer `path.win32.isAbsolute` check immediately followed by `cleanWinPathSegments(t)` (`!/^[A-Za-z]:\\/.test(s)`), which rejected the same relative/drive-relative/rootless inputs a second time; (2) `M27` survived because `isBlockingTty` wrapped `tty.isatty(fd)` in `try { ... } catch { return false; }`, swallowing the throwing `process.stdin` getter in Test 4; and (3) `M29` survived because `bidiRepo` initially had no `.git` directory (and with an empty `fs.mkdirSync('.git')` inside `task-653`'s `work/tmp` folder, `git rev-parse --show-toplevel` walked past the empty `.git` directory to `work/.git`, returning `work` without `bidi-` in `repoRoot`).
- Why: Adding `cleanWinPathSegments` left the earlier regex guard in place as a duplicate check (`PLAYBOOK.md` Testing step 8), a throwing property getter does not fail a caller wrapped in `try/catch`, and `git rev-parse` ignores an uninitialized empty `.git` folder when an ancestor `.git` repository exists above `TMPDIR` (`PLAYBOOK.md` Testing step 9).
- Rule going forward: Keep one canonical validator per input layer so mutations test live branches; record property access with a boolean spy (`stdinTouched = true`) rather than throwing when the callee catches exceptions; and initialize throwaway git repos with `repoAt(dir)` (`git init`) while asserting the expected sanitized basename (`includes('bidi- -repo')`) alongside `includes(U+202E) === false`.
- Status: open

## 2026-12-06: Unscoped `fs.realpathSync.native` stub collided inside `health.nodeInside`, and `SystemRoot` needed `insideOrSame(cwd, ...)`

- What went wrong: On `--only` run `20261206-213633-1539` (`21/27` pass), (1) `resolveWindowsPowerShell` accepted `SystemRoot: fakeCwd` because `verifyResolvedExe` checked `sameDir(cwd, path.dirname(ps51))` (`cwd\System32\WindowsPowerShell\v1.0`) rather than `insideOrSame(cwd, sysRoot)`; and (2) an unscoped `fs.realpathSync.native = () => '\\\\?\\UNC\\evil\\share\\repo'` stub in Test 4 made `health.nodeInside(process.execPath, [raw])` resolve both `path.dirname(process.execPath)` and `lineDir` to the same UNC string, failing inside `nodeInside` before reaching `resolveTargetRepo`'s `realpathSync.native` check.
- Why: `sameDir` handles `PATH` folder entries (where working-folder lookup is non-recursive), whereas `SystemRoot` appends `\System32\WindowsPowerShell\v1.0` underneath `sysRoot`; and the Test 4 stub omitted the input-path guard (`path.resolve(p) === path.resolve(lineDir)`) that Test 3 used (`dev/testing-cases.md`, "a stub on a shared function").
- Rule going forward: Check `insideOrSame(cwd, baseDir)` whenever constructing a multi-segment binary path under an environment root (`SystemRoot`/`windir`), and scope every stub on a shared `fs` function to the exact input path under test while delegating all other paths to the saved original.
- Status: open

## 2026-12-06: PR B Round 2 caught `New-Object` cmdlet module auto-load, `doctor` on already-installed Antigravity, and `.cmd` `--repo=` quoting

- What went wrong: Isolated Round 2 reviews (`Security` `b588ca1f`, `Regression` `d163e83d`, `Docs` `6f12f5e5`) found: (1) `install.ps1 -FindNode` called `New-Object System.Collections.Generic.List[string]` (a cmdlet in `Microsoft.PowerShell.Utility`, auto-loaded via `PSModulePath`) instead of `[System.Collections.Generic.List[string]]::new()`, without clearing `PSModulePath` in `trailmark.cmd`, and compared lexical paths without `GetFinalPathNameByHandleW` junction/8.3 resolution; (2) `trailmark doctor` passed `-Check` / `--check`, where an already-installed `trailmark-antigravity` exits `1` (`already installed in Antigravity`), failing `doctor` on healthy Antigravity setups; (3) `sanitizePathEntries` kept `PATH` folders resolving via symlinks or mapped drives to network shares; and (4) `tm-memory-setup/SKILL.md:51` passed `--repo='<repo>'` to `.\trailmark.cmd` in PowerShell, which passes whitespace-free paths unquoted to `cmd.exe /c` (`&`, `%VAR%`).
- Why: `New-Object` looks like a language construct in PowerShell but is a module cmdlet; `install.ps1 -Check` / `install.sh --check` were written as pre-install checks rather than post-install health checks; `sanitizePathEntries` checked `isNetworkPath` lexically without checking `localPath` / `realpathSync.native`; and `.cmd` files run under `cmd.exe` even when started from PowerShell.
- Rule going forward: In pre-`PSModulePath` PowerShell bootstrap code, use `[Type]::new()` constructors only (zero cmdlets), clear `PSModulePath` in `.cmd` wrappers around bootstrap calls, and resolve Windows paths with `GetFinalPathNameByHandleW`; pass a dedicated `-Doctor` / `--doctor` check mode when `already installed` is healthy; reject `PATH` entries whose `localPath` or `realpathSync.native` is non-local; and never instruct passing arbitrary `--repo='<repo>'` arguments into a `.cmd` file from PowerShell (keep `tm-memory-setup/SKILL.md:51` untouched).
- Status: open

## 2026-12-06: PR B Round 1 caught `process.stdin.isTTY` `O_NONBLOCK`, `realpathSync.native` network fallthrough, and `trailmark.cmd` relative `PATH` lookup

- What went wrong: Isolated Round 1 reviews (`Security` `8815750b`, `Regression` `455057d0`, `Docs` `6b6127de`) found: (1) reading `process.stdin.isTTY` in `tools/trailmark-cli.js` instantiates `tty.ReadStream(0)` and puts fd `0` into `O_NONBLOCK` on Linux and macOS, causing `fs.readSync(0, ...)` in `readLineBounded` to throw `EAGAIN` before the user types; (2) `if (!isNetworkPath(rp)) return rp;` followed by `return full;` / `return raw;` fell through and returned the unverified path whenever `fs.realpathSync.native` resolved to a network share (`\\?\UNC\...` or `//...`), while `/^(\\\\|\/\/)/` missed mixed-slash `/\evil\share`, and Windows `PATH` sanitization missed internal quotes and per-segment trailing dots/spaces (`C:\RepoCwd.`); (3) `trailmark.cmd` relied on `NoDefaultCurrentDirectoryInExePath=1` with bare `node.exe`, which still executed `node.exe` from `.` or relative `%PATH%` entries; and (4) `tm-memory-setup/SKILL.md:51` suggested `./trailmark init` inside `<repo>` instead of `--repo='<repo>'` from the release folder.
- Why: `process.stdin.isTTY` was used instead of `tty.isatty(0)` (`plugins/trailmark/scripts/trailmark.js:285-289`), `try { const rp = ...; if (!isNetworkPath(rp)) return rp; } catch {} return full;` conflated "could not resolve" with "resolved to a network path", `NoDefaultCurrentDirectoryInExePath=1` only suppresses `cmd.exe`'s implicit CWD check before `%PATH%` rather than relative `%PATH%` entries, and the `SKILL.md` parenthetical mixed `./trailmark` (release-folder relative) with `inside <repo>`.
- Rule going forward: Never access `process.stdin` before synchronous fd `0` reads -- call `require('tty').isatty(0)`; treat a `realpathSync.native` failure or network target as a hard refusal (`return ''`) with no fallthrough to the unverified input path, and normalize mixed slashes, internal quotes, and Windows trailing dots/spaces on `PATH` entries; resolve `node.exe` from sanitized absolute local `PATH` folders before invoking Node in `.cmd` wrappers; and verify every doc/skill command's working folder against relative `./` / `.\` prefixes and PowerShell `&` quoting rules.
- Status: open

## 2026-12-06: `readLineBounded` counted trailing `\r` against `maxBytes`, and `handoff-checks.test.js` `sandbox()` differs from `helpers.js` and `makeTempRepo()`

- What went wrong: On the first `--only` run for `P0-3` (`20261206-201338-3157`, `21/27` pass), `readLineBounded` returned `overflow: true` on `'k'.repeat(1024) + '\r\n'` because `0x0d` incremented `total` to `1025` before `0x0a` ended the line, and the new tests referenced `s.projectDir` and standalone `jbm(s, ...)` from `plugins/trailmark/tests/helpers.js` (`:77, 94`) plus `s.claudeCfg` from `plugins/trailmark-antigravity/tests/antigravity-hooks.test.js` (`:68`) instead of `handoff-checks.test.js`'s local `sandbox()` (`{ base, cfg, repo, env, jbm, memdir, ... }`, already initialized at `handoff-checks.test.js:228`).
- Why: `readLineBounded` stripped `\r` after reading rather than holding a pending `0x0d` until seeing whether `0x0a` follows, and `handoff-checks.test.js` was written from memory of `helpers.js`'s `sandbox()` and `antigravity-hooks.test.js`'s `makeTempRepo()` instead of reading `handoff-checks.test.js:197-230` first.
- Rule going forward: In bounded line readers that accept both LF and CRLF, buffer a trailing `0x0d` so a `maxBytes`-byte line followed by `\r\n` has the same byte cap as `\n` (testing both `\r\n` and `\n` at `maxBytes` and `maxBytes + 1`, plus empty `\r\n` vs true EOF); and read `handoff-checks.test.js`'s own `sandbox()` definition before writing tests in `handoff-checks.test.js`.
- Status: open

## 2026-12-06: Round 7 Docs review (`116eb96`) caught stale `fencedOwners` prose, fenced `Updated:` scope, and compaction-summary line numbers in `dev/release-state.md`

- What went wrong: Isolated Review Round 7 (verify) on `1e9b20d..116eb96` (`Security` `3fbb891c` `0` blocking, `Regression` `f5bff78b` `0` blocking, `Docs` `96e0015c` `0` `WRONG` in shipped `.md` docs) flagged three `WRONG` items in `dev/release-state.md`: (1) `dev/release-state.md:15` still listed `fencedOwners` among `handoffSections`'s outputs after `116eb96` removed `fencedOwners` from `store.js` in favor of `lineOwners`; (2) `dev/release-state.md:15` wrote `Updated: lines inside items or fences` for `assertFlatSection`, whereas `assertFlatSection` and `assertFlatItemContinuations` call `hasHiddenStructure` only outside fences (`plugins/trailmark/scripts/lib/store.js:1888-1916,1948-1996`) and fenced `Updated:` lines are refused only when `verifyPatchedHandoff`'s `stampUpdated` simulation (`2287-2299`) selects one as `updIdx`; and (3) `dev/release-state.md:36` copied `ad5ddd3:plugins/trailmark/scripts/lib/store.js:2052,2065-2067,2083` (and `ctx[1]`) from a pre-compaction summary instead of reading `git show ad5ddd3:plugins/trailmark/scripts/lib/store.js` (`2049,2062-2064,2079` and `ctxs[1]`), alongside citing `36/36` from an untracked script instead of `handoff-checks.test.js:14257-14311`'s committed `39`-entry table (`31` fail, `8` pass on `1e9b20d`).
- Why: Rewriting `dev/release-state.md:15` in place retained `and fencedOwners` from `1e9b20d`, merged two separate `Updated:` checks (`hasHiddenStructure` outside fences vs `stampUpdated` `updIdx` simulation) into one clause, and trusted a compaction summary's historical line numbers without re-running `git show ad5ddd3:plugins/trailmark/scripts/lib/store.js` (`PLAYBOOK.md` Committing step 3).
- Rule going forward: After removing a field or return property from a function, grep `dev/release-state.md` and docs for that identifier (`Object.keys(fn(...))` checked against the prose list); keep pre-edit flat-subset rules (`outside fences`) separate from post-edit `stampUpdated` simulation rules; and after compaction, re-read every historical `commit:file:line` citation directly via `git show <commit>:<file>` rather than copying line numbers from the compaction summary.
- Status: open

## 2026-12-06: Round 6 `cp.fenceClosedExplicit` archive gap (`1e9b20d`) and `dev/release-state.md:33` sub-check miscount; redesigned `assertPatchableHandoff` and `verifyPatchedHandoff` to fail closed on a flat Markdown subset and exact intended-line diff

- What went wrong: Isolated Review Round 6 (verify) on `ad5ddd3..1e9b20d` (`Security` `17317629`, `Regression` `fbf0ca6b`, `Docs` `20228e18`) found `Regression F1` (`1e9b20d:plugins/trailmark/scripts/lib/store.js:2118` omitted `!cp.fenceClosedExplicit[cp.fenced[m]]` in `doneUnitsParsed`'s `reachable` `exitState` loop, allowing `\t`-indented `[done]` heads and `U+00A0` live continuations to swallow closing ```` ``` ```` delimiters in `archive/<date>.md` with `fenceClosedExplicit = [true, false]`) and `Docs WRONG #1` (`1e9b20d:dev/release-state.md:33` attributed `1d_cp_fenceOpenedOnLine_merge` on `ad5ddd3` to `c0 >= 16` instead of `ctxs[1] = '- p\n'` at `pad = 2` and cited `32/33` from an untracked scratch script while `1e9b20d:handoff-checks.test.js:14062-14086` had `4` of `17` entries passing on `ad5ddd3`), alongside `Security Note 1` (pre-existing `ensureFrontmatter`/`handoffSkeleton` `repoName` YAML interpolation) and four `Docs` clarity notes (`LESSONS.md` and `dev/release-state.md:20`). Under the Supervisor stop rule, the user selected Option A (fail-closed flat subset + intended-line diff). During Option A verification: (1) `verify-real-store.js` caught `stampUpdated` simulation passing non-UUID `'aaaaaaaa'`/`'bbbbbbbb'` (`cleanSession` returned `''`, leaving `updIdx = -1`); (2) `--only` caught an over-wide `/\n\n\n/` check on untouched fenced sections (`Quad2`), a `checkKeptLine` `lineOwners` check on non-fenced lines (`opts.parsed.fencedOwners` typo and loose plain-paragraph refusal after `[done]`), and a non-strict `new Function` scratch check hiding a strict-mode block-scoped `function` `ReferenceError`; and (3) `151`-mutant TAP verification (`134/152` -> `151/151`) exposed an unmutated-baseline omission in `runPrescreen`, `2` redundant checks (`patchVis` duplicate `.normalize('NFC')`, `parseFlatItemHead` `asciiIndent(line) !== 0`), and `16` layer-masked assertions (including `dup\n- cut\ndup\n` prefix/suffix overlap on `leftKept.length + rightKept.length > outKeep.length` and `- [do<U+200B>ne]` tag-regex matching in `applyAddDecision`).
- Why: Extending a nested CommonMark archive/patch verifier across container shifts kept exposing interaction edges (`PLAYBOOK.md` Writing step 23 and Reviewing step 6), `1e9b20d:dev/release-state.md:33` reported counts from an untracked scratch table rather than the committed test's own arrays, `stampUpdated` filters `session` through `cleanSession`, sloppy-mode `new Function` hid `'use strict'` block scoping, and `runPrescreen` initially ran mutants before checking its own unmutated baseline.
- Rule going forward: For structured patches over Markdown state files, fail closed on a small flat accepted subset (`0`-indented `-`, `*`, or `1..999999[.)]` items with single ASCII `' '`, `C..C+3` plain continuations, and `C`-aligned explicitly closed fences) in the touched section and all `[done]` blocks and accept a patch only when `sp.keep` differs from the input non-`[done]` lines on `[cutStart, cutEnd)` alone (`PLAYBOOK.md` Writing step 23); vary `now` (`new Date(0)` vs `new Date(60000)`) when probing `stampUpdated`; prepend `'use strict';` and run an unmutated baseline first in every scratch runner (`PLAYBOOK.md` Testing step 16); and derive every historical test/sub-check count in `dev/release-state.md` directly from the committed test file.
- Status: open

## 2026-12-05: Synthetic archive predecessor contexts and post-verify save transforms failed Round 5 (`ad5ddd3`); replaced with exact Phase 1 `exitState` propagation and 4-reader frontmatter/save parity

- What went wrong: Isolated Review Round 5 (verify) on `6acaa54..ad5ddd3` (`Security` `e175dda0`, `Regression` `886f07fe`, `Docs` `f4ece255`) and `160`-mutant verification found: (1) Whole Class 1 (`1a`--`1h`): `verifyPatchedHandoff` in `ad5ddd3` probed `sp.blocks` with synthetic 1-line predecessor contexts (`'p\n'`, `padding` `2..17`, `makeMaxChunkPfx`, and `c0 >= 16`), which falsely rejected valid `1. [done] step 1` + `10. step 10:` / `2. step 2:` handoffs with aligned `4..6`-space fences (`'p\n'` is unreachable after `archiveBlocks`'s `## From handoff` heading) while missing multi-line list prefix sums (`[14, 24]`, `[12, 18]`), `>` blockquote + Setext `--` / nested list lazy continuations, `b = 0` single-block nested `c0 >= 4` fence loss and `c0 <= 3` phantom-fence synthesis / `fenceOpenedOnLine` flips, `applyMarkDone` `newDone` items (`origIdx: -2` hiding `>= 5`-space post-marker leaf flips from `uParsed`), 3-block chains through a fence-free `b1`, and kept-line `fenceClosedExplicit` flips; (2) Whole Class 2 (`2a`--`2j`): `splitFrontmatter` and `ensureFrontmatter` match `\r?\n---` lazily (`---   `, `----`) whereas `handoffSections`, `stampUpdated`, and `ownableLines` require exact `'---'`, `writeHandoff` stripped BOM and `^\[trailmark\] handoff version:` and ran `ensureFrontmatter(stampUpdated(sp.keep))` after `verifyPatchedHandoff`, `applyAddDecision` returned `{ unchanged: true }` before checking handoff canonicality, and bare `\r` (`RS-S-multicrfence`) was not refused by patch helpers; (3) `applyAddDecision`'s `lastLiveBlockIndent` (`ad5ddd3:plugins/trailmark/scripts/lib/store.js:2295-2297`) both skipped standalone col-`0` fence openers (`!parsed.fenceOpenedOnLine[idx]` missing) and reset `lastLiveBlockIndent = Infinity` whenever a col-`0` fenced continuation line exited the `while` walk, and `ad5ddd3:dev/release-state.md:31` hand-summed `eae3427` sub-checks (`14 + 1 + 23 = 38` vs `14 + 27 = 41`) and misstated why `#19` (`Task6`) threw on `6acaa54`; and (4) initial `160`-mutant testing (`143/160`, `task-426`) exposed a 5-line duplicate `fenceClosedExplicit` loop in `applyMarkDone`, `16` layer-masked assertions (`assertPatchableHandoff` masked by `verifyPatchedHandoff` except on deduplicated `applyAddDecision` / replaced `set-next` lines, and `post.fenced` / `post.fenceOpenedOnLine` masked by `post.fenceClosedExplicit` until directions were separated), and `Get-CimInstance` failing without `$ErrorActionPreference = 'Stop'` inside Windows AppContainer.
- Why: Synthetic 1-line context strings approximated a multi-line CommonMark Phase 1 state machine (`openBlocks` + `leaf`) instead of propagating each archived unit's exact `exitState` across `doneUnitsParsed`, `verifyPatchedHandoff` audited pre-save `sp.keep` without checking input canonicality (`assertPatchableHandoff`) or post-`stampUpdated`/`ensureFrontmatter` output (`diskSim`), `ad5ddd3:dev/release-state.md:31` summed sub-groups mentally instead of reading a script's `passIdx`/`failIdx`, and cross-layer checks shared identical `JBMEM_PATCH` messages unless tested on paths that bypass the second layer.
- Rule going forward: Propagate exact deduplicated CommonMark Phase 1 `exitState` (`handoffSections(bText, st)` with `initState` preserving leading BOM and line-`0` `---`, capped at `reachable.size <= 64`) across archived `[done]` subsets alongside per-unit `uParsed` vs `opts.parsed` (`origIdx >= 0` preserved on `newDone` too) and kept-line `fenced` + `fenceOpenedOnLine` + `fenceClosedExplicit` + `listOpenedOnLine` parity; enforce pre-edit input canonicality (`assertPatchableHandoff` before any `{ unchanged: true }` early return) and simulate post-edit save transforms (`stampUpdated` + `ensureFrontmatter`) inside `verifyPatchedHandoff`; print historical sub-check `passIdx`/`failIdx` from a script before writing counts; isolate multi-layer guards with inputs that skip the downstream layer (`100%` mutant kills); and put `$ErrorActionPreference = 'Stop'` at the top of every `pwsh` probe script.
- Status: superseded (by 2026-12-06: Round 6 `cp.fenceClosedExplicit` archive gap (`1e9b20d`) and `dev/release-state.md:33` sub-check miscount; redesigned `assertPatchableHandoff` and `verifyPatchedHandoff` to fail closed on a flat Markdown subset and exact intended-line diff)

## 2026-12-04: Archived `[done]` fence invariants, zero-`[done]` cross-heading fence merges, multi-block `archive/` contexts, `splitFrontmatter` parity, and CLI-masked `store.js` mutants in `9151b2c`, `6acaa54`, and `eae3427`

- What went wrong: Adversarial verification of `9151b2c`, Isolated Review Round 4 (`a03dabd..6acaa54`: `Security` `d8a86822`, `Regression` `c4719da8`, `Docs` `daec213d`), and Round 4 review verification of `eae3427` found: (1) `verifyPatchedHandoff` in `9151b2c` checked `post.fenced` only on `sp.keep` while `applyBoundaryEdit` and `secDones` overwrote peeled `[done]` line indices with `origIdx: -2`, `6acaa54` checked `orig > 0` / `headOrig > 0` instead of `>= 0` and omitted `!listOpenedOnLine[headOrig]` (`4`-space/`\t` indented code and wrapped `2.` numerals) and `!fenceClosedExplicit` on archived `[done]` lines, and `eae3427` checked only `(post.bodyStart > 0) !== (opts.parsed.bodyStart > 0)` (missing `splitFrontmatter` / `ensureFrontmatter`'s looser `\n---` prefix match on `----` or `---   ` below an unclosed or newly exposed line-`0` `---`) and capped `sp.blocks` predecessor list contexts at `padding <= 16` plus a single full-join check (missing `pad = 17`, `already`-filtered intermediate blocks after `padding >= 18` stacks, and `B0 + B1` unclosed fences implicitly closed by a col-`0` `B2`); (2) `6acaa54` dropped `fenceOpenedOnLine` parity on kept lines thinking `Boolean(fenced)` + `seenKeptOwners` covered it, missing zero-`[done]` (`archivedOrig` empty) cross-heading fence merges where a live list item spanning a `2..3`-space `#`/`##` heading changes padding across `set-next`, `mark-done`, or `add-decision` so an implicitly closed `   \`\`\`js` merges into `  \`\`\`python` (`fenceOpenedOnLine` `1 -> 0` while `Boolean(fenced)` stays `true === true`); (3) `applyMarkDone` stopped `fencedOwners` at `sec.end` instead of `lines.length` and `parseListItemHead` collapsed `2..4`-column post-marker whitespace (`postSep`) to `' '`, while `applyAddDecision`'s `lastLiveBlockIndent` stopped on fenced continuation lines (`&& !parsed.fenced[...]`), diverging from `decHeads` and skipping `blankBefore` after `Context at 0:\n  \`\`\`bash`; and (4) single-change mutation testing (`154` mutants) exposed nine `store.js` branches in `9151b2c` (`3` CLI-masked, `1` `hadRightBlank = true`-masked, and `5` unexercised in `9151b2c`), additional CLI-masked `item > 999999`, `--section` ordering, and `set-next` `PATCH_COMMANDS` checks, and two earlier `(P0-4)` test fixtures that placed `\t- [done]` and `    - [done]` at top level (`listOpenedOnLine === 0`) instead of inside an enclosing list item.
- Why: `verifyPatchedHandoff` initially audited `sp.keep` in isolation from `sp.blocks`'s `archiveBlocks` subset concatenation and `splitFrontmatter`'s regex boundary (bounding synthetic container padding at `16` and assuming full-join `unclosedFence` is monotone across col-`0` blocks), dropping `fenceOpenedOnLine` overlooked fence merges where both fences already had truthy `fenced` IDs and zero archived owners, `lastLiveBlockIndent` added a `!parsed.fenced` guard absent from `decHeads`, and CLI-only negative tests masked `store.js` guard clauses (`PLAYBOOK.md` Testing step 8).
- Rule going forward: When a save pipeline splits output into kept text and archived subsets (`splitDone` + `archiveBlocks`) and strips frontmatter on read (`splitFrontmatter`), preserve `origIdx >= 0` (line `0` included) across every peeled/reordered block, check both `bodyStart` and `splitFrontmatter(...).raw` parity, check `fenced` + `fenceOpenedOnLine` + `listOpenedOnLine` parity on kept lines, check `fenced[headOrig] === 0` + `listOpenedOnLine[headOrig] === 1` + `fenceClosedExplicit` on archived lines, and check `sp.blocks` across `'p\n'`, `padding` `2..17`, and `maxPredCol >= 18` candidate `[max(18, nCol - 3), min(maxPredCol, nCol)]` open/closed and lazy-continuation predecessor states (verified over `300,000` random multi-block handoffs across all subsets); keep continuation walks identical between deduplication and spacing scans; and verify `100%` single-change mutant kills directly at each layer.
- Status: superseded (by 2026-12-05: Synthetic archive predecessor contexts and post-verify save transforms failed Round 5 (`ad5ddd3`); replaced with exact Phase 1 `exitState` propagation and 4-reader frontmatter/save parity)

## 2026-12-04: Round 3 verify (`484c0ae`) caught absolute `lm.col` inside blockquotes, `truncateBlocks(0)` on indented ATX `#`/`##`, thematic-break and `fencedOwners` $O(N^2)$ scans, and `{ parsed }` postconditions across all patch helpers

- What went wrong: Isolated Review Round 3 (verify) on `3cfb1eb..484c0ae` (`Security` `dd00a684`, `Regression` `37a513f9`, `Docs` `b096ffd7`) found: (1) `handoffSections` and `refSections` stored absolute `col: lm.col` instead of parent-relative `padding: lm.col - baseCol` on `list` containers, miscomputing continuation columns when `>` blockquotes shifted indentation between lines (`   > - item` followed by `>     \`\`\`markdown`); (2) `handoffSections` called `truncateBlocks(0)` on `2..3`-space ATX `#`/`##` headings inside active list items (`1. Numbered:\n   ## Next actions\n      \`\`\`markdown`), dropping the enclosing list item and missing `5..6`-space fences; (3) `parseListMarkerAt` rescanned to EOL via `isThematicBreakAt` on every chained `- ` marker (`2,888 ms` on `'- '.repeat(40000) + 'task'`), and `applyMarkDone`'s `fencedOwners` parent walk revisited shared owner chains across fenced lines (`2,596--4,171 ms` on `30,000` chained markers x `30,000` blank lines); (4) `applyAddDecision` and `applySetNext` omitted `{ parsed }` on their four `verifyPatchedHandoff` calls, `mustKeepLine` did not check `lineOwners` enclosure or `blankBefore` separation after `< decTopIndent` blocks (`> quoted`), and `dev/release-state.md` / `LESSONS.md` overstated `ownableLines` / `search` parity and `listOwnersNow()` loop placement; and (5) during verification, an inline `Win32_Process` cleanup command matched its own `pwsh` command line (`PLAYBOOK.md` line 27), and `104`-mutant testing exposed redundant `maxPos` / `isThematicBreakAt` branches plus an untested `cleanEvidenceLine` `1,001`-char branch.
- Why: List-item matching compared absolute line columns instead of `cmark`'s parent-relative `marker_offset + padding`, section splitting conflated `openSec` boundaries with CommonMark `openBlocks` lifetimes, single-line suffix properties and DAG/chain walks lacked per-line / per-node memoization, and `refSections` mirrored `handoffSections` instead of an independent `cmark` `src/blocks.c` oracle with `0..3`-space `>` prefixes.
- Rule going forward: Store container indentation relative to the parent container's post-marker column (`padding = lm.col - baseCol`) and test `0..3`-space `>` blockquotes mixed with nested lists against an independent `cmark` Phase 1 oracle; keep CommonMark `openBlocks` independent of `openSec` section splits and check `hasEnclosingItemAfter(lineOwners[i], i, sec.start)` inside sections; precompute suffix-only line predicates (`thematicBreakMinPos`) once per line and deduplicate parent-chain walks with a `Set`; pass `{ parsed }` to every postcondition call; and run `Win32_Process` checks only from a standalone `.ps1` file filtering `$_.ProcessId -ne $PID`.
- Status: open

## 2026-12-03: Round 3 self-review of `201cfc0` caught Setext `-`/`--` resets, post-blockquote `2.` items, paragraph-numeral skips, pre-`[done]` empty sections, and $O(D \cdot M)$ `scanNextNonWs` re-scanning

- What went wrong: Adversarial verification of `201cfc0` found five gaps in the Round 2 rewrite: (1) `handoffSections` checked `/^=+[ \t]*$/` for Setext leaf resets, missing `-` and `--` Setext underlines (which have `< 3` dashes and so skip `isThematicBreakAt`); (2) `atUnmatchedList` checked `openBlocks[unmatchedIdx].type === 'list'` instead of `truncatedUnmatched` (`cmark`'s `(*container)->type == CMARK_NODE_PARAGRAPH`), treating `> Quote\n2.  Item:\n    \`\`\`markdown` as a lazy quote continuation and letting `mark-done` archive an unclosed fence; (3) `applyMarkDone` did not check `listOpenedOnLine[i]` in `cands` or `verifyPatchedHandoff` (treating wrapped paragraph numerals `We shipped in\n2. parts` as list items and allowing item removal to flip kept list items into paragraph text or indented code); (4) `applyMarkDone`'s `hasOtherContent` counted pre-existing `[done]` lines as live content, leaving dead empty headings behind; and (5) `handoffSections` called `scanNextNonWs` inside the per-container loop while `listOwnersNow()` walked `openBlocks` in its own $O(D)$ loop across 9 per-line sites (`8,465 ms` on 200 deep fenced lines at depth 4,000 vs `65 ms` with cached `nx`, `bqStack` binary search, and parent-linked `fencedOwners`). In addition, a first draft that gated ATX `h1`/`h2` sections on `openBlocks.length === 0` broke `0..3`-space headings after list items (the 17th, 19th, and 20th `(P0-4)` tests in `handoff-checks.test.js`, `--only '\(P0-4\)'`), and `Windows AppContainer` (`BypassSandbox: false`) returned `EPERM` on `fs.linkSync`.
- Why: CommonMark Setext `h2` underlines allow 1 or 2 dashes, `cmark` applies paragraph-interruption restrictions only when all open containers matched (`truncatedUnmatched`), `applyMarkDone` relied on single-line `parseListItemHead` without `handoffSections`'s `listOpenedOnLine` bit, `hasOtherContent` scanned raw lines instead of `partitionDoneUnits`, and re-scanning leading whitespace per container depth multiplied depth by indent.
- Rule going forward: In CommonMark Phase 1 state machines, test Setext `=+` and `-+` underlines (`1..2` dashes included), gate list paragraph-interruption strictly on `wasPara && !openedContainerOnLine && truncatedUnmatched`, propagate `listOpenedOnLine` into both candidate selection and postcondition checks, cache `scanNextNonWs` across container checks with parent-linked owner nodes and `bqStack` blank-line binary search (verified against a plain reference parser over 1,000 generated documents), and keep `0..3`-space non-fenced, non-blockquoted ATX `#`/`##` headings aligned with `ownableLines`.
- Status: open

## 2026-12-03: Ad-hoc `listStack` heuristics and per-branch `[done]` spacing failed Round 2 (`3cfb1eb`); changed method to CommonMark Phase 1 + boundary normalizer

- What went wrong: Isolated Review Round 2 (verify) on `d5a6e20..3cfb1eb` (`Security` `215fe14e`, `Regression` `753628ae`, `Docs` `6af7e4d6`) found a second wave of points in the same two areas patched in Round 1: (1) `startsWithFenceLine` stripped only leading `\s`, letting `1. \`\`\`markdown`, `- \`\`\`bash`, `> \`\`\`bash`, and `1. <U+1FEF><U+1FEF><U+1FEF>markdown` open unclosed or cross-section fences via `set-next` and `mark-done --evidence`; `handoffSections`'s ad-hoc `listStack` + `afterBlank` missed implicit fence closure when an enclosing container ended, lazy paragraph continuation, non-paragraph leaf resets, chained markers (`1. -`, `> -`), and paragraph-interruption rules (`num === 1`, non-empty); `parseListItemHead` accepted spaced thematic breaks (`- - -`); and `applyMarkDone` used `itemRoot[i] !== i` instead of `fenceOpenedOnLine[i]` and omitted nested `fencedOwners` checks; (2) per-branch blank-line logic around `[done]` blocks still left `\n\n\n` or trailing `\n\n` across loose-list `mark-done`, multi-`[done]` `add-decision`, and missing-section creation after `\n\n- [done]`; and (3) during verification, plain `bash` on Windows invoked WSL `C:\Windows\System32\bash.exe` (rejecting the worktree `.git` path), and a col-0 `## Decisions` line in unit fixtures implicitly closed falsely-opened list-item fences until `74`-mutant testing exposed it.
- Why: Adding point-by-point patches to an approximate `listStack` parser and four separate `[done]` spacing branches left unmodeled CommonMark 0.31.2 Phase 1 transitions and blank-line collisions (`PLAYBOOK.md` Reviewing step 6), `PATH` put `System32\bash.exe` ahead of Git Bash, and col-0 lines `< item.col` close enclosing list-item fences in CommonMark.
- Rule going forward: When a second review round finds points of the same kind, replace ad-hoc state machines and per-branch spacing with exact spec/invariant constructions (`handoffSections` CommonMark 0.31.2 Phase 1 container/leaf state + `verifyPatchedHandoff` postconditions + single `applyBoundaryEdit` descending-indent `[done]` normalizer); invoke `'C:\Program Files\Git\bin\bash.exe'` explicitly on Windows worktrees; and test negative fence-opening cases without a trailing col-0 heading that implicitly closes the fence.
- Status: open

## 2026-12-03: CommonMark leading tab stops, same-line marker fences, block interrupters, and `[done]` blank-line spacing in Round 1 follow-up (`0d522dd`)

- What went wrong: Verification review of `0d522dd` found: (1) `handoffSections` expanded `\t` after list markers (`parseListMarkerAt`) while scanning leading line indentation (`sp`) with `0x20` only, missing `\t`-indented fences and `\t`-indented fence closes inside list items; (2) `handoffSections` marked `fenced[i] = fenceId` on same-line marker fences (`- \`\`\`bash`), causing `applyMarkDone`'s `if (fenced[i]) continue` to omit item 1 from `cands` and archive item 2 on `--item=1`; (3) `###`..`######` subheadings and `>` blockquotes at `col < item.col` did not pop `listStack`, turning top-level 4-space indented code after them into a false unclosed fence; (4) `applyMarkDone` and `applyAddDecision` added a second blank line (`\n\n\n` after `splitDone`) when a blank line already preceded a trailing `[done]` block, and `applyMarkDone` (`hasOtherContent === true`) lacked a separator behind a tab-indented `\t- [done]` item; and (5) expanding the mutation list to `67` single-change mutants exposed two survived cases (`M23` `spacesAfter > 4` on a 7-space continuation line, and `M25` bare `\r` in `cleanEvidenceLine`).
- Why: Leading indentation used space count instead of 4-column CommonMark `(pos, col)` tab expansion, `cands` did not distinguish a fenced continuation line from `parsed.itemRoot[i] === i`, block-interrupter popping omitted `h3..h6` and `>`, `[done]` spacing checked raw `before` instead of `splitDone`-kept units, and the initial 55-mutant list omitted `cleanEvidenceLine` bare `\r` and multi-line `spacesAfter > 4`.
- Rule going forward: Markdown block/fence parsers that expand tabs after list markers must expand leading `(pos, col)` tab stops everywhere and pop list items on every CommonMark paragraph interrupter (`#`..`######`, `>`, thematic breaks); list-item scanners must keep `parsed.itemRoot[i] === i` same-line marker fences in item ordinals while refusing to rewrite their marker line; edits around `[done]` blocks must check `splitDone(out).keep` for `\n\n\n` when blank lines or tab-indented `[done]` blocks are present; and every validator branch must have its own single-change mutant.
- Status: open

## 2026-12-03: `framed()` `LINE_BREAKS` + NFC vs `patchVis`, CommonMark list-item fence columns, and `release-check.sh` cwd vs worktree

- What went wrong: Isolated Review Round 1 on `baeff91` (`Security` `5bfc5194`, `Regression` `3c40b72e`, `Docs` `d0986542`) found: (1) `PATCH_BAD_SEPS` omitted `U+000B` and `U+000C` even though `framed()` (`baeff91:plugins/trailmark/scripts/lib/store.js:3107,3200`; `plugins/trailmark/scripts/lib/store.js:4025,4118` on HEAD) splits `LINE_BREAKS` into `\n` before `CONTROLS` drops them, and `patchVis` called `escapeTags(s, { asIs: true })` (skipping `.normalize('NFC')`, which maps `U+1FEF` to backtick `` ` ``); (2) `cleanNextLines` checked `DONE_RE` instead of `priorCore`'s wider `/^\s*(?:(?:[-*+]|\d+[a-z]?[.)])\s+)?\[done\]/i` prefix; (3) `handoffSections` capped fence indent at `3` spaces instead of tracking CommonMark list-item content columns (`col..col+3`), `applyMarkDone` missed mixed-section ordinal/label mismatches and adjacent `[done]` block fusion across continuations, and `applyAddDecision` ignored `decTopIndent` and nested sub-bullets under `[done]`, `+`, or paragraph lines; and (4) during verification, a hand-multiplied grid count (`4032` vs run-printed `1624`) and calling `bash "$wt/dev/release-check.sh"` without `Set-Location $wt` (running `git rev-parse --show-toplevel` in the parent checkout `1fbc551`) were caught by the test and `only.tap` checks.
- Why: Input validators did not mirror the exact pre-split pipeline of `framed()` (`NFC -> LINE_BREAKS -> CONTROLS`) and `priorCore()`, Markdown list/fence parsing only handled top-level `0..3`-space blocks, and `dev/release-check.sh:43` resolves the repo root from the caller's `cwd` rather than `dirname "$0"`.
- Rule going forward: Every validator guarding `SessionStart`-framed or `Q69`-hashed handoff text must apply `.normalize('NFC')` and reject every code point in `LINE_BREAKS` and every `[done]` prefix `priorCore()` strips; CommonMark fence parsers over list sections must track active list-item content columns and `itemRoot` ownership; and scripts invoking `dev/release-check.sh` on a linked worktree must `Set-Location` to that worktree first and assert `at <worktree-short-sha>` alongside reading `only.tap`.
- Status: open

## 2026-12-03: Patch line validators checked `CONTROLS` and `UNSEEN` separately, `handoffSections` dropped unclosed-fence state, and `--only 'double-quoted'` missed `'in double quotes'`

- What went wrong: Review of P0-4 (`6c6e66f`) found three gaps: (1) `cleanNextLines`, `cleanDecisionText` and `cleanEvidenceLine` checked raw and `escapeTags` (`CONTROLS`-dropped) text, and stripped `UNSEEN` only on `cleanDecisionText`'s `[...]` check, so `U+200C` / `U+2800` bypassed `[...]` refusal, `ESC` bypassed `startsWithFenceLine(trimmed)`, and `1. <U+200B>[done] <B's item>` in `set-next` bypassed `DONE_RE` while satisfying `lineCore` (Q69 exit 4) and staying unarchived; (2) `handoffSections` discarded unclosed-fence state at EOF and stored boolean `1` instead of per-fence block IDs, allowing patches on unclosed fences or unindented fence continuations to duplicate sections or archive half a fence; and (3) `--only '...double-quoted'` ran `12/12` without matching `hardening.test.js:283` (`256` in `trailmark-codex`, `never in double quotes`), caught only when `only.tap` was read (`20261203-110253-452`).
- Why: Each validator stripped a partial character subset instead of stripping the full invisible/ignorable set (`\p{Cf}`, `\p{Default_Ignorable_Code_Point}`, `\p{M}`, `U+2800`) alongside `escapeTags` (`PLAYBOOK.md` Writing step 23), fence tracking omitted EOF and block-ID checks, and the `--only` regex was written from memory instead of `grep`ping the test title and reading `only.tap` (`PLAYBOOK.md` Testing step 1).
- Rule going forward: Every Markdown structure refusal (headings, fences, `---`, `Updated:`, `[done]`, leading `[...]` tags, empty checks) must test raw text, `escapeTags` text, and `TAG_INV`-stripped text (`patchVis`); section parsers over fenced Markdown must track `unclosedFence` and distinct `fenceId` values so item/section edits refuse open or split fences; and every `--only` pattern must be verified against the test names printed in `only.tap`.
- Status: open

## 2026-12-02: A cross-session message went to a session ID the session filled in itself

- What went wrong: to report PR 183, the session called the message tool with a full session ID that it had completed from the ID's short form (its first 8 characters) instead of copying it, and the body was still a placeholder. The tool answered "session ... not found", so nothing was delivered. The next call copied the ID from the `from` attribute of the other session's own message and was delivered.
- Why: a short session ID in a handover text looked like enough to build the full one. The message was also sent before its text was written.
- Rule going forward: copy a session ID whole, from the `from` attribute of that session's own message or from a listing. Never complete one. Write a message's full text before the send call.
- Status: open

## 2026-12-02: Same-second `sandbox()` `init` commit swept by setup `write-handoff` matched `/\(found later\)/` in a later non-sweep test

- What went wrong: in `handoff-checks.test.js` (`patch commands: over-budget exit 2, lock busy exit 1, 5 chained patches, git facts without sweep...`), 1 of 3 copies failed during `dev/release-check.sh --sums --quick` (`20261202-234959-1954`) because `q69Log(s)` contained `- 23:49 COMMIT ade0a2c init (found later) session=11111111`, which tripped `assert.doesNotMatch(q69Log(s), /unlogged patch commit|\(found later\)/)` even though the post-checkpoint `unlogged patch commit` was never logged.
- Why: `sandbox()` commits `init` at 1-second git timestamp granularity (`Math.floor(Date.now() / 1000)`). When `s.start(SA)` runs in that same clock second, the setup `q69Put` (`write-handoff`) sweeps `init` as `(found later)` into `notes/<date>.md` before the commands under test even run.
- Rule going forward: when testing that a non-sweeping command adds no `(found later)` reflog line to `notes/`, snapshot `const logBefore = q69Log(s)` after setup `write-handoff` calls and assert `q69Log(s) === logBefore` (plus absence of the post-setup commit subject), or backdate the setup `init` commit.
- Status: open

## 2026-12-02: A handoff rewrite through `trailmark.js handoff` lost the frontmatter's first line, and each round trip added a blank line

- What went wrong: to shorten one handoff line, the Q179 session piped `trailmark.js handoff` through `tail -n +3`, meaning to drop only the version line. The second line is the frontmatter's opening `---`, so the text went in without it, and `write-handoff` saved a second frontmatter block (55 to 60 lines); the next write, from `tail -n +2`, fixed it. Later the same day each `handoff | tail -n +2` round trip added one blank line at the end: `handoff.prev.md` ended with 3 newlines and the next `handoff.md` with 4 (`od -c`).
- Why: `handoff` prints one version line above the file, not two lines, and prints the file with `console.log` (`plugins/trailmark/scripts/memory.js:406`), which adds a newline after it. `write-handoff` adds a final newline only when one is missing and trims nothing (`plugins/trailmark/scripts/lib/store.js:1296-1297`). The blank lines count in the size `write-handoff` reports ("58 lines, 6062 chars" before the trim, "55 lines, 6059 chars" after), but not at session start, which trims the body before it measures or cuts it (`store.js:3017`).
- Rule going forward: a script that rewrites the handoff drops only the `[trailmark] handoff version:` line (`tail -n +2`), trims trailing newlines to one, and checks that its text holds `name: handoff` exactly once before it writes. A possible fix for a later version: `write-handoff` trims trailing blank lines itself.
- Status: open

## 2026-12-02: A Node probe of Windows name aliases failed its own control

- What went wrong: Q195's round 1 security reviewer first probed trailing-dot names with Node's `fs`, and even the control `.claude.` (which Win32 strips to `.claude`) read ENOENT.
- Why: by the reviewer's reading, not re-run here, Node's `fs` on Windows passes namespaced `\\?\` paths, which skip Win32's trailing-dot and trailing-space stripping, so Node does not see the aliases that git and other programs see.
- Rule going forward: a probe of what a Windows name resolves to goes through git itself or `cmd /c type`, and runs a control that must resolve (`.CLAUDE` or `.claude.` for `.claude`) before any result counts.
- Status: open

## 2026-12-02: A `String.replace` that inserted a notes section read `` $` `` in the section as a pattern

- What went wrong: Q195's script that puts its section into `dev/release-state.md` called `s.replace(anchor, section + anchor)`. The section quotes the rule `` `(^|/)gemini\.md$` ``, and `` $` `` in a replacement string means "the text before the match", so the replace copied the file's head into the section. The script's next check found its header anchor 3 times instead of once and stopped before writing.
- Why: a string passed as the second argument of `replace` is read for `$&`, `` $` ``, `$'`, `$1` and `$$`, and notes that quote regexes or shell text hold such pairs.
- Rule going forward: a script that puts text it did not write itself into a file passes a function (`s.replace(a, () => text)`) or slices the string at `indexOf`. It also counts each anchor once more after every replace, and compares the inserted lines with the source text byte for byte (`cmp`) before the commit.
- Status: open

## 2026-12-02: A rules change's impact on the tracked files was written from a grep, not from `classify()`

- What went wrong: Q195 told the Supervisor that of 207 tracked files only `.agents/plugins/marketplace.json` matched a new pattern, and that it was already high with the lens. The figure came from a hand-written `grep -iE` over `git ls-files`, while the script that runs `classify()` of `dev/tier.js` under both rules files sat unrun in the scratchpad. A Stop hook flagged the sentence. The run that followed (`compare-rules.js`, 22:25:47) read "207 paths read, 0 moved" with a control of 5 probe paths of which 4 moved, and a correction went to the Supervisor.
- Why: the grep's patterns were a rough copy of the candidate regexes, not the regexes the gate runs, and a grep finds what matches, not what changes tier or lens.
- Rule going forward: what a change to `dev/risk-tiers.json` does to the tracked files is written only from `classify()` of `dev/tier.js` over `git ls-files` under the old and the new rules file, beside a control path that must move, and the line names that run's output.
- Status: open

## 2026-12-02: Cursor's docs could not be read from cursor.com

- What went wrong: for RS-G-otherhosts, ten `cursor.com/docs` URLs (the pages and their `.md` forms) each answered 308 to `docs.grok.com/build/agents-window/...`. The fetch agent did not follow a redirect to another host, so no Cursor page was read, and `.cursor/` stayed deferred.
- Why: the redirect target is another host, and what it serves is not known to be Cursor's own docs.
- Rule going forward: a host's loading rules come from a page on that host's own domain. When every page redirects off it, the host's paths stay deferred with the redirect named, and no tier rule is built on a page from the other host.
- Status: open

## 2026-12-02: An inline process check matched its own shells, and two inline `node -e` scripts ran

- What went wrong: Q195 ran coordination rule 5's `Get-CimInstance Win32_Process | Where-Object CommandLine -match 'release-check|node --test|boost'` inline, and it listed 3 shells of that same command and its own `pwsh`. Twice the session also ran a one-line `node -e` check, though `PLAYBOOK.md` "Constraints" says every script goes in a file.
- Why: the pattern sits in the command line of the process that runs it (`PLAYBOOK.md` "Constraints": "probes match themselves"), and the one-line checks looked too small for the rule.
- Rule going forward: the rule 5 check runs from a script file that leaves out its own name (`heavy.ps1` in Q195's notes folder prints the time and a count), and no check is too small for a file.
- Status: open

## 2026-12-02: Gating search admission on token or prefix match dropped CJK and camelCase substring hits

- What went wrong: PR #180's review gate round 1 on `0cdc034` (`PRRT_kwDOVXIzds6-sw_N` at `plugins/trailmark/scripts/lib/store.js:2344`) caught that dropping lines with `matchedOnLine < 1 || matchedActive < minActive` whenever `activeTokens.length > 0` lost hits inside unspaced `/[\p{L}\p{N}]+/gu` runs (such as Chinese `U+7F13 U+5B58` inside `U+4FEE..U+9898` and `'token'` inside `'refreshToken'`) that `47c31f3`'s `l.toLowerCase().includes(q)` returned, and gate note 2 caught two single-quoted strings in `dev/release-state.md`'s `RS-S-markdoneowner` repro.
- Why: Token and `>= 4`-unit prefix boundaries were enforced at candidate admission instead of ranking (`BM25` + `+2.0` vs `+0.05` substring-only fallback), and `dev/release-state.md`'s full diff against `origin/main` was not read line-by-line outside the new section.
- Rule going forward: when upgrading a substring search to ranked token search, let the whitespace-collapsed case-insensitive substring check (`isLiteral`) admit lines alongside token/stem/prefix matches so recall on unspaced scripts (CJK) and compound identifiers (`camelCase`) does not regress, using BM25 and boost tiers (`+2.0` token+literal vs `+0.05` substring-only, with `termStats` gated on `matchedOnLine >= 1`) to rank whole-word matches higher; and read every hunk of `git diff origin/main...HEAD -- dev/release-state.md` before pushing.
- Status: open

## 2026-12-02: Another worktree fetched origin/main mid-merge, and execFileSync threw ENOBUFS on 1.05 MB dev/release-state.md

- What went wrong: While resolving `git merge --no-commit --no-ff origin/main` started at `5eed6af`, another worktree sharing `.git` fetched `origin/main` to `1a5b250` (PR #177), so `verify-merge-staging.cjs` comparing against `origin/main` first threw `ENOBUFS` on `1.05 MB` `dev/release-state.md` under `execFileSync`'s default `1 MiB` buffer and then caught 1 missing section (`Q148`).
- Why: Linked worktrees share `refs/remotes/origin/main` in the common `.git` folder, and `dev/release-state.md` (`4,537+` lines) now exceeds Node's default `1,048,576`-byte `execFileSync` `maxBuffer`.
- Rule going forward: pass `maxBuffer: 32 * 1024 * 1024` whenever calling `execFileSync('git', ...)` on `dev/release-state.md`, `LESSONS.md`, or branch diffs, and assert `git rev-parse MERGE_HEAD === git rev-parse origin/main` alongside the section-title union check before committing a merge.
- Status: open

## 2026-12-02: Raw UTF-16 cap slices split surrogate pairs before safeSlice, and continue after readPlain skipped charging expanded UTF-8 bytes

- What went wrong: Round 2 review on `c1e3569` (`Security` `f14fb148`, `Regression` `b346129b`, `Docs` `69a8b7fe`) found: (1) `l.slice(0, rawCap)` (`16,640`), `collapseSearchWs` (`s.slice(0, max)`), and `oneLine(hText, 120)` cut at raw UTF-16 code-unit offsets without backing off a trailing high surrogate (`0xD800..0xDBFF`), leaving lone surrogates in `hit.text`, `hit.section`, and `16,384`-unit `qLit` / `lScan`, while `searchSnippet`'s `> 200`-unit tail branch omitted `'...'` when `rawTruncated` was true; (2) `if (totalBytesRead + actualBytes > MAX_SEARCH_TOTAL_BYTES) continue;` ran after `readPlain` and before `filesRead++` / `totalBytesRead += actualBytes`, so invalid UTF-8 files (`0x80` -> 3-byte `U+FFFD`) whose raw `st.size` fit within the remaining `16 MB` budget (`totalBytesRead + timing.sizeBytes <= MAX_SEARCH_TOTAL_BYTES`) while decoded `actualBytes` pushed `totalBytesRead + actualBytes` past `16 MB` were read and decoded without advancing either counter; and (3) `termStats` (`new Map()`) was allocated on every non-empty line under a matching section heading before `matchedOnLine < 1 || matchedActive < minActive` rejected the line.
- Why: Surrogate backoff lived only inside `searchSnippet`'s final `safeSlice` instead of a shared `sliceCodeUnits` helper used at every code-unit cap, `readPlain` work was checked after execution without charging the counter first, and `termStats` was built inside the token scan loop instead of after candidate admission.
- Rule going forward: route every UTF-16 length cap (`scan`, `rawCap`, `section`, `snippet`) through one helper that backs off a trailing `0xD800..0xDBFF` high surrogate (and append `'...'` whenever an outer cap truncated the line); pass remaining byte budget into `readPlain(fullPath, maxFileBytes)` and charge `filesRead++` and `totalBytesRead += Math.max(sizeBytes, byteLength)` immediately after `readPlain` returns; and allocate per-hit objects only after candidate admission passes.
- Status: open

## 2026-12-02: Adding --from to memory.js's unknown-flag message broke RS-S-codexfolder's 10-line pin, and new test cases missed sandbox().base and the 16,384-unit scan end

- What went wrong: Round 2 `--only` run `20261202-005613-41966` failed in 3 places: (1) adding `--from` to `memory.js`'s `unknown search option` string increased the `--from`/`incoming-` line count across `memory.js`, `trailmark.js`, and `lib/store.js` from `10` to `11`, failing `RS-S-codexfolder` (`codex.test.js:628` and `hardening.test.js:1127`); (2) `' '.repeat(16370) + 'trunc-window-anchor'` (`16,370 + 19 = 16,389 > 16,384`) cut `'anchor'` at `MAX_SEARCH_LINE_SCAN`; and (3) `handoff-checks.test.js` wrote `s.dir` instead of `s.base`.
- Why: Reviewer note 6 (`memory.js` omitting `--from` from the error text) was accepted without reading `codex.test.js:628` and `hardening.test.js:1127` (which pin all 10 script lines naming `--from` or `incoming-` so scripts never advise `--from` without a `dir` check), `sandbox()`'s return object at `handoff-checks.test.js:229` was not read before using `s.dir`, and `16370 + 19` was not checked against `16384`.
- Rule going forward: never add `--from` or `incoming-` to a script message without reading `RS-S-codexfolder` in `codex.test.js` and `hardening.test.js` (and `trailmark.js` strips `--from=` before `memory.js` anyway); read helper return properties (`sandbox()` -> `{ base, memdir, ... }`) and check `offset + token.length <= MAX_SEARCH_LINE_SCAN` before running `--only`.
- Status: open

## 2026-12-02: Unanchored suffix regexes, unsliced fence/heading lines, unbounded file-times-byte product, and pre-NFC snippet token spans

- What went wrong: Round 1 review on `575ae42` (`Security` `af09e6e4`, `Regression` `f4e15623`, `Docs` `6510c01b`) found: (1) quadratic `O(n^2)` backtracking in `hm[1].replace(/\s+#+\s*$/, '')`, `/^#{1,6}\s+(.+)$/` and `/^ {0,3}(`{3,}|~{3,})(.*)$/` (when `U+2028` / `U+2029` sat after spaces or fence chars on raw `<= 4 MB` lines before `MAX_SEARCH_LINE_SCAN`), and `/[aeiouy].*[^aeiouy]e$/` in `stemSearchToken`; (2) `MAX_SEARCH_FILES * MAX_SEARCH_FILE_BYTES` (`2,000 * 4 MB = 8 GB`) and uncapped candidate retention (`rawLine` up to `4 MB` and `searchSnippet` run before `.slice(0, limit)`) had no total-byte or total-line cap; (3) `searchSnippet` scanned with `/[\p{L}\p{N}]+/gu` (splitting NFD `\p{M}` and `\p{Cf}` spans) and used `scan.toLowerCase().indexOf(qLit)` directly (drifting on `U+0130`), while `lines[0] === '---'` without checking `lines.indexOf('---', 1) > 0` left `inFrontmatter = true` on a leading horizontal rule.
- Why: Line-structure regexes were written with adjacent quantifiers (`\s+#+`, `[aeiouy].*`, `\s+(.+)$`) before slicing lines to `MAX_SEARCH_LINE_SCAN`, corpus limits were set per-file and by file count without bounding their byte/line product, and `searchSnippet` reused `SEARCH_TOKEN_RE` on unnormalized text.
- Rule going forward: slice each line to its scan cap before any structure check and parse fences/headings with linear character loops or non-overlapping character classes (never `\s+#+`, `[aeiouy].*`, or `\s+(.+)$` across `U+2028`/`U+2029`); bound total bytes and total lines alongside file count and per-file bytes, formatting snippets only after slicing to `limit`; include `\p{M}` and `\p{Cf}` when locating pre-NFC token spans in raw text and map case-folded offsets back when `.toLowerCase().length !== scan.length`; and check `lines.indexOf('---', 1) > 0` before treating line 0 `---` as YAML frontmatter.
- Status: open

## 2026-12-02: A plugin's installPath was taken for the folder its hooks run from

- What went wrong: in the rename session, `claude plugin list --json` gave the user's `installPath` as the cache copy that the installers' move deletes. The session told the user, as a CONFIRMED correction, that open sessions run from that copy, and the user chose how the delete should behave on that basis. A probe then showed a directory-marketplace plugin's hook running with `CLAUDE_PLUGIN_ROOT` set to the source folder, not `installPath`. The warnings written for the wrong claim were dropped before any commit.
- Why: `installPath` was read as where the plugin runs; it is where Claude Code keeps its copy. Where hooks run is `CLAUDE_PLUGIN_ROOT`, a different fact.
- Rule going forward: a claim about where a plugin runs rests on what a hook sees (`CLAUDE_PLUGIN_ROOT`, its own script path), seen in a probe, not on `installPath`. When a correction the user acted on turns out wrong, say so in the same turn and ask again.
- Status: open

## 2026-12-01: Prototype-key test put constructor on the matched line, overwriting Object.prototype.constructor in a plain-object mutant

- What went wrong: In `mutate-p0-2.cjs` (`task-1583`, `20/22` caught), `M1_plain_object_termStats` survived because the prototype-key test put `constructor` in both the query and the matched document line (so `termStats.set('constructor', { tf: 1, w: 1 })` overwrote `Object.prototype.constructor` before `termStats.get('constructor')` read it), and `M18_scope_validation_off` in `memory.js` survived because `store.js` threw `Error: --scope takes ...` and `uncaughtException` exited 1 with a stack trace while the test checked `status === 1` only.
- Why: Lowercasing turned `toString` / `valueOf` / `hasOwnProperty` into non-prototype keys and `/[\p{L}\p{N}]+/gu` stripped underscores from `__proto__`, leaving `constructor` as the sole `Object.prototype` token, which only reads `Object.prototype.constructor` when `constructor` is an unmatched query token on a candidate line (`4+` active query tokens); and a two-layer check (`memory.js` CLI + `store.js` library) needed assertions distinguishing `fail()` from an uncaught throw plus a direct `S.search` throw test.
- Rule going forward: for a `Map` keyed by lowercased word tokens, test `constructor` both on the matched line and as an unmatched query token on a multi-term hit so a plain-object lookup reads `Object.prototype.constructor`; for a validator present in both `memory.js` and `store.js`, assert clean `fail()` stderr (`!/\bat \w+/`) on the CLI and `assert.throws` on `store.js`, with one mutant per layer.
- Status: open

## 2026-12-01: Negative fixture line for heading-only query carried one of the query words

- What went wrong: Added `assert.deepStrictEqual(S.search(s.memdir, 'auth handshake', ...).map(h => h.line), [6])` to verify that a line with zero matched terms under `## Auth Handshake` does not match, while line 8 of `design-topic.md` read `'- unrelated bullet under auth'`, which carried the query token `auth` on the line (`matchedOnLine = 1`) and matched `[6, 8]` in run `20261201-212136-777`.
- Why: The negative control line's own words were not checked against the tokens of the new query added after it.
- Rule going forward: when adding a negative assertion against an existing fixture, check every line of that fixture for the query's tokens, stems, and `>= 4`-unit prefixes before running `--only`.
- Status: open

## 2026-12-01: Fixture line numbers shifted by +2 in an edit were adjusted by +3 by hand

- What went wrong: Replacing one frontmatter line with two and inserting one preamble line in `design-topic.md` (`handoff-checks.test.js`) shifted later fixture lines by `+2` (`7, 11, 15, 6, 18`), and adjusting the expected line numbers by `+3` by hand (`8, 12, 16, 7, 19`) failed run `20261201-211811-314`.
- Why: Expected 1-based line numbers were added up mentally instead of printed from the fixture array (`PLAYBOOK.md` "Writing code and docs" step 15).
- Rule going forward: print 1-based line numbers from the fixture array in a script (or compute `lines.findIndex(...) + 1` in the test) whenever inserting or deleting fixture lines, never by mental arithmetic.
- Status: open

## 2026-12-01: Literal substring fallback bypassed token and prefix boundaries on alphanumeric queries

- What went wrong: On the first `--only` run for P0-2 (`20261201-211155-291`), `S.search(dir, 'aut')` matched `'- refreshed tokens during authentication check'` instead of returning `[]` because `if (!isLiteral && !passesTokens) continue` let `lineScanLower.includes(qLit)` bypass token, stem, and `>= 4`-unit prefix boundaries even when the query had letter/digit tokens.
- Why: `isLiteral` was intended both as a `+2.0` phrase boost for token-matched hits and as a fallback for punctuation-only queries (`---`), and combining both into an unconditional OR bypassed `passesTokens` for short words (`aut` inside `authentication`, `not` inside `noted`).
- Rule going forward: when a ranked search combines token/prefix matching with a literal substring check, gate candidate admission by `passesTokens` whenever the query has letter/digit tokens (`activeTokens.length > 0`), reserving raw substring admission for zero-token punctuation queries (`activeTokens.length === 0`) and keeping `isLiteral` as a ranking boost only once `passesTokens` holds.
- Status: superseded (by 2026-12-02: Gating search admission on token or prefix match dropped CJK and camelCase substring hits)

## 2026-12-01: A process check counted the command it ran in

- What went wrong: before an `--only` run, a check for running release checks (`Get-CimInstance Win32_Process`, pattern built from parts) printed 3, and the run started anyway. All 3 were the Bash call itself: its `bash -c` wrappers carry the call text, which held `dev/release-check.sh`. Reproduced on Q141 (2026-12-01): a call with that text only in a comment matched 3 of its own processes.
- Why: the pattern is built from parts so the PowerShell line does not match itself, but the wrapper of the Bash call that holds both the check and the run does.
- Rule going forward: run the check in its own call (the PowerShell tool, or a Bash call without the script name), read the count, then start the run in a later call; a nonzero count is never ignored.
- Status: open

## 2026-12-01: S.inside copied from Codex overrode NET_PATH on POSIX backslashes and root workspaces, and path.win32.resolve read process.cwd on C:sub

- What went wrong: Round 2 found two gaps in `normalizeAntigravity`'s `args.Cwd` check (`91a28d0`): (1) `|| S.inside(path.resolve(firstWs), resolved)` overrode `NET_PATH.test(rawWd)` whenever `path.resolve` folded `rawWd` inside `firstWs` -- breaking `Task 3` off Windows on `'\\??\\UNC\\...'` (where `\` is a filename character) and accepting `'\\??\\UNC\\...'` under `'Z:\\'` on Windows or `'//...'` under `'/'` off Windows; (2) on Windows, `path.resolve(firstWs, 'E:sub')` skipped `firstWs` on another drive and resolved against `process.cwd()`.
- Why: `|| S.inside` was carried over from `normalizeCodex` (where the session's own `cwd` may sit on a share, unlike Antigravity where `firstWs` is never a share), and `path.win32.resolve` was assumed not to touch `process.cwd()` once `firstWs` is absolute.
- Rule going forward: never carry an `S.inside` network-share exception to a host whose workspace root refuses shares; check `args.Cwd` network prefixes with that platform's separators only, reject Windows drive-relative paths (`/^[A-Za-z]:(?![\\/])/`) before `path.resolve`, and run cross-platform path tests on Linux (WSL) as well as Windows before committing.
- Status: open

## 2026-12-01: A drive-letter test used E: while the checkout also sat on E:, so its mutant survived

- What went wrong: `M11_drive_rel_cwd_uses_process_cwd` survived (`12/13` caught) because the Windows `\sub` root-relative `Cwd` test in `antigravity-hooks.test.js` `chdir`ed to `path.parse(process.cwd()).root` (`E:\` on the Dev Drive) while setting `workspacePaths` to `E:\TestRepo\project`, so `path.resolve('\\sub')` and `path.resolve(firstWs, '\\sub')` both gave `E:\sub`.
- Why: the test hardcoded `E:` instead of picking a drive letter guaranteed to differ from `process.cwd()`'s drive (`C:`, `D:` on GitHub Actions, `E:` here).
- Rule going forward: a Windows test that distinguishes a target path's drive from `process.cwd()`'s drive picks a synthetic drive letter explicitly unequal to `path.parse(process.cwd()).root`'s drive (`Z:`, or `Y:` if on `Z:`).
- Status: open

## 2026-12-01: A test matched a CLI banner from memory and missed a colon

- What went wrong: a new test in `antigravity-hooks.test.js` parsed `trailmark.js handoff` stdout with `/version ([0-9a-f]{12})/`, and failed on the first `--only` run because the banner prints `[trailmark] handoff version: <id> (write it back with --base=<id>)`.
- Why: the regex was written from memory instead of reading `memory.js`'s `handoff` print line first.
- Rule going forward: before writing an assertion or parser against a command's stdout/stderr, read the exact `console.log` / `process.stderr.write` line in the script it calls (or existing test helpers that parse it), never from memory.
- Seen again 2026-12-01 (second sighting, `repro-round1.cjs`): a scratch probe called `.stdout.trim()` on `trailmark.js dir` instead of `.stdout.split(/\r?\n/)[0].trim()`, and failed on the first run because `dir` prints multi-line resolution details after line 1. Seen twice, so it is a promotion candidate for `PLAYBOOK.md` in a standalone promotions PR ("The lessons check" step 7).
- Status: open

## 2026-11-30: A handoff rewritten from its own printout grew a blank line on each write

- What went wrong: a helper took `trailmark.js handoff`'s output, changed one line and wrote it back with `write-handoff`; each of four writes added a trailing blank line (62, 63, 64 lines), and the char count stayed over the 5,800 limit.
- Why: the printout ends with a newline and the helper kept it, and `write-handoff` adds its own.
- Rule going forward: a helper that rewrites the handoff from its printout trims trailing whitespace and ends with one newline; check the line count against the read before writing.
- Status: open

## 2026-11-30: A round's code fix and test went in through heredoc scripts, and the commit was denied twice

- What went wrong: the round 3 fix to `agywatch.js` and its new test were written by node scripts sent in heredocs, which PLAYBOOK "Changing code" step 4 forbids for new code and tests. The commit that followed was denied twice by the lessons hook, because its `Lessons checked:` line sat inside a longer text before the call.
- Why: the exact-pairs script habit for wording edits was carried over to code, and the lessons line was written as part of a paragraph after a compaction, without rereading step 2 of the lessons check.
- Rule going forward: code and test edits go through the Edit or Write tool, even when they are small; after a compaction, reread PLAYBOOK's lessons check before the first gated call, and put the `Lessons checked:` line alone as the whole text before each gated call. The denial is a second sighting of the 2026-11-25 stored-as-thinking case, already in PLAYBOOK's lessons check step 2.
- Status: open

## 2026-11-30: Antigravity's CHECKPOINT rows are not all compactions, and the hook names another transcript

- What went wrong: the first scan for Antigravity compactions counted every `type: "CHECKPOINT"` row. One was a "# Browser Session Checkpoint" with no token fields. The brief's "515,084 input tokens" for a compaction was input plus cache read (3,020 + 512,064): `input_tokens` is only the uncached part. The hook payload's `transcriptPath` names `transcript_full.jsonl`, not the `transcript.jsonl` the brief named; it has the same token rows (263 of 263 in conversation bf7caf16).
- Why: the scan matched the row type the brief gave without listing what else that type holds, and it read a token field's meaning from its name.
- Rule going forward: before code keys on a row type in a host's log, list every content prefix and field set seen under that type across all local logs, and match the one wanted by its prefix (COMPACT_PREFIX in `plugins/trailmark-antigravity/scripts/lib/agywatch.js`). A token field's meaning comes from the rows around a known event (here the drop from 513,702 to 39,760 tokens after step 677), not from its name.
- Status: open

## 2026-11-30: A handoff write run from the scratchpad looked in the wrong memory folder

- What went wrong: a script that printed the handoff with one line changed ran `trailmark.js handoff` with the scratchpad as its working folder, so it read no handoff and refused ("old text not found once"). A later write, also run from the scratchpad, refused with "not set up for this repo". Nothing was written either time.
- Why: `trailmark.js` finds the memory folder from its working folder, and both were started where the script file was.
- Rule going forward: a helper that runs `trailmark.js` passes the repo as `cwd` (or runs from the repo), and a "not set up" refusal from a command meant for this repo is read as a wrong working folder first.
- Status: open

## 2026-11-30: The Edit tool wrote a line separator escape as the character itself, inside a regex literal

- What went wrong: in Q94, a new test's pattern was written as a regex literal with the escapes for U+2028 and U+2029 in it. The file got the two characters themselves, and Node failed the file with "Invalid regular expression: missing /": in JavaScript a U+2028 ends the line even inside a regex literal. A count of the lines with non-ASCII characters (14 before, 15 after) pointed at it.
- Why: INFERRED from the result, not traced in the tool: the Edit tool turned the `\u` escapes of its new text into the characters they name.
- Rule going forward: a pattern or string that needs U+2028 or U+2029 builds them at run time (`new RegExp('[\\n' + String.fromCharCode(0x2028, 0x2029) + ']')`), and after any edit whose text holds a `\u` escape, count the file's non-ASCII lines against the count before. The same holds for a script written with the Write tool: build such characters from code points (`String.fromCodePoint`, `chr()`), never from `\u` escapes in its text.
- Seen again 2026-11-30 (second sighting, Q94's F1 fix): a Python script written with the Write tool held `\uXXXX` escapes in a raw string; the file got the characters, and the script put eight invisible characters into `UNSEEN` in each `store.js`. `node --check` passed; the non-ASCII line count (3 to 4) found it. So the Write tool does this too, and a `\u{...}` escape was kept as written. PLAYBOOK "Writing code and docs" step 22 already says this for text sent through Edit or Write; it was not followed for a script's own text, and the step could name scripts (`chr()`, `String.fromCodePoint`) when it is next edited.
- Status: open

## 2026-11-30: A shared file's third copy was missed

- What went wrong: Q94's code edits went into `plugins/trailmark` and `plugins/trailmark-codex`, as `CLAUDE.md` "Conventions" names them, and not into `plugins/trailmark-antigravity`, the third copy since PR #160. CI's `cmp` list in `.github/workflows/tests.yml` names all three; reading it found the gap before any test run, and the Antigravity edits were made by hand and diffed against the Codex ones.
- Why: the copies were taken from the instruction file's wording, which predates the third copy, and not from the list the check runs.
- Rule going forward: before editing a file of a plugin copy, list its copies with `git ls-files '*/<file name>'`, not from a sentence that names them. The `for f in` loop in `tests.yml` names only the files that must match byte for byte, so it misses a file that differs per copy (here `memory.js` and `lib/store.js`; the docs reviewer of round 1 pointed this out). `CLAUDE.md`'s wording is the user's to change.
- Status: open

## 2026-11-30: The shared notes folder a task started from was gone

- What went wrong: Q94's brief named its scope notes at `side-session-notes/local_5685aa10-d282-45b6-80a0-1abe13b0cf77/q94/q94-start.md` in the app's data folder. At 00:06 on 2026-11-30 that whole folder was gone, with the plans of earlier tasks in it, and not in the Recycle Bin. 603 files were rebuilt into `E:/DevTemp/q94-recovered-notes` by replaying the Write and Edit calls of the session transcripts in time order; files that runs made (test outputs) could not be rebuilt.
- Why: NOT proven. The session that owned the folder shows it was archived and then unarchived near 23:58 on 2026-11-29 (INFERRED: that cleared its notes).
- Rule going forward: notes another session will start from (a brief's scope notes, a plan) are kept in a folder outside the app's session data as well (`E:/DevTemp/<task>-notes`), and a brief that names a notes file is checked for it before the work starts.
- Status: open

## 2026-11-30: One push that deleted eleven branches was refused with GH013

- What went wrong: one `git push origin --delete` of 11 merged branches was refused with GH013 "Repository rule violations" for every ref, though both rulesets target only `~DEFAULT_BRANCH` and the rules API listed none for those branches. One ref per push then went through (11 deleted, 00:01 to 00:03). The output filter had dropped GH013's reason lines (from Q94's scope notes, session b1005aa2's report; not re-run here).
- Why: INFERRED, not confirmed: a limit on how many refs one push may change (a push of 2 refs on 2026-11-27 went through).
- Rule going forward: delete remote branches one ref per push, and keep a refused push's full output.
- Status: open

## 2026-11-30: The Write tool turned a \uFEFF escape into the character itself

- What went wrong: `tools/install-check.js`, written with the Write tool, held a literal byte order mark where its source text had the escape `\uFEFF` in a regular expression. The non-ASCII count (PLAYBOOK "Writing") caught it.
- Why: the tool's text is decoded before it is written, so a `\u` escape meant for JavaScript became the character.
- Rule going forward: write such characters in code as `String.fromCharCode(0x...)` (or build the escape from parts), and run the non-ASCII count on every file the Write tool made.
- Status: open

## 2026-11-30: An installer end-to-end run in a session's folders met the installer's own permission refusal

- What went wrong: `install.ps1`, run from a test release in the scratchpad, in `E:\DevTemp` and in `%LOCALAPPDATA%`, refused each folder, and no migration was tested until the refusal line was turned off in the test copy.
- Why: the sandbox adds an AppContainer entry (S-1-15-3-...) to every folder the session makes, and `E:\DevTemp` gives Authenticated Users Modify; the installer rightly refuses both.
- Rule going forward: for an installer run in a session, plan for that refusal: turn it off in the test copy only, with a count that shows the edit was made, and list the permission check as untested.
- Status: open

## 2026-11-29: The Write and Edit tools turned a line separator escape into the character

- What went wrong: twice in the per-tool installer work, the escape for U+2028 typed into the Edit or Write tool's text was saved as the character itself. In `tools/install-check.js` it sat inside a regex literal, which broke it ("Invalid regular expression: missing /"). In a script that inserted a test into the three `handoff-checks.test.js` files, it landed in the tests as the character. Escapes for \n and U+0007 in the same text stayed as typed.
- Why: not known; the tools' text handling changes that one escape (U+2029 too, INFERRED from the first case, where both were in one regex).
- Rule going forward: in code passed through Edit or Write, write U+2028 and U+2029 as numbers (`String.fromCharCode(0x2028)`, or a code-point check such as `k === 8232`), never as an escape. After such an edit, print the line's code points with a script and check them.
- Status: open

## 2026-11-29: install.ps1, rewritten with the Write tool, lost its CRLF line endings

- What went wrong: after a full rewrite of `install.ps1` with the Write tool, the file had bare LF on all 446 lines, where HEAD had CRLF. `.gitattributes` (`* -text`) stores files byte for byte and its comment says the PowerShell and cmd scripts keep CRLF. Found by a script that counts CRLF and LF per file against HEAD, before any commit; converted back.
- Why: the Write tool saves the text it is given with LF.
- Rule going forward: after writing a `.ps1` or `.cmd` file whole, count its line endings against HEAD with a script and convert to CRLF before `--sums`.
- Status: open

## 2026-11-29: `agy plugin uninstall --help` ran an uninstall

- What went wrong: to read its options, `agy plugin uninstall --help` (agy on this PC, version not read) was run, and it printed `Uninstalled plugin "--help"`. Nothing was removed: the 10 folders under `~/.gemini/config/plugins` matched the 10 names `agy plugin list --json` printed, and `trailmark-antigravity`'s folder time was older than the command.
- Why: agy's subcommands take `--help` as a plugin name, not as a flag. Only `agy plugin --help` prints help.
- Rule going forward: read an agy subcommand's options from `agy plugin --help` or the docs, never `<subcommand> --help`; treat any CLI's state-changing subcommand as live until its help has been seen to print without acting.
- Status: open

## 2026-11-29: The workflow limits check failed a comment that held the word minutes

- What went wrong: a new comment above "Checks added in 0.4.5 (both copies)" in `tests.yml` gave its limits as "30 minutes", and `node dev/check-workflow-timeouts.js` failed it: "names timeout or minutes outside the one shape this check reads". The job limit's comment higher up holds "minutes" and passes.
- Why: the check's `isBlank` (`check-workflow-timeouts.js:46`) counts a comment line as blank, so comment lines after a `run: |` block (here the watchdog step's) are read as inside it, and the full-line comment skip (`:128`) applies only outside a block. Inside one, any line with `timeout` or `minutes` is a fault.
- Rule going forward: a comment in a workflow that follows a `run: |` step writes "min", not "minutes", and never "timeout"; run `node dev/check-workflow-timeouts.js` after each edit of a workflow, comments included.
- Status: open

## 2026-11-29: A log filter by step name found nothing in a run whose logs carry no step names

- What went wrong: to check PR #161's run for the Antigravity steps, a script kept the log lines whose step column named each step. Its control, PR #160's run 46229754439, where the second step had failed 2 of 15 on six jobs, gave 0 hits: every line of those logs reads `UNKNOWN STEP` in that column, while run 46281586545's logs carry the names.
- Why: `gh run view --job <id> --log` fills the step column for some runs only, and the script assumed it always does.
- Rule going forward: split a job log into steps at its `##[group]Run <command>` lines and pick a step by its command (here the TAP file it writes), not by the step column, and run the script on a run with a known failure before reading its 0 as a pass.
- Status: open

## 2026-11-29: The lessons hook denied the second of two parallel Edits after a fresh line

- What went wrong: a `Lessons checked:` line went right before two parallel Edits of `.github/workflows/tests.yml`. The first passed and the second was denied, so it was sent again after a new line. This is the second sighting of "The lessons hook let one of four parallel edits through and denied three" (2026-11-25), and it breaks that entry's note that a fresh line before a batch lets the batch through.
- Why: HYPOTHESIZED, not traced in `lessons-gate.mjs`: the hook looks for the line after the newest call before the current one, and in a parallel batch the first call already counts as that call.
- Rule going forward: one gated call (an edit, a commit, a push) per message, each after its own `Lessons checked:` line. Seen twice, so it is due for a PLAYBOOK step in a PR of its own ("The lessons check" step 7).
- Status: open

## 2026-11-29: gh event listen is refused on this account

- What went wrong: PR #162's session planned to wait for CI and the gate with `gh event listen`, and the command failed with HTTP 403. Re-run here on 2026-11-29 (gh 2.106.0, `--resource` PR #162 `--event com.github.pull_request.state.changed.v1`): "event subscriptions are in preview and not enabled for this account: HTTP 403: Event subscriptions are not enabled for this account".
- Why: the command needs a preview GitHub has not turned on for this account.
- Rule going forward: no session relies on `gh event listen` to wait for CI or `auto-review/gate`. A session ends its turn naming who acts next and what triggers it, as "At each milestone" step 8 says, and reads the PR's state when it is next started.
- Status: open

## 2026-11-29: A reviewer's severity label was taken as given

- What went wrong: in PR #162's round 1, the Sonnet docs reviewer rated the `SECURITY.md` sentence on `ANTIGRAVITY_HOME` COULD BE CLEARER, and it was deferred. The reviewer's own evidence (`lib/transcript.js:108-122`) showed the sentence contradicted `lib/transcript.js:109`, which makes it WRONG under `CLAUDE.md` "Reviews". The gate's round 1 rated it WRONG (docs-1), and it was fixed in cfa9451.
- Why: the label was read and the evidence under it was not.
- Rule going forward: before a finding is deferred, its label is checked against its own evidence: a doc sentence that the cited code contradicts is WRONG whatever the reviewer called it.
- Status: open

## 2026-11-29: Step times went into the notes before a script printed them

- What went wrong: the RS-T-agyposixfixtures notes gave each CI step's time, worked out by hand from the API's start and end times. A `jq` run made after the edit printed the same nine pairs, so nothing was wrong, but the order was.
- Why: the times looked like simple subtraction, so the print was skipped.
- Rule going forward: "Writing code and docs" step 15 names counts and lists, and this extends it to durations: a duration goes in after the command that prints it, never before. Until step 15 says so itself, follow this entry for durations.
- Status: open

## 2026-11-29: ChatGPT Desktop did not ask to trust the hooks again after a CLI reinstall

- What went wrong: after `codex plugin remove` and `codex plugin add` of trailmark-codex, ChatGPT Desktop did not ask to trust the hooks again. The user had to open its Settings, Hooks configuration, and trust each hook by hand (CONFIRMED by the user on 2026-11-29, not re-run here). `MANUAL.md` section 12 step 4 and `plugins/trailmark-codex/README.md` "Updating" say "Trust the hooks again when Codex asks", so a user following them waits for a prompt that may not come.
- Why: the docs were written from the app's Upgrade path, where Codex asks; the CLI reinstall path was not tried.
- Rule going forward: a doc step that waits for a host prompt names where to do it by hand when the prompt does not come, and each install or update path the docs offer is tried in the host before the step says the host asks. The doc fix is RS-D-codexretrust, for the next docs PR.
- Status: open

## 2026-11-28: An output shape change missed the shared test's adapter

- What went wrong: security-1's fix moved the launcher's user warning into `metadata.user_markdown`. The new tests passed with `--only`, but `--sums --quick` then failed 5 handoff-checks tests in the Antigravity copy, so the batch was redone.
- Why: the readers of `translateHookOutput`'s answer were looked for in scripts only. `hookAnswer` in the shared `handoff-checks.test.js` reads that shape too.
- Rule going forward: before changing what a function returns, grep every reader of the shape, tests and test adapters included, and run the tests that use them with `--only` before the full check.
- Status: open

## 2026-11-28: A cleanup command with an unguarded rm -rf $VAR was blocked

- What went wrong: a one-shot proof command ended with `rm -rf $R/$d` in a loop. Claude Code's safety check refused the whole command, since an empty variable would make it a removal at the root, so the proof had to be run again.
- Why: the cleanup was written as a plain variable path, though the folders to remove were known from a listing taken in the same command.
- Rule going forward: every `rm -rf` with a variable in its path uses `"${VAR:?}"` for each variable, or a literal absolute path.
- Status: open

## 2026-11-28: A reviewer's failing runs pruned older release-check output

- What went wrong: the round 2 security reviewer ran seven deliberately failing `--only` runs, and `release-check.sh`'s retention (the 20 newest failed and 20 newest passing runs) deleted 11 older run folders under `E:/DevTemp/trailmark-release-check`.
- Why: the brief told the reviewer to clear its own temp folder, but not that its runs share the release check's output folder and its retention count.
- Rule going forward: a review brief that has the reviewer run failing tests says that run folders under the release check's output are shared and pruned by count, and asks the reviewer to name any it needs kept before it starts.
- Status: open

## 2026-11-28: An inline node -e with escaped quotes found its old text 0 times

- What went wrong: an exact-pair edit written inline as `node -e "..."` in the Bash tool matched its old text 0 times, because the shell ate a level of the escaping around `B's`. The script's own count check stopped it before it wrote anything, so it only needed a redo.
- Why: CLAUDE.md "Windows notes" already says an inline command loses backslashes and the script belongs in a file, and it was not followed for a one-line change.
- Rule going forward: any edit script with quotes or backslashes in its text goes in a scratch file, even a one-line one.
- Status: open

## 2026-11-28: A claim about one function was made without reading its caller

- What went wrong: the report said the milestone notes never reach an Antigravity session, because `translateHookOutput` returns `{}` for `milestone`. The user pointed out that `hookMode` (`trailmark.js` lines 428-437) queues the hook's `additionalContext` for the next PreInvocation before that line runs; only a `systemMessage` is not queued.
- Why: the claim was read off one function, and its CONFIRMED label covered only what that function returns, not what reaches the session.
- Rule going forward: a claim about what reaches the user or the model follows the output from the hook's call site to where the host receives it, and its label says which part was read.
- Status: open

## 2026-11-28: A handoff's proposed test adapter covered one reader of seventeen

- What went wrong: HANDOFF_REPORT.md section 6.4 said that changing `start()` in the shared `handoff-checks.test.js` would fit it to the Antigravity copy. The baseline run (76 of 241 failed) showed 72 failures at the `init --force` line of `sandbox()`, one at the hooks-file path, one at a source-text match and one at an agent-name regex; `hookSpecificOutput` is read directly in 14 places besides `start()`.
- Why: the proposal was written from the code, not from a run of the copy it was for.
- Rule going forward: before building on a handoff's fix for failing tests, run the failing suite and group the failures by the line they stop at (`grep -oE 'test.js:[0-9]+' only.tap | sort | uniq -c`); fix by cause, not by test name.
- Status: open

## 2026-11-25: A bot's edit of the PR body ran the gate and replaced a running review's pending status

- What went wrong: on PR 153 (d3fdbb3) and PR 158 (7d4420b) the gate read "no finished review" twice while the review ran, and on PR 137 (b0fa019, observe mode) five times. Each read was taken as the review's result until its own verdict came.
- Why: the gate job's `if` admits every same-repo event, and in a run that reviews nothing (Cursor Bugbot's edit of the body, a comment) `needs.review.result` is "skipped". That job wrote its decision over the pending status the running review had set. The tests ran each job alone, never the sequence GitHub produced.
- Rule going forward: a job that writes a shared status first checks whether a newer writer of the same object can still be running, and its test replays the event sequence that was seen (pending, an event that does no work, then the verdict), with the real step under bash.
- Status: open

## 2026-11-25: A name pattern for the gate's tests ran no test

- What went wrong: `dev/release-check.sh --only 'Q89'` for the new tests in `dev/review-gate.test.js` ran none and failed with "no test ran" (2 s).
- Why: a name pattern reaches the plugin suites only; a `dev/` test file goes by its path, as "`--only '<name>'` passed a dev/ test that never ran" (2026-11-21) and `CLAUDE.md` say. The pattern came from the plugin habit. Its third sighting; the check now fails where it once passed.
- Rule going forward: none new. A `dev/` test is run with `--only <file>`, and its new names are read in the kept TAP.
- Status: open

## 2026-11-25: The lessons hook let one of four parallel edits through and denied three

- What went wrong: after a `Lessons checked:` line, a Read and then four parallel Edits of `dev/review-gate.js`, the first Edit passed and the other three were denied. A fresh line written right before three parallel Edits let all three through.
- Why: HYPOTHESIZED, not read in the hook's code to the end: the hook looks for the line relative to the calls before the current one, and a call between the line and the batch changes what it finds.
- Rule going forward: write the line as the whole text right before each batch of edits, with no other call between them, as "A lessons line in a paragraph before a tool call was stored as thinking" (2026-11-25) says.
- Status: open

## 2026-11-25: A PR went up without the body sections the gate requires

- What went wrong: PR 156's body was written in an older PR's shape (What changed, Reviews, Checks). The review gate's first finished status on 02e3547 failed with "PR body section empty or missing: Testing, Risk, How to revert", and the PR waited on it until the supervisor read the status.
- Why: `.github/pull_request_template.md` holds the three sections, and `gh pr create --body-file` does not use it. Nothing in the session's PR step ran the gate's `sections()` on the body.
- Rule going forward: a PR body starts from `.github/pull_request_template.md`. Before `gh pr create` or `gh pr edit`, the body file goes through `sections()` of `dev/review-gate.js` on `origin/main` (`q70/q70-body-sections.js` in the sessions' notes folder does it, read-only) and shows none missing.
- Status: promoted to PLAYBOOK ("Pushing and CI" step 5)

## 2026-11-25: A check run during the app's restart failed at process start

- What went wrong: Q70's `--sums --quick` run 5 on 02e3547 failed 147 of 474 handoff-checks tests: 139 at `git init -q`, with no more in the message, and 6 where a child exited 3221225794 (0xC0000142). Run 6 on the same commit passed.
- Why: the run's summary was written at 17:16:27, and new MCP server processes started at 17:16:28, when the desktop app restarted. That processes could not start during the restart is HYPOTHESIZED, not proven; it fits the exit code.
- Rule going forward: when a run fails at process start (`git init -q` with no more in the message, or exit 3221225794), compare the run's window with process start times (`Get-CimInstance Win32_Process`) before reading code, then rerun once on the same commit. Report both runs and keep the failed run's folder.
- Status: open

## 2026-11-25: A regex in a test held two curly quotes, and the commit script stopped it

- What went wrong: the `AFTER` pattern of Q70's round 1 batch in `handoff-checks.test.js` held U+2018 and U+201F as characters, where the edit was meant to write the escapes for them. `--sums --quick` passed on it; the commit script's scan of the added lines stopped the commit. The pattern was rebuilt with `String.fromCharCode`, and `--sums --quick` ran again (15 minutes).
- Why: which step turned the escapes into characters was not found (HYPOTHESIZED: the edit tool's input). `dev/release-check.sh` does not scan added lines for non-ASCII; only the commit script does, after `--sums`.
- Rule going forward: a test that needs a non-ASCII character builds it with `String.fromCharCode`, as the file already does for `Q`. After an edit of code, scan its added lines for non-ASCII (`git diff | grep '^+' | LC_ALL=C grep -c $'[^\t -~]'`) before `--sums`.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 22, with the escape entries of 2026-11-07, 2026-11-21 and 2026-11-24)

## 2026-11-25: A scan that read more of Markdown let more through

- What went wrong: Q70's first build of the skill scan (4d3336e) read code spans per paragraph and read `<pre>` blocks, to catch gaps that Q62's round 3 listed. Review round 1 found that the wider reading let through shapes that f885821's line-by-line scan refused: an odd backtick earlier in a paragraph shifts how the spans after it pair, text before `<pre>` on its line was dropped, and a `<pre>` named in a span turned span reading off for the rest of the file. It also refused likely edits that f885821 passed. None of the 12 skills held such a shape, so every test passed.
- Why: each new reading answered a sample in hand, and a reader of Markdown has more cases than the samples; each case it gets wrong is a miss. The tests ran the new reader on the skills and the new samples, not on the old reader's neighbors. A second sighting of "A check listed the characters a copy can lose, and each review found more" (2026-11-25), which makes that lesson a promotion candidate for Q78.
- Rule going forward: a check that reads a format reads only the part it can read exactly, refuses the rest by name, and is run over the real files first to show they hold none of what it refuses. Before a new reading replaces an old one, both run over the old samples and a list of neighbor shapes, and every shape the old one refused and the new one passes is read before the commit.
- Seen again 2026-11-25: round 1's fix read text after a command's span when it started with a listed character (`AFTER`), and round 2 found that 4d3336e refused text starting with a dash, a bracket, a digit or another quote mark, which `AFTER` let through. Round 1's repro ran the new samples on 4d3336e's scanner, not 4d3336e's refusals on the new one. The route test also said it read fences as the curlyquote scan does, and split lines another way. Round 2 lists what is sure prose instead (`PROSE`) and the route test now splits a skill's lines as the curlyquote scan does.
- Seen again 2026-11-25 (PR 156, the review gate's round 1, note 3): round 2's `read` tagged fence lines, and the route test returned early on them, so a route sentence on a fence line, which f885821's test read, passed. Round 2's plants ran the new reading's cases on the old test, not the old test's reach on the new one. A third sighting, so this rule is a promotion candidate for Q78.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 23)

## 2026-11-25: A Lessons checked line was stored as thinking, and the gate denied six pushes

- What went wrong: the lessons-learned hook denied the push of PR 153's merge commit d3fdbb3 six times. Each time the session believed it had written a visible `Lessons checked:` line, and it first reported so. The transcript held none: one mention sat in backticks, which the hook skips on purpose, and three messages whose text held the line were stored as thinking records with no text record. A message whose text was one line was stored as text, and the push passed at 14:19:44.
- Why: the session judged its output by what it meant to write, not by what the transcript held, and retried before it read the hook's code. Why the longer text was stored as thinking was not found (HYPOTHESIZED: the app, not the hook).
- Rule going forward: before a gated commit or push, write the `Lessons checked:` line as a short line of its own. After a denial, read the turn's records (`q69-hook-shape.js` in the sessions' notes folder, `q69/`) and the hook's code before any retry, and report the line as written only once a text record holds it.
- Status: promoted to PLAYBOOK ("The lessons check" step 2)

## 2026-11-25: GitHub writes that returned an error had landed

- What went wrong: on PR 153, between 10:44 and 10:50, GitHub's API answered writes with a 504, an HTML error page or an empty response. The 504 and the HTML page still created their comments; the empty response created nothing. Thread resolves failed then and worked at 11:29. A retry on the error alone would have posted twice.
- Why: an error from a write does not say whether the write happened.
- Rule going forward: after a GitHub write that errors, read the target (the comment list, the thread's state) before any retry. A post is retried only when the read shows it missing; a resolve may be repeated.
- Status: promoted to PLAYBOOK ("Pushing and CI" step 5)

## 2026-11-25: write-handoff from the scratchpad was refused

- What went wrong: `write-handoff --from` run with the session's scratchpad as the working folder exited 1 and wrote nothing.
- Why: the launcher finds the memory folder from the working folder's repo, and the scratchpad is in no repo.
- Rule going forward: run trailmark commands from a folder in the repo whose memory they write (the PR's worktree), and give scripts by their full path.
- Status: open

## 2026-11-25: A lessons line in a paragraph before a tool call was stored as thinking

- What went wrong: in the Q85 session (64b5dcb7) the lessons line, written as visible reply text with a paragraph around it before a Bash call, reached the transcript only as a `thinking` block that paraphrased it without the words "Lessons checked:" (175 characters at 19:23:42Z). A retry with a short paragraph and a one-line line went the same way (189 characters at 19:24:46Z). The session that had Q85 before could make no Edit for the same reason (from the supervisor's brief for Q85, not re-checked here). The times are the transcript records' own timestamps (UTC), and the lengths come from a read-only script over that transcript.
- Why: NOT proven. Text of several sentences before a tool call was stored as a paraphrase in a `thinking` block; short status lines without the phrase were kept as `text`. The lessons hook reads only `text` blocks.
- Rule going forward: before an Edit, Write, commit or push, write the single line `Lessons checked: <names>` as the whole text before the call, with no paragraph around it, and read the transcript once (a `text` block that starts with it) before the first Edit. The one-line form was stored as `text` here (19:26:25Z), and every Edit after it went through.
- Seen again 2026-11-30 (from Q94's scope notes, session b1005aa2's report; not re-run here): a lessons line after a paragraph was denied before a push; the line alone passed. The PLAYBOOK step stands.
- Status: promoted to PLAYBOOK ("The lessons check" step 2)

## 2026-11-25: A check listed the characters a copy can lose, and each review found more

- What went wrong: the fix for the gate's finding on PR 153 (d9c5fa4) tested a line for the heredoc end marker after dropping control characters and taking two classes of character (Cf, Default_Ignorable_Code_Point) off the line's front. Review round 3 on 64b7e98 found two ways past it, and run 21 confirmed both here: a character of those classes inside the word (`JBMEM_<U+200B>EOF_...`), and a character in front that is in neither class (U+2800, a combining mark). The supervisor chose an allowlist: every character but tab and printable ASCII out of the whole line, then the test. My first build of that escaped the line first, and the escape puts a backslash after a fullwidth less-than sign, so a marker behind that sign passed the test while the file held no backslash. That was found while reading `escapeTags` for a mutant that takes the escape out (it read PASS), before any commit, and a probe confirmed it. None of these forms was pushed.
- Why: each form answered the repro in hand (a character in front) and not the question the check exists for: can this line become the marker when a copy loses or changes characters. A list of classes that can be lost has no end. The notes also said `store.js` and `gitfacts.js` "already use those two classes together", and their classes hold U+2800 and marks as well (read after the review; a second sighting of "A comment said two readers of the frontmatter agree, and they differ", in the notes this time). The supervisor's first wording ("Cf characters off the front") could be read as the line's front or the whole line, and it was not asked back. In the first build of the allowlist a step of the old form, the escape, was kept without asking what it changes once the strip follows it.
- Rule going forward: when a check asks whether a text can turn into a fixed ASCII word after a copy, keep only the characters sure to survive (printable ASCII and the white space the check counts on), take the rest out of the whole stored text, and test what is left: no list of what may be lost. Its rows put a character in front of the word, inside it, at each edge of the kept range, and one that shows (the cost), with a control that white space in front is kept. A step carried over from an older form gets a mutant that takes it out, and when that mutant passes, what the step changes is read before it stays. An instruction that reads two ways is asked back before the build.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 23, with "A scan that read more of Markdown let more through")

## 2026-11-25: A new list of stored lines skipped the function that makes them safe to copy

- What went wrong: Q69's exit 4 refusal lists the lines a text left out and tells the session to put each back word for word. It printed a line through `escapeTags`, which drops control characters, and not through `handoffShown`, which also indents a line that then starts with `JBMEM_EOF`. The checkpoint skill passes the text in a heredoc that ends at `JBMEM_EOF_<session ID>`. So a stored line of an escape character and that marker was listed as the bare marker, and put back it ended the heredoc early: the line after it ran as a shell command. Review round 1 read the list and called it clean. The PR's review gate found it on 99b3578, and a test that runs the skill's own command with bash showed it. Behind it sat an older gap: the write's check read the text as sent, so the marker was saved with a control character or a character that shows as nothing in front of it.
- Why: the list was judged as a display, by the characters it prints, and not as text a session is told to copy into a command. `handoffShown` was written for that copy, and the new printer was not read beside it.
- Rule going forward: when new output prints stored text that a session is told to copy, write down where the copy goes next (a heredoc, a quoted argument, a file) and send the text through the function the older printers of that text use. Its test takes the output through that next step as the skill runs it, with a line built to break it. A check of a text and the display of that text test a line in the same form.
- Seen again 2026-11-25 (second sighting, Q69's review round 4 on 4400d50, Fable): the batch chose on purpose to test the stored line in the write and the escaped line in `handoffShown`, and the other side was missed, an escape that adds a printable backslash. A stored U+FF1C or U+FE64 in front of the end marker is shown with a backslash after it and no indent, where the write refuses the line (CONFIRMED by Fable, not re-run; RS-S-q69shownform in `dev/release-state.md`).
- Status: promoted to PLAYBOOK ("Writing code and docs" step 24)

## 2026-11-25: A fix closed the route a test of the same batch used for its setup

- What went wrong: the heredoc test of Q69's second batch had a session save an escape character and the end marker through the launcher. The root fix that joined the batch refuses that write, so the test's own control step failed before the code under test ran. The test was changed: the session saves the line indented, and the test puts the control character into the file in place of the indent.
- Why: the test was written for the first form of the fix, and the write's check was changed after it. The batch's own new tests were not read for texts the new refusal stops.
- Rule going forward: none new; "A test set up a state through the writer that the writer can't produce" (2026-11-23) holds, and this is its second sighting. Its step for `PLAYBOOK.md` waits for the promotions PR (Q78).
- Status: promoted to PLAYBOOK ("Testing" step 22)

## 2026-11-25: A mutant's new text was a part of its old text, and the run stopped on the script's own check

- What went wrong: the first mutation run on Q69's guard-off code ended with exit 7 at its third mutant ("the mutant did not apply as meant"). That mutant took `guardOff` out of the result, so its new text (`archived: arch, warning,`) was a part of its old text, and the script's check, which counts the new text after the write, read the same count as before the write. Two mutants had run. The other eight waited for a second run, and the first run's clone and temp folder were left behind (removed by name afterwards, and checked gone).
- Why: the check of "Escapes in a test's source didn't survive the edit (batch S)" (2026-11-07), which counts the new text, can't tell a mutant that only removes text. The list of mutants was not read for that shape before the run.
- Rule going forward: a mutant's new text holds something its old text lacks (one that removes text puts a marker value in its place), and the mutation script checks every entry for that before its baseline run, so a bad entry stops the run before any test time is spent.
- Status: open

## 2026-11-25: A background run was started with a time limit of ten minutes

- What went wrong: the `--sums --quick` run on Q69's batch takes about 16 minutes, and it was started in the tool's background mode with a timeout of 600,000 ms passed beside it. Whether that limit stops a background run was not known when the run started. The run's own end line reads exit 0 after 16 minutes, so this one was not cut. A cut run would have left the batch untested.
- Why: the timeout was typed from habit, as for a long foreground command.
- Rule going forward: a run started in the tool's background mode gets no timeout parameter. Its own start and end lines are what count, as "A check in the background ended with no result line" (2026-11-13) says.
- Seen again 2026-11-25 (second sighting, Q77): both `--sums --quick` runs of Q77 went to the background with a timeout of 600,000 ms beside them. The first ran 20:05:50 to 20:18:56 and its end line reads exit 0, so it was not cut. The lessons check before the runs named other rules and not this one. A second sighting, so this rule is a promotion candidate for Q78.
- Status: promoted to PLAYBOOK ("Testing" step 2)

## 2026-11-25: A name pattern meant for every test of an item left out one test

- What went wrong: run 11 of Q69's batch was planned and noted as "every Q69 test". Its pattern held `\(Q69\)`, and the eleventh test's name ends "(Q69, a known limit)", so the run did not select it. The run read PASS, and the gap showed only when its Q69 `ok` lines were counted (20, where 22 were expected).
- Why: the pattern was written when every tag was a bare "(Q69)", and it was not read again when a test with a longer tag was added. The PASS line was read before the names.
- Rule going forward: a pattern run that stands for a set of tests is read by name against the list of that set (`grep -c` of each name in the kept TAP) before its PASS counts for the set. A second sighting of "`--only '<name>'` passed a dev/ test that never ran" (2026-11-21); its step for `PLAYBOOK.md` waits for the promotions PR (Q78).
- Status: promoted to PLAYBOOK ("Testing" step 1)

## 2026-11-25: A heading's time in the notes was written before the clock was read

- What went wrong: a section heading of Q69's plan file said "State at 04:22" and "started about 04:21" for a run whose own lines read 04:20:08 to 04:20:29. The next section corrected it.
- Why: the heading was typed with the section's text, and `date` was not run in that step.
- Rule going forward: none new; the rule of "Times in a status and in notes were written from memory" (2026-11-24) holds, and this is its second sighting. Its step for `PLAYBOOK.md` waits for the promotions PR (Q78).
- Status: promoted to PLAYBOOK ("At each milestone" step 7)

## 2026-11-25: A new check read its input with a read that fails without a word

- What went wrong: Q69's guard read the state file with `readState`, which gives an empty state for a file that can't be opened or does not parse. A state file held open by another program for 1.5 s, or one that was not JSON, turned the guard off for that write: exit code 0 and no message (review round 1, Fable's F3, re-run here on the batch).
- Why: the read was the one at hand, and the tests of the guard broke the lists inside the state file, never the read of the file itself.
- Rule going forward: when a check rests on a read, write down what a failed read does (refuse, or go on and say so) before the code, and test a text that does not parse and a file that can't be opened, each beside a control. A check that goes on says so where the user sees it and in the log. The supervisor called it the same fail-open shape as one just fixed in the review gate (marker tm-0412; not checked here against the gate's notes).
- Status: open

## 2026-11-25: A comment said two readers of the frontmatter agree, and they differ

- What went wrong: the comment on `ownableLines` in Q69's batch said the frontmatter's fence is read "as ensureFrontmatter and stampUpdated read it, so this agrees with what a save writes". `ensureFrontmatter` ends the frontmatter at any line that starts with `---`, and `stampUpdated` at a line that is exactly `---`. Fable's round 1 probe showed the difference with an end line that has a space after the dashes (RS-S-q69fence).
- Why: the two functions were named together without their tests for the end line being compared (the first is a regex, the second an exact match).
- Rule going forward: a comment that says code agrees with other code is written after each function it names was read at the lines that decide it, and it says how they differ where they do.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 12; its second sighting is in the Why of "A check listed the characters a copy can lose, and each review found more")

## 2026-11-25: A guard compared a line with the file, and sessions copy the line from a display that changes it

- What went wrong: Q69's guard hashed each handoff line as the file has it. A session composes its text from what `handoff` prints, and that output escapes tag-like text and drops control characters (`memory.js` `handoffShown`). So for a line of another session that held a closing tag, a role tag or a control character, a text copied from the output counted as leaving the line out: exit code 4, and exit code 4 again when the line was put back as the refusal listed it or was marked `[done]`. Review round 1 found it twice (Opus's F1 and Fable's F1; re-run here on 4fbbb8e with Opus's script, four cases of four). The ninth test, written to run the skills' own commands beside a second session, passed: its lines were plain text, which the display prints as it is.
- Why: the list of who sends the input (the lesson "A new refusal met three older tests and a skill's own step before its senders were listed") named the routes, not what each route does to the text on its way to the session. The test's lines were written by hand, not picked from what the display changes.
- Rule going forward: before a check compares a text a session sends with a text in a file, list every step between the file and what the session is shown (here an escape and a dropped character), and compare in the form the session sees. A test of that round trip has a line that each such step changes, with a control that the shown form differs from the stored one and comes out the same when shown twice. Each place the code uses the shown form gets a mutant that takes it away there alone.
- Status: open

## 2026-11-25: A new refusal met three older tests and a skill's own step before its senders were listed

- What went wrong: Q69 makes `write-handoff` refuse a whole text that leaves out a line another session wrote (exit code 4). The first run of the touched tests on the fix failed in "version check: a write needs a base, a stale base is refused with a diff, a merged write goes through" (run 2), and a wider run failed in two more, "0.3.3 Updated line: ..." and "short session IDs: ... (RS-D-codexshortid)" (run 2b): each sent such a text as a second session. The skill that sends the text for real, checkpoint's step 3, still said only "Compose the complete new handoff from the template below". That gap was found after the supervisor asked for an end-to-end run of the checkpoint path beside a second session (marker tm-0228), not before.
- Why: the plan listed the tests that match the changed messages and skill words, not the tests and skills that send the input the guard refuses. The first finder for those tests (`q69-two-session-tests.js` in the sessions' notes folder) looked for tests that name two sessions. A test whose first writer is the helper's default names one, so a second finder (`q69-second-writer.js`) reads for a write by a session other than the default.
- Rule going forward: before the first run of a guard that refuses an input, list who sends that input: every test that writes as a session other than its helper's default, and every skill step that tells a session how to make the text, in both copies. Each skill route gets a test that runs the skill's own command beside the case the guard is for and ends with exit 0.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 8, with "A review fix refused a route another client needed", 2026-11-24)

## 2026-11-25: A read-only check went in as an inline node -e

- What went wrong: checking the PR 111 `/ship` comment, a session ran `shipParts` through `node -e` with the code inline in the Bash tool, before running the lessons check for the step. It printed a false comparison of the parsed signature with the `sed` copy, a result nothing was built on; the `ssh-keygen -Y verify` run that followed was the check.
- Why: the step looked read-only and small, and the lessons check was run only at the next code change.
- Rule going forward: none new; "Constraints and known limits" already says every script, a read-only one included, is written to a file with the Write tool and run from there, and the lessons check comes before a probe too.
- Status: promoted to PLAYBOOK (seen again; the step stands)

## 2026-11-25: A playbook step in a batch turned a medium PR into a high one

- What went wrong: batch r7 of PR 151 (4df7b10) promoted a lesson and added its step to `PLAYBOOK.md`. `dev/risk-tiers.json` rates that file high, so the next push would have made the PR tier high, and its merge would have waited for the owner's signed `/ship`. It showed two batches later, in a run of the tier step's `classify()` on the whole diff that the supervisor asked for before the push.
- Why: the tier was read from the label on the pushed head and not again for the commits made after it. The promotion rule was followed without reading what a change to that file does to the PR's tier.
- Rule going forward: before a commit, read its files against the high rules of `dev/risk-tiers.json`, and before a push run `classify()` of `dev/tier.js` on `origin/main...HEAD` (`q62/q62-tier-check.js` in the sessions' notes folder does it, read-only). A lesson's step for `PLAYBOOK.md` does not go into a PR meant to merge at low or medium. The lesson stays open, and its step goes with the other waiting promotions into a PR that changes `PLAYBOOK.md` alone, which the owner merges after a signed `/ship` (the supervisor, 2026-11-25, marker tm-2434).
- Status: promoted to PLAYBOOK ("The lessons check" step 7 and "Pushing and CI" step 5)

## 2026-11-25: Notes copied a reviewer's claim past the correction in its own report

- What went wrong: the notes commit of PR 151 (13e7208) said of a mutant that "it has no input the tests should catch it with". The reviewer's report says so in its body, and under its Cleanup heading it says the probe did not compare the two texts for all 66 characters. The same commit pointed at "the bullet above" for a label that is in another bullet, and wrote "every line PASS" for a run with one SKIP line. A docs pass found the three.
- Why: the notes summed up the Cleanup section in one sentence ("None changes a finding") and did not read it against each claim taken from the report's body. The two other sentences were written without the bullet and the saved output open beside them.
- Rule going forward: before a reviewer's claim goes into the notes, read the report's corrections (a Cleanup or errata section) against it. A pointer names the bullet it points to, and a sentence about a run's lines is read against the saved output, line by line.
- Status: promoted to PLAYBOOK ("Writing code and docs" steps 10 and 15, with "A doc line said how a probe ran without the probe's script being read", 2026-11-23; "A record gave one reading for three cases, and a rule's reach without its skips", 2026-11-15, stays open, since its search for each case a repro names is in no step)

## 2026-11-25: A count of tests failing on the parent hid a changed test that passes there

- What went wrong: the notes and the commit message of batch r8 of PR 151 gave "6 failed of 12" and "8 failed of 12" for "the new and changed tests" on the parent's code. Of the 12, two are a test the batch does not change, and on Linux two more are a changed test that passes on the parent, because it accepts a stop as well as an answer. The reviewer found it from its own run of the same check.
- Why: the entry "Two new tests passed on the parent, counted as a total" (2026-11-22) was read as a rule for new tests only. The count was copied from the run's summary line, and the tests that passed were not read by name.
- Rule going forward: after a run on the parent, read the result of every test the pattern selects, by name. Each new or changed test that passes there gets its reason in the notes, and a count says which tests it counts.
- Status: promoted to PLAYBOOK ("Testing" step 8, with "Two new tests passed on the parent, counted as a total", 2026-11-22)

## 2026-11-25: A reviewer's run ended three times on an API error before its last message

- What went wrong: the Fable check of batch r8 stopped on "529 Overloaded" three times in 15 minutes. Its last message never came, and its temp folders stayed. The report was already in its file, with the cleanup line open, so the round still had a result.
- Why: nothing in the session's steps said what to do when a reviewer stops on an error of the service. The first stop was taken for the end of the round until the file list showed no report.
- Rule going forward: a brief asks for the report file before the cleanup and the last message. When a reviewer stops on a service error, resume it by its ID (it keeps its transcript) and read what it left on disk before starting another. A model is not changed for an overload: the table in `CLAUDE.md` names the model, and the wait is the supervisor's or the user's call.
- Status: open

## 2026-11-24: A stop made for every value took a working answer away

- What went wrong: batch r7 of PR 151 made `dir` stop when the memory folder's path, the method or the repo root held a control character. The reviewer showed that a repo that is set up, in a folder named with such a character, lost its `dir` answer: its memory folder's path is clean, and main answered there with a usable first line. The stop's message also named a second way out that did not work in the two states it was written for. The root went back to its filtered line, and both points got a test.
- Why: "treat them all in one fix (refuse, or filter)" was read as "refuse them all". The stop was run on the inputs it was meant to refuse and never in a repo that is set up, and the message's advice was written without a run.
- Rule going forward: before a guard refuses an input, run the last release's command on that input in a repo that is set up. Where it answered correctly and a filter keeps the output safe, filter and keep the answer. Run each way out a message names once before it ships.
- Status: open

## 2026-11-24: Times in a status and in notes were written from memory

- What went wrong: a milestone sent to the supervisor was headed 22:50 when the clock read 22:27, 23 minutes ahead. An earlier message and three headings in the session's plan notes carried estimates as well. The supervisor pointed it out.
- Why: each time was worked out from the last time seen and the work done since. No command read the clock in the step that wrote it.
- Rule going forward: a time in a status, a note or a heading comes from `date` (or a tool's own timestamp) read in the same step. A time taken from someone else's report says whose clock it is.
- Seen again 2026-11-25 (third sighting, Q70): two status messages to the supervisor were headed 16:41 and 17:00 and arrived at 16:35 and 16:54 by the supervisor's `Get-Date`, and two headings of the plan notes were estimates too. The supervisor pointed it out. The steps that wrote them ran no `date`. Its `PLAYBOOK.md` step waits for Q78, as the second sighting says.
- Seen again 2026-11-25 (fourth sighting, Q77): a message to the supervisor said its facts were "read 20:20 to 20:22". By `date`, the tier check ended at 20:20:05 and the last fact was read by 20:20:50; the end time was an estimate. The session caught it on the next `date`. This line first said the supervisor had the correction, which went out only by 21:12:47, after the verify reviewer found no such message.
- Seen again 2026-11-26 04:27Z (fifth sighting, Q78, from its plan notes): the supervisor asked about a run "61 min" into a step; the run was 15 minutes old and the step 2 minutes in (CONFIRMED by that session against `date -u` and the API's own timestamps). The supervisor's figure was one hour off (INFERRED: it used UTC-6; the machine is UTC-5). One call settled it. PLAYBOOK "At each milestone" step 7 holds the rule since PR #158.
- Status: promoted to PLAYBOOK ("At each milestone" step 7)

## 2026-11-24: A rule about a guard's input was written, then applied to one line

- What went wrong: batch r5 of PR 151 logged the rule "check that nothing printed above the line it reads can be set from outside" (the entry "A finding fixed in one place came back from two others") and then filtered only the `repo root:` line of `dir`. The reviewer of that commit showed that the first line and `resolved by:` took the same line break in three states, and that the new sentence in docs/how-it-works.md claimed it for the whole output. The fix was redone for the folder, the method and the root together, and the root was taken out again (the entry "A stop made for every value took a working answer away").
- Why: the fix followed the finding's line again, and the doc sentence was written from what the fix was meant to do, not from a run of each line.
- Rule going forward: when a command's output is read as a check, list every value the command prints and where each one comes from, and treat them all in one fix (refuse, or filter). A doc sentence that says "cannot" names the runs it rests on.
- Status: open

## 2026-11-24: An escape sent through Write became the character itself, again

- What went wrong: test text written with the Write tool held escapes for the line separator, the paragraph separator and the zero-width space. The file got the characters themselves, and the test file stopped parsing (a line separator inside a regex). The lessons of 2026-11-07, 2026-11-21 and 2026-11-24 already say to build such characters in code.
- Why: the rule was known and nothing ran it before the file was used.
- Rule going forward: name such a character by its class or build it in code, and count the non-ASCII lines of each file after it is written, before it is used.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 22, as 4df7b10 worded it, with the entries of 2026-11-07, 2026-11-21 and 2026-11-24)

## 2026-11-24: A finding fixed in one place came back from two others

- What went wrong: PR 151's auto-review found that a Codex skill saved a file in a memory folder that isn't there, which makes the folder. The fix guarded that skill. The next round found the same in the Claude Code copy. A sweep then found six more skill routes, and the reviewers of that fix found a launcher message that told a session to save there, and that the `dir` line the guard reads could be forged by a folder name with a line break.
- Why: the fix followed the finding's file and line, not the effect. Nobody listed every place that leads to the effect (both copies, skills and script messages), or asked what the guard itself trusts.
- Rule going forward: for a finding about an effect a session can be led to, list every route to it before the first fix: both copies, every skill, and every script message that tells a session what to do. Fix them in one commit with a scan test that counts them. When a guard reads a command's output, check that nothing printed above the line it reads can be set from outside.
- Status: open

## 2026-11-24: A review fix refused a route another client needed

- What went wrong: Q62 round 1 found that a `--from` search in a repo not set up let the launcher remove the file. The fix refused a `--from` search there. Round 2 found that this stopped Codex's only search route in such a repo, which worked at 54f50a3.
- Why: the fix blocked the input that led to the effect instead of guarding the effect itself (the removal), and it was checked only against the finding's repro, not against each client that sends that input.
- Rule going forward: fix a finding at the effect it names where possible. Before a fix refuses an input, list who sends it (each skill, both copies) and test that their routes still work.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 8)

## 2026-11-24: A skill edit broke a test that --quick skips

- What went wrong: Q62 changed the recall and park skills, and `hardening.test.js` "skills: note and search text goes in single quotes" (a long suite, which `--sums --quick` skips) failed on the new `search --from="<memory folder>/..."` line in the Claude Code copy. The docs reviewer pointed at the test's title; `--only` on it reproduced the failure before any push.
- Why: the per-push rule runs `--only` for new and changed tests, and this test was neither, though it reads the files the change edited.
- Rule going forward: before a push that changes a skill, a doc a test reads, or a message a test matches, grep the tests for the file's name or the changed text (`grep -ln 'SKILL.md\|<text>' plugins/*/tests/*.js`) and run `--only` on each test that reads it.
- Status: open

## 2026-11-24: An escape in an Edit became the character itself

- What went wrong: for RS-S-curlyquote, the new test was written through the Edit tool with the JavaScript escape for U+2019 (backslash, `u2019`) in a string literal, and the file got the curly quote itself. Writing this lesson did the same. The added-line byte check for non-ASCII caught it before the commit.
- Why: the escape sequence in the tool's text was turned into the character it names on the way to the file.
- Rule going forward: in code written through Edit or Write, build a character outside printable ASCII with `String.fromCharCode(0x...)` (or `new RegExp` from a string with a doubled backslash), and byte-grep the added lines for non-ASCII before the commit.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 22)

## 2026-11-24: A read-only sweep missed a site that a test then found

- What went wrong: the Q61 sweep for free text in shell commands listed the recall and park skills but not `tm-memory-setup` step 3 (`note '<one line: Codex setup check>'`). The Q62 test, which scans every skill for a quoted note or search after the command, found it.
- Why: the sweep searched by reading and grep for known command shapes; the test applied one pattern to every line of every skill.
- Rule going forward: when a sweep's finding becomes a fix, add a test that scans every file of that kind for the pattern, and treat the sweep's site list as a start, not the whole.
- Status: open

## 2026-11-24: A new worktree came off a stale origin/main

- What went wrong: for RS-D-codexshortid, `git worktree add -b <branch> <dir> origin/main` in the main checkout made the branch at 1e96394, two merges behind (PRs 144 and 145). The fetch before it had run in another clone, which keeps its own `origin/main`.
- Why: each clone has its own remote-tracking refs; a fetch updates only the clone it runs in.
- Rule going forward: run `git fetch origin` in the same repository right before `git worktree add ... origin/main`, and check the new branch's `git log -1` against the merge you expect. Nothing was committed on the stale base; `git merge --ff-only origin/main` after a fetch fixed it.
- Status: open

## 2026-11-24: A probe read a cached answer for every case

- What went wrong: `cdt-probe.js` (RS-T-commondirtime) rewrote one worktree's `commondir` between cases in one process, and `farGitConfig` answered `''` for all of them, the 800 KB one too, which read as "git is let run".
- Why: `farGitConfig` keeps each answer per resolved folder for the life of the process (`farCache` in `gitbin.js`: up to 64 folders, and never a `git-timeout`), so every case after the control got the control's answer.
- Rule going forward: a probe or test of `farGitConfig` gives each case a folder of its own, or runs it in a fresh process; a result that contradicts the code is checked for a cache before it is reported.
- Status: open

## 2026-11-24: A probe's cmd check read "no" for every path

- What went wrong: `fgd-probe4.js` asked cmd `if exist "<path>"` through `spawnSync('cmd.exe', [..., '/c', ...])`, and every row read "no", the plain controls too.
- Why: Node quotes and escapes each argument for a C runtime, and cmd doesn't parse those escapes, so the path cmd saw was not the one written.
- Rule going forward: pass the command text wrapped in outer quotes after `/s /c`, with `windowsVerbatimArguments: true`, and put a control that must read "yes" in the same probe; read the controls before any other row.
- Status: open

## 2026-11-24: A PR skipped the docs row because its docs were not in the zip

- What went wrong: PR 144 changed PLAYBOOK.md and LESSONS.md, and its body said no shipped doc changed, so no docs row ran. The auto-review's round 2 flagged it.
- Why: "shipped" was read as "in the release zip"; CLAUDE.md's "Reviews" defines it as anything outside `dev/` and CLAUDE.md, which includes both files.
- Rule going forward: before a round, list the diff's files outside `dev/` (`git diff --name-only <base>..HEAD | grep -Ev '^(dev/|CLAUDE\.md$)'`); any doc among them, PLAYBOOK.md and LESSONS.md included, brings the docs row.
- Status: open

## 2026-11-24: A merge-conflict edit anchored on a line's tail joined two lines

- What went wrong: resolving a conflict in `dev/release-state.md` (RS-D-findgitdot after PR 139), an Edit used the tail of one side's line as its anchor and replaced it with the other side's line start, so the two versions of RS-D-csw-notes ran into one line.
- Why: the anchor was the end of a line, not a whole line, and the replacement began a new list item without a line break.
- Rule going forward: resolve a conflict by taking one side whole (`git checkout --theirs` or `--ours`) and re-applying the other side's edits, then compare the file with that side (`git diff origin/main -- <file>`) before committing.
- Status: open

## 2026-11-24: A reviewer's own CI watch stalled the round for an hour

- What went wrong: the Opus regression reviewer of PR 143 round 2 started a background watch of CI and stopped to wait for it; it did not resume when the watch ended, and the round sat idle for an hour until it was resumed with "CI is done".
- Why: the brief did not say whether the reviewer should wait on CI, and a subagent's own background wait can end without waking it.
- Rule going forward: a review brief says not to watch or wait on CI (the owning session reads CI), and a round with no report after its last scratch file's time is checked and resumed, not restarted.
- Status: open

## 2026-11-24: "Read the ok lines in the CI logs" could not be done

- What went wrong: the supervisor asked for the Windows job logs' ok lines of two tests before auto-merge. The logs hold only each suite's counts: `.github/run-tests.sh` keeps the TAP on the runner and `tap-annotate.js` prints failures, counts and the slowest tests. A green job could not show a skipped length.
- Why: the condition was set without checking what the logs carry, and the test passed over a length with a diagnostic only.
- Rule going forward: before a condition rests on CI's logs, read one job's log for what it holds. A test that must run in full on CI fails there by name instead of skipping (RS-T-longwriter: strict under `GITHUB_ACTIONS` on win32), so the green job is the proof.
- Status: open

## 2026-11-24: A skip for one length that doesn't fit dropped the lengths that do

- What went wrong: the RS-T-longwriter test skipped as a whole when the temp folder was too long for one length, so 260 and 300, which fit, were not run (the auto-review on 78d31ab).
- Why: the skip returned from the test at the first misfit.
- Rule going forward: a test over several sizes passes over only the size that doesn't fit, with a diagnostic that names it, and skips as a whole only when none ran.
- Status: open

## 2026-11-24: A probe's output was cited before it was saved

- What went wrong: the RS-T-longwriter notes cited 500, 1,000 and 4,000 characters as tested, but no saved output held those runs (the docs row of round 1, WRONG).
- Why: the longer lengths were run by hand and read on screen.
- Rule going forward: a note cites a probe only by a saved output file; a run read on screen is rerun with its output saved before the note says it.
- Status: open

## 2026-11-24: A wait read a "waiting" check run as finished

- What went wrong: `wait-review.sh` took the `review` check run in state `waiting` as done, so a review was read before it had run.
- Why: the script tested for "not in_progress" instead of `completed`.
- Rule going forward: a wait on a check run loops until its status is `completed` and prints the status it read.
- Status: open

## 2026-11-24: A dash check filtered out the line it was meant to check

- What went wrong: the dash check on the CLAUDE.md:74 edit piped `git diff` through `grep -v '^[-+][-+]'` to drop the `---` and `+++` headers. The changed line is a list item, so its diff lines start `-- ` and `+- ` and were dropped too. The check printed "no dash" on 0 characters.
- Why: the filter was written for the header lines without a look at what the content lines start with, and the count it printed was not read before the commit. Seen again on the same branch after the merge of PR 138: a check with `^[-+][^-+]` read 1 of 16 changed lines; caught because it printed its count.
- Rule going forward: a check prints how much it read, and a count of 0 is a failed check, not a pass. Pick the lines by what they are (`git show --format= <file>` and a pattern for the line), not by dropping what they aren't.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 21)

## 2026-11-24: A temp file a sandboxed reader trusted was writable by the sandbox

- What went wrong: PR 137's file path wrote git's output to a 0600 file in a new `mkdtemp` folder and read it back, and SECURITY.md said only a program running as you could change it. The auto-review's round 5 asked about Windows; a probe here showed the folder and file inherit Modify from `%TEMP%` for `CodexSandboxUsers` and seven more accounts, so Codex's sandbox accounts could rewrite the config list the settings check decides on. Seven review rounds had looked at the file's size and name, not at who else can write it. PR 137 was closed unmerged.
- Why: on Windows the mode sets only the read-only bit; the folder's inherited access list decides who can write, and Codex's setup adds its sandbox accounts to the user's `%TEMP%`. The design took "a fresh folder with a random name" as owned by the reader.
- Rule going forward: before trusting the contents of a file a check reads back, list who else can write it where it lives (`icacls` on Windows, owner and mode elsewhere, on the PC it is for), and write that into the design before the build.
- Status: open

## 2026-11-24: A size picked on one system was refused on another

- What went wrong: PR 137's real-git measurement test had an "accepted size" case, a `core.worktree` of `..` and 2,000 `/.` (4,002 characters), chosen because git on this PC read it. On b0fa019 all three macOS CI jobs failed it (status 128, no output), in both copies; Linux and Windows passed.
- Why: the case was sized against Windows alone. macOS paths stop at 1,024 bytes (Linux 4,096), and the value plus the temp folder's path is over that (INFERRED: CI's macOS jobs gave 128, and 300 `/.` is under every limit; the next push's CI settles it).
- Rule going forward: a test case that must be accepted by the system (a path, a name, a command line) is sized under the smallest limit of the three systems CI runs (macOS 1,024 bytes for a path), or its premise is checked on each and the case skipped where it doesn't hold.
- Status: open

## 2026-11-24: A wait read the gate's observe status as a finished review

- What went wrong: `wait-observe.sh` stopped at its first read on PR 137's head b0fa019 with "success | would block: high, round 3: no finished review of this head". The review job was still running; it posted round 4 (three notes, one a WRONG sentence in SECURITY.md) ten minutes later.
- Why: in observe mode the gate's status is always "success"; whether a review of this head has finished is only in its description. The script matched on the state.
- Rule going forward: before auto-merge, wait for the `review` check run of the head to complete (`wait-review.sh`), then read the round it posted for that sha; the observe status's state says nothing about it.
- Status: open

## 2026-11-24: A one-word code change went through sed

- What went wrong: adding `fileCall, FILE_CALLS` to gitbin.js's export line was done with `sed -i`, against the rule that code and tests change only through Edit or Write. The result was checked and is what was meant.
- Why: the change looked too small for the rule, and the export line was not open in the editor's view.
- Rule going forward: the size of a code change doesn't exempt it; read the line, then Edit it.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 20)

## 2026-11-24: "Not amplified" was settled with ordinary data

- What went wrong: the supervisor's point 4 on PR 137 asked whether the other git calls' outputs are amplified. One probe with ordinary commits (made by `git commit`, each subject used once) showed them near the repo's size, and SECURITY.md and release-state said so. Round 6 built a 69 KB `.git` whose reflog names one large-subject commit 200 times, and `log -g` wrote 839 MB through the file.
- Why: the probe measured what a normal repo makes, not what a hostile one can make. Amplification comes from a small thing repeated (a section name per key, a commit per reflog entry), and the probe had no repeats.
- Rule going forward: to call an output not amplified, look for anything the output repeats per entry (names, objects, paths) and probe with that repeated at its largest, written by hand where git would not write it. Until then the claim stays INFERRED.
- Status: open

## 2026-11-24: A probe script's exit skipped its own clean-up

- What went wrong: `csw-mut6.js` stopped on a failing baseline with `process.exit(1)` inside its `try`, so the `finally` that removes its clone never ran, and the next run refused to start because the clone was still there.
- Why: `process.exit` ends Node at once; no `finally` runs after it. The script was copied from one whose baseline had always passed.
- Rule going forward: in a script with clean-up in `finally`, stop with `throw` (or set `process.exitCode` and return), never `process.exit` inside the `try`.
- Status: open

## 2026-11-24: A neighbor was called reachable from a measurement of git alone

- What went wrong: PR 137's gate round 3 found `git config --list` amplified on the file path. A probe showed `git config --blob` on a committed `.lfsconfig` amplified too, and it was reported to the supervisor as a CONFIRMED neighbor, and a fix was approved. The test written for that fix showed the call never runs on the file path: it comes after `check-attr --stdin`, a call with input, which the fallback never runs.
- Why: the probe ran git directly, so it showed what git prints, not whether the launcher's file path ever makes that call. Reach was taken from the call's place in the code without reading what runs before it.
- Rule going forward: a neighbor is CONFIRMED only once the call is driven through the same path as the finding (here, the EPERM spy). A measurement of the program alone gives the size, and the reach stays INFERRED until then.
- Status: open

## 2026-11-24: A fix that chose a program to run drew a new finding each round

- What went wrong: PR 137's `realGitFor` picked the real git from folder names. Round 3 found a second wrapper and a repo-named folder; round 4 found that two callers run outside the repo, so the repo rule missed them, and a repo's file could run. The fix was taken out and the limit documented instead.
- Why: it was built as a small fix to a measured limit, without first asking what a wrong pick costs. A wrong pick runs code, which is worse than the limit.
- Rule going forward: before code chooses a program to run from paths, write down what a wrong choice runs and how the choice is known to be right; if it rests on names alone, design it as its own item first.
- Status: open

## 2026-11-24: A fix for one program missed its second copy

- What went wrong: PR 137's fix 1 ran the real git in place of Git for Windows' `cmd\git.exe` and left `bin\git.exe`, a byte-identical copy that a PATH can hold first, with the old fault. Round 3 found it. (The fix was taken out after round 4: see the entry above.)
- Why: the probe and the fix were built around the git this PC's PATH gives; nothing looked for the same program elsewhere in the install.
- Rule going forward: when a fix treats a program by where it is, hash the install's other files of that name and treat every copy, or say why one is left.
- Status: open

## 2026-11-24: Files were edited while a background check was reading them

- What went wrong: on PR 137 a `--sums --quick` run was left going in the background while the fix and its tests were written in the same worktree. Its summary named the new commit but counted the old tests (339 of 440), so it saw a mix of the two states. The result was thrown away.
- Why: the run was started for a wording batch, and the next step (the supervisor's fix) began before its notice came; nothing in the edit steps looked for a running check.
- Rule going forward: before the first edit of a step, list the session's background runs that read the worktree and wait for them, or stop them, or edit in another clone.
- Status: open

## 2026-11-24: A doc sentence promised more than the checks did

- What went wrong: RS-F-codexsandboxgit-write's round 1 batch added three checks on the output file's size, and SECURITY.md and the comment said a file that changed while it was read is "never part of an answer". Round 2 (Fable) returned a wrong answer with a change that keeps the size.
- Why: the sentence was written from what the checks were for, not from what they look at (only the size).
- Rule going forward: a sentence about what a check catches names what the check looks at, and says what a change outside that is not seen.
- Seen again 2026-11-24: the wording that fixed it named the size but not when the size is first looked at. The auto-review gate's round 1 on PR 137 (c06739a) noted that a change between git's end and the first look is not seen whatever its size.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 19)

## 2026-11-23: A test edit went through sed

- What went wrong: in RS-F-codexsandboxgit-write's round 1 batch, a one-token change to a test (`strictEqual(got.changed, 2,` to `ok(got.changed >= 2,`) was made with `sed -i` in a shell command, against the rule that new code and tests change only through the Edit or Write tool. It applied once (a grep counted 1), and nothing else changed.
- Why: the change looked too small to need the tool, and it rode along in a command that also copied and checked the files.
- Rule going forward: every change to code or tests goes through Edit or Write, however small; a shell command only copies, checks and runs.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 20)

## 2026-11-23: A mutation loop read the wrong line, and stopping it left its runs going

- What went wrong: RS-F-codexsandboxgit-write's mutation loop took line 2 of `release-check.sh --only` as the result. That line was the header, so the baseline and seven mutations were logged UNKNOWN, a run of about three minutes for nothing. TaskStop on the background task then ended only the outer shell: the loop's bash and a test's node process kept running in the throwaway clone, and were found by a process listing and stopped before the rerun.
- Why: the line was picked by position from one earlier run's output, not by its text, and the loop went on past a baseline it could not read. `PLAYBOOK.md` "Testing" step 16 already counts a line with no test count as no result, and the loop's script was not read against it before it started. TaskStop stops the process it started, not that process's children (CONFIRMED here: three bash processes and a node process were left).
- Rule going forward: a loop over test runs is read against "Testing" step 16 before it starts: it picks the result line by its text (`^(PASS|FAIL) `) and stops when the baseline does not read PASS. After stopping a background task that starts other processes, list its process tree and stop what is left before starting it again.
- Status: open

## 2026-11-23: New fs calls in gitbin.js broke an inventory test that --only didn't run

- What went wrong: RS-F-codexsandboxgit-write's helper added `fs.mkdtempSync`, `fs.fstatSync` and `fs.rmSync` to `gitbin.js`. The RS-A-casefoldfs test asserts every `fs` function that `gitbin.js` and `gitfacts.js` name is one its case-folding stand-in covers or one that takes no path, and it failed in both copies in `--sums --quick`, after a 16-minute run. `--only 'RS-F-codexsandboxgit-write'` had passed.
- Why: the inventory lives in another item's test, which a name pattern for the new tests doesn't select.
- Rule going forward: a change that adds an `fs` call to `gitbin.js` or `gitfacts.js` also runs `--only 'RS-A-casefoldfs'` before `--sums --quick`. A call that only touches the fallback's own temp folder is listed by its exact text in that test, not added to the stand-in's list.
- Status: open

## 2026-11-23: A doc line said how a probe ran without the probe's script being read

- What went wrong: the first draft of SECURITY.md's temp-file entry said the fallback was probed "under `codex exec`". `csga-probe.sh` ran `codex sandbox`. Caught before the commit, by reading the probe's script for the entry's wording.
- Why: the wording came from the Codex README's own "in `codex exec`", which is about the writable-root trial, not this probe.
- Rule going forward: a doc line that says how something was run is checked against the script or output that ran it, not against another doc.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 15)

## 2026-11-23: Two background waits on a PR ended without printing a state

- What went wrong: two waits for PR 134 to merge, run with the Bash tool's background mode, were inline loops whose `case` ended the loop on anything but "OPEN auto" and echoed the state. Both ended with nothing printed but the exit line, while the PR was still open with auto-merge on. An earlier wait of the same form had been taken as ended by auto-merge going off, without its output being read.
- Why: the `case` took an empty read as a change. Why the reads, or their echo, came back empty is not proven (HYPOTHESIZED). Tried: the same inline read run in the background twice printed `rc=0 [MERGED auto]` each time, and a script-file loop that logs each read worked (it saw `MERGED auto` 7 s after the merge).
- Rule going forward: a wait loop goes in a script file that logs each read with its exit code and waits past an empty or failed read, and its log is read before its end is taken as the event.
- Status: open

## 2026-11-23: A grep for a claim left out the files the release leaves out

- What went wrong: RS-D-launcherwrites' greps for "only reads" (the owner's and the docs reviewer's) covered shipped text, and `PLAYBOOK.md:35` kept the old claim. The PR's record said every other mention was fixed; the auto-review bot found it on dddb410 and auto-merge came off.
- Why: the brief and the owner's grep were scoped to "shipped text", and `PLAYBOOK.md`, `LESSONS.md` and `dev/` are export-ignored, so a scope by the release left out the instruction files a session reads first.
- Rule going forward: a grep for a claim covers the whole tree (`git grep` with no path), instruction files and `dev/` notes included; a record that says "every other mention" lists the grep it rests on.
- Status: open

## 2026-11-23: A deferred item named one launcher write, and the Codex launcher had five

- What went wrong: RS-D-launcherwrites said the Codex launcher writes `payload-shapes.log` against SECURITY.md's "the launcher only reads". A grep before the fix found four more writes, three of them in both launchers, and eight files beyond the two the item named making the same claim. After the review round, the auto-review bot found a ninth, `PLAYBOOK.md:35`.
- Why: the item was recorded from one reviewer's finding, scoped to the file it came from; nobody searched the rest of the code and docs for the same claim.
- Rule going forward: before fixing a deferred item about a claim, grep every file for the claim's words and the code for the behavior (here every write call in both launchers and the libs they load), and fix or list each hit, not only the ones the item names.
- Status: open

## 2026-11-23: A scratch run's checkpoint was refused because init had already written a handoff

- What went wrong: the RS-F-codexsandboxgit sweep run (`csg-sweep.sh`) passed `--base=none` to its first `write-handoff`, inside Codex's sandbox. `init --force` had already made a `handoff.md`, so `memory.js` refused the write with exit 3 at its version check, before it logged the sweep's result (the launcher's sweep had run, in `cliMode` before `run('memory.js', ...)`), and the run had to be repeated (`csg-sweep2.sh`) with a new commit.
- Why: the script assumed a freshly set-up memory folder has no handoff; it was written from the flag's description, not from what init creates, and `init` prints `created: ... handoff.md`.
- Rule going forward: a scratch script that writes the handoff reads the version with `handoff` first and passes it, never `--base=none`, and checks the step it measures actually ran (here, a `write-handoff` exit 0) before reading its result.
- Status: open

## 2026-11-23: A merge of main put a new line in front of a test that reads the whole context

- What went wrong: the RS-S-sincegitadvice test checks every `git` in the session-start context outside the handoff frame. Merging main brought PR 128's no-HEAD line, whose "Git gave no facts" the allowlist doesn't take, and that line appears when the sandbox's own launcher write runs out of git time. The quick check passed (no load), and the automated reviewer found it on PR 130.
- Why: after the merge only the counts and the two shipped hints were checked; nothing listed which lines main had added to the text the test reads, nor whether the test's setup depends on git finishing in time.
- Rule going forward: after merging main into a branch whose test reads a whole output, list the lines main adds to that output (each state, load-dependent ones included) and run them through the test's check; a test that needs a file in a known state puts it down raw (the lesson "A test set up a state through the writer that the writer can't produce").
- Status: open

## 2026-11-23: A CONFIRMED blocking finding was fixed before the supervisor was asked

- What went wrong: on PR 130 a blocking bot finding was reproduced, fixed and mutation-tested locally before the supervisor heard of it, where the cap (sga-A-final) says CONFIRMED medium or higher is asked first. Nothing was pushed.
- Why: the auto-fix event reads as standing authorization to fix and push, and the supervisor's cap is a second rule on top of it that the event does not mention.
- Rule going forward: on a bot finding marked blocking, turn auto-merge off and reproduce it, then ask the supervisor before writing the fix; the auto-fix event does not lift the cap.
- Status: open

## 2026-11-23: Recording low bot notes by a push started another bot round each time

- What went wrong: on PR 128 the automated reviewer reviews every push, and each of its rounds 1 to 4 added low notes. Recording them in `dev/release-state.md` meant a push, and that push drew the next round, so the PR could not reach a head with no new notes.
- Why: the rule "low points go to release-state, then push" was written for review rounds the session starts, not for a reviewer that runs on its own on each push.
- Rule going forward: once a PR's scoped review rounds are done, bot notes that are low and not CONFIRMED wrong in what the PR changes are answered by a PR comment and recorded in the next PR's release-state (or in a push the PR needs anyway), not by a push of their own (the supervisor, pr128-A-r4). Medium or higher is asked.
- Status: open

## 2026-11-23: A review brief said to extract the commit with git archive, which leaves out dev/

- What went wrong: the RS-T-headlate briefs told the reviewer to run tests from `git archive <commit>`; `dev/` is `export-ignore`, so the copy had no `dev/release-check.sh`, and the reviewer cloned the checkout instead.
- Why: the archive command was chosen to avoid adding a worktree, without checking what `.gitattributes` leaves out of it.
- Rule going forward: a brief gives the reviewer a `git clone` of the checkout at the commit (or `git worktree add` in the reviewer's own clone), never `git archive`, when the reviewer runs the repo's checks.
- Status: open

## 2026-11-23: A test set up a state through the writer that the writer can't produce

- What went wrong: the first RS-T-headlate test wrote its "no facts from git" handoff with the sandbox's `write`, which runs `write-handoff` in a git repo. It restamped the line with the repo's branch and HEAD, so the session-start check failed on the fixed code.
- Why: the helper's name says what it does to the file, not what the launcher adds on the way.
- Rule going forward: when a test needs a file in a state that only another place produces (here, a checkpoint with no git), put the file down raw and read it through the real reader; check the file's content before the assertion that depends on it.
- Status: promoted to PLAYBOOK ("Testing" step 22)

## 2026-11-23: A reviewer's clone under the session scratchpad broke the sandbox tests

- What went wrong: the RS-T-stamphungbound reviewer cloned the repo under the session's scratchpad; every sandbox test failed there, as the memory folder's path came to 408 characters, past Windows' path limit. It re-cloned under `E:/DevTemp` and ran from there.
- Why: the brief said "your own temp folder" without a short path, and the scratchpad's path is long.
- Rule going forward: a brief names a short clone path for runs (for example `E:/DevTemp/<id>`) on Windows, and the reviewer removes it at the end.
- Status: open

## 2026-11-23: A timing test's margin was worked out at the first try and not over the wait
- What went wrong: RS-D-lockagewording moved the threshold test to a move of 1.2 s on a lock 4.5 s old, with a comment giving the real age as 500 ms short of 5 s. Review round 1 (Opus, F1, CONFIRMED by Opus by runs, not re-run here) measured it at 5116 to 5182 ms by the end of the 600 ms wait, so the test also failed a correct reading of the 5 s rule. The lock is back to 4 s, each margin about 200 ms or more.
- Why: the edges were worked out for the input as the test starts, and the wait the test runs was not added to the real age.
- Rule going forward: none new; the promoted rule ("a timing test works out the time to each edge it must stay between") counts every edge at the point in the test where it is nearest, the end of a wait included.
- Status: promoted to PLAYBOOK (held by the entry "A threshold was mutated far from its value, and a timing margin was checked on one side", 2026-11-22)

## 2026-11-22: A read-only check ran Windows PowerShell 5.1
- What went wrong: a read-only Bash command, while the auto-review notes on PR #120 were checked, held a stray `powershell -NoProfile -c 1`, which started Windows PowerShell 5.1, against the user's rule to use PowerShell 7 (`pwsh`) only. It evaluated `1` and changed nothing (CONFIRMED by the command's text, which gave it nothing else). The user and the supervisor session were told the same day (this session's message to the user and its message to the supervisor session, 2026-11-22).
- Why: a probe with no purpose was typed into a chained command, and the command was not read for `powershell` before it ran.
- Rule going forward: a command is read for `powershell` (not `pwsh`) before it runs, a chained one included, and no probe goes into a command without a purpose.
- Status: open

## 2026-11-22: An event check printed the answer, and it was read by eye as a pass
- What went wrong: the notes after PRs 114 to 118 (8231b44) say each of the four merged "through auto-merge", and that PR #117's auto-merge was "set again". The owner's own check of the PRs' events printed `auto_merge_enabled,auto_merge_disabled,merged` for #117, with no second enable, and it was read as a pass. The docs round found it (WRONG 1, CONFIRMED here by the events and by this session's command record: `gh pr merge 117 --auto --merge` at 23:34:26Z merged it at once, as its jobs had already passed). The 8231b44 message repeats the claim; history is not rewritten, so the next commit's message corrects it.
- Why: the condition (an enable is the last merge event before `merged`) was in the owner's head, not in the command, so four lines of output were judged at a glance.
- Rule going forward: a check that backs a claim in the notes states its condition in the command and prints pass or fail for each item (for the events: the last event before `merged` is `auto_merge_enabled`); and `gh pr merge --auto` on a PR whose checks have passed merges it at once, with no enable event, so a record of such a merge says so.
- Status: open

## 2026-11-22: A heredoc wrote a scratch edit again, under a harness reminder to use Bash
- What went wrong: the notes change after PR #118 added the RS-G-testlocked edit to its notes script (`n2-notes.js`) through a script written with a quoted Bash heredoc. Two `\n` escapes in it reached the file as real line breaks, and `node --check` refused the script (CONFIRMED here). Nothing was written to the repo: the broken script never ran, and a fix written with the Write tool put the escapes back before it did. The same session wrote one handoff checkpoint through a heredoc too (no backslash in it; nothing lost).
- Why: the session, in Git Bash on Windows (the case the bullet names), ran under an auto-mode reminder to make file changes through Bash heredocs, and it was followed over "Constraints and known limits" in `PLAYBOOK.md`, which already says that rule holds over a harness reminder (the entry "A probe went in through a heredoc" of 2026-11-22).
- Rule going forward: none new; every script and every edit text goes through the Write or Edit tool, whatever a harness reminder says about the shell.
- Status: promoted to PLAYBOOK (held by "Constraints and known limits", first bullet)

## 2026-11-22: A new bullet went in after a sentence that was not its bullet's last
- What went wrong: the notes fix for the auto-review on PR #118 (cfcbf99) put the new RS-T-heldwaitweak bullet after the RS-D-keptreadwording sentence, which was in the middle of the RS-T-lockagekeptread bullet, so that bullet's last two sentences (where the item was seen, its repro) ended up under RS-T-heldwaitweak. The script's anchor matched once, as it checked; the docs row of round 5 found it (W1, CONFIRMED by Sonnet from the text).
- Why: the anchor was chosen by what the sentence said, and the script checked only that it occurred once, not where it sat in its bullet.
- Rule going forward: a script that adds a bullet after an anchor checks that the anchor ends its line (the next character is a newline), and the diff is read for the bullets it splits before the commit.
- Status: open

## 2026-11-22: A fix took the one read its item named, not the class
- What went wrong: RS-T-lockagekeptread named one check that read the lock file with no exists check, and its first commit fixed that one. Review round 1 (Opus, F1) found nine more in the RS-T-lockagestep and RS-T-lockagemono tests, plus one `assert.strictEqual`, that give a raw `ENOENT` when the lock is gone (five CONFIRMED by Opus by a run, not re-run here, five INFERRED). Round 2 (Opus) found three more, in `sessions.test.js` and two link tests (one CONFIRMED by Opus by a run, not re-run here, two INFERRED), and its sweep, a reading of the code, went into the notes as finding no more. Round 3 (Opus) found one more that the sweep had passed (CONFIRMED by Opus by a run, not re-run here).
- Why: PLAYBOOK "Writing code and docs" step 11 (write down a reviewer's example's class first) was not run; the item's text was read as the whole of it. Then a reviewer's sweep stood in for the owner's own search.
- Rule going forward: step 11 is run on a deferred item's example too, and its class is found by a search for the example's pattern across every test and source file, each hit listed.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 11, its sentence on a search for the pattern)

## 2026-11-22: A reviewer's suggested wording went into the notes unchecked
- What went wrong: RS-T-lockagemono's round 2 docs point 4 said a waiter whose monotonic clock runs behind by D keeps a lock "until its true age is D plus 60 s". It went into `dev/release-state.md` as written. Round 3 (Sonnet, by a probe, not re-run here) showed it true only for D under 60 s: a larger D makes the stamp of a younger lock ahead of now, not trusted, and the file time decides (CONFIRMED in code here, `monoAge`).
- Why: a COULD BE CLEARER point was read as wording to copy, not as a claim to check; the code was not read for each case of its terms. The class of "A reviewer's CONFIRMED reason went into a code comment, and the next round showed it wrong", seen again.
- Rule going forward: a wording a reviewer suggests is a claim like the owner's own: before it goes in, read it against the code for each case its terms cover (a value under and over each limit the code checks).
- Status: promoted to PLAYBOOK ("Writing code and docs" step 11)

## 2026-11-22: A rule kept for two kinds of input was mutated for both at once
- What went wrong: RS-T-lockagemono keeps RS-T-lockagestep's watch cap and its `.break` moved-clock check for a stamped file. Mutation pass 4 removed each for every file at once, and the unstamped tests failed; removed for a stamped file only, both passed all 34 tests (review round 2, Opus F1 and F2, CONFIRMED by Opus by runs, not re-run here).
- Why: the mutation list was made from the lines the diff touched, and the kept rules sat on lines it did not touch, so a rule's new branch got no mutation of its own.
- Rule going forward: where a fix keeps an old rule for a new kind of input, the mutation list removes that rule for each kind alone, and a test of the new kind fails on it.
- Status: open

## 2026-11-22: A second clock replaced the first instead of bounding it
- What went wrong: RS-T-lockagemono's first commit aged a stamped lock by its monotonic stamp alone and dropped the mtime age. Fable's round 1 run showed a waiter in a Linux time namespace, with the same host name and platform, reading a live holder's fresh stamp as 100 s old and going in beside it, where 5d202b2 kept the lock.
- Why: the premise that one host name and platform mean one clock was checked in one namespace only, and the plan listed time namespaces as rare without asking what a wrong clock would do there.
- Rule going forward: a new source for a safety value is combined with the old one in the safe direction (here the lower age) unless it is shown to hold everywhere the old one did. For each case the premise check did not reach, write down what a wrong value would do before trusting it.
- Status: open

## 2026-11-22: Two new tests passed on the parent, counted as a total
- What went wrong: RS-T-lockagemono's first mutation pass gave "10 of 14 fail" on 5d202b2's `store.js`. The four that passed were two new tests in both copies: the one-clock test, a premise, and the live holder's stamped lock test, which could not tell the fix apart: every clock it used was a move the waiter sees, so the parent's watch kept the lock (review round 1, Opus F1).
- Why: the parent's result was read as a count, not test by test against what each new test is for.
- Rule going forward: on the parent, list each new test that passes and give it a reason (a premise test, a case the parent already handled); one with no reason gets the case it is missing.
- Status: promoted to PLAYBOOK ("Testing" step 8)

## 2026-11-22: A test input far from its check's edge let a mutation pass
- What went wrong: RS-T-lockagemono's first mutation pass showed that `monoAge`'s check that a stamp is not ahead of now could be replaced by `Math.abs(age)` with every test passing. The test's stamp was an hour ahead, so read as a distance it was an hour old, and the 60 s rule broke the lock either way.
- Why: the case was picked to be clearly ahead, not near the edges that the check and its mutation draw. It is the class of "A threshold was mutated far from its value", seen a second time.
- Rule going forward: a case for a check takes an input where the check and each of its mutations give different answers (here a stamp 10 s ahead: trusted as a distance it keeps the lock, untrusted the 120 s mtime breaks it).
- Status: promoted to PLAYBOOK ("Testing" step 8)

## 2026-11-22: A stray `&` ran a mutation script a second time
- What went wrong: a Bash call that set a variable and then read a doc ended its first line with `&`, so the mutation script, which rewrites both `store.js` copies while it runs, started again in the background. Nothing edited those files before it ended and restored them (no `Math.abs(age)` left in either copy, by grep, and the next `--only` run passed).
- Why: the line was copied from a command that ran the script, and its `&` was left on it.
- Rule going forward: a script that rewrites files in a worktree runs alone in its call (in the tool's background mode when it is long), never chained with other commands. Before the next edit of those files, check that its process is gone (`Get-CimInstance Win32_Process` by its command line).
- Status: open

## 2026-11-22: Auto-merge was turned off and the supervisor was not told
- What went wrong: on PR #113 this session turned auto-merge off on Copilot's findings, as the deferred-item rule asks, but told the supervisor session only that it had been set. The supervisor then saw it off, took it for a drop, and asked for it to be set again on a head with two CONFIRMED races.
- Why: the supervisor was to be told after a push or a merge; turning auto-merge off is neither, and was left out.
- Rule going forward: a change to a PR's merge state (auto-merge set or off, a merge, a close) is reported to the supervisor in the same step, with the reason.
- Status: open

## 2026-11-22: A skip for a confounded result came before the asserts
- What went wrong: in PR #113's round 4 batch, the check that skips a lock test when an ended holder's pid is in use again ran before the asserts, so a lock broken while a pid was in use showed as a skip, and in two tests an earlier assert failed on the very case the skip was for (review round 5, Fable F1 and F2, Opus F1, each CONFIRMED by its reviewer by a run).
- Why: the skip was put where the doubt arises (the pid), not where it matters (a result the pid could explain). A live pid can only keep a lock, so only a kept lock is in doubt.
- Rule going forward: a skip for a confound runs only after the asserts that the confound cannot explain, and only where the result is one it could explain; in a loop of cases it skips only its own case (round 6, F1); the class of "A retry added for load could hide the regression its test was written for", seen again. Seen again in RS-T-lockagemono's `.break` test (review round 2, Opus F3, CONFIRMED by Opus by a probe, not re-run here): one loop had no skip, the other asserted before it.
- Status: promoted to PLAYBOOK ("Testing" step 7)

## 2026-11-22: A line the fix added was never removed alone, and no test failed on it
- What went wrong: in PR #113's Copilot fix, the mutation named for the `.break` file's clock check removed the `!watch.moved` term, not the added line `if (clockMoved()) watch.moved = true;` after the file's age (`store.js` line 407). Removed alone, that line failed no test (review round 4, F1, CONFIRMED by Opus by a run), since the new `.break` test stepped the clock only after the age was read, and the notes said each new part removed alone failed its test. The same held for the check before the second look (line 431).
- Why: the mutation list was made from the fix's ideas (the kept move, the read order, the clock check), not from its added lines, so a line that an idea took for granted was left out. It is the class of "The lock fix's tests left its watch untested", seen again.
- Rule going forward: a fix's mutation list is made from its diff: each added or changed line and each new term gets a mutation that removes just it, and a line no test fails on gets a test or a written reason (the 2026-11-09 lesson on a line no test needs).
- Status: promoted to PLAYBOOK ("Testing" step 8)

## 2026-11-22: Three review rounds stepped the clock once per wait, and Copilot found two races
- What went wrong: RS-T-lockagestep passed three review rounds, and Copilot on PR #113 then found two clock-step races in the fix, each CONFIRMED here by a probe: a clock that steps and returns within one wait undid the fix's distrust, and a step between the clock check and the `.break` file's age read removed an active breaker's `.break`.
- Why: every test and probe moved the clock once, for the whole wait. None stepped it between two reads of one try, or stepped it back during the wait.
- Rule going forward: a change that compares two clock reads gets a case that steps the clock between each pair of reads (a hook that places the step there, as the `.break` test does: it arms on the file's `fs.lstatSync` and steps on a count of `Date.now` reads) and one that steps and returns within one wait; the order of the reads is written in a comment.
- Status: open

## 2026-11-22: A local branch was deleted without asking
- What went wrong: moving the notes PR's empty branch onto PR 113's head, `git branch -D claude/notes-105-112` removed a local branch this session had made earlier that day. It had no commits of its own and was never pushed, so nothing was lost (CONFIRMED: 0 commits beyond origin/main, counted just before), but CLAUDE.md asks before deleting branches, and its exception is temporary files and folders only.
- Why: the branch was taken for a temporary object of the session's own, like its worktrees.
- Rule going forward: to move an empty branch, reset it in place (`git checkout -B <same name> <commit>`) or rename it (`git branch -m`); a branch is deleted only after asking.
- Status: open

## 2026-11-22: A threshold was mutated far from its value, and a timing margin was checked on one side
- What went wrong: RS-T-lockagestep's round 1 batch tested its 1 s threshold with a move of 6 s, and its mutation set the threshold to 30 s, which that test caught; a threshold of 5 s also passed every test (review round 2, Opus, by a run). The relabel test's child wrote at 1.5 s, leaving about 0.5 s of margin on one side and 3.3 s on the other (Opus's probe).
- Why: the mutation value was picked to show a failure, not set just past the test's input, as `dev/testing-cases.md` asks of a test of a limit (one item at the limit and one just past it; PLAYBOOK "Testing" step 10 points there). The relabel test's timing was reasoned from the late side only.
- Rule going forward: a timing test works out the time to each edge it must stay between and keeps them about equal, its comment giving both. A threshold's mutations sit just past the test's input, as `dev/testing-cases.md` already says.
- Status: promoted to PLAYBOOK ("Testing" step 8; seen again in RS-T-lockagemono, 2026-11-22)

## 2026-11-22: The lock fix's tests left its watch untested
- What went wrong: RS-T-lockagestep's first four tests passed with the parent's whole `tryBreakLock` or `withLock` put back, with a watch that never started again, with the `.break` line put back and with a 30 s threshold (review round 1, Opus, by runs). Only the outcome of short waits was tested, not the watch that the comment names as the design.
- Why: PLAYBOOK "Testing" step 8 (remove each part of a fix alone and check that a test fails) was not run before the first round; the round ran it.
- Rule going forward: none new; step 8 is run on each part of a fix before the first round, its results in the notes.
- Status: promoted to PLAYBOOK ("Testing" step 8, which already holds it)

## 2026-11-22: A clock-step test showed only that the work was not stopped early
- What went wrong: RS-T-clocksteplibs's commit-sites test stepped `Date.now` and checked that the read was not cut short. Review round 1 (Opus, by a run) put `parse`'s deadline back on `Date.now` alone: the deadline then sat near 1.7e12 against `performance.now`, so the read never stopped for time, and the new test still passed. An older test caught it.
- Why: the test checked one side of the deadline, that a step does not end it, and not that the deadline still ends the work.
- Rule going forward: a test for a deadline moved to another clock also checks, on the real clocks, that a deadline already past still stops the work.
- Status: open

## 2026-11-22: A killed child's handle outlived its exit event
- What went wrong: the new RS-T-clocksteplibs lock test started a child to free the lock and killed it in `finally`. The `--only` run gave the WARN "left something open at exit: ProcessWrap" for both copies, and waiting for the child's `exit` event did not clear it.
- Why: under `--test-force-exit` a file ends as soon as its tests do, and a child's handle is closed a loop turn after its `exit` event, so it was still listed at exit (`cl-wrap-probe.js` in the notes folder `rs-t-clocksteplibs/`: listed after `exit` and after a `setImmediate`, gone after a `setTimeout(0)`).
- Rule going forward: a test that starts a child process awaits its `exit` event and then one timer turn before it ends. Read an `--only` run's WARN for a new test before the push.
- Status: open

## 2026-11-22: A search capped at 5 hits was written down as finding nothing
- What went wrong: in RS-D-enforcedocs, the notes said "a search of the session transcripts found only later copies of the notes" for the user's "Yes, if clean". The search had a limit of 5 and returned 5 hits, all copies; the docs reviewer found the user's turn in session 2781e549's transcript (line 3940, 2026-11-18 02:33:35Z), and the notes then labeled it from the wrong source (WRONG, docs round 1).
- Why: a capped search that returns as many hits as its cap shows only that there are at least that many; it was read as the whole result.
- Rule going forward: before writing that something is absent, check that the search that looked for it returned fewer hits than its limit, or search the source named in the notes (here the session id) directly.
- Status: promoted to PLAYBOOK ("Testing" step 9, its sentence on a search with a limit on its hits; the class of the 2026-11-18 entry "'Not read' was concluded from one kind of read missing", seen again)

## 2026-11-22: MSYS rewrote a `rev:path` argument, and a probe ran an empty file
- What went wrong: the RS-T-limitscwd probe took the base commit's script with `git -C <repo> show "origin/main:.github/test-limits-check.js" > old.js`. Git Bash rewrote the argument as a path list (`origin\main;.github\test-limits-check.js`), git failed, `old.js` was empty, and the base half of `lc-probe-1.out` ran an empty file: exit 0, nothing left, which looked like the base had no bug. Setting `MSYS_NO_PATHCONV=1` then broke the `-C /e/...` path of the same call.
- Why: the playbook's MSYS bullet names arguments that start with `/`; a `:` between two parts that hold `/` is read as a path list too. The probe did not check that its copy of the old script was there.
- Rule going forward: a `rev:path` whose rev holds a `/` goes to git with `MSYS_NO_PATHCONV=1` and a Windows-form `-C` path (`cygpath -w`), or uses a commit id. A probe that runs an old copy checks that the copy is not empty before it runs it.
- Status: promoted to PLAYBOOK ("Constraints and known limits", the MSYS bullet)

## 2026-11-22: Anchoring a match at a line's start dropped a joined line
- What went wrong: RS-T-localhang round 2 anchored the WARN's match at the start of the TAP comment (`^# \\# trailmark-test-limits:`) so that a test's mention mid-line would not count. Round 3 (Opus, by a run) found that node --test joins a file's last stderr text with no newline in front of the preload's line (`# progress 50%\# trailmark-...`), so that file was dropped from the WARN; the looser match of round 1 had counted it.
- Why: the tighter match was checked only against the cases it was meant to exclude, not against what the old match counted that the new one drops.
- Rule going forward: before tightening a match, list each line form the old match counted and the new one drops, and run a real case of each (for TAP: a joined partial line, a CR line end, an escaped `#`).
- Status: open

## 2026-11-22: A reviewer's --only runs pruned the shared kept folders
- What went wrong: the RS-T-localhang regression reviewer ran `dev/release-check.sh --only` 23 times, and the script's `prune_kept` removed 22 older kept run folders under `E:/DevTemp/trailmark-release-check` (39 before its runs; 22 of those were pruned; 17 were left once the reviewer had removed the 23 its own runs made; CONFIRMED by the reviewer's counts, not re-run). A note of this item named a count of those files, which can no longer be checked.
- Why: the kept folder is next to the run's temp folder (`KEEPROOT="$(dirname "$T")/trailmark-release-check"`, with `T` from `mktemp -d`, so under `TMPDIR`), and a reviewer's clone shares the owner's `TMPDIR`. Pruning is by design.
- Rule going forward: a review brief that lets the reviewer run `dev/release-check.sh` tells it to set `TMPDIR` to its own temp folder for those runs, so its kept output and pruning stay there. A note cites copies in the notes folder, not a kept run folder.
- Status: open

## 2026-11-22: The local summary called a run with three hung tests PASS
- What went wrong: with the per-test limit added to `dev/release-check.sh` (RS-T-localhang), the hang probe's `async` case printed `PASS ... 2/5 pass` and exit 0 while three tests had timed out. Node 26 counts a test that `--test-timeout` ends as cancelled (`# fail 0`, `# cancelled 3`), and `report_suite` read only `# fail`. The same probe's cleanup stopped none of the 16 pids the cases wrote, because MSYS `kill` cannot signal Windows pids, and two leftover node processes running the fixture's `sleep` (INFERRED to be its orphans) held the probe's folder.
- Why: the summary's pass rule was written when nothing ended a test early, and the probe's cleanup was written from the CI self-check, which kills by `process.kill` in node, not from bash.
- Rule going forward: a summary that turns TAP into pass or fail counts every line of the footer that can mean a test did not pass (`# fail`, `# cancelled`), and a probe of a new limit reads the run's own summary line, not only the TAP. From Git Bash, a Windows pid is stopped with `taskkill //F //PID`, and a probe checks after its cleanup that its folder is gone.
- Status: open

## 2026-11-22: A PR went up without its Lessons checked line, and a brief left out the lessons step
- What went wrong: PR 103 (RS-A-missinglookups) was opened and set to auto-merge with a body that had no `Lessons checked:` line, and the round 4 docs brief did not ask the reviewer to run `dev/lessons.sh`. Both are PLAYBOOK step 6. The line was added to the body about two minutes after the PR was opened (opened 08:01:11Z, auto-merge set 08:01:34Z, the body with the line 08:03:10Z, from GitHub's edit history of the body).
- Why: the PR body was written from the commit messages and the release-state record after a compaction, and the lessons check was run for the edits and the commit but not read again before the push and the brief.
- Rule going forward: before `gh pr create` and before sending a review brief, read PLAYBOOK step 6 and check the text: the body's last line is `Lessons checked: ...`, and the brief names `dev/lessons.sh` as the reviewer's first step.
- Status: open

## 2026-11-22: A reviewer's CONFIRMED reason went into a code comment, and the next round showed it wrong
- What went wrong: in RS-T-startdirect's round 1, Opus F3 said a full run of the sweep test leaves its state as it was ("CONFIRMED", from a log it made). It went into the test's comment, a commit message and the notes as the reason the state is not rewritten between tries. Round 2 (Opus again, by a mutation that printed the record) saw a full try cut swept to 64. The change stayed safe for another reason.
- Why: the claim was carried as "CONFIRMED by Opus, not re-run", which the notes allow, and then written into a code comment, which carries no label.
- Rule going forward: a reason that goes into a code comment is one the owner has re-run, or the comment says it was not re-run. A reviewer's log of a state is read for which run and which point it was taken at before it stands for "a full run".
- Status: open

## 2026-11-22: A retry added for load could hide the regression its test was written for
- What went wrong: RS-T-startdirect gave the sweep test startInTime's tries, which make a stop after a slow launcher again and then skip. The fault that test exists for (a real path per key) is itself a slow launcher, so under load it was stopped, made again and skipped (review round 1, Opus F1; reproduced with `sd-f1.sh`).
- Why: startInTime's own comment lists "the slow launcher step itself" as not covered, and that line was not read against what this test measures.
- Rule going forward: before a test gets a retry or a skip on a sign of load, check whether the fault the test exists for gives the same sign. If it does, the test checks its own assertion after every try, a stopped one too, before it tries again; and a mutation run puts the fault back under that load.
- Status: open

## 2026-11-22: A reviewer loaded the library from the worktree while the owner edited it
- What went wrong: the RS-A-missinglookups security reviewer (Fable) ran its probes against `gitfacts.js` at the worktree's path while the coordinator, in the same worktree, was making the docs-round and regression-round fixes (the files' modification times 01:51 to 02:03, as the reviewer's report gives them). The reviewer's report says it noticed and named which runs could have seen the edited file, and that its test runs were in its own clone at 97cb3ba. The edits in that window were the runner's buffer (32 to 34 MiB) and comments; `farWorktree`'s logic, which the probes exercised, was unchanged, so its result holds. A logic edit in that window would have mixed two versions into one review.
- Why: the brief said to review `git diff cc92c9a..97cb3ba` and to test in a clone, but did not say that probes load the code from the clone too. The owner went on fixing other rounds' findings in the shared worktree.
- Rule going forward: a review brief says that every run, probes included, loads the code from the reviewer's own clone at the reviewed commit, never from the owner's worktree. The owner makes no edits in the worktree while a reviewer may read it, or tells the reviewer the worktree is moving.
- Status: open

## 2026-11-22: A probe went in through a heredoc, and its first run lost its patterns to MSYS
- What went wrong: the RS-A-missinglookups sparse probe (`ml-sparse.sh`) was written with a Bash heredoc, where "Constraints and known limits" says every script is written with the Write or Edit tool. Its first run in Git Bash passed `/d/a` and the other sparse patterns to Windows git without `MSYS_NO_PATHCONV=1`, which the same section names for `wsl.exe` only. MSYS rewrote them, so the patterns matched nothing, and the `wsl.exe` paths were rewritten too, so the WSL runs never started (CONFIRMED from that run's output as the session saw it: `after set:` listed nothing, and `sh` could not open `C:/Program Files/Git/mnt/c/...`; the output was not saved). The probe was run again with the variable set (`ml-sparse.out`).
- Why: a harness reminder to work through Bash was followed over the project's rule. The patterns were not seen as path arguments because they were git patterns, not file names.
- Rule going forward: "Constraints and known limits" holds over a harness reminder. New: any argument that starts with `/` and goes to a Windows program (git patterns, `wsl.exe` paths) runs with `MSYS_NO_PATHCONV=1`, not only `wsl.exe` calls.
- Seen again 2026-11-25 (Q77): the first WSL run of `q77-wsl-only.sh` passed `/mnt/e/...` to `wsl.exe` without `MSYS_NO_PATHCONV=1`, and bash in WSL got `C:/Program Files/Git/mnt/e/DevTemp/q77-wsl-only.sh` ("No such file or directory"). The promoted step was there and was not read before the call. Rerun with the variable set.
- Status: promoted to PLAYBOOK ("Constraints and known limits", the MSYS bullet)

## 2026-11-22: A measured count was applied to a different distance than the one measured
- What went wrong: the RS-T-hookcwd note (PR 101) said a hook working in a subfolder meets the "two folders down" count of 2,000 to 5,000 missing names. `probe-top.js` had put the process in the repo's top folder and the names two folders below it, and the corrected RS-A-missinglookups bullet already said the count depends on the distance from the process's working folder. Moving the hook's folder changes that distance instead of reproducing it. Codex's review found it (P2, CONFIRMED here by reading the bullet and the probe's description); the coordinator had written the sentence from the hook-folder result without re-reading what the count was measured against.
- Why: two true facts (the hook works in the session's folder; the count depends on the distance from the working folder) were joined by the reading "session folder = repo root + two", which neither fact says.
- Rule going forward: when a note carries a measured figure into a new case, first write down what the figure was measured against (which folder, which load, which size) and check that the new case has the same value there; otherwise say it was not measured.
- Status: open

## 2026-11-22: A test failed on its parent only for want of its stand-in
- What went wrong: the three tests of the runner's round 4 fixes failed on their parent commits, which was taken as the reproduction, but they failed there because the parent had no `opts.prText` or `opts.lsTree` (the real `gh` ran, or `writeHead` was not exported). Round 5 added only the stand-ins to the old code: two then failed for the fix's reason, and one passed.
- Why: a test that adds a stand-in fails on any commit without it, whatever the fix does.
- Rule going forward: when a fix's test adds a stand-in or an export, the fails-on-parent check runs on the parent with only that stand-in added, and the failure message is read to see that it is the fix's.
- Status: open

## 2026-11-22: The eval runner's folder safety was patched three rounds running
- What went wrong: review rounds 2, 3 and 4 each found `dev/review-evals/run.js` able to delete a folder it had not made: first through an unchecked case id, then by force-removing any registered worktree, then by adopting an empty folder that appeared while `gh` ran. Each fix closed the reported path and claimed more than it proved ("never removes"), and round 3's change of approach still left a check-then-act gap. The brief's rule stopped the work.
- Why: the safety rested on checks before an action that another process can race, and the claims were written from the design, not from a test that reaches the action (no test ran `git worktree add`).
- Rule going forward: a tool that deletes what it made creates the folder itself with an exclusive create (`mkdir` that fails if it exists) and records it in the same step; a claim like "never deletes" needs a test that reaches the delete, including the race.
- Status: open

## 2026-11-22: A fix for a safe-direction miss opened an unsafe one
- What went wrong: RS-G-midcomment (a mid-line `<!--` hid a fence line in `sections()`) was fixed by ending the comment at four line shapes, checked on GitHub's markdown endpoint. The round reviewer then found shapes where the fix made the gate count text GitHub hides (a list item that is not `1.`, a backtick line with a backtick in its info string, a non-ASCII blank, an opener after a raw HTML block start).
- Why: the miss was in the safe direction (a section read as missing), so the fix had only downside; I checked the four shapes that showed the bug on GitHub, not the neighbors that must stay hidden.
- Rule going forward: before a heuristic changes what a gate counts, name the direction a miss fails in; a safe-direction miss that needs a partial copy of a spec (CommonMark paragraph interruption) stays deferred. For each shape the fix ends, render its nearest look-alikes on GitHub and confirm they stay hidden.
- Status: open

## 2026-11-21: A deferred item read a stop line against the wrong clock
- What went wrong: RS-T-firstcheckload's bullet in `dev/release-state.md` said the real git calls after the test's fake 3 s step had to fit in the 3 s left. `trailmark.js` (`run`) says otherwise: the git calls ran with 20 s on a clock the preload held still, and the `spent=3000` of the stop line is that fake clock. The launcher then gave the hook's script 6,000 ms of real time, and the script ran past them. A load probe built on the old reading would have timed the git calls.
- Why: the line was read for what it seemed to say, and the code that prints it, and the clock each of its numbers comes from, were not opened.
- Rule going forward: before a failure's cause is written down, open the code that prints each number of its sign and name the clock or count each one comes from (fake or real, whose process).
- Status: open

## 2026-11-21: Busy loops did not slow a hook script past its window, and file churn did
- What went wrong: with 48 busy loops the hook script took at most 1.7 s (`probe-2.out`), and the 6 s stop seemed out of reach. With the same loops and 16 processes writing, renaming and deleting small files in the temp drive, it took up to 12.1 s and 12 of 20 runs passed their window (`probe-io-1.out`).
- Why: busy loops load the processor only. A test suite also loads the file system, and on Windows that slows process starts and file writes (Defender, retries on busy errors).
- Rule going forward: a load repro that busy loops don't reproduce adds file churn in the temp folder (`io-churn.js` of `rs-t-firstcheckload/`) before the failure is called out of reach.
- Status: open

## 2026-11-21: The kept output a deferred item named was gone
- What went wrong: RS-T-firstcheckload named `E:/DevTemp/trailmark-release-check/20261116-150241-1810` for its failure, and on 2026-11-19 the folder was gone, so the failed test's lines were not there to read.
- Why: the lines were not copied into the notes folder when the failure was seen, as "Testing" step 4 asks.
- Rule going forward: none new; "Testing" step 4 holds. A deferred item names a copy in the notes folder, not only a kept run folder.
- Status: open

## 2026-11-21: A cp onto a test file was refused that the Edit tool could write
- What went wrong: `cp plugins/trailmark-codex/tests/handoff-checks.test.js plugins/trailmark/tests/handoff-checks.test.js` failed twice with "Permission denied" (Git Bash, 2026-11-21), where the same command had worked on 2026-11-19. The Edit tool then wrote the same change to that file, and `cmp` showed both copies equal.
- Why: not known. The file had normal permissions (`-rw-r--r--`).
- Rule going forward: when a copy between the two plugin copies is refused, make the same edit with the Edit tool and check the copies with `cmp`.
- Status: open

## 2026-11-21: `--only '<name>'` passed a dev/ test that never ran
- What went wrong: to check that a new test in `dev/review-gate.test.js` fails on the parent commit, `dev/release-check.sh --only 'linear time'` printed "PASS ... 2/2 pass" on the parent. The 2 tests were in the plugin suites: a name pattern runs the plugin test files only (`HC`, `TCC`, `TCX` in `release-check.sh`), so the dev/ test was never run. The file form, `--only dev/review-gate.test.js`, showed it failing (CONFIRMED, both runs kept under `trailmark-release-check/`).
- Why: "every test file" in the summary line reads as every file, and a pass count that is not zero looked like the test had run.
- Rule going forward: a test in `dev/` runs with `--only <its file>`; when a pattern run is used, check the TAP names the test before reading its result.
- Status: promoted to PLAYBOOK ("Testing" step 1)

## 2026-11-21: A brief's install step, "tested in a scratch copy", left only a stub to run
- What went wrong: the agent review brief installed the reviewer CLI with `npm install -g --ignore-scripts "@anthropic-ai/claude-code@$CLI_VERSION"`. For 2.1.319, `bin/claude.exe` in the package is a 500-byte script that prints "claude native binary not installed" and exits 1; the package's postinstall (`install.cjs`) is what copies the platform binary over it, and `--ignore-scripts` skips it. CONFIRMED by an install in the scratch folder. The brief's tests had run the gate's logic, not the step that installs the program the gate calls.
- Why: a pinned tool's package can change how it installs between versions, and a dry run of a workflow's other steps says nothing about its install step.
- Rule going forward: a workflow step that installs a tool is tried with the same flags and the same version, and the installed command is run (`--version`) before any step that uses it is called tested. The workflow checks the version it got.
- Status: open

## 2026-11-21: A stub `gh` put in PATH by a C: path was not used, and the real one answered
- What went wrong: a probe of `dev/sign-ship.sh` put a stub `gh` first in `PATH` as `C:/Users/...`; MSYS split the entry at the drive colon, so the real `gh` ran and read the head of PR #7 on GitHub (a read, nothing written). The moved-head refusal printed a real sha, which showed it.
- Why: the constraint in `PLAYBOOK.md` "Constraints and known limits" (MSYS splits `PATH` at `:`) was not applied to a scratch probe.
- Rule going forward: that constraint holds for probes too, and a stub's probe prints something only the stub can give (here a fixed sha) and checks it first.
- Seen again 2026-11-21: a bash script named `gh` was skipped by `execFileSync('gh')` in Node on Windows, which runs only `gh.exe`, and the real `gh` answered (a read). The probe's own output showed it.
- Status: promoted (`PLAYBOOK.md` "Constraints and known limits")

## 2026-11-21: A zero-width-space escape in pasted reference code went in as the character itself
- What went wrong: `clean()` in `dev/review-gate.js`, written with the Write tool from the brief's escaped zero-width space after `@`, held a literal zero-width space. The dash scan of the staged diff (its non-ASCII line) found it before the commit; it now reads `String.fromCharCode(0x200b)`.
- Why: the same as the 2026-11-07 entry on escapes in a test's source: an escape is turned into its character on the way into a file.
- Rule going forward: none new; that entry and the scan of "Committing" step 4 hold, and this time the scan caught it.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 22)

## 2026-11-21: A read-only research subagent moved the worktree's HEAD
- What went wrong: a subagent briefed for read-only git research in the session's worktree ran `git checkout --detach` there by mistake, then switched back. HEAD was back at 4d0c958 and the uncommitted files were unchanged afterwards (CONFIRMED by `git status` and `git rev-parse HEAD` after; what ran while it was detached is not known), but the brief's read-only rule did not hold.
- Why: the brief gave the session's own worktree as the place to run git, with uncommitted work in it.
- Rule going forward: a research subagent that runs git gets its own clone or a detached worktree of the commit it reads, the way `PLAYBOOK.md` "Reviewing" step 2 gives reviewers one, never the worktree with the session's uncommitted work.
- Status: open

## 2026-11-19: A waiter for a quiet machine counted its own shells as a running check
- What went wrong: `wait-checks-idle.ps1` waits until no process's command line matches `release-check\.sh`. Chained in one background command with the check it was to start (`pwsh ... wait-checks-idle.ps1 && ... bash dev/release-check.sh --sums --quick`), its own `bash -c` shells (PIDs 41728, 30604, 8760, from 11:11) held that text, so it never saw two quiet looks and waited about 95 minutes. The supervisor session found it (12:46); CONFIRMED by the RS-T-hang75-enforce session, which listed the matches, each holding `wait-checks-idle`. On 2026-11-18 it worked because it ran as a command by itself.
- Why: a process filter on command-line text matches any shell whose command line names the thing, the waiter's own parents included.
- Rule going forward: a waiter that looks for other processes by command line excludes its own process tree (or its own name), and is tried once in the same form it will run in, chained or alone.
- Status: open

## 2026-11-19: Two review rounds each found a cut the test no longer covered
- What went wrong: RS-T-longroot's 53ae230 moved the 150 case's path before 121, so a cut that ignores the path's start lands inside it. Review round 1 found the 300 and 1,200 cases had the same gap (paths at 290 and 1,190, after 271 and 1,171), so from a launcher of 275 to 926, where only those two ran, two such mutants passed. The 150 case's path also ended exactly where shipped `shortNote` fuses "..." onto a path (3 before the cut), so the case relied on a bug. The fix for that (182a79f) moved every path before the cut less 29, and round 2 found two mutants passing at every length: one that misses a path starting in those 29 characters, one that keeps no room for the tail. The real note for a copy check cut short starts its path there, at 292.
- Why: the commit message named the problem for all cuts; the edit and the mutation list covered the one case where it had shown, at lengths where that case ran. Then each fix moved the fixture to the other side of `Math.min(s[0], max - tail.length)` instead of covering both.
- Rule going forward: when a fix names a problem, check every sibling case for it, and run the mutants at a length where each case is the only one that can catch them. A fixture moved to cover one arm of a min or max keeps a case for the other arm, and the mutation list keeps a mutant for each. A test's numbers stay clear of the code's own edges (a cut's tail length either side), not on them.
- Status: open

## 2026-11-19: A clone moved to a commit failed, and the "fix" runs ran the parent
- What went wrong: in RS-T-longroot, `clones.sh` fetched the fix by SHA from the local repo, the fetch failed, `git checkout --detach` stopped, and the run script chained after it with `;` ran all seven `--only` runs on the parent. Each run line printed `head=ee262bd`, so the outputs were renamed `parent-rerun-*` and the runs were made again.
- Why: the clone script did not check the HEAD it ended at, and the run script ran whatever the clone held.
- Rule going forward: a script that moves a clone to a commit compares `git rev-parse HEAD` with the commit and stops on a mismatch; a script that runs tests in a clone takes the expected commit and refuses a clone at another. A run's own printed HEAD is read before its result counts.
- Status: open

## 2026-11-19: A test case for long paths was reasoned, not run, and failed on Linux
- What went wrong: the first RS-T-longroot fix said that past 275 the 150 case "checks the 300 cut instead". A Linux run at a launcher of 281 failed `652 > 150`: with every note cut to about 50 characters, six cut notes left room for the seventh whole, and Linux's short `/tmp` framing made it fit. A sweep then found the opening assertion failing past 1,024 (usablePath's cap), and the mutation list found that no case reached `shortNote`'s step back to the path's start at the usual lengths (each path started after `max - 29`).
- Why: the comment's claims for lengths the machine could not reach were written from arithmetic, and the fixture's numbers were chosen for one branch of the code without asking which branch each case takes.
- Rule going forward: a test whose layout depends on an input the machine sets (a path's length) is swept over that input's whole range, on the system where the framing is shortest (WSL `/tmp`) as well as here, before its comment states a range. Each `Math.min`/`Math.max` arm of the code under test gets a case where that arm decides, checked by a mutant that drops it ("Testing" step 8).
- Status: open

## 2026-11-19: A mutant looped forever, and background notices came before the work ended
- What went wrong: mutant M4 (`end = s[0] + 1`) made `shortNote`'s loop find the same span again forever; the run hung 8.5 minutes until its tree was stopped by PID. Separately, the app reported two background commands (a WSL sweep, a waiter) as completed while the WSL script was still writing; a read at that moment saw a partial file.
- Why: the mutant was written for the line, not for the loop around it. The notice reflects the Windows-side shell, not the work it started.
- Rule going forward: a mutant inside a loop is read against the loop's exit condition, and a mutation run bounds each run (`timeout 180`, which prints TIMEOUT). A background run's result is read only from its own closing line (`ran N`), not from the completion notice.
- Status: open

## 2026-11-18: A check run started before a batch had to be stopped, and its tree outlived TaskStop
- What went wrong: in RS-P-codexpause I started `--sums --quick` on f51c2bf while round 2 of the docs review was still running. Round 2 found a WRONG in the notes, so the head would change and the run would not count for the PR's head. TaskStop ended the wrapper shell, but `release-check.sh` and its node suites kept running with no parent (found by command line, started 22:58:05). Stopping that tree by PID was refused by the session's permission check, so the run went on to its end, and the next check had to wait for it, because two runs clear each other's temp folder.
- Why: the check was started to save time before the round that could change the head had reported.
- Rule going forward: start the head's `--sums --quick` only after the last review round on that head has reported. To stop a check already running, ask the user first, or let it finish; don't start a second one meanwhile.
- Status: open

## 2026-11-18: A second copy of the shared-file list was missed, and a trial's missing HEAD went unflagged
- What went wrong: in RS-P-codexpause, `scripts/lib/pausewords.js` went into the `for f in` list of `tests.yml` but not into `CONTRIBUTING.md`'s copy of that list, which says to keep it in step; the regression reviewer found it (round 1). Separately, the host run's saved Updated line had no branch or HEAD and kept the template's placeholders. T4b of the Codex trials (2026-11-16) had already saved a line with no branch or HEAD, and its notes quoted the line without calling the gap out. Probes under `codex sandbox` then showed the cause (RS-F-codexsandboxgit).
- Why: the list's other copy has no check, and I edited the one I knew. The trial notes read the line for what was there (the session ID), not for what the code should have put there.
- Rule going forward: a change to a list that a doc mirrors (the shared files, the hooks, the settings) greps the repo for a neighbor entry of that list and updates every copy found. A host run's saved output is read field by field against what the code should write there; a field that is missing is a finding, written down with its repro.
- Status: open

## 2026-11-18: A mutation script's line ends and a new test's first failure point
- What went wrong: in RS-P-codexpause, the mutation entries were written with `\n`, and the work tree has CRLF line ends (autocrlf), so multi-line entries would not have matched; the script was changed to convert each entry to the file's own line end before the run. Two new tests first failed on the parent at a `require` of the new module (MODULE_NOT_FOUND, in a run whose output was not saved), before their own check; a control call put first moved the failure to the check each test is written for.
- Why: the file's line ends were not checked before the entries were written, and the tests loaded the new code before asserting anything.
- Rule going forward: a mutation or rewrite script reads each file's line end and converts its entries to it, and asserts each entry applied once. A new test runs a control step that needs no new code first, so its failure on the parent is at its own assertion.
- Status: open

## 2026-11-18: A commit's Verified line got a time range no run printed
- What went wrong: in RS-T-sinceload, bf38e47's Verified line says `--sums --quick` ran "14:30 to 14:38". I wrote it with sed before reading any time: the output file prints none, and its mtime is 14:37:08. The commit was not amended (a history rewrite needs the user's word); the notes give the real time.
- Why: a sighting of "Writing code and docs" step 15: a count or time comes from a run that printed it. The earlier Verified lines had times from `only-fix.sh`, which prints them; this check's wrapper did not.
- Rule going forward: none new; step 15 holds. A wrapper whose time goes into a Verified line prints its start and end time.
- Status: open

## 2026-11-18: Round 1 of RS-T-sinceload found gaps that three playbook steps cover
- What went wrong: the Opus round on 487107e found that no test reached `stampedHead`'s fail branch (the control with 30 s also gives no HEAD): dropping its assert passed 14/14, and my mutation list had no entry for it. It also found that the new write test passed the calls it did not stand in for to real git under the launcher's 5 s budget and ran outside `sinceTest`, and that "superprojects: many module gitdirs stay fast" gave `gitFacts` 60 s in all with 4 s a call, a caller my grep missed because it searched `scripts/` only.
- Why: sightings of "Testing" step 8 (remove each part of a fix alone; the control assert is part of it), step 12 (give a new test's real-time calls a third of their budget) and "Planning a change" step 5 (grep every caller in every file, tests included).
- Rule going forward: none new; those steps hold. A mutation list for a skip gate has one entry per assert in the gate, the control's included.
- Status: open

## 2026-11-18: A report line's `hung` field was untested: the only late case had a call stopped
- What went wrong: in RS-T-sinceload, the mutation `hungAlways` (the launcher's `trailmark head: late` line always says `hung=1`) passed the new test, whose one late case stopped a call at its timeout. `stampedHead` reads `hung` to decide whether the budget check applies, so a wrong field would let a skip through. A case with the budget spent and no call stopped (`hung=0`) was added, and the mutation then failed 2 of 4.
- Why: a sighting of "Testing" step 8: each value a reader branches on needs a case where only that value gives the answer.
- Rule going forward: none new; "Testing" step 8 holds. A report field the test's own helper branches on gets a case for each value it can take.
- Status: open

## 2026-11-18: An insert script's String.replace pasted the file into the test it inserted
- What went wrong: in RS-T-sinceload, `insert-tests.js` put two drafted tests into `handoff-checks.test.js` with `t.replace(marker, text)`. One test held `` `^- ${kind}$` ``, and `$`` in a replacement string means "the text before the match", so 51,750 characters of the file went into the test; `node --check` failed at once. `repair-insert.js` rebuilt the file from the parts outside the insert, checked one marker and no draft text in it, and inserted again with a function replacer.
- Why: the script treated code as plain text in the one place JavaScript does not: a replacement string reads `$&`, `$``, `$'` and `$1`.
- Rule going forward: a script that puts code or test text into a file uses a function replacer (`t.replace(marker, () => text)`) or slicing, never a replacement string, and checks the new length is the old plus the inserted text.
- Status: open

## 2026-11-18: "Not read" was concluded from one kind of read missing
- What went wrong: the job-log lesson's first fix said the PLAYBOOK `gh` bullet "was not read" because no `dev/lessons.sh` ran before the fetch. The docs round on e0410f7 (`d84-docs.md`) found it WRONG: `dev/lessons.sh` prints `LESSONS.md` entries, never PLAYBOOK bullets, and the session had read PLAYBOOK in full at 03:32:03Z (CONFIRMED with `playbook-reads.js`).
- Why: the claim was checked against the one read I had a script for, and the other ways the bullet could have been read (a `Read` of the file, a `sed` or `awk` of it) were not listed.
- Rule going forward: a claim that something was not read or not run lists every way it could have been, and checks each before it is written.
- Status: open

## 2026-11-18: A time in a lesson came from a grep hit that was not a run
- What went wrong: in the RS-D-n84docs fix, the lesson on the job-log fetch first said the last lessons check ran at 08:17:54Z, "the check for PR #84's push". That time was a transcript line whose text named `lessons.sh`, not a call of it. A script that lists only the tool calls (`lessons-runs.js` in the notes folder) showed the last call that printed rules at 07:42:17Z, and the calls at 07:43:38Z and 08:06:01Z ran `--check` only. Fixed before the commit.
- Why: the time was taken from `grep -n` over the transcript, which matches quoted text as well as commands, and the purpose ("for the push") was written from memory. "At each milestone" step 7 asks for a time that a command printed, and "Writing code and docs" step 15 for a result read back from what the probe ran; a grep hit over quoted text is neither.
- Rule going forward: none new for times, which step 7 covers. A time or count taken from a transcript comes from its tool calls (a parser of `tool_use` entries), never from a text grep.
- Status: open (the transcript rule is not in PLAYBOOK; "At each milestone" step 7 and "Writing code and docs" step 15 cover the rest)

## 2026-11-18: A job log fetch saved gh's refusal as the log
- What went wrong: after PR #84 merged, `gh api repos/<repo>/actions/jobs/<id>/logs > <file>` wrote one line to each of four files, "the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway", and the grep for the self-check's lines found nothing. The fetch was run again with `--allow-escape-sequences` and the codes stripped (`sed 's/\x1b\[[0-9;]*[A-Za-z]//g'`), giving 230 to 256 lines a job.
- Why: this `gh` refuses to print a response that holds escape sequences, and the job logs hold color codes; with the output in a file, the refusal looked like a short log, and the line count was the only sign. It is the third sighting of a step PLAYBOOK already held (2026-11-09 and 2026-11-14 below; "Constraints and known limits", the `gh` bullet). PLAYBOOK, the bullet included, was read in full at the session's start (03:32:03Z) and in parts until 08:17:53Z, but not again before the fetch. Reading a merged PR's job logs is not on the lessons check's list of steps, and no check ran: the last `dev/lessons.sh` that printed rules ran at 07:42:17Z, before PR #84 was opened, and none ran between it and the first fetch of PR #84's logs at 15:45:06Z (this session's transcript, read with `lessons-runs.js` and `playbook-reads.js` in the notes folder). `dev/lessons.sh` prints `LESSONS.md` entries only, and with no words only the open ones; the two earlier entries are promoted, so only a words query such as `log` would have shown them. The call had the form `CLAUDE.md` gives, with no flag.
- Rule going forward: a saved job log is checked for its line count before it is read (a log of a few lines is a refusal or an error), and the fetch uses `--allow-escape-sequences` with the codes stripped, or `gh run view --job <id> --log`.
- Status: promoted to PLAYBOOK ("Constraints and known limits", the `gh` bullet, which now names the line-count check)

## 2026-11-18: A read-only listing of a run's events went through `node -p`
- What went wrong: in RS-T-clockstep's Codex host run, a listing of the event types in `run.jsonl` ran as an inline `node -p` one-liner, against `PLAYBOOK.md` "Constraints and known limits", first bullet. It read one file and wrote nothing; the next read went through a script file (`read-codex-run.js`).
- Why: the second sighting of the lesson of 2026-11-17 ("Read-only checks went through `node -e` against the constraint"): a quick look did not feel like a script, and the bullet did not name read-only scripts.
- Rule going forward: none new. The bullet now names read-only scripts, and the lesson of 2026-11-17 is promoted.
- Status: promoted to PLAYBOOK ("Constraints and known limits", first bullet)

## 2026-11-18: Each reader was mutated alone, and the sweep's old form as a whole passed every test
- What went wrong: in RS-T-clockstep, the mutation list turned each reader of the launcher's clock back to `Date.now() - T0` one at a time, and each failed a test. Both reviewers of round 1 put the sweep's deadline and its three reads back to `Date.now()` together, the form on 762b728, and every test passed (F1, CONFIRMED here with `mutate.js sweepAllParent`, 10:05). Every stub stepped the clock before the launcher's first line, so a deadline set and read on the same clock never saw the step. A test that steps the clock at the sweep's first root call now fails that mutation.
- Why: a single-reader mutation mixes the old clock with the new one, and the mixed form is what the tests caught. The parent's own form had a different shape, and the list never ran it. "Testing" step 8 says to remove each part of a fix alone; the parent's whole form of a function is a case of its own.
- Rule going forward: a fix's mutation list also puts back the parent's whole form of each function it changed. A fix that moves a value to another clock gets a test that steps the clock between where the value is set and where it is read.
- Status: open

## 2026-11-18: Two clock-step tests passed the old launcher, first on a wrong premise, then through their own skip gate
- What went wrong: in RS-T-clockstep, the context-watch and pause-watch tests for a clock set 20 s forward expected the hook to say nothing on the old launcher, "with no time left it finds no memory folder". Run on the parent 762b728 they passed: with too little time, `repoRoot` (`lib/paths.js`) finds the root without git and the hook asks as usual (`fixparent-1.out`). Rewritten to check the root call's 3000 ms timeout, skipped when the launcher's reported time spent was 1500 ms or more, they passed the parent again: the old launcher reported the stepped 20,041 ms, so the gate skipped the check (`fixparent-2.out`).
- Why: the first premise was written from what the code should do, not from a run of the old code. The gate then read its condition from the value under test.
- Rule going forward: a new test's premise about the old code is run on the parent before the test is built on it. A skip gate that reads a value the change computes bounds that value from outside first (here, inside the spawn's length), so the old code fails the bound instead of skipping.
- Status: open

## 2026-11-18: A result was moved onto a commit on a reviewer's word, without opening the files it cited
- What went wrong: in RS-T-hang75-enforce, the notes at bd0a6c5 said the Node 22 stand-in's test, location, timeout and count lines equal native `--test-timeout`'s, "20 of 20 (`proto/control.sh`)". Round 2's docs reviewer asked to say it was measured on bd0a6c5's preload, and the batch wrote "bd0a6c5's stand-in (before round 1's fix)". Round 3's docs reviewer opened `proto/`: `control.sh` compared an early prototype, `each.js`, made before bd0a6c5, and the saved lines are 23 against 20, unequal at the tenth test (WRONG).
- Why: the first note was written from the run as remembered, not read back from the saved lines, and the rewording took the reviewer's premise about which code ran without opening the script or its output. Two sentences of 2026-11-15's lesson would have caught both: "a record that gives one result for several cases checks it against each case's line in the output it cites" and "a reviewer's claim copied into the notes says 'not re-run' unless this session ran it". That lesson stays open for its other sentences.
- Rule going forward: a result whose note names a probe and its saved output is read back from that output, and from what the probe ran (which file, which commit), when it is written and again when a batch rewords it, a reviewer's suggested wording included.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 15)

## 2026-11-18: Another session stopped a release check it took for a hang
- What went wrong: in RS-T-hang75-enforce, the first `--sums --quick` on bd0a6c5's tree (23:48 to 00:03 local) reported handoff-checks as "? failed of ?" after 876 s. Its TAP held 67 lines of git warnings and two "kept" lines, and no `ok`, `not ok` or `# tests` line (`rc1-kept/handoff-checks.tap`). The session "Desktop app performance" then wrote that it had stopped that `node --test` tree with the user's approval, reading low CPU and an exited shell as a hang (`perf-session-messages.md`); the notes give 400 to 700 s as the suite's usual time and record runs up to 894 s. The run again, with `probe/watch-rc.ps1` logging the suite's parent every 15 s, passed every line (`rc2.out`, `rc2.out.watch`).
- Why: Node's runner printed no test line before the stop (INFERRED that it prints a file's test lines only when that file ends: an earlier failed run's kept TAP, `rs-t-hang75/sums-quick-5-handoff-checks.tap`, also has a TAP header and 71 lines of warnings and diagnostics before its first test line; Node's v22.x `FileTest` holds a file's report items until `isClearToSend()`, `runner.js` lines 250 to 252, fetched 2026-11-18 UTC, and when that turns true was not traced; the local runs used another Node, whose version was not recorded), so a parent stopped from outside leaves the children's stderr and nothing else. The machine is shared, and another session may stop processes it did not start.
- Rule going forward: a suite whose TAP has no `# tests` line ended early. Before reading it as a test failure, look for an outside stop (messages from other sessions, the Application and System logs, leftover processes), then run again with a logger of the suite's parent beside it (`watch-rc.ps1` in the sessions' notes folder, `rs-t-hang75-enforce/probe/`), so the parent's end shows in the log.
- Status: open

## 2026-11-17: A log parser found no self-check result on heads that had one
- What went wrong: in RS-T-hang75-enforce, `summarize.js` read each job log's lines as `<job>\t<step>\t<text>` and found the self-check's result by the step name. In 30 job logs (`gh run view --job <id> --log`), 8 of 621a631, 4 of 4a69e2c and all 9 of c20c9c0 and of 8174dc9 (`unknown-count.js` over `summary-1.out` in `rs-t-hang75-enforce/`), lines name their step "UNKNOWN STEP", so those jobs showed "(no result line)" and their slowest-test notices were missed, though PR 82's notes say c20c9c0 and 8174dc9 passed. Fixed: where the log gives no name, the step is taken from the last `##[group]Run <command>` line.
- Why: the format was read from one job's log, and the parser was not checked against a head whose result was already known.
- Rule going forward: a parser of CI logs prints, for each step it reads, how many jobs it found a result in, against the jobs whose record shows that step completed, and is run first on a head with a known result ("Testing" step 9).
- Status: open

## 2026-11-17: A step-time scan read 300 of 370 runs, and its sum took in steps the workflow no longer has
- What went wrong: in RS-T-hang75-enforce, `steptimes.sh` (copied from RS-T-hang75) reads three pages of 100 runs, and GitHub listed 370 (`total_count`, not saved then; it reads 370 for the tests.yml runs when asked again on 2026-11-22 with the data's last step start, 2026-11-18 03:40:35Z, as the cutoff); its "every run still listed" was the newest 300. With a fourth page the window reached 2026-10-28, and `nest-check.js` then summed every step name in the data, `jb-memory tests` and `actions/checkout@v4` of the October workflows among them, and printed "9 places do not fit" (that output was not saved). Fixed: four pages, and the sum counts only the step names of the newest run, for each system (`nest-check.out`: every place fits).
- Why: the page count was fixed when fewer runs were listed, and the sum was written when every listed run had the same steps.
- Rule going forward: a script that claims every listed run prints the API's `total_count` beside the count it read. A sum over a workflow's steps takes the steps the workflow has now, not every name in the data.
- Status: open

## 2026-11-17: A WSL mutation run used the system's Node 18
- What went wrong: in RS-T-hang75-enforce, `probe/wsl-run.sh` ran `node` from a plain `wsl.exe -e bash`, which found Ubuntu's Node v18.19.1, not nvm's 26.13.1 that PR #82's WSL runs used. 31 of the 32 entries ended in 1 s or less (`no-force-exit` ran 47 s), both controls failed, and a `grep -c` of the lines marked "-> caught" still gave 30 (`probe/wsl-mutate6-node18-norun.out`; the script prints no summary line). The script printed the version first, and the controls showed the run was not one; it was run again with nvm's 26.13.1.
- Why: the script was written from the Windows run, where `node` is the one Node, and the WSL notes of PR #82 were not read for how they chose a version.
- Rule going forward: a probe for another system selects its runtime by version in the script (here `nvm use 26.13.1`) and stops when it can't; a mutation tally counts only when its control passed in the same run ("Testing" step 16).
- Status: open

## 2026-11-17: An expected TAP column was written by hand, and the call was indented
- What went wrong: in RS-T-hang75-enforce, the self-check's pattern for the async case's TAP location expected `:48:3`, a line and a column written by hand; the fixture's `test('case async', hang)` sits inside an `if` block at column 5 (line 49 at bd0a6c5), and the first run failed that case (`probe/check1-win26.out`, which does not print the location line, so whether the line number was right then is not known). Fixed: the check reads the line and the column from the fixture, and the next run passed (`probe/check2-win26.out`).
- Why: the column was taken from the fixture's other `test(` calls, before the new ones were put inside the block.
- Rule going forward: none new; "Writing code and docs" step 15 already says an expected value comes from a run or from the code, not from counting by hand.
- Status: open

## 2026-11-17: TaskStop left a release check running, a second time
- What went wrong: in RS-T-hang75, `dev/release-check.sh --sums --quick` was started in the background and stopped with TaskStop, so that `LESSONS.md` could be edited while nothing read it. Three `bash.exe` processes running `release-check.sh` were still there after the stop (pwsh `Get-CimInstance Win32_Process`). `taskkill /PID <first> /T /F` ended all three, and a second listing found none of them and no test `node.exe`.
- Why: the same as "TaskStop did not stop a background harness, and its leftovers were reported unchecked" (2026-11-16): on Windows TaskStop ends the task's outer shell, and the script under it goes on.
- Rule going forward: `PLAYBOOK.md` "Constraints and known limits", the TaskStop bullet.
- Status: promoted to PLAYBOOK ("Constraints and known limits", the TaskStop bullet)

## 2026-11-17: A fix of a summary sentence named one exception, and its list held three
- What went wrong: in RS-T-hang75, round 3's fix of the round 2 sentence "each reproduced here by a case or mutation" named item 3 as its one exception; items 2 and 5 of the same list were deferred with no case here (round 4 finding 2, docs WRONG). The two lessons of the same batch cited "Testing" steps 11 and 15, which are in "Writing code and docs" (round 4 finding 1, docs WRONG).
- Why: the fixed sentence was read against the finding that drew it, not against each item of its list. The section name was taken from older lessons that cite "Testing" for those numbers, not from `PLAYBOOK.md` as it is now.
- Rule going forward: a fix of a summary sentence is read against every item it covers, as "Writing code and docs" step 15 says for the sentence itself. A lesson or note that cites a `PLAYBOOK.md` step names the section the step is under in the file at that commit (`grep -n "^## " PLAYBOOK.md`).
- Status: open

## 2026-11-17: A line-break fix escaped two of the four characters the reader splits at
- What went wrong: in RS-T-hang75, round 2's fix for a stop message broken across stderr lines escaped the line feed and the carriage return. Node's test runner also splits stderr at U+2028 and U+2029, so a command holding either still lost its annotation (round 3 finding 1, CONFIRMED by the reviewer on Windows and in WSL). The same round found no case held a carriage return, so its mutation passed (finding 2).
- Why: the fix was written from the reviewer's example, a line feed, and the class (every character the TAP reader splits a line at) was not listed before the fix.
- Rule going forward: no new step. `PLAYBOOK.md` "Writing code and docs" step 11 says to write down the example's class and say for each member whether the fix and the test cover it.
- Status: promoted to PLAYBOOK (a sighting after promotion; "Writing code and docs" step 11)

## 2026-11-17: A note said each finding was reproduced here, and one was only the reviewers'
- What went wrong: in RS-T-hang75, the round 2 bullet said each finding was reproduced here by a case or mutation that fails on 621a631. Item 3, the self-check's budget, had no case or mutation; its run on 621a631 was the reviewer's, and the run here was on the new files (round 3 finding 3, docs WRONG).
- Why: the sentence was written for the four fixes that have a case, and item 3 was not read against it before the commit.
- Rule going forward: no new step. `PLAYBOOK.md` "Writing code and docs" step 15 says a sentence that sums up several reports is read against every item it covers, and names the exceptions.
- Status: promoted to PLAYBOOK (a sighting after promotion; "Writing code and docs" step 15)

## 2026-11-17: A batch was staged before `--sums` rewrote SHA256SUMS, and went out with the old sums
- What went wrong: in RS-T-hang75, round 2's batch was staged (`git add -A .github ...`) and then `--sums --quick` ran, which rewrote `SHA256SUMS` for the four changed `.github` files. The rewritten file was not staged again, so commit 4a69e2c was pushed with the old sums; `git status --short` right after the commit showed ` M SHA256SUMS`. Fixed forward in the next commit.
- Why: the earlier commits of the item staged `SHA256SUMS` after the check; this time staging came first, for the dash scan, and the order was not checked again. A sibling of "New files were left out of SHA256SUMS" (2026-11-15).
- Rule going forward: right before `git commit`, `git status --short` shows no line with a change in the work tree (a second column other than a space); `SHA256SUMS` is staged after the last `--sums`.
- Status: open

## 2026-11-17: Read-only checks went through `node -e` against the constraint
- What went wrong: in RS-T-hang75, two read-only inspections (a job record's steps and its annotations, saved as JSON) ran as `node -e` one-liners, against the constraint in `CLAUDE.md` and the task's brief that scripts go to files with the Write tool, never heredocs or `node -e`. Nothing broke: no backslash was in them.
- Why: the reads felt too small for a file, and the rule was read as being for scripts that change things.
- Rule going forward: none new; the rule covers every script, read-only ones included. A one-off read uses `gh api --jq` or a saved script file.
- Status: promoted to PLAYBOOK ("Constraints and known limits", first bullet, which names read-only scripts since RS-T-clockstep's second sighting, 2026-11-18)

## 2026-11-17: A source reading took a test's options from where it was built, not what it inherits
- What went wrong: RS-T-hang75's notes and the lesson below said Node's runner gives the file-level test no timeout on v22.x, v24.x and v26.x, read from the options `runTestFile` passes. On v22.x the `Test` constructor copies the parent's timeout into every subtest (`test.js` line 554), so `--test-timeout` limited each test file as a whole; v24.x and v26.x set it to null afterward. CI's self-check on ddfd0a9 showed 2 of 6 on the three Node 22 jobs, and review round 1 found the cause.
- Why: the reading stopped at the call that builds the object and did not follow what its constructor takes from the parent; Node 22 was not run here, and the claim was labelled CONFIRMED from that reading for all three branches.
- Rule going forward: a claim about a value a runtime object gets is read through its constructor and any later assignment, on each version claimed; a version not run is named as read only, and a check that runs on it (here CI's self-check) is read before the claim goes into notes as CONFIRMED.
- Status: open

## 2026-11-17: A release check ran beside a probe started in the same message
- What went wrong: in RS-T-hang75, `node .github/test-limits-check.js` (12 node processes, 3 s limits) and the background `dev/release-check.sh --sums --quick` were sent in one message, so the probe ran during the suite's first minute. The check failed 3 "git pointers" tests with RS-T-gitcfgload's sign (779 s against 411 s for the run before); they passed alone, the change touches no file under `plugins/`, and the next check, run alone, passed on every line.
- Why: the two calls were sent together to save a turn, and the release check's sensitivity to load was not weighed.
- Rule going forward: a release check runs alone: no probe, test or other check of the session is started in the same message or while it runs, and the node process count is logged at its start and end.
- Status: open

## 2026-11-17: Moving a step's lines into a script dropped the step shell's `-e`
- What went wrong: in RS-T-hang75, the three test steps' inline `run:` lines moved into `.github/run-tests.sh`, written with `set -u` only. GitHub runs a `shell: bash` step with `-eo pipefail`, so before, a `tap-annotate.js` that threw failed the step; in the script, a passing run with a throwing `tap-annotate.js` exited 0 (CONFIRMED by a run on a copy). The line-by-line read of the staged diff caught it before the commit.
- Why: the move copied the lines, not the shell options they ran under.
- Rule going forward: when a workflow step's commands move into a script, the script starts with the options the step's shell had (`set -eo pipefail` for `shell: bash`), and a run with one command made to fail shows the step's exit status is the same as before.
- Status: open

## 2026-11-17: A stop by command-line pattern stopped the shell that ran it
- What went wrong: in RS-T-hang75, a scratch script (`leftovers.ps1 -Stop`) stopped the `node` and `bash` processes whose command line named `limits-mut-` or `trailmark-limits-`. The Bash tool's own shell for that call held those words too (the `rm` of the same folders came next in the command), so the script stopped it, and the call ended with exit 255 (CONFIRMED: the next listing showed the six leftovers gone and only the current call's shells matching).
- Why: the stop ran in the same call as text holding its own pattern; `CLAUDE.md`'s note that an inline command's text shows in the process list was read for `ps | grep` probes, not for a stop.
- Rule going forward: a script that stops processes by a pattern lists them first, in one call, and stops them in a separate call whose command line holds none of the pattern's words; it leaves out the Bash tool's own shells (`bash.exe -c "source .../shell-snapshots/..."`).
- Status: open

## 2026-11-17: A control call hit a 5 s limit because process starts were slow
- What went wrong: in RS-T-hang75's probe, the control case (`execFileSync` of `node --version` under the new preload with a 5 s limit) was stopped by the limit, and looked like a fault in the preload. Three plain `node --version` runs right after took 1,889, 4,763 and 628 ms at about 49% CPU load; two reruns of the control passed.
- Why: the probe's limit was sized for the hangs it was meant to stop, not for the slowest start of a call meant to pass.
- Rule going forward: a probe limit under 10 s on this PC is given only to calls meant to be stopped; a call meant to pass gets its own limit of minutes, or none.
- Status: open

## 2026-11-17: The planned fix was a flag that could not end the hang most of the tests can have
- What went wrong: RS-T-hang75's plan was `node --test --test-timeout`. Node's runner gives the file-level test no timeout on v24.x and v26.x (on v22.x it does, which this entry first missed; see "A source reading took a test's options ..."), and the limit runs on the test's own thread (Node source, branches v22.x, v24.x, v26.x); a probe showed it never ends a busy loop or a `spawnSync` with no `timeout`, and with a timer left open the run went on past the limit until `--test-force-exit` was added. Most tests here wait in synchronous child calls (`grep -c` finds 110 lines of `handoff-checks.test.js` that name `spawnSync`, `execFileSync` or `execSync`).
- Why: the plan named the flag from its docs, not from a run against each shape of hang.
- Rule going forward: a limit is shown on each shape of hang it is meant for (an async wait, a block in the test's own code, a synchronous child call, a child that leaves a grandchild holding its pipe) before it goes into a check, beside a control that passes.
- Status: open

## 2026-11-17: A probe file was rewritten while a background run of it was going
- What went wrong: in RS-T-hang75, the probe's test file was rewritten with new modes while the third configuration of `all.sh` was starting in the background, so that configuration's results could not count; it was run again after the first run ended.
- Why: the run's end was not checked (its "all done" line) before the edit, against PLAYBOOK "Testing" step 16.
- Rule going forward: before editing a probe's files, check that no background run that reads them is still going; new modes go into a copy.
- Status: open

## 2026-11-17: The coordinator said a folder waited on the user after the user had answered elsewhere
- What went wrong: the coordinator session told the user that the Codex scratch home `E:\DevTemp\h78x-919ZLG` (PR 78's host run) was "still waiting on your word", twice, and asked what to do with it. The user had already answered in the launchover session, signed out with `codex logout` there, and the folder was removed (CONFIRMED here on 2026-11-17: a listing of `E:\DevTemp` found no `h78x*`; CONFIRMED by the launchover session, not re-run: the user's answer, the logout and the removal, in that session's transcript and in its message to the coordinator, with its own listing at 20:31Z). The listing shows the folder gone when it was made, not when it went.
- Why: the coordinator took the item's state from that session's earlier message and from its own handoff text, both older than the user's answer, and did not list the folder or read the session's latest turn before each mention.
- Rule going forward: before telling the user that something waits on them, check its current state in that same turn (a listing, `gh`, or the owning session's latest turn), and say when it was checked.
- Status: open

## 2026-11-17: Handoff rewrites from `trailmark.js handoff` output added a blank line each time
- What went wrong: in RS-T-launchover, the session rewrote the handoff three times by piping `trailmark.js handoff` output through a script that stripped the version line and front matter and replaced one line. Each write kept the output's trailing newline, and the saved handoff grew by one blank line per write (62, 63, 64 lines; CONFIRMED by that session with `cat -A` on the tail, not re-run here).
- Why: the script did not normalize the end of the text, and the line count in the `handoff saved:` message was not compared with the one before.
- Rule going forward: a script that rebuilds the handoff from `handoff` output trims trailing whitespace and ends with one newline, and the line count printed after each write is compared with the last one.
- Seen again 2026-11-27 and 2026-11-30 (second and third sightings): on 2026-11-27 `handoff.md` ended in a run of blank lines (lines 48 to 61 empty, by Read in Q89's session; not re-run here). On 2026-11-30, in Q94, a write of `handoff` output with its version line cut went from 51 to 52 lines with no line added. The cause was not traced either time (HYPOTHESIZED: the saved output kept its trailing blank lines). Seen three times, so it is due for a PLAYBOOK step in a PR of its own.
- Status: open

## 2026-11-17: Handoff texts went in through heredocs against the promoted rule
- What went wrong: the coordinator session wrote three handoff checkpoints through a quoted Bash heredoc (`write-handoff <<'EOF'`), on 2026-11-16 and 2026-11-17. The texts held no backslash, so nothing was lost (CONFIRMED: no `\` in the texts as sent, read back from the commands).
- Why: "Constraints and known limits" in `PLAYBOOK.md` was not read before the writes. Its first bullet names "a handoff" among the texts that go to a file with the Write tool first.
- Rule going forward: none new; the promoted rule holds. A handoff text is written to a file with the Write tool and passed to `write-handoff` from that file.
- Status: promoted to PLAYBOOK (a sighting after promotion; "Constraints and known limits", first bullet)

## 2026-11-16: A script went in through a heredoc against the promoted rule, and lost a backslash
- What went wrong: in RS-T-launchover, the script that rebuilds PR 78's body (`pr-body-2.js`) went in through a Bash heredoc, and an exact-match check refused a block that was there: a doubled backslash in its old text reached the file as one (CONFIRMED: a one-line heredoc with a doubled backslash reached its file with one). A fix through an inline `node -e` then broke the script's syntax (seen in that session, no file kept), and the script was rewritten with the Write tool. The same session had made several other edits inline (`node -e`).
- Why: the rule was already there and was not followed. `PLAYBOOK.md` "Constraints and known limits", first bullet, says the collapse happens "a quoted heredoc included" and that no script goes in inline (`node -e`, a heredoc); this is a sighting after promotion, following "A handoff edit went in through a heredoc, and ran its read from the scratch folder" (2026-11-15) and six earlier entries since 2026-11-07 whose titles name a heredoc, `node -e` or the inline rule. The lessons check before the work used other words (host, plugin, hook) and did not show that bullet.
- Rule going forward: no new step. Before writing any script or edit command, read "Constraints and known limits" in `PLAYBOOK.md`, not only the lessons the keywords bring up.
- Status: promoted to PLAYBOOK (a sighting after promotion; "Constraints and known limits", first bullet)

## 2026-11-16: TaskStop did not stop a background harness, and its leftovers were reported unchecked
- What went wrong: for the reboot, `join-alt.sh` (RS-T-joinheadroom) was stopped with TaskStop at 19:05:43, and the stop was reported done with its clone "left behind". The harness kept running: it finished its last run, removed its clone itself and wrote its end line at 19:11:15 (`join-alt-1.out`). At 19:09:23, 48 node processes running `busy.js` were counted and the clone was still listed; `stop-busy.ps1` (its result at 19:11:18) found 11 and stopped them (left=0). That all 48 were the harness's (it starts 48) is INFERRED. The harness's own `kill` runs only after its last run (P run 3, started 19:05:38; its end line at 19:11:15), so it came after the count of 48 at 19:09:23 (INFERRED from those times); the files do not show whether it came before `stop-busy.ps1` counted 11 (its result at 19:11:18). If it did, 11 loops outlived it. The `--sums --quick` stopped at the same time (its bash started 18:46:59) was also still running at 19:09:23. A docs reviewer found it from the output file.
- Why: on Windows TaskStop ended the task's outer shell, and the bash running `join-alt.sh` went on without it (CONFIRMED: the task's output reads `[killed]`, and `join-alt-1.out` lacks the `exit` line the outer shell would have appended after the script, yet ends with the script's own `end 19:11:15`). The clone was named from a listing at 19:09:23, made while the harness still ran, and not listed again after the loops were stopped.
- Rule going forward: after stopping a task, look for the script itself by command line in the process list, not only its helpers, and wait for it to end or stop it by its PID. Name what is left only from a listing made after it ended.
- Status: promoted to PLAYBOOK ("Constraints and known limits", the TaskStop bullet, after a second sighting on 2026-11-17)

## 2026-11-16: A clock change passed three review rounds and broke two tests that stub the clock
- What went wrong: RS-T-launchover moved the launcher's hook clock to `performance.timeOrigin`. Three review rounds found nothing wrong in the launcher, and then the owner's `--sums --quick` failed "git pointers: finding the repo for a hook stops with the hook's time (RS-A-firstcheck)" in both copies. It and a test in `context-watch.test.js` stand the clock still with a preload that replaces `Date.now`, frozen at a time taken after `timeOrigin`, and expect exact budgets: 1980 came for 2000, 3 of 3 at rest (`only-5.out` in `rs-t-launchover/` of the sessions' notes folder). The first reading of the failure was load; the numbers showed it was not.
- Why: the briefs asked for every reader of `T0` and `started` in the launcher, not for the tests that stub the clock those readers use. The `--only` runs covered the new test and the "commits since the handoff" tests, and `--sums --quick` ran only after the last round. `context-watch.test.js` is a long suite that `--quick` skips.
- Rule going forward: for a change to a clock or any other value that tests stub, search every test file, long suites included, for stubs of it (`Date.now =`, `performance`, a preload) before the first review round, and run each test found with `--only`. Run `--sums --quick` before the first round, not only before the push.
- Status: open

## 2026-11-16: Two edits ended on a space and lost it, and the diff was not read before the commit
- What went wrong: in RS-T-launchover's round 2 batch, two Edit calls had an old and new text that ended on a space, and the space was dropped. `const times =/^` and `budget === 0,` with the message right after the comma went into 5a2dd38 in both copies. Round 3 (Opus) found them (R3-2); confirmed here by grep.
- Why: PLAYBOOK "Committing" step 5 was not followed: neither that an edit's text ends on a visible character, nor that the diff is read line by line before the commit.
- Rule going forward: none new; PLAYBOOK "Committing" step 5 holds. This is a sighting of a promoted rule not being followed.
- Status: promoted to PLAYBOOK ("Committing" step 5)

## 2026-11-16: A clock test held the reported clocks and passed a reader that counted 10 s too much
- What went wrong: round 1 of RS-T-launchover made the test "hook clock" bound both clocks the launcher reports (`T0`, `started`) from both sides. Round 2 (Opus) found that a launcher whose script limit or git clock counted 10 s more than the clock it printed still passed 2 of 2 (`spentOver10s`, `sinceOver10s`; `repro-r2-1.out` in `rs-t-launchover/` of the sessions' notes folder). The fix bounds each time spent from above by the time from its clock to the end of the spawn.
- Why: the mutation list after round 1 mutated the clocks and the report lines, not the code that reads the clocks after the report.
- Rule going forward: when a test checks a value the code reports, its mutation list also mutates each reader of that value after the report (each place the value is used), and the test bounds what each reader gives, not only the report.
- Status: open

## 2026-11-16: A commit after `git add plugins` also took a file staged before
- What went wrong: RS-T-launchover's round 2 batch was committed after `git add plugins`, and the commit also took `LESSONS.md`, staged earlier in a form that missed a "Status: open" line (fixed in the working tree only). The commit's `LESSONS.md` fails `dev/lessons.sh --check` until the next commit.
- Why: `git commit` commits the whole index, and the index held an earlier `git add`; `git diff --stat` before the commit showed working-tree changes, not the index.
- Rule going forward: right before each commit, read `git diff --cached --stat` and check it lists only the files meant for that commit.
- Status: open

## 2026-11-16: A time fix cut the longest overrun and left the lost handoffs as they were
- What went wrong: RS-T-launchover moved the launcher's clocks to the process's start. Under 48 busy loops the longest session start fell from 15,155 to 11,766 ms, but 9 of 16 starts lost the handoff with each version (`lost.js` over `alt-*.out` in `rs-t-launchover/` of the sessions' notes folder). With the parent, 5 starts ran past 10 s with no stop and 4 were stopped; with the fix, all 9 were launcher stops, each of them still past 10 s. Read by its longest time alone, the fix looked like it closed the item.
- Why: the host's limit counts time no limit inside the process can see (the process's start before Node records it, up to 2,113 ms here, and its exit, up to 1,026 ms), and under that load the script needed more than what was left.
- Rule going forward: a fix for a hook that passes its host's time limit is measured, for the parent and the fix, by the count of runs whose output the user would lose (stopped by the launcher, or past the host's limit), and the notes give that count beside the times. The time outside the process is measured beside it with a bare process spawn under the same load.
- Status: open

## 2026-11-16: The busy loops that reproduced a load failure the day before did not reproduce it
- What went wrong: RS-T-startstopped's repro of the stop was 16 busy loops (one per core), with 16 Codex and 46 node processes of other work running. On 2026-11-16, with lighter other work, 20 session starts under the same 16 loops all ended by 8.7 s (`probe2-1.out`). 48 loops (three per core) brought 8 of 20 past 10 s (`probe2-2.out`).
- Why: the repro's load was the loops plus the background, and only the loops were written down as the repro.
- Rule going forward: a repro of a load-only failure names the background load it ran under (the load snapshot's counts) beside its loops. When the same loops don't reproduce it, the loops are raised (to three per core) before the failure is called gone, and the notes say which load reproduced it.
- Status: open

## 2026-11-16: A CI re-run was started with auto-merge on, before the hang lesson was read
- What went wrong: PR #75's job "windows-latest, Node 22" hung and was cancelled at 45 min. Another session suggested re-running it and checking that auto-merge was still set; the job was re-run with auto-merge on. The lesson "A job that hung had no time limit and left no log" (open then, promoted 2026-11-19) says to take auto-merge off, re-run the job alone three times, and leave the merge to the user. Auto-merge came off at 21:19:37Z, 30 s after the re-run's job started (21:19:07Z) and long before it could finish.
- Why: the lessons check was skipped for a step that came in as another session's suggestion, and the suggestion was taken as the plan.
- Rule going forward: a CI failure, hang or cancel is a step like any other: run `dev/lessons.sh` with its words (`hang`, `job`, `cancel`, `rerun`) before the first command, a re-run included. A plan from another session is checked against the lessons before it is followed.
- Status: open

## 2026-11-16: A test failed only because the checkout sat at a long path
- What went wrong: the docs branch of the Codex trials, checked out under the session's scratch folder, failed `injection: a note shortened to fit is never cut inside the launcher's path` (`169 > 150`) in `--sums --quick`, on a docs-only change. The same `plugins/` files passed in the usual worktree and in a checkout at `E:/DevTemp/cxd`.
- Why: the test puts the launcher's path at character 140 of each note and expects the 300 cut to overflow the budget. With the launcher path at 158 characters or more, the 300 cut drops the whole path (140 plus the 29 of the marker), 7 such notes fit, and the 150 cut the test checks is never reached. The scratch folder's path made the launcher 158 characters long.
- Rule going forward: a check runs from a checkout at a short path (the usual worktree, or one under `E:/DevTemp`), never under the session's scratch folder. A failure in a checkout at a new path is first compared with the same commit at a short path.
- Status: open

## 2026-11-16: A sandbox trial passed because the folder under test was inside a root the sandbox opens
- What went wrong: the Codex trials' checkpoint run under `-s workspace-write` first ran as read-only (no `[windows]` sandbox setting, repo not trusted), then saved the handoff with no approval. The scratch memory folder was under `%TEMP%`, and Codex's workspace-write lets commands write there unless `exclude_tmpdir_env_var` is set. A later run that needed the sandbox off (`danger-full-access`) was refused by the session's permission check.
- Why: the scratch layout put everything under the temp folder for easy clean-up, and the run's result was read before the policy it ran under.
- Rule going forward: a sandbox trial reads the policy each run actually got (the rollout's `sandbox_policy` line) before its result, and puts the folder under test outside every root that policy opens (temp folders included), or closes them. A trial step that needs a sandbox off is planned as the user's step from the start.
- Status: open

## 2026-11-16: An insert script copied the file's top line into the text it inserted
- What went wrong: the script that put the Codex trials' notes into `dev/release-state.md` used `String.replace` with the notes as a string. The notes held `` `^Bash$` ``, and `` $` `` in a replacement string means "the text before the match", so the file's top line went into the insert and the script's own count of the top line's anchor failed (nothing was written).
- Why: JavaScript reads `$&`, `` $` ``, `$'` and `$1` in a replacement string as patterns, and notes about regexes hold `$`.
- Rule going forward: a script that inserts text into a file passes the replacement as a function (`t.replace(anchor, () => text)`), and checks after the replace that the text is in the result word for word.
- Status: open

## 2026-11-16: A probe read the wrong line of a zip listing, and the listing hid the field that differs
- What went wrong: RS-T-ziptz's probe printed line 4 of `unzip -l` as "the first entry's time" and got a row of dashes: git puts the commit id in the zip comment, which moves the listing down a line. Read at the right line, `unzip -l` showed the same time for a zip built with `TZ=UTC` and one built without, though their sha256 differed. The first comment in `build_zip` had said "a zip entry's time is local time", taken from the item's notes. `unzip -Zv` showed that only the DOS date and time follow the time zone, and the UT extra field holds the same instant in both.
- Why: the probe took a fixed line number from memory of the tool's output, not from that output. The comment named a cause no run had shown at the level of the bytes.
- Rule going forward: a probe that prints one line of another tool's output prints that line's label or header with it, so a wrong line shows as wrong. Before a comment says why two files' bytes differ, a tool that shows each field (`unzip -Zv`, `cmp -l`) is run on both, and the comment names the field it showed.
- Status: open

## 2026-11-16: A deferred item named four letters, and its class had six
- What went wrong: RS-T-foldletters said the decision test's paths needed `s`, `S`, `k` and `K`, for U+017F and the Kelvin sign. Probing every fold of the six characters the test's comment names, at the parent's test, found two more compares that passed, besides those of the four letters: U+0131 read as `I`, and U+0130 read as `I` (`mutations-1.out` in `rs-t-foldletters/` of the sessions' notes folder). A fix that added only the four letters would have left two of the six with no letter to meet.
- Why: the item was written from the one mutation that drew it (round 4 of RS-A-redirect), and the record's fix named that mutation's letters, not the class.
- Rule going forward: a deferred test gap is fixed for the class its test's comment names, not for the repro alone. Before the fix is written, each member of that class gets its own mutation, run on the parent's test, and the list of those that pass sets what the fix must cover (PLAYBOOK "Testing" step 8 says the same for a new test).
- Status: open

## 2026-11-16: A test comment said "at rest" about a gap only a quick launcher closes
- What went wrong: RS-T-startstopped's round 1 batch bounded the launcher's own time (3 s) and wrote that the gaps left were "under load only", with the bound failing them all at rest. Round 2 showed a launcher slow at rest reopens every gap on an idle machine (a mutation slowing the launcher 3 s made a sandbox-only hang skip). The mutation list had slowed the launcher, but never together with the round's fault mutations.
- Why: the comment named the cause of a slow launcher (load) where the code tests only the measure (spent). Each fault was tried with a quick launcher and alone with a slow one, not combined.
- Rule going forward: a comment that scopes a gap says it in terms of what the code measures, and each fault mutation the fix is meant to catch is also run with the other input the guard reads set past its bound, to see the gap the comment names.
- Status: open

## 2026-11-16: A load control was sized from busy loops, and real load failed it
- What went wrong: RS-T-startstopped's first test fix failed a stopped session start unless the launcher's own work had left the script more than the 300 ms floor. Its bound came from the stops seen with 16 busy loops (the probe printed 5.7 and 5.9 s of the launcher's own work at its two stops there). The first `--only` run on the fix ran while other sessions kept the processor at 100% (16 Codex processes), and the launcher spent 8.7 to 13.1 s: 3 tests failed on the control itself.
- Why: the bound was read from one kind of load and taken as the edge of all load. Busy loops load the processor only; that the other work slowed the launcher more by starting processes and reading the disk is INFERRED, not measured.
- Rule going forward: a control that tells load from a fault is tried under the machine's real background load as well as under busy loops before it is kept, and a bound that real load crosses is dropped, with the case it no longer covers named in the test's comment.
- Status: open

## 2026-11-16: A script split "path:sha" at the drive letter's colon
- What went wrong: RS-T-startstopped's `alternate.sh` passed each clone as `"$dir:$sha"` and split it with `${x%%:*}`. Its paths start with `C:/`, so both clones were made in a folder named `C` in the worktree, the four timed runs each found no clone and ended at once, and the cleanup removed paths that did not exist. The stray clone was found in `git status` and removed by its literal path.
- Why: a pair packed into one text with `:` between, on a system where `:` is part of every absolute path. The script also did not check that each clone was where the runs would look for it.
- Rule going forward: a script never packs a path with other values into one text split at a character a path can hold; it takes them as separate arguments or arrays. After it makes a folder, it checks the folder at the path it will use, and stops if it is not there.
- Status: open

## 2026-11-15: A merge that kept both sides' new entries left one without its Status line
- What went wrong: merging `main` into the pause watch branch, `LESSONS.md` had one conflict block, both sides' new entries at the top. Both sides' last entries ended in `- Status: open`; git kept that line once, as context after the block, so keeping both sides gave one entry no Status line and put a blank line before the other's. `dev/lessons.sh --check` found it (1 bad).
- Why: a conflict block holds only what differs; a line both sides end with sits outside it, and a resolver that keeps "ours, then theirs" gives it to one side only.
- Rule going forward: after resolving a conflict in a file of entries, run its format check (`dev/lessons.sh --check`) and compare the sorted entry titles with the union of both parents' before the merge commit.
- Second sighting (2026-11-16, merging `main` with PR 74 into `claude/codex-trials`): the entry "An insert script copied the file's top line into the text it inserted" lost its Status line the same way; `dev/lessons.sh --check` showed 1 bad, and the line was put back.
- Status: promoted to PLAYBOOK ("Committing" step 6)

## 2026-11-15: A load log printed nothing, and the runs it was for were already done
- What went wrong: `rerun-pattern.sh` logged processor load with `pwsh` before and after each of three test runs. In that background shell `pwsh` was not on PATH (an earlier script of the same shape, two hours before, found it), so each log line was empty after a "command not found", and the one run that failed has no load reading of its own. The reading was taken after, with the full path.
- Why: the script did not check that its probe works before the runs, and printed an empty value as a reading.
- Rule going forward: a script that logs a measurement calls the probe once before the work, stops if it gives no value, and names the program by its full path (`/c/Program Files/PowerShell/7/pwsh.exe`).
- Status: open

## 2026-11-15: The record said every reviewer's mutation was caught, and one report listed one that passed
- What went wrong: the pause watch's round 2 bullet said "Each reviewer re-ran mutations of the batch's fixes and each was caught". `r2-security.md` listed five, and one (the early path back to `!word`) passed 12/12. The regression reviewer of round 3 found it.
- Why: the sentence was written from the three reports' hand-back summaries, as a summary of all of them, and the reports were not read line by line beside it. The one that passed was the one the notes already called untellable, so it read as nothing new.
- Rule going forward: a sentence that sums up several reports ("each", "all", "none") is checked against every item of every report it covers before the commit, the expected exceptions included, and names any exception.
- Second sighting, the same evening: round 4's reviewer found the round 3 bullet "The batch's check" called every failing answer `git-timeout` and gave one expected value per test, where the kept TAP showed `count: 1` in one copy and an empty answer from a refused git check in another case. It was written from the summary lines of `release-check.sh` and two `error:` blocks, not from each failing case.
- Status: promoted to PLAYBOOK ("Writing code and docs" step 15, its last sentence)

## 2026-11-15: A class typed out by hand left out four of its members, and a comment said "each" over three of eleven
- What went wrong: the batch after the pause watch's round 1 added a test that loops over "names every object has", typed as a list of nine; `Object.prototype` has four more (`__defineGetter__` and the other three of that family). Beside it, a comment said "Each word reads the same way in the message" over a loop of 3 of the 11 words. The regression reviewer of round 2 found both; no result moved, as only `constructor` was reachable.
- Why: the list was written from memory of the class, not read from where the class is defined, and the loop's sample was chosen from round 1's examples and then described as the whole.
- Rule going forward: a test's list of a class that the language or the code defines (an object's own names, a word list) is read from that source at run time, and the test asserts it covers the source. A comment that says "each" or "every" sits over a loop of every member.
- Status: open

## 2026-11-15: A handoff edit went in through a heredoc, and ran its read from the scratch folder
- What went wrong: to shorten two handoff lines, a scratch script was written with `cat <<'EOF'` in a Bash command, and the command `cd`'d to the scratch folder first. There, `trailmark.js handoff` found no repo, the script's guard (old text found once) refused, and nothing was written. Rerun from the worktree root.
- Why: a small follow-up to a script written with the Write tool a minute before was done by hand in the shell, against two promoted rules: no script goes in inline, a heredoc included ("Constraints and known limits", first bullet), and a trailmark command runs from the worktree root (lesson of 2026-11-14 "A scan that could not run printed the all-clear").
- Rule going forward: as those two rules say. A follow-up script is a new file from the Write tool, and its command runs without a `cd`. No new step.
- Status: promoted to PLAYBOOK (held by "Constraints and known limits", first bullet, read beside this rule: "No script goes in inline (`node -e`, a heredoc)")

## 2026-11-15: A table keyed by prompt words answered `constructor`
- What went wrong: the pause watch's pair table held plain objects (`{ down: 'shut down' }`), so `shut constructor` gave the `Object` function, the early path went on, and `turn constructor. Rebooting now` got no ask. The security reviewer of round 1 found it; no test or mutation had it.
- Why: "Writing" step 11 lists "a name every object has (`__proto__`, `constructor`)" for a table keyed by text, and the Set and Map tables of the same file were safe, so the inner objects were not read as tables. The step was not run on this change before the review.
- Rule going forward: as "Writing" step 11 says, for every lookup on text from outside, inner tables included; the test names the class and loops over it. Held by that step; this is its second sighting.
- Status: promoted to PLAYBOOK (held by "Writing" step 11, read beside this rule: "a name every object has (`__proto__`, `constructor`)")

## 2026-11-15: New files were left out of SHA256SUMS, and a dash went in after the dash scan
- What went wrong: the pause watch's commit a66710e had three new shipped files that `SHA256SUMS` did not list, and a `LESSONS.md` line with an en and an em dash in it. The docs reviewer of round 1 found both. `--sums --quick` had passed: the new files were untracked when it ran. The dash scan had run before that `LESSONS.md` entry was written.
- Why: `dev/release-check.sh` takes its list from `git ls-files`, so an untracked file is in neither the list nor its count, and its stale message ("run with --sums after staging your change") never shows. The scan was run once, part way through the edits, not on the commit's whole diff.
- Rule going forward: a change that adds files runs `git add` on them before `--sums`. The dash scan runs on `git diff --cached` (new files staged) right before the commit, after the last edit, notes included.
- Status: open

## 2026-11-15: An inline `node -e` edit of a scratch script lost its backslashes
- What went wrong: to add two entries to the pause watch's mutation list, a `node -e` command held the old and new text of the script. The Bash tool collapsed its `\\d` and `\\/`, the old text was not found, and the guard (the old text must occur once) stopped it with nothing written. The same edit then went through the Edit tool.
- Why: the session reached for a one-line command for a small scratch edit, against "Constraints and known limits", which says no script goes in inline, a small rewrite of a scratch one included.
- Rule going forward: as that constraint says; its guard made this a redo and not a wrong file. No new step.
- Status: promoted to PLAYBOOK (held by "Constraints and known limits", first bullet, read beside this rule: "every script, a scratch one and a small rewrite of one included, ... is written to a file with the Write or Edit tool")

## 2026-11-15: A dash scan with the dash's bytes in a bracket found nothing in a line that had one
- What went wrong: the pause watch's doc edits were scanned with `LC_ALL=C.UTF-8 grep -c $'\xe2\x80[\x93\x94]'` in Git Bash. It printed 0 for the added lines and 0 for a control line that held an em dash, and exited 1, which reads as "none found". A Node scan (a class of U+2013 and U+2014 over the added lines of the diff) found 0 in 340 added lines and 1 in its control.
- Why: in a UTF-8 locale the bracket `[\x93\x94]` names characters, and the two lone bytes are no characters there, so the pattern can't match a whole em dash. Exit 1 is "no match", the same as a clean text.
- Rule going forward: a scan for non-ASCII characters runs in Node over the diff text (`git diff` piped to a script with a `\u` class), with a control line in the same run. "Committing" step 4 caught this one through its control; this is a second shape of its `grep -P` case.
- Status: open

## 2026-11-15: A failed run's kept folder was pushed out before the review read it
- What went wrong: RS-D-jobtimeout's batch 9 check failed 3 tests, and the notes cited its kept folder. Before round 10 read it, `prune_kept` had removed it: another session's `--only` runs added more than 20 unmarked folders. Only the lines this session had printed to its console were left (`quick-14-failures.txt`).
- Why: the rule of 2026-11-08 ("Reviewers' proofs push out kept failed runs") was in `LESSONS.md` only, not in the step that is read when a run fails.
- Rule going forward: copy the failed tests' lines out of a kept folder at once (PLAYBOOK "Testing" step 4).
- Status: promoted to PLAYBOOK ("Testing" step 4)

## 2026-11-15: A record gave one reading for three cases, and a rule's reach without its skips
- What went wrong: RS-D-jobtimeout's round 6 record said the `yaml` package reads `"30 - 0"` for X11, X13 and X14, but the output it cited showed `"30 0"` for X14. The bullet "The check" said a line deeper than a value is refused "whatever the line holds", but the checker skips a blank line, a full-line comment and a line inside a block scalar before that rule runs. The round 7 docs reviewer found both (WRONG).
- Why: the reading was taken from the first case and written for the group. The rule's sentence was written from the rule's own line of code, not from the loop that decides which lines reach it. Round 8 then found that batch 7's fix cited a probe file for two cases that are in another file, and gave reviewer claims without "not re-run"; round 9 found batch 8 had miscounted those cases and missed three more such claims.
- Rule going forward: a record that gives one result for several cases checks it against each case's line in the output it cites. A sentence that says what a rule refuses names the lines that skip it, read from the code above the rule. Each case a repro names is found by a search in the file the repro cites, and a reviewer's claim copied into the notes says "not re-run" unless this session ran it.
- Status: open

## 2026-11-15: An exemption written for one valid text opened a hole of its own
- What went wrong: batch 5 of RS-D-jobtimeout refused an `&` or a `*` that starts a token, except one followed by `&`, so that the shell's `&&` would pass. The anchor `&&k` and its alias `*&k` passed through that exemption and got a limit of 400 past the check (review round 6). Its quote rule took any quote as the start of a quoted value, and a quote inside a plain key hid an anchor after it. Round 6's mutations also showed that three rules batch 5 added had no case that failed without them: PLAYBOOK "Testing" step 8 was not run on that batch. The fix the coordinating session first asked for (refuse every `&` or `*` that starts a token) would have refused two `if:` lines of `tests.yml`.
- Why: the exemption was taken from the valid text that tripped the rule (`a && b`), not from where the format can hold the refused thing. YAML reads an anchor or an alias only where a node starts, and a quote starts a quoted value only there too.
- Rule going forward: an exemption to a refusal is written from the format's own rule for where the refused thing can occur, and each exemption gets a case with the refused thing written right next to the exempted text (`&&k` beside `&&`). After each batch of a check's rules, mutate each new rule alone and see a case fail (PLAYBOOK "Testing" step 8).
- Status: open

## 2026-11-15: A third hang sat in the data with no note naming it
- What went wrong: RS-D-jobtimeout's notes said a macOS job hung twice. The data its own script fetched held a third: run 42450240343 (push to `main`, 2026-11-08), whose job "macos-latest, Node 26" ran 6 h 5 min with no step reported and ended `cancelled`. No session had noticed it at the time, and this session did not see it in its data either; the round 2 reviewer found it.
- Why: the sizing scripts read passing jobs only, and nobody looked at the long jobs of the other conclusions.
- Rule going forward: when run data is gathered for an item, also list the longest jobs of every conclusion (cancelled and failed too), and check each against the notes before the notes say how often something happened.
- Status: open

## 2026-11-15: A value check looked for bad numbers instead of holding the value to one shape
- What went wrong: `dev/check-workflow-timeouts.js` read the decimal numbers in a `timeout-minutes` expression and checked their range. A hex or exponent number, a negative one (read as positive), a bare context and a function all passed, and so did any limit written as a step's first key (`- timeout-minutes:`), which its line pattern never matched (review round 2). Round 3 found three more forms that still passed after batch 2: a flow-style step, a quoted key and a space before the colon. Round 4 found one more: a double-quoted key with an escape (`"timeout\x2dminutes"`).
- Why: the check was written against the bad values that came to mind, so each new form needed a new rule; the forms YAML allows for a key were not listed.
- Rule going forward: a check on a value says the one shape it accepts and refuses everything else, and a line that names the key in a form the check does not read is a fault too. Before the pattern is written, list the ways the format can write the key (for YAML: a plain key, a list item's first key, a flow mapping, a quoted key, a space before the colon) and give each a case.
- Status: promoted (PLAYBOOK "Writing code and docs" step 8, its last sentence, added in batch 4 of RS-D-jobtimeout after rounds 2 and 3 found the gap)

## 2026-11-15: A step limit could never fire before its job's limit
- What went wrong: the first cut of RS-D-jobtimeout gave the step "Checks added in 0.4.5" a limit of 25 minutes on every system, with a job limit of 20 on Linux and 25 on macOS. The step starts after other steps, so the job's limit always came first there, and the comment that a hung test ends before the job was true on Windows only (review round 1).
- Why: each limit was sized against its own slowest time, and no one added up where a step starts and where the steps after it end.
- Rule going forward: a limit inside another (a step in a job, a call in a hook's budget) is checked against the outer one by a script: for a hang at each inner place, with everything else at its slowest seen time put before it, the inner limit must fire first and what runs after it must still fit. The script's output is named in the notes.
- Status: open

## 2026-11-15: A time limit sized from a guess, then from a short window, was too tight
- What went wrong: RS-D-jobtimeout's fix idea of 2026-11-11 was about 20 minutes per job. The Actions API showed healthy Windows jobs taking up to 21.5 minutes, so that limit would have cancelled passing jobs. Then the first step limit for "trailmark tests", 10 minutes, was sized from the last 20 + 20 runs (slowest 4.2 minutes); the last 100 + 100 runs had one of 7.28 minutes, and it went to 15 before any commit. Then review round 1 found that the 100 + 100 window, too, left out 62 passing PR runs and every passing job inside a failed or cancelled run: over all of them that step's slowest was 7.45.
- Why: the idea was written from the macOS step's usual time, with no reading of the other systems' jobs, and the first data window held only the newest runs, which were not the slowest. The second window still asked for passing runs, where the rule's own words ask for every listed run.
- Rule going forward: a time limit is sized from the slowest passing time over the widest window the data gives (every run that is still listed, not the newest 20), for each system on its own, and the notes give the ratio of each limit to that time with the run it came from.
- Status: open

## 2026-11-15: The record merged with "not pushed" in two places
- What went wrong: the first line of `dev/release-state.md` said the branch of the open-lessons pass was "committed there and not pushed", and the bullet of the pass said "not pushed". The push and PR 67 came after the commit that wrote them, and both places merged to `main` as they were. A notes change after the merge had to correct them.
- Why: each sentence was true when it was written and named no moment. Four older places of the same file say "when this was written" for a state that changes, one of them for a push, and these two did not. A fix on the branch would have been a new push, which had to be asked first.
- Rule going forward: a sentence in the record about its own branch's push, PR or merge says "when this was written", or it waits for the commit that can name the PR.
- Status: open

## 2026-11-15: A PR opened by one session was bound to a second one
- What went wrong: session 909a8770 asked this session to bind PR 67, which it had opened from this session's branch (its report), and this session bound it. The app had already bound the PR to 909a8770, the session that ran `gh pr create` (its report, in a correction that came after the binding). The second binding was taken off again.
- Why: this session bound on the request after it had read only its own status, which said that no PR was bound to it.
- Rule going forward: before a PR is bound to a session that did not open it, read the binding of the session that opened it (`get_status` with that session's id, as the tool's description gives it; not tried here).
- Status: open

## 2026-11-15: The pass over the open lessons marked entries without reading the text they name
- What went wrong: review round 1 of the pass found marks and steps that the files contradict. An entry was marked superseded because "a shipped text gives no 'slowest found' any more", and SECURITY.md and a comment in `gitbin.js` still say it. An entry was marked as held by two older steps, and neither says its rule. A new step got a clause ("or in a check before `git status`") that no lesson has and that the code contradicts: `repoRoot` asks `farGitConfig` alone. Another step took one lesson's whole-file run from "a change to what a failed lookup means" to every change inside a function.
- Why: the marks on older steps and on shipped text were made from what the session remembered of them, while each new step was read against its lessons as it was written. The clause and the wider scope came from making one step out of several lessons: words went in so that the sentence read as one rule.
- Rule going forward: a lesson is marked superseded only after a search, run beside a control, of the files it speaks of (a shipped text, a script, a brief) for the words or the practice it names, and is marked as held by an older step only with that step's sentence read beside each sentence of the rule. A step made from several lessons keeps each lesson's scope: a condition that one lesson has is not dropped to shorten the sentence, and no place or case goes in that none of them names.
- Status: open

## 2026-11-14: The probe that found a cause held the process's working folder fixed
- What went wrong: after round 2 a probe changed one thing at a time, found that a lookup's time on a Windows drive in WSL follows the depth of the folder, and SECURITY.md gave times by depth. The round 3 reviewer measured half those times at the same depth. The time follows the folder the process works in: that folder and the ones above it cost nothing. Every run here had started in the worktree, so that never varied, and the round 2 reviewer's other times were put down to depth with no look at where its process ran.
- Why: the probe varied the folders (size, names, depth) and nothing about the process that asked. An explanation that fit the numbers at hand was written as the cause, while the reviewer's own shape was INFERRED and not run.
- Rule going forward: when a reviewer's number differs, run the reviewer's own shape first, in the same process and minute as one's own. The cause is named only once one run shows both numbers. A probe of a time lists what it held fixed (the working folder, the process, the machine), and the doc sentence names the shape. This is the second time for "A time measured in one folder was written as the drive's time": a `PLAYBOOK.md` step for the pass over the open lessons.
- Status: promoted (PLAYBOOK "Reviewing" step 4 and "Testing" steps 14 and 15, pass of 2026-11-15: second sighting of "A time measured in one folder was written as the drive's time")

## 2026-11-14: A time measured in one folder was written as the drive's time
- What went wrong: SECURITY.md, a comment in `gitfacts.js`, a test comment and the notes gave 1.7 ms for a lookup of a name that is not there on a Windows drive in WSL. The round 2 reviewer measured 0.9 to 1.2 ms in another folder of the same drive, and a limit near 4,400 names where the doc had one between 2,000 and 3,000. A probe that changed one thing at a time showed that the time follows the depth of the folder: 1.3 ms three folders down, 3.6 ms nine down. The doc also gave 0.03 s for ext4 from the third run in one process, where a process of its own takes 0.05 s.
- Why: every run here used one probe folder, four folders down, and two reviewers' runs in folders of like depth gave the same number. Agreement between runs of one shape was taken for the drive's number.
- Rule going forward: a time that goes into a shipped doc is measured in at least two shapes that differ in what could set it (depth, size, name length, a fresh process), and the doc names the shape. When a reviewer's number differs from the notes, the cause is found by a probe that changes one thing at a time before the sentence is changed.
- Status: promoted (PLAYBOOK "Testing" steps 14 and 15 and "Reviewing" step 4, pass of 2026-11-15: seen again in "The probe that found a cause held the process's working folder fixed")

## 2026-11-14: A doc sentence gave the largest size that was run, and the limit was 40 times lower
- What went wrong: SECURITY.md said that with 100,000 tracked names not on disk the check ran out of time on a Windows drive in WSL. The regression reviewer of round 1 measured the limit near 2,300 names, and a run here gave 2,000 read and 3,000 not. The sentence also left out the subfolder that the shape needs.
- Why: 100,000 was the size chosen to show that the look at the time works, and the sentence took its number from that run. The time of one lookup (1.7 ms) was in the notes and was not divided into the 4.2 s the check has.
- Rule going forward: a doc sentence that names a size at which something fails gives the smallest size that fails, from a run on each side of it, and names every part of the shape that the run needed.
- Status: open

## 2026-11-14: A new constant took a name the test already had
- What went wrong: `const few` was added to the RS-A-deepindex test, which declares `few` 44 lines up. The file did not parse, and the three WSL runs each showed "tests 1, fail 1".
- Why: the test was read around the edited line only, and no parse came between the edit and the run.
- Rule going forward: before a `const` is added inside an existing test, the test is searched for the name, and `node --check <file>` runs after an edit to a test file, before any test run.
- Status: promoted (PLAYBOOK "Writing code and docs" step 16, pass of 2026-11-15: seen first in "A new awk variable overwrote a counter" of 2026-11-09)

## 2026-11-14: A look at the time once in 500 steps was copied onto steps that ask the disk
- What went wrong: the first form of the RS-A-casefoldfs fix looked at the time once in 500 lookups of a tracked name, the way the line above it does once in 500 folders. On a Windows drive in WSL a lookup takes 1.7 ms, and 100,000 names with 5 s given answered `git-timeout` after 4,969 ms: the 0.8 s kept for what comes after was used up. The timing probe found it after the tests were written, and the time test was written again.
- Why: the idiom was taken from its neighbour without asking what one step costs here. The neighbour's step is a name in a list, and this one is a call to the disk.
- Rule going forward: a look at the time once in N steps is written only after one step was timed on the slowest disk here (a Windows drive in WSL). A step that asks the disk gets a look each time.
- Status: promoted (PLAYBOOK "Testing" step 11, pass of 2026-11-15: the step's rule, for a look at the time)

## 2026-11-14: "A fold such as NFKC" was tried as NFKC alone, and a compare after NFC passed
- What went wrong: the mutation list for RS-A-casefoldfs loosened the compare of a tracked name with the listed names by NFKC, and the wide forms among the near names told it. A compare after NFC passed every test on Linux (`wsl-mutate-1.out`). A name in the other Unicode form is a real member of this fault's class: a file system can find the one for the other.
- Why: the near names put a combining accent in, which makes another letter, and had no letter with its accent in both forms. One fold was taken to stand for all.
- Rule going forward: where a compare of names is loosened in a mutation list, NFC and NFKC are two probes, and the test has a name with an accent in both forms, each way round.
- Status: promoted (PLAYBOOK "Testing" step 10, in `dev/testing-cases.md`, pass of 2026-11-15)

## 2026-11-14: A test helper's count was called "lookups" and counted every look at the path
- What went wrong: `askFolded` counts the looks at a tracked name's own path. A new case expected one for `d/Fab` and got two: the lookup, and the look `farNested` makes when it checks the repo found there. The case failed on its first run on both systems.
- Why: the helper's comment said "the tracked names it looked up", and the earlier cases all used a plain folder, where nothing looks a second time.
- Rule going forward: a helper that counts calls says in its comment which callers' calls it counts, and an expected count is written for a shape only after the callers that look at that shape were read.
- Status: promoted (PLAYBOOK "Writing code and docs" step 15, pass of 2026-11-15)

## 2026-11-14: A test added an index entry with the id of a blob the repo did not have
- What went wrong: the `gitFacts` test for RS-A-casefoldfs added `d/F` with `update-index --cacheinfo` and the id of the empty blob, and `git commit` failed with "invalid object". The stand-ins for git use that id as plain text, where no object is asked for.
- Why: a constant that works in a made-up list was carried over to real git.
- Rule going forward: a test that adds an index entry by id takes the id from an object of that repo (`git rev-parse :<path>`).
- Status: open

## 2026-11-14: A timing probe ran past the ten minutes a foreground command gets
- What went wrong: `probe-lookups.js` timed three sizes, three runs and two versions on two disks. The largest size on the Windows drive took over three minutes for one run, and the command was moved to the background when its time ran out.
- Why: the sizes were chosen for ext4. Nothing was worked out from one small run on the slow disk first.
- Rule going forward: a probe whose sizes multiply gets its whole time worked out from its smallest run on the slowest disk before it starts, and above two minutes it starts in the background.
- Status: open

## 2026-11-14: Four open rules were not followed in one item
- What went wrong: (1) The RS-A-deepindex test counts the looks at the time in `farWorktree`, and it was not in the `--only` pattern from the first run: a whole-file run in WSL showed it, and it was changed twice. (2) A mutation probe's label was changed from "noted" to "Linux only" from the Linux run and a guess about Windows, and Windows tells it too. (3) The handoff's text went to the checkpoint through a heredoc, and an apostrophe in it ended the shell's parsing; nothing was written. (4) An Edit took the space out of `const askFolded = (` in the test file. The line-by-line read of the diff before the commit found it, while the quick check was running, and the tests and the quick check were run again.
- Why: (1) the search for tests that count a function's work was made for the new lines and not for the function. (2) one system's result was taken for the label. (3) the heredoc is the skill's first way, and the text was not looked at for quotes. (4) INFERRED from the result, the edit was not looked up: its new text ended on that space.
- Rule going forward: none new. (1), (2) and (4) are open rules seen a second time, for the pass over the open lessons to promote: search the tests for the function's name before coding in it; a probe's label stays "noted" until a run on each system printed its result; an edit's old and new text end on a visible character, and the diff is read line by line before the check that guards the commit starts, not during it. (3) A text for a command goes through the Write tool and a file.
- Status: promoted (PLAYBOOK "Planning a change" step 5, "Testing" step 16, "Constraints" first bullet and "Committing" step 5, pass of 2026-11-15)

## 2026-11-14: A permission rule grew a clause for each review finding, and the next rounds found 8 and 9 more
- What went wrong: the delegation for deferred items was written into `CLAUDE.md` "Conventions" as a list of what a session may do. Review round 1 found 12 points, and each was answered with a clause. Round 2 found 8 in the new clauses, and round 3 found 9. Several let a session act without asking in a case no clause named.
- Why: the rule listed the allowed cases and said nothing about the rest, so every case it did not name was open to a reader that follows the letter. Each fix named one more case.
- Rule going forward: a rule that lets a session act without asking gives the scope, the one condition that must hold, and a default for everything else (it is asked). When a later review round finds about as many points as the one before, stop adding clauses and cut the rule back to that form.
- Status: promoted (PLAYBOOK "Reviewing" step 6, pass of 2026-11-15)

## 2026-11-14: A step cut down to a pointer said more than the text it points to
- What went wrong: PLAYBOOK "Testing" step 10 was cut to a short step of three sentences and its case list moved to `dev/testing-cases.md`. The first sentence said the negative cases of every validator come from a loop. The list asks for a loop only where a decision is made once for each item of a list. The last sentence sent a reader to the file only before "writing or changing such a test", and the file holds the rules for stand-ins and for a test's comment too. The docs reviewer of PR 64's round 1 found both.
- Why: the first sentence was written from the list's longest clause. The check before the commit compared the moved text with the old line, and nothing compared the new step with the list.
- Rule going forward: a text that replaces a longer one with a pointer is read against each sentence of the longer one before the commit. It claims nothing the longer text limits to one case, and it names every kind of work the longer text covers.
- Status: open

## 2026-11-14: A promoted step was skipped: the log call went out without its flag again
- What went wrong: after a macOS job stalled on PR 63, `gh api .../jobs/<id>/logs` answered 404 for it, and I was about to write "no log exists". The same call for a job of the same run that had finished failed too: this `gh` refuses output with escape sequences without `--allow-escape-sequences`, as PLAYBOOK's Testing step 9 says. `gh run view --job <id> --log` gave 198 lines for the finished job and "log not found" for the stalled one.
- Why: the call was typed from CLAUDE.md's line, which has no flag, and not from the PLAYBOOK step. The control was run only after the answer looked like the one expected.
- Rule going forward: "no log" is written only with a control beside it, the same call on a job of the same run that has a log. A job's log is read with `gh run view --job <id> --log`.
- Status: promoted (PLAYBOOK "Testing" step 9 and the `gh` bullet of "Constraints", pass of 2026-11-15: until then no step named the flag)

## 2026-11-14: A scan that could not run printed the all-clear
- What went wrong: after PR 63's text was rebuilt, one command scanned it for dashes with `grep -nP '...' file || echo "no dashes"` and then sent it with `gh pr edit`. This grep refused the pattern (exit 2), so `||` printed "no dashes" and the text went out unscanned. A second scan, with node, found none. Minutes before, the handoff was read from the scratch folder and answered "version: none", since the command takes the repo from its working folder. Seen again the same day in another session: a commit script's `if ... | grep -n -P '[\x{2013}\x{2014}]'; then` got exit 2 ("character value in \x{} or \o{} is too large"), took it as no dash and printed the all-clear. That run was a check without a commit, and the scan was redone in Node before the commit.
- Why: `||` takes every exit but 0 as "nothing found", and the send was chained after the scan in the same command.
- Rule going forward: a scan prints its own count from what it read ("N lines, 0 to look at"), never an all-clear from `||`. What it guards (a send, a push, a commit) goes in a later step, after the count is read. A trailmark command runs from the worktree root.
- Status: promoted (PLAYBOOK "Committing" step 4, second sighting)

## 2026-11-14: A doc sentence was written for every shape from a run of one
- What went wrong: batch 2 of RS-A-linkgit added to SECURITY.md that a submodule in a folder you may not enter still keeps status unread. The run behind it was a submodule made with `git submodule add`. Round 3's docs reviewer ran a gitlink with no gitdir in `.git/modules` and got `''`: the sentence was false for that shape. The same batch said a submodule below a missing folder still counts toward the limit, with no test behind it.
- Why: the sentence was worded from the finding's title, not from the probe's shape, and no second shape was run.
- Rule going forward: a sentence added to a shipped doc names the shape that was run, or the neighbour shapes are run first. A sentence that states a behavior gets a test or a probe named in the notes in the same batch.
- Status: promoted (PLAYBOOK "Writing code and docs" step 12, pass of 2026-11-15)

## 2026-11-14: A stub row for a look nobody makes passed on every version
- What went wrong: RS-A-linkgit's round 1 batch added the row "below a tracked folder that is not there: a submodule below it". It fails a look at the submodule's own folder and expects that the look is not made. No version makes that look (the first one is at the submodule's `.git`), so the row passed on the commit before the fix too. The Windows mutation run had shown it: the probe for that line passed. A second row was added for the `.git`, and the dead one stayed until two reviewers of round 2 named it.
- Why: a probe that passes was read as "this system needs another row", not as "this row tells nothing".
- Rule going forward: a row that expects a look is not made is first run on the code before the fix, where the stub must fire. When a mutation probe passes, the row that should have told it is removed or repaired before another is added.
- Status: open (pass of 2026-11-15: its first sentence is PLAYBOOK "Testing" step 8; the second is not a step)

## 2026-11-14: The notes deferred five looks as a known limit, and the shipped doc named three
- What went wrong: RS-A-leftlooks and RS-A-unseencallers were deferred in dev/release-state.md with the words "what SECURITY.md calls a known limit". SECURITY.md's sentence named three of those looks. The docs reviewer of round 2 found the two that were missing and the callers outside `allSeen`.
- Why: the deferred item was written after the doc's sentence, and the sentence was not read again.
- Rule going forward: an item deferred as a known limit of shipped behavior gets its line in the shipped doc in the same step, and the notes quote that line.
- Status: open

## 2026-11-14: A rule was coded wider than the one reasoned in the notes, and refused a tracked `.gitkeep`
- What went wrong: RS-A-linkgit's first push made every failed lookup by name that says "no access" keep git out. Review round 1 found it loses the file list for a tracked `.gitkeep` in a folder of mode 0000 (a docker volume folder), where the commit before answered `''` and `git status` works. The notes already held the narrower reasoning for listings: a folder this user may not enter holds nothing git can open. It was coded for listings only.
- Why: the exception was written as "a listing in a folder nobody may enter", from the one probe that made it, and the lookups by name were not asked the same question. No test put a name, as opposed to a listing, in such a folder.
- Rule going forward: when an exception to a new refusal is found for one kind of lookup, ask it of every other kind before coding, and write an on-disk case for each kind that can fail that way.
- Status: open

## 2026-11-14: A text case asserted a refusal for a shape git handles
- What went wrong: the RS-A-relpath test asserted `unreadable-path` for a tracked path past the system's limit with nothing of it on disk. That is a deleted tree, which `git status` lists as deleted, and the commit before answered `''` (review round 1, F2). The test passed, so it locked the wrong answer in.
- Why: the case was made cheap (no folders to build) and its expected answer came from the code, not from git run on the same shape.
- Rule going forward: a case that asserts a refusal names what git itself does on that exact shape, from a run. Where the on-disk shape and the text shape differ in what is there, both are cases, each with its own expected answer.
- Status: open (pass of 2026-11-15: its first sentence is PLAYBOOK "Writing code and docs" step 12; the second is not a step)

## 2026-11-14: The class was listed by the names of calls in one file, and a caller in the other was missed
- What went wrong: RS-A-linkgit's class list had every `lstat`, `stat`, `readdir` and `realpath` of the two library files. `localPath` hands back text where a part could not be looked at and sets a flag that only `allSeen` reads. `gitfacts.js` called `localPathFrom` for a tracked folder that is a link outside `allSeen`, so the flag was dropped and status was read (review round 1; older than the item, CONFIRMED here at 4,096 to 4,103 bytes).
- Why: the list was made by searching for the system calls, and the new flag added a second way to be in the class: a caller of a function that reports through the flag.
- Rule going forward: when a fix reports through a new channel (a flag, a return value, a thrown reason), list every caller of the functions that use it, in every file, and say for each how it reads the channel.
- Status: promoted (PLAYBOOK "Planning a change" step 5, pass of 2026-11-15)

## 2026-11-14: A test assumed no repo above the temp folder
- What went wrong: test 2 of RS-A-linkgit expected `''` from `localRepoRoot` for a folder whose `.git` can't be looked at. Two reviewers ran it with the temp folder inside their clone, as their brief said, and it failed there: the answer was the clone.
- Why: the expected value was a constant where the code's answer depends on what is above the test's folder. `dev/release-check.sh` and CI keep the temp folder outside a repo, so it passed here.
- Rule going forward: an expected value that depends on the folders above the test's own is asked of the code without the stub, not written as a constant. A review brief puts the temp folder outside the clone, or says that tests may see the clone above them.
- Status: open (pass of 2026-11-15: its second sentence is PLAYBOOK "Reviewing" step 2; the first is not a step)

## 2026-11-14: An older test measured what a fix added, and only the quick check showed it
- What went wrong: F2's fix in RS-A-linkgit's round 1 batch skipped the tracked folders below one that is not on disk and kept their paths in a Set. The item's own tests and the mutation list passed on Linux and Windows. `dev/release-check.sh --sums --quick` then failed: the RS-A-deepindex test lists the folders looked at with nothing on disk and counts the characters put into Maps and Sets, and the fix changed both. The fix was reworked to keep "not there" on the tree's own entries, the test got its folders on disk, and every run made before had to be made again.
- Why: the tests run by name were the item's. No search was made for the other tests that call the changed function with its lookups counted or stubbed.
- Rule going forward: before coding a change inside a function, search the test file for the tests that call it or count its work, and put their names in the `--only` pattern from the first run on.
- Status: promoted (PLAYBOOK "Planning a change" step 5, pass of 2026-11-15)

## 2026-11-14: The inline backslash rule was broken twice more in one hour
- What went wrong: two rewrites of RS-A-linkgit's mutation script were sent as an inline `node -e` holding `\\\x27` and then `\\n`. The Bash tool collapsed both. The second left real line breaks inside string literals, and the script did not parse until it was repaired with the Edit tool.
- Why: each was "one small rewrite" of a scratch file, so the promoted rule (PLAYBOOK "Writing code and docs" step 4, and the Windows notes) was not thought to apply.
- Rule going forward: no new rule. A text with a backslash in it never goes in an inline command, a scratch file's rewrite included: the Edit tool does it.
- Status: promoted (PLAYBOOK "Constraints" first bullet and "Writing code and docs" step 4, pass of 2026-11-15: seen after promotion)

## 2026-11-14: A probe that stopped on an error left its folder, and times in the notes were guessed
- What went wrong: `probe-sf1.js` threw at a length `ln` could not make, before its own removal of the folder it made in WSL's /tmp, and the removal typed by hand afterwards was stopped by the harness's safety check (an `rm -rf` inside a `bash -lc` text). The folder `/tmp/probe-sf1-X43AWu` is left for the user. In the same hour the notes got "about 14:20" and "about 14:30" for things that happened before 14:10.
- Why: the probe removed its folder on its last line, not in a `finally`. The times were written from a feeling for how long the work took.
- Rule going forward: a probe removes what it made in a `finally`. A time in the notes is read from the clock in the same command that made the output.
- Status: promoted (PLAYBOOK "Testing" step 17 and "At each milestone" step 7, pass of 2026-11-15)

## 2026-11-14: A change was told on Linux by a test written for something else, and on Windows by none
- What went wrong: in RS-A-linkgit's mutation list, "a part that was not seen replaces another reason" carried the label "no test has to tell it". Linux told it through the RS-A-pathcap test; on Windows it passed. The first two cases written for it failed on the fix itself: both put the other reason where the check finds it before it looks at the part.
- Why: the label hid that the line holds a decision (a reason found wins over `unreadable-path`). The order of the steps inside the check was assumed for the two cases, not read.
- Rule going forward: a probe told only by a test of another item, or on one system only without a reason in the code, gets a case of its own. A case that needs two things found in order is written after reading that order in the code.
- Status: open

## 2026-11-14: A probe's label was set for a whole line, and one of its two changes is told on Windows
- What went wrong: before the Windows rerun of RS-A-linkgit's mutation list, three lines got the label "told on Linux only" for both changes made at each. One of the six ("no failure is "not there"" at the second line of `unlisted`) fails a test on Windows too, so the run ended with 1 of 87 not as expected and that probe was run again.
- Why: the label came from a count in a stopped run ("5 passed") and was written by line, not by probe.
- Rule going forward: a mutation probe's label comes from that probe's own result in a run, not from the other change at the same line.
- Status: promoted (PLAYBOOK "Testing" step 16, pass of 2026-11-15)

## 2026-11-14: What git does with a `.git` it can't read was reasoned from the check's code
- What went wrong: RS-A-linkgit's notes flagged a Windows shape as a way past the check (a `.git` whose lstat is EPERM while its files open by name), and a paragraph on Linux said git takes a `.git` lookup that fails for its length as "not there". Run with git 2.56.1, both were wrong: git stops with "fatal: error reading '<folder>/.git'" (exit 128).
- Why: both sentences came from what Node's calls return at those paths. Git was not run there.
- Rule going forward: a sentence about what git does at a path is written from a run of git at that path, with its version. Until then it is HYPOTHESIZED, in the notes too.
- Status: promoted (PLAYBOOK "Writing code and docs" step 12, pass of 2026-11-15)

## 2026-11-14: A heredoc wrote a scratch script again, and the commands after it ran on
- What went wrong: an edit to RS-A-linkgit's mutation script went through a heredoc. A backslash was lost, the edit failed ("not once"), and the commands chained after it ran with variables that were never set. They changed nothing.
- Why: the rule of 2026-11-07 was skipped for a script that looked small, and the chain used `;` where a later step needed the earlier one's result.
- Rule going forward: PLAYBOOK "Writing code and docs" step 4 (the Edit or Write tool, never a heredoc), for scratch scripts too. Steps that need an earlier step's result are chained with `&&`.
- Status: promoted (PLAYBOOK "Writing code and docs" step 4). Seen first in the entry "A quoted heredoc in the Bash tool still lost a backslash" of 2026-11-07.

## 2026-11-14: One test for three items showed only its first failure on the parent
- What went wrong: the on-disk test of RS-A-linkgit, RS-A-bytepath and RS-A-relpath was one `test()`. On a1c7269 it stopped at its first assertion, so the parent run showed nothing for the other two items, and it was split into four tests. Its builder had failed before that: a loop of `mkdir` and `cd` fails in dash past the system's limit, since dash's `cd` builds the whole path.
- Why: "each fix gets a test that fails on the parent" was read as one failing test for the change.
- Rule going forward: one test for each item, so the parent run shows a failure for each. A deep tree is made by `mkdir -p` of a relative path from a folder made by its whole path, not by `cd` in a loop.
- Status: open

## 2026-11-14: The first cut of a rule broke a decision an older test holds, and only the other system's suite showed it
- What went wrong: RS-A-linkgit's first cut ("every failure but "not there" keeps git out") made the test "a decoy .git git can't search is passed over, as git does (loop round 4)" fail on Linux. Windows skips that test, so the run here had passed. `nothingIn` was added after the code was in both copies.
- Why: the rule was checked against the three items and the call sites, not against the tests that hold earlier decisions about the same calls.
- Rule going forward: before changing what a failed lookup means, grep the tests for the calls and file modes involved, and run the whole test file on the system the change is for (WSL for Linux) before writing new tests.
- Status: promoted (PLAYBOOK "Planning a change" step 5, pass of 2026-11-15)

## 2026-11-14: One push may update at most 5 branches or tags
- What went wrong: reported by an earlier session, not re-run here: a push that deleted 57 merged branches was refused whole (GH013). With 5 branches to a push it went through.
- Why: the repo has a rule that limits one push to 5 branch or tag updates, and nothing in the notes said so.
- Rule going forward: a push that updates more than 5 branches or tags is split into pushes of at most 5.
- Status: open

## 2026-11-14: A second push left the PR's head with no jobs for five minutes
- What went wrong: from RS-A-pathcap's notes of 09:43, not re-run here: after a second push to PR 62 at 09:38:15, `gh pr view` showed the new head with 0 checks until 09:43:28.
- Why: `tests.yml` puts a PR's runs in one group with `cancel-in-progress`. The new run stays pending with no jobs until the older run has finished cancelling.
- Rule going forward: with 0 checks on a pushed head, read the runs list (`gh api repos/<repo>/actions/runs?per_page=3`) and look again after other work, not in a loop.
- Status: promoted (PLAYBOOK "Pushing and CI" step 1, pass of 2026-11-15)

## 2026-11-14: A count of a diff's removed lines missed a removed bullet line
- What went wrong: from RS-A-pathcap's notes of 09:43, not re-run here: a diff's changed lines were counted with a pattern over each line's first characters (`grep -c '^-[^-]'`). A removed bullet line starts with "--" in the diff and was not counted.
- Why: the pattern was written to skip the diff's `---` header line.
- Rule going forward: count a diff's changed lines with `git diff --numstat`.
- Status: promoted (PLAYBOOK "Writing code and docs" step 15, pass of 2026-11-15)

## 2026-11-14: A fault fixed in SECURITY.md was written again in a test comment of the same batch
- What went wrong: round 3's batch fixed "where git fails the root is the session's folder" in SECURITY.md by naming the timeout, and added to the test's comment "where git is let try and fails with an error it is the session's folder", which leaves the timeout out again. The bullet it moved kept two ranges ("4,000 to 4,200") of which five values were run, in the commit that added the step against such ranges. Round 4's regression reviewer found both.
- Why: each fix was made at the place a reviewer named. The other sentences the batch added or moved were not read against the fault, nor against the rule the batch itself logged.
- Rule going forward: PLAYBOOK "Writing code and docs" step 14.
- Status: promoted (PLAYBOOK "Writing code and docs" step 14). Seen first in the entry ""Tried up to 300 characters" named no lengths, one commit after the rule that asks for them" below.

## 2026-11-14: The notes said what two tests assert, and one of them had not been read
- What went wrong: the round 3 section of `dev/release-state.md` said two tests assert the repo as the root "from a subfolder". One of them starts from a linked worktree. Round 4's regression reviewer found it.
- Why: the first test's cases were read. The second was taken from its name and from a passing run.
- Rule going forward: a sentence in the notes about what a test asserts is written after that test's assertions were read, for each test it names.
- Status: promoted (PLAYBOOK "Committing" step 3, which is older than the entry: seen after promotion; pass of 2026-11-15)

## 2026-11-14: A sentence about where the root comes from left out one of the function's exits
- What went wrong: round 2's batch wrote in SECURITY.md "Where git fails the root is the session's folder, and where git is kept out the root is found without git". `repoRoot` also finds the root without git when git times out, or when too little time is left to start it. Two reviewers of round 3 found it.
- Why: the sentence was written from the two kinds of case the probes ran. No probe had a git that timed out, and the function was not read against the sentence.
- Rule going forward: a sentence that says where a function's answer comes from is read against each `return` of that function before it goes in, and it names each one or says which it leaves out.
- Status: open

## 2026-11-14: A step was added after the list's sixth step, and the list had a seventh
- What went wrong: round 2's script added a step 7 to PLAYBOOK.md's "At each milestone" after step 6. An older step 7 followed, so the commit had two steps with that number. Two reviewers of round 3 found it.
- Why: the script asserted that its anchor, step 6, occurred once. That says nothing about what follows the anchor, and I took step 6 for the list's last without reading on.
- Rule going forward: a script that adds an item to a numbered list prints the lines before and after the new item, and the numbers are read in order before the commit.
- Status: open

## 2026-11-14: "Tried up to 300 characters" named no lengths, one commit after the rule that asks for them
- What went wrong: the same commit that logged "a sentence about what git does with a link on Windows names the lengths it was tried at" wrote "tried up to 300 characters" in SECURITY.md. The probe ran nine lengths from 256 to 300, the notes named none of them, and the sentence did not say that 255 gave an error and 251 to 254 were not run.
- Why: the doc sentence was written before the rule and not read again after it. The notes summed the probe's output up as "from 256".
- Rule going forward: PLAYBOOK "Writing code and docs" step 13.
- Status: promoted (PLAYBOOK "Writing code and docs" step 13). Seen first in the entry "A reviewer's shape was rebuilt with a shorter path and showed nothing" below.

## 2026-11-14: "The cap never changes the root" was tried only where nothing else kept git out
- What went wrong: round 1's batch said, in SECURITY.md, three comments and the notes, that the cap never changes the repo's root. Round 2 found three kinds of case where it does: where the parent commit already kept git out for another reason (the root was the repo and is the session's folder now), where git fails for a reason of its own on Windows and the cap keeps it out (the reverse), and a session folder that is a junction into another repo.
- Why: where git gives no answer the parent's root has two sources, the session's folder when git was let try and `localRepoRoot` when git was kept out. The comparison with the parent ran on plain repos at short paths, so it only ever saw the first source, and "never" was written from it.
- Rule going forward: a comparison of the root with the parent commit runs each shape twice, once plain and once with an older reason to keep git out (a config that includes a share), and on Windows also from a session folder of 300 characters. A sentence with "never" or "always" about what a change does is replaced by the cases tried.
- Status: promoted (PLAYBOOK "Writing code and docs" steps 18 and 12, pass of 2026-11-15)

## 2026-11-14: A reviewer's shape was rebuilt with a shorter path and showed nothing
- What went wrong: the regression reviewer's junction shape (a folder of repo A that is a junction into repo B) showed no difference in my first run, and I nearly noted the finding as not reproduced. Its junction led to a path of 500 characters, mine to one of 37.
- Why: Git for Windows goes by where the links lead up to a real path of 250 characters and by the path as given from 256. The docs' sentence "on Windows git works from the path it was started with" came from one run at 4,097 characters and hid that.
- Rule going forward: a reviewer's repro is rebuilt with the reviewer's own numbers first and varied after. A sentence about what git does with a link on Windows names the lengths it was tried at.
- Status: promoted (PLAYBOOK "Reviewing" step 4 and "Writing code and docs" step 13, pass of 2026-11-15)

## 2026-11-13: A new refusal moved the repo's root, and the tests looked at the refusal alone
- What went wrong: d61366c added the reason `long-path` to the check that `repoRoot` asks first. Review round 1 found that the root changed with it: for a session folder given through a junction (237 characters as written, 4,097 where it leads) git works on Windows, and the root went from the repo to the session folder, so another memory folder. My own runs then found the reverse where git fails: the root went from the session folder to a repo above it.
- Why: a refusal switches where `repoRoot` takes the root from, git or `localRepoRoot`. The notes said "`localRepoRoot` answers as before", which was true of the function and said nothing about when it is called. The tests asserted the check's answer and, in one case, the function's.
- Rule going forward: a new reason in `farGitConfig` gets the root compared with the parent commit's, in a fresh process with both sets of scripts, for shapes where git works and for shapes where git fails, before the first push. The tests assert `localRepoRoot` next to each new refusal.
- Status: promoted (PLAYBOOK "Writing code and docs" step 18, pass of 2026-11-15)

## 2026-11-13: The root was compared on Windows, and the Linux run came after the mutation list
- What went wrong: the fix for the entry above gave no root at a gitdir or commondir past the cap, on every system, from probes run on Windows. The Linux run of the tests, made after the whole mutation list, failed, and a probe then showed the batch had moved the root on Linux (a commondir at 4,095 characters or more: the repo above before, the session folder after). The check went to Windows only, a test case changed, and the whole list ran a third time.
- Why: on Linux nothing at such a path could be read before the cap, so git was already kept out there (`unreadable-config`) and the root already came from `localRepoRoot`. The same line was a new refusal on one system and a renamed one on the other.
- Rule going forward: a comparison with the parent commit runs on Windows and in WSL with the same probe script before the code is called done, and the other system's test run comes before the mutation list, since a test edit runs the whole list again.
- Status: promoted (PLAYBOOK "Writing code and docs" step 18 and "Testing" step 16, pass of 2026-11-15)

## 2026-11-13: A time was given for the check, and the hook's first call does more
- What went wrong: the notes and SECURITY.md said a session folder 15,000 folders down "is refused at once now", from the check called alone (0.00 to 0.15 s). `repoRoot`, which a hook calls first, then walked the same path in `localRepoRoot`: 7.4 to 7.5 s on d61366c against 14.6 to 15.4 s before, so still over a hook's time.
- Why: the function measured was the one changed, not the one a hook calls. The sentence named what was measured, and the conclusion was read as the hook's.
- Rule going forward: a time claimed for a refusal is measured through `repoRoot` as well as through the check, and the sentence names both.
- Status: promoted (PLAYBOOK "Testing" step 14, pass of 2026-11-15)

## 2026-11-13: A probe met a depth limit before the line it was written for
- What went wrong: the first run of the security reviewer's submodule-walk shape answered `deep-gitdir`, not the slow walk. The folder at 15,000 characters was built from 200-character names, 75 levels, and the walk stops at 64.
- Why: the length was the thing wanted and the depth came with it unseen. A junction's target stops near 4,000 characters in the same way: a probe that needed one at 4,100 failed until it went through two links.
- Rule going forward: a probe prints the reason it got and is read against the reason it was built for, before its time is used. Length is built from names of 250 characters where a limit on depth stands before the line under test.
- Status: open (pass of 2026-11-15: its first sentence is PLAYBOOK "Testing" step 9; the second is not a step)

## 2026-11-13: A "cap one higher" probe passed, since the test's folder was two past the cap
- What went wrong: the new case for the submodule walk had a folder at exactly 4,096 characters and one inside it, at 4,098. The mutation list's probe with the cap at 4,097 passed.
- Why: a folder inside another is at least two characters longer. The case looked like a boundary pair and was not one.
- Rule going forward: a boundary case has one item at exactly the limit and one at exactly the limit plus one (here two folders side by side, named `a` and `bb`), and asserts the length of one of them.
- Status: promoted (PLAYBOOK "Testing" step 10, in `dev/testing-cases.md`, pass of 2026-11-15)

## 2026-11-13: A test's files had names the code passes over, so one line was never reached
- What went wrong: the RS-A-pathcap test put ten plain files in a submodule gitdir's `objects` to show that their paths are not built. The mutation list's probe that built them again passed. The files were named `e0` to `e9`.
- Why: in `objects` a name of two hex digits is passed over as a folder of loose objects before the line under test, and `e0` to `e9` are such names. The count of joins was 0 with the line and without it. The helper that made the files was written for another folder, where any name does.
- Rule going forward: a test's made-up names are read against every filter between the listing and the line under test (here the two-hex pattern), and a count that is expected to be 0 with the fix is shown above 0 with the old line back, for each place it covers, before the mutation list runs.
- Status: open

## 2026-11-13: A probe's cleanup failed on a chain 15,000 folders deep and printed nothing
- What went wrong: `measure-members.js` made one folder inside another 15,000 times under `E:/DevTemp` and ended with `fs.rmSync(top, { recursive: true })`. The folder stayed, and the "removed" line the script prints after it never came, since the call threw. It was found only because the run's last line was looked for.
- Why: the recursive remove goes down one call for each level and gave up on that depth. The script printed its "removed" line after the call, not in a way that an error leaves standing.
- Rule going forward: a probe that makes a chain of folders removes it from the deepest up with `rmdir`, and a cleanup prints what is left (`removed false` with the path) from inside a `finally`, so that a failed cleanup is a line in the output and not a missing one. A folder left behind is removed by its literal path, by a script that refuses any other.
- Status: promoted (PLAYBOOK "Testing" step 17, pass of 2026-11-15)

## 2026-11-13: A zip built here had another checksum than the job's zip of the same commit
- What went wrong: before the 0.6.3 publish, the zip built here from the merge commit had another sha256 than the draft's zip. The notes gave a guessed cause (the two systems pack differently) and left the inside of the draft's file INFERRED until a download.
- Why: the bytes `git archive` writes for a zip depend on the time zone. The job runs in UTC and this PC does not. `TZ=UTC git archive` here gives the job's bytes. One command would have shown it before the publish.
- Rule going forward: build a zip that is to be compared with the job's with `TZ=UTC` in front. When two builds of one commit differ, test a cause with a command before writing it down.
- Status: open

## 2026-11-13: CHANGELOG lines written from PR descriptions lost the descriptions' limits
- What went wrong: the 0.6.3 CHANGELOG section was written from the descriptions of 30 PRs. The docs review found five lines untrue or too wide: a reason given to a case that gets another one, "5 to 15 seconds" that holds for one copy's hooks, seven reasons given to two docs where one has three of them, "written for `pwsh`" where a section says otherwise, and "not a number above 0" where 0 was fine. Two changes in behavior had no line: `GIT_CONFIG` is no longer handed to git, and three new limits.
- Why: each line shortened a description, and the shortening dropped a limit ("or the caller's reason") or joined two things (two docs, two hosts). A change made in a later round of a PR was not in the top of that PR's description.
- Rule going forward: a CHANGELOG line that names a reason, a number, a file or a copy is read against the code or against `git diff <last tag>..HEAD` for that thing before the review. The list of changes in behavior is taken from that diff (new constants, the environment git gets, the rows of MANUAL.md's reason table), not from the PR descriptions alone.
- Status: promoted (PLAYBOOK "Releasing" step 5, pass of 2026-11-15: seen first in "A batch's changelog notes said more than the code does" of 2026-11-08)

## 2026-11-13: The reworded sentence was again wider than what was tried
- What went wrong: batch 1 of RS-A-dotpath changed "git's own commands don't put such a path in the index" to "don't give a tracked file such a path", in two docs rows and a code comment. Round 2 (Fable) made a sparse index and checked out a hand-made tree with an entry named `.` in a folder outside the cone: `git checkout` took it. No filter ran (git then fails to list the files, and status stays unread). It was the third wording of that sentence, counting one caught before the first commit.
- Why: each wording said what git never does, from a few commands tried with a full index. Trying commands shows what those commands did, and no number of them shows a "never".
- Rule going forward: a sentence in a doc or a comment about what another program does not do names the command that was run and what it did ("`git add` doesn't write such a path"). A comment that lists several commands says with which setup they were tried.
- Status: promoted to PLAYBOOK

## 2026-11-13: A list in the notes was written by hand next to a test that could print it
- What went wrong: the notes of RS-A-dotpath round 1 listed five shapes of the decision test that start with a slash. The test has seven: `/bb` and `/yy/zz` come from a part replaced by nothing. Round 2 (Opus) found it.
- Why: the list was written from reading the test, and the count was not taken from a run.
- Rule going forward: a count or a list in the notes that describes a test's data is printed by a script that runs the test's own lines (here `count-dotpath-shapes.js`), and the notes name the script.
- Status: promoted (PLAYBOOK "Writing code and docs" step 15, pass of 2026-11-15)

## 2026-11-13: An edit took a space out of a line it was not meant to change
- What went wrong: after batch 1 of RS-A-dotpath a line of the decision test read `const odd =[`. An edit of the comment over it had ended in the middle of that line. The tests passed, since the line still runs. Round 2 (Opus) found it.
- Why: the edit's old and new text stopped inside a line. The commit script counts changed lines for each file, and that line was one of several the batch changed in the test.
- Rule going forward: the old and the new text of an edit end at the end of a line. Before a commit, the diff of code and tests is read line by line, not only counted.
- Status: promoted (PLAYBOOK "Committing" step 5, pass of 2026-11-15: seen first in "An edit's trailing space was lost, twice" of 2026-11-08)

## 2026-11-13: A new case went into the whole mutation list before it had run once alone
- What went wrong: batch 1 of RS-A-dotpath added a sparse-index case whose expected lists left out the file `a` that the test's own `repoAt` helper commits. The 24-entry mutation list was started on it, and its last entry, the unchanged file, failed. That run was void and the list was run again (three minutes).
- Why: the expected lists came from a probe that made its repo by hand, with no file `a`. The changed test was not run once on the unchanged code before the list.
- Rule going forward: after a test edit, `--only` runs once on the unchanged code, and its PASS line is read, before the mutation list starts. An expected value taken from a probe is checked against the helper the test uses to make its repo.
- Status: open (pass of 2026-11-15: its first sentence is PLAYBOOK "Testing" step 16; the second is not a step)

## 2026-11-13: A sentence about "the index" was wider than the list the code reads
- What went wrong: the two docs rows and the code comment of RS-A-dotpath said git's own commands don't put a path with an empty part "in the index". A sparse index that git writes has an entry for a folder, `out/`. Round 1 (Opus) found it. The code was right, since it asks for the list without `--sparse`.
- Why: the sentence was written from four routes that were tried (`add`, `update-index`, `read-tree`, `checkout`), and about the store, not about the list the code reads. The notes of the same batch had the sparse index's listing in the same bullet, and the new sentence was not read against it.
- Rule going forward: a sentence in a doc or a comment about what a program holds names the thing the code reads (here: a tracked file in the list `ls-files` gives), and it is read against every probe result of its batch, not only the probes it came from.
- Status: promoted to PLAYBOOK

## 2026-11-13: The odd path was tried at each place of a list of three, and a check of the first three paths passed
- What went wrong: the RS-A-dotpath decision test put the odd path first, in the middle and last of three tracked paths. Round 1 (Opus) made the check for the first three paths only, and every test passed.
- Why: PLAYBOOK "Testing" step 10 asks for the first, a middle and the last item, and a list of three has nothing after the third.
- Rule going forward: where a decision is made once for each item of a list, one case has a list longer than the other cases' lists, with the item at every place of it, and the mutation list has the decision made for the first N items only, with N the other cases' length and the long list's length less one.
- Status: promoted to PLAYBOOK

## 2026-11-13: Six cases said a filter did not run, and git would not have run it for two of them
- What went wrong: the first form of the RS-A-dotpath real-repos test said the filter's marker was absent for six tracked names. A probe of plain git, run before the test was written, had shown that git runs the filter for four of those names and not for `d/b.bin/` and `d/.`. It was caught before the commit, and the mutation list, the Linux runs and the quick check were run again.
- Why: the names came from the list of shapes the new check refuses, and the "did not run" claim was put on the whole list. The probe's own list of where the filter ran was not used to pick them.
- Rule going forward: PLAYBOOK "Testing" step 8 once more. The names in a "did not run" case come from a run that shows where the thing does run, and the case then makes it run (here: plain `git status` afterwards, with the marker required). A name outside that list keeps only the claim it can fail.
- Status: promoted to PLAYBOOK

## 2026-11-13: A filter over a test run's output matched the names of other tests
- What went wrong: the script that runs the two RS-A-dotpath tests on Linux kept the lines with the text `tracked `, to show which path an assert failed at. The names of an older test hold that text too, so its first use put 43 lines into the conversation where 7 were wanted.
- Why: the pattern was written from the new tests' assert messages and was not tried against the other names in the test file.
- Rule going forward: a filter over test output matches the shape of the line wanted from its start (`^# pass`, `^not ok`, `^  error:`), not a word from inside it, and the line count of its first run is read before the output is.
- Status: open

## 2026-11-13: The batch that promoted "a sentence is held by a check" added two sentences nothing held
- What went wrong: batch 4 of RS-A-redirect added an assert with the comment "The set is what the comment says", and the assert walked the codes 1 to 127 and not the six other members of the set. It also marked a round 2 note "untrue of DEL at be6a7d9 and 30656fc", and be6a7d9's test has no set of characters. Round 4 (Opus) found both.
- Why: the rule was written into LESSONS.md and PLAYBOOK.md in that batch and applied to the finding it came from, not to the batch's own new sentences. The commit name in the mark came from the round 3 report's words about the gap, and that commit's file was not read.
- Rule going forward: before a batch's commit, each sentence it adds (a comment, a note, the commit message) is read once against the line or the run that makes it true. One that names a commit is read at that commit (`git show <commit>:<file>`).
- Status: promoted to PLAYBOOK

## 2026-11-13: A comment named a range the code stopped one short of, and a count could not see it
- What went wrong: the decision test of RS-A-redirect, 30656fc's commit message and the round 2 note said the characters tried are "every ASCII character but NUL". The code made the codes 1 to 126. Round 3 (Opus) passed every test with a compare that leaves DEL (127) out of the answer's path, and one that does so for the word.
- Why: the sentence was written from what the loop was meant to make. The only check on the set was a floor on the number of texts (more than 250 for each character of the right one), and one character in 132 does not move a floor.
- Rule going forward: this is the third sentence in this PR that said more than a run showed (after "does not cover" and "another place than the one the hook reads"). A set or a range that a comment or a note names is held by an assert that walks it (each member named is among those tried). A floor on a count shows that a loop ran, not what it ran over.
- Status: promoted to PLAYBOOK

## 2026-11-13: A part of a mutation list was started one entry late
- What went wrong: three probes were added to the end of `mutate-redirect-2.js` and the run was started from the 55th entry. The first new probe was the 54th, so the run left out the probe for the finding being reproduced, and it was run again from 54.
- Why: "54 changes" in the notes counts the unchanged files at the end as one entry, and the start number was worked out from that sentence and not from the script.
- Rule going forward: a partial run of a list starts from a number the script printed (the "N probes" line of its last whole run), and its output is read for the names expected before anything is concluded from it.
- Status: promoted (PLAYBOOK "Writing code and docs" step 15 and "Testing" step 9, pass of 2026-11-15)

## 2026-11-13: Ten chosen texts stood for "near", and the next round found compares they let through
- What went wrong: batch 2 of RS-A-redirect gave the decision test a loop over ten texts near the right path and word. Round 2 (Opus) passed every test with a compare that ignores the second character, one that ignores the last but one, other capitals after an exact first character, NFKC, a backslash read as a slash and a tab read as a space. Twelve such changes passed here.
- Why: the texts were chosen, one for each loosening already thought of, so the next loosening had no text. This is "A second round found more loose patterns, because each value cost a real git call" (2026-11-12) again: its rule says the test changes shape when a second review beats the same list, and batch 2 added cases of the old kind.
- Rule going forward: for a compare of two texts, the near texts are made by a loop and not chosen: every text one change away at every place (a character left out, put in or changed, two neighbors swapped) over a stated set of characters, with the wide forms, and a letter in its other Unicode form. The comment says what is not told (two or more changes away).
- Status: promoted to PLAYBOOK

## 2026-11-13: A docs sentence was reworded for style and still said the opposite of what one variable does
- What went wrong: `docs/how-it-works.md` said the three `GIT_REDIRECT_` variables send git's output or its warnings "somewhere else than the hook reads". Round 1 called the wording odd, batch 2 reworded it, and round 2 (Sonnet) showed it untrue: with `GIT_REDIRECT_STDERR=2>&1` the warning lands in the output the hook reads, which is the case the fix is for.
- Why: the sentence summed up three variables in one clause and was never held against a run of each. The reword was read against the code's comment, not against git.
- Rule going forward: a sentence that says what several settings do names one effect for each, and each effect is one a run showed (here `probe-redirect-where.js`, a row for each variable). An effect that was not seen stays out (`GIT_REDIRECT_STDERR=<a file>` made an empty file here).
- Status: open

## 2026-11-13: Wrong answers were tried at the first answer only, and no path was cut short
- What went wrong: the decision test of RS-A-redirect listed 19 wrong answers by hand. Round 1 (Opus) had the word `filter` checked for the first answer only, and a path cut short taken, and every test passed. A wider mutation list here found 8 such changes that passed: a path the path sent starts or ends with, a word that starts or ends with `filter` or that `filter` starts or ends with, the word with spaces around it, the word checked for the first answer only.
- Why: PLAYBOOK "Testing" step 10 (every text near each valid one) was read as a rule for a pattern. This check is a plain compare, made once for each item of a list, and the cases were written for the first item.
- Rule going forward: step 10 holds for a compare too. Where a decision is made once for each item of a list, the near texts are a loop over the items (first, middle, last) and over each part compared. The mutation list has each compare loosened each way (starts with and ends with in both directions, other capitals, spaces around) and held for one item only.
- Status: promoted to PLAYBOOK

## 2026-11-13: A note said one part of a fix "does not cover" a case nobody had run with that part alone
- What went wrong: 5eb9170's notes say the answer check in `filterOverrides` "does not cover the stderr case: there the paths sent are already wrong and the answer matches them". Round 1 (Opus) ran it: check-attr prints the warning too, in front of its answer, so the answer is not about the path sent and is refused. The same wrong sentence went to the user in the conversation.
- Why: the sentence was reasoned from what one command prints. The mutation run with the variable let through did fail the test, and only the count of failures was read, not what the failing row answered.
- Rule going forward: this is "The notes said a repo's own copy of the code's marker 'changes nothing', and no case tried it" (2026-11-12) again, from the other side. A note that says what a part of a fix does or does not cover comes from a run with the other parts taken out, and gives what that run answered. The limit that is left gets a case of its own (here: a warning only ls-files prints is taken).
- Status: promoted to PLAYBOOK

## 2026-11-13: A script that reads a test run's lines got none
- What went wrong: a scratch script for RS-A-redirect ran `node --test` on the parent's code and printed why each test fails, by reading lines that start with "not ok". It printed nothing: this Node (26) writes another report unless it is told to write TAP. The first run looked like "no test failed".
- Why: the script took the report's form for granted, and an empty result read the same as a pass.
- Rule going forward: a script that reads a test run passes `--test-reporter=tap`, and prints the run's pass and fail counts whatever else it finds, so that nothing found is told apart from nothing run.
- Status: promoted (PLAYBOOK "Testing" step 9, pass of 2026-11-15)

## 2026-11-13: A check in the background ended with no result line
- What went wrong: the quick check for RS-A-filtername round 4 was started in the background by one command that also started the load sampler with `&` and wrote the check's output to a file renamed at the end. The app reported the command done within minutes while the check still ran, and 17 minutes after its start the check was gone, with `SHA256SUMS` rewritten and no result line anywhere.
- Why: not known. The check may have stopped with the shell that started it (HYPOTHESIZED). The run that passed the next morning was started as a command of its own, with the sampler as a second one.
- Rule going forward: a check in the background is one command that starts nothing else, and its output goes straight to the file the wait reads. A run without its "exit" line is untested, whatever it rewrote before it ended.
- Status: open

## 2026-11-12: The numbered keys were held for the first number only
- What went wrong: batch 3 answered "the assertion had two of the family's members" by adding `GIT_CONFIG_KEY_0` and `GIT_CONFIG_VALUE_0`, under a comment that says "a count with its numbered keys and values". Round 4 (Opus) widened `DROP_ENV` by the keys and values from 1 up and both tests passed. With that pattern git fails for a count of 2 ("missing config key GIT_CONFIG_KEY_1", exit 128, seen here with raw git).
- Why: the family has a number in its names, so it has no last member, and one member was written where the rule asks for each. The mutation list had the pattern `\d+` only, which the one case catches.
- Rule going forward: a family whose names carry a number is a loop over a stated range (here 0 to 100, so one, two and three digits). The comment gives the range and says that numbers above it are not told. The mutation list changes the pattern from the second member up and at each digit count. This is "A comment in a new assertion named a family, and the assertion had two of its members" again.
- Status: promoted (PLAYBOOK "Testing" step 8, one sentence added)

## 2026-11-12: A sentence added for clarity read as an exception to the wrong rule
- What went wrong: round 3's docs review said "keeps running (unless ...)" could be read as "the filter stops". The answer in batch 3 was a new sentence, "The exception is a filter named ...", put right after the sentence on filters from the user's own config. Round 4's docs review marked it wrong: there it reads as an exception to that case only, and the code skips `git status` for such a filter whichever config defines it, the repo's own included.
- Why: the sentence was written to fix the clause it replaced and was not read against the first sentence of its paragraph, which states the rule for the repo's own config.
- Rule going forward: a sentence that states an exception names what it is an exception to, and is read against every rule in its paragraph before it goes in. A clarity fix gets the same check against the code as a new claim.
- Status: promoted (PLAYBOOK "Writing code and docs" step 17 and "Committing" step 3, pass of 2026-11-15)

## 2026-11-12: A class of variables was listed from git's pages, and the Windows build has three more
- What went wrong: for RS-A-filtername round 2 the variables that could make the checks and `git status` see different things were listed from git's pages and from memory, ten were tried, and the notes said only `GIT_CONFIG` splits the two. Round 3 (Fable) found `GIT_REDIRECT_STDIN` and `GIT_REDIRECT_STDERR`, which Git for Windows adds: with either in the session's environment a repo's filter ran (reproduced here, deferred as RS-A-redirect).
- Why: the list came from what is written about the program and not from the program. The three names are stored in `git.exe` as 16-bit text, so even a search of the file for plain text misses them.
- Rule going forward: a class of names a program reads (environment variables, config keys) is listed from the installed program itself, in plain and in 16-bit text, on each system it runs on, and the notes say which of the names were gone through and which were not.
- Status: open

## 2026-11-12: A comment in a new assertion named a family, and the assertion had two of its members
- What went wrong: the assertion on what `gitEnv` keeps said in its comment that the variables that add settings stay, and tried `GIT_CONFIG_COUNT` and `GIT_CONFIG_PARAMETERS`. The numbered `GIT_CONFIG_KEY_<n>` and `GIT_CONFIG_VALUE_<n>` that go with the count were not in it, and a pattern that drops them passed both tests (Opus, round 3).
- Why: the members were written from the names remembered, the same day a lesson was logged about a test's comment naming a class.
- Rule going forward: this is "A test's comment named a class, and its cases tried one member" (2026-11-12) a second time. When a comment names a family, the members are taken from where the program lists them (its page, or the names found in the program), and the mutation list widens the pattern by each member left out.
- Status: promoted (PLAYBOOK "Testing" step 8, one sentence added)

## 2026-11-12: A commit script's expected line count was read while a mutation run had the file changed
- What went wrong: the commit script for RS-A-filtername round 2 checks that `gitbin.js` differs from HEAD by a known number of lines. The number (5 and 1) was read with `git diff --numstat` while the mutation run was on its first probe, which puts the old pattern line back. The real diff is 6 and 2. The script stopped before the commit, and nothing was committed.
- Why: the mutation run was in the background and the read looked harmless, since it changed nothing.
- Rule going forward: while a mutation run is going, nothing is read from the files it changes, not only nothing written. A number a later check will hold is read after the run printed "restored: true".
- Status: promoted (PLAYBOOK "Testing" step 16, pass of 2026-11-15)

## 2026-11-12: A check asked git one way and git acted another, because of a variable in the environment
- What went wrong: round 2 of RS-A-filtername (Fable) found that with `GIT_CONFIG` set in the session's environment, `git config` reads that one file and nothing else, not the repo's config and not `-c`, while `git status` goes by the real configs. Reproduced here in real repos: with a file that holds `trailmark.asked`, the new call's answer counted as whole, a filter named `set` was not seen and ran; with either file an ordinary filter of the repo was not listed, so it was not switched off and ran (this part is older than the PR); with an empty file, 11391c1 read status in no repo at all (`filter-check`).
- Why: `gitEnv` dropped the variables that point git at another repo, and nobody had listed the variables that change what one git command reads and not another. The call's own setting was taken to prove "git answered in full", and it proves that only while `git config` reads the configs `git status` reads.
- Rule going forward: when one command is asked and another then acts on the answer, list what can make the two see different things, the environment first (read each command's page for variables that touch only that command), and drop or refuse each. A marker that proves an answer whole is tried against a source that can supply the marker without the tool having read what it should.
- Status: open

## 2026-11-12: Cases said a marker was absent that they could never have written
- What went wrong: round 1's batch added six cases in real repos and the notes said of them "each `odd-filter-name` with the marker absent". Four could not write the marker whatever the code did (Opus, round 2, CONFIRMED by Opus and read here in the test): the case with only `process` and the one under `[filter.set]` had no marker command, and `smudge` and `required` settings never run during `git status`.
- Why: the cases were made by a helper whose marker command sat in its `clean` form only, and the forced fault was run for the first case and taken to stand for the rest.
- Rule going forward: PLAYBOOK "Testing" step 8 a second time, now per case: each case that says "did not happen" carries the thing that would make it happen, and one that cannot does not say it. The notes say of each case what it asserts, not what the group was meant to.
- Status: promoted (PLAYBOOK "Testing" step 8, one clause added)

## 2026-11-12: The notes said a repo's own copy of the code's marker "changes nothing", and no case tried it
- What went wrong: 11391c1's notes say a repo that writes `trailmark.asked` in its own config "adds a line to the answer and changes nothing". That was read from the code. Round 2 (Fable) changed `continue` to `break` at the line that meets the marker, and both tests passed: with the repo's own `trailmark.asked` ahead of `[filter "set"]`, that change reads status and the filter runs.
- Why: the marker was thought of as the code's own, so no case gave it to the repo.
- Rule going forward: a sentence in the notes of the form "X changes nothing" gets a case that does X and a change in the mutation list at the line that makes it so. A name the code brings (a setting, a file name, a marker) is tried as the input's own, before and after the thing it guards.
- Status: promoted to PLAYBOOK

## 2026-11-12: Two times in the notes were written from a guess
- What went wrong: the notes of RS-A-filtername round 1 and a handoff gave clock times ("seen 15:10", "not committed at 15:25") that were reckoned from how long the steps had seemed to take. The clock, read later for another reason, said 15:27 where the reckoning had 15:40. The notes were corrected before the commit by reading CI again with the clock; the handoff's time was wrong for one version.
- Why: the commands that read CI and the bot's state printed no time, and the note was written some steps later.
- Rule going forward: a command whose result goes in the notes with a time prints the time itself (`date +%H:%M:%S` in front). A time that was not printed is not written.
- Status: promoted (PLAYBOOK "At each milestone" step 7). Seen again on 2026-11-14: a heading in a session's notes said "about 00:24" for a report that arrived at 00:54, and one before it was written three minutes ahead of the clock.

## 2026-11-12: A stand-in for git answered whatever it was asked
- What went wrong: the first test of RS-A-filtername asked `filterOverrides` with a stand-in for git that gave back the text of settings a case handed it, whatever the call's arguments were. Round 1 (Opus and Fable) found the test passing with the call narrowed to `clean` settings, with `--no-includes` and with `--local`: a filter named `set` with only a `process` setting, or one in an included file, would have run. The cases "its smudge", "its process" and "its required" held the code that reads the answer and nothing of the call. The real repos all defined the filter with `clean` in `.git/config`.
- Why: the stand-in was written for the code after the call. What the call asks (its pattern, its options) was taken as given, and the real repos were written from the fault's one example.
- Rule going forward: a stand-in for a program checks the question it gets (the arguments, all of them) and answers from the question as the program would. The cases with the real program have one for each way the thing asked about can come to be (here: each word that defines a filter, each place a config can come from). The mutation list changes the question too: its pattern narrowed, an option added.
- Status: promoted (PLAYBOOK "Testing" step 10). Stand-ins that held less than the thing they stood for were logged three times on 2026-11-11 (a clock, a stub that matched other paths, a stand-in stopped at one time only).

## 2026-11-12: A mutation list left out the swap a playbook step asks for
- What went wrong: RS-A-filtername adds a Set of four texts that is asked with a text from a repo. Its first mutation list had the Set without each text and no change of its kind. Round 1 (Opus) passed the test with the Set asked as a plain object, which would take `constructor` for "no filter". PLAYBOOK "Writing code and docs" step 11 asks for that swap and for names every object has, since the morning of the same day.
- Why: the lessons check before the list was run with the words for tests and mutations, and its lines were read for the layers (a change per key at each layer). The step on the kind of a table sits under "Writing code and docs" and was not read again when the list was written.
- Rule going forward: none new. A mutation list for a fix that adds a Map, a Set or an object starts with the swap of its kind, before the changes of its members, and the test has a name every object has.
- Status: promoted (PLAYBOOK "Writing code and docs" step 11, which is older than the entry: seen after promotion; pass of 2026-11-15)

## 2026-11-12: An exit status that also means a failure was read as an answer
- What went wrong: the new call of RS-A-filtername (`git config --get-regexp`) took exit status 1 for "no such setting". Round 1 (Fable) showed the same status for a git that gives up on the repo's config, and for a git ended from outside on Windows (reproduced here: `execFileSync` reports `status=1`, `signal=null`). Either was read as "no filter so named", the answer that lets status run.
- Why: git's page gives 1 for "nothing matched", and the older call in the same function reads it so. What else ends with 1 was not listed.
- Rule going forward: an answer that lets something run is never read from an exit status alone. The call brings something of its own that a whole answer must hold (here a setting given with `-c` that the pattern asks for), and its absence is a failure. Before an exit status is given a meaning, list what else ends with it (a signal, a kill from outside on Windows, the program giving up early).
- Status: open

## 2026-11-12: A commit went out in the same message as an edit it was meant to hold, and the edit failed
- What went wrong: the notes-only commit of RS-A-filterkey round 4 (358d3c3) was sent in one message with an edit that added the quick check's reading to `dev/release-state.md`. The edit was refused, since the file had changed on disk after it was last read. The commit script ran all the same, and the push went out without that line. Nothing in the commit is untrue, and the reading is recorded with the next item.
- Why: the two calls were sent together to save a step, the edit being one line. PLAYBOOK "Committing" step 1 says a commit goes in a later message than the edits it depends on. The commit script checks which files changed and not what a late edit was to add.
- Rule going forward: PLAYBOOK "Committing" step 1 holds for a one-line edit too. A commit script that follows an edit of the notes also looks for a text only that edit adds.
- Status: promoted (PLAYBOOK "Committing" step 1, pass of 2026-11-15)

## 2026-11-12: Cases were taken out, and what two of them held at the place that asks went with them
- What went wrong: batch 2 of RS-A-filterkey moved the check of a value into a function, asked it with a table, and took 14 cases with real repos out. The notes said "what each held is in the table". Two of them ("process with more after it", "required with another word for true") also held that `filterOverrides` asks the function for `process` and for `required`. Round 3 found the test passing with either word taken without asking. The mutation list had the four words taken at once, which another case caught, and no change for one word alone.
- Why: each case was read for what it said of the value, and not for each layer it ran through (the place that asks, then the pattern). The change to the caller in the mutation list was made once for the whole table.
- Rule going forward: before a case is taken out or loosened, write down each thing it proves at each layer it runs through, and keep a case for each. For a table, the mutation list has one change for each key at each layer. This is "A case with real git was loosened, and its strict twin left out one value" (2026-11-11) a second time.
- Status: promoted (PLAYBOOK "Testing" step 8)

## 2026-11-12: A test's comment named a class, and its cases tried one member
- What went wrong: the comment of RS-A-filterkey's test said a value is not standard "with more after it or before it on its line", and the cases tried one text (` && true`). Round 3 found the test passing with a pattern that takes a `;` and more, or any text without a space. Round 2 had found the same kind: "a value with more after the standard one" over cases that put the more on the same line only. The briefs tell a reviewer that a member of a stated list that passes is a finding, so the wide word made each such change one.
- Why: the comment was written from the intent of the cases and not from the cases.
- Rule going forward: a test's comment says what its cases try in the cases' own terms ("with ` && true` after it"). A word for a class ("more after it", "any value") stands only over a loop that tries every member, and the comment gives the loop's bounds (here: every text one character away, over 133 characters) and says that nothing further is told. The same holds for a note about a test. On the same day the notes of round 3 said the loop "covers more after it for every kind of character", which the comment did not say, and round 4 passed the test with a pattern that asks for two characters first.
- Status: promoted (PLAYBOOK "Testing" step 10)

## 2026-11-12: A second round found more loose patterns, because each value cost a real git call
- What went wrong: RS-A-filterkey's test tried the values of the standard LFS settings through real `git status`, one setting of a real repo for each value. Round 1 found that the test passed with a pattern loosened, and its batch added 14 values. Round 2 then found two more changes of the kind inside the list the test stated: a pattern with an `m` flag let a standard line with another line after it through, and one with a `g` flag answered every other time. Of 14 such changes tried here, 10 passed.
- Why: the pattern that decides was reachable only through the slow path. A case took about a second, so the number of values tried followed the cost of a case and not the class of texts near a valid one.
- Rule going forward: a decision made from a text by a pattern or a table sits in a function of its own, and the test asks that function directly with every text near each valid one (more at either end, a line at either end, a space at either end, other capitals, cut short at either end, the same value under another key), each valid one asked twice. Cases with the real tool stay for the path a value takes to the function. When a second review beats the same list of cases, the test changes shape and gets no further cases of the old kind. This is "Three rounds each found a slower shape for the same bound" for a test.
- Status: promoted (PLAYBOOK "Testing" step 10)

## 2026-11-12: A new test left a program running that a machine may not have
- What went wrong: RS-A-filterkey's first test ran real `git status` in repos with `filter.lfs.process` set to `git-lfs filter-process`, with `filter.lfs.required` true in one case and left out in another. It passed here, where Git for Windows brings git-lfs. On a machine without git-lfs a required filter that cannot start stops `git status` (exit 128), and those cases would have read `git-error`. It was found by reading, before the first push: the sweep suite's test of the same setup skips without git-lfs. The test was changed, and the whole mutation list ran again.
- Why: the cases were chosen from the table of standard values, and what git does with each value when it runs was not asked. This machine has git-lfs, so no run here could show it.
- Rule going forward: a test that runs a real tool with something left on (a filter, a hook, a helper program) lists each program the tool may start. It then skips without that program the way the suite already does (`HAVE_LFS`), or sets things so the tool answers without it. Before the first push the test runs once on a system that lacks the program (WSL here has no git-lfs).
- Status: open

## 2026-11-12: A mutation list changed numbers and lines, and never the kind of table
- What went wrong: RS-A-deepindex put the folders of tracked files in a tree, each folder with a Map of names. Its 13 single changes moved limits, removed lines and changed arithmetic, and all were caught. Both reviewers then found a change of the table itself that the test passed: every folder sharing the top level's Map (a folder `b` unchecked after `a/b`), and a plain object in place of the Map (a folder `hasOwnProperty` never looked at, a file below `__proto__/x` throwing). The test's names were all different at every level and none was a name every object has. The batch that fixed those two covered those two, and the next round found two more of the kind (the folders of one depth sharing a Map, names compared in lower case).
- Why: the list was made from the lines of the fix, one change to each, and not from what the new structure has to keep apart.
- Rule going forward: a fix that adds a structure keyed by text from a repo (a Map, a Set, a tree) gets test names that repeat across levels and names every object has (`__proto__`, `constructor`, `hasOwnProperty`, `toString`), and its mutation list has the structure swapped for a plain object and for one shared by all. This is the 2026-11-10 rule on keys ("two things under one key, one thing under many keys") for a new shape.
- Status: promoted (PLAYBOOK "Writing code and docs" step 11)

## 2026-11-12: A hook timing read the same on the old code and the fix, because the hook had left early
- What went wrong: the first timing of RS-A-deepindex through the PreCompact hook gave 0.17 s for the parent and for the fix. The hook leaves at once in a repo not set up for Trailmark, so neither run reached the code being timed. The same day the new test failed on the parent commit only because the function it calls was not exported there, which proves nothing about the fix.
- Why: the harness had no sign that the timed code ran, and "fails on the parent" was taken as a property of the test without reading why it fails.
- Rule going forward: a timing harness shows something only the timed code can make (the hook's answer, or a time that differs between parent and fix), and equal times for both are read as "did not run" until shown otherwise. A test that cannot run on the parent (a new export, a new option) gets its proof from a mutation that puts the old code back in the new file, and the review brief says so.
- Status: open (pass of 2026-11-15: its first sentence is PLAYBOOK "Testing" step 9; the second is not a step)

## 2026-11-12: Three rounds each found a slower shape for the same bound
- What went wrong: RS-A-worktreeslinks put a time in SECURITY.md for what its limit lets through, and each of three review rounds beat it with a more unusual tree (4 KB pointers, a path of 16,130 characters, a path with characters outside Latin-1). Two rounds added a term to the count and each new term drew the next round. The new test also could not see a path longer than a link's target allows, so a count cut off at 4,096 passed it.
- Why: the shipped text ranked ("the slowest left") where it could only say what was measured, and each fix answered the last shape, not the family. The last two shapes need a path of thousands of characters, and the slowest of them one longer than git can open, which a cap on the path's length would refuse.
- Rule going forward: a shipped text gives times by shape and never a ranking. When a second review beats the same bound, stop and ask what the shapes have in common before adding a term; a cap on the input is preferred to another weight. A test of a term runs at the size that drew the fix, not at the size its fixture is easy to make.
- Status: promoted (PLAYBOOK "Testing" step 15)

## 2026-11-11: A reviewer's test run left a folder in the machine's temp folder
- What went wrong: after round 2 of RS-A-worktreeslinks, `E:/DevTemp` held `jbmem-far-wt-5gZt0i` (23:00, the fixtures of the round's test). The brief told each reviewer to set TMPDIR, TEMP and TMP to its clone's `tmp-review` before a test run, and each clone was checked clean and empty.
- Why: HYPOTHESIZED: one test run in a shell started after the variables were set (a new shell does not keep them), and the test failed there, so it kept its folders. The check of a clone looks only inside the clone.
- Rule going forward: a review brief says "before EVERY test run" and that a later shell does not keep the variables. After a round, the owner lists `jbmem-*` in the machine's temp folder next to the check of the clones. This is "A subagent's test output landed on C:" (2026-11-07) again; its step did not stop it. It came back on 2026-11-12 (round 1 of RS-A-filterkey: `jbmem-filterkey-Uwji9Y` in `E:/DevTemp`, with both clones clean), with "before EVERY test run" in the brief. So the brief now gives the test command as one line with the three variables in front of it, and says to run a test no other way.
- Status: promoted (PLAYBOOK "Reviewing" step 2)

## 2026-11-11: The second "slowest found" was beaten too, by the length of a path
- What went wrong: round 1's fix counted a pointer's text, and SECURITY.md said what is let through of that kind takes 0.6 seconds. Round 2's regression review measured 0.79 s for it (500 entries; the 0.6 was read at 390, not at the size where the refusals start), and the security review let 900 entries through after 4.3 to 4.8 s by putting the worktrees folder at a path of 16,130 characters: a look at the disk and `path.resolve(folder, text)` both take longer the longer the folder's path is, and neither count had a term for it.
- Why: step 13 (from round 1) asks for one search shape for each step before the counted line. The join was on that list, with the pointer at its largest size. The folder it is joined to, and the path a disk call names, were not thought of as inputs: every search shape sat in a temp folder of about 50 characters. And the time for a shape was read below the size where the limit stops it.
- Rule going forward: for each step before a counted line, list every input its time grows with (the text, the folder it is joined to, the path a disk call names), and search with each at its largest. Read "what is let through takes" at the last size that passes, three runs.
- Status: promoted to PLAYBOOK (step 13 extended)

## 2026-11-11: A reviewer beat "the slowest found" with work the search never tried
- What went wrong: SECURITY.md said the slowest worktrees folders the new limit lets through take 1 to 2 seconds. The security review of RS-A-worktreeslinks found one that takes 3 to 4: pointers of 4 KB made of `a/../` pairs, which Windows joins to next to nothing, so the walk counted about 67 for 190 microseconds of text work. The search here had five shapes, all of them differing in what is on disk. The same notes also said the parent repeated its looks at the disk, which the review showed was wrong (`withShare` already kept them).
- Why: the search varied the things the new count weighs (entries, files, links) and not the work done before the counted step. The cause of the parent's time was written from the fix's design, not from a profile.
- Rule going forward: before a time goes in a shipped text, list every step between reading an input and the first counted line, and give the search one shape for each (here: the text of a pointer at its largest size). The cause of a slow path is written from a profile or a probe, with its label, not from what the fix changes. This is "The time was in a call nobody profiled" (2026-11-10) again, so it is a PLAYBOOK step now ("Testing" step 13).
- Status: promoted to PLAYBOOK

## 2026-11-11: A per-entry weight was guessed at 3 disk lookups and real entries cost four times that
- What went wrong: the first draft of RS-A-worktreeslinks counted 3 looks at the disk for each worktrees entry. 100 worktrees made by `git worktree add` then counted 156,236 of 8,388,608 and took 0.08 to 0.33 s, so the limit would have let 4 to 17 s of them through. The weight went to 12 after the count and the time of real entries were measured.
- Why: the weight was read off the code (one lookup of the entry, two files) and not measured. Opening and reading a small file costs more than a lookup, and so does the first look at a folder that was just made.
- Rule going forward: none new. This is "A work count weighed text and not disk lookups" (2026-11-10) a third time, and its rule is PLAYBOOK "Testing" step 11: time the dearest thing one counted item can be, at the limit, before the weight is written. What this time adds is in the mutation list: the weight is held from both sides (10 and 14 both fail).
- Status: promoted to PLAYBOOK

## 2026-11-11: A probe's slow reading came once in four runs
- What went wrong: the search for the slowest worktrees folder the limit lets through read 2.22 and 3.64 s for one shape in its first run and under 0.8 s for the same shape in the three runs after it. The first reading alone would have put "up to 3.6 seconds" in SECURITY.md, and the later ones alone would have hidden it.
- Why: one run of a timing probe on a machine that does other work.
- Rule going forward: a timing that goes into a shipped text comes from at least three runs, one of them in the first run's order. A reading that does not come back is written in `dev/release-state.md` as unexplained, with what was ruled out, and the shipped text keeps its range with room.
- Status: promoted to PLAYBOOK ("Testing" step 14), after a second sighting in round 2 of RS-A-worktreeslinks: readings of 4.6 to 8.1 s for shapes that take about 1 s, not reproduced in two repeats with processor sampling

## 2026-11-11: A reviewer's failed probes kept 2,431 folders
- What went wrong: the round 2 regression reviewer of RS-A-firstcheck ran 34 probes that fail the test. A failed test keeps its folders, as designed, and they added up to 2,431 folders in the reviewer's `tmp-review`, past the 1,000 the brief allows for a tree. The reviewer removed them by name at the end.
- Why: the brief limits a tree the reviewer makes and says nothing about what failing tests keep from one probe to the next.
- Rule going forward: a brief that asks for probes that fail tests says to remove the kept folders by name after each probe, not at the end.
- Status: open

## 2026-11-11: A clock that never moved passed, because the test's clock moved once
- What went wrong: the sweep's lookup clock (`left: () => deadline - Date.now() - 800`) could be swapped for one that stands still and all three RS-A-firstcheck tests passed. The security review found it (round 1, F1) and measured session start at 20.2 s with the clock frozen (CONFIRMED by Fable, not re-run). The three survivors were reproduced here.
- Why: the test's stand-in clock moved once, at the first file, before the sweep made its own clock. The mutation list had "a clock that does not run" for the hook's clock and only "no clock" and "keeps nothing back" for the sweep's.
- Rule going forward: every clock handed down gets a case where time passes after that clock was made and before its last read. The mutation list has "does not run" for each clock, not only the first.
- Status: promoted (PLAYBOOK "Testing" step 10, in `dev/testing-cases.md`, pass of 2026-11-15)

## 2026-11-11: "Every command is unchanged" was written without listing the callers
- What went wrong: the notes, the PR text and the review brief said a caller with no clock, every command, was unchanged. `write-handoff` with `--session` runs the same sweep as session start, so its lookups got a clock too (round 1, the security review's note; CONFIRMED here: `sweepFacts` has two callers).
- Why: the claim was written from `repoRoot`'s side (no `left`, no change), not from a list of who calls each changed function.
- Rule going forward: before "callers of this kind are unchanged" is written, grep the callers of every function the change touched and name each one that changes.
- Status: promoted (PLAYBOOK "Planning a change" step 5, pass of 2026-11-15)

## 2026-11-11: A job that hung had no time limit and left no log
- What went wrong: on PR #50's last head the job "macos-latest, Node 22" sat in the step "trailmark tests" for 44 minutes, where that step takes 1 to 3. `tests.yml` sets no `timeout-minutes`, so GitHub's 6 hours applied and auto-merge waited on the job. A watcher here ran into its own time limit first, which says nothing about the job. A job that never answered leaves no log, so the cause could not be read afterwards: three reruns passed and it stays unproven.
- Why: nothing in the workflow bounds a job, and the step's usual time was written down nowhere to compare with.
- Rule going forward: a job that runs past three times its step's usual time is treated as hung. Take auto-merge off, cancel, ask for the log, compare the step's time on other heads, and rerun that job alone three times before anything merges. A watcher's own limit running out reads "still running", never "failed". A hang with no log and passing reruns is recorded as unexplained with its evidence, and the user decides the merge. (Partly replaced 2026-11-19, see Status.)
- Status: promoted to PLAYBOOK ("Pushing and CI", step 4; the user chose on 2026-11-19 that a fresh head whose 9 jobs pass may auto-merge after a hang, without three reruns or the user's merge, which replaces two parts of the rule above: the three reruns "before anything merges" and the last sentence. Before that: 2026-11-16: seen a fourth time, PR #75's Windows job in "Checks added in 0.4.5", ended by the job limit; for that case the user chose "Re-run, then ask me" and merged after three passing re-runs, RS-T-hang75 in `dev/release-state.md`. Pass of 2026-11-15: seen a second time on PR 63, where auto-merge was set again on a fresh head and no job was rerun three times; which way holds is asked of the user. Also 2026-11-15: `tests.yml` has job and step limits now, section "Next version: RS-D-jobtimeout" of `dev/release-state.md`, which says what they change for that question; the question is still the user's. Review round 2 of that PR found a third hang in the data, run 42450240343 of 2026-11-08, which ran into the 6 hours with no step reported: entry "A third hang sat in the data with no note naming it")

## 2026-11-11: A case with real git was loosened, and its strict twin left out one value
- What went wrong: round 2 let the two cases "real git is stopped at 1 ms" accept either answer and moved the strict check to a stand-in, but the stand-in was stopped at 2000 ms only. A change that reads git stopped at 1 ms as an empty file then passed the test, where the test before it failed (round 3's reviewer). A second gap had been there from the start: nothing showed that the time is asked again when git starts.
- Why: the stand-in cases were written from the reviewer's list of survivors, not from what the loosened cases used to prove.
- Rule going forward: before an assertion is loosened, write down each thing it proves (here: git stopped at 1 ms is a timeout, and a timeout of 0 never happens), and give each one a strict case that needs no real timing. Then run the whole mutation list, as the entry below says.
- Status: promoted (PLAYBOOK "Testing" step 8, after it came back on 2026-11-12)

## 2026-11-11: A probe that never ran was printed as a failed test
- What went wrong: during a mutation run winget updated Node on the PC (26.13.0 to 26.13.1, 16:17 to 16:19 in the Windows event log). Five probes found no `node` for some seconds. `release-check.sh` printed "FAIL ? failed of ?" in 0 s, and the probe script passed that on as FAIL, which in a mutation list reads as "caught". The 0 s and the "?" gave it away. In the same run a loosened assertion let one probe pass (git's timeout of at least 1 ms), which only showed because the whole list was run again after a change to the test alone.
- Why: the script took any FAIL line as the test failing, without asking whether the test had run.
- Rule going forward: a mutation script counts a probe as caught only when the result line has a count for the tests it ran ("N failed of 2"). Any other line is "no result": it is run again, and it holds the batch if it stays. Read the times too: a probe that ends in 0 s did not run. After a change that loosens an assertion, the whole mutation list runs again, not only the new probes.
- Status: promoted (PLAYBOOK "Testing" step 16, pass of 2026-11-15)

## 2026-11-11: One call in a test had the clock stood still, and the next one ran on real time
- What went wrong: the RS-A-nestedone test stood the clock still for its 700 ms run and left it running for the call after it, which counts the checks that name no line. A check with under 800 ms left stops, so on a slow or busy machine the count came out short and the test failed with correct code (a reviewer: 3 of 3 with 24 busy processes). Two more cases expected real git to be stopped by a timeout of 1 ms. The mutation runs, all passing, showed none of it. While fixing it, a generator script went through an inline `node -e` and lost its line-break escapes, which the Constraints in `PLAYBOOK.md` already rule out.
- Why: the rule of 2026-11-07 (a test with a wall-clock budget forces the in-time path) was applied to the call it was written for and not to the call added beside it in the same batch. Mutation runs show that a test catches changes to the code; they say nothing about the test on a slower machine.
- Rule going forward: give each call with a real-time budget in a new test a third of its budget and run it once. A failure names an assertion tied to the machine's speed: stand the clock still for that call, or stand in for git. A case that needs real git to be stopped by a short timeout accepts git finishing too, and its strict form uses a stand-in.
- Status: promoted to PLAYBOOK (Testing 12). Seen before on 2026-11-07 ("A test's time budget was taken for a fault").

## 2026-11-11: A line copied from one caller cut another caller's smaller budget
- What went wrong: RS-A-nestedone's fix stopped every config check at 800 ms left, the line the status check's loops use with their 5 s. The same check also runs before each git call of a runner that has a second in all (the look into another session's folder), so that runner lost its calls after 200 ms and another command's commits were logged as this one's. A second fault in the same fix: git stopped by the shortened timeout was read as an unreadable file and kept, where the parent said the time ran out. A reviewer found both; the first test passed with them.
- Why: the line was taken from the nearest code that had one, without listing who else reaches the changed function and with what budget. The shortened timeout was added without asking what its own failure looks like to the code after it.
- Rule going forward: a limit handed down a call chain is named by each caller, and before it is written every runner that reaches the function is listed with its budget (`grep 'runner('`), smallest first. A timeout that is made shorter gets a case for the call being stopped by it: which word comes out, and whether it is kept.
- Status: open (pass of 2026-11-15: its first sentence is PLAYBOOK "Planning a change" step 5; the second is not a step)

## 2026-11-11: A fix was timed through the library, and the real hook paid the cost somewhere else
- What went wrong: RS-A-nestedone's fix was first timed only by calling `gitFacts` from a script: 8 folders above the session's folder with slow configs went from 10.0 s to 4.2 s. Started as a real PreCompact hook, the same shape took 10.2 s before and after. The launcher's own first check (`hookMemory`, to find the memory folder) reads the same config files with no time, before `gitFacts` starts, and keeps the answer. The docs sentence in draft would have claimed the 4.2 s for a hook.
- Why: the repro started at the function that was changed, not at what a user runs. The call that pays first in a hook is in another file.
- Rule going forward: a time claimed for a hook is measured by starting the hook as a process (`trailmark.js --hook <name>` with a payload on stdin), on the parent and on the fix. A library timing is written down as a library timing. Before a fix that hands a limit down a call chain, `grep` every caller of the changed function and say for each whether it has the limit.
- Status: promoted (PLAYBOOK "Testing" step 14 and "Planning a change" step 5, pass of 2026-11-15)

## 2026-11-11: A test told a timeout by its word, and a later look gave the same word
- What went wrong: in RS-A-nestedone's test the mutation "the look only before the first file" passed. `config.worktree` is looked for after the included files, noticed the low clock there, and gave the same `git-timeout`. Later, when a first check out of time was made to read like any git timeout, the cases could no longer tell "stopped at the second file" from "read all six and ran out afterwards".
- Why: the cases asserted the answer, and several places give that answer once the clock is low.
- Rule going forward: a test of where a limit is looked at pins the place: a clock that is short at one ask only, or a count of what was touched after the limit was hit, asserted in each case. When the count surprises, trace the callers before changing the expectation (here each file is looked at twice for one read).
- Status: promoted (PLAYBOOK "Testing" step 8 and "Writing code and docs" step 15, pass of 2026-11-15)

## 2026-11-11: A test's stub matched paths outside the test, and one of its branches never ran
- What went wrong: the RS-A-linkfolders test stubbed `fs.lstatSync` and told its four folders by the last part of the path (`d0` to `d3`). The walk of a link looks at every part of the temp folder's own path, so under a temp folder named `d7` the test counted 5 and failed. The same stub was to set its clock back at the look at `.gitmodules`, which never comes in that repo: the git calls after the loop ran with a real 900 ms timeout. Both found by the reviewer of PR #49 and reproduced here; the test had passed here and on the mutations.
- Why: the stub was copied from the RS-A-nestedtime test, where `.gitmodules` is looked at (a tracked file turned folder) and the names matched are two parts long. Nothing in the test showed whether the branch ran.
- Rule going forward: a stub on a shared function matches on the path from the test's own folder, not on a name alone. A stub branch that changes what the rest of the test sees (a clock, a counter) sets a flag, and the test asserts the flag in each case.
- Status: promoted (PLAYBOOK "Testing" step 10, in `dev/testing-cases.md`, pass of 2026-11-15)

## 2026-11-11: A merge chained after a push went in before CI saw the push
- What went wrong: PR #47's round 1 batch (cb14d67: a test's stub clock, a SECURITY.md wording, the notes) was pushed and `gh pr merge 47 --auto --merge` ran in the same script. The PR merged at once as 8fd6b84 with all 9 jobs of cb14d67 still pending, so CI did not gate that commit. Its parent b82ab59 had passed CI, and `--sums --quick` had passed here on cb14d67.
- Why: right after a push the new head's jobs aren't registered yet, and `--auto` merges straight away when nothing is seen pending (admins are also exempt from the required jobs). PLAYBOOK.md already said a merge is run as its own command; the script chained it after the push.
- Rule going forward: after a push, the merge command goes in a later step, and only once `gh pr view <n> --json headRefOid,statusCheckRollup` shows the pushed head with its 9 jobs listed (pending or passed). If a merge does go in ungated, say so at once, watch the run on main for that merge commit, and fix forward on a failure.
- Status: promoted (PLAYBOOK "Pushing and CI" step 2, pass of 2026-11-15)

## 2026-11-10: A test that made 33,600 folders stalled the drive
- What went wrong: the first RS-A-manylinks test made 840 folders 40 levels down for its links' targets. It passed, in 12 to 24 s, but in three runs it took 481, 961 and 1,308 s, and `rm` calls of the check script hung for minutes.
- Why: the stall is in the file system of drive E: (ReFS, the Dev Drive the temp folder is on), not in the code under test. CONFIRMED here: during the 481 s both test processes had no CPU time and no I/O count for 7 minutes (a sampler every 15 s), and Windows logged ReFS event 147 for `rm.exe` on E:, an I/O of 373 s. The same steps timed alone, 8 rounds, never took over 24 s. Each failed run also kept its 38,000 entries, 20 runs deep. Which ReFS work stalls is not known.
- Rule going forward: a test makes as few folders as show the fault. When work is counted by a model (here `localPath`'s), look for the input that costs most per entry before making many: one folder at the end of a 900-character path costs 27,000 per link, against 290 per folder made. For a slow run, sample CPU and I/O counts of the processes first: no CPU and no I/O means the wait is outside the code.
- Status: open

## 2026-11-10: A search that wanted text before each match missed the ones at a line's start
- What went wrong: I wrote in `dev/release-state.md` that no reference to another section by its place was left, and twenty were (Sonnet, PR #41 round 1; each seen here). My search asked for 60 characters before each match, to show context, and the twenty sat within 60 characters of a line's start.
- Why: the pattern that printed context also decided what counted as a match. I took an empty-looking result as "none left" and wrote the claim from it.
- Rule going forward: a search behind a "none left" claim matches the bare text, with context as optional (`.{0,60}`) or left to the tool's own context option. A claim that nothing remains names the search it rests on.
- Status: open

## 2026-11-10: An edit script went through a heredoc again
- What went wrong: a script of old/new pairs for the RS-A-altstores test was written with a heredoc. One old text held `\'`, the heredoc lost the backslash, and the script stopped with "not once" before writing anything. Redone with the Write tool.
- Why: the rule is in PLAYBOOK ("Writing code and docs", step 4) and was promoted twice. The script looked like plain wording, and the one escaped quote in it went unnoticed.
- Rule going forward: no new rule. Every script goes through the Write tool, whether or not a backslash is expected in it: checking for one is the step that fails.
- Status: promoted (PLAYBOOK "Constraints" first bullet, pass of 2026-11-15: seen after promotion)

## 2026-11-10: Section references by place went stale with each new section

- What went wrong: `dev/release-state.md` pointed at its sections as "top section" and "second section". A new section goes in at the top for each item, so every such reference moved. The docs reviewer of PR #40 found fourteen wrong ones, three of them wrong since earlier PRs; reviews of PRs #38 and #39 had found the same kind.
- Why: I fixed the references a review named each time and kept the way of pointing that makes them.
- Rule going forward: a reference to a section names it. The same fault found by a second review is a fault in the method, not in the lines.
- Status: promoted (PLAYBOOK, Writing code and docs, step 10)

## 2026-11-10: A deferred item's claim about git was half right

- What went wrong: RS-A-dottracked was written down as "git on Windows opens `d` for a tracked `d.`". Probing git itself showed it depends: a folder on the way (`d./f`) is opened under the plain name with every setting tried, a file (`u.`) only with `core.fscache=false`, and a name with a stream's name after it never. I also wrote an edit script through a heredoc again, which collapsed its backslashes; its "occurs once" check stopped it before it wrote.
- Why: the item's text came from a reviewer's report and had not been run here. The heredoc was habit, against a Windows note in CLAUDE.md.
- Rule going forward: before designing a fix for a deferred item, run the other program (git here) on the item's shapes, with a control that has a known answer and with the settings a repo can change. The rule then covers what was seen and no more. Scripts with a backslash in them are written with the Write tool, never a heredoc.
- Status: promoted (PLAYBOOK "Planning a change" step 1 and "Constraints" first bullet, pass of 2026-11-15)

## 2026-11-10: A better key widened an older gap

- What went wrong: round 2 gave a folder a link led to the system's own path as its key, so the walks knew it under any spelling. A folder walked where part of it is passed over (a gitdir's `objects`) was then taken as seen where it is walked in full (`refs/x`, a junction to `objects` by its stream name). f97553a and edd988d refused that input; 734f14f answered `''`. Round 3 found it. With a plain target the gap was there on f97553a too, and I had deferred it one round earlier as older behavior.
- Why: I asked what the key stands for and not what "seen" is taken to mean where the set is read. The set was shared by places that walk by different rules, and only the keys' mismatches had kept them apart. I also deferred a gap in the very set I was changing.
- Rule going forward: before a set's key gets better at matching, list every place the set is read and what "seen" lets that place skip. If two places skip different things, they don't share entries. An older gap in code the change touches is fixed with the change or shown not to widen, not deferred on its age.
- Status: open (pass of 2026-11-15: PLAYBOOK "Writing code and docs" step 9 holds a part of it, the test for two things under one key; the list of every place the set is read, and that an older gap is fixed with the change, are not a step)

## 2026-11-10: A fix covered the reviewer's example, not its class

- What went wrong: round 1 showed one folder walked once for each letter case a junction named it in. My fix respelled a target only when it differed in case. Round 2 added `::$INDEX_ALLOCATION` to the targets and had the 605 listings back (7.6 s); a short name does the same. One more batch and round.
- Why: I fixed the input I was given and tested that input. I had tied the key to the text the walk goes on under, so the guard that keeps a `subst` drive's spelling also narrowed the key.
- Rule going forward: before fixing a reviewer's example, write down its class (here: every way two path texts name one folder: case, short name, stream name, a link, a drive made with `subst`) and say for each member whether the fix covers it, with a test or a reason. A value with two jobs (what is remembered, where the walk goes) gets a part for each.
- Status: promoted (PLAYBOOK "Writing code and docs" step 11)

## 2026-11-10: A refusal by a key's last letters hit values that are not paths

- What went wrong: RS-A-trailingdot refused any value with a name ending in a dot under a key that ends like a path setting. `[alias] adddir = add .` and `newworktree = worktree add ../wt` then kept git out. Review round 1 found it; one more batch and round.
- Why: I wrote "INFERRED never in a real repo" from what folder names Windows can make, and never listed what else sits under keys matched by their last letters. The 2026-11-09 lesson on a count limit said to list what real tools write; I read it as about limits only.
- Rule going forward: a new refusal gets the same list as a new limit: what real tools and users write in the matched class, sections with user-named keys first, run through the rule before the first review. PLAYBOOK "Writing code and docs" step 8.
- Status: promoted to PLAYBOOK

## 2026-11-10: The exact key made one folder many

- What went wrong: RS-A-foldkeys replaced lower-cased keys with the exact text. A junction keeps its target in the case its maker wrote, so 240 junctions to one folder were 240 keys: 605 listings and 4.8 s where the old code made 5. Review round 1 found it.
- Why: I fixed the direction the earlier lesson named (two things, one key) and tested only that. I wrote "walked again, within the limits" without timing what the limits let through.
- Rule going forward: a key for "already checked" is tested both ways: two things under one key, and one thing under many keys, with links making the many. The key is the name the system gives (here the path as the disk spells it). PLAYBOOK "Writing code and docs" step 9.
- Status: promoted to PLAYBOOK

## 2026-11-10: Test code appended through a heredoc lost a backslash

- What went wrong: the RS-A-foldkeys test was appended to the test file with an inline `cat >> file <<'EOF'`. The Bash tool collapsed `'k.\\a'` to `'k.\a'`, which JavaScript reads as `k.a`, and the new test failed on a value that is rightly accepted. One run lost.
- Why: the limit is in PLAYBOOK ("Constraints", and "Writing code and docs" step 4), and I read it as being about edit scripts. A heredoc that writes code is the same inline text.
- Rule going forward: code and tests are never written through an inline command, a heredoc included. New text goes in with the Edit or Write tool. PLAYBOOK's step 4 now says so.
- Status: promoted to PLAYBOOK

## 2026-11-10: A test's macOS branch expected what the file system did, not what the code does

- What went wrong: the `k` and Kelvin sign assertion (585e5ef) expected as many listings as folders the file system made. macOS made one folder, and the code, keyed by exact path text, listed it twice: `2 !== 1` in the three macOS jobs. The product was right and the test's guard was wrong.
- Why: this machine runs Windows only, and I reasoned about what macOS's file system does to the names without then asking what the code under test does with two texts for one folder. PLAYBOOK "Writing code and docs" step 3 covers error codes on the other systems, not name folding.
- Rule going forward: for a test branch that only another system runs, write down that system's input as the code sees it (here: two path texts, one folder) and derive the expected value from the code, not from the file system's view.
- Status: open

## 2026-11-10: A set of seen folders was keyed coarser than the file system

- What went wrong: RS-A-storagewalk's set of walked `lfs.storage` folders was keyed by `real.toLowerCase()` on Windows, copied from the sets around it. `k` and the Kelvin sign (U+212A) lower-case alike in JavaScript and are two folders on NTFS and ReFS, so a clean `k` named first left the second folder unwalked: refused before, accepted after (3dbc23c). Round 1 found it. The same key in `linkedEntries` is older and deferred (RS-A-foldkeys).
- Why: the key had lived for one value, where two folders could not meet in it. Making it live for a whole check changed what a collision costs, and I tested that a folder in two cases is walked once, the opposite of the risk.
- Rule going forward: a key that decides "already checked" is never coarser than what it stands for. Use the exact text, or an identity the system gives, and let the cost limits take the repeats. When a set starts to live longer, ask what two different things could share a key in it. PLAYBOOK "Writing code and docs" step 9, since the exact text proved too fine in turn (2026-11-10, "The exact key made one folder many").
- Status: promoted to PLAYBOOK

## 2026-11-10: A limit on a count of folders passed its probe and let 45 seconds through

- What went wrong: the first fix of RS-A-storagewalk limited `lfs.storage` to 64 different folders. The probe used folders of files (64 of 12,000 files each: 1.3 s). Laid out as git-lfs does it, folders within folders, one store's 10,000 looked-at entries take 0.65 s on Windows, and 64 were accepted in 45 s. Found before the commit, by timing the dearest layout on purpose.
- Why: an "entry" of the store budget is a name in a listing when it is a file and a listing of its own when it is a folder, about 30 times dearer. The cap was sized on the cheap kind.
- Rule going forward: a limit on a count is sized on the dearest thing one counted item can be, timed at the cap, before it is written down. This is the 2026-11-10 lesson "A work count weighed text and not disk lookups" a second time, so it is a PLAYBOOK step now.
- Status: promoted to PLAYBOOK

## 2026-11-10: A work count weighed text and not disk lookups

- What went wrong: the first work limit of RS-A-manyvalues (b665d71) counted mostly the length of each value's text. Round 3 showed both errors of that: 2,000 submodule gitdirs in a repo at a path of 160 characters were refused (a long repo path made every walk count more, though it adds little time), and 5,000 `.lfsconfig` values 50 existing folders down were accepted in 4.8 s (each look at the disk counted almost nothing, and `.lfsconfig` had no lookup cache).
- Why: the weights were chosen from the code's shape and checked against total time on a few inputs, not measured one cost at a time. The honest input was sized at one repo path only.
- Rule going forward: before setting the weights of a counted limit, measure units per second on the cheapest and the dearest kind of step (text only, parts, disk lookups that miss the cache) with an unlimited copy, and set the weights so the two rates are within a small factor. Size the honest inputs at the longest path and depth a real repo can have, and state the margin.
- Status: promoted (PLAYBOOK "Testing" step 11, pass of 2026-11-15: "A limit on a count of folders passed its probe and let 45 seconds through" and "A per-entry weight was guessed at 3 disk lookups and real entries cost four times that" count it as the step's first sighting)

## 2026-11-10: "The slowest found" was written before anyone searched

- What went wrong: SECURITY.md, a code comment and the PR text gave one number for the slowest input (2.1 s, then 0.8 s, then 1.1 s) and one for the largest real repo (36% of the limit). Rounds 3, 4 and 5 each found a slower or larger one (1.5 s; 77%).
- Why: the numbers came from the probes written for the last fix, which hold the shapes already thought of, and were stated as a point.
- Rule going forward: a shipped text gives a limit's cost as a range with room ("1 to 2 seconds"), and only after a reviewer was asked to beat it. The exact numbers and who measured them go in `dev/release-state.md`.
- Status: open (pass of 2026-11-15: PLAYBOOK "Testing" steps 13 to 15 hold the search for the slowest input and the named shape. The range with room, given only after a reviewer was asked to beat it, and the exact numbers in `dev/release-state.md` are not a step, and SECURITY.md gave "the slowest inputs found" as such a range on that day)

## 2026-11-10: The time was in a call nobody profiled (`os.userInfo` per value)

- What went wrong: four batches of RS-A-manyvalues bounded the walking of path values, and each "slowest input" was timed end to end. Most of that time (5.4 s of 6.6 s for 40,000 values) was `os.userInfo`, called once for every value outside the walk. It was found by chance, from a probe written for a CI failure.
- Why: the cost was assumed to be where the code looked expensive (disk lookups, long texts), and total time agreed well enough. No profile was taken before the limit was designed.
- Rule going forward: before bounding slow code, profile the slow input (`node --cpu-prof`, top functions by self time) and account for most of the time by name. After the fix, profile the slowest accepted input again: what is left must be what the limit counts.
- Status: promoted (PLAYBOOK "Testing" step 13, pass of 2026-11-15: "A reviewer beat "the slowest found" with work the search never tried" counts it as the step's first sighting)

## 2026-11-10: A test bound moved with the temp folder's length

- What went wrong: 0bbd0f9 failed CI on the three Ubuntu jobs. A bound of "5 times the baseline's calls" on a refused case held on Windows, macOS and WSL and failed on the runner (5.5 times), one push after the same kind of bound was widened for `.lfsconfig` and this one was left.
- Why: the number of values walked before the work limit depends on the repo path's length, and the temp folder is part of that path. The first failure was fixed where it showed, without asking what made the number move.
- Rule going forward: when a counted bound fails or is close on one system, find what the count depends on, vary that across its range (shortest and longest temp path, both systems), and check every assertion of that kind in the test, not the one that failed. Catch a mutation by an answer that flips with a wide margin, not by a ratio near its bound.
- A second time (2026-12-26): a new Q101 test held at temp folders up to 117 characters and failed from 157 on, since the injected text names the path of `handoff.md`. The last review round ran it at five lengths and found it; its owner had run it at one.
- A third time (2026-12-27): a check added to a Q101 test passed at five temp folder lengths and failed at 16 to 25, 51 to 60 and 86 to 95 characters, where a note had room for its full wording again. The reviewer found it by running every length. The five had been set outside `dev/release-check.sh`, which puts the tests in a folder of its own, so the lengths written down were not the ones the tests had.
- A fourth time (2026-12-27): the Q101 test for a launcher's note at 300 characters found no budget with the note in its short form when the temp folder was `/tmp`, in the Codex and Antigravity copies. In the Claude copy two were left. Those budgets sat at the least `injectChars` of 2,000, and a shorter path put them below it. The rule under this line was a day old and the sweep it asks for had not been run. `dev/release-check.sh` passed, since its own temp folder is longer. One more note of 140 characters keeps the budgets above 2,000.
- Rule, sharper: a test whose text holds a path runs at every length from 4 to 100 of the folder the tests themselves get (`TMPDIR` as they read it), not only at the shortest and the longest. The change to `PLAYBOOK.md` "Testing" step 3 is due in a PR of its own.
- Status: open

## 2026-11-10: A promoted playbook step was skipped (pair script with `\n`)

- What went wrong: a third pair script for test text with `\n` in it failed with "occurs 0 times", after the rule against it was already step 4 of PLAYBOOK's wording checklist.
- Why: the lessons check was run for the step "change a test", and the edit's tool was chosen after it, out of habit.
- Rule going forward: none new. The step stands; the lessons check names the tool for an edit before the edit is written.
- Status: promoted (PLAYBOOK "Writing code and docs" step 4, pass of 2026-11-15: seen after promotion)

## 2026-11-09: Limits on three counts missed their product

- What went wrong: RS-A-manyvalues was first bounded by how many path values there are, then also by their length together and by the number of worktrees. A review after each showed an accepted input that still took minutes (4 worktrees of 16,000 characters with 2,000 short values: 110 s), and the limits refused real repos on the way (2,000 submodules and one more setting).
- Why: the cost of one value depends on the folders it is tried from, which come from other values. Each count was bounded alone, and the "slowest accepted input" was measured only on the shapes already thought of.
- Rule going forward: when the cost is a product of several inputs, bound the work itself (count it where it is done), not each input. Before calling a limit done, write the cost as a formula from the code and try the corner where every factor is at its limit at once.
- Status: open

## 2026-11-09: A count limit was set without listing what real tools write

- What went wrong: the first limit for RS-A-manyvalues was 200 different path values, chosen from "a real config has a handful". The review found that git 2.56 can write `submodule.<name>.gitdir` for every submodule, a key the check's pattern matches, so a repo with 201 submodules was refused where it had been accepted.
- Why: the limit came from how long the check takes, with no look at which keys match the pattern in a real repo. The record even said "a real config has a handful" with no label and no check behind it.
- Rule going forward: before a new limit refuses anything, list what real tools write that counts toward it (for a key pattern: search git's own config names for matches) and size the limit from the largest real case, with an existing limit for the same thing where there is one. A sentence like "a real repo has few" gets a label and a check like any other claim. PLAYBOOK "Writing code and docs" step 8.
- Status: promoted to PLAYBOOK

## 2026-11-09: Two mutations passed because the test's link cases were skipped here

- What went wrong: in the mutation run for RS-A-manyvalues, two of ten changes to the fix left the test passing. The assertions that cover them make symlinks, and the test returns before them on a Windows machine that can't.
- Why: the run was read as "the test passes" without asking which part of the test ran. The first run of the test also hid a mistake in that part (a name that wasn't defined), for the same reason.
- Rule going forward: when a test or a part of one is skipped on this machine, run it where it isn't (WSL for links) before its result or its mutations count, and say in the record which system each result came from.
- Status: promoted (PLAYBOOK "Testing" step 16, pass of 2026-11-15)

## 2026-11-09: A line no test needed was removed, and it was holding time

- What went wrong: a mutation run showed that the length limit in `exactPointer` could go without any test failing, so it was removed as redundant. The next review found an input that then took 6 s here and 42 s on Linux: the line had kept megabytes of text away from `path.resolve`.
- Why: every test looked at the answer, and the answer was the same with and without the line. What the line saved was time, which no test measured.
- Rule going forward: a line that no test needs gets a look at what else it does (time, memory, what is handed to the next function) before it is removed, and if it stays it gets an assertion of its own. For time, count the work (calls, sizes) where that is possible, not seconds.
- Status: open

## 2026-11-09: A test's expected count was worked out by hand and was one off

- What went wrong: the RS-F-codexwalk test expected the search to look in 45 folders. It looks in 44, so the "one fewer" case passed where it should have been cut short, and the test failed with the fix in place.
- Why: the count was added up from the folder layout, and the folder that holds the old copy was counted although the search never walks into a marketplace's `jb-memory-codex` folder.
- Rule going forward: take a boundary number in a test from a run of the code (a counter, or the two sides of the boundary tried), not from adding it up, and say in the test's comment what is counted.
- Status: promoted (PLAYBOOK "Writing code and docs" step 15, pass of 2026-11-15)

## 2026-11-09: An edit script's old text didn't match because of its own escapes

- What went wrong: a script of old/new pairs for `gitbin.js` stopped with "occurs 0 times": the old text held a regex with backslashes, written inside a template literal inside a heredoc. Nothing was written, since it checks before it writes.
- Why: three layers of escaping (the shell, the template literal, the regex) and no look at what text the script would search for.
- Rule going forward: for an edit whose old text holds backslashes, use the Edit tool on one copy and copy the file to the other, or anchor the pair on a nearby line without backslashes.
- Status: promoted to PLAYBOOK (seen again the same day: a pair script for test code with `\n` in it stopped the same way)

## 2026-11-09: A review's commit was copied from another reviewer's

- What went wrong: the release-state note for PR 33 said Copilot reviewed b37f215. GitHub records its review on e466077. Copilot found it on PR 34.
- Why: Codex's summary named b37f215, and the Copilot line was written with the same commit without reading that review's own `commit_id`.
- Rule going forward: take each review's commit from its own record (`gh api repos/<repo>/pulls/<n>/reviews`, field `commit_id`), one reviewer at a time.
- Status: open

## 2026-11-09: A red CI run had no failed job, and two jobs had never been created

- What went wrong: PR 31's run ended "failure" with 7 jobs listed, all passing. macOS Node 22 and Windows Node 26 had no job record and no log, so the required checks stayed missing and the merge was blocked. The `main` run for b970008 did the same with 6 of 9. Both ran inside GitHub's Actions incident of 18:12 to 18:59Z.
- Why: `gh pr checks` lists only the jobs that exist, so a short list reads as all green unless the jobs are counted.
- Rule going forward: read a run's result as a count, 9 jobs against the 9 required names. A red run with no failed job means reading GitHub's incident feed before suspecting the code.
- Status: promoted (PLAYBOOK "Pushing and CI" step 1, pass of 2026-11-15)

## 2026-11-09: A deferred note named one route to a function that had others

- What went wrong: RS-A-newlines was deferred on the belief that its input was git's own small pointer files. `exactPointer` also takes config values, which reach it decoded from an 8 MB file, and that route stalls for tens of seconds.
- Why: the note looked at the six lines holding the regex and not at who calls the function around them.
- Rule going forward: before labeling how far an input can reach, list every caller of the function that holds the code, and find each one's size limit.
- Status: promoted (PLAYBOOK "Planning a change" step 5, pass of 2026-11-15)

## 2026-11-09: A test input used an escape git does not have

- What went wrong: the new test's `attrs\n\r\n` made an invalid config, since git's parser has no `\r` escape, and it failed with the fix in place. The mutation runs built on it all reported failures that proved nothing.
- Why: the input was written from the regex's character class and not from what the format allows, and the first run's summary was read only after the mutations had run.
- Rule going forward: run a new test with the fix in place and see it pass before running any mutation against it.
- Status: promoted (PLAYBOOK "Testing" step 16, pass of 2026-11-15)

## 2026-11-09: A new awk variable overwrote a counter

- What went wrong: the fence fix stored a line number in `opened`, already the count of open lessons. The summary printed "31 open" and "-15 promoted", and the format check still passed because counts don't affect it.
- Why: every awk variable is global unless it is a function parameter, and the name wasn't searched first.
- Rule going forward: search a script for a new variable's name before using it, and read the whole output of a check, not just its pass or fail.
- Status: open (pass of 2026-11-15: its first clause is PLAYBOOK "Writing code and docs" step 16; the second, on reading the whole output of a check, is not a step, since "Committing" step 2 asks for the check's summary)

## 2026-11-09: A new format check passed the shapes just outside the format

- What went wrong: `dev/lessons.sh --check` accepted a heading with no colon or no date, and the fields under it landed in the entry above, so one entry's rule showed under another's title. Copilot found it on PR #29. The probes had removed fields but never bent a heading.
- Why: the negative cases were chosen from what the check looks for, not from what could get past it.
- Rule going forward: a validator's negative cases include inputs one small edit away from valid, and what happens to the data after a line it doesn't recognize. An unclosed code fence, found on the next review of the same script, is the same gap: state left open when the input ends.
- Status: promoted to PLAYBOOK (Testing, step 10, second sighting)

## 2026-11-09: A test passed through a different reset than the one it meant to pin

- What went wrong: a new assertion that a bigger point starts over kept passing with that check removed. Its reading was low enough that the shrink rule cleared the state instead.
- Why: the assertion looked only at the result, and two rules give the same result.
- Rule going forward: when several rules give the same result, pick inputs where only the rule under test can give it. Removing the part alone is what found this.
- Status: promoted (PLAYBOOK "Testing" step 8, pass of 2026-11-15)

## 2026-11-09: Moving a reset out of a guard let a hook with nothing to ask wipe a sibling

- What went wrong: the fix for Copilot's finding moved the bigger-point reset out of the `crossed` guard. A late hook at a bigger point with no step to ask then saved `{}` over its sibling's state, and the next hook made the same first request again. The regression review found it on 9733991.
- Why: the moved check was judged by the case it was moved for (a hook that asks), not by every case the guard used to skip.
- Rule going forward: moving code out of a condition is the same question as adding one: list what it now does in each case the condition used to cover.
- Status: promoted to PLAYBOOK (Writing code, step 7, second sighting)

## 2026-11-09: A negative probe removed the field from the format template

- What went wrong: to prove `dev/lessons.sh --check` catches a missing "Why", a `sed` removed the first such line in `LESSONS.md`. That line is in the format template at the top, so the check rightly passed and the probe looked like a bug in the script.
- Why: the probe checked that its edit applied, not where it applied.
- Rule going forward: a probe's edit names the exact entry or line it means to change.
- Status: promoted (PLAYBOOK "Testing" step 16, pass of 2026-11-15)

## 2026-11-09: The lessons check left nothing to show it had happened

- What went wrong: the user asked for a formal process that checks lessons before decisions. The only process was a sentence in `CLAUDE.md` asking each session to re-read two files, and many general lessons had stayed "open" instead of becoming playbook steps.
- Why: a rule with no visible output can be skipped without anyone seeing it.
- Rule going forward: the check leaves a `Lessons checked:` line the user can read, and each rule named gets a result.
- Status: promoted to PLAYBOOK (The lessons check)

## 2026-11-09: An empty search of a CI log meant the download had failed

- What went wrong: `gh api .../logs` refused output holding escape sequences, so the log file was empty and a grep of it found nothing. That read as the line being absent.
- Why: the result of the search was read without checking its input.
- Rule going forward: show the input exists and has size before reading an empty search as an answer. `gh api` on job logs needs `--allow-escape-sequences`.
- Status: promoted to PLAYBOOK (Testing, step 9, second sighting)

## 2026-11-09: A cd in one Bash call moved the next one

- What went wrong: a `cd` inside a Bash call changed the working directory of the calls after it.
- Why: the main session's shell keeps a `cd` that succeeds inside the working directories.
- Rule going forward: use absolute paths or `git -C`.
- Status: promoted to PLAYBOOK (seen again 2026-11-09: a `cd` into `scripts/` moved the next call)

## 2026-11-09: A wider guard switched off an unrelated reset inside it

- What went wrong: RS-H-samesince widened `crossed`, which skips the whole start-over block. The block also held the check for a bigger compaction point, which has nothing to do with stale readings, so a 400k hook behind a 200k sibling asked nothing. `seenAt: now` could also move the saved value backward, since `now` is read before the lock. Copilot found both on PR #29, and tests on the old code reproduced both. No test here and no reviewer's report had covered a window change between two sibling hooks.
- Why: the guard was judged by the reason it was added for, not by everything it skips. The block's conditions were written as one `if`, so the unrelated one didn't stand out.
- Rule going forward: when a condition skips a block, list each thing the block does and ask whether the condition is about that thing. A value read before a lock can be older than the state under it: check what happens when two hooks land in the other order.
- Status: promoted to PLAYBOOK (Writing code, step 7)

## 2026-11-09: One edit in a batch failed and the commit in the same message still ran

- What went wrong: of several parallel Edits to `dev/release-state.md`, one failed because its text sat mid-paragraph. The commit sent in the same message ran anyway, so d54c4e9 had references to a section that wasn't there. 9284d1a fixed it.
- Why: calls sent together don't wait on each other, so nothing stopped the commit when an edit failed.
- Rule going forward: send a commit in a later message than the edits it depends on, or have the commit command check for the edited text first.
- Status: promoted to PLAYBOOK (Committing, seen twice)

## 2026-11-09: A new assertion failed for the wrong reason and looked like a pass

- What went wrong: the milestone test's new line used `S`, which that test's scope doesn't define. It failed on the old code with a ReferenceError, so "fails first" looked met until the list of failures was read. The check it was meant to add is a test gap, which passes on the old code.
- Why: the first run was read as a count of failures, not by each failure's reason.
- Rule going forward: read why each new test fails on the old code. A test for a gap proves itself by removing the code it guards.
- Status: promoted to PLAYBOOK (Testing, step 8)

## 2026-11-09: A fix for one regex left the same regex at three other sites

- What went wrong: the RS-H-addcommitdirs fix replaced the quadratic trailing-separator regex in `pathKey`. `folderKey` had the same line and could still stall session start, and `sameDir` and `nodeInside` had it too. Opus found `folderKey` in the review round.
- Why: the search that found the problem started from the function being fixed, not from the pattern.
- Rule going forward: after fixing a pattern, search the whole repo for that pattern before the first review.
- Status: promoted to PLAYBOOK (Writing code, step 6)

## 2026-11-09: A cost test's data never reached the branch it was guarding

- What went wrong: the count test for `addCommitDirs` still passed with the list cap removed. All its folders were settled, so each eviction stopped at the first one and the cost of a long list never showed (CONFIRMED by Opus and Fable, not re-run; 796 calls against 80,586 once the folders were unsettled, the second number also seen here).
- Why: the test was checked against the whole old code, which failed for another reason, and not against each part of the fix.
- Rule going forward: for a fix with two parts, remove each part alone and check that a test fails.
- Status: promoted to PLAYBOOK (Testing, step 8)

## 2026-11-09: A zip built a day before publishing went stale on its date

- What went wrong: the 0.6.2 zip was built and verified on 2026-11-08 and publishing waited until the next day. The checklist's date rule then meant a new commit, so that zip was dropped and the checks ran again on a new one. The session had told the user to publish before merging, and had to withdraw that advice.
- Why: the CHANGELOG date is inside the zip, and the date check sat at the end of the checklist, so nobody looked at it while giving the merge order.
- Rule going forward: before advising on release order, compare the CHANGELOG date with today. With the draft job, the release commit can carry the publish date, and any push to `main` before publishing replaces a draft that was already checked.
- Status: open

## 2026-11-09: A merge bundled into another yes was refused

- What went wrong: the session counted "Use the draft job" as the user's word to merge PR 26, because its message had said so. The app's permission check refused auto-merge as a merge without review. The merge was chained after a commit and push, so those didn't run either.
- Why: a yes to a plan isn't a yes to its one hard-to-undo step, and one long command fails as a whole.
- Rule going forward: ask for a merge, tag or publish by name, as its own question. Run it as its own command.
- Status: promoted to PLAYBOOK (Do not attempt)

## 2026-11-08: Reordering a delete made its list stale

- What went wrong: `release-draft.sh` was changed to create the new draft before deleting the old one. The list of drafts to delete was then read before the upload, so a draft published during the upload would have been deleted as a published release (CONFIRMED by Opus, round 2; the new test fails on the round 2 script).
- Why: the fix looked only at what happens when a step fails, not at what the longer gap between reading the list and acting on it allows.
- Rule going forward: when a fix puts a slow step between reading a thing and destroying it, look at the thing again just before destroying it. Read it into a variable first: `set -e` doesn't see a command that fails inside `[ "$(...)" = x ]` (round 3 found that in this fix).
- Status: open

## 2026-11-08: A throwaway test's negative checks passed because grep errored

- What went wrong: the fake-gh harness for `release-draft.sh` passed its "nothing was deleted or created" checks without checking anything. The pattern began with `-X DELETE`, so grep took it as an option and exited 2, and the check read that as "not found".
- Why: a check of the form `if grep ...; then fail` treats a broken grep the same as no match. The stderr line was the only sign.
- Rule going forward: `grep -- "$pattern"` for any pattern held in a variable. A harness of negative checks includes one control that must report a failure.
- Status: promoted to PLAYBOOK (Testing, step 9, second sighting)

## 2026-11-08: A promised report on a merge had nothing to trigger it

- What went wrong: after auto-merge was set on PR 25, the coordinating session said it would report back. The PR merged at 21:00:49Z and no report came, until the user asked what we were waiting for. When the user then asked for a fix, the session answered "No response requested", which was wrong.
- Why: the app wakes a session on CI failures, merge conflicts and review comments, and when a linked session ends a turn. A successful merge wakes nobody (CONFIRMED in the `set_monitor` tool description; no event arrived for PR 25). Sessions are also told not to poll CI. So the promise could not be kept.
- Rule going forward: never say "I'll report when X" unless something named will wake the session on X. A turn's closing line says who acts next and what triggers it.
- Status: promoted to PLAYBOOK

## 2026-11-08: Sessions that stopped or left the sidebar looked like lost work

- What went wrong: batch H's session ended on "Request timed out" during a review round, with its reviewer's report lost. Later it and batch W's session left the sidebar when their PRs merged, which looked like lost work. Separately, the coordinating session set auto-merge on PR 24 without telling batch H's session, which then questioned it.
- Why: no step said who resumes a session that ends on an error. The account setting "Auto-archive sessions when their pull request closes" was on. Nothing said to tell a branch's owner about a change made to its PR.
- Rule going forward: the session that started a session resumes it at once when it ends on an error, after checking that its branch and worktree are intact. A review whose report never arrived is run again, and sessions commit before a long review. Whoever changes another session's PR tells that session in the same step.
- Status: promoted to PLAYBOOK

## 2026-11-08: A read-only reviewer ran the sums script in the owner's worktree

- What went wrong: the 0.6.2 docs reviewer started `dev/release-check.sh --sums --quick`, which rewrites `SHA256SUMS`, in the worktree it was told not to change. It stopped the run itself, and nothing was left changed. Its finding 1 also did not reproduce: it took Windows' ENOENT for a path under a file as the answer for the file itself.
- Why: "read-only" named no commands, and `--sums` is the habit the project's docs teach. The finding came from a code comment, with no run behind it.
- Rule going forward: a review brief that says read-only names `dev/release-check.sh` as off limits. Reproduce a reviewer's finding before changing text for it, also when it is labeled CONFIRMED.
- Status: superseded (by PLAYBOOK "Reviewing" step 2: a reviewer works in a clone of its own, where no script it runs changes the owner's worktree; its second sentence is "Reviewing" step 4; pass of 2026-11-15)

## 2026-11-08: A batch's changelog notes said more than the code does

- What went wrong: writing 0.6.2's CHANGELOG, two batch H notes didn't match the code. RS:658's note said setup "no longer writes through a link", while the batch's own re-check found the text was written nowhere and the change matters on Windows only. RS:638's note read as covering two hooks in general, while the fix covers only a record read with no `seenAt`.
- Why: the notes were written as a summary of the fixes, before the reviews narrowed what each one does.
- Rule going forward: write a CHANGELOG line from the merged code. A batch's note is a list of what to cover, not text to copy.
- Status: promoted (PLAYBOOK "Releasing" step 5, pass of 2026-11-15)

## 2026-11-08: A reviewer died on an API timeout and left its scratch worktree

- What went wrong: batch H's round 2 reviewer ended on "Request timed out" with no report. Its scratch worktree stayed registered in `git worktree list`.
- Why: a subagent that dies can't run its own cleanup.
- Rule going forward: when a reviewer fails, check that its report exists, remove its worktree and temp folder (`git worktree list`, then `git worktree remove --force`), and run the round again with a fresh one.
- Status: promoted (PLAYBOOK "Reviewing" step 2 and "At each milestone" step 5, pass of 2026-11-15: reviewers work in clones now, not in worktrees)

## 2026-11-08: An edit's trailing space was lost, twice

- What went wrong: batch H's Edit calls whose old and new text ended in a space shortened the line (`const listCmd =launcher`), and the fix for that moved the gap (`launcher ?` then a backtick). Both reviewers reported it.
- Why: a string ending in whitespace is not a safe edit anchor: the new text lost its trailing space.
- Rule going forward: an edit's old and new text end on a visible character.
- Status: promoted (PLAYBOOK "Committing" step 5, pass of 2026-11-15)

## 2026-11-08: An assertion that something did not happen passed for the wrong reason

- What went wrong: batch H's `huge swept` test asserted a commit was not "found later". With the lookup it was meant to check broken, it still passed in 7 of 16 runs on Linux: the sweep reads only up to the current whole second, and the commit was in that second (Opus, review round 1).
- Why: the fail-first proof ran the whole test on the old code, where an earlier assertion failed first, so nothing showed this one could fail.
- Rule going forward: when a test holds several assertions, break the code each one guards, one at a time. An assertion that something didn't happen gets its own forced fault.
- Status: promoted to PLAYBOOK (Testing, step 8)

## 2026-11-08: Reviewers' proofs push out kept failed runs

- What went wrong: a review round's deliberate failures (a mutation per run) count against the 20 kept failed runs in the shared `trailmark-release-check` folder. Two reviewers reported older folders gone during their runs, three of them named (INFERRED: `prune_kept`; another session's run isn't ruled out).
- Why: every session and subagent on the machine shares that one cap, and a proof that fails on purpose looks like any other failed run.
- Rule going forward: when a failed run's output will be needed later, copy what matters out of that folder. To read a run's own output, take its folder from that run's summary, not from a listing of the shared folder.
- Status: promoted to PLAYBOOK ("Testing" step 4, 2026-11-15, after the second sighting)

## 2026-11-08: An exception to a skill's rule had no scope

- What went wrong: batch W added "if one of them says trailmark's path isn't written here, stop" after "other lines, such as a command's output or a note about a commit, don't count". "One of them" took in command output, and the stop applied even with a valid launcher note, so text a repo prints could switch off checkpoints (Opus, round 1).
- Why: the sentence came from a fix idea written for one case, and it was pinned by a test without walking the other cases the words reach.
- Rule going forward: before adding a sentence that changes what a model does, list every case its words cover, not only the one it was written for, and state its scope in the sentence. A test that pins exact text proves the text, not the behavior.
- Status: promoted (PLAYBOOK "Writing code and docs" step 17, pass of 2026-11-15)

The entries below were seeded on 2026-11-07 from `dev/release-state.md`, `CLAUDE.md` and the project's saved notes. The 2026-11-07 entries from PR #10 came from the review-strategy session's messages and the speed-up session's notes. They were not re-run here.

## 2026-11-08: The Codex plugin page ignored `homepage`

- What went wrong: the ChatGPT app's page for trailmark-codex showed Website "Unavailable", though the manifests had set `homepage` since 0.5.x.
- Why: Codex returns the site as `interface.websiteUrl`, read from the manifest's `interface` block, and the app's Website row renders that value (CONFIRMED by Opus, not re-run). `homepage` is a separate field. The tests checked the manifests for name and version only, and `claude plugin validate --strict` doesn't read them: it passes with a corrupt Codex manifest (CONFIRMED).
- Rule going forward: when a Codex manifest changes, compare it with `plugin-creator/references/plugin-json-spec.md` under `~/.codex/.tmp/plugins` and look at the plugin's page in the app.
- Status: open

## 2026-11-08: A placeholder replace rewrote real tokens

- What went wrong: batch F's commit 2f5987b put its new commit's sha into `dev/release-state.md` with a global find-and-replace of a placeholder, `COMMIT`. It also rewrote every real `COMMIT` token in the file: `COMMIT_UNRESOLVED` became `bfa24ad_UNRESOLVED`, the "no COMMITS section" sign in "Load-sensitive tests" became "no bfa24adS section", 21 lines in all. The S5 session saw it on main, and the coordinating session confirmed it. Fixed in PR #20 from 2f5987b's own diff: only lines whose sole change was `COMMIT` to `bfa24ad`.
- Why: the placeholder was a word the file already used, and the commit went in without a look at its diff.
- Rule going forward: a placeholder that a replace fills in must be text that can't match real text (for example `@@SHA@@`), and the diff is read before the commit.
- Status: open (pass of 2026-11-15: the diff read before the commit is PLAYBOOK "Committing" step 5; the placeholder is not a step)

## 2026-11-08: Two sessions started the same four batch sessions

- What went wrong: the triage session asked the user "Push this branch as a dev-only PR, then start the four batch sessions?" in its own next-step box, and the coordinating session asked the same question. The user answered both. Each session then started D, F, O and S, so eight batch sessions ran at once, two per batch, writing the same files on separate branches (CONFIRMED by `list_sessions`, 01:17Z).
- Why: two sessions owned the same step, and neither checked the other's sessions before acting on a yes. A relayed approval arrives a turn late (the same cause as "A push went out before a batch instruction arrived").
- Rule going forward: one session owns each step that starts sessions or pushes. A side session reports and asks only its starter, never the user, about a step its starter owns. Before acting on a yes, `list_sessions {"linked": true}` checks whether that step has already been done.
- Status: promoted to PLAYBOOK (seen twice: relayed instructions arriving after the act)

## 2026-11-08: A size bound passed only on this machine's short paths

- What went wrong: batch F's F4 test asserted that 9 shortened notes fit in injectChars 2000. It passed here and failed on all 3 macOS and 2 Windows CI jobs (2,007 to 2,041 characters). The injection's cut note names the handoff's full path, and the memory path holds the temp path twice, so the framing grows with the temp folder. `TMPDIR=E:\DevTemp` is short. Reproduced here with 15 and 30 more characters of TMPDIR (2,016 to 2,059).
- Why: the bound was checked only with this machine's paths. The same "only checked here" blind spot as the POSIX error codes (above).
- Rule going forward: a test that bounds a text's size, where the text holds a path, is also run with a longer TMPDIR (`--only` with TMPDIR 30 characters longer) and keeps a margin.
- Status: promoted to PLAYBOOK (Writing code, step 3)

## 2026-11-07: Judged a CI cancel too early

- What went wrong: the coordinating session reported that `cancel-in-progress` didn't fire, after watching the older run for 3 minutes. GitHub had cancelled that run about 2.5 minutes after the newer run was created ("Canceling since a higher priority waiting request for tests-14 exists").
- Why: a run's status stays in_progress until every job has stopped, and the macOS and Windows jobs stop slowly.
- Rule going forward: judge a CI setting from the job list after it settles, not from the run status.
- Status: promoted (PLAYBOOK "Pushing and CI" step 1, pass of 2026-11-15)

## 2026-11-07: A Windows-only check missed what POSIX returns

- What went wrong: batch F's F6 test (CODEX_HOME a file) passed here and would have failed on the 6 Linux and macOS CI jobs. Windows reports the cache under a file as missing (ENOENT), POSIX as not a folder (ENOTDIR), which F7 turned into a second reason. Opus found it in review round 1 by running the code in WSL.
- Why: the code and the test were checked only on Windows. The same blind spot as 0.6.0's F1 on 71d7a78 ("F1's test on Linux and macOS", `dev/release-state.md`).
- Rule going forward: a file-system error path lists what each system returns for it (ENOENT, ENOTDIR, EISDIR, EPERM, EACCES), and the test stubs the other systems' answer (`fs.opendirSync` throwing it) so every system runs the same check.
- Status: promoted to PLAYBOOK (second sighting)

## 2026-11-07: A control timed one step of the path that gives the sign

- What went wrong: batch F's commit-list control timed git's lookup alone (at least 900 ms), so a session start slowed before git (Opus's probe: 3.2 s before `sinceHandoff`) failed the test though only load was behind it. The first replacement, "each late session start took 1.2 s or more", sat 8 ms above the 1,192 ms a forced 0 ms budget's session start took at rest. The second (that floor plus a slow lookup) held at 8 and 16 busy loops only because the first of three starts came in under 1,200 ms (up to 1,184 ms); the duplicate batch-f-2 saw a whole-run floor let a forced 0 ms budget skip at 37 to 68% CPU (CONFIRMED by batch-f-2, not re-run). Fixed in batch F with the launcher's own report (`JBMEM_SHOW_SINCE=1`: time left, budget, git's time): a forced 0 ms budget then failed 14 of 14 at rest and under 16 and 32 busy loops.
- Why: the sign "git ran out of time" comes from the launcher's whole budget (`5000 - elapsed - 1500`, capped at 1.2 s), not from git alone. Any time measured from outside (whole runs, the test's own lookup) grows with load whatever the cause, so it can't tell load from a fault on a busy machine.
- Rule going forward: a time-sign control reads the product's own report of the time each step had and spent, and checks the budget arithmetic against it. Each forced fault is run at rest and under load, before it ships.
- Status: promoted to PLAYBOOK (third sighting, with the two entries below)

## 2026-11-07: A control's floor sat below what the control takes at rest

- What went wrong: batch F's commit-list tests skip when git ran out of time at three session starts in a row and a control (the same lookup, run in the test with 30 s) shows the machine is slow. The first floor, "the control took at least 300 ms", let a forced fault through: with the launcher's budget forced to 0 ms, all 14 tests skipped, since the same lookup took 300 to 744 ms on this machine at rest (other sessions' tests running).
- Why: the floor was a guess at "git is quick", not measured, and not tied to the budget the product had.
- Rule going forward: before choosing a control's bound, run the control at rest and under the forced fault, and tie the bound to the product's budget (here three quarters of the launcher's 1.2 s: the forced 0 ms budget then failed 13 of 14, and 16 busy loops skipped 14 of 14 with controls of 2.4 to 4.2 s).
- Status: promoted to PLAYBOOK (with the entry above, 2026-11-07)

## 2026-11-07: A script edited while a run of it was going

- What went wrong: in batch D, an edit to `dev/release-check.sh` landed while a background `--sums --quick` of it was still running. The run stopped with "syntax error near unexpected token" at a line that parses fine, and its result was lost. The same run's `--sums` had also reordered `SHA256SUMS` under the shell's UTF-8 locale (D4), which the coordinating session noticed in the worktree.
- Why: bash reads a script as it runs it, so an edit shifts the bytes under a running copy. A background check makes this easy to forget.
- Rule going forward: don't edit a script while a run of it is going. Wait for the run, or run a copy. A run that overlapped an edit doesn't count as a check: rerun it.
- Status: promoted (PLAYBOOK "Testing" step 16, pass of 2026-11-15)

## 2026-11-07: A commit went in after a failed check (batch O)

- What went wrong: `release-check.sh --sums --quick 2>&1 | tail -9 && git commit ...` committed 8f7894c although the check printed FAIL (8 handoff-checks tests, the listed commit-list load sign; they passed 10 of 10 when rerun with `--only`). In the same batch the first `--sums` wrote `SHA256SUMS` in the locale's order, so 48 lines changed for 8 files (the review-strategy session caught it; batch D's D4).
- Why: a pipeline's status is its last command's, so `tail` hid the check's exit code. And `release-check.sh` sorts the list with a plain `sort`.
- Rule going forward: never chain a commit after a check piped into `tail` or `head`. Run the check, read its summary, then commit. D4 has landed (PR #17 sorts with `LC_ALL=C`); still check `git diff --stat -- SHA256SUMS` against the files you changed.
- Status: promoted to PLAYBOOK (Committing, seen twice)

## 2026-11-07: Escapes in a test's source didn't survive the edit (batch S)

- What went wrong: S1's new test in `codex.test.js` was written with `\u201c`, `\u202e` and similar escapes in an Edit call, and the file got the raw characters, a bidi override among them (Opus round 1, finding 5). A mutation probe's `sed` pattern with `\\u201e` lost its backslashes in a Bash heredoc, so the edit never applied and the test "passed" the mutation.
- Why: the edit tool wrote the escapes as the characters they name. The Bash tool collapses `\\` even in a quoted heredoc (PLAYBOOK's constraints).
- Rule going forward: build non-ASCII and backslash characters in test source with `String.fromCharCode`, and grep the diff for non-ASCII after writing it. A mutation probe checks that its edit applied (count the new text) before reading the result.
- Status: promoted to PLAYBOOK (its second sentence is "Testing" step 16, since the pass of 2026-11-15; its first is "Writing code and docs" step 22)

## 2026-11-07: The control was a cheaper call than the one it stood in for

- What went wrong: round 1's fix for the busy-lock skip ran the subagent hook as the lock-free control even when the commit hook was the one stopped. The subagent hook takes 30 to 40% of the commit hook's time, so under 24 to 30 busy loops the control would have failed the test on load alone (round 2, A). The same round found that F2's "five tries" also fired on time alone, since both copy walks share one budget (C: 2.4% to 90% of calls in a simulation).
- Why: the control was picked for convenience (one function for both calls), and the try count was picked without asking what else gives the same sign.
- Rule going forward: a control repeats the exact call it controls, with only the suspected cause removed. Before bounding a "can't tell" case by a try count, list every cause that gives that sign, simulate each at a few rates, and make the bound depend on evidence (here: any time reason seen in the window) rather than a count alone.
- Status: promoted to PLAYBOOK (Testing, step 7, 2026-11-07)

## 2026-11-07: A skip on the time sign hid faults that give the same sign

- What went wrong: two of the new load-proof helpers skipped on a fault, not only on load. Review round 1 of `claude/load-proof-tests` found both (F1, F2), and both were reproduced. `hookInTime` read a lock that hung the hook as "the machine is too slow" (with `updateState`'s wait at 20 s the busy-lock test skipped 2 of 2). `copiesInTime` repeated a session start cut short for a reason of its own until 30 s ran out, then skipped (1,708,788 tries in the probe).
- Why: a sign like "the hook was stopped" or "cut short" is what a slow machine shows, but a bug that makes the same call slow or stop shows it too. The every-call-late runs proved some test still fails, not that each skip fires only on load.
- Rule going forward: every skip on a time sign gets a control that only load passes, and a run with a forced non-time fault behind that sign (a hang, a throw) that must fail. Size the control from the budget arithmetic, not "it finished": the busy-lock control fails only when the lock-free run takes under the 9 s limit less the 2 s wait less 1 s. A plain "finished with the lock free" control would fail on a machine where hooks take 8 s, which brings the load sensitivity back.
- Status: promoted to PLAYBOOK (Testing, step 7, 2026-11-07)

## 2026-11-07: A quoted heredoc in the Bash tool still lost a backslash

- What went wrong: an edit script written with `cat > f <<'PYEOF'` in an inline Bash command had `\\n` in a Python literal. Python got `\n` (a real newline), so an anchor didn't match and the script stopped at its own assert before writing anything. A second pair would have written a real newline into a JS string.
- Why: the Bash tool collapses `\\` in the inline command before the shell sees it, quoted heredoc or not. CLAUDE.md says so ("Windows notes"), but only for inline commands in general.
- Rule going forward: any script holding a backslash goes through the Write tool, never a heredoc. The assert-before-write rule is what caught it.
- Status: promoted to PLAYBOOK (its first constraint covers it: a heredoc in the Bash tool is an inline command)

## 2026-11-07: The playbook pointed at an old version's checklist

- What went wrong: the first PLAYBOOK.md said to follow "Release checklist" in `dev/release-state.md`, but that heading appears once per version (0.6.0 at line 536, 0.5.1 at line 580), each with its own version numbers and paths. The docs reviewer caught it.
- Why: the heading was quoted without checking whether it was unique in the file.
- Rule going forward: before pointing a doc at a section by name, grep for the heading and check that it occurs once, or say which one.
- Status: open

## 2026-11-07: A subagent's test output landed on C:

- What went wrong: a review subagent's kept test output went to `C:\Users\willi\AppData\Local\Temp`, not the Dev Drive (`E:\DevTemp`). Reported by the review-strategy session (PR #10 round 5).
- Why: the subagent's Bash has TMPDIR on C:. The user's `TMPDIR=E:\DevTemp` doesn't reach it.
- Rule going forward: a brief that expects the Dev Drive sets `TMPDIR` itself.
- Status: promoted to PLAYBOOK

## 2026-11-07: A cleanup built only from variables was blocked

- What went wrong: `rm -rf "$B/$r"` was blocked by the safety check. Reported by the review-strategy session (PR #10 round 5).
- Why: an empty variable could expand the path toward the root.
- Rule going forward: delete by a literal path, or guard each variable with `${B:?}`.
- Status: promoted (PLAYBOOK "Testing" step 17, pass of 2026-11-15)

## 2026-11-07: A reviewer used powershell.exe again

- What went wrong: a reviewer ran a read-only listing through `powershell.exe` instead of `pwsh` and redid it. This was the second slip across sessions. Reported by the review-strategy session.
- Why: the rule is in the user's global CLAUDE.md, but subagents only see their brief.
- Rule going forward: every review brief says to use `pwsh`.
- Status: promoted to PLAYBOOK

## 2026-11-07: A push went out before a batch instruction arrived

- What went wrong: c02207a (a record of the CI failure) was pushed while the coordinating session was writing that everything should go in one batch push with round 3. From the speed-up session's notes.
- Why: relayed instructions arrive a turn late, and Auto-fix had authorized the push itself.
- Rule going forward: while another session runs a review round on this branch, hold pushes for that round's batch unless the user says otherwise.
- Status: promoted (PLAYBOOK "Reviewing" step 5, pass of 2026-11-15: its sentence went into the step after review round 2; "Two sessions started the same four batch sessions" counts it as a first sighting)

## 2026-11-07: Probes that measured themselves or the wrong thing

- What went wrong: four probe redos in one session (speed-up session's notes). `ps -ef | grep '[s]leep 26'` counted the probe's own inline command line, so a wait loop never ended. A `C:/...` scratch path in `PATH` split at the colon, so the fake `node` was never found. Git Bash rewrote `/mnt/c/...` arguments to `wsl.exe`. WSL's git couldn't read the worktree's Windows `gitdir`.
- Why: inline commands keep their text in the process list. MSYS treats `:` as the `PATH` separator and converts paths it passes to Windows programs. A worktree's `.git` file holds a Windows path.
- Rule going forward: write probes to script files, and check each probe's counts against a case with a known answer before trusting them. The MSYS and WSL facts are in PLAYBOOK's constraints.
- Status: promoted to PLAYBOOK

## 2026-11-07: Windows frees a stopped process's files late

- What went wrong: after a stop, the EXIT trap's single `rm -rf` left the stopped suite's temp folder in 4 of 5 runs, though no process of the suite was left (speed-up session's notes).
- Why: on Windows a terminated process gives back its file handles a moment after it is gone.
- Rule going forward: cleanup after stopping processes on Windows retries for a few seconds and says when it can't remove the folder.
- Status: promoted to PLAYBOOK

## 2026-11-07: A test's time budget was taken for a fault

- What went wrong: CI failed handoff-checks "copies: the command the note gives ..." once on windows-latest, Node 26 (5a1e1a4). Session start's copy check (`otherCopies`) ran past its 300 ms budget and said it stopped early, which the test didn't accept. The sign was not on the load-sensitive list. The first fix accepted "stopped early", and round 4 found it then also passed an early stop for a reason other than time. Reported by both PR #10 sessions.
- Why: the test checked only the success wording of a check with a time budget, and the loosened branches checked text that always comes with "stopped early".
- Rule going forward: a test that relies on a wall-clock budget handles the out-of-time path or forces the in-time path. When it accepts a designed early stop, it asserts the reason is the designed one, and a probe shows it fails on another reason (here `maxEntries` at 0). Reproduce a timing failure at the call that timed out (budget 0 at session start only), not everywhere: budget 0 everywhere moved the failure to another assertion.
- Status: open. The audit is done on `claude/load-proof-tests` (see "Load-proof tests" in `dev/release-state.md`): its rule held, and the three entries above add to it. Pass of 2026-11-15: its first two sentences are PLAYBOOK "Testing" steps 12 and 7; the third, on where a timing failure is reproduced, is not a step.

## 2026-11-07: A fix opened a hole next to it (`kill 0` and process groups)

- What went wrong: `release-check.sh`'s Ctrl-C trap ran `kill 0`. Started from another script, it killed that script too (Codex review, reproduced: the wrapper died with 143). PR #10 round 1 gave each suite its own process group (`set -m`). That stopped a terminal hangup (HUP) from reaching the suites, found in round 2 (CONFIRMED by the review-strategy session, not re-run: send HUP to the script's group, and the suites keep running). The stop then needed HUP, a bounded wait and the job table.
- Why: a script started without job control shares its caller's process group. Moving the children out of that group means every stopping signal has to be forwarded, and nobody listed what the old arrangement handled implicitly.
- Rule going forward: when a fix moves processes, files or signals, list what the old arrangement handled implicitly and test each. Never signal group 0 from a script that others call. Start background work in groups of its own, stop them for INT, TERM and HUP, read them from `jobs -rp`, bound the wait, and kill only groups still alive.
- Status: open

## 2026-11-07: Review rounds grew with every fix (PR #10)

- What went wrong: PR #10 (faster checks) took three review rounds in about an hour.
- Why: fixing INFERRED edge cases in `dev/` tooling grew each fix diff, and every relay hop through a coordinating session waited on a turn.
- Rule going forward: in `dev/` tooling, fix only CONFIRMED findings in the batch, and defer INFERRED ones with a repro unless they can change a test result. The owning session may run its review with fresh subagents.
- Status: promoted (`CLAUDE.md` "Reviews", the bullet on `dev/` tooling, and "Sessions"; pass of 2026-11-15). The user approved it on 2026-11-07, to land in `CLAUDE.md` and `tests.yml` after PR #10 merges.

## 2026-11-06: Work stranded across sessions

- What went wrong: review reports sat untracked in worktrees, and a round-8 branch was never pushed. They were rescued into PR #7 by hand.
- Why: one session per item, with no step that checked the other sessions.
- Rule going forward: at each milestone, sweep every project session, branch, worktree and open PR. Every review brief names where its report lands.
- Status: promoted to PLAYBOOK

## 2026-11-06: Fix, scan, fix, scan never converged

- What went wrong: in 0.6.0 (PR #4), each approved scanner comment or finding added code that needed its own round. The user called it "an endless loop".
- Why: findings were fixed one at a time, and each push also cost about 42 minutes of testing (whole-file `--only` runs plus a full check that repeated them).
- Rule going forward: gather a round's findings and comments, fix them in one push, and review that diff once. Per push, run `--only` by test name, then `--sums --quick`, and leave the full suites to CI.
- Status: promoted to PLAYBOOK

## 2026-11-05: Test runs filled the temp folder

- What went wrong: `%TEMP%` held 3,071 `jbmem-*` folders.
- Why: plain `node --test` runs left the folders of failed tests in the system temp folder.
- Rule going forward: run single tests with `dev/release-check.sh --only`, never a plain `node --test`.
- Status: promoted to PLAYBOOK

## 2026-11-05: A timing comparison was confounded by run order

- What went wrong: a 0.6.0 comparison of two versions' timings pointed at the version, but the order of the runs decided which was slowest.
- Why: the runs went in a fixed order, so machine state lined up with one version.
- Rule going forward: alternate which version runs first (A B B A), and log CPU during the runs.
- Status: promoted to PLAYBOOK

## 2026-11-02: A failure was called "flaky"

- What went wrong: the `0.3.4 sweep` test failure was deferred as "flaky, cause hypothesized". The user rejected that.
- Why: the failure was parked without being reproduced or traced to code.
- Rule going forward: keep every run's output, loop the test under the failing conditions until it reproduces, and trace the assertion to code before labeling the cause CONFIRMED.
- Status: promoted to PLAYBOOK
