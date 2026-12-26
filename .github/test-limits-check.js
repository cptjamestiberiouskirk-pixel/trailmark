// Checks that the test steps' limits end each kind of hang they are for, on
// the Node version and system it runs on (RS-T-hang75, dev/release-state.md).
// For each case it runs .github/run-tests.sh, the command the test steps run,
// in its enforce mode, on .github/test-limits-fixture.js with a limit of 3 s,
// and reads the TAP output and the annotations: a hung case must end, fail
// and name the case. Each run has a guard of 25 s, and the whole check a
// budget of 160 s (no case starts after 135 s), so that a limit that can't
// fire fails the check, and the check still prints its result and stops what
// the cases left within its step's limit of 3 min. On Node 22 run-tests.sh
// leaves --test-timeout out and the preload gives each test() call the limit
// (see there): the async case checks that, with the TAP's location line of
// its first test (run from a folder whose name holds parentheses), and the
// longfile case checks that a file whose tests together run past the limit
// still passes, which --test-timeout on Node 22 would fail. Its step fails
// the job when a case does not give what it must (RS-T-hang75-enforce). It
// runs from the repository's root (from a folder missing either the fixture
// or run-tests.sh it exits 2 and makes nothing), needs bash on PATH, and
// stops the processes the cases leave.
// It also checks the count of each file's tests (Q290, dev/release-state.md):
// a run that lost results must fail and give both counts, one that lost none
// must pass, and stdout must hold nothing back for the exit to lose.
// Usage: node .github/test-limits-check.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const LIMIT_MS = 3000;
const GUARD_MS = 25000;
const BUDGET_MS = 160000;
const stopLine = /^::error title=calls stopped by the per-test limit \(1\)::/m;
// The cases name the fixture and run-tests.sh by paths from the repository's
// root. Started from a folder that lacks either file, the check says so and
// exits 2, before it makes its temp folder; the fixture is read before that
// folder too, so nothing is left when either step fails (RS-T-limitscwd,
// dev/release-state.md).
const FIXTURE = '.github/test-limits-fixture.js';
for (const f of [FIXTURE, '.github/run-tests.sh']) {
  if (!fs.existsSync(f)) { console.log(`run it from the repository's root: ${f} is not in ${process.cwd()}`); process.exit(2); }
}
// The fixture's line and column of the async case's first test() call, which
// its TAP location line must name (line 0 when the call is not found, which
// no location matches). The async case runs a copy of the fixture from a
// folder whose name holds parentheses, and the location must keep that
// folder's name.
const fixture = fs.readFileSync(FIXTURE, 'utf8').split('\n');
const asyncLine = fixture.findIndex(l => l.includes("test('case async', hang)")) + 1;
const asyncCol = asyncLine ? fixture[asyncLine - 1].indexOf('test(') + 1 : 0;
const asyncAt = new RegExp(`^not ok \\d+ - case async\\n(?:  .*\\n)*?  location: '[^']*limits \\(x\\)[\\\\/]+test-limits-fixture\\.js:${asyncLine}:${asyncCol}'$`, 'm');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trailmark-limits-'));
const parenCopy = path.join(dir, 'limits (x)', 'test-limits-fixture.js');

// What each case must give: the run's exit status, patterns the TAP output
// must match (holds) and patterns the annotations must match (says).
const cases = [
  { name: 'pass', status: 0, holds: [/^ok \d+ - case pass$/m, /^# fail 0$/m], says: [] },
  { name: 'own', status: 0, holds: [/^ok \d+ - case own$/m, /^# fail 0$/m], says: [] },
  { name: 'async', file: parenCopy, status: 1, holds: [/^not ok \d+ - case async$/m, /^not ok \d+ - case async with options$/m, /^not ok \d+ - case async with timeout Infinity$/m, /test timed out after 3000ms/, asyncAt], says: [] },
  { name: 'longfile', status: 0, holds: [/^ok \d+ - case longfile 3$/m, /^# fail 0$/m, /^# cancelled 0$/m], says: [] },
  { name: 'readonly', status: 0, holds: [/^ok \d+ - case readonly$/m, /^ok \d+ - after the case$/m, /^# fail 0$/m], says: [] },
  { name: 'stacktrace', status: 0, holds: [/^ok \d+ - case stacktrace getter$/m, /^ok \d+ - case stacktrace refused$/m, /^ok \d+ - case stacktrace deleted$/m, /^ok \d+ - case stacktrace inherited$/m, /^ok \d+ - case stacktrace$/m, /^ok \d+ - after the case$/m, /^# fail 0$/m], says: [] },
  { name: 'spawnsync', status: 1, holds: [/^not ok \d+ - case spawnsync$/m, /spawnSync .*test-limits-fixture\.js stubborn was stopped by the test limit of 3000 ms .* at [^']*test-limits-fixture\.js:\d+/], says: [stopLine] },
  { name: 'orphan', status: 1, holds: [/^not ok \d+ - case orphan$/m, /execFileSync .*test-limits-fixture\.js orphan was stopped by the test limit of 3000 ms .* at [^']*test-limits-fixture\.js:\d+/], says: [stopLine] },
  { name: 'swallowed', status: 1, holds: [/^ok \d+ - case swallowed$/m, /2 call\(s\) stopped by the test limit; this file fails/], says: [/^::error title=calls stopped by the per-test limit \(2\)::execFileSync .*orphan a.nb.rc.u2028d.u2029e was stopped/m] },
  // The cases of the count check (.github/test-counts.js, Q290). The fixture
  // makes a test before the case and one after it.
  { name: 'results', status: 0, holds: [/^ok \d+ - case results$/m, /^ok \d+ - case results 300$/m, /^ok \d+ - after the case$/m, /^# tests 303$/m, /^# fail 0$/m], says: [/^test counts: .*test-limits-fixture\.js: 303 made, 303 reported$/m] },
  { name: 'shapes', status: 0, holds: [/^ok \d+ - after the case$/m, /^# fail 0$/m], says: [/^test counts: .*test-limits-fixture\.js: 12 made, 12 reported$/m] },
  { name: 'lost', status: 1, holds: [/^ok \d+ - before the case$/m, /^# fail 0$/m], says: [/^::error title=test counts differ or are missing \(1\)::.*test-limits-fixture\.js: 7 tests made, only [1-6] reported$/m] },
  { name: 'describe', status: 1, holds: [/^# fail 0$/m], says: [/^::error title=test counts differ .*test-limits-fixture\.js: calls describe\(\), which this check can't count/m] },
  { name: 'exits', status: 1, holds: [/^# fail 0$/m], says: [/^::error title=test counts differ .*test-limits-fixture\.js: 4 tests made, only 0 reported$/m] },
  // The fixture's general test runs in these two as well.
  { name: 'describeskip', status: 1, holds: [/^# fail 0$/m], says: [/^::error title=test counts differ .*test-limits-fixture\.js: calls describe\.skip\(\), which this check can't count/m] },
  // Two files in one run, the fixture and its copy, whose processes end with
  // the same pid: each must keep its own count.
  { name: 'samepid', files: [FIXTURE, parenCopy], status: 0, holds: [/^# tests 6$/m, /^# fail 0$/m], says: [/^test counts: \.github\/test-limits-fixture\.js: 3 made, 3 reported$/m, /^test counts: .*limits \(x\).*test-limits-fixture\.js: 3 made, 3 reported$/m] },
];
// Where Node has no test.expectFailure the case is left out, and a line says so.
if (typeof require('node:test').expectFailure === 'function') {
  cases.push({ name: 'expectfailure', status: 0, holds: [/^ok \d+ - case test\.expectFailure/m, /^ok \d+ - after the case$/m, /^# fail 0$/m], says: [/^test counts: .*test-limits-fixture\.js: 4 made, 4 reported$/m] });
} else console.log('left out: expectfailure (this Node has no test.expectFailure)');

// compare() of .github/test-counts.js on lists written here: [name, files,
// records, results, the problems it must give]. The real runs above reach the
// other answers.
const { compare } = require('./test-counts.js');
const made = (file, tests) => ({ file, tests, refused: '' });
const got = (file, n) => Array.from({ length: n }, (_, i) => ({ name: `t${i}`, file }));
const end = { done: true };
const compares = [
  ['equal', ['a.js', 'b.js'], [made('a.js', 2), made('b.js', 1)], [...got('a.js', 2), ...got('b.js', 1), end], []],
  ['a file\'s own failure line is no test', ['a.js'], [made('a.js', 1)], [...got('a.js', 1), { name: 'a.js', file: 'a.js' }, end], []],
  ['one file short', ['a.js', 'b.js'], [made('a.js', 2), made('b.js', 3)], [...got('a.js', 2), ...got('b.js', 1), end], [/^b\.js: 3 tests made, only 1 reported$/]],
  ['one short, one over', ['a.js', 'b.js'], [made('a.js', 2), made('b.js', 2)], [...got('a.js', 3), ...got('b.js', 1), end], [/^a\.js: 2 tests made, but 3 reported$/, /^b\.js: 2 tests made, only 1 reported$/]],
  ['no count left', ['a.js', 'b.js'], [made('a.js', 2)], [...got('a.js', 2), ...got('b.js', 4), end], [/^b\.js: left no count of its tests .*, 4 reported$/]],
  ['no test counted', ['a.js'], [made('a.js', 0)], [...got('a.js', 4), end], [/^a\.js: made no test this check can count, 4 reported$/]],
  ['no end line', ['a.js'], [made('a.js', 1)], got('a.js', 1), [/has no end line/]],
  ['no test file', [], [], [end], [/^no test file was given$/]],
  ['made through a helper', ['a.js'], [made('a.js', 3)], [...got('a.js', 1), ...got('helper.js', 2), end], []],
  ['made through a helper, one lost', ['a.js'], [made('a.js', 4)], [...got('a.js', 1), ...got('helper.js', 2), end], [/^a\.js: 4 tests made, only 1 reported \(2 more/]],
];

const start = Date.now();
let bad = 0;
let ran = 0;
const left = [];
try {
  const v = spawnSync('bash', ['--version'], { encoding: 'utf8' });
  console.log(`node ${process.version}, ${(v.stdout || String(v.error)).split('\n')[0]}`);
  for (const [name, files, records, results, want] of compares) {
    ran++;
    const { problems } = compare(files, records, results);
    const good = problems.length === want.length && want.every((w, i) => w.test(problems[i]));
    if (!good) bad++;
    console.log(`${good ? 'ok  ' : 'FAIL'} counts, ${name}${good ? '' : `: gave ${JSON.stringify(problems)}`}`);
  }
  fs.mkdirSync(path.dirname(parenCopy));
  fs.copyFileSync(FIXTURE, parenCopy);
  for (const c of cases) {
    ran++;
    if (Date.now() - start > BUDGET_MS - GUARD_MS) { bad++; console.log(`FAIL ${c.name}: not run, the check's ${BUDGET_MS / 1000} s budget is spent`); continue; }
    const pids = path.join(dir, `${c.name}.pids`);
    const tap = path.join(dir, `${c.name}.tap`);
    fs.writeFileSync(pids, '');
    const t0 = Date.now();
    const r = spawnSync('bash', ['.github/run-tests.sh', tap, ...(c.files || [c.file || FIXTURE])], {
      encoding: 'utf8', timeout: GUARD_MS, killSignal: 'SIGKILL', windowsHide: true,
      env: { ...process.env, LIMITS_CASE: c.name, LIMITS_PIDS: pids, TRAILMARK_TEST_LIMIT_MS: String(LIMIT_MS), TRAILMARK_TEST_LIMITS: 'enforce' },
    });
    const ms = Date.now() - t0;
    let out = '';
    try { out = fs.readFileSync(tap, 'utf8'); } catch { /* no TAP: the reason below says so */ }
    const misses = c.holds.filter(p => !p.test(out)).map(String);
    const unsaid = c.says.filter(p => !p.test(r.stdout || '')).map(String);
    const why = r.error ? `guard stopped it (${r.error.code})` : r.status !== c.status ? `exit ${r.status}, expected ${c.status}`
      : misses.length ? `output lacks ${misses.join(', ')}` : unsaid.length ? `annotations lack ${unsaid.join(', ')}` : '';
    console.log(`${why ? 'FAIL' : 'ok  '} ${c.name}: exit ${r.status} after ${ms} ms${why ? `: ${why}` : ''}`);
    if (why) {
      bad++;
      const said = (r.stdout || '').split(/\r?\n/).filter(l => /^(::error|test counts:)/.test(l)).slice(0, 10).map(l => l.replace(/^::error /, 'error: '));
      const seen = out.split(/\r?\n/).filter(l => /^\s*(not ok|ok) |^# |error:/.test(l)).slice(0, 20);
      console.log([...said, ...seen].map(l => `     ${l.slice(0, 300)}`).join('\n'));
    }
    left.push(...fs.readFileSync(pids, 'utf8').split('\n').filter(Boolean).map(Number));
  }
} finally {
  // Stop what the cases left (the orphans), then remove the temp folder,
  // trying again for a few seconds while Windows lets go of the files.
  let stopped = 0;
  for (const pid of left) { try { process.kill(pid, 'SIGKILL'); stopped++; } catch { /* already gone */ } }
  let removed = false;
  for (let i = 0; i < 20 && !removed; i++) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* tried again below */ }
    removed = !fs.existsSync(dir);
    if (!removed) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
  }
  console.log(`processes the cases started: ${left.length}, kill signals delivered now: ${stopped}; temp folder removed ${removed}${removed ? '' : ` (${dir})`}`);
}
console.log(`${ran - bad} of ${ran} cases as expected`);
// Not process.exit(), which drops what a pipe on Linux or macOS hasn't taken yet.
process.exitCode = bad ? 1 : 0;
