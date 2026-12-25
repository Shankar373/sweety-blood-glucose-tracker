import 'dotenv/config';
import { pool, initializeDatabase } from './db.js';
import { createApp } from './app.js';

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET must be set.');

const app = createApp(pool);
const port = Number(process.env.PORT || 4000);

initializeDatabase()
  .then(() => app.listen(port, () => console.log(`Sweety API listening on port ${port}`)))
  .catch((error) => {
    console.error('Could not initialize the database:', error);
    process.exit(1);
  });
