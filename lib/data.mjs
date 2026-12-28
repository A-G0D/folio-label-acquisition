import {decode} from './learner.mjs'
import {load,audit} from './source.mjs'
export * from './source.mjs'

const {seed,pool}=load('train.json')
const test=load('test.json')
export const scans = new Map([...seed,...pool].map(r=>[r.id,r.image]))
export const report = audit([...seed,...pool],test)
const keep = rows => rows.filter(r=>!report.blocked.includes(r.id)).map(decode)
export const start = keep(seed)
export const candidates = keep(pool)
export const held = test.map(decode)
