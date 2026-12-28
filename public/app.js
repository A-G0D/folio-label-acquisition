const $ = selector=>document.querySelector(selector)
const key='folio:run:1'
const page=$('#page')
const policyNames={margin:'Uncertainty',diversity:'Diversity',random:'Random',defer:'Defer uncertain scans'}
const hints={margin:'Review the smallest gaps between the top two scores.',diversity:'Pick scans farthest from the labeled set and earlier picks.',random:'Take a repeatable shuffle of the eligible pool.',defer:'Review the four smallest score gaps in every eight. The model labels the other four automatically.'}
const pct=v=>(v*100).toFixed(2)+'%'
const signed=v=>(v>0?'+':'')+v.toFixed(2)
const fmt=v=>v.toLocaleString('en-US')
const digit=v=>Number.isInteger(v)&&v>=0&&v<=9
let info, input, view, draft=[], cursor=0, busy=false, chosen=16
function warn(message=''){
  $('#notice').hidden=!message
  $('#notice').textContent=message
}
function save(){
  try {
    if(input) localStorage.setItem(key,JSON.stringify({input,draft,cursor}))
    else localStorage.removeItem(key)
  } catch {warn('Browser storage unavailable. Keep this tab open until you export.')}
}
function steps(n){
  $('nav').innerHTML=['Audit & plan','Review & retrain','Compare & export'].map((label,i)=>
    `<span ${i===n?'aria-current="step"':''} class="${i<n?'done':''}"><b>${i<n?'✓':'0'+(i+1)}</b>${label}</span>`).join('<i></i>')
  $('#restart').hidden=!input
}
function bitmap(image){
  return `<canvas width="32" height="32" data-scan="${image}" aria-label="Handwritten scan"></canvas>`
}
function draw(){
  for(const canvas of page.querySelectorAll('canvas')){
    const ctx=canvas.getContext('2d'), bytes=atob(canvas.dataset.scan)
    ctx.fillStyle='#193832'
    for(let k=0;k<1024;k++) if(bytes.charCodeAt(k>>3)&(128>>(k%8))) ctx.fillRect(k%32,k>>5,1,1)
  }
}
function audit(){
  steps(0)
  const {seed,pool,test,report,examples,flagged}=info
  const across=report.matches.filter(m=>m.cross).length
  const exact=report.matches.filter(m=>!m.pixels).length
  page.innerHTML=`
    <div class="intro"><h1>Build a review run</h1>
    <p>Check the split, then choose which handwritten digits to label.</p></div>
    <div class="grid">
    <article>
      <div class="row"><h2>Split audit</h2><span class="pill">✓ Filter applied</span></div>
      <div class="gallery">${examples.map(x=>'<div>'+bitmap(x)+'</div>').join('')}</div>
      <div class="row caption"><span>Training sample</span><span>32 × 32 px</span></div>
      <div class="stats">${[[seed,'Seed labels'],[pool,'Available'],[test,'Held out']].map(([v,label])=>`<div><strong>${fmt(v)}</strong>${label}</div>`).join('')}</div>
      <div class="flag"><strong>${report.blocked.length} scans quarantined</strong>
      <p>${across} cross-split pairs and ${report.matches.length-across} development pairs look similar. ${exact} exact matches. Similarity alone cannot prove leakage.</p></div>
      <details><summary>Inspect all ${report.matches.length} pairs</summary>
      <p>${fmt(report.comparisons)} comparisons. Up to ${report.radius} differing pixels out of 1,024 triggers quarantine on the development side. The fixed test set keeps all its records. Only excluded development scans are pictured.</p>
      <table><thead><tr><th>Excluded</th><th>Neighbor</th><th>Pixels Δ</th></tr></thead><tbody>
      ${report.matches.map(m=>`<tr><td>${bitmap(flagged[m.left])} ${m.left}</td><td>${m.right}</td><td>${m.pixels}</td></tr>`).join('')}</tbody></table>
      <p>IDs beginning with tra belong to development. IDs beginning with windep belong to the writer-independent test.</p></details>
    </article>
    <article class="plan"><h2>Review plan</h2>
    <fieldset><legend>Manual review budget</legend>
    <div class="budgets">${info.budgets.map(n=>`<label><input type="radio" name="budget" value="${n}" ${n===8?'checked':''}><span>${n}</span></label>`).join('')}</div>
    <p id="cost"></p></fieldset>
    <fieldset><legend>Acquisition strategy</legend>
    ${info.policies.map(p=>`<label class="policy"><input type="radio" name="policy" value="${p}" ${p==='margin'?'checked':''}><span><strong>${policyNames[p]}</strong>${hints[p]}</span></label>`).join('')}</fieldset>
    <button id="start" class="primary wide">Start review <span>→</span></button>
    </article></div>`
  draw()
  const budget=()=>Number($('[name=budget]:checked').value)
  const cost=()=>$('#cost').textContent=$('[name=policy]:checked').value==='defer'
    ? `${budget()*2} scans · ${budget()} manual · ${budget()} automatic. Each “Unsure” costs one review and removes one training label.`
    : budget()/info.batchSize+' batches of four · '+(seed+budget())+' labels after training'
  page.onchange=cost
  cost()
  $('#start').onclick=()=>request({protocol:info.protocol,budget:budget(),policy:$('[name=policy]:checked').value,edits:[]})
}
async function request(next,restore){
  if(busy)return
  warn()
  busy=true
  page.inert=true
  $('#restart').disabled=true
  try{
    const res=await fetch('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(next)})
    if(!res.ok)throw Error()
    const response=await res.json()
    input=next
    view=response
    const defer=next.policy==='defer'
    const valid=Array.isArray(restore?.draft)&&restore.draft.length===4&&restore.draft.every(x=>x===null||digit(x)||(defer&&x==='skip'))
    draft=valid?restore.draft:Array(4).fill(null)
    cursor=valid&&[0,1,2,3].includes(restore.cursor)?restore.cursor:0
    page.onchange=null
    if(view.receipt) results()
    else review()
    save()
    window.scrollTo(0,0)
  }catch{
    if(restore) {audit();$('#restart').hidden=false}
    warn('Run could not be loaded. Check the local server and try again. Start a new run to discard an invalid session.')
  }finally{busy=false;page.inert=false;$('#restart').disabled=false}
}
function review(){
  steps(1)
  const {batch,trained}=view
  const {edits,budget,policy}=input
  const defer=policy==='defer'
  const current=batch[cursor]
  const count=draft.filter(v=>v!==null).length
  const final=edits.length+4===budget
  page.innerHTML=`
    <div class="intro row"><div><h1>Review the digits</h1><p>${policyNames[policy]} · Batch ${edits.length/4+1} of ${budget/4} · ${trained} training labels</p></div>
    <div class="progress"><strong>${edits.length+count} / ${budget} reviewed</strong><progress value="${edits.length+count}" max="${budget}"></progress></div></div>
    <div class="grid review"><article>
      <div class="row"><h2>Scan ${cursor+1} of 4</h2><code>${current.id}</code></div>
      <div class="scan">${bitmap(current.image)}</div>
      <div class="row"><strong>${defer?'Manual review · guess hidden':'Model guess <b class="guess">'+current.guess+'</b>'}</strong>
      <span class="caption">${policy==='diversity'?'Nearest distance² '+current.distanceSquared:'Score gap '+current.margin.toFixed(4)}</span></div>
      <p>Choose the digit you see. ${policy==='diversity'?'Distance measures how far this scan is from its nearest selected neighbor in block features.':'The score gap measures the difference between the two highest scores.'}</p>
      <div class="keys">${Array.from({length:10},(_,n)=>`<button aria-pressed="${draft[cursor]===n}" data-label="${n}">${n}</button>`).join('')}</div>
      ${defer?`<button id="unsure" class="wide" aria-pressed="${draft[cursor]==='skip'}">Unsure · exclude this scan</button>
      <p>This uses one review. The model will learn nothing from this scan. You can revise before retraining.</p>`:''}
      <p class="caption">Click or press 0–9 to label · ← → to navigate</p>
    </article>
    <article class="plan"><h2>${defer?'Manual review queue':'Current batch'}</h2>
      <p>${defer?'These four scans have the smallest score gaps in this group of eight. Review them without seeing predictions.':'Select any scan to revise a label before retraining.'}</p>
      <div class="queue">${batch.map((r,i)=>`<button class="item" data-index="${i}" aria-current="${cursor===i}">${bitmap(r.image)}<span><code>${r.id}</code><small>${defer?'Gap '+r.margin.toFixed(4):'Guess '+r.guess}</small></span><b>${draft[i]==='skip'?'Excluded':digit(draft[i])?(defer?'Label ':draft[i]===r.guess?'Kept ':'Changed to ')+draft[i]:'Pending'}</b></button>`).join('')}</div>
      ${defer?`<details class="auto"><summary>4 automatic labels this batch</summary><p>These guesses enter training without review. A wider gap can still be wrong.</p>
        <table><thead><tr><th>Scan</th><th>Gap</th><th>Guess</th></tr></thead><tbody>${view.automatic.map(r=>`<tr><td>${r.id}</td><td>${r.margin.toFixed(4)}</td><td>${r.guess}</td></tr>`).join('')}</tbody></table></details>`:''}
      <p class="help">${defer?`${edits.length/4*8+8} scans through this batch · ${view.skipped+draft.filter(v=>v==='skip').length} excluded. Retraining commits your decisions.`:'Retraining commits these four labels.'} ${final?'This final batch unlocks the held-out comparison.':'The updated model will select the next batch.'}</p>
      <button class="primary wide" id="train" ${count!==4?'disabled':''}>${final?'Retrain & compare':'Retrain & continue'} <span>→</span></button>
    </article></div>`
  draw()
  for(const el of page.querySelectorAll('[data-index]'))el.onclick=()=>move(Number(el.dataset.index))
  for(const el of page.querySelectorAll('[data-label]'))el.onclick=()=>choose(Number(el.dataset.label))
  if(defer) $('#unsure').onclick=()=>choose('skip')
  $('#train').onclick=()=>{
    $('#train').textContent='Fitting model…'
    request({...input,edits:edits.concat(batch.map(({id},i)=>({id,label:draft[i]==='skip'?null:draft[i]})))}).then(()=>{
      if(view.batch===batch) review()
    })
  }
}
function move(i){
  cursor=i
  save()
  review()
  page.querySelector('[data-index="'+cursor+'"]').focus({preventScroll:true})
  if($('.scan').getBoundingClientRect().top<0) $('.review').scrollIntoView()
}
function choose(n){
  draft[cursor]=n
  const next=[1,2,3].map(k=>(cursor+k)%4).find(i=>draft[i]===null)
  move(next??cursor)
}
document.addEventListener('keydown',e=>{
  if(busy||!view?.batch||$('dialog').open||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
  if(/^[0-9]$/.test(e.key))choose(Number(e.key))
  else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault()
    move((cursor+(e.key==='ArrowRight'?1:3))%4)
  }
})
function results(){
  steps(2)
  const {receipt}=view
  const {before,after,trail,budget,policy}=receipt.result
  const delta=100*(after.accuracy-before.accuracy)
  const {cost,automatic}=receipt.result
  const changed=trail.filter(r=>r.label!==null&&r.label!==r.guess).length
  const errors=(from,to)=>from.predictions.filter((p,i)=>p!==to.predictions[i]).length
  chosen=[8,16,32].includes(budget)?budget:16
  page.innerHTML=`<div class="row intro"><div><h1>Held-out results</h1>
    <p>${policyNames[policy]} · ${budget} reviews · ${changed} ${cost?'labels differed from hidden guesses':'guesses changed'}</p></div>
    <button class="primary" id="export">Export run ↓</button></div>
    ${cost?`<div class="flag accounting"><strong>${cost.screened} screened · ${cost.reviews} review slots spent</strong><p>${cost.manualLabels} manual labels + ${cost.automaticLabels} automatic labels entered training. ${cost.skipped} unresolved scans were excluded and charged.</p></div>`:''}
    <article><div class="row"><h2>Accuracy on ${fmt(after.total)} scans</h2>
    <span class="pill ${delta<0?'minus':''}">${signed(delta)} pp</span></div>
    <div class="scores">${[before,after].map((m,i)=>`<div><span>${i?'Retrained':'Seed model'}</span><strong>${pct(m.accuracy)}</strong><progress max="1" value="${m.accuracy}"></progress>
    <p>${fmt(m.correct)} correct · ${m.macroF1.toFixed(4)} macro F1</p></div>`).join('')}</div>
    <p>${errors(before,after)} predictions changed. The same writer-independent test set is used for both models. Repeated runs risk tuning to this test.</p>
    <details><summary>Correct predictions by digit</summary><table><thead><tr><th>Digit</th><th>Support</th><th>Before</th><th>After</th></tr></thead><tbody>
    ${before.confusion.map((r,i)=>`<tr><td>${i}</td><td>${r.reduce((a,b)=>a+b)}</td><td>${r[i]}</td><td>${after.confusion[i][i]}</td></tr>`).join('')}</tbody></table></details>
    <details><summary>Review log & replay</summary><p>The JSON includes your labels, fitted model, audit, both sets of predictions and data attribution. Run <code>node tools/replay.mjs FILE</code> with the exported file in this release.</p>
    <table><thead><tr><th>Scan</th><th>Guess</th><th>Label</th></tr></thead><tbody>${trail.map(t=>`<tr><td>${t.id}</td><td>${t.guess}</td><td>${t.label??'Excluded'}</td></tr>`).join('')}</tbody></table></details>
    ${cost?`<details><summary>Automatic training labels</summary><table><thead><tr><th>Scan</th><th>Gap</th><th>Label</th></tr></thead><tbody>${automatic.map(r=>`<tr><td>${r.id}</td><td>${r.margin.toFixed(4)}</td><td>${r.label}</td></tr>`).join('')}</tbody></table></details>`:''}</article>
    ${cost?deferralStudy():''}
    <article class="study"><div class="row"><h2>Annotation stress study</h2><select aria-label="Study budget">${[8,16,32].map(b=>`<option ${b===chosen?'selected':''} value="${b}">${b} labels</option>`).join('')}</select></div>
    <p>Separate simulation across five starts. Mean accuracy change ± sample SD in percentage points from each starting model.</p>
    <div id="study"></div><p>Clean uses dataset answers. Noise changes one answer per batch. Accept uses every guess. All arms share one test set. These simulations cannot predict your labeling accuracy.</p></article>`
  $('#export').onclick=()=>{
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(receipt)+'\n'],{type:'application/json'}))
    link.download='folio-'+receipt.sha256.slice(0,12)+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  $('select').onchange=e=>{chosen=Number(e.target.value);study()}
  study()
}
function deferralStudy(){
  const names={blind:'Blind',defer:'Defer',skip:'Defer, skip 4',random:'Random',manual:'Manual only',full:'Full'}
  const rows=view.deferral
  const blind=rows.find(r=>r.arm==='blind')
  return `<article class="study"><h2>When did deferral help?</h2>
  <p>Separate simulation on 128 development scans. Mean accuracy across eight starts, with 32 candidates per run. Noise changes one in four manual decisions before exclusions.</p>
  <table id="deferral"><thead><tr><th>Rule</th><th>Reviews</th><th>Clean</th><th>Noisy</th></tr></thead><tbody>
  ${rows.filter(r=>!r.noisy).map(r=>`<tr><td>${names[r.arm]}</td><td>${r.spent}</td><td>${pct(r.accuracy)}</td><td>${r===blind?'—':pct(rows.find(t=>t.arm===r.arm&&t.noisy).accuracy)}</td></tr>`).join('')}
  </tbody></table><p>Clean deferral matched full review on average at half the manual cost. With noise it fell below blind acceptance. These simulations share one validation split and cannot guarantee a gain.</p></article>`
}
function study(){
  $('#study').innerHTML=`<table><thead><tr><th>Strategy</th><th>Clean</th><th>Noise</th><th>Accept</th></tr></thead><tbody>${info.policies.filter(p=>p!=='defer').map(p=>`<tr><td>${policyNames[p]}</td>${view.summary.filter(x=>x.policy===p&&x.budget===chosen).map(x=>`<td>${signed(x.changePP)} <small>± ${x.sdPP.toFixed(2)}</small></td>`).join('')}</tr>`).join('')}</tbody></table>`
}
$('#restart').onclick=()=>$('dialog').showModal()
$('#cancel').onclick=()=>$('dialog').close()
$('#clear').onclick=()=>{
  $('dialog').close()
  input=view=null
  warn()
  save()
  audit()
  window.scrollTo(0,0)
}
try{
  info=await (await fetch('/api/audit')).json()
  let stored
  try{stored=JSON.parse(localStorage.getItem(key))}catch{warn('No readable saved session.')}
  if(stored?.input) await request(stored.input,stored)
  else audit()
}catch{warn('Cannot load dataset. Check the local server and reload.')}
