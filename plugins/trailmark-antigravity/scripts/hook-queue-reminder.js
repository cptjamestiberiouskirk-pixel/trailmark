#!/usr/bin/env node
// Sandboxed helper invoked by trailmark.js after the PostToolUse milestone
// hook. Antigravity's PostToolUse cannot inject context, so the launcher
// turns the milestone note into reminder codes, and this queues them inside
// the repo's memory folder (.jbmem-state.json) for the next PreInvocation.
// Only codes are queued, never text (store.js reminderText).

'use strict';

const S = require('./lib/store');
const { readPayload, memoryDirOrExit, guard } = require('./lib/hookio');

guard(() => {
  const payload = readPayload();
  const session = S.cleanSession(payload.session_id);
  if (!session) process.exit(0);
  let codes = [];
  try {
    const o = JSON.parse(process.env.JBMEM_GIT || '{}');
    if (o && Array.isArray(o.reminders)) codes = o.reminders.filter(c => S.reminderText(c)).slice(0, S.REMINDER_MAX);
  } catch { codes = []; }
  if (!codes.length) process.exit(0);
  const { dir } = memoryDirOrExit(payload);
  for (const code of codes) {
    try {
      S.queueReminder(dir, session, code);
    } catch (e) {
      if (e && e.code === 'ERR_ACCESS_DENIED') throw e;
    }
  }
});
