#!/usr/bin/env node
// PreInvocation (and UserPromptSubmit) hook:
// 1. Drains any queued milestone reminders saved in the repo's memory folder by
//    PostToolUse (since Antigravity's PostToolUse cannot inject context).
// 2. When the user's latest prompt says they are about to reboot, restart,
//    shut down or close this chat, asks the agent to run the checkpoint skill
//    before the turn ends (once per distinct user input, tracked by SHA-256
//    hash in the memory folder so raw prompt text is never written to disk).
// 3. The context watch (lib/agywatch.js), from the numbers the launcher read
//    in the transcript (JBMEM_GIT context): asks for a checkpoint at each
//    step before Antigravity compacts the conversation, and after a
//    compaction hands the handoff back once, with the commits since it
//    (JBMEM_GIT since). Its state is this session's rec.agyWatch, changed
//    under the lock.
//
// Normally started by trailmark.js under the sandbox.

'use strict';

const S = require('./lib/store');
const W = require('./lib/agywatch');
const { WORDS } = require('./lib/pausewords');
const { readPayload, memoryDirOrExit, emit, guard } = require('./lib/hookio');

function gitFactsEnv() {
  try {
    const o = JSON.parse(process.env.JBMEM_GIT || '{}');
    return o && typeof o === 'object' ? o : {};
  } catch { return {}; }
}

// The launcher's matched word, checked against the same fixed list.
function pauseFact() {
  const p = gitFactsEnv().pause;
  return p && typeof p === 'object' && typeof p.word === 'string' && WORDS.includes(p.word) ? p.word : '';
}

function inputHashFact() {
  const p = gitFactsEnv().pause;
  return p && typeof p === 'object' && typeof p.inputHash === 'string' && /^[0-9a-f]{64}$/.test(p.inputHash) ? p.inputHash : '';
}

const k = n => `${Math.round(n / 1000)}k`;

// Whether to ask. Pure, for the tests.
function decide(rec, cfg, now) {
  if (!cfg.pauseWatch.on) return false;
  const last = rec && Number.isFinite(rec.lastWrite) ? rec.lastWrite : 0;
  return !(last > 0 && now - last >= 0 && now - last < cfg.hints.freshCheckpointMinutes * 60000);
}

// The context watch's text for this call, decided under the state lock.
// `later` is the text that follows it in the output; `build(spare, beside)`
// makes the handoff handed back after a compaction, leaving `spare` characters
// for the rest, which is `beside`. It is built before the state is saved: a build that throws leaves
// the compaction unrecorded, so the next model call hands the handoff back.
function contextStep(dir, session, ctx, cfg, now, later, build) {
  return S.updateState(dir, session, (state, rec) => {
    const d = W.decide(rec.agyWatch, rec, ctx, cfg, now);
    let askText = '';
    if (d.ask) {
      const again = d.ask.repeat ? ' This conversation has not written the handoff since the first request.' : '';
      askText = `[trailmark] This conversation's context is about ${k(ctx.tokens)} tokens, and Antigravity compacts it at about ${k(d.point)}.${again} Run the ${S.CHECKPOINT_SKILL} skill now, so this conversation's decisions and next steps are in the handoff before the compaction summarizes them. A step that is about to finish may finish first, but start no long operation before the checkpoint. ${S.SKILL_RULE}`;
    }
    let inj = '';
    if (d.reinject) {
      const after = [askText, ...later].filter(Boolean);
      inj = build(after.reduce((n, s) => n + s.length + 2, 0), after.join('\n'));
    }
    rec.agyWatch = d.w;
    if (d.ask) rec.lastHintAt = now;
    return { point: d.point, askText, inj };
  });
}

function main() {
  const payload = readPayload();
  const ev = payload.hook_event_name;
  if (ev !== 'UserPromptSubmit' && ev !== 'PreInvocation') return;
  if (payload.agent_id || payload.agent_type) return;
  const session = S.cleanSession(payload.session_id);
  if (!session) return;
  const envFacts = gitFactsEnv();
  const word = pauseFact();
  const wantDrain = envFacts.drain === true;
  const ctx = W.checkContext(envFacts.context);
  if (!word && !wantDrain && !ctx) return;
  const { dir } = memoryDirOrExit(payload);
  // The reminders and the pause note come after the context watch's text in
  // the output, but are made first, so the handoff handed back after a
  // compaction leaves room for them under the host's cap.
  const later = [];
  if (wantDrain) {
    try {
      const queued = S.drainReminders(dir, session);
      for (const q of queued) later.push(q);
    } catch (e) {
      if (e && e.code === 'ERR_ACCESS_DENIED') throw e;
    }
  }
  if (word) {
    const cfg = S.loadConfig(dir);
    if (decide(S.sessionRecord(dir, session), cfg, Date.now())) {
      const hash = inputHashFact();
      let claimed = true;
      if (hash) {
        try { claimed = S.claimPreInvocationInput(dir, session, hash); } catch (e) {
          if (e && e.code === 'ERR_ACCESS_DENIED') throw e;
          claimed = false;
        }
      }
      if (claimed) {
        later.push(`[trailmark] The user's prompt may say they are about to reboot, restart, shut down or close this chat (it matched "${word}"). If it does, run the ${S.CHECKPOINT_SKILL} skill before this turn ends, after any short step they asked for first, so the handoff holds this chat's state when the next chat starts. If the word is about something else, such as restarting a server or starting a task over, ignore this note. ${S.SKILL_RULE}`);
      }
    }
  }
  const parts = [];
  const notes = [];
  if (ctx) {
    const now = Date.now();
    let out = null;
    try {
      const cfg = S.loadConfig(dir).contextWatch;
      const worktree = typeof payload.cwd === 'string' ? payload.cwd : '';
      out = contextStep(dir, session, ctx, cfg, now, later,
        (spare, beside) => S.buildInjection(dir, { source: 'compact', session, worktree, since: envFacts.since, spare, beside }).text);
    } catch (e) {
      if (e && e.code === 'ERR_ACCESS_DENIED') throw e;
      out = null; // busy or unreadable state: nothing asked, nothing counted
    }
    if (out && out.inj) {
      parts.push(out.inj);
      notes.push('[trailmark] A compaction ran: the handoff and the commits since it were given to the agent again.');
    }
    if (out && out.askText) {
      parts.push(out.askText);
      notes.push(`[trailmark] Context about ${k(ctx.tokens)} tokens, compaction near ${k(out.point)}: asked the agent to checkpoint first.`);
    }
  }
  parts.push(...later);
  if (!parts.length) return;
  emit({
    ...(notes.length ? { systemMessage: notes.join('\n') } : {}),
    hookSpecificOutput: {
      hookEventName: ev,
      additionalContext: parts.join('\n\n'),
    },
  });
}

if (require.main === module) guard(main);

module.exports = { decide, pauseFact, inputHashFact, contextStep };
