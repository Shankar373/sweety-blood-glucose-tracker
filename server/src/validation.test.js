import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateStats, parsePagination, splitReportReadings, validateReading } from './validation.js';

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

test('report periods include the selected day and the full previous month', () => {
  const rows = [
    { date: '2026-10-31', value: 80 },
    { date: '2026-11-01', value: 90 },
    { date: '2026-11-30', value: 100 },
    { date: '2026-12-01', value: 110 },
    { date: '2026-12-25', value: 120 },
    { date: '2026-12-26', value: 130 }
  ];

  const periods = splitReportReadings(rows, '2026-12-25');
  assert.deepEqual(periods.daily.map((row) => row.date), ['2026-12-25']);
  assert.deepEqual(periods.monthToDate.map((row) => row.date), ['2026-12-01', '2026-12-25']);
  assert.deepEqual(periods.previousMonth.map((row) => row.date), ['2026-11-01', '2026-11-30']);
});

test('report periods normalize PostgreSQL Date objects without dropping daily readings', () => {
  const rows = [
    { id: 41, date: new Date(2026, 10, 30), slot: 'Morning (fasting)', value: 110 },
    { id: 42, date: new Date(2026, 11, 25), slot: 'After breakfast', value: 142 }
  ];

  const periods = splitReportReadings(rows, '2026-12-25');
  assert.equal(periods.daily.length, 1);
  assert.equal(periods.daily[0].id, 42);
  assert.equal(periods.daily[0].value, 142);
  assert.equal(periods.monthToDate.length, 1);
  assert.equal(periods.previousMonth.length, 1);
});

test('pagination defaults to page one with twenty rows and enforces bounds', () => {
  assert.deepEqual(parsePagination(undefined, undefined), { page: 1, limit: 20, offset: 0 });
  assert.deepEqual(parsePagination('3', '10'), { page: 3, limit: 10, offset: 20 });
  assert.equal(parsePagination('0', '10').error, 'Page must be a positive whole number.');
  assert.equal(parsePagination('1', '101').error, 'Limit must be a whole number between 1 and 100.');
});

test('custom ranges validate calendar dates, order and length', async () => {
  const { validateDateRange } = await import('./validation.js');
  assert.equal(validateDateRange('2020-01-01','2020-12-31'),null);
  assert.match(validateDateRange('2020-02-30','2020-03-01'), /valid/);
  assert.match(validateDateRange('2020-02-01','2020-01-01'), /before/);
  assert.match(validateDateRange('2020-01-01','2022-01-01'), /366/);
  assert.match(validateDateRange('2020-01-01','9999-01-01'), /future/);
});
