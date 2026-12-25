#!/usr/bin/env bash
# Runs node --test on the given test files, writes its TAP output to <tap
# file>, turns failures into annotations, and exits 1 when node --test failed
# or, in enforce mode, when a file's tests did not all report (test-counts.js).
# The test steps of tests.yml run it (RS-T-hang75, dev/release-state.md).
# TRAILMARK_TEST_LIMIT_MS is the per-test limit for the step's system, and
# TRAILMARK_TEST_LIMITS says what to do with it:
#   report   node --test runs as it did before; tap-annotate.js lists the
#            slowest tests and warns about each test that ran longer than the
#            limit. Nothing more can fail. The test steps ran this way in
#            PR #82 (PLAYBOOK "Pushing and CI" step 3).
#   enforce  the limit ends a hung test as a failure that names it. The test
#            steps run this way (RS-T-hang75-enforce).
#     --test-timeout     ends a test that waits on something asynchronous,
#                        on Node 24 and later only: on Node 22 each test
#                        file's own test takes the same limit, so it would
#                        fail every file that runs longer (Node 22's
#                        lib/internal/test_runner/test.js copies the parent's
#                        timeout; Node 24 sets the file's to null). On Node 22
#                        TRAILMARK_TEST_LIMIT_OPTION=1 has the preload give
#                        each test() call the limit as its own timeout option
#                        in its place (see that file);
#     --test-force-exit  lets the file end once its tests are done, though the
#                        test that was ended left a child or a timer open;
#     --require test-limits.js  gives each synchronous child call with no
#                        timeout of its own the same limit (see that file).
#     --test-reporter test-counts.js  and TRAILMARK_TEST_COUNTS, the folder
#                        <tap file>.counts (removed at the end): each test
#                        file's process writes there how many tests it made,
#                        and the reporter which ones node --test got. Then
#                        test-counts.js compares them for each file, and a
#                        difference or a missing count fails the step.
#                        report mode has no preload, so it counts nothing.
#            .github/test-limits-check.js runs it this way.
# Usage: .github/run-tests.sh <tap file> <test file>...
# -e and pipefail as the step's own shell had them: a failure of
# tap-annotate.js fails the step (the node --test line is exempt, being an
# && || list).
set -euo pipefail
tap=${1:?usage: run-tests.sh <tap file> <test file>...}; shift
limit=${TRAILMARK_TEST_LIMIT_MS:?TRAILMARK_TEST_LIMIT_MS is not set}
counts=''
case "${TRAILMARK_TEST_LIMITS:-}" in
  enforce)
    flags=()
    major=$(node -p 'process.versions.node.split(".")[0]')
    if [ "$major" -ge 24 ]; then flags=(--test-timeout="$limit"); option=0; else option=1; fi
    export TRAILMARK_TEST_LIMIT_OPTION=$option
    counts="$tap.counts"
    rm -rf "$counts"; mkdir "$counts"
    export TRAILMARK_TEST_COUNTS=$counts
    # The first destination is for the tap reporter named in the command below.
    flags+=(--test-reporter-destination=stdout --test-reporter=./.github/test-counts.js --test-reporter-destination="$counts/results.jsonl")
    flags+=(--test-force-exit --require ./.github/test-limits.js) ;;
  report) flags=() ;;
  *) echo "run-tests.sh: TRAILMARK_TEST_LIMITS must be report or enforce" >&2; exit 2 ;;
esac
node --test --test-reporter=tap ${flags[@]+"${flags[@]}"} "$@" > "$tap" 2>&1 && ok=1 || ok=0
node .github/tap-annotate.js "$tap"
if [ -n "$counts" ]; then
  node .github/test-counts.js "$counts" "$@" || ok=0
  rm -rf "$counts"
fi
[ "$ok" = 1 ]
