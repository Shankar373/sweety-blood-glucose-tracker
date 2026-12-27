export const SLOTS = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'];

export function parsePagination(pageInput, limitInput) {
  const page = pageInput === undefined ? 1 : Number(pageInput);
  const limit = limitInput === undefined ? 20 : Number(limitInput);
  if (!Number.isInteger(page) || page < 1) return { error: 'Page must be a positive whole number.' };
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) return { error: 'Limit must be a whole number between 1 and 100.' };
  return { page, limit, offset: (page - 1) * limit };
}

export function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function validateDateRange(start, end) {
  for (const value of [start, end]) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Choose valid start and end dates.';
    const parsed = new Date(`${value}T00:00:00`);
    if (Number.isNaN(parsed.getTime()) || localDateString(parsed) !== value) return 'Choose valid start and end dates.';
    if (value > localDateString()) return 'Dates cannot be in the future.';
  }
  if (start > end) return 'Start date must be on or before end date.';
  if (Date.parse(end) - Date.parse(start) > 365 * 86400000) return 'Choose a range of at most 366 days.';
  return null;
}

export function validateReading(input) {
  if (input.value === undefined || input.value === null || input.value === '') return 'Please enter a glucose value.';
  const value = Number(input.value);
  if (!Number.isInteger(value) || value < 40 || value > 600) return 'Value must be between 40 and 600 mg/dl.';
  if (!SLOTS.includes(input.slot)) return 'Please choose a valid time slot.';
  if (typeof input.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return 'Please choose a valid date.';
  const parsed = new Date(`${input.date}T00:00:00`);
  if (Number.isNaN(parsed.getTime()) || localDateString(parsed) !== input.date) return 'Please choose a valid date.';
  if (input.date > localDateString()) return 'Date cannot be in the future.';
  return null;
}

export function calculateStats(rows) {
  if (!rows.length) return { highest: null, lowest: null, average: null, count: 0 };
  const values = rows.map((row) => Number(row.value));
  return {
    highest: Math.max(...values),
    lowest: Math.min(...values),
    average: Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10,
    count: values.length
  };
}

export function splitReportReadings(rows, date) {
  const monthStart = `${date.slice(0, 7)}-01`;
  const selected = new Date(`${date}T00:00:00`);
  const previousMonthStart = localDateString(new Date(selected.getFullYear(), selected.getMonth() - 1, 1));
  const rowDate = (row) => row.date instanceof Date ? localDateString(row.date) : String(row.date).slice(0, 10);

  return {
    daily: rows.filter((row) => rowDate(row) === date),
    monthToDate: rows.filter((row) => rowDate(row) >= monthStart && rowDate(row) <= date),
    previousMonth: rows.filter((row) => rowDate(row) >= previousMonthStart && rowDate(row) < monthStart)
  };
}
