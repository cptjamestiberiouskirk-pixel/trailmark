// Names the test files of a node --test run that did not report their end
// (Q290, dev/release-state.md). A test that calls process.exit(0) ends its
// file there, and the results not yet written are lost, a failed test's too.
// When none was written, node --test lists the file as one passing test. A
// run with --test-name-pattern lists a file with no matching test the same
// way, so the TAP can't tell the two apart.
// dev/release-check.sh gives this to node --test as a second reporter, next
// to tap. node:test ends each file's results with a summary (test:summary
// with the file's path), also when no test matched or a test failed. A file
// with no summary stopped before that point, or made no test at all. It may
// have lost results or not: an exit at once in an after() hook lost a failed
// test's, and one 200 ms later in that hook lost none. The files expected are
// the ones on node --test's own command line, not a list made from the
// results.
// It writes one line for each file with no summary, `cut <file>` as the
// command line names it (a control, format, line separator or paragraph
// separator character shown as `?`), and a last line: `checked <number of
// files>`, or `unknown` when the run itself gave no summary (a Node without
// that event). It says nothing about how many tests a file made
// (.github/test-counts.js does, in CI's test steps), and it is no guard
// against a test written to hide a failure.
'use strict';
const fs = require('fs');
const path = require('path');

// One spelling for each file: links resolved, and on Windows the long name.
const real = f => { try { return fs.realpathSync.native(f); } catch { return path.resolve(f); } };

module.exports = async function* ended(source) {
  const files = process.argv.slice(1);
  const seen = new Set();
  let run = false;
  for await (const { type, data } of source) {
    if (type !== 'test:summary') continue;
    if (data.file) seen.add(real(data.file)); else run = true;
  }
  if (!run) { yield 'unknown\n'; return; }
  for (const f of files) if (!seen.has(real(f))) yield `cut ${f.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '?')}\n`;
  yield `checked ${files.length}\n`;
};
