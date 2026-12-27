import { execFileSync } from 'node:child_process';
import { cp, mkdir } from 'node:fs/promises';
execFileSync('npm',['run','build','-w','client'],{stdio:'inherit', env:{...process.env,VITE_DEMO_MODE:'true',VITE_API_URL:''}});
await mkdir('public',{recursive:true});
await cp('client/dist','public',{recursive:true});
