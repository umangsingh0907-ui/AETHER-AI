import {createServer} from 'node:http'
import {readFile,stat} from 'node:fs/promises'
import {randomUUID,createHash,createHmac,timingSafeEqual} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'

const port=Number(process.env.PORT||process.env.AETHER_PORT||4328)
const deployment=process.env.AETHER_ORIGIN||process.env.RENDER_EXTERNAL_URL
const host=deployment?'0.0.0.0':'127.0.0.1'
const origin=deployment||'http://127.0.0.1:'+port
const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']}
const dayAt=now=>new Date(now+330*60000).toISOString().slice(0,10)
const digest=value=>createHash('sha256').update(value).digest('hex')

async function loadRouter(){
  const integration=new URL('./produck.mjs',import.meta.url)
  integration.searchParams.set('version',(await stat(integration)).mtimeMs)
  return import(integration.href)
}

async function search(router,lookup,query,localAnswer){
    if(!localAnswer)await router.init()
    const providers=localAnswer?['local']:['exa','tavily']
    const results=await Promise.allSettled(providers.map(p=>lookup(router,p,query)))
    const items=new Map()
    const warnings=[]
    results.forEach((result,index)=>{
      if(result.status==='rejected'){
        const reason=result.reason.message
        warnings.push(providers[index]+' — '+(/^(Produck |Router |Check your)/.test(reason)?reason:'Request failed. Retry the search.'))
        return
      }
      if(!result.value.length) return warnings.push(providers[index]+' — No links in the response.')
      for(const hit of result.value){
        const previous=items.get(hit.url)
        if(previous) previous.source+=' + '+hit.source
        else items.set(hit.url,hit)
      }
    })
    if(router.fallbacks.size) warnings.push('Produck REST fallback used for '+[...router.fallbacks].join(', ')+'.')
    return {items:[...items.values()],warnings,providerResponded:results.some(r=>r.status==='fulfilled')}
}

export function createAether({ownerKey='',site=origin,dbPath=':memory:',integration=loadRouter,clock=Date.now}={}){
  const publicSite=new URL(site)
  const secure=publicSite.protocol==='https:'
  if(!secure&&publicSite.hostname!=='127.0.0.1')throw Error('Public hosting requires an HTTPS origin.')
  const sessions=new Map(), cache=new Map(), pending=new Map()
  const sponsor={status:ownerKey?'configured':'offline'}
  // A signed same-browser receipt can restore today's completed usage after
  // ephemeral storage is replaced. SQLite remains authoritative while present.
  const signUsage=(id,day,n)=>createHmac('sha256',ownerKey)
    .update(JSON.stringify(['aether-usage-v1',id,day,n])).digest('hex')
  const reservations=new Map()
  const db=new DatabaseSync(ownerKey?dbPath:':memory:')
  db.exec('CREATE TABLE IF NOT EXISTS daily (visitor TEXT PRIMARY KEY, day TEXT, used INTEGER)')
  const count=db.prepare('SELECT used FROM daily WHERE visitor=? AND day=?')
  const reserve=db.prepare('INSERT INTO daily VALUES(?,?,1) ON CONFLICT(visitor) DO UPDATE SET used=used+1 WHERE used<5 AND day=excluded.day')
  const refund=db.prepare('UPDATE daily SET used=used-1 WHERE visitor=? AND day=? AND used>0')
  const prune=db.prepare('DELETE FROM daily WHERE day<>?')
  const restore=db.prepare('INSERT OR IGNORE INTO daily VALUES(?,?,?)')
  const cleanup=()=>{
    const now=clock()
    for(const [token,session] of sessions)if(session.until<=now)sessions.delete(token)
    for(const [key,item] of cache)if(item.expires<=now)cache.delete(key)
  }
  const timer=setInterval(cleanup,60000)
  timer.unref()
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    const send=(data,status=200)=>{
      res.writeHead(status,{'Content-Type':'application/json'})
      res.end(JSON.stringify(data))
    }
    let stage='request'
    try{
      if(req.method==='GET'&&req.url==='/healthz')return send({ok:true})
      const expected=publicSite.port==='0'?'http://127.0.0.1:'+server.address().port:publicSite.origin
      if(req.headers.host!==new URL(expected).host)return send({},403)
      const file=Object.hasOwn(files,req.url)&&files[req.url]
      if(req.method==='GET'&&file){
        const bytes=await readFile(new URL(file[0],import.meta.url))
        res.writeHead(200,{'Content-Type':file[1]+'; charset=utf-8'})
        return res.end(bytes)
      }
      const statusRequest=req.method==='GET'&&req.url==='/status'
      if(!statusRequest&&(req.method!=='POST'||req.headers.origin!==expected||req.headers['content-type']!=='application/json'))return send({},403)
      const cookies=Object.fromEntries((req.headers.cookie||'').split(/; */).map(v=>v.split('=')))
      const setCookie=(name,value,age='')=>res.appendHeader('Set-Cookie',name+'='+value+'; HttpOnly; SameSite=Strict; Path=/'+(secure?'; Secure':'')+age)
      const valid=value=>/^[a-f0-9-]{36}$/.test(value||'')
      let visitor=cookies.aetherVisitor
      if(!valid(visitor)){
        visitor=randomUUID()
        setCookie('aetherVisitor',visitor,'; Max-Age=172800')
      }
      const token=cookies.aetherPersonal
      let personal=sessions.get(token)
      if(personal?.until<=clock()){sessions.delete(token);personal=null}
      if(token&&!personal)setCookie('aetherPersonal','','; Max-Age=0')
      const day=dayAt(clock())
      const identity=digest(visitor)
      const receipt=/^([1-5])\.([a-f0-9]{64})$/.exec(cookies.aetherUsage||'')
      if(ownerKey&&receipt&&!count.get(identity,day)){
        const used=Number(receipt[1])
        if(timingSafeEqual(Buffer.from(receipt[2]),Buffer.from(signUsage(identity,day,used)))){
          prune.run(day)
          restore.run(identity,day,used)
        }
      }
      const state=()=>({shared:!!ownerKey,personal:!!personal,configured:!!(personal||ownerKey),
        connected:(personal||sponsor).status==='verified',providerStatus:(personal||sponsor).status,
        lastVerified:(personal||sponsor).lastVerified||null,
        expired:!!token&&!personal&&req.url!=='/disconnect',
        remaining:ownerKey?Math.max(0,5-(count.get(identity,dayAt(clock()))?.used||0)):null})
      if(statusRequest)return send(state())
      let raw=''
      for await(const part of req){raw+=part;if(raw.length>5000)return send({},413)}
      let data
      try{data=JSON.parse(raw)}catch{return send({},400)}
      if(req.url==='/disconnect'){
        sessions.delete(token)
        personal=null
        setCookie('aetherPersonal','','; Max-Age=0')
        return send(state())
      }
      stage='module'
      const {Router,lookup}=await integration()
      if(req.url==='/connect'){
        const key=typeof data?.key==='string'?data.key.trim():''
        if(!key)return send({error:'Enter your own Produck key.'},400)
        await new Router(key).init()
        const next=randomUUID()
        sessions.delete(token)
        personal={key,until:clock()+1800000,status:'verified',lastVerified:clock()}
        sessions.set(next,personal)
        setCookie('aetherPersonal',next)
        return send(state())
      }
      if(req.url!=='/search'||typeof data?.query!=='string'||!data.query.trim()||data.query.length>400)return send({},400)
      const query=data.query.trim()
      const local=query.startsWith('answer:')
      if(!local&&!!data.personal!==!!personal)return send({...state(),error:'Connection changed. Check your search mode and retry.'},409)
      if(!personal&&!ownerKey)return send({...state(),error:'Connect Produck first.'},401)
      if(personal)personal.until=clock()+1800000
      const run=()=>search(new Router(personal?.key||ownerKey),lookup,query,local)
      if(local)return send({...await run(),...state()})
      if(ownerKey&&!valid(cookies.aetherVisitor))return send({error:'Enable cookies and reload to use free searches.'},403)
      cleanup()
      const scope=personal?token:identity
      const normalized=query.startsWith('verify-page:')?query:query.replace(/\s+/g,' ')
      const key=digest(JSON.stringify([scope,day,normalized]))
      const hit=cache.get(key)
      if(hit&&hit.until>clock())return send({...hit.value,...state(),cached:true})
      if(pending.has(key)){
        const result=await pending.get(key)
        return send({...result,...state(),cached:!result.accessFailure},result.accessFailure?502:200)
      }
      stage='quota'
      const free=!personal
      const provider=personal||sponsor
      const bucket=day+':'+identity
      if(free){
        prune.run(day)
        if(!reserve.run(identity,day).changes)return send({...state(),limit:true,error:'Daily free searches used. Add your own Produck key or return after midnight IST.'},429)
        reservations.set(bucket,(reservations.get(bucket)||0)+1)
      }
      function settle(success){
        if(!free)return
        const active=reservations.get(bucket)-1
        if(active)reservations.set(bucket,active)
        else reservations.delete(bucket)
        if(!success)return refund.run(identity,day)
        if(day!==dayAt(clock()))return
        const used=(count.get(identity,day)?.used||0)-active
        if(used>0)setCookie('aetherUsage',used+'.'+signUsage(identity,day,used),'; Max-Age=86400')
      }
      const fallback=()=>{
        if(!hit||hit.expires<=clock())return null
        return {...hit.value,stale:true,warnings:['Live refresh failed. Showing a saved copy from '+new Date(hit.value.retrievedAt).toISOString()+'. Check dates before relying on it.']}
      }
      stage='provider'
      const job=run().then(({providerResponded,...result})=>{
        provider.status=providerResponded?'verified':'unavailable'
        if(providerResponded)provider.lastVerified=clock()
        if(!result.items.length){
          settle(false)
          if(result.warnings.some(w=>/Request failed|timeout|timed out|gateway|50[234]|unavailable/i.test(w)))return fallback()||result
        }else{
          settle(true)
          if(cache.size>=100)cache.delete(cache.keys().next().value)
          result.retrievedAt=clock()
          cache.set(key,{value:result,until:clock()+600000,expires:clock()+(query.startsWith('research:')?3600000:600000)})
        }
        return result
      },error=>{
        settle(false)
        provider.status=/Check your Produck key|HTTP (401|403)/i.test(error.message)?'invalid':'unavailable'
        if(/timeout|timed out|gateway|50[234]|unavailable|fetch failed|aborted/i.test(error.message)){
          const copy=fallback()
          if(copy)return copy
        }
        return {accessFailure:true,error:provider.status==='invalid'?'Produck rejected the key. Check your connection.':'Produck is temporarily unavailable. Please retry.'}
      }).finally(()=>pending.delete(key))
      pending.set(key,job)
      const result=await job
      return send({...result,...state(),cached:!!result.stale},result.accessFailure?502:200)
    }catch(error){
      const code=error.cause?.code||error.code||error.name
      const reason=/^[A-Z_0-9]{2,45}$|^(TypeError|Error|RangeError|TimeoutError|SyntaxError)$/.test(code)?code:'unknown'
      console.warn('Aether request failed',stage,reason)
      const safe=/^(Router |Check your|Expected |Produck )/.test(error.message)
      send({error:safe?error.message:'Could not reach Produck or read its response. Try again.'},502)
    }
  })
  server.on('close',()=>{clearInterval(timer);db.close()})
  return server
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  createAether({ownerKey:process.env.PRODUCK_API_KEY?.trim(),dbPath:process.env.AETHER_USAGE_DB||'aether-usage.sqlite'})
    .listen(port,host,()=>console.log('Aether running at '+origin))
}


