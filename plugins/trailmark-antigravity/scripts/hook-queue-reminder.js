#!/usr/bin/env node
// Sandboxed helper invoked by trailmark.js after PostToolUse milestone hook
// emits a reminder. Antigravity's PostToolUse cannot inject context, so the
// reminder is queued inside the repo's memory folder (.jbmem-state.json) and
// drained on the next PreInvocation.

'use strict';

const S = require('./lib/store');
const { readPayload, memoryDirOrExit, guard } = require('./lib/hookio');

guard(() => {
  const payload = readPayload();
  const session = S.cleanSession(payload.session_id);
  if (!session) process.exit(0);
  let reminder = '';
  try {
    const o = JSON.parse(process.env.JBMEM_GIT || '{}');
    if (o && typeof o.reminder === 'string') reminder = o.reminder.trim();
  } catch { reminder = ''; }
  if (!reminder) process.exit(0);
  const { dir } = memoryDirOrExit(payload);
  try {
    S.queueReminder(dir, session, reminder);
  } catch (e) {
    if (e && e.code === 'ERR_ACCESS_DENIED') throw e;
  }
});
