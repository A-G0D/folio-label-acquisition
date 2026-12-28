import {readFileSync,statSync} from 'node:fs'
import {deepStrictEqual} from 'node:assert'
import {run} from '../lib/run.mjs'
try {
  const file=process.argv[2]
  if (statSync(file).size>500000) throw Error()
  const receipt=JSON.parse(readFileSync(file,'utf8'))
  const {protocol,policy,budget,trail}=receipt.result
  const edits=trail.map(({id,label})=>({id,label}))
  const rebuilt=run({protocol,policy,budget,edits})
  if (!rebuilt.result) throw Error()
  deepStrictEqual(receipt,rebuilt)
  console.log('Verified full replay',rebuilt.sha256)
} catch {
  console.error('Cannot verify run. Provide an unchanged, complete Folio export.')
  process.exitCode=1
}
