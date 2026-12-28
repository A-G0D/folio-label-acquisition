import http from 'node:http'
import {readFileSync} from 'node:fs'
import {report,credit,held,start,candidates,hash,scans} from './lib/data.mjs'
import {run,protocol,budgets,policies,batchSize} from './lib/run.mjs'

const read = name=>readFileSync(new URL(name,import.meta.url))
const data = read('./study/results.json')
if(hash(data)!=='241d57ecb5a57e6cf297dce37decc80762d22dadea31d45dd742c7e0ab2d0448') throw Error('Unexpected study')
const {summary}=JSON.parse(data)
const evidence=read('./study/deferral/results.json')
if(hash(evidence)!=='798281cd866a5fe21cf7e22bd7b082fe237835c1ce83f5d7066dc0889aefcc43') throw Error('Unexpected deferral study')
const deferral=JSON.parse(evidence).summary.map(({arm,noisy,spent,accuracy})=>({arm,noisy,spent,accuracy}))
const info={protocol,budgets,policies:[...policies,'defer'],batchSize,credit,report,seed:start.length,
  pool:candidates.length,test:held.length,examples:start.slice(0,14).map(r=>scans.get(r.id)),
  flagged:Object.fromEntries(report.blocked.map(id=>[id,scans.get(id)]))}
const assets=new Map([
  ['/', ['text/html',read('./public/index.html')]],
  ['/style.css',['text/css',read('./public/style.css')]],
  ['/app.js',['text/javascript',read('./public/app.js')]],
  ['/api/audit',['application/json',JSON.stringify(info)]]
])
const server=http.createServer(async(req,res)=>{
  const host='127.0.0.1:'+server.address().port
  function reply(status,body,type='text/plain') {
    res.writeHead(status,{
      'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
    })
    res.end(body)
  }
  if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=='http://'+host))
    return reply(403,'Local requests only')
  if(req.method==='GET' && assets.has(req.url)){
    const [type,body]=assets.get(req.url)
    return reply(200,body,type)
  }
  if(req.method!=='POST'||req.url!=='/api/run') return reply(404,'Missing route')
  if(req.headers['content-type']!=='application/json') return reply(415,'Expected JSON')
  try {
    const chunks=[]
    let size=0
    for await(const chunk of req) {
      size+=chunk.length
      if(size>8192) return reply(413,'Request too large')
      chunks.push(chunk)
    }
    const response=run(JSON.parse(Buffer.concat(chunks).toString('utf8')))
    reply(200,JSON.stringify(response.result?{receipt:response,summary,deferral}:response),'application/json')
  } catch { reply(400,'Invalid run settings or label sequence') }
})
server.listen(Number(process.env.PORT??4317),'127.0.0.1',()=>{
  console.log('http://127.0.0.1:'+server.address().port)
})
