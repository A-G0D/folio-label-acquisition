import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import http from 'node:http'

test('only public assets, audit and validated runs are served',async t=>{
  const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0'}})
  t.after(()=>child.kill())
  const url=(await once(child.stdout,'data'))[0].toString().trim()
  const audit=await (await fetch(url+'/api/audit')).json()
  assert.equal(audit.test,1797)
  assert.equal(audit.pool,387)
  for(const path of ['/data/oracle.json','/data/test.json','/study/results.json','/.git/config','/server.mjs','/api/run'])
    assert.equal((await fetch(url+path)).status,404)
  const badHost=await new Promise((resolve,reject)=>{
    http.get(url,{headers:{host:'invalid.test'}},res=>resolve(res.statusCode)).on('error',reject)
  })
  assert.equal(badHost,403)
  const post=(body,headers={})=>fetch(url+'/api/run',{method:'POST',body,
    headers:{'Content-Type':'application/json',...headers}})
  assert.equal((await post('{')).status,400)
  assert.equal((await post('[]')).status,400)
  assert.equal((await post(' '.repeat(8200))).status,413)
  assert.equal((await post('{}',{'Content-Type':'text/plain'})).status,415)
  assert.equal((await post('{}',{Origin:'https://invalid.test'})).status,403)
  const queue=await (await post(JSON.stringify({protocol:audit.protocol,policy:'margin',budget:4,edits:[]}))).json()
  assert.deepEqual(Object.keys(queue).sort(),['batch','trail','trained'])
  assert.equal(queue.batch.length,4)
  for(const r of queue.batch) assert.deepEqual(Object.keys(r).sort(),['guess','id','image','margin'])
})
