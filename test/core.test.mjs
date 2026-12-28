import {test} from 'node:test'
import assert from 'node:assert/strict'
import {audit,start,candidates,held,report,load} from '../lib/data.mjs'
import {run,policies,protocol,acquire} from '../lib/run.mjs'
import {fit} from '../lib/learner.mjs'

const initial=()=>({protocol,policy:'margin',budget:8,edits:[]})
const accept=r=>r.batch.map(({id,guess})=>({id,label:guess}))
test('distance boundary, exact duplication and duplicate IDs',()=>{
  const row=(id,n)=>({id,image:Buffer.from('1'.repeat(n).padEnd(1024,'0').match(/.{8}/g).map(s=>parseInt(s,2))).toString('base64')})
  const d=audit([row('a',0)],[row('b',0),row('c',51),row('d',52)])
  assert.deepEqual(d.matches.map(m=>m.pixels),[0,51])
  assert.deepEqual(d.blocked,['a'])
  assert.throws(()=>audit([row('a',0)],[row('a',1)]))
})
test('quarantine before fit, labels separated',()=>{
  assert.deepEqual([start.length,candidates.length,held.length,report.blocked.length],[96,387,1797,17])
  assert.equal(report.matches.filter(x=>x.cross).length,18)
  assert.ok(candidates.every(r=>!('label' in r)))
  assert.ok([...start,...candidates].every(r=>!report.blocked.includes(r.id)))
})
test('all policies are deterministic and stay in budget',()=>{
  for (const policy of policies) {
    const s={...initial(),policy}
    const first=run(s)
    assert.deepEqual(run(s),first)
    assert.equal(first.result,undefined)
    s.edits=accept(first)
    const second=run(s)
    assert.equal(second.trained,100)
    s.edits.push(...accept(second))
    const {result}=run(s)
    assert.equal(new Set(result.model.rows.map(r=>r.id)).size,104)
    assert.equal(result.after.total,held.length)
    assert.equal(result.after.confusion.flat().reduce((a,b)=>a+b),held.length)
  }
})
test('corrections change fit and next margin batch',()=>{
  const s=initial()
  s.edits=accept(run(s))
  const previous=run(s)
  s.edits.forEach(r=>r.label=(r.label+5)%10)
  assert.notDeepEqual(previous.batch.map(r=>r.id),run(s).batch.map(r=>r.id))
  s.edits.push(...accept(run(s)))
  assert.deepEqual(run(s).result.model.rows.slice(-8).map(r=>r.label),s.edits.map(r=>r.label))
})
test('reject partial, over-budget, duplicate, held, quarantine, malformed and extra fields',()=>{
  const s=initial()
  for (const field of [{policy:'other'},{budget:5},{budget:'4'},{protocol:'x'},{foo:0},{edits:[{}]},{edits:Array(12).fill({})}])
    assert.throws(()=>run({...s,...field}))
  s.edits=accept(run(s))
  for (const edit of [{label:10},{label:false},{label:'0'},{label:0.5},{id:s.edits[0].id},
    {id:held[0].id},{id:report.blocked[0]},{id:start[0].id},{extra:true}])
    assert.throws(()=>run({...s,edits:s.edits.map((e,i)=>i===1?{...e,...edit}:e)}))
})
test('no oracle dependency in ranking',()=>{
  const oracle=load('oracle.json')
  for(const p of policies) assert.deepEqual(acquire(fit(start),candidates,p),
    acquire(fit(start),candidates.map(r=>({...r,label:(oracle[r.id]+1)%10})),p))
})
