import {createServer} from 'node:http'
import {readFile,stat} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'

const port = Number(process.env.AETHER_PORT || 4328)
const host = '127.0.0.1'
const origin = 'http://' + host + ':' + port
const sessions = new Map()
const files = {'/':['index.html','text/html'], '/app.js':['app.js','text/javascript'], '/style.css':['style.css','text/css']}

const server = createServer(async (req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  function send(data,status=200){
    res.writeHead(status,{'Content-Type':'application/json'})
    res.end(JSON.stringify(data))
  }
  try {
    if(req.headers.host!==host+':'+port) return send({},403)
    const file = Object.hasOwn(files,req.url) && files[req.url]
    if(req.method==='GET' && file){
      const bytes = await readFile(new URL(file[0],import.meta.url))
      res.writeHead(200,{'Content-Type':file[1]+'; charset=utf-8'})
      return res.end(bytes)
    }
    const id = req.headers.cookie?.match(/(?:^|; )aether=([a-f0-9-]+)/)?.[1]
    const key = sessions.get(id) || process.env.PRODUCK_API_KEY
    if(req.url==='/status') return send({configured:Boolean(key),connected:sessions.has(id)})
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json') return send({},403)
    let raw=''
    for await(const part of req){raw+=part;if(raw.length>5000)return send({},413)}
    const data = JSON.parse(raw)
    if(req.url==='/disconnect'){sessions.delete(id);return send({})}
    const integration = new URL('./produck.mjs',import.meta.url)
    integration.searchParams.set('version',(await stat(integration)).mtimeMs)
    const {Router,lookup} = await import(integration.href)
    const router = new Router(req.url==='/connect' ? data.key?.trim()||key : key)
    if(!router.key) return send({error:'Connect Produck first.'},401)
    const localAnswer=req.url==='/search' && typeof data.query==='string' && data.query.startsWith('answer:')
    if(!localAnswer)await router.init()
    if(req.url==='/connect'){
      const token=randomUUID()
      sessions.delete(id)
      sessions.set(token,router.key)
      res.setHeader('Set-Cookie','aether='+token+'; HttpOnly; SameSite=Strict; Path=/')
      return send({connected:true})
    }
    if(req.url!=='/search'||!data.query?.trim()) return send({},400)
    const providers=localAnswer?['local']:['exa','tavily']
    const results=await Promise.allSettled(providers.map(p=>lookup(router,p,data.query.slice(0,400))))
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
    send({items:[...items.values()],warnings})
  } catch(error) {
    const safe=/^(Router |Check your|Expected |Produck )/.test(error.message)
    send({error:safe?error.message:'Could not reach Produck or read its response. Try again.'},502)
  }
})
server.listen(port,host,()=>console.log('Aether running at '+origin))


