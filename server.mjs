import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'

const port = 4328
const host = '127.0.0.1'
const origin = 'http://' + host + ':' + port
const sessions = new Map()
const files = {'/':['index.html','text/html'], '/app.js':['app.js','text/javascript'], '/style.css':['style.css','text/css']}

class Router {
  constructor(key) {
    this.key = key
    this.id = 0
  }

  async rpc(method, params) {
    const headers = {Authorization:'Bearer '+this.key, 'Content-Type':'application/json', Accept:'application/json, text/event-stream'}
    if (this.session) headers['Mcp-Session-Id'] = this.session
    if (this.version) headers['MCP-Protocol-Version'] = this.version
    const body = {jsonrpc:'2.0',method,params}
    if (!method.startsWith('notifications/')) body.id = ++this.id
    for (let attempt=0; attempt<2; attempt++) {
      const response = await fetch('https://agentic.tryproduck.com/mcp',{
        method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(20000),redirect:'error'
      })
      if ([502,503,504].includes(response.status) && !attempt && method !== 'tools/call') continue
      if (!response.ok) throw Error([401,403].includes(response.status)?'Check your Produck key.':'Router returned HTTP '+response.status)
      this.session = response.headers.get('mcp-session-id') || this.session
      if (!body.id) return
      const raw = await response.text()
      const message = response.headers.get('content-type')?.includes('event-stream')
        ? raw.split(/\r?\n/).filter(line=>line.startsWith('data:')).map(line=>JSON.parse(line.slice(5))).find(item=>item.id===body.id)
        : JSON.parse(raw)
      if (!message?.result) throw Error('Router rejected '+method)
      return message.result
    }
  }

  async init() {
    const info = await this.rpc('initialize',{protocolVersion:'2025-03-26',clientInfo:{name:'aether',version:'0.1.0'},capabilities:{}})
    this.version = info.protocolVersion
    await this.rpc('notifications/initialized',{})
    const {tools} = await this.rpc('tools/list',{})
    if (!['search','execute'].every(name=>tools.some(tool=>tool.name===name))) throw Error('Expected search and execute tools.')
  }

  async tool(name,code) {
    const result = await this.rpc('tools/call',{name,arguments:{code}})
    if (result.isError) throw Error('Produck '+name+' failed')
    return result.structuredContent ?? JSON.parse(result.content.find(item=>item.type==='text').text)
  }
}

function findObjects(value,match) {
  if (!value || typeof value!=='object') return []
  if (match(value)) return [value]
  return Object.values(value).flatMap(child=>findObjects(child,match))
}

async function lookup(router,provider,query) {
  const discovery = await router.tool('search','async () => await search('+JSON.stringify({provider,query:'web search'})+')')
  const route = findObjects(discovery,v=>v.method==='POST' && v.path==='/search' && (v.routeId||v.route_id))[0]
  if (!route) throw Error('Search route unavailable')
  const body = provider==='exa' ? {query,numResults:6,contents:{text:{maxCharacters:600}}} : {query,max_results:6}
  const args = {route_id:route.routeId || route.route_id, body}
  const result = await router.tool('execute','async () => await call('+JSON.stringify(args)+')')
  const hits = findObjects(result,v=>typeof v.title==='string' && typeof v.url==='string' && /^https?:\/\//i.test(v.url))
  return hits.slice(0,6).map(hit=>({title:hit.title,url:hit.url,description:String(hit.text||hit.content||'').slice(0,450),source:provider}))
}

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
    const router = new Router(req.url==='/connect' ? data.key?.trim()||key : key)
    if(!router.key) return send({error:'Connect Produck first.'},401)
    await router.init()
    if(req.url==='/connect'){
      const token=randomUUID()
      sessions.delete(id)
      sessions.set(token,router.key)
      res.setHeader('Set-Cookie','aether='+token+'; HttpOnly; SameSite=Strict; Path=/')
      return send({connected:true})
    }
    if(req.url!=='/search'||!data.query?.trim()) return send({},400)
    const providers=['exa','tavily']
    const results=await Promise.allSettled(providers.map(p=>lookup(router,p,data.query.slice(0,400))))
    const items=new Map()
    const warnings=[]
    results.forEach((result,index)=>{
      if(result.status==='rejected'||!result.value.length) return warnings.push(providers[index]+' returned no usable results. Check provider access.')
      for(const hit of result.value){
        const previous=items.get(hit.url)
        if(previous) previous.source+=' + '+hit.source
        else items.set(hit.url,hit)
      }
    })
    send({items:[...items.values()],warnings})
  } catch(error) {
    const safe=/^(Router |Check your|Expected |Produck )/.test(error.message)
    send({error:safe?error.message:'Could not reach Produck or read its response. Try again.'},502)
  }
})
server.listen(port,host,()=>console.log('Aether running at '+origin))

