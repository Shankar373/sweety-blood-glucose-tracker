import assert from 'node:assert/strict';
import { once } from 'node:events';
import app from '../app.mjs';
import {pool} from '../server/src/db.js';

const srv=app.listen(0,'127.0.0.1');
await once(srv,'listening');
const base='http://127.0.0.1:'+srv.address().port;
const request=async(path,method='GET',body,token)=>{
 const r=await fetch(base+path,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 return {status:r.status,data:await r.text().then(t=>t?JSON.parse(t):null)};
};
try{
 assert.equal((await fetch(base+'/')).status,200);
 assert.equal((await request('/api/health')).status,200);
 assert.equal((await request('/api/auth/register','POST',{name:'fictional'})).status,403);
 assert.equal((await request('/api/auth/login','POST',{})).status,403);
 assert.equal((await request('/api/demo/start','POST',{name:'blocked'})).status,400);
 const a=await request('/api/demo/start','POST',{}), b=await request('/api/demo/start','POST',{});
 assert.equal(a.status,201);assert.equal(b.status,201);assert.notEqual(a.data.user.id,b.data.user.id);
 const ta=a.data.token,tb=b.data.token;
 const date=new Date().toISOString().slice(0,10);
 assert.equal((await request('/api/reports?date='+date,'GET',undefined,ta)).data.daily.count,1);
 assert.equal((await request('/api/readings','GET')).status,401);
 const c=await request('/api/readings','POST',{date,slot:'After lunch',value:135},ta);
 assert.equal(c.status,201);const id=c.data.reading.id;
 assert.equal((await request('/api/readings','POST',{date,slot:'After lunch',value:135},ta)).status,409);
 assert.equal((await request('/api/readings','POST',{date,slot:'After dinner',value:99e4},ta)).status,400);
 assert.equal((await request('/api/readings/'+id,'PUT',{date,slot:'After lunch',value:140},tb)).status,404);
 assert.equal((await request('/api/readings/'+id,'DELETE',undefined,tb)).status,404);
 assert.equal((await request('/api/readings/'+id,'PUT',{date,slot:'After lunch',value:140},ta)).status,200);
 assert.equal((await request('/api/reports/range?start='+date+'&end='+date,'GET',undefined,ta)).data.count,2);
 assert.equal((await request('/api/reports?date='+date,'GET',undefined,tb)).data.daily.count,1);
 assert.equal((await request('/api/readings/'+id,'DELETE',undefined,ta)).status,204);
 assert.equal((await request('/api/reports?date='+date,'GET',undefined,ta)).data.daily.count,1);
 console.log('PASS actual PostgreSQL synthetic session, authorization isolation, CRUD, daily/range reports and validation.');
} finally {
 await pool.end();
 await new Promise(resolve=>srv.close(resolve));
}
