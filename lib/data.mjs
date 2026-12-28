import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { decode } from './learner.mjs'

export const hash = value => createHash('sha256').update(value).digest('hex')
export const fingerprint = '472fbc82c4a88349511ba88eb529a1f3204452d0f9e100ee1a81827b85925ff1'
export const credit = 'E. Alpaydin & C. Kaynak (1998). Optical Recognition of Handwritten Digits. UCI Machine Learning Repository. https://doi.org/10.24432/C50P49 • CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ • Folio subset, repacking, filtering, block features, annotations, model and evaluation. No endorsement implied.'

function read(name, expected) {
  const bytes = readFileSync(new URL('../data/' + name, import.meta.url))
  if (hash(bytes) !== expected) throw Error('Dataset integrity failure')
  return JSON.parse(bytes)
}

export const manifest = read('manifest.json', fingerprint)
export const load = name => read(name, manifest.files[name])
const ones = Uint8Array.from({length:256}, (_,n)=>n.toString(2).replaceAll('0','').length)

export function audit(dev, test, radius = 51) {
  const rows = dev.concat(test)
  if (new Set(rows.map(r=>r.id)).size !== rows.length) throw Error('Duplicate ID')
  const bits = rows.map(r=>Buffer.from(r.image,'base64'))
  const blocked = new Set(), matches = []
  let comparisons = 0
  // Compare each development record with subsequent records, including all test scans.
  for (let i=0; i<dev.length; i++) {
    for (let j=i+1; j<rows.length; j++) {
      comparisons++
      let d=0
      for (let k=0; k<128 && d<=radius; k++) d+=ones[bits[i][k]^bits[j][k]]
      if (d>radius) continue
      blocked.add(rows[i].id)
      if (j<dev.length) blocked.add(rows[j].id)
      matches.push({left:rows[i].id,right:rows[j].id,cross:j>=dev.length,pixels:d})
    }
  }
  return {radius, comparisons, matches:matches.sort((a,b)=>a.pixels-b.pixels), blocked:[...blocked].sort()}
}

const {seed,pool}=load('train.json')
const test=load('test.json')
export const scans = new Map([...seed,...pool].map(r=>[r.id,r.image]))
export const report = audit([...seed,...pool],test)
const keep = rows => rows.filter(r=>!report.blocked.includes(r.id)).map(decode)
export const start = keep(seed)
export const candidates = keep(pool)
export const held = test.map(decode)
