#!/usr/bin/env node

/**
 * Simple test runner for cron-parser.js
 * This verifies the parser functionality without requiring Jest
 */

const CronParser = require('./cron-parser');

let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  if (condition) {
    passedTests++;
    console.log(`✓ ${message}`);
  } else {
    failedTests++;
    console.log(`✗ ${message}`);
  }
}

function arrayEquals(arr1, arr2) {
  if (arr1.length !== arr2.length) return false;
  for (let i = 0; i < arr1.length; i++) {
    if (arr1[i] !== arr2[i]) return false;
  }
  return true;
}

console.log('Running Cron Parser Tests...\n');

const parser = new CronParser();

// Test 1: Parse wildcard
console.log('Test Group: parseField - Wildcard');
const wildcardResult = parser.parseField('*', 'minute');
assert(arrayEquals(wildcardResult, [0, 1, 2, 3, 4, 5]), 'Should parse wildcard (*)');

// Test 2: Parse single number
console.log('\nTest Group: parseField - Single Number');
const singleResult = parser.parseField('5', 'minute');
assert(arrayEquals(singleResult, [5]), 'Should parse single number');

// Test 3: Parse range
console.log('\nTest Group: parseField - Range');
const rangeResult = parser.parseField('1-5', 'minute');
assert(arrayEquals(rangeResult, [1, 2, 3, 4, 5]), 'Should parse range (x-y)');

// Test 4: Parse list
console.log('\nTest Group: parseField - List');
const listResult = parser.parseField('1,15', 'day of month');
assert(arrayEquals(listResult, [1, 15]), 'Should parse list (x,y,z)');

// Test 5: Parse step values
console.log('\nTest Group: parseField - Step Values');
const stepResult = parser.parseField('*/15', 'minute');
assert(arrayEquals(stepResult, [0, 15, 30, 45]), 'Should parse step values (*/n)');

// Test 6: Parse step values with range
const rangeStepResult = parser.parseField('10-30/5', 'minute');
assert(arrayEquals(rangeStepResult, [10, 15, 20, 25, 30]), 'Should parse step values with range (x-y/n)');

// Test 7: Parse the example cron expression
console.log('\nTest Group: parse - Example Cron Expression');
const exampleResult = parser.parse('*/15 0 1,15 * 1-5 /usr/bin/find');
assert(arrayEquals(exampleResult.minute, [0, 15, 30, 45]), 'Example: minute field');
assert(arrayEquals(exampleResult.hour, [0]), 'Example: hour field');
assert(arrayEquals(exampleResult['day of month'], [1, 15]), 'Example: day of month field');
assert(arrayEquals(exampleResult.month, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), 'Example: month field');
assert(arrayEquals(exampleResult['day of week'], [1, 2, 3, 4, 5]), 'Example: day of week field');
assert(exampleResult.command === '/usr/bin/find', 'Example: command field');

// Test 8: Parse all wildcards
console.log('\nTest Group: parse - All Wildcards');
const allWildcards = parser.parse('* * * * * /usr/bin/command');
assert(allWildcards.minute.length === 60, 'All wildcards: minute has 60 values');
assert(allWildcards.hour.length === 24, 'All wildcards: hour has 24 values');
assert(allWildcards['day of month'].length === 31, 'All wildcards: day of month has 31 values');
assert(allWildcards.month.length === 12, 'All wildcards: month has 12 values');
assert(allWildcards['day of week'].length === 7, 'All wildcards: day of week has 7 values');
assert(allWildcards.command === '/usr/bin/command', 'All wildcards: command field');

// Test 9: Parse single values
console.log('\nTest Group: parse - Single Values');
const singleValues = parser.parse('30 12 15 6 3 /usr/bin/backup');
assert(arrayEquals(singleValues.minute, [30]), 'Single values: minute field');
assert(arrayEquals(singleValues.hour, [12]), 'Single values: hour field');
assert(arrayEquals(singleValues['day of month'], [15]), 'Single values: day of month field');
assert(arrayEquals(singleValues.month, [6]), 'Single values: month field');
assert(arrayEquals(singleValues['day of week'], [3]), 'Single values: day of week field');
assert(singleValues.command === '/usr/bin/backup', 'Single values: command field');

// Test 10: Parse command with spaces
console.log('\nTest Group: parse - Command with Spaces');
const commandWithSpaces = parser.parse('0 0 * * * /usr/bin/find /var/log -type f -delete');
assert(commandWithSpaces.command === '/usr/bin/find /var/log -type f -delete', 'Should parse command with spaces and arguments');

// Test 11: Format output
console.log('\nTest Group: format - Output Formatting');
const parsedForFormat = {
  minute: [0, 15, 30, 45],
  hour: [0],
  'day of month': [1, 15],
  month: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  'day of week': [1, 2, 3, 4, 5],
  command: '/usr/bin/find'
};
const formatted = parser.format(parsedForFormat);
const lines = formatted.split('\n');
assert(lines[0] === 'minute        0 15 30 45', 'Format: minute line is correct');
assert(lines[1] === 'hour          0', 'Format: hour line is correct');
assert(lines[2] === 'day of month  1 15', 'Format: day of month line is correct');
assert(lines[3] === 'month         1 2 3 4 5 6 7 8 9 10 11 12', 'Format: month line is correct');
assert(lines[4] === 'day of week   1 2 3 4 5', 'Format: day of week line is correct');
assert(lines[5] === 'command       /usr/bin/find', 'Format: command line is correct');

// Test 12: Error handling
console.log('\nTest Group: parse - Error Handling');
try {
  parser.parse('* * *');
  failedTests++;
  console.log('✗ Should throw error for invalid cron expression');
} catch (error) {
  passedTests++;
  console.log('✓ Should throw error for invalid cron expression');
}

// Test 13: Invalid tokens are rejected
console.log('\nTest Group: parse - Invalid Token Handling');
try {
  parser.parse('0 0 * * X /usr/bin/backup');
  failedTests++;
  console.log('✗ Should throw error for invalid day of week');
} catch (error) {
  passedTests++;
  console.log('✓ Should throw error for invalid day of week');
}

// Test 14: Special expression support
console.log('\nTest Group: parse - Special Expressions');
const monthly = parser.parse('@monthly /usr/bin/cleanup');
assert(arrayEquals(monthly.minute, [0]), 'Special: minute is 0');
assert(arrayEquals(monthly.hour, [0]), 'Special: hour is 0');
assert(arrayEquals(monthly['day of month'], [1]), 'Special: day of month is 1');

// Test 15: Named months and days
console.log('\nTest Group: parse - Named Entities');
const named = parser.parse('0 12 1 JAN MON /usr/bin/report');
assert(arrayEquals(named.month, [1]), 'Named: month JAN resolves to 1');
assert(arrayEquals(named['day of week'], [1]), 'Named: day MON resolves to 1');

// Test 16: Advanced day modifiers
console.log('\nTest Group: parse - Advanced Modifiers');
const lastDay = parser.parse('0 0 L JAN * /usr/bin/last-day');
assert(arrayEquals(lastDay['day of month'], [31]), 'Advanced: L resolves to last day of January');

const nearestWeekday = parser.parse('0 0 15W * * /usr/bin/payroll');
assert(nearestWeekday['day of month'].some(day => [14, 15, 16].includes(day)), 'Advanced: 15W resolves to nearby weekday');

const nthWeekday = parser.parse('0 0 * * 5#3 /usr/bin/review');
assert(nthWeekday['day of week'].length > 0, 'Advanced: 5#3 resolves to matching days');

// Summary
console.log('\n' + '='.repeat(50));
console.log(`Tests Passed: ${passedTests}`);
console.log(`Tests Failed: ${failedTests}`);
console.log('='.repeat(50));

if (failedTests === 0) {
  console.log('\n✓ All tests passed!');
  process.exit(0);
} else {
  console.log('\n✗ Some tests failed!');
  process.exit(1);
}
