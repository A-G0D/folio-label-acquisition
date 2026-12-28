import {fit,predict,evaluate} from './learner.mjs'
import {hash,manifest,fingerprint,credit,start,candidates,held,report,scans} from './data.mjs'

import {shuffled,route,commitWindow} from './deferral.mjs'

export const policies = ['margin','diversity','random']
export const budgets = [4,8,12,16,24,32]
export const protocol = 'folio-1'
export const batchSize = 4
const order = (a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0

function distance(a,b) {
  let sum = 0
  for (let i=0; i<64; i++) sum += (a[i]-b[i])**2
  return sum
}

export function acquire(model, pool, policy, salt='0') {
  const used = new Set(model.rows.map(r=>r.id))
  const available = pool.filter(r=>!used.has(r.id))
  if (available.length<batchSize || !policies.includes(policy)) throw Error('Invalid acquisition')
  const describe = row => {
    const {guess,margin}=predict(model,row.x)
    return {id:row.id,guess,margin}
  }
  if (policy==='margin') return available.map(describe)
    .sort((a,b)=>a.margin-b.margin || order(a,b)).slice(0,batchSize)
  if (policy==='random') return available.map(r=>({...r,key:hash(salt+'/'+r.id)}))
    .sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:order(a,b)).slice(0,batchSize).map(describe)
  const ranked = available.map(r=>({...r,d:Math.min(...model.rows.map(t=>distance(t.x,r.x)))}))
  const selected=[]
  while (selected.length<batchSize) {
    ranked.sort((a,b)=>b.d-a.d || order(a,b))
    const next=ranked.shift()
    selected.push({...describe(next),distanceSquared:next.d})
    for (const r of ranked) r.d=Math.min(r.d,distance(next.x,r.x))
  }
  return selected
}

const record = (v,fields) => v && typeof v==='object' && !Array.isArray(v) &&
  Object.keys(v).length===fields.length && fields.every(k=>Object.hasOwn(v,k))

export function run(input) {
  if (!record(input,['protocol','policy','budget','edits']) || input.protocol!==protocol ||
      !(policies.includes(input.policy)||input.policy==='defer') || !budgets.includes(input.budget) ||
      !Array.isArray(input.edits) || input.edits.length>input.budget ||
      input.edits.length%batchSize) throw Error('Invalid run settings')
  const {policy,budget,edits}=input
  const seed=fit(start)
  let model=seed
  if(policy==='defer') return deferred(seed,budget,edits)
  const trail=[]
  for (let i=0;i<edits.length;i+=batchSize) {
    const batch=acquire(model,candidates,policy)
    const added=batch.map((item,k)=>{
      const edit=edits[i+k]
      if (!record(edit,['id','label']) || item.id!==edit.id || !Number.isInteger(edit.label) ||
          edit.label<0 || edit.label>9) throw Error('Invalid review order or label')
      trail.push({...item,label:edit.label})
      return {...candidates.find(r=>r.id===item.id),label:edit.label}
    })
    model=fit(model.rows.concat(added))
  }
  if (trail.length<budget) {
    return {trail,trained:model.rows.length,batch:acquire(model,candidates,policy)
      .map(item=>({...item,image:scans.get(item.id)}))}
  }
  return receipt(seed,model,policy,budget,trail)
}

function receipt(seed,model,policy,budget,trail,extra={}) {
  const result={credit,manifest,fingerprint,protocol,policy,budget,batchSize,report,
    start:start.map(r=>r.id),eligible:candidates.map(r=>r.id),trail,model,...extra,
    before:evaluate(seed,held),after:evaluate(model,held)}
  return {result,sha256:hash(JSON.stringify(result))}
}

function deferred(seed,budget,edits) {
  const stream=shuffled(candidates,'queue/0')
  let model=seed
  const trail=[],automatic=[]
  for(let i=0;i<budget;i+=batchSize) {
    // Advance by encounters, even when a reviewer withheld a label.
    const window=stream.slice(2*i,2*i+8)
    const plan=route(model,window)
    if(i===edits.length) {
      return {trained:model.rows.length,spent:i,skipped:trail.filter(t=>t.label===null).length,
        batch:plan.manual.map(({id,margin})=>({id,margin,image:scans.get(id)})),
        automatic:plan.automatic}
    }
    const update=commitWindow(model,window,plan,edits.slice(i,i+batchSize))
    model=update.model
    trail.push(...update.manual)
    automatic.push(...update.automatic)
  }
  const skipped=trail.filter(t=>t.label===null).length
  return receipt(seed,model,'defer',budget,trail,{automatic,
    routing:'queue/0 • lowest 4 of 8 by gap • hide guesses • charge unresolved',
    cost:{screened:2*budget,reviews:budget,skipped,manualLabels:budget-skipped,
      automaticLabels:automatic.length}})
}
