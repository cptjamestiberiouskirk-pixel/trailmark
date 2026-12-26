// Compares how many tests each test file made with how many reported, so a
// result lost on the way fails the step (Q290, dev/release-state.md). Node's
// own counts can't show a loss: node --test counts only what reached it.
// .github/run-tests.sh uses this file twice in its enforce mode:
//   as a second reporter of node --test, next to tap: it writes one JSON line
//     for each top-level result that reached node --test, and a last line
//     {"done":true} when the run ended;
//   as a script after the run: node .github/test-counts.js <folder> <test
//     file>... reads those lines (results.jsonl in the folder) and the record
//     each test file's process left there (<pid>-<12 hex digits>.json,
//     written by .github/test-limits.js), prints both counts for each file,
//     and exits 1 when they differ or when either is missing.
// No expected number is written down anywhere: it is the number of test()
// calls the file's own process made, so tests made in a loop count one by
// one, and skipped tests and tests ended by the limit count too (both report
// a result). Subtests (t.test) are not counted by themselves: node reports
// them before the test that holds them, so a run cut off at its end loses
// that test as well. A file that calls describe() or suite() is refused, as
// is one that made no test the preload saw (it imports node:test, say). A
// test() called inside a running test is a subtest that the preload counts
// as a test, so such a file fails here; use t.test there.
'use strict';
const fs = require('fs');
const path = require('path');

// One spelling for each file: links resolved, and on Windows the long name.
const real = f => { try { return fs.realpathSync.native(f); } catch { return path.resolve(f); } };

async function* reporter(source) {
  for await (const { type, data } of source) {
    if ((type === 'test:pass' || type === 'test:fail') && data.nesting === 0) {
      yield `${JSON.stringify({ name: data.name, file: data.file })}\n`;
    }
  }
  yield '{"done":true}\n';
}

// files: the test files of the run. records: [{ file, tests, refused }], one
// for each test file process that ended by itself. results: the parsed lines
// of results.jsonl. Gives the line to print for each file and the problems.
function compare(files, records, results) {
  const lines = [];
  const problems = [];
  const list = new Map([...new Set(files)].map(f => [real(f), { name: f, made: null, reported: 0 }]));
  if (!list.size) problems.push('no test file was given');
  if (!results.some(r => r.done)) problems.push('the list of reported tests has no end line, so node --test did not finish it');
  for (const r of records) {
    const f = list.get(real(r.file));
    if (!f) { problems.push(`${r.file}: left a count, but is not in the list of test files`); continue; }
    if (f.made !== null) problems.push(`${f.name}: left more than one count`);
    if (r.refused) problems.push(`${f.name}: calls ${r.refused}(), which this check can't count`);
    f.made = r.tests;
  }
  // A result whose place is in none of the test files: a test made through a
  // helper file, or one whose calling line the preload could not read.
  let elsewhere = 0;
  for (const r of results) {
    if (r.done) continue;
    // node's own line for a file that failed is named after the file.
    if (list.has(real(r.name))) continue;
    const f = r.file && list.get(real(r.file));
    if (f) f.reported++; else elsewhere++;
  }
  let missing = 0;
  const short = [];
  for (const f of list.values()) {
    lines.push(`${f.name}: ${f.made === null ? 'unknown' : f.made} made, ${f.reported} reported`);
    if (f.made === null) problems.push(`${f.name}: left no count of its tests (its process was killed, or never started), ${f.reported} reported`);
    else if (!f.made) problems.push(`${f.name}: made no test this check can count, ${f.reported} reported`);
    else if (f.reported > f.made) problems.push(`${f.name}: ${f.made} tests made, but ${f.reported} reported`);
    else if (f.reported < f.made) { missing += f.made - f.reported; short.push(f); }
  }
  if (elsewhere) lines.push(`reported from a line in no test file: ${elsewhere}`);
  if (missing !== elsewhere) {
    for (const f of short) problems.push(`${f.name}: ${f.made} tests made, only ${f.reported} reported${elsewhere ? ` (${elsewhere} more reported from a line in no test file)` : ''}`);
    if (!short.length) problems.push(`${elsewhere} tests reported from a line in no test file, and no test file is short of any`);
  }
  return { lines, problems };
}

function main(dir, files) {
  const read = f => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return ''; } };
  const parse = s => { try { return JSON.parse(s); } catch { return null; } };
  const names = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  const records = names.filter(f => /^\d+-[0-9a-f]{12}\.json$/.test(f)).map(f => parse(read(f)));
  const results = read('results.jsonl').split('\n').filter(Boolean).map(parse);
  const broken = [...records, ...results].filter(r => r === null).length;
  const { lines, problems } = compare(files, records.filter(Boolean), results.filter(Boolean));
  if (broken) problems.push(`${broken} lines or counts could not be read`);
  for (const l of lines) console.log(`test counts: ${l}`);
  const esc = s => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  if (problems.length) console.log(`::error title=test counts differ or are missing (${problems.length})::${esc(problems.join('\n'))}`);
  return problems.length ? 1 : 0;
}

module.exports = reporter;
module.exports.compare = compare;
if (require.main === module) process.exitCode = main(process.argv[2] || '', process.argv.slice(3));
