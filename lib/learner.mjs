// Adapted from Inkstep under MIT. See notices/Inkstep-LICENSE.
export const recipe = Object.freeze({
  version: 'inkstep-krr-1', features: '32x32 bits -> 8x8 sums of 4x4 blocks',
  denominator: 1800, ridge: 0.12, precision: 1e9
})
export function features(image) {
  const bytes = atob(image)
  if (bytes.length !== 128 || btoa(bytes) !== image) throw Error('Expected 32×32 bitmap')
  const x = Array(64).fill(0)
  for (let i=0; i<128; i++) {
    const index = (i >> 4)*8 + (i % 4)*2
    const byte = bytes.charCodeAt(i)
    for (let bit=0; bit<8; bit++) x[index + (bit>>2)] += (byte >> (7-bit)) & 1
  }
  return x
}

export function decode({image, ...row}) {
  return {...row, x:features(image)}
}

function kernel(a,b) {
  let d = 0
  for (let i=0; i<64; i++) d += (a[i]-b[i])**2
  return Math.exp(-d / recipe.denominator)
}
function digit(n) { return Number.isInteger(n) && n >= 0 && n <= 9 }

export function fit(rows) {
  const n = rows.length
  if (!n || new Set(rows.map(r=>r.id)).size !== n || rows.some(r =>
    !digit(r.label) || r.x.length !== 64 || r.x.some(v=>!Number.isInteger(v)||v<0||v>16)))
    throw Error('Invalid training matrix')
  const L = rows.map((_,i)=>new Float64Array(i+1))
  const weights = rows.map(r => Array.from({length:10},(_,c)=>Number(c===r.label)))
  for (let i=0; i<n; i++) {
    for (let j=0; j<=i; j++) {
      let t = i===j ? 1+recipe.ridge : kernel(rows[i].x,rows[j].x)
      for (let k=0; k<j; k++) t -= L[i][k]*L[j][k]
      L[i][j] = i===j ? Math.sqrt(t) : t/L[j][j]
    }
    for (let c=0; c<10; c++) {
      for (let k=0; k<i; k++) weights[i][c] -= L[i][k]*weights[k][c]
      weights[i][c] /= L[i][i]
    }
  }
  for (let i=n-1; i>=0; i--) {
    for (let c=0; c<10; c++) {
      for (let k=i+1; k<n; k++) weights[i][c] -= L[k][i]*weights[k][c]
      weights[i][c] /= L[i][i]
    }
  }
  return {recipe,rows,weights:weights.map(w=>w.map(v=>Math.round(v*recipe.precision)))}
}

export function predict(model,x) {
  const scores = Array(10).fill(0)
  for (let i=0; i<model.rows.length; i++) {
    const k = kernel(x,model.rows[i].x)
    for (let c=0; c<10; c++) scores[c] += k*model.weights[i][c]
  }
  // Rounded scores and ascending digit tie break make review order repeatable.
  const ranked = scores.map((v,label)=>({label,score:Math.round(v)/recipe.precision}))
    .sort((a,b)=>b.score-a.score || a.label-b.label)
  return {guess:ranked[0].label,margin:Math.round((ranked[0].score-ranked[1].score)*1e9)/1e9,ranked}
}

export function evaluate(model,rows) {
  if (!rows.length) throw Error('Empty evaluation set')
  const confusion = Array.from({length:10},()=>Array(10).fill(0))
  const predictions = []
  let correct = 0
  for (const {x,label} of rows) {
    const {guess} = predict(model,x)
    confusion[label][guess]++
    predictions.push(guess)
    if (guess===label) correct++
  }
  const f1 = confusion.map((row,c)=>{
    const support = row.reduce((a,b)=>a+b,0)
    const predicted = confusion.reduce((a,r)=>a+r[c],0)
    return 2*row[c]/(support+predicted || 1)
  })
  return {correct,total:rows.length,accuracy:correct/rows.length,
    macroF1:f1.reduce((a,b)=>a+b,0)/10,confusion,
    predictions}
}

