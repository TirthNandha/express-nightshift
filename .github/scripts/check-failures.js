'use strict'

// Every test still runs. This fails CI for any failure that is not in the recorded
// baseline, and for tests that went missing or got skipped.
//
// usage: node check-failures.js <mocha-json-output> <known-failures.json>

var fs = require('fs')

function fail (message) {
  console.error(message)
  process.exit(1)
}

var output = fs.readFileSync(process.argv[2], 'utf8')
var baseline = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))

var start = output.search(/^\{\s*$/m)
if (start === -1) fail('mocha printed no JSON report; the test run crashed')
var report = JSON.parse(output.slice(start))

var expected = baseline.failures.slice()
var unexpected = report.failures.filter(function (failure) {
  var at = expected.indexOf(failure.fullTitle)
  if (at === -1) return true
  expected.splice(at, 1)
  return false
})

console.log('%d tests, %d passing, %d failing, %d pending',
  report.stats.tests, report.stats.passes, report.stats.failures, report.stats.pending)
expected.forEach(function (title) {
  console.log('known failure now passes: ' + title)
})
unexpected.forEach(function (failure) {
  console.error('NEW FAILURE: ' + failure.fullTitle + '\n  ' + failure.err.message)
})

if (unexpected.length > 0) fail(unexpected.length + ' new test failure(s)')
if (report.stats.tests < baseline.tests) {
  fail('only ' + report.stats.tests + ' tests ran; the baseline has ' + baseline.tests)
}
if (report.stats.pending > baseline.pending) fail('tests were skipped')
