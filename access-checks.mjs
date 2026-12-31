import assert from 'node:assert/strict'
import {createAether} from './server.mjs'
let now=Date.parse('2026-12-30T18:29:00Z')
let calls=0
let outage=false
class Router {
  constructor(key){this.key=key;this.fallbacks=new Set()}
  async init(){if(this.key==='invalid')throw Error('Check your Produck key.')
    if(outage==='gateway')throw Error('Router 504 gateway timeout')}
}
async function lookup(router,provider,query){
  if(provider==='local')return [{url:'local-answer',scores:[1]}]
  calls++
  if(outage)throw Error('Produck unavailable')
  if(query==='empty')return []
  return [{url:'https://example.org/'+provider,source:provider,title:router.key==='own'?'Personal':'Shared'}]
}
const app=createAether({site:'http://127.0.0.1:0',ownerKey:'sponsor',integration:async()=>({Router,lookup}),clock:()=>now})
await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
const origin='http://127.0.0.1:'+app.address().port
function browser(){
  const jar=new Map()
  return async(path,body)=>{
    const r=await fetch(origin+path,{method:body?'POST':'GET',body:JSON.stringify(body),
      headers:{origin,'content-type':'application/json',cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')}})
    for(const row of r.headers.getSetCookie()){
      const [key,value]=row.split(';')[0].split('=')
      jar.set(key,value)
    }
    return {status:r.status,...await r.json()}
  }
}
try{
  const user=browser(), other=browser()
  const find=(query,personal=false)=>user('/search',{query,personal})
  assert.equal((await user('/status')).remaining,5)
  assert.equal((await other('/status')).remaining,5)
  assert.equal((await find('empty')).remaining,5)
  for(let i=1;i<=4;i++)assert.equal((await find('topic '+i)).remaining,5-i)
  const concurrent=await Promise.all([find('topic 5'),find('topic 6')])
  assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,429])
  const before=calls
  assert.equal((await find('topic 7')).limit,true)
  assert.equal((await find('topic  1')).cached,true)
  assert.equal((await find('answer:{}')).status,200)
  assert.equal(calls,before)
  assert.equal((await other('/status')).remaining,5)
  assert.equal((await user('/connect',{key:'invalid'})).status,502)
  assert.equal((await user('/connect',{key:'own'})).personal,true)
  assert.equal((await find('topic 1',true)).items[0].title,'Personal')
  assert.equal((await other('/search',{query:'topic 1'})).items[0].title,'Shared')
  assert.equal((await user('/disconnect',{})).remaining,0)
  assert.equal((await find('topic 9')).status,429)
  now+=61000
  assert.equal((await user('/status')).remaining,5)
  await user('/connect',{key:'own'})
  now+=1800001
  assert.equal((await find('expired',true)).status,409)
  assert.equal((await user('/status')).remaining,5)
  const first=await find('research:rainfall')
  now+=610001
  for(const mode of ['gateway','providers']){
    outage=mode
    const copy=await find('research:rainfall')
    assert.equal(copy.stale,true)
    assert.equal(copy.retrievedAt,first.retrievedAt)
    assert.equal(copy.remaining,4)
    assert.match(copy.warnings[0],/saved copy/)
    assert.equal((await other('/search',{query:'research:rainfall'})).stale,undefined)
    assert.equal((await find('research:other')).stale,undefined)
  }
  now+=3600000
  assert.equal((await find('research:rainfall')).stale,undefined)
  console.log('Gateway and provider outage, isolation, refund and stale expiry passed')
  console.log('Passed: daily quota, concurrency, cache, isolation, personal key, disconnect, IST reset and expiry')
}finally{app.close()}
