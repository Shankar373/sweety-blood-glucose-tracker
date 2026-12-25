import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const { Pool } = pg;

// Keep SQL DATE values as YYYY-MM-DD strings instead of timezone-sensitive JS Date objects.
pg.types.setTypeParser(1082, (value) => value);

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function initializeDatabase() {
  const schemaPath = fileURLToPath(new URL('../schema.sql', import.meta.url));
  await pool.query(await readFile(schemaPath, 'utf8'));
}
