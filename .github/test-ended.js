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
// The tests run while the list's file is there, and can write to it. So with
// TRAILMARK_TEST_ENDED_KEY=stdin the reporter reads a key, one line of 64 hex
// digits, from its standard input, and ends the list with `seal <hex>`: the
// SHA-256 of the key, the lines above and the key again. node --test gives its
// test files a standard input of their own, so the key is in no file, variable
// or command line they get. dev/release-check.sh makes the key and takes a list
// without the right seal as no list. NODE_TEST_CONTEXT is set in a test file's
// process: a test that loads this file there reads no key.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// One spelling for each file: links resolved, and on Windows the long name.
const real = f => { try { return fs.realpathSync.native(f); } catch { return path.resolve(f); } };

// The key, or '' when there is none. Read up to its newline, not to the end of
// the input.
const readKey = () => {
  if (process.env.TRAILMARK_TEST_ENDED_KEY !== 'stdin' || process.env.NODE_TEST_CONTEXT) return '';
  const b = Buffer.alloc(65);
  let n = 0;
  try {
    while (n < b.length) {
      const got = fs.readSync(0, b, n, b.length - n, null);
      if (got === 0) break;
      n += got;
    }
  } catch { return ''; }
  const m = /^([0-9a-f]{64})\n$/.exec(b.toString('latin1', 0, n));
  return m ? m[1] : '';
};

module.exports = async function* ended(source) {
  const key = readKey();
  const files = process.argv.slice(1);
  const seen = new Set();
  let run = false;
  for await (const { type, data } of source) {
    if (type !== 'test:summary') continue;
    if (data.file) seen.add(real(data.file)); else run = true;
  }
  let list = '';
  if (!run) list = 'unknown\n';
  else {
    for (const f of files) if (!seen.has(real(f))) list += `cut ${f.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '?')}\n`;
    list += `checked ${files.length}\n`;
  }
  yield list;
  if (key) yield `seal ${crypto.createHash('sha256').update(key + list + key).digest('hex')}\n`;
};
