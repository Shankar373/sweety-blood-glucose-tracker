import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import { createToken, requireAuth } from './auth.js';
import { calculateStats, localDateString, parsePagination, splitReportReadings, validateDateRange, validateReading } from './validation.js';

export function createApp(pool) {
  const app = express();
  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const name = String(req.body.name || '').trim();
      const email = String(req.body.email || '').trim().toLowerCase();
      const password = String(req.body.password || '');
      if (!name) return res.status(400).json({ error: 'Please enter your name.' });
      if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
      if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
      const passwordHash = await bcrypt.hash(password, 12);
      const { rows } = await pool.query('INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email', [name, email, passwordHash]);
      const user = rows[0];
      res.status(201).json({ user, token: createToken(user) });
    } catch (error) {
      if (error.code === '23505') return res.status(409).json({ error: 'An account with that email already exists.' });
      next(error);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const email = String(req.body.email || '').trim().toLowerCase();
      const password = String(req.body.password || '');
      const { rows } = await pool.query('SELECT id, name, email, password_hash FROM users WHERE email = $1', [email]);
      if (!rows[0] || !(await bcrypt.compare(password, rows[0].password_hash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
      const { id, name } = rows[0];
      const user = { id, name, email };
      res.json({ user, token: createToken(user) });
    } catch (error) { next(error); }
  });

  app.get('/api/auth/me', requireAuth, async (req, res, next) => {
    try {
      const { rows } = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [req.user.sub]);
      if (!rows[0]) return res.status(401).json({ error: 'Account not found.' });
      res.json({ user: rows[0] });
    } catch (error) { next(error); }
  });

  app.get('/api/readings', requireAuth, async (req, res, next) => {
    try {
      const date = req.query.date;
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'Please choose a valid date.' });
      const pagination = parsePagination(req.query.page, req.query.limit);
      if (pagination.error) return res.status(400).json({ error: pagination.error });
      const params = [req.user.sub];
      const where = date ? 'user_id = $1 AND reading_date = $2' : 'user_id = $1';
      if (date) params.push(date);
      const { rows: countRows } = await pool.query(`SELECT COUNT(*)::int AS total FROM readings WHERE ${where}`, params);
      const total = countRows[0].total;
      const { rows } = await pool.query(
        `SELECT id, reading_date AS date, slot, value FROM readings WHERE ${where}
         ORDER BY reading_date DESC, CASE slot WHEN 'Morning (fasting)' THEN 1 WHEN 'After breakfast' THEN 2 WHEN 'After lunch' THEN 3 ELSE 4 END
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pagination.limit, pagination.offset]
      );
      res.json({ readings: rows, page: pagination.page, limit: pagination.limit, total, totalPages: Math.ceil(total / pagination.limit) });
    } catch (error) { next(error); }
  });

  app.post('/api/readings', requireAuth, async (req, res, next) => {
    const validationError = validateReading(req.body);
    if (validationError) return res.status(400).json({ error: validationError });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [String(req.user.sub), req.body.date]);
      const { rows: existing } = await client.query('SELECT slot FROM readings WHERE user_id = $1 AND reading_date = $2', [req.user.sub, req.body.date]);
      if (existing.some((row) => row.slot === req.body.slot)) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: `You already have an ${req.body.slot} reading for this date.` });
      }
      if (existing.length >= 4) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'You can add only 4 readings per day.' });
      }
      const { rows } = await client.query('INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4) RETURNING id, reading_date AS date, slot, value', [req.user.sub, req.body.date, req.body.slot, Number(req.body.value)]);
      await client.query('COMMIT');
      res.status(201).json({ reading: rows[0] });
    } catch (error) {
      await client.query('ROLLBACK');
      if (error.code === '23505') return res.status(409).json({ error: `You already have an ${req.body.slot} reading for this date.` });
      next(error);
    } finally { client.release(); }
  });

  app.put('/api/readings/:id', requireAuth, async (req, res, next) => {
    const validationError = validateReading(req.body);
    if (validationError) return res.status(400).json({ error: validationError });
    try {
      const { rows: oldRows } = await pool.query('SELECT id, reading_date AS date, slot FROM readings WHERE id = $1 AND user_id = $2', [req.params.id, req.user.sub]);
      if (!oldRows[0]) return res.status(404).json({ error: 'Reading not found.' });
      const { rows: targetRows } = await pool.query('SELECT COUNT(*)::int AS count, BOOL_OR(slot = $3) AS duplicate FROM readings WHERE user_id = $1 AND reading_date = $2 AND id <> $4', [req.user.sub, req.body.date, req.body.slot, req.params.id]);
      if (targetRows[0].duplicate) return res.status(409).json({ error: `You already have an ${req.body.slot} reading for this date.` });
      if (targetRows[0].count >= 4) return res.status(409).json({ error: 'You can add only 4 readings per day.' });
      const { rows } = await pool.query('UPDATE readings SET reading_date = $1, slot = $2, value = $3, updated_at = NOW() WHERE id = $4 AND user_id = $5 RETURNING id, reading_date AS date, slot, value', [req.body.date, req.body.slot, Number(req.body.value), req.params.id, req.user.sub]);
      res.json({ reading: rows[0] });
    } catch (error) {
      if (error.code === '23505') return res.status(409).json({ error: `You already have an ${req.body.slot} reading for this date.` });
      next(error);
    }
  });

  app.delete('/api/readings/:id', requireAuth, async (req, res, next) => {
    try {
      const { rowCount } = await pool.query('DELETE FROM readings WHERE id = $1 AND user_id = $2', [req.params.id, req.user.sub]);
      if (!rowCount) return res.status(404).json({ error: 'Reading not found.' });
      res.status(204).end();
    } catch (error) { next(error); }
  });

  app.get('/api/reports/range', requireAuth, async (req, res, next) => {
    const { start, end } = req.query;
    const error = validateDateRange(start, end);
    if (error) return res.status(400).json({ error });
    try {
      const { rows } = await pool.query(
        'SELECT id, reading_date AS date, slot, value FROM readings WHERE user_id = $1 AND reading_date >= $2 AND reading_date <= $3 ORDER BY reading_date, CASE slot WHEN \'Morning (fasting)\' THEN 1 WHEN \'After breakfast\' THEN 2 WHEN \'After lunch\' THEN 3 ELSE 4 END',
        [req.user.sub, start, end]
      );
      res.json({ start, end, ...calculateStats(rows), readings: rows });
    } catch (err) { next(err); }
  });

  app.get('/api/reports', requireAuth, async (req, res, next) => {
    try {
      const date = req.query.date || localDateString();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > localDateString()) return res.status(400).json({ error: date > localDateString() ? 'Date cannot be in the future.' : 'Please choose a valid date.' });
      const selected = new Date(`${date}T00:00:00`);
      if (Number.isNaN(selected.getTime()) || localDateString(selected) !== date) return res.status(400).json({ error: 'Please choose a valid date.' });
      const startMonth = `${date.slice(0, 7)}-01`;
      const prev = new Date(selected.getFullYear(), selected.getMonth() - 1, 1);
      const prevStart = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-01`;
      const { rows } = await pool.query('SELECT id, reading_date AS date, slot, value FROM readings WHERE user_id = $1 AND reading_date >= $2 AND reading_date <= $3 ORDER BY reading_date, CASE slot WHEN \'Morning (fasting)\' THEN 1 WHEN \'After breakfast\' THEN 2 WHEN \'After lunch\' THEN 3 ELSE 4 END', [req.user.sub, prevStart, date]);
      const { daily, monthToDate: mtd, previousMonth } = splitReportReadings(rows, date);
      const prevLastDay = new Date(selected.getFullYear(), selected.getMonth(), 0).getDate();
      const prevEndDate = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-${String(prevLastDay).padStart(2, '0')}`;
      res.json({ date, daily: { ...calculateStats(daily), readings: daily }, monthToDate: { ...calculateStats(mtd), start: startMonth, end: date }, previousMonth: { ...calculateStats(previousMonth), start: prevStart, end: prevEndDate } });
    } catch (error) { next(error); }
  });

  app.use((error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });

  return app;
}
