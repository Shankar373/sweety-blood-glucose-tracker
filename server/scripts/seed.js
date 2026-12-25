import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { localDateString } from '../src/validation.js';

const { pool } = await import('../src/db.js');
const DEMO_EMAIL = 'demo@sweety.local';
const DEMO_PASSWORD = 'SweetyDemo2026!';

function dateString(year, monthIndex, day) {
  const date = new Date(year, monthIndex, day);
  return localDateString(date);
}

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
    const { rows } = await client.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ('Sweety Demo', $1, $2)
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash
       RETURNING id`,
      [DEMO_EMAIL, passwordHash]
    );
    const userId = rows[0].id;
    const now = new Date();
    const today = localDateString(now);
    const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const sampleReadings = [
      { date: today, slot: 'Morning (fasting)', value: 108 },
      { date: today, slot: 'After breakfast', value: 142 },
      { date: today, slot: 'After lunch', value: 126 },
      { date: dateString(previousMonth.getFullYear(), previousMonth.getMonth(), 5), slot: 'Morning (fasting)', value: 110 },
      { date: dateString(previousMonth.getFullYear(), previousMonth.getMonth(), 14), slot: 'After lunch', value: 154 },
      { date: dateString(previousMonth.getFullYear(), previousMonth.getMonth(), 26), slot: 'After dinner', value: 119 }
    ];

    for (const reading of sampleReadings) {
      await client.query(
        `INSERT INTO readings (user_id, reading_date, slot, value)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, reading_date, slot) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [userId, reading.date, reading.slot, reading.value]
      );
    }
    await client.query('COMMIT');
    console.log(`Seeded demo account ${DEMO_EMAIL} with ${sampleReadings.length} readings.`);
    console.log(`Demo password: ${DEMO_PASSWORD}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((error) => {
  console.error('Could not seed demo data:', error.message);
  process.exitCode = 1;
});
