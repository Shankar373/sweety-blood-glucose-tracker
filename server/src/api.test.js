import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import './db.js';
import { createToken } from './auth.js';
import { createApp } from './app.js';
import { localDateString } from './validation.js';

function createMemoryPool() {
  const readings = [];
  let nextId = 1;

  async function query(text, params = []) {
    const sql = String(text).replace(/\s+/g, ' ').trim().toUpperCase();
    if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK' || sql.startsWith('SELECT PG_ADVISORY_XACT_LOCK')) return { rows: [] };
    if (sql.startsWith('SELECT SLOT FROM READINGS')) {
      return { rows: readings.filter((row) => row.user_id === Number(params[0]) && row.date === params[1]).map(({ slot }) => ({ slot })) };
    }
    if (sql.startsWith('INSERT INTO READINGS')) {
      const row = { id: nextId++, user_id: Number(params[0]), date: params[1], slot: params[2], value: Number(params[3]) };
      readings.push(row);
      return { rows: [{ id: row.id, date: row.date, slot: row.slot, value: row.value }] };
    }
    if (sql.startsWith('SELECT ID, READING_DATE AS DATE, SLOT FROM READINGS')) {
      const row = readings.find((item) => item.id === Number(params[0]) && item.user_id === Number(params[1]));
      return { rows: row ? [{ id: row.id, date: row.date, slot: row.slot }] : [] };
    }
    if (sql.startsWith('SELECT COUNT(*)::INT AS COUNT')) {
      const matches = readings.filter((row) => row.user_id === Number(params[0]) && row.date === params[1] && row.id !== Number(params[3]));
      return { rows: [{ count: matches.length, duplicate: matches.some((row) => row.slot === params[2]) }] };
    }
    if (sql.startsWith('UPDATE READINGS')) {
      const row = readings.find((item) => item.id === Number(params[3]) && item.user_id === Number(params[4]));
      if (!row) return { rows: [] };
      [row.date, row.slot, row.value] = [params[0], params[1], Number(params[2])];
      return { rows: [{ id: row.id, date: row.date, slot: row.slot, value: row.value }] };
    }
    if (sql.startsWith('DELETE FROM READINGS')) {
      const index = readings.findIndex((row) => row.id === Number(params[0]) && row.user_id === Number(params[1]));
      if (index < 0) return { rowCount: 0 };
      readings.splice(index, 1);
      return { rowCount: 1 };
    }
    if (sql.startsWith('SELECT ID, READING_DATE AS DATE, SLOT, VALUE FROM READINGS')) {
      const rows = readings
        .filter((row) => row.user_id === Number(params[0]) && row.date >= params[1] && row.date <= params[2])
        .map(({ id, date, slot, value }) => ({ id, date, slot, value }));
      return { rows };
    }
    throw new Error(`Unexpected SQL in test: ${sql}`);
  }

  return {
    query,
    connect: async () => ({ query, release() {} })
  };
}

test('PostgreSQL DATE columns are kept as calendar-date strings', () => {
  assert.equal(pg.types.getTypeParser(1082)('2026-12-25'), '2026-12-25');
});

test('reading lifecycle: add, report with id, edit, then delete', async () => {
  process.env.JWT_SECRET = 'test-only-secret';
  const token = createToken({ id: 7, name: 'Demo', email: 'demo@example.test' });
  const server = createApp(createMemoryPool()).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, options = {}) => fetch(`${base}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...options.headers }
  });

  try {
    const date = localDateString();
    const add = await request('/api/readings', {
      method: 'POST',
      body: JSON.stringify({ date, slot: 'Morning (fasting)', value: 110 })
    });
    assert.equal(add.status, 201);
    const created = (await add.json()).reading;
    assert.ok(created.id);

    const firstReportResponse = await request(`/api/reports?date=${date}`);
    assert.equal(firstReportResponse.status, 200);
    const firstReport = await firstReportResponse.json();
    assert.equal(firstReport.daily.count, 1);
    assert.equal(firstReport.daily.readings[0].id, created.id);
    assert.equal(firstReport.daily.readings[0].value, 110);

    const duplicate = await request('/api/readings', { method: 'POST', body: JSON.stringify({ date, slot: 'Morning (fasting)', value: 120 }) });
    assert.equal(duplicate.status, 409);
    const invalid = await request('/api/readings', { method: 'POST', body: JSON.stringify({ date, slot: 'After lunch', value: 601 }) });
    assert.equal(invalid.status, 400);
    const rangeUrl = `/api/reports/range?start=${date}&end=${date}`;
    const range = await request(rangeUrl);
    assert.equal(range.status, 200);
    assert.equal((await range.json()).count, 1);
    const otherToken = createToken({ id: 9, name: 'Other', email: 'other@example.test' });
    const other = await request(rangeUrl, { headers: { Authorization: `Bearer ${otherToken}` } });
    assert.equal((await other.json()).count, 0);
    const otherDelete = await request(`/api/readings/${created.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${otherToken}` } });
    assert.equal(otherDelete.status, 404);
    assert.equal((await request(rangeUrl, { headers: { Authorization: '' } })).status, 401);
    assert.equal((await request('/api/reports/range?start=2020-02-30&end=2020-03-01')).status, 400);

    const edit = await request(`/api/readings/${created.id}`, {
      method: 'PUT',
      body: JSON.stringify({ date, slot: 'After breakfast', value: 142 })
    });
    assert.equal(edit.status, 200);
    assert.equal((await edit.json()).reading.value, 142);

    const editedReportResponse = await request(`/api/reports?date=${date}`);
    const editedReport = await editedReportResponse.json();
    assert.equal(editedReport.daily.count, 1);
    assert.equal(editedReport.daily.highest, 142);
    assert.equal(editedReport.daily.readings[0].id, created.id);
    assert.equal(editedReport.daily.readings[0].slot, 'After breakfast');

    const deletion = await request(`/api/readings/${created.id}`, { method: 'DELETE' });
    assert.equal(deletion.status, 204);

    const finalReport = await (await request(`/api/reports?date=${date}`)).json();
    assert.equal(finalReport.daily.count, 0);
    assert.deepEqual(finalReport.daily.readings, []);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
