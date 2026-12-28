// Deliberately no import of the application dataset, server, or official test.
import {readFileSync,writeFileSync} from 'node:fs'
import {load,credit,hash,audit} from '../lib/source.mjs'
import {fit,decode,evaluate} from '../lib/learner.mjs'
import {shuffled,route,commitWindow} from '../lib/deferral.mjs'

const {seed,pool}=load('train.json')
const oracle={...load('oracle.json'),...Object.fromEntries(seed.map(r=>[r.id,r.label]))}
const dev=[...seed,...pool]
const report=audit(dev,[])
const rows=shuffled(dev.filter(r=>!report.blocked.includes(r.id)),'validation')
  .map(({id,image})=>decode({id,image}))
const labeled=r=>({...r,label:oracle[r.id]})
const validation=rows.slice(0,128).map(labeled)
const scores=model=>{
  const {accuracy,macroF1,correct}=evaluate(model,validation)
  return {accuracy,macroF1,correct}
}
const starts=[]
const arms=['blind','defer','skip','random','manual','full']
for(const s of [11,23,37,53,71,89,107,131]) {
  const order=shuffled(rows.slice(128),'queue/'+s)
  const initial=fit(order.slice(0,96).map(labeled))
  const runs=[]
  for(const arm of arms) for(const noisy of arm==='blind'?[false]:[false,true]) {
    let model=initial
    const manual=[],automatic=[]
    for(let b=0;b<4;b++){
      const window=order.slice(96+8*b,104+8*b)
      const plan=route(model,window,arm)
      const edits=plan.manual.map(({id},j)=>{
        const flip=noisy && j%4===(s+b)%4
        return {id,label:arm==='skip'&&j===0?null:(oracle[id]+Number(flip))%10}
      })
      const update=commitWindow(model,window,plan,edits)
      model=update.model
      manual.push(...update.manual)
      automatic.push(...update.automatic)
    }
    const submitted=manual.filter(r=>r.label!==null)
    runs.push({arm,noisy,manual,automatic,spent:manual.length,skipped:manual.length-submitted.length,
      wrong:submitted.filter(r=>r.label!==oracle[r.id]).length,
      autoCorrect:automatic.filter(r=>r.label===oracle[r.id]).length,...scores(model)})
  }
  starts.push({s,initial:initial.rows.map(r=>r.id),stream:order.slice(96,128).map(r=>r.id),
    before:scores(initial),runs})
}
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
function paired(a){
  return {values:a,mean:mean(a),sd:Math.sqrt(a.reduce((s,v)=>s+(v-mean(a))**2,0)/(a.length-1)),
    wins:a.filter(v=>v>0).length,ties:a.filter(v=>v===0).length,losses:a.filter(v=>v<0).length}
}
const summary=starts[0].runs.map(({arm,noisy},index)=>{
  const series=starts.map(r=>r.runs[index])
  const vs=target=>paired(series.map((r,i)=>{
    const base=target==='before'?starts[i].before:starts[i].runs.find(t=>t.arm===target&&
      (target==='blind'||t.noisy===noisy))
    return 100*(r.accuracy-base.accuracy)
  }))
  const avg=f=>mean(series.map(f))
  return {arm,noisy,spent:series[0].spent,skipped:series[0].skipped,wrong:avg(r=>r.wrong),
    autoAccuracy:series[0].automatic.length?avg(r=>r.autoCorrect/r.automatic.length):null,
    accuracy:avg(r=>r.accuracy),macroF1:avg(r=>r.macroF1),vsBlind:vs('blind'),vsSeed:vs('before'),
    vsRandom:vs('random'),vsManual:vs('manual'),vsFull:vs('full')}
})
const path=new URL('../study/deferral/results.json',import.meta.url)
const body=JSON.stringify({credit,inputs:['train.json','oracle.json'].map(name=>[name,hash(readFileSync(new URL('../data/'+name,import.meta.url)))]),
  report,validation:validation.map(r=>r.id),starts,summary})+'\n'
if(process.argv.includes('--check')){
  if(readFileSync(path,'utf8')!==body) throw Error('Deferral study mismatch')
  console.log('Reproduced 88 development runs')
} else {
  writeFileSync(path,body)
  console.log(hash(body))
}
