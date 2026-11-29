#!/usr/bin/env node
// PreInvocation (and UserPromptSubmit) hook:
// 1. Drains any queued milestone reminders saved in the repo's memory folder by
//    PostToolUse (since Antigravity's PostToolUse cannot inject context).
// 2. When the user's latest prompt says they are about to reboot, restart,
//    shut down or close this chat, asks the agent to run the checkpoint skill
//    before the turn ends (once per distinct user input, tracked by SHA-256
//    hash in the memory folder so raw prompt text is never written to disk).
//
// Normally started by trailmark.js under the sandbox.

'use strict';

const S = require('./lib/store');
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

// Whether to ask. Pure, for the tests.
function decide(rec, cfg, now) {
  if (!cfg.pauseWatch.on) return false;
  const last = rec && Number.isFinite(rec.lastWrite) ? rec.lastWrite : 0;
  return !(last > 0 && now - last >= 0 && now - last < cfg.hints.freshCheckpointMinutes * 60000);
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
  if (!word && !wantDrain) return;
  const { dir } = memoryDirOrExit(payload);
  const parts = [];
  if (wantDrain) {
    try {
      const queued = S.drainReminders(dir, session);
      for (const q of queued) parts.push(q);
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
        parts.push(`[trailmark] The user's prompt may say they are about to reboot, restart, shut down or close this chat (it matched "${word}"). If it does, run the ${S.CHECKPOINT_SKILL} skill before this turn ends, after any short step they asked for first, so the handoff holds this chat's state when the next chat starts. If the word is about something else, such as restarting a server or starting a task over, ignore this note. ${S.SKILL_RULE}`);
      }
    }
  }
  if (!parts.length) return;
  emit({
    hookSpecificOutput: {
      hookEventName: ev,
      additionalContext: parts.join('\n\n'),
    },
  });
}

if (require.main === module) guard(main);

module.exports = { decide, pauseFact, inputHashFact };
