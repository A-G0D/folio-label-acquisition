import {predict,fit} from './learner.mjs'
import {hash} from './source.mjs'

export function shuffled(rows,prefix) {
  const keyed=rows.map(row=>({row,key:hash(prefix+'/'+row.id)}))
  return keyed.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0).map(({row})=>row)
}

// One eight-scan window, independent of labels. Four separate manual decisions.
export function route(model,window,arm='defer') {
  if(window.length!==8) throw Error('Expected eight scans')
  const scored=window.map(({id,x})=>{
    const {guess,margin}=predict(model,x)
    return {id,guess,margin}
  })
  if(arm==='blind') return {manual:[],automatic:scored}
  if(arm==='full') return {manual:scored,automatic:[]}
  if(arm!=='random') scored.sort((a,b)=>a.margin-b.margin || a.id.localeCompare(b.id,'en'))
  return {manual:scored.slice(0,4),automatic:arm==='manual'?[]:scored.slice(4)}
}

export function commitWindow(model,window,plan,edits) {
  if(plan.manual.length!==edits.length) throw Error('Missing decision')
  const manual=plan.manual.map((r,i)=>{
    const e=edits[i]
    if(!e||e.id!==r.id||Object.keys(e).length!==2||
       !(e.label===null||(Number.isInteger(e.label)&&e.label>=0&&e.label<=9)))
      throw Error('Invalid manual decision')
    return {...r,label:e.label}
  })
  const automatic=plan.automatic.map(r=>({...r,label:r.guess}))
  const added=[...manual,...automatic].filter(r=>r.label!==null)
    .map(({id,label})=>({id,x:window.find(r=>r.id===id).x,label}))
  return {manual,automatic,model:fit([...model.rows,...added])}
}
