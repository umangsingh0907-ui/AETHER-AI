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
function browser(jar=new Map(),base=origin){
  return async(path,body)=>{
    const r=await fetch(base+path,{method:body?'POST':'GET',body:JSON.stringify(body),
      headers:{origin:base,'content-type':'application/json',cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')}})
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

// Reopen a real SQLite file, then simulate replacement with an empty instance.
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const dir=mkdtempSync(join(tmpdir(),'aether-quota-'))
const jar=new Map()
async function instance(file,run,ownerKey='test-sponsor'){
  const server=createAether({site:'http://127.0.0.1:0',ownerKey,dbPath:join(dir,file),
    clock:()=>now,integration:async()=>({Router,lookup})})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  try{await run(browser(jar,'http://127.0.0.1:'+server.address().port))}
  finally{await new Promise(resolve=>server.close(resolve))}
}
outage=false
try{
  await instance('invalid.sqlite',async request=>{
    const initial=await request('/status')
    assert.equal(initial.connected,false)
    assert.equal(initial.providerStatus,'configured')
    const denied=await request('/search',{query:'invalid sponsor'})
    assert.equal(denied.providerStatus,'invalid')
    assert.equal(denied.remaining,5)
  },'invalid')
  await instance('original.sqlite',async request=>{
    const ok=await request('/search',{query:'one'})
    assert.equal(ok.connected,true)
    assert.equal(ok.lastVerified,now)
    await request('/search',{query:'two'})
    const empty=await request('/search',{query:'empty'})
    assert.equal(empty.remaining,3)
    assert.equal(empty.providerStatus,'verified','Empty results do not mean the provider is down')
    outage='gateway'
    assert.equal((await request('/search',{query:'outage'})).providerStatus,'unavailable')
    outage=false
    assert.equal((await request('/search',{query:'one'})).connected,false,'Cache must not verify the connection')
  })
  const receipt=jar.get('aetherUsage')
  assert.ok(receipt)
  jar.delete('aetherUsage')
  await instance('original.sqlite',async request=>assert.equal((await request('/status')).remaining,3))
  jar.set('aetherUsage',receipt)
  await instance('replacement.sqlite',async request=>{
    assert.equal((await request('/status')).remaining,3)
    for(let i=0;i<3;i++)await request('/search',{query:'new '+i})
  })
  await instance('fresh.sqlite',async request=>{
    assert.equal((await request('/status')).remaining,0)
    assert.equal((await request('/search',{query:'six'})).status,429)
    now+=86400000
    assert.equal((await request('/status')).remaining,5)
  })
  console.log('Provider states, SQLite reopen, cookie recovery, exhaustion and reset passed')
}finally{rmSync(dir,{recursive:true,force:true})}
