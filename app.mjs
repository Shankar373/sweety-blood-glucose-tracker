import express from 'express';
import { fileURLToPath } from 'node:url';
import { pool, initializeDatabase } from './server/src/db.js';
import { createApp } from './server/src/app.js';

// This hosted entry point is deliberately demo-only and requires isolated credentials.
if (process.env.DEMO_MODE !== 'true' || !process.env.DATABASE_URL || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('Hosted demo requires DEMO_MODE=true, isolated DATABASE_URL and a strong JWT_SECRET.');
}
const app=express();
app.disable('x-powered-by');
app.use(express.static(fileURLToPath(new URL('./public/', import.meta.url))));
app.get('/', (_req,res)=>res.sendFile(fileURLToPath(new URL('./public/index.html', import.meta.url))));
let initialized;
app.use('/api', (req,res,next)=>{
  // Each cold instance initializes using the database's shared advisory lock.
  initialized ||= initializeDatabase().catch(e=>{initialized=null;throw e;});
  initialized.then(()=>next(),()=>res.status(503).json({error:'Demo database temporarily unavailable.'}));
});
app.use(createApp(pool,{demoMode:true}));
export default app;
