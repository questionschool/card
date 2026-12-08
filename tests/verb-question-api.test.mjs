import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../backend/verb/worker.mjs';

function environment(password) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../backend/verb/schema.sql',import.meta.url),'utf8'));
  const DB = {
    prepare(sql) {
      const statement=db.prepare(sql);
      let params=[];
      return {bind(...values){params=values;return this;},first(){return statement.get(...params);},
        all(){return {results:statement.all(...params)};},run(){return statement.run(...params);}};
    },
    batch(items){db.exec('BEGIN');try{items.forEach(i=>i.run());db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}}
  };
  return {DB,VERB_ADMIN_PASSWORD:password};
}
test('public questions require an active admin session for versioned edits',async()=>{
  const env=environment('private-test-password');
  const call=(path,method='GET',body,token)=>worker.fetch(new Request('https://example.test/api/'+path,{
    method,headers:{'Content-Type':'application/json',...(token?{'X-Verb-Session':token}:{})},body:body&&JSON.stringify(body)
  }),env);
  assert.deepEqual(await (await call('questions')).json(),{questions:[]});
  assert.equal((await call('session','POST',{password:'wrong'})).status,401);
  const {token}=await (await call('session','POST',{password:env.VERB_ADMIN_PASSWORD})).json();
  assert.ok((await call('session','GET',undefined,token)).ok);
  const data={text:'새 질문은 무엇인가요?',revision:0};
  assert.equal((await call('questions/01/question','PUT',data)).status,401);
  assert.equal((await call('questions/01/question','PUT',{...data,revision:4},token)).status,409);
  assert.equal((await call('questions/01/question','PUT',{...data,text:' '},token)).status,400);
  assert.equal((await call('questions/01/question','PUT',data,token)).status,200);
  assert.equal((await call('questions/01/question','PUT',data,token)).status,409);
  assert.equal((await call('questions/01/action','PUT',{text:'어떻게 시작할까요?',revision:0},token)).status,200);
  const rows=(await (await call('questions')).json()).questions;
  assert.equal(rows.length,2);assert.equal(rows.find(r=>r.field==='question').text,data.text);
  const updated=await (await call('questions/01/question','PUT',{text:'바뀐 질문',revision:1},token)).json();
  assert.equal(updated.revision,2);
  assert.equal((await call('session','DELETE',undefined,token)).status,200);
  assert.equal((await call('questions/01/action','PUT',{...data,revision:1},token)).status,401);
});
test('repeated unsuccessful logins are throttled',async()=>{
  const env=environment('test-secret');
  const req=()=>new Request('https://example.test/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:'incorrect'})});
  for(let i=0;i<8;i++)assert.equal((await worker.fetch(req(),env)).status,401);
  assert.equal((await worker.fetch(req(),env)).status,429);
});
