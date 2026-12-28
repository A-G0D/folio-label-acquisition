import {writeFileSync} from 'node:fs'
import {fit,evaluate} from '../lib/learner.mjs'
import {hash,credit,load,start,candidates,held,fingerprint} from '../lib/data.mjs'
import {acquire,policies,protocol} from '../lib/run.mjs'

const labels={...load('oracle.json'),...Object.fromEntries(start.map(r=>[r.id,r.label]))}
const features=[...start,...candidates].map(({id,x})=>({id,x}))
function score(model) {
  const {correct,total,accuracy,macroF1}=evaluate(model,held)
  return {correct,total,accuracy,macroF1}
}
const runs=[]
for(let s=0;s<5;s++) {
  const order=features.map(r=>({...r,key:hash('start/'+s+'/'+r.id)}))
  if(s) order.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0)
  const initial=fit(order.slice(0,96).map(({id,x})=>({id,x,label:labels[id]})))
  const pool=order.slice(96)
  const index=new Map(pool.map(r=>[r.id,r.x]))
  const before=score(initial)
  for(const policy of policies) for(const arm of ['clean','noise','accept']) {
    let model=initial
    const trail=[], checkpoints=[]
    for(let b=0;b<8;b++) {
      const batch=acquire(model,pool,policy,String(s))
      const reviews=batch.map(({id,guess},j)=>{
        const flip=arm==='noise' && j===(s+b)%4
        const label=arm==='accept'?guess:(labels[id]+Number(flip))%10
        trail.push({id,guess,label})
        return {id,x:index.get(id),label}
      })
      model=fit(model.rows.concat(reviews))
      if([8,16,32].includes(trail.length)) checkpoints.push({budget:trail.length,...score(model)})
    }
    runs.push({s,policy,arm,before,trail,checkpoints})
  }
}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
const sd=a=>Math.sqrt(a.reduce((sum,v)=>sum+(v-mean(a))**2,0)/(a.length-1))
const summary=[]
for(const budget of [8,16,32]) for(const arm of ['clean','noise','accept']) for(const policy of policies) {
  const group=runs.filter(r=>r.policy===policy && r.arm===arm)
  const scoreAt=r=>r.checkpoints.find(c=>c.budget===budget)
  const base=(s,p)=>scoreAt(runs.find(r=>r.s===s && r.policy===p && r.arm==='clean')).accuracy
  const acc=group.map(r=>scoreAt(r).accuracy)
  const delta=group.map((r,i)=>100*(acc[i]-r.before.accuracy))
  summary.push({budget,arm,policy,accuracy:mean(acc),macroF1:mean(group.map(r=>scoreAt(r).macroF1)),
    changePP:mean(delta),sdPP:sd(delta),minPP:Math.min(...delta),maxPP:Math.max(...delta),
    vsCleanRandomPP:mean(group.map((r,i)=>100*(acc[i]-base(r.s,'random')))),
    vsCleanPolicyPP:mean(group.map((r,i)=>100*(acc[i]-base(r.s,policy))))})
}
const body=JSON.stringify({credit,protocol,fingerprint,runs,summary})+'\n'
if(process.argv.includes('--check')){
  const {readFileSync}=await import('node:fs')
  if(readFileSync(new URL('../study/results.json',import.meta.url),'utf8')!==body) throw Error('Study mismatch')
  console.log('All study outputs reproduced')
} else {
  writeFileSync(new URL('../study/results.json',import.meta.url),body)
  console.log(hash(body))
}
