import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateStats, parsePagination, validateReading } from './validation.js';

test('reading validation accepts valid values and rejects missing/out-of-range values', () => {
  assert.equal(validateReading({ date: '2020-01-01', slot: 'After lunch', value: 120 }), null);
  assert.equal(validateReading({ date: '2020-01-01', slot: 'After lunch', value: '' }), 'Please enter a glucose value.');
  assert.equal(validateReading({ date: '2020-01-01', slot: 'After lunch', value: 601 }), 'Value must be between 40 and 600 mg/dl.');
  assert.equal(validateReading({ date: '2020-01-01', slot: 'Noon', value: 100 }), 'Please choose a valid time slot.');
});

test('report stats include rounded average and friendly empty values', () => {
  assert.deepEqual(calculateStats([{ value: 101 }, { value: 120 }, { value: 130 }]), { highest: 130, lowest: 101, average: 117, count: 3 });
  assert.deepEqual(calculateStats([]), { highest: null, lowest: null, average: null, count: 0 });
});

test('pagination defaults to page one with twenty rows and enforces bounds', () => {
  assert.deepEqual(parsePagination(undefined, undefined), { page: 1, limit: 20, offset: 0 });
  assert.deepEqual(parsePagination('3', '10'), { page: 3, limit: 10, offset: 20 });
  assert.equal(parsePagination('0', '10').error, 'Page must be a positive whole number.');
  assert.equal(parsePagination('1', '101').error, 'Limit must be a whole number between 1 and 100.');
});
