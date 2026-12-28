'use strict';
// dev/review-evals/run.js takes its fixed facts from dev/review-gate.js, and
// review-evals.yml, which runs it, does not run for a pull request. A name that
// review-gate.js no longer exports comes in as undefined and fails only where run.js
// uses it. tests.yml runs this file on each system and Node version in a step that
// can fail the job; the step for dev/review-gate.test.js, which loads both files too,
// only reports (RS-G-devtestsci in dev/release-state.md).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const RUN = path.join(__dirname, 'review-evals', 'run.js');
const GATE = require.resolve('./review-gate.js');

test('run.js loads with review-gate.js, and each name it takes from there is exported (RS-G-evalsload)', () => {
  const gate = require(GATE);
  const taken = [];
  // Stands in for review-gate.js while run.js loads: a name it does not export stops the load.
  require.cache[GATE].exports = new Proxy(gate, {
    get(target, name) {
      assert.ok(Object.hasOwn(target, name), `run.js takes ${String(name)} from review-gate.js, which does not export it`);
      taken.push(name);
      return target[name];
    },
  });
  let run;
  try { run = require(RUN); } finally { require.cache[GATE].exports = gate; }
  assert.ok(taken.length > 0, 'run.js loaded dev/review-gate.js, and not another file');
  // The functions work together: run.js's own export gives the facts of a text with a known message and a made-up token.
  const text = Buffer.from('Invalid API key ghp_MADEUPTOKEN\n');
  assert.equal(run.output('stderr', text.length, (at, length) => text.subarray(at, at + length)), 'stderr 32 bytes (Invalid API key)');
  assert.equal(run.output, gate.output);
});
test('run.js starts as the workflow starts it, and stops at the first setting it misses (RS-G-evalsload)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-load-'));
  try {
    const env = { ...process.env };
    for (const k of ['CLAUDE_BIN', 'MODEL_REGRESSION', 'TOOLS', 'READ_TOOLS', 'DENY_TOOLS', 'NODE_TEST_CONTEXT']) delete env[k];
    const r = spawnSync(process.execPath, [RUN, path.join(__dirname, 'review-evals', 'cases.json'), path.join(dir, 'evals')], { env, encoding: 'utf8', timeout: 20000 });
    assert.deepEqual([r.status, r.stdout, r.stderr], [2, '', 'CLAUDE_BIN is not set\n']);
    assert.deepEqual(fs.readdirSync(dir), [], 'nothing is made before the settings are checked');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
