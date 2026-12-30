const el = id => document.getElementById(id)
const samples = [
  ['Hackathon','Campus AI Sprint','Build a Python assistant in a beginner-friendly online team challenge. India · Remote'],
  ['Internship','Python Lab Internship','Practice data analysis and Python automation with a student mentor. Remote · 8 weeks'],
  ['Scholarship','STEM Future Scholars','Funding for first-year engineering and computer science students in India.'],
  ['Hackathon','Code for Climate','Create an AI tool for sustainable campuses. Beginner teams welcome.'],
  ['Internship','Open Data Fellowship','A Python internship working with public datasets and visualisations.'],
  ['Scholarship','Women in STEM Grant','A scholarship for undergraduate students pursuing technology projects.']
].map(([source,title,description])=>({source,title,description,sample:true}))
const saved = JSON.parse(localStorage.getItem('aether-plan')||'{}')
let items = samples.slice(0,3)
let planning = false
let live = false
let searchNumber = 0
const identifier = item=>item.url || item.title
function save(){
  localStorage.setItem('aether-plan',JSON.stringify(saved))
  el('count').textContent=Object.keys(saved).length
}
function node(tag,text){
  const element=document.createElement(tag)
  element.textContent=text
  return element
}

const profileFields=['skills','location','level','format']
let profile=JSON.parse(localStorage.getItem('aether-profile')||'{}')
let feedback=JSON.parse(localStorage.getItem('aether-feedback')||'{}')
const pending=new Set()
const words=text=>new Set(text.toLowerCase().match(/[a-z0-9+#]+/g)||[])
const features=item=>[...words(item.title+' '+item.description)].filter(term=>term.length>2||term==='ai')
const stop=words('the and for with are you this that our your from more have has will all can how here these their')

function profileUI(){
  for(const key of profileFields) el(key).value=profile[key]||''
  const summary=Object.values(profile).filter(Boolean).join(' · ')
  el('profileTitle').textContent=summary?'My preferences · '+summary:'Personalise my matches'
}
function setProfile(value){
  profile=value
  localStorage.setItem('aether-profile',JSON.stringify(profile))
  profileUI()
  el('preferences').open=false
  render()
}
el('profile').onsubmit=event=>{
  event.preventDefault()
  setProfile(Object.fromEntries(profileFields.map(key=>[key,el(key).value.trim()])))
}
el('resetProfile').onclick=()=>{
  feedback={}
  localStorage.removeItem('aether-feedback')
  setProfile({})
}
profileUI()

// Rocchio relevance feedback: learn a direction from liked and disliked examples.
function train(){
  const weights=new Map()
  for(const {terms,vote} of Object.values(feedback)){
    for(const term of terms){
      if(!stop.has(term)) weights.set(term,(weights.get(term)||0)+vote/Math.sqrt(terms.length))
    }
  }
  const norm=Math.hypot(...weights.values())||1
  return item=>{
    const terms=features(item)
    return terms.reduce((sum,t)=>sum+(weights.get(t)||0),0)/(norm*Math.sqrt(terms.length||1))
  }
}

function rank(item,similarity){
  const text=(item.title+' '+item.description).toLowerCase()
  const tokens=words(text)
  const reasons=[]
  let score=0
  const skills=(profile.skills||'').split(/[,;]+/).map(s=>s.trim()).filter(Boolean)
  for(const skill of new Set(skills)){
    if([...words(skill)].length && [...words(skill)].every(word=>tokens.has(word))){
      reasons.push(skill)
      score+=3
    }
  }
  if(profile.location && text.includes(profile.location.toLowerCase())){
    reasons.push(profile.location)
    score+=2
  }
  const signals={
    Beginner:/\b(beginner|first.year|no experience|entry.level|freshers?|all skill levels)\b/,
    Advanced:/\b(advanced|experienced|senior|expert)\b/,
    Remote:/\b(online|remote|virtual)\b/,
    'In person':/\b(in.person|on.site|offline)\b/
  }
  for(const key of [profile.level,profile.format]){
    if(key && signals[key]?.test(text)){score+=2;reasons.push(key)}
  }
  const learned=similarity(item)
  score+=5*learned
  if(learned>.14) reasons.push('Similar to your likes')
  if(feedback[identifier(item)]?.vote===-1) score-=30
  const deadline=deadlineInfo(item)
  if(deadline.expired) score-=50
  return {item,score,reasons,deadline}
}

const monthPattern='(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember|t)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'
const dayPattern='\\d{1,2}(?:st|nd|rd|th)?'
const datePattern='(?:'+dayPattern+'\\s+'+monthPattern+'\\.?|'+monthPattern+'\\.?\\s+'+dayPattern+')[,\\s]+20\\d{2}|20\\d{2}-\\d{2}-\\d{2}'
const deadlinePattern=new RegExp('\\b((?:application|submission|registration|entry|project|scholarship|proposal)s?\\s+deadline|deadline(?:\\s+to\\s+(?:apply|register|submit))?|(?:registration|application|submission)s?\\s+(?:end|close)s?|apply by|register by|submit by|last date to (?:apply|register|submit))\\b[\\s:–—.,-]*(?:(?:is|on|extended to|at|by)\\s+)?('+datePattern+')\\b','gi')

function datesIn(text){
  const clean=text.replace(/[*_#|]/g,' ').replace(/\s+/g,' ')
  const dates=[]
  for(const [quote,label,raw] of clean.matchAll(deadlinePattern)){
    const dateText=raw.replace(/(\d)(st|nd|rd|th)\b/gi,'$1').replace(/[,.]/g,'')
    const date=new Date(dateText.includes('-')?dateText+'T00:00:00Z':dateText+' UTC')
    if(!Number.isFinite(date.getTime())) continue
    const day=dateText.includes('-')?dateText.slice(-2):dateText.match(/\d+/)?.[0]
    if(date.getUTCDate()!==Number(day)) continue
    const type=/submit|submission|project/i.test(label)?'Submission':/regist/i.test(label)?'Registration':/appl/i.test(label)?'Application':'Deadline'
    dates.push({type,iso:date.toISOString().slice(0,10),quote})
  }
  return dates
}
function deadlineInfo(item){
  const pageDates=item.check?.dates||[]
  const snippets=datesIn(item.description)
  const dates=pageDates.length?[...pageDates,...snippets]:snippets
  if(!dates.length) return {label:item.check?'No clear deadline on page':'Deadline unknown'}
  const first=dates[0]
  const multiple=dates.some(d=>d.type===first.type && d.iso!==first.iso)
  if(multiple) return {label:'Multiple dates · review source',detail:[...new Set(dates.map(d=>d.quote))].slice(0,4).join(' / ')}
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'})
  const expired=first.iso<today
  const date=new Date(first.iso).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
  const origin=pageDates.length?'Page evidence':'Search snippet only'
  return {label:first.type+' · '+date+(expired?' · Past':first.iso===today?' · Today IST':''),expired,detail:origin+' — '+first.quote}
}

async function checkPage(item){
  const id=identifier(item)
  pending.add(id)
  render()
  try{
    const result=await post('/search',{query:'verify-page:'+item.url})
    const pages=result.items?.[0]?.pages
    if(!pages?.length) throw Error(result.warnings?.[0]||'Page unavailable. Search again.')
    item.check={dates:pages.flatMap(p=>datesIn(p.text)),readers:pages.map(p=>p.reader).join(' + '),time:new Date().toLocaleString()}
    delete item.checkError
    if(saved[id]){saved[id].check=item.check;save()}
    for(const hit of items) if(identifier(hit)===id) hit.check=item.check
  }catch(error){item.checkError=error.message}
  finally{pending.delete(id);render()}
}

function addIntelligence(card,{item,reasons,deadline}){
  const id=identifier(item)
  if(reasons.length) card.append(node('p','Matches · '+reasons.join(' · ')))
  const evidence=node('div','')
  evidence.className='evidence'
  evidence.append(node('strong',deadline.label))
  if(deadline.detail) evidence.append(node('p',deadline.detail))
  if(item.check) evidence.append(node('p','Page read via '+item.check.readers+' · '+item.check.time))
  if(item.checkError) evidence.append(node('p',item.checkError))
  if(item.url && live){
    const check=node('button',pending.has(id)?'Reading page…':item.check?'Recheck deadline':'Check deadline')
    check.disabled=pending.has(id)
    check.onclick=()=>checkPage(item)
    evidence.append(check)
  }
  card.append(evidence)
  const votes=node('div','')
  votes.className='votes'
  for(const [vote,label] of [[1,'Interested'],[-1,'Not for me']]){
    const btn=node('button',label)
    btn.setAttribute('aria-pressed',String(feedback[id]?.vote===vote))
    btn.onclick=()=>{
      if(feedback[id]?.vote===vote) delete feedback[id]
      else feedback[id]={vote,terms:features(item).slice(0,120)}
      localStorage.setItem('aether-feedback',JSON.stringify(feedback))
      render()
    }
    votes.append(btn)
  }
  card.append(votes)
}

let researchMode=true
let brief=null
let loading=false
let reportStatus=''
const topicExamples=['Solid-state batteries','AI in education','Solar cell efficiency']
const opportunityExamples=['AI hackathons','Python internships','STEM scholarships']

function switchView(view){
  researchMode=view==='research'
  planning=view==='planner'
  el('preferences').hidden=researchMode
  el('headline').replaceChildren(researchMode?'Ask a ':'Find your ',node('em',researchMode?'deeper question.':'next move.'))
  el('intro').textContent=researchMode?'Deep Research Analyst · Explore papers and web sources in one cited brief.':'Explore hackathons, internships and scholarships that fit your skills.'
  el('query').placeholder=researchMode?'What’s new in solid-state batteries?':'Find beginner-friendly AI hackathons in India…'
  el('query').setAttribute('aria-label',researchMode?'Research question':'Search opportunities')
  el('query').value=researchMode?brief?.question||'':''
  el('suggestions').replaceChildren()
  for(const example of researchMode?topicExamples:opportunityExamples){
    const button=node('button',example)
    button.onclick=()=>{
      if(loading)return
      el('query').value=example
      el('search').requestSubmit()
    }
    el('suggestions').append(button)
  }
  el('status').textContent=''
  render()
}

function terms(text){
  return new Set([...words(text.replace(/-/g,' '))].filter(t=>!stop.has(t)&&!['what','why','how','new','latest','using','research','which','was','into','also','were','its','than','been','more'].includes(t)).map(t=>t.replace(/([a-z]{3,})ies$/,'$1y').replace(/([a-z]{3,})s$/,'$1')))
}
function overlap(a,b){
  let common=0
  for(const word of a) if(b.has(word)) common++
  return common/Math.sqrt((a.size||1)*(b.size||1))
}

// Query-biased TextRank selects representative excerpts from different sources.
function analyse(question,sources){
  const topic=terms(question)
  const candidates=[]
  sources.forEach((source,index)=>{
    const text=source.description.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/^#{1,6} .*$/gm,'').replace(/[#*_]+/g,' ').replace(/\s+/g,' ')
    for(const sentence of text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/)){
      const quote=sentence.trim()
      if(quote.length<70||quote.length>320||!/[.]$/.test(quote)||/cookie|sign in|subscribe|https?:|copyright|privacy policy|javascript|\.\.\.|[…|]|part \d|abstract:|et al\.|fig\./i.test(quote))continue
      if(quote.toLowerCase().startsWith(source.title.toLowerCase()+' ') && quote.length<source.title.length+60)continue
      if(!/\b(is|are|was|were|have|has|can|could|may|will|would|should|must|offers?|enables?|uses?|shows?|suggests?|found|demonstrated|provides?|reduces?|improves?|increases?|requires?|remains?|presents?|reported|achieved|indicates?)\b/i.test(quote))continue
      const vector=terms(quote)
      const relevance=overlap(vector,topic)
      if(relevance>0) candidates.push({index,quote,vector,relevance})
    }
  })
  const edges=candidates.map((a,i)=>candidates.map((b,j)=>i===j?0:overlap(a.vector,b.vector)))
  const totals=edges.map(row=>row.reduce((a,b)=>a+b,0)||1)
  let scores=candidates.map(c=>c.relevance)
  for(let round=0;round<12;round++){
    scores=candidates.map((c,i)=>.35*c.relevance+.65*edges[i].reduce((sum,w,j)=>sum+w*scores[j]/totals[j],0))
  }
  const chosen=[]
  const ranked=candidates.map((c,i)=>{
    const source=sources[c.index]
    const weight=source.source.includes('openalex')?1.6:source.source.includes('wikipedia')?1.3:1
    return {...c,score:scores[i]*weight}
  }).sort((a,b)=>b.score-a.score)
  const angles=[
    ['Background',c=>sources[c.index].source.includes('wikipedia')],
    ['Research finding',c=>sources[c.index].source.includes('openalex')],
    ['Limitations',c=>/\b(challenge|limitation|barrier|however|despite|difficult|cost|risk|drawback|obstacle|problem)/i.test(c.quote)],
    ['Evidence',c=>/\d+(\.\d+)?\s*(%|times|years|fold|cycles|million|billion)/i.test(c.quote)],
    ['Further context',()=>true],
    ['Related finding',()=>true]
  ]
  for(const [angle,accept] of angles){
    const next=ranked.find(c=>accept(c)&&!chosen.some(other=>other.index===c.index||overlap(other.vector,c.vector)>.58))
    if(next)chosen.push({...next,angle})
    if(chosen.length===4)break
  }
  return chosen
}

function citation(source,label){
  const link=node('a',label)
  link.href=source.url
  link.target='_blank'
  link.rel='noopener noreferrer'
  return link
}

function renderReport(){
  const report=el('report')
  report.replaceChildren()
  el('status').textContent=reportStatus
  if(!brief){
    el('title').textContent=loading?'Researching…':'Research sources'
    el('mode').textContent=live?'Produck connected':'Connect Produck to start'
    if(!reportStatus)el('status').textContent='Exa and Tavily search the web. OpenAlex finds papers. Wikipedia adds background.'
    return
  }
  const {question,sources,findings}=brief
  el('title').textContent='Sources ('+sources.length+')'
  el('mode').textContent='Live · Produck'
  const panel=node('section','')
  panel.className='brief'
  panel.append(node('b','RESEARCH BRIEF'),node('h2',question))
  const providers=[...new Set(sources.flatMap(s=>s.source.split(' + ')))]
  panel.append(node('p',providers.join('  ·  ')+'  ·  '+brief.time))
  const lines=['# '+question,'',brief.time,'','## Key excerpts','']
  if(!findings.length) panel.append(node('p','No complete, relevant passages found. Review the sources below or narrow your question.'))
  else panel.append(node('h3','Key evidence'))
  for(const finding of findings){
    const source=sources[finding.index]
    const ref='['+(finding.index+1)+']'
    const block=node('blockquote','“'+finding.quote+'” ')
    block.append(citation(source,ref+' '+new URL(source.url).hostname))
    panel.append(node('h4',finding.angle),block)
    lines.push(finding.angle,'> '+finding.quote+' '+ref,'')
  }
  const exportButton=node('button','Download brief ↓')
  exportButton.onclick=()=>{
    const references=sources.map((s,i)=>'['+(i+1)+'] '+s.title+' — '+s.url)
    const blob=new Blob([[...lines,'## Sources','',...references,'',reportStatus].join('\n')],{type:'text/plain'})
    const download=node('a','')
    download.href=URL.createObjectURL(blob)
    download.download='Aether-research.txt'
    download.click()
    setTimeout(()=>URL.revokeObjectURL(download.href),1000)
  }
  panel.append(exportButton)
  report.append(panel)
  sources.forEach((source,i)=>{
    const card=node('article','')
    card.append(node('b','['+(i+1)+'] '+source.source+(source.year?' · '+source.year:'')),node('h3',source.title),node('p',new URL(source.url).hostname),citation(source,'Open source ↗'))
    el('cards').append(card)
  })
}

async function researchQuestion(question){
  if(!live){el('settings').showModal();return}
  const number=++searchNumber
  loading=true
  el('go').disabled=true
  brief=null
  reportStatus='Finding web articles, papers and background via Produck…'
  render()
  try{
    const result=await post('/search',{query:'research:'+question})
    if(number!==searchNumber)return
    const sources=result.items.filter(s=>URL.canParse(s.url)&&/^https?:\/\//i.test(s.url))
    reportStatus=[...new Set([...result.warnings,...sources.flatMap(s=>s.notes||[])])].join(' · ')
    if(sources.length) brief={question,sources,findings:analyse(question,sources),time:new Date().toLocaleString()}
    else reportStatus||='No matching sources. Try a different topic.'
  }catch(error){
    if(number===searchNumber)reportStatus=error.message
  }finally{
    if(number===searchNumber){
      loading=false
      el('go').disabled=false
      render()
      if(researchMode)el('results').scrollIntoView({behavior:'smooth',block:'start'})
    }
  }
}

function render(){
  const cards=el('cards')
  cards.replaceChildren()
  const list=planning?Object.values(saved):items
  el('hero').hidden=planning
  el('title').textContent=planning?'My preparation plan':'Explore opportunities'
  el('mode').textContent=planning?'Saved on this device':live?'Live search · Produck':'Sample data'
  el('discover').classList.toggle('active',!planning&&!researchMode)
  el('planner').classList.toggle('active',planning)
  el('research').classList.toggle('active',researchMode)
  el('report').hidden=!researchMode
  if(researchMode){
    el('insight').hidden=true
    return renderReport()
  }
  if(planning) el('status').textContent=list.length?'Check off tasks as you go.':'Save an opportunity from Discover to start a plan.'
  const similarity=train()
  const ranked=list.map(item=>rank(item,similarity))
  if(!planning) ranked.sort((a,b)=>b.score-a.score)
  const top=ranked[0]
  const insight=el('insight')
  insight.hidden=planning||!top
  insight.replaceChildren()
  if(!insight.hidden){
    const matched=top.reasons.length && top.score>0
    insight.append(node('b',matched?'Aether pick':'Aether overview'))
    const overview=matched?top.item.title+' — '+top.reasons.join(' · '):'Set your preferences or mark results as Interested to personalise the order.'
    insight.append(node('div',overview))
    const checked=ranked.filter(row=>row.item.check?.dates.length).length
    insight.append(node('p',ranked.length+' results · '+checked+' with deadline evidence on page · '+Object.keys(feedback).length+' feedback signals'))
  }
  for(const row of ranked){
    const {item}=row
    const id=identifier(item)
    const card=node('article','')
    const summary=item.description.replace(/[#*]+/g,'').replace(/\s+/g,' ').trim()
    card.append(node('b',(planning && item.sample?'Sample · ':'')+item.source),node('h3',item.title),node('p',summary.length>220?summary.slice(0,220)+'…':summary))
    addIntelligence(card,row)
    if(planning){
      const tasks=['Verify eligibility and deadline',/hackathon|sprint/i.test(item.title+item.source)?'Choose a project and team':'Prepare application documents','Submit and save confirmation']
      tasks.forEach((task,index)=>{
        const label=node('label','')
        const box=node('input','')
        box.type='checkbox'
        box.checked=Boolean(item.done[index])
        box.onchange=()=>{item.done[index]=box.checked;save()}
        label.append(box,node('span',' '+task))
        card.append(label)
      })
    }
    const actions=node('div','')
    actions.className='actions'
    if(item.url && /^https?:\/\//i.test(item.url)){
      const link=node('a','View source ↗')
      link.href=item.url
      link.target='_blank'
      link.rel='noopener noreferrer'
      actions.append(link)
    }
    const button=node('button',saved[id]?(planning?'Remove':'✓ Saved'):'+ Save to plan')
    button.onclick=()=>{
      if(planning) delete saved[id]
      else if(saved[id]) return showPlan(true)
      else saved[id]={...item,done:[]}
      save()
      render()
    }
    actions.append(button)
    card.append(actions)
    cards.append(card)
  }
}

function showPlan(){switchView('planner')}
for(const view of ['research','planner','discover']) el(view).onclick=()=>switchView(view)
async function post(path,data){
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const result=await response.json()
  if(!response.ok) throw Error(result.error||'Request failed. Please retry.')
  return result
}
function connection(active){
  live=active
  loading=false
  reportStatus=''
  brief=null
  searchNumber++
  el('go').disabled=false
  document.body.classList.toggle('live',live)
  el('connect').textContent=live?'Produck connected':'Connect Produck'
  el('auth').hidden=live
  el('disconnect').hidden=!live
  items=live?[]:samples.slice(0,3)
  el('status').textContent=live?'Search to fetch live sources. Verify dates on the linked pages.':''
  render()
}
el('connect').onclick=()=>el('settings').showModal()
el('close').onclick=()=>el('settings').close()
el('auth').onsubmit=async event=>{
  event.preventDefault()
  const submit=event.submitter
  submit.disabled=true
  el('message').textContent='Checking MCP tools…'
  try{
    await post('/connect',{key:el('key').value})
    connection(true)
    el('message').textContent='Connected to search and execute.'
    el('settings').close()
  }catch(error){el('message').textContent=error.message}
  finally{el('key').value='';submit.disabled=false}
}
el('disconnect').onclick=async()=>{
  await post('/disconnect',{})
  connection(false)
  el('message').textContent=''
  el('settings').close()
}
el('search').onsubmit=async event=>{
  event.preventDefault()
  const query=el('query').value.trim()
  if(!query)return
  if(researchMode)return researchQuestion(query)
  const number=++searchNumber
  let message=''
  if(live){
    el('go').disabled=true
    el('status').textContent='Searching via Produck · Exa and Tavily…'
    items=[]
    render()
    try{
      const result=await post('/search',{query})
      if(number!==searchNumber)return
      items=result.items
      message=result.warnings.join(' ') || 'Web results · Check deadlines and eligibility at the source.'
    }catch(error){
      if(number!==searchNumber)return
      message=error.message
    }finally{if(number===searchNumber)el('go').disabled=false}
  }else{
    const types=query.match(/hackathon|internship|scholarship/gi)
    const words=types||query.toLowerCase().split(/\W+/).filter(word=>word.length>2||word==='ai')
    items=samples.filter(item=>words.some(word=>(item.source+' '+item.title+' '+item.description).toLowerCase().includes(word.toLowerCase())))
    message=items.length?'Fictional examples for practice. Connect Produck for live search.':'No sample matches. Try a suggested search or connect Produck.'
  }
  if(!planning&&!researchMode)el('status').textContent=message
  render()
  el('results').scrollIntoView({behavior:'smooth',block:'nearest'})
}
save()
switchView('research')
fetch('/status').then(r=>r.json()).then(status=>{
  if(status.connected)connection(true)
  else if(status.configured){
    el('key').required=false
    el('key').placeholder='Leave blank for server key'
  }
})

const canvas=el('orb')
const context=canvas.getContext('2d')
const gradient=context.createLinearGradient(-190,-110,190,110)
gradient.addColorStop(0,'#63c0ff')
gradient.addColorStop(.44,'#377cff')
gradient.addColorStop(.76,'#9ebaff')
gradient.addColorStop(1,'#ff8177')
let tilt=0
canvas.onpointermove=event=>{tilt=event.offsetX/canvas.clientWidth-.5}
canvas.onpointerleave=()=>{tilt=0}
const still=matchMedia('(prefers-reduced-motion: reduce)').matches
let last=-100
function animate(time){
  if(!still)requestAnimationFrame(animate)
  if(time-last<40||planning||document.hidden)return
  last=time
  const phase=time*.0006+tilt
  context.setTransform(1,0,0,1,450,220)
  context.clearRect(-450,-220,900,440)
  context.globalCompositeOperation='lighter'
  context.strokeStyle=gradient
  context.lineWidth=1.35
  context.globalAlpha=.31
  for(let i=0;i<108;i++){
    const angle=i*Math.PI/54
    context.beginPath()
    for(let j=0;j<=180;j++){
      const a=j*Math.PI/90
      const r=144+28*Math.sin(3*a+phase+angle)+15*Math.cos(2*angle-a)
      const x=r*Math.cos(a)
      const y=r*Math.sin(a)*(.65+.34*Math.cos(angle+phase))
      const rotation=.72*Math.sin(angle+phase*.4)-.32
      context.lineTo(x*Math.cos(rotation)-y*Math.sin(rotation),x*Math.sin(rotation)+y*Math.cos(rotation))
    }
    context.stroke()
  }
}
animate(0)
