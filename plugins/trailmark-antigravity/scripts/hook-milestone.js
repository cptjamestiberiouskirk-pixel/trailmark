#!/usr/bin/env node
// PostToolUse hook: log commits and PR merges, and remind Claude to checkpoint
// after likely milestones. A hook cannot make Claude write the handoff; it can
// only put a short reminder next to the tool result. Reminders are throttled
// per session and skipped when this session checkpointed in the last few
// minutes. Another session's checkpoint doesn't count: it didn't save this
// session's work.
//
// A commit is logged from the folder it ran in, which the launcher works out
// from the command text (lib/commands.js), starting from the folder the
// PreToolUse hook recorded (hook-commit-start.js), and reads from that
// folder's reflog (lib/gitfacts.js): `cd /e/other-clone && git commit` logs
// the commit made there, not the session folder's HEAD. A commit is logged
// once, whichever session or folder sees it again. One made outside the
// session's own folder is logged as COMMIT <sha> in="<folder>" <subject>, and
// this session's record keeps that folder, so the next checkpoint's Updated
// line shows its branch and HEAD. A commit whose folder can't be known is
// logged as COMMIT_UNRESOLVED why=<reason>, never as another folder's HEAD.
//
// Usage (from hooks.json, via trailmark.js --hook milestone): commit | pr-merge | subagent

'use strict';

const fs = require('fs');
const path = require('path');
const S = require('./lib/store');

// The note keeps only the gh pr merge part of the command, and of that only
// the flag names, the PR number or URL and short plain words: notes are read
// back to the model later, and a command may carry a token anywhere
// (GH_TOKEN=... gh pr merge 5, a --body with a key in it). Every value after
// a flag, every quoted string and anything that looks like a key is replaced.
function mergeText(command) {
  const m = /\bgh\s+pr\s+merge\b[^|;&\n]*/.exec(String(command || ''));
  const seg = (m ? m[0] : 'gh pr merge').replace(/"(?:[^"\\]|\\.)*"?|'[^']*'?/g, ' <text> ');
  const out = [];
  let takesValue = false;
  for (const t of seg.split(/\s+/).filter(Boolean)) {
    if (/^-{1,2}[A-Za-z][\w-]*=/.test(t)) { out.push(t.split('=')[0] + '=<value>'); takesValue = false; continue; }
    if (/^-{1,2}[A-Za-z][\w-]*$/.test(t)) { out.push(t); takesValue = !/^--?(squash|merge|rebase|auto|admin|delete-branch|disable-auto|d|s|m|r)$/.test(t); continue; }
    if (takesValue) { out.push('<value>'); takesValue = false; continue; }
    if (t === '<text>' || /^(gh|pr|merge|\d{1,7}|#\d{1,7})$/.test(t)) { out.push(t); continue; }
    if (/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(t)) { out.push(t); continue; }
    if (/^[\w./-]{1,40}$/.test(t) && !/\d/.test(t)) { out.push(t); continue; }
    out.push('<value>');
  }
  return S.oneLine(out.join(' '), 100);
}
const { readPayload, memoryDirOrExit, emit, guard } = require('./lib/hookio');
const { isMilestoneCommand, commitSites } = require('./lib/commands');
const { commitFacts, windowStart, windowMs } = require('./lib/gitfacts');

const BG_NOTE = 'A commit command was sent to the background; its commits are logged by a later sweep once it finishes.';
const HINTS = {
  commit: 'Commit landed.',
  // The next two are never a kind of their own: see hintKind.
  'commit-unlogged': 'No commit was logged for this command: trailmark could not fully check every repo it may have committed in.',
  'commit-bg-unread': 'A commit command was sent to the background; a later sweep may miss its commits, because trailmark could not work out or fully check every repo it may commit in. Name them in the handoff once it finishes.',
  'pr-merge': 'PR merge command finished.',
  subagent: 'Subagent results came back.',
};
// The only unresolved reasons whose folder a later sweep reads: a folder git
// timed out in joins the session's commit folders below, and one with too
// many commits is among commits.folders. The other reasons name no folder, or
// one that no sweep reads (it is gone, on the network, not a repo, git is
// kept out of it, or it is past the number of folders a command may have).
const SWEPT_LATER = new Set(['git-timeout', 'too-many-commits']);

function unresolvedLine(u) {
  return `COMMIT_UNRESOLVED why=${u.why}${u.dir ? ` in="${u.dir}"` : ''}`;
}

// The launcher's end-folder check (trailmark.js): where the command, as read here,
// ended, against where Claude Code says it ended. A diagnostic only.
function endCheckLine(raw) {
  if (!raw || typeof raw !== 'object') return '';
  const parsed = typeof raw.parsed === 'string' ? S.fieldText(raw.parsed) : '';
  const actual = typeof raw.actual === 'string' ? S.fieldText(raw.actual) : '';
  if (!parsed || !actual) return '';
  const tool = raw.tool === 'powershell' ? 'powershell' : 'bash';
  return `END_MISMATCH tool=${tool} parsed="${parsed}" actual="${actual}"${raw.atStart ? ' actual=start' : ''}${raw.atHome ? ' actual=home' : ''}`;
}

function failed(resp) {
  if (!resp || typeof resp !== 'object') return false;
  if (resp.interrupted) return true;
  if (typeof resp.exit_code === 'number' && resp.exit_code !== 0) return true;
  if (typeof resp.exitCode === 'number' && resp.exitCode !== 0) return true;
  return false;
}

// What Claude is told: the timeout note, the reminder when one is due, or both.
function tell(kind, background, slowText, hint) {
  const hintText = hint
    ? `[trailmark] ${kind === 'commit' && background ? BG_NOTE : HINTS[kind]} If this completes a milestone (deliverable produced or updated, decision landed, correction accepted, results that change the plan), run the ${S.CHECKPOINT_SKILL} skill before moving on. Skip it if nothing material changed. ${S.SKILL_RULE}`
    : '';
  emit({
    hookSpecificOutput: {
      hookEventName: 'PostToolUse',
      additionalContext: [slowText, hintText].filter(Boolean).join(' '),
    },
  });
}

guard(() => {
  const kind = process.argv[2];
  if (!HINTS[kind]) process.exit(0);
  const payload = readPayload();
  const command = (payload.tool_input && payload.tool_input.command) || '';

  // `if` in hooks.json pre-filters and the launcher checks first; check again
  // in case this script is started some other way.
  if (!isMilestoneCommand(kind, command)) process.exit(0);
  const { dir, cwd } = memoryDirOrExit(payload);
  const toolId = typeof payload.tool_use_id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(payload.tool_use_id) ? payload.tool_use_id : '';
  // Every way out of a commit run marks its PreToolUse record done, after
  // anything it logs: a commit sweep waits for a command until then. A
  // command sent to the background returns before it has run, so its record
  // stays open until its time is up.
  const background = !!(payload.tool_input && payload.tool_input.run_in_background === true);
  const leave = () => {
    if (kind === 'commit' && toolId && !background) {
      try { S.markCommitDone(dir, toolId); } catch (e) { if (e && e.code === 'ERR_ACCESS_DENIED') throw e; }
    }
    process.exit(0);
  };
  // PostToolUseFailure: Claude Code's event for a command that failed (a
  // non-zero exit, or interrupted). A commit it made before failing (git
  // commit && git push, the push failing) is still logged; no reminder.
  const afterFailure = payload.hook_event_name === 'PostToolUseFailure';
  if (kind !== 'subagent' && !afterFailure && failed(payload.tool_response)) leave();

  const session = S.cleanSession(payload.session_id);
  const cfg = S.loadConfig(dir);
  const now = Date.now();
  const handoff = path.join(dir, S.HANDOFF);

  // A folder this command adds to the session's commit folders is swept from
  // the command's window on, and counts as settled once a sweep has read it
  // past now (for a command sent to the background, past the time it may
  // still run): store.addCommitDirs. NaN when the window isn't known.
  let join = { from: NaN, settled: NaN };
  if (kind === 'commit') {
    let start = null;
    try { start = toolId ? S.readCommitStart(dir, toolId, session) : null; } catch (e) { if (e && e.code === 'ERR_ACCESS_DENIED') throw e; start = null; }
    // From the launcher's start, as its own commit lookup: this script starts
    // later, by as long as the launcher's git took (up to 5 s on a timeout).
    let procStart = performance.timeOrigin;
    try { const v = JSON.parse(process.env.JBMEM_GIT || '{}').procStart; if (Number.isFinite(v) && v > 0 && v <= now) procStart = v; } catch { /* this script's own start */ }
    const from = windowStart(now, payload.duration_ms, procStart, start ? start.at : undefined);
    join = { from, settled: background ? now + windowMs() : now };
  }
  const addDirs = (rec, dirs) => S.addCommitDirs(rec, dirs, join.from, join.settled);

  let commits = { entries: [], unresolved: [] };
  // The folders the command was checked in, outside the session's own repo,
  // join its commit folders, so a later sweep reads them.
  const addOthers = (rec) => {
    const others = (commits.folders || []).filter(f => !f.own).map(f => f.dir);
    if (others.length) addDirs(rec, others);
  };
  let endLine = '';
  if (kind === 'commit') {
    let raw = null;
    if (process.env.JBMEM_GIT) {
      try { raw = JSON.parse(process.env.JBMEM_GIT).commit; } catch { raw = null; }
    }
    endLine = endCheckLine(raw && raw.endCheck);
    if (!raw && process.env.JBMEM_LAUNCHED !== '1') {
      // Run directly, not through trailmark.js: collect the facts here, from the
      // PreToolUse record when there is one.
      const shell = String(payload.tool_name || '').toLowerCase() === 'powershell' ? 'powershell' : 'bash';
      const start = S.readCommitStart(dir, payload.tool_use_id, session);
      raw = commitFacts(commitSites(command, { shell, cwd: start ? start.cwd : cwd, startKnown: !!start }), start ? start.cwd : cwd,
        { durationMs: payload.duration_ms, homeCwd: start ? start.cwd : cwd, procStart: performance.timeOrigin, startAt: start ? start.at : undefined });
    }
    commits = S.checkCommitFacts(raw);
    // Nothing new in any folder the command committed in, no commit whose
    // folder is unknown, and nothing to report: no log line and no reminder.
    // A command sent to the background has usually not run yet: Claude is
    // told once (bgNoted, kept apart from recentBg, which marks a run that
    // logged) where its commits will be logged. The other folders it commits
    // in join this session's commit folders, so that sweep reads them.
    if (!commits.entries.length && !commits.unresolved.length && !endLine) {
      if (background && toolId && !afterFailure) {
        let first = false;
        try {
          S.updateState(dir, session, (state, rec) => {
            const noted = Array.isArray(state.bgNoted) ? state.bgNoted.filter(x => typeof x === 'string').slice(-50) : [];
            if (!noted.includes(toolId)) { state.bgNoted = noted.concat(toolId); first = true; }
            if (rec) addOthers(rec);
          });
        } catch (e) { if (e && e.code === 'ERR_ACCESS_DENIED') throw e; }
        if (first) emit({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: `[trailmark] ${BG_NOTE}` } });
      }
      leave();
    }
  }

  // Already logged: see store.knownCommits.
  const loggedSet = (state) => S.knownCommits(dir, state);
  const isLogged = (known, sha) => known.some(k => sha.startsWith(k));

  // One read-modify-write of the shared state under the lock: the check that
  // a commit wasn't logged already, the log lines, and the reminder throttle.
  // If another command holds the lock for more than 2 s, the log lines are
  // still written (checked against the log itself) and the reminder is
  // skipped: a hook that stalls the session is worse than either.
  let hint = false;
  let landed = false;
  const done = new Set();
  let unresolvedDone = false;
  let mergeDone = false;
  // Folders git timed out in: the commit there isn't logged yet. They join
  // this session's commit folders, so the next sweep reads them, and Claude
  // is told so even when no reminder is due.
  const slow = commits.unresolved.filter(u => u.why === 'git-timeout');
  let slowNote = false;
  // A command matching two of the `if` patterns runs this hook twice, at the
  // same time. One run logs the command, whether or not it can update the
  // state file: store.claimCommits says which. The other leaves the
  // unresolved lines to it, and logs only a commit the first didn't find.
  let claim = null;
  const logNew = (state, seen) => {
    let known = loggedSet(state);
    if (toolId && !claim && (commits.entries.length || commits.unresolved.length)) {
      claim = S.claimCommits(dir, toolId, commits.entries.map(e => e.sha).filter(sha => !isLogged(known, sha)), seen);
      if (claim.logged) unresolvedDone = true;
      // What the first run has logged by now; its own list too, since the log
      // may be turned off (.jbmem.json notes).
      if (!claim.first) known = loggedSet(state).concat(claim.logged && claim.shas ? claim.shas : []);
    }
    const fresh = [];
    for (const e of commits.entries) {
      if (done.has(e.sha) || isLogged(known, e.sha)) continue;
      S.note(dir, S.commitLine(e), session);
      done.add(e.sha);
      known.push(e.sha);
      fresh.push(e);
    }
    if (!unresolvedDone) {
      for (const u of commits.unresolved) S.note(dir, unresolvedLine(u), session);
      unresolvedDone = true;
      slowNote = slow.length > 0;
    }
    if (claim) claim.finish();
    // Whether this command logged a commit, in this run or in the first.
    // commits.entries can't tell: it also holds commits an earlier call
    // logged, when they are inside this command's time window.
    landed = done.size > 0 || !!(claim && claim.shas && claim.shas.some(sha => isLogged(known, sha)));
    return fresh;
  };
  try {
    hint = S.updateState(dir, session, (state, rec) => {
      if (kind === 'commit') {
        const tools = Array.isArray(state.recentTools) ? state.recentTools.filter(x => typeof x === 'string').slice(-50) : [];
        // A command sent to the background is kept apart (recentBg): the
        // sweep counts recentTools as finished, and this one isn't.
        const bgs = Array.isArray(state.recentBg) ? state.recentBg.filter(x => typeof x === 'string').slice(-50) : [];
        const again = toolId && (tools.includes(toolId) || bgs.includes(toolId));
        if (again) { /* in one of the lists already */ }
        else if (toolId && background) state.recentBg = bgs.concat(toolId);
        else if (toolId) state.recentTools = tools.concat(toolId);
        if (endLine && !again) S.note(dir, endLine, session);
        const fresh = logNew(state, !!again);
        // With them, the commits of a first run that couldn't update the state.
        const first = !again && claim && claim.shas ? claim.shas : [];
        const own = commits.entries.filter(e => done.has(e.sha) || first.includes(e.sha));
        if (own.length) {
          S.rememberCommits(state, own.map(e => e.sha));
          const last = own[own.length - 1];
          state.lastCommit = last.short; // what 0.3.2 reads, kept for a downgrade
          if (rec) {
            rec.commitDir = last.folder.dir;
            rec.commitAt = now;
            // Every folder this session committed in, for the commit sweep.
            addDirs(rec, own.map(e => e.folder.dir));
          }
        }
        if (rec && slow.length) addDirs(rec, slow.map(u => u.folder).filter(Boolean));
        // A command sent to the background may still commit in its other
        // folders, the ones it hasn't committed in yet among them.
        if (rec && background) addOthers(rec);
        if (!fresh.length && !commits.unresolved.length) return false; // nothing new was committed
        // An earlier run logged this command, and whether it logged a commit
        // can't be known: that run gave the reminder.
        if (!landed && claim && claim.logged && !claim.shas) return false;
      } else if (kind === 'pr-merge') {
        S.note(dir, `PR_MERGE ${mergeText(command)}`, session);
        mergeDone = true;
      }
      if (afterFailure) return false; // no reminder, so none is counted
      const lastWrite = rec ? rec.lastWrite : (S.plainExists(handoff) ? S.plainStat(handoff).mtimeMs : 0);
      const fresh = lastWrite && now - lastWrite < cfg.hints.freshCheckpointMinutes * 60000;
      const lastHint = rec ? rec.lastHintAt : state.lastHintAt;
      const recent = lastHint && now - lastHint < cfg.hints.minMinutesBetween * 60000;
      if (fresh || recent) return false;
      if (rec) rec.lastHintAt = now; else state.lastHintAt = now;
      return true;
    });
  } catch (e) {
    if (e && e.code === 'ERR_ACCESS_DENIED') throw e;
    try {
      if (kind === 'commit') {
        let st = {};
        try { st = S.readState(dir); } catch { st = {}; }
        logNew(st, [st.recentTools, st.recentBg].some(l => Array.isArray(l) && l.includes(toolId)));
      } else if (kind === 'pr-merge' && !mergeDone) {
        S.note(dir, `PR_MERGE ${mergeText(command)}`, session);
      }
    } catch (e2) { if (e2 && e2.code === 'ERR_ACCESS_DENIED') throw e2; }
    // Git timed out and the folder couldn't join the session's commit
    // folders: Claude is told, without the promise of a sweep. No cause is
    // named: a busy lock is the usual one, and JBMEM_LOCKED also means a
    // lock file that can't be made (store.js withLock).
    if (slowNote && !afterFailure) {
      emit({
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext: `[trailmark] A commit was not logged: git was too slow (it timed out) in ${slow.length === 1 ? 'one folder' : `${slow.length} folders`}, and trailmark's state file couldn't be updated, so a later sweep may miss it. Name the commit in the handoff at the next checkpoint.`,
        },
      });
    }
    leave();
  }
  const slowText = slowNote
    ? `[trailmark] A commit was not logged yet: git was too slow (it timed out) in ${slow.length === 1 ? 'one folder' : `${slow.length} folders`}. The next commit sweep logs it, at a checkpoint or the next session start.`
    : '';
  if (afterFailure || (!hint && !slowText)) leave();
  // "Commit landed." is said only of a command that logged a commit: one that
  // couldn't be checked may not have committed, or not have run at all. A
  // sweep is promised only when it reads every folder the command names.
  let hintKind = kind;
  if (background && commits.unresolved.some(u => !SWEPT_LATER.has(u.why))) hintKind = 'commit-bg-unread';
  else if (kind === 'commit' && !background && !landed) hintKind = 'commit-unlogged';
  tell(hintKind, background, slowText, hint);
  leave();
});
