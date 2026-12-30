export class Router {
  constructor(key) {
    this.key = key
    this.id = 0
    this.fallbacks = new Set()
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
    this.descriptions = Object.fromEntries(tools.map(tool=>[tool.name,tool.description||'']))
    if (!['search','execute'].every(name=>tools.some(tool=>tool.name===name))) throw Error('Expected search and execute tools.')
  }

  async rest(action,args){
    const response = await fetch('https://agentic.tryproduck.com/api/v1/'+action,{
      method:'POST',headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/json'},
      body:JSON.stringify(args),signal:AbortSignal.timeout(20000),redirect:'error'
    })
    if(!response.ok) throw Error('Produck '+action+' returned HTTP '+response.status)
    return response.json()
  }

  async request(name,helper,args,provider){
    const description = this.descriptions[name]
    const namespace = description.match(new RegExp('\\b(produck|api|router|sdk)\\.'+helper+'\\s*\\('))?.[1]
    const target = namespace ? namespace+'.'+helper : helper
    const code = 'async () => { return await '+target+'('+JSON.stringify(args)+'); }'
    try {
      return await this.tool(name,code)
    } catch(error) {
      if(!error.message.endsWith('rejected the request')) throw error
      this.fallbacks.add(provider+' '+name)
      return this.rest(helper,args)
    }
  }

  async tool(name,code) {
    const result = await this.rpc('tools/call',{name,arguments:{code}})
    const blocks = result.content?.filter(item=>item.type==='text').map(item=>item.text) || []
    if (result.isError) {
      const reason = blocks.join(' ')
      if (/unauthorized|credential|provider.auth|api.key|forbidden/i.test(reason)) throw Error('Produck '+name+' needs provider authorization')
      if (/rate.limit|quota/i.test(reason)) throw Error('Produck '+name+' reached a usage limit')
      throw Error('Produck '+name+' rejected the request')
    }
    return [result.structuredContent, ...blocks]
  }
}

function findObjects(value,match) {
  if (typeof value==='string' && /^\s*[\[{]/.test(value)) {
    try { value=JSON.parse(value) } catch { return [] }
  }
  if (!value || typeof value!=='object') return []
  if (match(value)) return [value]
  return Object.values(value).flatMap(child=>findObjects(child,match))
}

export async function lookup(router,provider,query) {
  const discovery = await router.request('search','search',{provider,query:'web search'},provider)
  const route = findObjects(discovery,v=>v.method?.toUpperCase?.()==='POST' && /^\/(v\d+\/)?search\/?$/.test(v.path) && (v.routeId||v.route_id))[0]
  if (!route) throw Error('Produck discovery found no matching search route')
  const body = provider==='exa' ? {query,numResults:6,contents:{text:{maxCharacters:600}}} : {query,max_results:6}
  const args = {route_id:route.routeId || route.route_id, body}
  const result = await router.request('execute','call',args,provider)
  const failure = findObjects(result,v=>Number(v.status || v.statusCode)>=400)[0]
  if (failure) throw Error('Produck execute returned HTTP '+Number(failure.status || failure.statusCode))
  const hits = findObjects(result,v=>typeof v.title==='string' && typeof v.url==='string' && /^https?:\/\//i.test(v.url))
  const unique = new Map(hits.map(hit=>[hit.url,hit]))
  return [...unique.values()].slice(0,6).map(hit=>({title:hit.title,url:hit.url,description:String(hit.text||hit.content||'').slice(0,450),source:provider}))
}


