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
let failedSearch=null
let providerLabel='Connect Produck to start'
let loading=false
let reportStatus=''

function scenarioMath(fees,rates,units){
  // Integer cents keep crossings and small differences stable.
  const cost=(i,u)=>fees[i]+rates[i]*u
  const gap=u=>cost(0,u)-cost(1,u)
  const slope=rates[0]-rates[1]
  const cross=slope?(fees[1]-fees[0])/slope:null
  const low=Math.floor(units*.8),high=Math.ceil(units*1.2)
  const delta=gap(units)
  return {cost,delta,cross:cross!==null&&cross>=0?cross:null,
    totals:[cost(0,units),cost(1,units)],winner:delta===0?null:delta<0?0:1,
    low,high,stable:Math.sign(gap(low))===Math.sign(gap(high))}
}

function drawScenario(){
  const output=el('lab-answer'),chart=el('lab-chart'),notes=el('lab-notes')
  for(const box of [output,chart,notes])box.replaceChildren()
  const money=n=>(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
  const units=el('lab-units').valueAsNumber
  const names=['A','B'].map(k=>el('name'+k).value.trim()||'Plan '+k)
  const fees=['A','B'].map(k=>Math.round(100*el('fee'+k).valueAsNumber))
  const rates=['A','B'].map(k=>Math.round(100*el('rate'+k).valueAsNumber))
  const invalid=[...el('lab').querySelectorAll('input[type=number]')].some(f=>!f.value||!f.validity.valid)
  el('lab-export').disabled=invalid
  if(invalid){output.textContent='Use whole units from 0 to 1,000,000 and non-negative prices with up to two decimal places.';return}
  const {cost,delta,cross,totals,winner,low,high,stable}=scenarioMath(fees,rates,units)
  const top=Math.min(1000000,Math.max(300,Math.ceil(units/300)*300,cross!==null&&cross<=1000000?Math.ceil(cross*1.25):0))
  el('lab-range').max=top
  el('lab-range').value=units
  output.append(node('h3',winner===null?'Both plans cost the same.':names[winner]+' saves '+money(Math.abs(delta))+' at '+units+' units.'))
  for(const i of [0,1])output.append(node('p',(i?'B · ':'A · ')+names[i]+'  —  '+money(fees[i])+' + '+money(rates[i])+' × '+units+' = '+money(totals[i])))
  const ceiling=Math.max(1,cost(0,top),cost(1,top))
  const x=u=>18+524*u/top,y=n=>158-140*n/ceiling
  const pen=(tag,attrs,label='')=>{
    const e=document.createElementNS('http://www.w3.org/2000/svg',tag)
    for(const [key,value] of Object.entries(attrs))e.setAttribute(key,value)
    e.textContent=label
    chart.append(e)
  }
  const line=(x1,y1,x2,y2,stroke,width=1,dash='none')=>pen('line',{x1,y1,x2,y2,stroke,'stroke-width':width,'stroke-dasharray':dash})
  for(let i=0;i<=4;i++)line(18,158-i*35,542,158-i*35,'#e8ddd1')
  line(x(units),10,x(units),158,'#766b60',1.3,'4 4')
  for(const i of [0,1]){
    const color=i?'#515592':'#ae4828'
    line(18,y(fees[i]),542,y(cost(i,top)),color,3,i?'8 4':'none')
    pen('circle',{cx:x(units),cy:y(totals[i]),r:5,fill:color,stroke:'white'})
  }
  pen('text',{x:18,y:184},'0')
  pen('text',{x:542,y:184,'text-anchor':'end'},top+' units')
  if(cross!==null&&cross<=top){
    pen('circle',{cx:x(cross),cy:y(cost(0,cross)),r:5,fill:'#fff',stroke:'#54382d','stroke-width':2})
  }
  const threshold=cross===null?(delta===0?'The costs are identical at every usage level.':'The plans never cross at non-negative usage.'):
    (Number.isInteger(cross)?'Equal cost at '+cross+' units.':'The cheaper plan switches between '+Math.floor(cross)+' and '+Math.ceil(cross)+' units.')+
    ' Above that, '+names[rates[0]<rates[1]?0:1]+' costs less.'
  notes.append(node('strong',threshold),node('p','Usage stress test · '+low+'–'+high+' units. '+(stable?'The result stays the same across this range.':'The recommendation changes or reaches a tie in this range.')))
}

function openScenario(){
  el('lab').open=true
  drawScenario()
  el('lab').scrollIntoView({behavior:'smooth',block:'start'})
}
el('lab').addEventListener('toggle',()=>{if(el('lab').open)drawScenario()})
el('lab').addEventListener('input',event=>{
  if(event.target===el('lab-range'))el('lab-units').value=event.target.value
  el('lab-origin').textContent='Your assumptions · Runs locally'
  drawScenario()
})
el('lab-reset').onclick=()=>{
  for(const input of el('lab').querySelectorAll('input'))input.value=input.defaultValue
  el('lab-origin').textContent='Illustrative values · Runs locally'
  drawScenario()
}
el('lab-export').onclick=()=>{
  const text=['Aether · What-If Lab',el('lab-origin').textContent,el('lab-answer').innerText,el('lab-notes').innerText].join('\n\n')
  const a=node('a','')
  a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
  a.download='aether-scenario.txt'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

const compact=matchMedia('(max-width:820px)')
function sidebar(open){
  document.body.classList.toggle('rail-open',open)
  el('menuToggle').setAttribute('aria-expanded',String(open))
  el('shade').hidden=!compact.matches||!open
  el('sidebar').inert=!open
}
sidebar(!compact.matches)
compact.addEventListener('change',()=>sidebar(!compact.matches))
el('menuToggle').onclick=()=>sidebar(!document.body.classList.contains('rail-open'))
el('shade').onclick=()=>sidebar(false)
function revealTools(open){
  el('toolList').hidden=!open
  el('toolsToggle').setAttribute('aria-expanded',String(open))
}
el('toolsToggle').onclick=()=>revealTools(el('toolList').hidden)
document.addEventListener('click',e=>{if(!e.target.closest('.composer-tools'))revealTools(false)})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    revealTools(false)
    if(compact.matches)sidebar(false)
  }
})
function syncPrompt(){
  const input=el('query')
  el('clearQuery').hidden=!input.value
  input.style.height='auto'
  input.style.height=Math.min(175,Math.max(62,input.scrollHeight))+'px'
}
el('query').oninput=syncPrompt
el('query').onkeydown=event=>{
  if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){
    event.preventDefault()
    if(!el('go').disabled)el('search').requestSubmit()
  }
}
el('clearQuery').onclick=()=>{el('query').value='';syncPrompt();el('query').focus()}
el('compareTool').onclick=()=>{
  revealTools(false)
  const field=el('query')
  const original=field.value.trim()
  field.value='Compare '+(original||'option A')+' and option B'
  field.focus()
  field.setSelectionRange(original?field.value.length-8:8,original?field.value.length:16)
  el('answerMode').value='research'
  syncPrompt()
  modeHint()
}
function modeHint(){
  el('modeHint').textContent=researchMode?({auto:'',local:'Works offline for supported calculations and logic questions.',research:'Searches live sources via Produck and may use credits.'})[el('answerMode').value]:''
}
el('answerMode').onchange=modeHint
el('quickChat').onclick=el('newChat').onclick=()=>{
  ++searchNumber
  brief=null
  failedSearch=null
  loading=false
  reportStatus=''
  el('go').disabled=false
  el('lab').open=false
  el('answerMode').value='auto'
  switchView('research')
  window.scrollTo(0,0)
  el('query').focus()
}
el('labTool').onclick=el('sideLab').onclick=()=>{
  revealTools(false)
  if(!researchMode)switchView('research')
  if(compact.matches)sidebar(false)
  openScenario()
}
function switchView(view){
  if(compact.matches)sidebar(false)
  researchMode=view==='research'
  el('lab').hidden=!researchMode
  el('reasoning').hidden=true
  planning=view==='planner'
  el('preferences').hidden=researchMode
  renderMemory()
  el('headline').textContent=researchMode?'What are we exploring today?':'Find your next opportunity'
  el('intro').textContent=researchMode?'Research beyond answers. Explore consequences.':'Explore hackathons, internships and scholarships that fit your skills.'
  el('query').placeholder=researchMode?'Ask Aether anything…':'Search opportunities'
  for(const id of ['modeLabel','toolsToggle'])el(id).hidden=!researchMode
  modeHint()
  el('query').setAttribute('aria-label',researchMode?'Research question':'Search opportunities')
  el('query').value=researchMode?brief?.question||failedSearch?.question||'':''
  syncPrompt()
  el('status').textContent=''
  render()
}

function terms(text){
  return new Set((text.toLowerCase().match(/[\p{L}\p{M}\d]+/gu)||[]).filter(t=>!stop.has(t)&&!['what','why','how','new','latest','using','research','which','was','into','also','were','its','than','been','more'].includes(t)).map(t=>t.replace(/([a-z]{3,})ies$/,'$1y').replace(/([a-z]{3,})s$/,'$1')))
}
function overlap(a,b){
  let common=0
  for(const word of a) if(b.has(word)) common++
  return common/Math.sqrt((a.size||1)*(b.size||1))
}

const ratingKey='aether-research-ratings-v1'
const ratings=new Map(JSON.parse(localStorage.getItem(ratingKey)||'[]'))

function evidenceFeatures(candidate,source){
  const text=candidate.quote
  return [
    Number(source.source.includes('openalex')),
    Number(source.source.includes('wikipedia')),
    Number(/\d/.test(text)),
    Number(/\b(however|but|despite|limitations?|challenges?|risks?)\b/i.test(text)),
    Number(/\b(review|overview|discussed|explored|future directions)\b/i.test(text)),
    text.length/320,
    candidate.relevance
  ]
}

// Fit a small regularised logistic ranker from local ratings, including edits and undo.
function fitPreferences(){
  const examples=Array.from(ratings.values())
  if(!examples.length)return ()=>1
  const weights=examples[0].features.map(()=>0)
  const dot=x=>weights.reduce((sum,w,i)=>sum+w*x[i],0)
  let bias=0
  for(let epoch=0;epoch<60;epoch++){
    const gradient=weights.map(w=>-.04*w)
    let biasStep=0
    for(const {features,target} of examples){
      const prediction=1/(1+Math.exp(-bias-dot(features)))
      const step=(target-prediction)/examples.length
      biasStep+=step
      features.forEach((x,i)=>gradient[i]+=step*x)
    }
    bias+=.35*biasStep
    gradient.forEach((g,i)=>weights[i]+=.35*g)
  }
  return features=>Math.exp(.75*Math.tanh(dot(features)))
}

function ratingControls(finding,panel){
  const controls=node('div','')
  controls.className='votes'
  for(const [label,target] of [['Useful',1],['Not useful',0]]){
    const button=node('button',label)
    button.setAttribute('aria-pressed',String(ratings.get(finding.id)?.target===target))
    button.onclick=()=>{
      const remove=ratings.get(finding.id)?.target===target
      ratings.delete(finding.id)
      if(!remove) ratings.set(finding.id,{features:finding.features,target})
      if(ratings.size>200)ratings.delete(ratings.keys().next().value)
      localStorage.setItem(ratingKey,JSON.stringify([...ratings]))
      for(const child of controls.children)child.setAttribute('aria-pressed',String(!remove&&child===button))
      panel.querySelector('.training').textContent=trainingSummary()
    }
    controls.append(button)
  }
  return controls
}

function trainingSummary(){
  return ratings.size+' / 200 ratings saved in this browser. Re-rank now or run another search to apply them.'
}

// Passage scorer trained by train.mjs. Keep features in sync via the training command.
const passageWeights=[0.905353,0.472739,0.473683,1.028671,0.377616,0.9417,-0.909414,-1.126616,-0.840513,-1.166874,0.36823]
function passageFeatures(text){
  const patterns=[
    /\b(because|due to|therefore|causes?|leads? to|results? in|by reducing|by increasing|allows?|enables?|prevents?)\b/i,
    /\b(compared|whereas|unlike|rather than|relative to|higher|lower|fewer|more than|less than|versus|instead of)\b/i,
    /\b(defined as|refers to|means|consists of|is a|is the|uses? a|converts?|measures?)\b/i,
    /\b(observed|measured|detected|increased|decreased|reduced|found|estimated|recorded|declined|showed|revealed)\b/i,
    /\b(sample|participants|experiment|trial|survey of|cohort|dataset|patients|respondents|sampled)\b/i,
    /\b(limited by|uncertain|depends on|cannot|only when|may fail|difficult|insufficient|restricted to|does not)\b/i,
    /\b(this|our|the) (paper|work|article|chapter|report|review|study|column|section|guide)\b/i,
    /\b(discussed|explored|introduces|presents?|outlined|provides an overview|aims|will examine|reviews?|is based on|focuses on|describes)\b/i,
    /\b(important|significant|essential|exciting|interesting|potential|promising|future directions|various)\b/i,
    /\b(click|discover|learn more|read more|best|buy|sign up|download|contact us)\b/i,
    /\d+(\.\d+)?\s*(%|km|kg|hours?|days?|years?|cycles?|times|degrees?|million|billion)/i
  ]
  return patterns.map(pattern=>Number(pattern.test(text)))
}
function passageWeight(text){
  const inputs=passageFeatures(text)
  const score=passageWeights.reduce((sum,w,i)=>sum+w*inputs[i],0)
  return Math.exp(1.3*Math.tanh(score/2))
}

// Separate the user's instruction from the subject before searching or ranking.
function reasoningWords(text){
  const tokens=(text.toLowerCase().match(/[a-z]+/g)||[]).filter(w=>!/^(the|what|is|a|its|their|it|this|of|to|in|at|an|and|are|who)$/.test(w))
  return [...new Set([...tokens,...tokens.slice(1).map((w,i)=>tokens[i]+'_'+w)])]
}
const routeModel={"keys":["logic","ratio","average","journey","price","unit","rank","change","other"],"weights":{"all":[2.397,-0.3,-0.3,-0.3,-0.3,-0.3,-0.3,-0.3,-0.3],"cats":[0.654,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082],"mammals":[0.654,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082],"all_cats":[0.654,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082],"cats_mammals":[0.654,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082],"birds":[0.652,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081],"animals":[0.652,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081],"all_birds":[0.652,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081],"birds_animals":[0.652,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081],"does":[1.212,-0.263,-0.263,-0.263,-0.325,-0.263,-0.263,-0.303,0.732],"follow":[1.405,-0.161,-0.161,-0.161,-0.155,-0.161,-0.161,-0.158,-0.288],"does_follow":[1.405,-0.161,-0.161,-0.161,-0.155,-0.161,-0.161,-0.158,-0.288],"no":[0.92,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115],"squares":[0.92,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115],"circles":[0.92,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115],"no_squares":[0.92,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115],"squares_circles":[0.92,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115],"if":[0.499,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062],"cars":[0.499,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062],"vehicles":[0.499,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062],"if_all":[0.499,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062],"all_cars":[0.499,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062],"cars_vehicles":[0.499,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062,-0.062],"conclusion":[1.095,-0.137,-0.137,-0.137,-0.137,-0.137,-0.137,-0.137,-0.137],"true":[2.168,-0.271,-0.271,-0.271,-0.271,-0.271,-0.271,-0.271,-0.271],"conclusion_true":[1.095,-0.137,-0.137,-0.137,-0.137,-0.137,-0.137,-0.137,-0.137],"member":[2.673,-0.334,-0.334,-0.334,-0.334,-0.334,-0.334,-0.334,-0.334],"any":[1.363,-0.167,-0.167,-0.167,-0.2,-0.167,-0.167,-0.167,-0.161],"included":[1.311,-0.192,-0.192,-0.192,0.174,-0.192,-0.192,-0.191,-0.335],"any_included":[1.363,-0.167,-0.167,-0.167,-0.2,-0.167,-0.167,-0.167,-0.161],"every":[0.92,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115],"dog":[0.92,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115],"animal":[0.92,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115],"every_dog":[0.92,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115],"dog_animal":[0.92,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115,-0.115],"deduce":[1.349,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169],"whether":[1.349,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169],"deduce_whether":[1.349,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169],"given":[1.088,-0.136,-0.136,-0.136,-0.136,-0.136,-0.136,-0.136,-0.136],"true_given":[1.088,-0.136,-0.136,-0.136,-0.136,-0.136,-0.136,-0.136,-0.136],"members":[0.647,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081],"students":[0.647,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081],"all_members":[0.647,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081],"members_students":[0.647,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081,-0.081],"split":[-0.293,2.369,-0.293,-0.293,-0.28,-0.293,-0.293,-0.293,-0.331],"ratio":[-0.43,3.442,-0.43,-0.43,-0.431,-0.43,-0.43,-0.43,-0.43],"split_ratio":[-0.047,0.377,-0.047,-0.047,-0.047,-0.047,-0.047,-0.047,-0.047],"divide":[-0.249,2,-0.249,-0.249,-0.243,-0.249,-0.249,-0.248,-0.266],"divide_ratio":[-0.053,0.426,-0.053,-0.053,-0.053,-0.053,-0.053,-0.053,-0.053],"share":[-0.21,1.678,-0.21,-0.21,-0.21,-0.21,-0.21,-0.21,-0.21],"proportionally":[-0.154,1.229,-0.154,-0.154,-0.154,-0.154,-0.154,-0.154,-0.154],"share_proportionally":[-0.154,1.229,-0.154,-0.154,-0.154,-0.154,-0.154,-0.154,-0.154],"between":[-0.195,1.291,-0.196,-0.196,-0.452,-0.196,-0.196,-0.203,0.341],"split_between":[-0.106,0.872,-0.106,-0.106,-0.092,-0.106,-0.106,-0.105,-0.147],"distribute":[-0.084,0.675,-0.084,-0.084,-0.084,-0.084,-0.084,-0.084,-0.084],"distribute_ratio":[-0.084,0.675,-0.084,-0.084,-0.084,-0.084,-0.084,-0.084,-0.084],"parts":[-0.084,0.67,-0.084,-0.084,-0.084,-0.084,-0.084,-0.084,-0.084],"ratio_parts":[-0.084,0.67,-0.084,-0.084,-0.084,-0.084,-0.084,-0.084,-0.084],"allocate":[-0.083,0.666,-0.083,-0.083,-0.083,-0.083,-0.083,-0.083,-0.083],"allocate_ratio":[-0.083,0.666,-0.083,-0.083,-0.083,-0.083,-0.083,-0.083,-0.083],"share_ratio":[-0.058,0.461,-0.058,-0.058,-0.058,-0.058,-0.058,-0.058,-0.058],"among":[-0.139,1.107,-0.139,-0.139,-0.139,-0.139,-0.139,-0.139,-0.137],"divide_among":[-0.139,1.107,-0.139,-0.139,-0.139,-0.139,-0.139,-0.139,-0.137],"equally":[-0.165,1.331,-0.165,-0.165,-0.16,-0.165,-0.165,-0.165,-0.181],"split_equally":[-0.106,0.844,-0.106,-0.106,-0.106,-0.106,-0.106,-0.106,-0.103],"divide_equally":[-0.061,0.497,-0.061,-0.061,-0.054,-0.061,-0.061,-0.06,-0.079],"equally_between":[-0.061,0.497,-0.061,-0.061,-0.054,-0.061,-0.061,-0.06,-0.079],"ratio_split":[-0.041,0.33,-0.041,-0.041,-0.041,-0.041,-0.041,-0.041,-0.041],"average":[-0.575,-0.575,3.459,0.785,-0.575,-0.572,-0.614,-0.575,-0.759],"scores":[-0.08,-0.08,0.697,-0.14,-0.08,-0.08,-0.079,-0.08,-0.078],"average_scores":[-0.08,-0.08,0.697,-0.14,-0.08,-0.08,-0.079,-0.08,-0.078],"mean":[-0.468,-0.468,3.745,-0.468,-0.468,-0.468,-0.468,-0.468,-0.468],"numbers":[-0.086,-0.086,0.685,-0.086,-0.086,-0.086,-0.086,-0.086,-0.086],"mean_numbers":[-0.086,-0.086,0.685,-0.086,-0.086,-0.086,-0.086,-0.086,-0.086],"find":[-0.079,-0.079,0.693,-0.139,-0.079,-0.08,-0.079,-0.079,-0.077],"find_average":[-0.079,-0.079,0.693,-0.139,-0.079,-0.08,-0.079,-0.079,-0.077],"compute":[-0.085,-0.085,0.68,-0.085,-0.085,-0.085,-0.085,-0.085,-0.085],"compute_mean":[-0.085,-0.085,0.68,-0.085,-0.085,-0.085,-0.085,-0.085,-0.085],"weighted":[-0.079,-0.079,0.688,-0.139,-0.079,-0.079,-0.078,-0.079,-0.077],"weighted_average":[-0.079,-0.079,0.688,-0.139,-0.079,-0.079,-0.078,-0.079,-0.077],"combined":[-0.135,-0.135,1.119,-0.179,-0.135,-0.135,-0.134,-0.135,-0.133],"combined_average":[-0.065,-0.065,0.562,-0.11,-0.065,-0.065,-0.064,-0.065,-0.063],"combined_mean":[-0.071,-0.071,0.566,-0.07,-0.071,-0.071,-0.071,-0.071,-0.071],"score":[-0.078,-0.078,0.68,-0.138,-0.078,-0.078,-0.077,-0.078,-0.076],"average_score":[-0.078,-0.078,0.68,-0.138,-0.078,-0.078,-0.077,-0.078,-0.076],"calculate":[-0.056,-0.056,0.482,-0.091,-0.056,-0.056,-0.056,-0.056,-0.055],"values":[-0.056,-0.056,0.482,-0.091,-0.056,-0.056,-0.056,-0.056,-0.055],"calculate_average":[-0.056,-0.056,0.482,-0.091,-0.056,-0.056,-0.056,-0.056,-0.055],"average_values":[-0.056,-0.056,0.482,-0.091,-0.056,-0.056,-0.056,-0.056,-0.055],"overall":[-0.077,-0.077,0.673,-0.137,-0.077,-0.077,-0.076,-0.077,-0.075],"overall_average":[-0.077,-0.077,0.673,-0.137,-0.077,-0.077,-0.076,-0.077,-0.075],"arithmetic":[-0.083,-0.083,0.663,-0.083,-0.083,-0.083,-0.083,-0.083,-0.083],"arithmetic_mean":[-0.083,-0.083,0.663,-0.083,-0.083,-0.083,-0.083,-0.083,-0.083],"speed":[-0.558,-0.558,-1.172,1.499,-0.558,-0.655,0.172,-0.558,2.389],"average_speed":[-0.091,-0.091,-0.827,1.712,-0.091,-0.088,-0.138,-0.091,-0.294],"km":[-0.06,-0.06,-0.052,0.656,-0.06,-0.151,-0.078,-0.06,-0.136],"per":[-0.262,-0.262,-0.255,0.366,-0.262,1.737,-0.406,-0.262,-0.394],"hour":[-0.06,-0.06,-0.052,0.656,-0.06,-0.151,-0.078,-0.06,-0.136],"speed_km":[-0.06,-0.06,-0.052,0.656,-0.06,-0.151,-0.078,-0.06,-0.136],"km_per":[-0.06,-0.06,-0.052,0.656,-0.06,-0.151,-0.078,-0.06,-0.136],"per_hour":[-0.06,-0.06,-0.052,0.656,-0.06,-0.151,-0.078,-0.06,-0.136],"how":[-0.34,-0.34,-0.34,1.838,-0.34,-0.34,-0.34,-0.033,0.237],"far":[-0.048,-0.048,-0.048,0.401,-0.048,-0.048,-0.048,-0.055,-0.06],"can":[-0.048,-0.048,-0.048,0.401,-0.048,-0.048,-0.048,-0.055,-0.06],"travel":[-0.243,-0.243,-0.243,1.992,-0.243,-0.243,-0.243,-0.26,-0.272],"how_far":[-0.048,-0.048,-0.048,0.401,-0.048,-0.048,-0.048,-0.055,-0.06],"far_can":[-0.048,-0.048,-0.048,0.401,-0.048,-0.048,-0.048,-0.055,-0.06],"can_travel":[-0.048,-0.048,-0.048,0.401,-0.048,-0.048,-0.048,-0.055,-0.06],"distance":[-0.404,-0.404,-0.404,3.236,-0.404,-0.404,-0.404,-0.404,-0.404],"travelled":[-0.108,-0.108,-0.108,0.864,-0.108,-0.108,-0.108,-0.108,-0.108],"distance_travelled":[-0.108,-0.108,-0.108,0.864,-0.108,-0.108,-0.108,-0.108,-0.108],"total":[-0.074,-0.074,-0.074,0.595,-0.074,-0.074,-0.074,-0.074,-0.074],"covered":[-0.074,-0.074,-0.074,0.595,-0.074,-0.074,-0.074,-0.074,-0.074],"total_distance":[-0.074,-0.074,-0.074,0.595,-0.074,-0.074,-0.074,-0.074,-0.074],"distance_covered":[-0.074,-0.074,-0.074,0.595,-0.074,-0.074,-0.074,-0.074,-0.074],"many":[-0.15,-0.15,-0.15,1.269,-0.15,-0.15,-0.15,-0.174,-0.192],"kilometres":[-0.057,-0.057,-0.057,0.478,-0.057,-0.057,-0.057,-0.066,-0.073],"how_many":[-0.15,-0.15,-0.15,1.269,-0.15,-0.15,-0.15,-0.174,-0.192],"many_kilometres":[-0.057,-0.057,-0.057,0.478,-0.057,-0.057,-0.057,-0.066,-0.073],"time":[-0.14,-0.14,-0.14,1.116,-0.14,-0.14,-0.14,-0.139,-0.138],"travel_time":[-0.14,-0.14,-0.14,1.116,-0.14,-0.14,-0.14,-0.139,-0.138],"long":[-0.06,-0.06,-0.06,0.505,-0.06,-0.06,-0.06,-0.07,-0.078],"how_long":[-0.06,-0.06,-0.06,0.505,-0.06,-0.06,-0.06,-0.07,-0.078],"long_travel":[-0.06,-0.06,-0.06,0.505,-0.06,-0.06,-0.06,-0.07,-0.078],"for":[-0.167,-0.167,-0.154,0.711,-0.167,0.605,-0.2,-0.167,-0.296],"journey":[-0.082,-0.082,-0.069,0.839,-0.082,-0.113,-0.116,-0.082,-0.214],"speed_for":[-0.082,-0.082,-0.069,0.839,-0.082,-0.113,-0.116,-0.082,-0.214],"for_journey":[-0.082,-0.082,-0.069,0.839,-0.082,-0.113,-0.116,-0.082,-0.214],"hours":[-0.042,-0.042,-0.042,0.355,-0.042,-0.042,-0.042,-0.048,-0.053],"cover":[-0.042,-0.042,-0.042,0.355,-0.042,-0.042,-0.042,-0.048,-0.053],"many_hours":[-0.042,-0.042,-0.042,0.355,-0.042,-0.042,-0.042,-0.048,-0.053],"hours_cover":[-0.042,-0.042,-0.042,0.355,-0.042,-0.042,-0.042,-0.048,-0.053],"miles":[-0.054,-0.054,-0.054,0.456,-0.054,-0.054,-0.054,-0.063,-0.07],"many_miles":[-0.054,-0.054,-0.054,0.456,-0.054,-0.054,-0.054,-0.063,-0.07],"discount":[-0.545,-0.551,-0.533,-0.533,1.733,-0.533,-0.533,-0.561,2.054],"ke":[-0.078,-0.078,-0.078,-0.078,0.843,-0.078,-0.078,-0.094,-0.281],"baad":[-0.078,-0.078,-0.078,-0.078,0.843,-0.078,-0.078,-0.094,-0.281],"gst":[-0.388,-0.387,-0.388,-0.388,1.932,-0.388,-0.388,-0.414,0.809],"discount_ke":[-0.045,-0.045,-0.046,-0.046,0.482,-0.046,-0.046,-0.045,-0.165],"ke_baad":[-0.078,-0.078,-0.078,-0.078,0.843,-0.078,-0.078,-0.094,-0.281],"baad_gst":[-0.023,-0.023,-0.023,-0.023,0.219,-0.023,-0.023,-0.023,-0.058],"price":[-0.341,-0.341,-0.342,-0.342,0.896,-0.34,-0.342,-0.341,1.493],"after":[-0.092,-0.075,-0.076,-0.076,1.136,-0.076,-0.076,-0.075,-0.589],"tax":[-0.555,-0.544,-0.526,-0.526,1.458,-0.526,-0.526,-0.556,2.3],"price_after":[-0.05,-0.05,-0.051,-0.051,0.771,-0.051,-0.051,-0.05,-0.417],"after_discount":[-0.064,-0.047,-0.047,-0.047,0.79,-0.047,-0.047,-0.047,-0.443],"discount_tax":[-0.021,-0.021,-0.022,-0.022,0.42,-0.022,-0.022,-0.021,-0.27],"then":[-0.106,-0.106,-0.106,-0.106,1.138,-0.106,-0.106,-0.105,-0.396],"discount_then":[-0.106,-0.106,-0.106,-0.106,1.138,-0.106,-0.106,-0.105,-0.396],"then_gst":[-0.031,-0.031,-0.031,-0.031,0.322,-0.031,-0.031,-0.03,-0.107],"off":[-0.155,-0.156,-0.156,-0.156,1.517,-0.156,-0.156,-0.155,-0.426],"fir":[-0.09,-0.09,-0.091,-0.091,0.934,-0.091,-0.091,-0.09,-0.301],"off_fir":[-0.061,-0.062,-0.062,-0.062,0.611,-0.062,-0.062,-0.061,-0.179],"fir_tax":[-0.061,-0.062,-0.062,-0.062,0.611,-0.062,-0.062,-0.061,-0.179],"pehle":[-0.034,-0.034,-0.035,-0.035,0.526,-0.035,-0.035,-0.034,-0.285],"phir":[-0.034,-0.034,-0.035,-0.035,0.526,-0.035,-0.035,-0.034,-0.285],"pehle_discount":[-0.034,-0.034,-0.035,-0.035,0.526,-0.035,-0.035,-0.034,-0.285],"discount_phir":[-0.034,-0.034,-0.035,-0.035,0.526,-0.035,-0.035,-0.034,-0.285],"phir_tax":[-0.034,-0.034,-0.035,-0.035,0.526,-0.035,-0.035,-0.034,-0.285],"offer":[-0.033,-0.033,-0.034,-0.034,0.37,-0.034,-0.034,-0.05,-0.119],"kitna":[-0.287,-0.287,-0.287,-0.287,0.463,-0.287,-0.287,0.78,0.479],"offer_ke":[-0.033,-0.033,-0.034,-0.034,0.37,-0.034,-0.034,-0.05,-0.119],"baad_tax":[-0.033,-0.033,-0.034,-0.034,0.37,-0.034,-0.034,-0.05,-0.119],"tax_kitna":[-0.033,-0.033,-0.034,-0.034,0.37,-0.034,-0.034,-0.05,-0.119],"final":[-0.023,-0.023,-0.023,-0.023,0.267,-0.023,-0.023,-0.023,-0.107],"baad_final":[-0.023,-0.023,-0.023,-0.023,0.267,-0.023,-0.023,-0.023,-0.107],"final_price":[-0.023,-0.023,-0.023,-0.023,0.267,-0.023,-0.023,-0.023,-0.107],"tax_included":[-0.043,-0.026,-0.026,-0.026,0.375,-0.026,-0.026,-0.026,-0.176],"included_after":[-0.043,-0.026,-0.026,-0.026,0.375,-0.026,-0.026,-0.026,-0.176],"chhoot":[-0.079,-0.079,-0.079,-0.079,0.674,-0.079,-0.079,-0.078,-0.124],"aur":[-0.096,-0.096,-0.096,-0.096,1.064,-0.096,-0.096,-0.095,-0.391],"chhoot_aur":[-0.079,-0.079,-0.079,-0.079,0.674,-0.079,-0.079,-0.078,-0.124],"aur_gst":[-0.079,-0.079,-0.079,-0.079,0.674,-0.079,-0.079,-0.078,-0.124],"sales":[-0.023,-0.023,-0.023,-0.023,0.32,-0.023,-0.023,-0.022,-0.161],"then_sales":[-0.023,-0.023,-0.023,-0.023,0.32,-0.023,-0.023,-0.022,-0.161],"sales_tax":[-0.023,-0.023,-0.023,-0.023,0.32,-0.023,-0.023,-0.022,-0.161],"plus":[-0.067,-0.067,-0.067,-0.067,0.573,-0.067,-0.067,-0.067,-0.103],"off_plus":[-0.067,-0.067,-0.067,-0.067,0.573,-0.067,-0.067,-0.067,-0.103],"plus_gst":[-0.067,-0.067,-0.067,-0.067,0.573,-0.067,-0.067,-0.067,-0.103],"hua":[-0.087,-0.087,-0.087,-0.087,0.363,-0.096,-0.087,0.438,-0.27],"discount_gst":[-0.03,-0.03,-0.03,-0.03,0.446,-0.03,-0.03,-0.062,-0.204],"gst_kitna":[-0.03,-0.03,-0.03,-0.03,0.446,-0.03,-0.03,-0.062,-0.204],"kitna_hua":[-0.03,-0.03,-0.03,-0.03,0.446,-0.03,-0.03,-0.062,-0.204],"pe":[-0.018,-0.018,-0.018,-0.018,0.398,-0.018,-0.018,-0.018,-0.27],"price_pe":[-0.018,-0.018,-0.018,-0.018,0.398,-0.018,-0.018,-0.018,-0.27],"pe_discount":[-0.018,-0.018,-0.018,-0.018,0.398,-0.018,-0.018,-0.018,-0.27],"discount_aur":[-0.018,-0.018,-0.018,-0.018,0.398,-0.018,-0.018,-0.018,-0.27],"aur_tax":[-0.018,-0.018,-0.018,-0.018,0.398,-0.018,-0.018,-0.018,-0.27],"lagao":[-0.029,-0.029,-0.03,-0.03,0.33,-0.03,-0.03,-0.029,-0.124],"discount_lagao":[-0.029,-0.029,-0.03,-0.03,0.33,-0.03,-0.03,-0.029,-0.124],"lagao_fir":[-0.029,-0.029,-0.03,-0.03,0.33,-0.03,-0.03,-0.029,-0.124],"fir_gst":[-0.029,-0.029,-0.03,-0.03,0.33,-0.03,-0.03,-0.029,-0.124],"after_off":[-0.029,-0.029,-0.03,-0.03,0.356,-0.03,-0.03,-0.029,-0.15],"off_tax":[-0.029,-0.029,-0.03,-0.03,0.356,-0.03,-0.03,-0.029,-0.15],"vat":[-0.054,-0.054,-0.055,-0.055,0.512,-0.055,-0.055,-0.054,-0.132],"then_vat":[-0.054,-0.054,-0.055,-0.055,0.512,-0.055,-0.055,-0.054,-0.132],"kaunsa":[-0.123,-0.123,-0.123,-0.123,-0.123,1.02,-0.138,-0.122,-0.144],"pack":[-0.142,-0.142,-0.142,-0.147,-0.142,1.221,-0.162,-0.165,-0.178],"sasta":[-0.194,-0.194,-0.194,-0.193,-0.194,1.701,-0.347,-0.193,-0.192],"kaunsa_pack":[-0.074,-0.074,-0.074,-0.074,-0.074,0.585,-0.069,-0.073,-0.073],"pack_sasta":[-0.074,-0.074,-0.074,-0.074,-0.074,0.585,-0.069,-0.073,-0.073],"which":[-0.603,-0.603,-0.603,-0.622,-0.603,0.802,1.938,-0.603,0.897],"cheaper":[-0.176,-0.176,-0.176,-0.188,-0.176,1.507,-0.237,-0.176,-0.204],"kg":[-0.026,-0.026,-0.026,-0.031,-0.026,0.248,-0.051,-0.026,-0.038],"which_pack":[-0.026,-0.026,-0.026,-0.031,-0.026,0.248,-0.051,-0.026,-0.038],"pack_cheaper":[-0.026,-0.026,-0.026,-0.031,-0.026,0.248,-0.051,-0.026,-0.038],"cheaper_per":[-0.056,-0.056,-0.056,-0.069,-0.056,0.558,-0.122,-0.056,-0.086],"per_kg":[-0.026,-0.026,-0.026,-0.031,-0.026,0.248,-0.051,-0.026,-0.038],"better":[-0.086,-0.086,-0.086,-0.123,-0.086,0.722,-0.085,-0.086,-0.084],"value":[-0.086,-0.086,-0.086,-0.123,-0.086,0.722,-0.085,-0.086,-0.084],"money":[-0.086,-0.086,-0.086,-0.123,-0.086,0.722,-0.085,-0.086,-0.084],"better_value":[-0.086,-0.086,-0.086,-0.123,-0.086,0.722,-0.085,-0.086,-0.084],"value_for":[-0.086,-0.086,-0.086,-0.123,-0.086,0.722,-0.085,-0.086,-0.084],"for_money":[-0.086,-0.086,-0.086,-0.123,-0.086,0.722,-0.085,-0.086,-0.084],"cost":[-0.115,-0.115,-0.116,-0.154,-0.115,0.953,-0.111,-0.115,-0.112],"litre":[-0.076,-0.076,-0.077,-0.104,-0.076,0.633,-0.073,-0.076,-0.074],"cost_per":[-0.115,-0.115,-0.116,-0.154,-0.115,0.953,-0.111,-0.115,-0.112],"per_litre":[-0.076,-0.076,-0.077,-0.104,-0.076,0.633,-0.073,-0.076,-0.074],"kis":[-0.047,-0.047,-0.047,-0.047,-0.047,0.459,-0.068,-0.082,-0.073],"ka":[-0.091,-0.091,-0.091,-0.091,-0.091,0.859,-0.111,-0.149,-0.142],"rate":[-0.381,-0.381,-0.381,-0.381,-0.381,0.375,-0.398,0.903,1.027],"kam":[-0.081,-0.081,-0.081,-0.08,-0.087,0.413,-0.101,0.202,-0.105],"hai":[-0.24,-0.24,-0.24,-0.24,-0.24,1.135,0.621,-0.273,-0.285],"kis_ka":[-0.047,-0.047,-0.047,-0.047,-0.047,0.459,-0.068,-0.082,-0.073],"ka_rate":[-0.091,-0.091,-0.091,-0.091,-0.091,0.859,-0.111,-0.149,-0.142],"rate_kam":[-0.047,-0.047,-0.047,-0.047,-0.047,0.459,-0.068,-0.082,-0.073],"kam_hai":[-0.047,-0.047,-0.047,-0.047,-0.047,0.459,-0.068,-0.082,-0.073],"unit":[-0.122,-0.122,-0.122,-0.129,-0.122,1.075,-0.162,-0.122,-0.173],"which_cheaper":[-0.031,-0.031,-0.031,-0.039,-0.031,0.315,-0.072,-0.031,-0.05],"per_unit":[-0.031,-0.031,-0.031,-0.039,-0.031,0.315,-0.072,-0.031,-0.05],"compare":[-0.174,-0.174,-0.174,-0.184,-0.174,1.48,-0.171,-0.196,-0.231],"gram":[-0.04,-0.04,-0.04,-0.051,-0.04,0.328,-0.039,-0.04,-0.039],"compare_cost":[-0.04,-0.04,-0.04,-0.051,-0.04,0.328,-0.039,-0.04,-0.039],"per_gram":[-0.04,-0.04,-0.04,-0.051,-0.04,0.328,-0.039,-0.04,-0.039],"pack_ka":[-0.045,-0.045,-0.045,-0.045,-0.045,0.407,-0.044,-0.068,-0.071],"rate_compare":[-0.045,-0.045,-0.045,-0.045,-0.045,0.407,-0.044,-0.068,-0.071],"kaun":[-0.32,-0.32,-0.32,-0.32,-0.32,0.719,1.524,-0.32,-0.32],"sa":[-0.062,-0.062,-0.062,-0.062,-0.062,0.573,-0.142,-0.062,-0.062],"padega":[-0.062,-0.062,-0.062,-0.062,-0.062,0.573,-0.142,-0.062,-0.062],"kaun_sa":[-0.062,-0.062,-0.062,-0.062,-0.062,0.573,-0.142,-0.062,-0.062],"sa_sasta":[-0.062,-0.062,-0.062,-0.062,-0.062,0.573,-0.142,-0.062,-0.062],"sasta_padega":[-0.062,-0.062,-0.062,-0.062,-0.062,0.573,-0.142,-0.062,-0.062],"more":[-0.086,-0.086,-0.086,-0.085,-0.086,0.965,-0.274,-0.086,-0.177],"economical":[-0.086,-0.086,-0.086,-0.085,-0.086,0.965,-0.274,-0.086,-0.177],"which_more":[-0.086,-0.086,-0.086,-0.085,-0.086,0.965,-0.274,-0.086,-0.177],"more_economical":[-0.086,-0.086,-0.086,-0.085,-0.086,0.965,-0.274,-0.086,-0.177],"deal":[-0.227,-0.227,-0.227,-0.226,-0.227,1.873,-0.268,-0.226,-0.245],"cheaper_deal":[-0.122,-0.122,-0.122,-0.121,-0.122,0.968,-0.117,-0.122,-0.12],"sasti":[-0.058,-0.058,-0.058,-0.058,-0.058,0.49,-0.086,-0.058,-0.057],"kaunsi":[-0.058,-0.058,-0.058,-0.058,-0.058,0.49,-0.086,-0.058,-0.057],"sasti_deal":[-0.058,-0.058,-0.058,-0.058,-0.058,0.49,-0.086,-0.058,-0.057],"deal_kaunsi":[-0.058,-0.058,-0.058,-0.058,-0.058,0.49,-0.086,-0.058,-0.057],"kaunsi_hai":[-0.058,-0.058,-0.058,-0.058,-0.058,0.49,-0.086,-0.058,-0.057],"best":[-0.13,-0.13,-0.13,-0.129,-0.13,0.215,-0.335,-0.13,0.898],"kaunsa_best":[-0.05,-0.05,-0.05,-0.05,-0.05,0.443,-0.07,-0.05,-0.072],"best_deal":[-0.05,-0.05,-0.05,-0.05,-0.05,0.443,-0.07,-0.05,-0.072],"deal_hai":[-0.05,-0.05,-0.05,-0.05,-0.05,0.443,-0.07,-0.05,-0.072],"costs":[-0.04,-0.04,-0.04,-0.052,-0.04,0.433,-0.108,-0.04,-0.072],"less":[-0.04,-0.04,-0.04,-0.052,-0.04,0.433,-0.108,-0.04,-0.072],"item":[-0.04,-0.04,-0.04,-0.052,-0.04,0.433,-0.108,-0.04,-0.072],"which_costs":[-0.04,-0.04,-0.04,-0.052,-0.04,0.433,-0.108,-0.04,-0.072],"costs_less":[-0.04,-0.04,-0.04,-0.052,-0.04,0.433,-0.108,-0.04,-0.072],"less_per":[-0.04,-0.04,-0.04,-0.052,-0.04,0.433,-0.108,-0.04,-0.072],"per_item":[-0.04,-0.04,-0.04,-0.052,-0.04,0.433,-0.108,-0.04,-0.072],"prices":[-0.164,-0.164,-0.164,-0.163,-0.162,0.66,-0.163,-0.163,0.482],"compare_unit":[-0.092,-0.092,-0.092,-0.091,-0.092,0.768,-0.091,-0.092,-0.125],"unit_prices":[-0.092,-0.092,-0.092,-0.091,-0.092,0.768,-0.091,-0.092,-0.125],"dono":[-0.061,-0.061,-0.061,-0.061,-0.061,0.569,-0.141,-0.061,-0.061],"mein":[-0.061,-0.061,-0.061,-0.061,-0.061,0.569,-0.141,-0.061,-0.061],"dono_mein":[-0.061,-0.061,-0.061,-0.061,-0.061,0.569,-0.141,-0.061,-0.061],"mein_sasta":[-0.061,-0.061,-0.061,-0.061,-0.061,0.569,-0.141,-0.061,-0.061],"sasta_kaun":[-0.061,-0.061,-0.061,-0.061,-0.061,0.569,-0.141,-0.061,-0.061],"fastest":[-0.334,-0.334,-0.334,-0.334,-0.334,-0.334,2.673,-0.334,-0.334],"sabse":[-0.258,-0.258,-0.258,-0.258,-0.258,-0.485,2.286,-0.257,-0.257],"tez":[-0.059,-0.059,-0.059,-0.059,-0.059,-0.094,0.503,-0.059,-0.059],"sabse_tez":[-0.059,-0.059,-0.059,-0.059,-0.059,-0.094,0.503,-0.059,-0.059],"tez_kaun":[-0.059,-0.059,-0.059,-0.059,-0.059,-0.094,0.503,-0.059,-0.059],"taller":[-0.334,-0.334,-0.334,-0.334,-0.334,-0.334,2.673,-0.334,-0.334],"lamba":[-0.058,-0.058,-0.058,-0.058,-0.058,-0.093,0.498,-0.058,-0.058],"sabse_lamba":[-0.058,-0.058,-0.058,-0.058,-0.058,-0.093,0.498,-0.058,-0.058],"lamba_kaun":[-0.058,-0.058,-0.058,-0.058,-0.058,-0.093,0.498,-0.058,-0.058],"slowest":[-0.11,-0.11,-0.11,-0.109,-0.11,-0.267,1.176,-0.11,-0.25],"which_slowest":[-0.11,-0.11,-0.11,-0.109,-0.11,-0.267,1.176,-0.11,-0.25],"shortest":[-0.334,-0.334,-0.334,-0.334,-0.334,-0.334,2.673,-0.334,-0.334],"dheere":[-0.057,-0.057,-0.057,-0.057,-0.057,-0.092,0.492,-0.057,-0.057],"sabse_dheere":[-0.057,-0.057,-0.057,-0.057,-0.057,-0.092,0.492,-0.057,-0.057],"dheere_kaun":[-0.057,-0.057,-0.057,-0.057,-0.057,-0.092,0.492,-0.057,-0.057],"oldest":[-0.334,-0.334,-0.334,-0.334,-0.334,-0.334,2.673,-0.334,-0.334],"cheapest":[-0.109,-0.109,-0.109,-0.108,-0.109,-0.265,1.169,-0.109,-0.249],"which_cheapest":[-0.109,-0.109,-0.109,-0.108,-0.109,-0.265,1.169,-0.109,-0.249],"rank":[-0.086,-0.086,-0.072,-0.248,-0.086,-0.083,0.963,-0.086,-0.217],"by":[-0.183,-0.183,-0.17,-0.338,-0.183,-0.18,1.73,-0.183,-0.311],"rank_by":[-0.086,-0.086,-0.072,-0.248,-0.086,-0.083,0.963,-0.086,-0.217],"by_speed":[-0.086,-0.086,-0.072,-0.248,-0.086,-0.083,0.963,-0.086,-0.217],"chhota":[-0.037,-0.037,-0.037,-0.037,-0.037,-0.117,0.374,-0.037,-0.037],"kaun_sabse":[-0.037,-0.037,-0.037,-0.037,-0.037,-0.117,0.374,-0.037,-0.037],"sabse_chhota":[-0.037,-0.037,-0.037,-0.037,-0.037,-0.117,0.374,-0.037,-0.037],"chhota_hai":[-0.037,-0.037,-0.037,-0.037,-0.037,-0.117,0.374,-0.037,-0.037],"mehenga":[-0.055,-0.055,-0.055,-0.055,-0.055,-0.104,0.491,-0.055,-0.055],"kya":[-0.055,-0.055,-0.055,-0.055,-0.055,-0.104,0.491,-0.055,-0.055],"sabse_mehenga":[-0.055,-0.055,-0.055,-0.055,-0.055,-0.104,0.491,-0.055,-0.055],"mehenga_kya":[-0.055,-0.055,-0.055,-0.055,-0.055,-0.104,0.491,-0.055,-0.055],"kya_hai":[-0.055,-0.055,-0.055,-0.055,-0.055,-0.104,0.491,-0.055,-0.055],"youngest":[-0.334,-0.334,-0.334,-0.334,-0.334,-0.334,2.673,-0.334,-0.334],"order":[-0.098,-0.098,-0.099,-0.093,-0.098,-0.098,0.78,-0.098,-0.096],"height":[-0.098,-0.098,-0.099,-0.093,-0.098,-0.098,0.78,-0.098,-0.096],"order_by":[-0.098,-0.098,-0.099,-0.093,-0.098,-0.098,0.78,-0.098,-0.096],"by_height":[-0.098,-0.098,-0.099,-0.093,-0.098,-0.098,0.78,-0.098,-0.096],"tallest":[-0.334,-0.334,-0.334,-0.334,-0.334,-0.334,2.673,-0.334,-0.334],"most":[-0.074,-0.074,-0.074,-0.073,-0.074,-0.163,0.755,-0.074,-0.149],"expensive":[-0.074,-0.074,-0.074,-0.073,-0.074,-0.163,0.755,-0.074,-0.149],"which_most":[-0.074,-0.074,-0.074,-0.073,-0.074,-0.163,0.755,-0.074,-0.149],"most_expensive":[-0.074,-0.074,-0.074,-0.073,-0.074,-0.163,0.755,-0.074,-0.149],"percentage":[-0.401,-0.402,-0.403,-0.403,-0.399,-0.403,-0.403,3.26,-0.447],"increase":[-0.141,-0.141,-0.141,-0.14,-0.141,-0.141,-0.141,1.126,-0.139],"percentage_increase":[-0.082,-0.082,-0.082,-0.082,-0.082,-0.082,-0.082,0.658,-0.081],"percent":[-0.438,-0.438,-0.438,-0.489,-0.451,-0.444,-0.438,3.603,-0.467],"change":[-0.148,-0.128,-0.128,-0.126,-0.211,-0.128,-0.128,0.695,0.301],"percent_change":[-0.089,-0.09,-0.09,-0.088,-0.1,-0.09,-0.09,0.756,-0.119],"growth":[-0.194,-0.194,-0.194,-0.193,-0.194,-0.28,-0.193,1.768,-0.327],"growth_rate":[-0.143,-0.143,-0.143,-0.143,-0.143,-0.231,-0.142,1.364,-0.278],"kitne":[-0.072,-0.072,-0.072,-0.071,-0.078,-0.081,-0.072,0.589,-0.071],"badha":[-0.137,-0.137,-0.137,-0.136,-0.18,-0.136,-0.137,1.181,-0.182],"kitne_percent":[-0.072,-0.072,-0.072,-0.071,-0.078,-0.081,-0.072,0.589,-0.071],"percent_badha":[-0.039,-0.039,-0.039,-0.038,-0.038,-0.039,-0.039,0.308,-0.038],"difference":[-0.084,-0.109,-0.084,-0.084,-0.358,-0.084,-0.084,0.383,0.503],"from":[-0.052,-0.052,-0.052,-0.052,-0.047,-0.052,-0.052,0.426,-0.067],"initial":[-0.052,-0.052,-0.052,-0.052,-0.047,-0.052,-0.052,0.426,-0.067],"percentage_difference":[-0.052,-0.052,-0.052,-0.052,-0.047,-0.052,-0.052,0.426,-0.067],"difference_from":[-0.052,-0.052,-0.052,-0.052,-0.047,-0.052,-0.052,0.426,-0.067],"from_initial":[-0.052,-0.052,-0.052,-0.052,-0.047,-0.052,-0.052,0.426,-0.067],"decrease":[-0.094,-0.094,-0.094,-0.094,-0.095,-0.094,-0.094,0.755,-0.093],"percentage_decrease":[-0.094,-0.094,-0.094,-0.094,-0.095,-0.094,-0.094,0.755,-0.093],"gira":[-0.078,-0.078,-0.078,-0.076,-0.078,-0.078,-0.078,0.622,-0.077],"percent_gira":[-0.078,-0.078,-0.078,-0.076,-0.078,-0.078,-0.078,0.622,-0.077],"pratishat":[-0.099,-0.099,-0.099,-0.099,-0.144,-0.099,-0.099,0.881,-0.145],"kitna_pratishat":[-0.099,-0.099,-0.099,-0.099,-0.144,-0.099,-0.099,0.881,-0.145],"pratishat_badha":[-0.099,-0.099,-0.099,-0.099,-0.144,-0.099,-0.099,0.881,-0.145],"drop":[-0.078,-0.078,-0.078,-0.076,-0.077,-0.077,-0.078,0.618,-0.077],"percent_drop":[-0.078,-0.078,-0.078,-0.076,-0.077,-0.077,-0.078,0.618,-0.077],"percent_growth":[-0.053,-0.053,-0.053,-0.052,-0.052,-0.051,-0.053,0.417,-0.051],"rise":[-0.206,-0.158,-0.158,-0.158,-0.153,-0.158,-0.158,0.676,0.475],"percentage_rise":[-0.091,-0.093,-0.093,-0.093,-0.093,-0.093,-0.093,0.775,-0.128],"percent_kam":[-0.034,-0.034,-0.034,-0.034,-0.04,-0.043,-0.034,0.286,-0.033],"kam_hua":[-0.034,-0.034,-0.034,-0.034,-0.04,-0.043,-0.034,0.286,-0.033],"decline":[-0.093,-0.093,-0.093,-0.093,-0.093,-0.093,-0.093,0.744,-0.092],"percentage_decline":[-0.093,-0.093,-0.093,-0.093,-0.093,-0.093,-0.093,0.744,-0.092],"much":[-0.034,-0.034,-0.034,-0.096,-0.034,-0.034,-0.034,0.342,-0.042],"did":[-0.034,-0.034,-0.034,-0.096,-0.034,-0.034,-0.034,0.342,-0.042],"grow":[-0.034,-0.034,-0.034,-0.096,-0.034,-0.034,-0.034,0.342,-0.042],"how_much":[-0.034,-0.034,-0.034,-0.096,-0.034,-0.034,-0.034,0.342,-0.042],"much_did":[-0.034,-0.034,-0.034,-0.096,-0.034,-0.034,-0.034,0.342,-0.042],"did_grow":[-0.034,-0.034,-0.034,-0.096,-0.034,-0.034,-0.034,0.342,-0.042],"grow_percent":[-0.034,-0.034,-0.034,-0.096,-0.034,-0.034,-0.034,0.342,-0.042],"percent_increase":[-0.06,-0.06,-0.06,-0.059,-0.06,-0.06,-0.06,0.477,-0.059],"kitna_percent":[-0.025,-0.025,-0.025,-0.024,-0.038,-0.024,-0.025,0.221,-0.036],"change_hua":[-0.025,-0.025,-0.025,-0.024,-0.038,-0.024,-0.025,0.221,-0.036],"explain":[-0.146,-0.146,-0.146,-0.146,-0.541,-0.146,-0.146,-0.145,1.564],"explain_gst":[-0.146,-0.146,-0.146,-0.146,-0.541,-0.146,-0.146,-0.145,1.564],"latest":[-0.192,-0.192,-0.192,-0.192,-0.305,-0.221,-0.192,-0.192,1.679],"latest_price":[-0.121,-0.121,-0.121,-0.121,-0.237,-0.119,-0.121,-0.121,1.081],"richest":[-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,1.349],"person":[-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,1.349],"richest_person":[-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,-0.169,1.349],"car":[-0.141,-0.141,-0.141,-0.141,-0.277,-0.141,-0.141,-0.141,1.266],"price_car":[-0.141,-0.141,-0.141,-0.141,-0.277,-0.141,-0.141,-0.141,1.266],"train":[-0.083,-0.083,-0.083,-0.083,-0.083,-0.183,-0.276,-0.083,0.959],"fast":[-0.083,-0.083,-0.083,-0.083,-0.083,-0.183,-0.276,-0.083,0.959],"which_train":[-0.083,-0.083,-0.083,-0.083,-0.083,-0.183,-0.276,-0.083,0.959],"train_fast":[-0.083,-0.083,-0.083,-0.083,-0.083,-0.183,-0.276,-0.083,0.959],"kharcha":[-0.109,-0.109,-0.109,-0.109,-0.158,-0.109,-0.109,-0.187,0.999],"aayega":[-0.109,-0.109,-0.109,-0.109,-0.158,-0.109,-0.109,-0.187,0.999],"kitna_kharcha":[-0.109,-0.109,-0.109,-0.109,-0.158,-0.109,-0.109,-0.187,0.999],"kharcha_aayega":[-0.109,-0.109,-0.109,-0.109,-0.158,-0.109,-0.109,-0.187,0.999],"why":[-0.175,-0.105,-0.105,-0.105,-0.173,-0.105,-0.105,-0.149,1.024],"inflation":[-0.116,-0.067,-0.067,-0.067,-0.061,-0.067,-0.067,-0.094,0.606],"why_does":[-0.175,-0.105,-0.105,-0.105,-0.173,-0.105,-0.105,-0.149,1.024],"does_inflation":[-0.116,-0.067,-0.067,-0.067,-0.061,-0.067,-0.067,-0.094,0.606],"inflation_rise":[-0.116,-0.067,-0.067,-0.067,-0.061,-0.067,-0.067,-0.094,0.606],"does_tax":[-0.061,-0.039,-0.039,-0.039,-0.113,-0.039,-0.039,-0.056,0.426],"tax_change":[-0.061,-0.039,-0.039,-0.039,-0.113,-0.039,-0.039,-0.056,0.426],"interest":[-0.155,-0.155,-0.155,-0.155,-0.155,-0.25,-0.153,-0.292,1.469],"rate_interest":[-0.155,-0.155,-0.155,-0.155,-0.155,-0.25,-0.153,-0.292,1.469],"news":[-0.073,-0.073,-0.073,-0.073,-0.071,-0.103,-0.073,-0.073,0.611],"about":[-0.073,-0.073,-0.073,-0.073,-0.071,-0.103,-0.073,-0.073,0.611],"latest_news":[-0.073,-0.073,-0.073,-0.073,-0.071,-0.103,-0.073,-0.073,0.611],"news_about":[-0.073,-0.073,-0.073,-0.073,-0.071,-0.103,-0.073,-0.073,0.611],"about_prices":[-0.073,-0.073,-0.073,-0.073,-0.071,-0.103,-0.073,-0.073,0.611],"do":[-0.063,-0.063,-0.063,-0.171,-0.063,-0.063,-0.063,-0.074,0.623],"solar":[-0.063,-0.063,-0.063,-0.171,-0.063,-0.063,-0.063,-0.074,0.623],"cells":[-0.063,-0.063,-0.063,-0.171,-0.063,-0.063,-0.063,-0.074,0.623],"work":[-0.063,-0.063,-0.063,-0.171,-0.063,-0.063,-0.063,-0.074,0.623],"how_do":[-0.063,-0.063,-0.063,-0.171,-0.063,-0.063,-0.063,-0.074,0.623],"do_solar":[-0.063,-0.063,-0.063,-0.171,-0.063,-0.063,-0.063,-0.074,0.623],"solar_cells":[-0.063,-0.063,-0.063,-0.171,-0.063,-0.063,-0.063,-0.074,0.623],"cells_work":[-0.063,-0.063,-0.063,-0.171,-0.063,-0.063,-0.063,-0.074,0.623],"difference_between":[-0.032,-0.058,-0.032,-0.032,-0.313,-0.032,-0.032,-0.04,0.574],"between_tax":[-0.032,-0.058,-0.032,-0.032,-0.313,-0.032,-0.032,-0.04,0.574],"tax_discount":[-0.032,-0.058,-0.032,-0.032,-0.313,-0.032,-0.032,-0.04,0.574],"phone":[-0.081,-0.081,-0.081,-0.08,-0.081,-0.226,-0.267,-0.081,0.976],"which_best":[-0.081,-0.081,-0.081,-0.08,-0.081,-0.226,-0.267,-0.081,0.976],"best_phone":[-0.081,-0.081,-0.081,-0.08,-0.081,-0.226,-0.267,-0.081,0.976]}}
function reasoningRoute(text){
  const words=reasoningWords(text)
  const scores=routeModel.keys.map((_,i)=>words.reduce((total,w)=>total+(routeModel.weights[w]?.[i]||0),0))
  const best=Math.max(...scores)
  return best>.45?routeModel.keys[scores.indexOf(best)]:'other'
}
// Only derive claims from explicit premises. Lack of a proof is not a negative.
function deduce(input){
  const parts=input.replace(/^given\s*:?\s*/i,'').split(/[.;?\n]+/).map(s=>s.trim()).filter(Boolean)
  const ask=parts.pop()?.match(/^(are all|is) (?:an? )?([\w-]+) (?:an? )?([\w-]+)$/i)
  if(!ask||!parts.length||parts.length>20)return
  const key=s=>s.toLowerCase().replace(/ies$/,'y').replace(/([^su])s$/,'$1')
  const rules=[],facts=[]
  for(const line of parts){
    const universal=line.match(/^(all|no|every) ([\w-]+) (?:are|is) (?:an? )?([\w-]+)$/i)
    const fact=line.match(/^([\w-]+) is (not )?(?:an? )?([\w-]+)$/i)
    if(universal){
      const [,type,a,b]=universal,negative=type.toLowerCase()==='no'
      rules.push([key(a),key(b),negative,line])
      if(negative)rules.push([key(b),key(a),true,line])
    }else if(fact)facts.push([fact[1].toLowerCase(),key(fact[3]),!!fact[2],line])
    else return
  }
  const [_,mode,subject,target]=ask
  const positive=new Map(),negative=new Map()
  if(mode.toLowerCase()==='are all'||/^is an? /i.test(ask[0]))positive.set(key(subject),[])
  else for(const [name,group,neg,line] of facts)
    if(name===subject.toLowerCase())(neg?negative:positive).set(group,[line])
  for(const [category,path] of positive){
    for(const [from,to,neg,line] of rules){
      const dest=neg?negative:positive
      if(from===category&&!dest.has(to))dest.set(to,[...path,line])
    }
  }
  for(const [k,path] of positive)if(negative.has(k))
    return {kind:'logic',answer:'The premises conflict. A reliable conclusion is not possible.',steps:[...new Set([...path,...negative.get(k)])]}
  const yes=positive.get(key(target)),no=negative.get(key(target))
  return {kind:'logic',answer:yes?'Yes, the conclusion follows.':no?'No, the premises rule it out.':'There is not enough information to decide.',
    steps:yes||no||['No stated rule connects the subject to the requested conclusion.']}
}

function quantitative(q,kind,nums,invalid,fmt){
  const done=(answer,...steps)=>({kind,answer,steps})
  if(kind==='ratio'&&/\b(split|divide|allocate|share|distribute)\b/.test(q)){
    const ratio=q.match(/\d+(?:\.\d+)?(?:\s*:\s*\d+(?:\.\d+)?){1,7}/)
    if(!ratio)return
    const weights=ratio[0].split(':').map(Number)
    const [amount]=q.replace(ratio[0],'').match(/\d+(?:\.\d+)?/g)||[]
    if(invalid||nums.length!==weights.length+1||weights.some(n=>n<=0)||/%/.test(q))return done('Use one amount and a positive ratio.')
    const sum=weights.reduce((a,b)=>a+b,0)
    return done('Shares in order: '+weights.map(w=>fmt(amount*w/sum)).join(', ')+'.',
      weights.join(' + ')+' = '+sum+' parts',...weights.map(w=>amount+' × '+w+' / '+sum+' = '+fmt(amount*w/sum)))
  }
  if(kind==='average'&&/\b(average|mean)\b/.test(q)&&nums.length>1){
    const groups=[...q.matchAll(/(\d+)\s+(?:people|students|players|items|scores|samples|pupils)\s+(?:with\s+)?(?:an? )?(?:average|mean)(?:d|ing|s)?(?: score)?(?: of)?\s+(\d+(?:\.\d+)?)/g)]
    if(groups.length>=2&&groups.length*2===nums.length&&!invalid&&groups.every(m=>+m[1]>0)){
      const total=groups.reduce((s,m)=>s+m[1]*m[2],0),count=groups.reduce((s,m)=>s+Number(m[1]),0)
      return done('Combined average: '+fmt(total/count)+'.',groups.map(m=>m[1]+' × '+m[2]).join(' + ')+' = '+fmt(total),fmt(total)+' / '+count+' = '+fmt(total/count))
    }
    if(!invalid&&/^(?:(?:calculate|find|what is|give me) )?(?:the )?(?:arithmetic )?(?:average|mean)(?: of)?[ :]+[\d.,\s]+(?:and [\d.]+)?\??$/.test(q)){
      const sum=nums.reduce((a,b)=>a+b,0)
      return done('Average: '+fmt(sum/nums.length)+'.',nums.join(' + ')+' = '+fmt(sum),fmt(sum)+' / '+nums.length+' = '+fmt(sum/nums.length))
    }
  }
  if(kind==='journey'&&/\b(km|miles?|mph|kmh)\b/.test(q)&&!invalid){
    const speed=q.match(/(\d+(?:\.\d+)?)\s*(km\/h|kmh|km per hour|mph|miles per hour)\b/)
    const distance=q.match(/(\d+(?:\.\d+)?)\s*(km|miles?)\b(?!\/h| per hour)/)
    const time=q.replace(/per hour/g,'').match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|mins?|minutes?)\b/)
    if(nums.length!==2||[speed,distance,time].filter(Boolean).length!==2||nums.includes(0))return
    const unit=(speed?.[2]||distance[2]).startsWith('k')?'km':'miles'
    if(distance&&distance[2].startsWith('k')!==(unit==='km'))return
    const mins=time?.[2].startsWith('m'),hours=time?+time[1]/(mins?60:1):0
    const convert=mins?[time[1]+' / 60 = '+fmt(hours)+' hours']:[]
    if(speed&&time)return done('Distance: '+fmt(speed[1]*hours)+' '+unit+'.',...convert,speed[1]+' × '+fmt(hours)+' = '+fmt(speed[1]*hours))
    if(distance&&time)return done('Average speed: '+fmt(distance[1]/hours)+' '+unit+' per hour.',...convert,distance[1]+' / '+fmt(hours)+' = '+fmt(distance[1]/hours))
    return done('Travel time: '+fmt(distance[1]/speed[1])+' hours.',distance[1]+' / '+speed[1]+' = '+fmt(distance[1]/speed[1]))
  }
}

function localReasoning(input){
  const q=input.toLowerCase().replace(/(\d),(?=\d{3}\b)/g,'$1').trim()
  let kind=reasoningRoute(q)
  // Specific numeric notation resolves ambiguous wording in short prompts.
  if(/\d\s*%/.test(q)&&/\b(discount|chhoot|off)\b/.test(q))kind='price'
  else if(/\d\s*:\s*\d/.test(q)&&/\bratio\b/.test(q))kind='ratio'
  else if(/\b(km|miles?|mph|kmh)\b/.test(q)&&/\b(speed|distance|how far|how long|travel time)\b/.test(q))kind='journey'
  else if(/\b(mean|average)\b/.test(q)&&!/\bspeed\b/.test(q))kind='average'
  if(kind==='logic'||/^(all |no |every |given |[\w-]+ is an? )/.test(q)){
    const inference=deduce(input)
    if(inference)return inference
  }
  const fmt=n=>Number(n.toFixed(4)).toString()
  const nums=[...q.matchAll(/\d+(?:\.\d+)?/g)].map(m=>+m[0])
  const result=(answer,...steps)=>({answer,steps,kind})
  const clarify=()=>result('Please specify the amounts, units and order of operations.')
  if(kind==='rank'||/ than | se /i.test(q)&&!nums.length)return chainAnswer(input)
  if(!nums.length||kind==='other')return
  const currencies=new Set((q.match(/[$€£₹]|\b(?:usd|inr|eur|gbp)\b/g)||[]).map(c=>({usd:'$',inr:'₹',eur:'€',gbp:'£'}[c]||c)))
  const invalid=currencies.size>1||nums.some(x=>!Number.isFinite(x)||x>1e10)||/[-−]\s*\d|\d,\d|\.\d+\.\d|(?:^|\s)\.\d|\d\s*(?:thousand|lakh|crore|million|billion|k\b)/.test(q)
  const computed=quantitative(q,kind,nums,invalid,fmt)
  if(computed)return computed
  if(kind==='price'&&/\b(discount|chhoot|off)\b/.test(q)&&/%/.test(q)){
    const rates=[...q.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map(m=>+m[1])
    const prices=q.replace(/\d+(?:\.\d+)?\s*%/g,'').match(/\d+(?:\.\d+)?/g)||[]
    const [discount,tax=0]=rates, price=Number(prices[0])
    const hasTax=/\b(tax|gst|vat)\b/.test(q)
    if(invalid||prices.length!==1||discount>100||tax>100||rates.length!==(hasTax?2:1)||rates.length!==q.split('%').length-1||
      /included|inclusive|already|before discount|cashback|shipping|original price|reverse|pre.tax|double|extra/.test(q)||
      (hasTax&&q.search(/\b(tax|gst|vat)\b/)<q.search(/\b(discount|chhoot|off)\b/)))return clarify()
    const reduced=price*(100-discount)/100, final=reduced*(100+tax)/100
    const steps=[('After discount')+' · '+price+' × '+fmt(100-discount)+' / 100 = '+fmt(reduced)]
    if(hasTax)steps.push(('Tax on the reduced price')+' · '+fmt(reduced)+' × '+fmt(100+tax)+' / 100 = '+fmt(final))
    return result('Final price is '+[...currencies].join('')+final.toFixed(2)+'.',...steps)
  }
  if(kind==='change'&&/\b(percent|percentage|pratishat)\b|%/.test(q)&&/\b(from|se|to)\b/.test(q)){
    if(nums.length!==2||invalid||/%|per year|annual|cagr/.test(q))return clarify()
    const [start,end]=nums
    if(start===0)return result('Percentage change is undefined from a zero starting value.')
    const delta=end-start, rate=100*delta/start
    return result(('Percentage change ')+fmt(rate)+'%',
      end+' − '+start+' = '+fmt(delta),fmt(delta)+' / '+start+' × 100 = '+fmt(rate)+'%')
  }
  if(kind==='unit'&&nums.length>=4&&/\b(kg|g|ml|litres?|liters?|l|grams?|items?|pieces?|pcs)\b/.test(q)){
    const matches=[...q.matchAll(/(\d+(?:\.\d+)?)\s*(kg|g|ml|litres?|liters?|l|grams?|items?|pieces?|pcs)\b/g)]
    if(invalid||matches.length!==2||nums.length!==4||/%|discount|tax|shipping|delivery|cashback/.test(q))return clarify()
    const units=matches.map(m=>m[2])
    const base=units.map(u=>/^(g|kg)/.test(u)?'kg':/^(l|ml)/.test(u)?'L':'item')
    const prices=q.replace(/\d+(?:\.\d+)?\s*(kg|g|ml|litres?|liters?|l|grams?|items?|pieces?|pcs)\b/g,'').match(/\d+(?:\.\d+)?/g)
    const sizes=matches.map((m,i)=>+m[1]/(/^(g|ml)/.test(units[i])?1000:1))
    if(base[0]!==base[1]||sizes.includes(0)||prices?.length!==2)return clarify()
    const rates=sizes.map((s,i)=>+prices[i]/s)
    const win=rates[0]<rates[1]?1:2
    const title=Math.abs(rates[0]-rates[1])<1e-8?('Both have the same unit price.'):
      'Pack '+win+(' costs less per unit.')
    return result(title,...rates.map((r,i)=>'Pack '+(i+1)+' · '+prices[i]+' / '+fmt(sizes[i])+' '+base[i]+' = '+fmt(r)+' per '+base[i]))
  }
}

function chainAnswer(input){
  const rel={faster:['fastest','slowest','tez','slow'],taller:['tallest','shortest','lamba','chhota'],older:['oldest','youngest','bada','chhota'],cheaper:['cheapest','most expensive','sasta','mehenga']}
  const pieces=input.trim().split(/[.;,?\n]+|\s+(?:and|aur)\s+/i).map(s=>s.trim()).filter(Boolean)
  const ask=pieces.pop()||''
  if(pieces.length<2||pieces.length>12)return
  const edges=new Map(),labels=new Map()
  let axis
  for(const part of pieces){
    const en=part.match(/^([\w-]+) is (faster|taller|older|cheaper) than ([\w-]+)$/i)
    const hn=part.match(/^([\w-]+) ([\w-]+) se (tez|lamba|bada|sasta) hai[n]?$/i)
    if(!en&&!hn)return
    const [a,b]=en?[en[1],en[3]]:[hn[1],hn[2]]
    const key=en?en[2].toLowerCase():Object.keys(rel).find(k=>rel[k][2]===hn[3].toLowerCase())
    if(axis&&key!==axis)return
    axis=key
    for(const s of [a,b])labels.set(s.toLowerCase(),s)
    const x=a.toLowerCase(),y=b.toLowerCase()
    if(!edges.has(x))edges.set(x,new Set())
    edges.get(x).add(y)
  }
  const dir=rel[axis].findIndex(w=>new RegExp('\\b'+w+'\\b','i').test(ask))
  if(dir<0)return
  const remaining=new Set(labels.keys()),order=[]
  const candidates=[...remaining].filter(x=>dir%2?!edges.get(x)?.size:![...remaining].some(y=>edges.get(y)?.has(x)))
  let ambiguous=false
  while(remaining.size){
    const heads=[...remaining].filter(x=>![...remaining].some(y=>edges.get(y)?.has(x)))
    if(!heads.length)return {answer:'These facts do not establish one consistent order.',steps:pieces,kind:'rank'}
    if(heads.length>1)ambiguous=true
    remaining.delete(heads[0])
    order.push(labels.get(heads[0]))
  }
  if(candidates.length!==1)return {answer:'There is not enough information to pick one winner.',steps:pieces,kind:'rank'}
  const winner=labels.get(candidates[0])
  if(ambiguous)return {answer:winner+' is the '+rel[axis][dir%2]+'.',steps:[...pieces,'The remaining order is only partially known.'],kind:'rank'}
  return {answer:winner+' is the '+rel[axis][dir%2]+'.',steps:[...pieces,order.join(' → ')],kind:'rank'}
}

function researchIntent(question,previous=''){
  question=question.trim().replace(/^(?:please |can you |could you |mujhe |bhai )+/i,'').replace(/\s+(?:please|in simple terms|in simple words|with sources|with citations)[?.!]*$/i,'')
  const plain=question.trim().replace(/[.?!]+$/,'')
  if(previous&&/^(?:short(?: (?:me|mein|mae))?|in short|tl;?dr|summari[sz]e(?: it| this)?|summary|short answer|briefly|ek line (?:me|mein))(?: batao| btao)?$/i.test(plain))
    return {subject:previous,summary:true,continuation:true,query:previous}
  if(previous&&/^(?:(?:iska|iski|iske|aur|give me the) )?(?:latest|recent|today|aaj|abhi|what['’]s new)(?: ka| ki| ke)?(?: updates?| news| data| info| research)?(?: batao| btao| do| dikhao)?$/i.test(plain)){
    const today=/today|aaj/i.test(plain)
    return {subject:previous,current:true,detailed:true,query:(today?'Today: ':'Latest updates on ')+previous}
  }
  const comparison=plain.match(/^(?:compare\s+|(?:what(?:'s| is) the )?differences? between\s+)(.+?)\s+(?:and|with|vs\.?|versus|to)\s+(.+)$/i)||
    plain.match(/^(.+?)\s+(?:vs\.?|versus)\s+(.+)$/i)||plain.match(/^(.+?)\s+aur\s+(.+?)\s+(?:mein|me|mae)\s+(?:kya\s+)?(?:farak|fark|difference)(?: hai[n]?)?$/i)
  if(comparison&&!/^(latest|recent) (updates? on |research on )?/i.test(plain)){
    const sides=comparison.slice(1).map(x=>x.trim())
    const subject=sides.join(' vs ')
    return {subject,sides,detailed:true,query:subject+' differences'}
  }
  const tradeoffs=plain.match(/^(?:(?:what are (?:the )?)?(?:pros and cons|advantages and disadvantages|benefits and risks)(?: of| for)?)(?:\s+(.+))?$/i)||plain.match(/^(.+?)\s+(?:ke\s+)?(?:pros and cons|fayde aur nuksan|faayde aur nuksaan)$/i)
  if(tradeoffs){
    const contextual=!tradeoffs[1]||/^(it|this|that)$/i.test(tradeoffs[1])
    const subject=contextual?previous:tradeoffs[1]
    return {subject,tradeoffs:true,detailed:true,continuation:contextual,query:'Benefits and drawbacks of '+subject}
  }
  const follow=plain.match(/^(?:what (?:are|about) (?:its |the )?|give me |show me |any |aur |iske |iski )?(examples?|applications?|uses?|benefits?|advantages?|risks?|limitations?|drawbacks?|disadvantages?|costs?|price|fayde|nuksan)(?: batao| btao)?$/i)
  if(follow&&previous){
    const focus=/benefit|advantage|fayde/i.test(follow[1])&&!/^dis/i.test(follow[1])?'Benefits':
      /risk|limitation|drawback|disadvantage|nuksan/i.test(follow[1])?'Drawbacks':
      /price|cost/i.test(follow[1])?'Costs':'Uses and examples'
    return {subject:previous,focus,detailed:true,continuation:true,query:focus+' of '+previous}
  }
  const how=plain.match(/^(.+?)\s+(?:kaise|kese|kse)\s+(?:kaam|kam|work)\s+(?:kart[ai]|krt[ai]|krta|karta|karte)(?:\s+(?:hai|hain|h))?$/i)
  if(how)question='How does '+how[1]+' work?'
  if(/^(?:how does (?:it|this|that) work|kaise kaam karta hai)$/i.test(plain)&&previous){
    return {subject:previous,mechanism:true,detailed:true,continuation:true,query:'How does '+previous+' work?'}
  }
  const current=/\b(what(?:['’]s| is) new|recent|latest|new developments|new research)\b/i.test(question)
  if(current){
    const subject=question.replace(/[?.!]\s*(?:brief me|give me|include|cite|with)\b.*$/i,'')
      .replace(/^(?:what(?:['’]s| is) new|what are the latest|latest|recent|new)\s+(?:(?:research|developments|papers|advances|findings|updates|news)\s+)?(?:(?:in|on|about|for)\s+)?/i,'')
      .replace(/\s+with (?:papers|sources|citations).*$/i,'').replace(/[?.!]+$/,'').trim()
    return {subject,current:true,detailed:true,query:((/research|papers|studies/i.test(question)?'Latest research on ':'Latest updates on ')+subject).slice(0,380)}
  }
  const detail=/\b(?:elab+orat\w*|elborat\w*|explain|expand|describe|in detail|details?|tell me more|go deeper|samjha\w*|samjho|batao|btao|aur batao|aur btao|vistaar|विस्तार|समझाओ)\b/i
  const detailed=detail.test(question)||/समझाओ|विस्तार से/.test(question)||/^(more|aur|विस्तार से|समझाओ)[.?! ]*$/i.test(question)
  const definition=/^(what (is|are)|define)\b|\bkya (?:hot[ai] )?(?:hai[n]?|h)\b/i.test(question)
  let subject=question.trim()
  if(detailed||definition){
    subject=subject.replace(/^(?:(?:please|can you|could you|tell me|give me|a detailed explanation of|in detail|in simple words|what is|what are|define|elab+orat\w*|elborat\w*|explain|expand|describe|more|details?|on|about|aur|mujhe|thoda|isko|ise|bhai)\b[\s,:-]*)+/i,'')
      .replace(/(?:\s+(?:in detail|in simple words|further|please|more|kya (?:hot[ai] )?(?:hai[n]?|h)|ke baare (?:me|mein)|detail (?:me|mein|se)|samjha\w*|btao|batao|karo|kro|aur|elab+orat\w*|elborat\w*))+[.?! ]*$/i,'')
      .replace(/[?.!]+$/,'').trim()
    if(/^(?:(?:it|that|this|the answer|previous answer|aur|more|kro|karo|further|detail|me|mein|se|samjha\w*|batao|btao|please)\s*)+$|^(विस्तार से|समझाओ)$/i.test(subject))subject=''
  }
  if(/^(?:how|why|when|who|where|which|what)\b/i.test(plain)&&!definition&&!/^how (?:do|does) (?:it|this) work/i.test(plain)&&!how)subject=plain
  const continuation=detailed&&!subject
  if(continuation)subject=previous
  const mechanism=subject.match(/^how (?:do|does) (.+?) work[?.!]*$/i)
  if(mechanism)return {subject:mechanism[1],mechanism:true,detailed:true,query:subject}
  const overview=(definition||detailed)&&!/^(how|why|when|where|which|compare|what causes|who)\b/i.test(subject)&&!/\b(problems?|issues?|disadvantages?|limitations?|risks?|advantages?|benefits?|costs?|vs|versus|price|challenges?)\b/i.test(subject)
  const query=!subject?'':overview?'What is '+subject+' and how does it work?':subject
  return {subject,detailed,overview,continuation,query:query.slice(0,380)}
}

function datePolicy(question,intent){
  const now=new Date()
  const year=now.getFullYear()
  const requested=question.match(/\b(?:19|20)\d{2}\b/g)||[]
  const dated=!!requested.length
  const today=/\b(today|right now|aaj|live)\b/i.test(question)
  const strict=!dated&&(intent.current||today||/\b(current(?:ly)?|latest|recent|this year|now|prices?|rankings?|market share|population|trends?|statistics|abhi|filhaal)\b/i.test(question+' '+intent.subject))
  return {strict,dated,requested,year,today,day:now.toISOString().slice(0,10),cutoff:new Date(now-365*86400000).toISOString().slice(0,10)}
}

// A publication date and the period described in a statistic can differ.
function dateWeight(source,quote,policy){
  const {strict,dated,requested,year,today,day,cutoff}=policy
  const years=quote.match(/\b(?:19|20)\d{2}\b/g)||[]
  const metric=/\d[\d.,]*\s*(?:%|percent|million|billion|trillion|USD|INR|rupees?|dollars?|GW|MW|kWh|tonnes?)|[$₹€£]\s*\d|\b(market share|as of|ranked|statistics|increased by|decreased by|currently)\b/i.test(quote)
  if(dated){
    if(years.length&&!years.some(y=>requested.includes(y)))return 0
    return years.length?2:requested.includes(String(source.year))?1.3:metric?0:1
  }
  if(source.published>day||source.year>year)return 0
  const newest=Math.max(0,...years.map(Number))
  const recent=source.published?source.published>=cutoff:source.year===year
  if(strict||metric){
    if(today&&source.published!==day)return 0
    if(years.length&&(newest<year-1||newest>year))return 0
    if(!recent&&!(metric&&!strict&&newest===year&&!source.year))return 0
  }
  if(!source.year)return .85
  if(recent)return source.published?1.5+(Date.parse(source.published)-Date.parse(cutoff))/31536000000:1.4
  return Math.max(.35,1/(1+.25*(year-source.year)))
}

function sourceDate(source){
  return source.published||(source.year?source.year+' (year only)':'date unavailable')
}

function processEvidence(text){
  return /\b(convert\w*|transform\w*|absorb\w*|generat\w*|releas\w*|produc\w*|transfer\w*|combine\w*|react\w*|turns? .+ into|uses? .+ to|works? by|breaks? down|splits?|flows?|triggers?|pushes?)\b/i.test(text)
}

function sectionFor(quote,topic){
  const words=[...terms(quote.slice(0,85))]
  const early=words.slice(0,7).some(word=>topic.has(word))
  if(/\b(problem|unfortunately|limitation|drawback|disadvantage|challenge|risk|depends on|cannot|is limited|however|less efficient)\b/i.test(quote))return 'Limitations'
  if(early&&/\b(is (?:an?|the)|are (?:an? |the )?|refers? to|defined as|means|is known as)\b/i.test(quote)&&!/\b(there are|these are|which are|that are|is the most|are not)\b/i.test(quote))return 'Overview'
  if(/\b(used (?:in|for|to)|applications?|such as|for example|commonly used|widely used|examples? include)\b/i.test(quote))return 'Uses and examples'
  if(/\b(when|as soon as|works? by|through|by \w+ing)\b/i.test(quote)&&/\b(absorb\w*|convert\w*|release\w*|move\w*|transfer\w*|produc\w*|generat\w*|conduct\w*|flow\w*|caus\w*)\b/i.test(quote))return 'How it works'
  if(/\b(consists? of|components?|made (?:up )?of|composed of|types of|contains?|comprised of|made from)\b/i.test(quote))return 'Key features'
  if(/\d/.test(quote)&&!/\b(because|causes?|by \w+ing)\b/i.test(quote))return 'Further context'
  if(/\b(works? by|because|convert(?:s|ed|ing)?|turns?|absorbs?|generates?|produces?|creates?|causes?|enables?|transforms?|moves?|releases?|allows?|by \w+ing|process by which)\b/i.test(quote))return 'How it works'
  return 'Further context'
}

function outline(ranked){
  const chosen=[]
  for(const angle of ['Overview','How it works','Key features','Uses and examples','Further context','Limitations']){
    if(angle==='Limitations'&&chosen.length<2)continue
    const options=ranked.filter(c=>c.angle===angle&&!chosen.some(other=>overlap(other.vector,c.vector)>.54))
    const next=options.find(c=>!chosen.some(other=>other.index===c.index)&&c.score>=options[0].score*.75)||options[0]
    if(next)chosen.push(next)
  }
  for(const c of ranked){
    if(chosen.length>=7)break
    if(c.angle!=='Limitations'&&!chosen.some(other=>overlap(other.vector,c.vector)>.51))chosen.push(c)
  }
  return chosen
}

// Query-biased TextRank selects representative excerpts from different sources.
function analyse(question,sources,intent=researchIntent(question)){
  const policy=datePolicy(question,intent)
  const topic=terms(intent.subject)
  const compared=intent.current?intent.subject.split(/\s+vs\.?\s+/i).map(terms):[]
  const distinctive=compared.length===2?[...compared[0],...compared[1]].filter(t=>compared[0].has(t)!==compared[1].has(t)):[]
  for(const term of ['current','today','now','recent','statistic','latest','trend','abhi'])topic.delete(term)
  if(intent.sides)topic.delete('vs')
  for(const word of ['do','doe','work','explain','tell','me','please','a','an','it','of','in','about','to','i','there','these','they','we','that','their','be','could','would','should'])topic.delete(word)
  const quantity=/^\s*(?:how (?:much|many)|what (?:percentage|percent|share|fraction|proportion))\b/i.test(question)
  const proportion=quantity&&/\b(?:percentage|percent|share|fraction|proportion|how much of)\b/i.test(question)
  const fraction=/\d\s*(?:%|percent\b|per cent\b)|\b(?:half|third|quarter) of\b|\bone in \d/i
  const physical=proportion&&!policy.strict&&!policy.dated&&
    /\b(?:earth|planet|atmosphere|air|body|crust|ocean)\b/i.test(question)&&
    /\b(?:water|hydrogen|oxygen|nitrogen|iron|helium|salt|carbon)\b/i.test(question)&&
    !/\b(?:emissions?|changes?|since|growth|pollution|loss|use[ds]?|supply|access|annual|consumption|production)\b/i.test(question)
  const authority=question.match(/\baccording to (?:the )?([A-Z]{2,12})[?.! ]*$/)?.[1]?.toLowerCase()
  const asksHow=!quantity&&(intent.mechanism||(!intent.overview&&/^\s*(how|why)\b/i.test(intent.subject)))
  const explains=c=>/\b(because|due to|converts?|turns?|allows?|enables?|causes?|prevents?|results? in|mechanism|reduces?|reducing|produces?|drives?|moves?|pushes?|forces?|by \w+ing)\b/i.test(c.quote)
  const candidates=[]
  sources.forEach((source,index)=>{
    const text=source.description
    const titleTerms=terms(source.title)
    const titleMatch=overlap(titleTerms,topic)
    const sentences=text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    for(const [position,sentence] of sentences.entries()){
      if(/\b(search (?:the|this) site|skip to (?:main )?content|toggle navigation|open menu|accept all cookies)\b|\S+@\S+\.\w+/i.test(sentence))continue
      const quote=sentence.trim().replace(/^.*(?:TL;DR:|Key Takeaways:|FAQs >)\s*/i,'')
      if(quote.length<30||quote.length>320||!/[.]$/.test(quote)||/cookie|sign in|subscribe|https?:|copyright|privacy policy|(?:enable|requires?|disable[ds]?) javascript (?:to|for|in)|javascript (?:is disabled|must be enabled)|\.\.\.|[…|]|part \d|abstract:|et al\.|fig\.|references used|download a pdf|^references|^\W*\d+\. |[\[\]{}]/i.test(quote))continue
      if(quote.toLowerCase().startsWith(source.title.toLowerCase()+' ') && quote.length<source.title.length+60)continue
      if(asksHow && (/market|statistics show|sales|study was conducted|case study|in this work|this (work|paper|study)|figures? show/i.test(quote)||explanationFit(source)<.2))continue
      if(intent.overview&&/^(?:this|it|they|these|those|we|our|you|its|their|such|and|but|also|therefore|in this)\b|\b(?:our company|our team|contact us|shop now|buy now|learn more|in this article|read more|we offer|we provide)\b/i.test(quote))continue
      if(!intent.focus&&!intent.overview&&!intent.sides&&!intent.tradeoffs&&!intent.current&&!(proportion&&fraction.test(quote)&&/\b(?:accounts? for|covers?|makes? up|comprises?|constitutes?|represents?)\b/i.test(quote))&&!explains({quote})&&!/\b(is|are|was|were|have|has|can|could|may|will|would|should|must|offers?|enables?|uses?|shows?|suggests?|found|demonstrated|provides?|reduce[sd]?|improve[sd]?|increase[sd]?|decrease[sd]?|rose|fell|reached|grew|dropped|declined|totalled|totaled|costs?|requires?|remains?|presents?|reported|achieved|indicates?)\b/i.test(quote))continue
      if(/^(?:read more|learn more|click|contact us|buy now|find out|you can|your |our (?:team|company)|in this (?:article|guide)|we will|in conclusion|explore the|discover the)|\b(?:free trial|sign up now|read the full|click here|table of contents)\b/i.test(quote))continue
      if(intent.sides&&/\b(inquiries|asked us|this comparison|in this article|we compare|definitive answer|this guide|find out|will compare|look at|let.s compare|to compare|we explore|debate over|question of|which is better|deciding between)\b/i.test(quote))continue
      if((intent.sides||intent.tradeoffs||intent.focus)&&/\b(you|your|our|we|this (?:book|course|article|paper|study)|aims?|examines?|explores?|discusses?|investigates?|highlights?|compares?|introduction to|prerequisite|in this guide|learn how|knowledge of|benefits? (?:and|&) drawbacks?|advantages? (?:and|&) disadvantages?|pros and cons)\b/i.test(quote))continue
      if(/^(how many|how much|what (?:is |was )?the (?:price|cost|number))\b/i.test(question)&&!/\d|\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|million|billion)\b/i.test(quote))continue
      if(/^(how much (?:does|did).+cost|what (?:is |was )?the (?:price|cost|rental fee))\b/i.test(question)&&!/[₹£$€]|\b(price|costs?|fee|dollars?|rupees?|usd|inr)\b/i.test(quote))continue
      if(/^(?:(?:both|all|each of|one of) )?(?:these|those|this|such|their|its|it|they|the latter|the former|the above|as mentioned|in turn|as a result|in addition)\b/i.test(quote))continue
      let freshness=dateWeight(source,quote,policy)
      // Older, dated composition measurements can answer a timeless question.
      if(!freshness&&physical&&fraction.test(quote)&&source.published&&source.published<=policy.day&&
        !(source.year>policy.year)&&!/\b(?:19\d\d|20\d\d|currently|today|as of|increased|decreased|projected)\b/i.test(quote))freshness=.55
      if(!freshness)continue
      if(quantity&&/\b(?:completed by|last updated|published by|reviewed by)\b/i.test(quote))continue
      const vector=terms(quote)
      if(distinctive.length&&!distinctive.some(t=>vector.has(t)))continue
      const relevance=overlap(vector,topic)
      const matches=[...topic].filter(t=>vector.has(t)).length
      const previous=sentences[position-1]||''
      const linked=(intent.overview||intent.mechanism)&&!matches&&titleMatch>.22&&processEvidence(quote)&&
        overlap(terms(previous),topic)>.1&&overlap(vector,terms(previous))>.12
      if(!linked&&(!matches||(!intent.sides&&matches<Math.min(2,topic.size)&&titleMatch<.2)))continue
      const start=text.indexOf(quote)
      const angle=linked?'How it works':sectionFor(quote,topic)
      const coverage=matches/Math.max(1,topic.size)
      if(intent.overview&&coverage<.5&&titleMatch<.35)continue
      candidates.push({index,quote,angle,vector,coverage,freshness,relevance:relevance+.4*titleMatch,start})
    }
  })
  const edges=candidates.map((a,i)=>candidates.map((b,j)=>i===j?0:overlap(a.vector,b.vector)))
  const totals=edges.map(row=>row.reduce((a,b)=>a+b,0)||1)
  let scores=candidates.map(c=>c.relevance)
  for(let round=0;round<12;round++){
    scores=candidates.map((c,i)=>.35*c.relevance+.65*edges[i].reduce((sum,w,j)=>sum+w*scores[j]/totals[j],0))
  }
  const chosen=[]
  const preference=fitPreferences()
  const ranked=candidates.map((c,i)=>{
    const source=sources[c.index]
    const weight=asksHow?explanationFit(source):source.source.includes('openalex')?1.6:source.source.includes('wikipedia')?1.3:1
    const id=JSON.stringify([question.toLowerCase(),source.url,c.quote])
    const features=evidenceFeatures(c,source)
    const vote=ratings.get(id)?.target
    const focus=intent.overview?(1+2*c.coverage)*(c.start<360?1.35:1)*(/\.(edu|gov)(\.|\/)|wikipedia\.org\//i.test(source.url)?1.3:1):1
    const substance=intent.overview&&c.angle!=='Overview'?Math.min(1,c.quote.length/85):1
    const mechanism=c.angle==='How it works'&&/\b(when|by \w+ing|because|through)\b/i.test(c.quote)?1.8:1
    const definition=intent.overview&&c.angle==='Overview'
    const direct=definition&&/\b(is (?:a|an|the)|is defined as|refers to (?:a|an|the)|are (?:a|an|the))\b/i.test(c.quote)
    const process=/\b(by which|in which|conver\w*|transform\w*|absorb\w*|generate\w*|produc\w*|releas\w*|turns? .+ into|uses? .+ to|works? by)\b/i.test(c.quote)
    const clarity=(direct?3:1)*(process&&(intent.overview||asksHow)?2:1)
    const concrete=processEvidence(c.quote)&&/\b(into|by using|using|through|from|to make|to produce|in order to|by which|results? in)\b/i.test(c.quote)
    const depth=(intent.overview||asksHow)&&concrete?2:1
    const score=depth*clarity*c.freshness*mechanism*substance*focus*scores[i]*weight*preference(features)*passageWeight(c.quote)*(1+c.relevance)*(asksHow&&explains(c)?2:1)
    const attributed=authority&&new URL(source.url).hostname.split('.').includes(authority)
    return {...c,id,features,vote,score:score*(attributed?3:1)}
  }).filter(c=>c.vote!==0).sort((a,b)=>(b.vote||0)-(a.vote||0)||b.score-a.score)
  if(intent.overview)return outline(ranked)
  const benefits=c=>/\b(benefits? (?:include|of .{2,50} (?:is|are))|advantages? (?:include|of .{2,50} (?:is|are))|improv(?:e[sd]?|ing)|sav(?:e[sd]?|ing)s?|reduc(?:e[sd]?|ing)|efficient|affordable|lower costs?|cheaper|helps?|enables? (?:greater|more|faster|better)|increases? (?:efficiency|productivity)|flexib(?:ility|le)|less expensive|lower emissions|greater autonomy|no commute|work.life balance|freedom|convenience|eliminates?|boosts?)\b/i.test(c.quote)&&!/\b(not|never|disadvantages?|risk of|reduces? (?:efficiency|performance|productivity)|less efficient|poor|worse|harder|burnout|isolation|distraction|challenges?|difficult|blurred)\b/i.test(c.quote)
  const drawbacks=c=>/\b(disadvantages? (?:include|of .{2,50} (?:is|are))|problems? with|barriers?|drawbacks? (?:include|of .{2,50} (?:is|are))|risks? of|expensive|costly|higher costs?|limited|challenging|difficult\w*|cannot|isolat(?:ion|ed)|lonel\w*|burnout|lack of|unreliable|intermittent|distractions?|harder|blur(?:red|s)?|overwork\w*|high (?:initial |upfront )?costs?)\b/i.test(c.quote)&&!/\b(less expensive|reduces? risks?|lower risks?|fewer difficulties|less difficult|lower costs|overcome|avoid|reduced|less isolation)\b/i.test(c.quote)
  if(intent.focus){
    const accepts={'Benefits':benefits,'Drawbacks':drawbacks,'Costs':c=>/[$₹£€]|\b(cost|price|dollars?|rupees?)\b/i.test(c.quote),'Uses and examples':c=>c.angle==='Uses and examples'||/\b(example|for instance|applications?|used (?:in|for|to))\b/i.test(c.quote)}
    return ranked.filter(accepts[intent.focus]).slice(0,4)
  }
  if(intent.sides||intent.tradeoffs){
    const sides=intent.sides?.map(terms)
    if(intent.tradeoffs){
      const concrete=c=>Number(/\b(saves?|reduce[sd]?|improved?|increased?|flexibility|autonomy|isolation|loneliness|burnout|expensive|higher costs?|cheaper|distractions?|less time|more time)\b/i.test(c.quote))
      ranked.sort((a,b)=>concrete(b)-concrete(a))
    }
    const mentions=(c,i)=>sides[i].size>0&&[...sides[i]].every(word=>c.vector.has(word))
    if(sides){
      const contrast=c=>/\b(whereas|while|unlike|compared|both|difference|rather than|in contrast|more than|less than|but)\b/i.test(c.quote)
      ranked.sort((a,b)=>Number(contrast(b))-Number(contrast(a)))
    }
    if(sides){
      const quality=c=>Number(/\b(uses?|supports?|runs?|designed|used|allows?|provides?|primarily|typically|commonly|known for|faster|slower|offers?|can be|more than|less than|built|popular|general.purpose)\b/i.test(c.quote))*2+
        Number(/\b(while|unlike|whereas|in contrast|both)\b/i.test(c.quote))-Number(/\b(another note|rather|not the case|recommended|learning|learn|tutorial)\b/i.test(c.quote))*3
      ranked.sort((a,b)=>quality(b)-quality(a))
    }
    const compares=c=>mentions(c,0)&&mentions(c,1)&&/\b(while|whereas|unlike|compared|both|than|differ\w*|but|more|less|instead|contrast|higher|lower|faster|slower|however|similar\w*|uses?|requires?|produces?|generates?|advantages?|cheaper|costlier)\b/i.test(c.quote)
    const direct=sides&&ranked.some(compares)
    const angles=sides?[
      ['Direct comparison',compares],
      ['Further comparison',compares],
      ...intent.sides.map((side,i)=>[side,c=>mentions(c,i)&&!mentions(c,1-i)&&(!direct||
        (overlap(terms(sources[c.index].title),sides[i])>.25&&/\b(uses?|costs?|advantages?|requires?|provides?|generates?|produces?|used for|known for|benefits?|limitations?|works? by|converts?)\b/i.test(c.quote)))])
    ]:[
      ['Benefits',benefits],
      ['Drawbacks',drawbacks],
    ]
    for(const [angle,test] of angles){
      const options=ranked.filter(c=>test(c)&&!chosen.some(other=>overlap(other.vector,c.vector)>.58))
      const next=options.find(c=>!chosen.some(other=>other.index===c.index))||options[0]
      if(next)chosen.push({...next,angle})
    }
    if(sides&&sides.some((_,i)=>!chosen.some(c=>mentions(c,i))))return []
    return chosen
  }
  if(intent.current){
    const year=new Date().getFullYear()
    const paper=c=>sources[c.index].source.includes('openalex')
    const recent=c=>paper(c)&&!policy.dated&&sources[c.index].year>=year-1&&sources[c.index].year<=year
    const groups=[
      ['Recent paper',recent],
      ['Web finding',c=>/exa|tavily/.test(sources[c.index].source)&&!paper(c)],
      ['Another recent paper',recent],
      ['Background',c=>sources[c.index].source.includes('wikipedia')],
      ['Supporting paper',paper],
      ['Further context',()=>true]
    ]
    for(const [angle,accept] of groups){
      const next=ranked.filter(accept).sort((a,b)=>b.freshness-a.freshness)
        .find(c=>!chosen.some(other=>other.index===c.index||overlap(other.vector,c.vector)>.58))
      if(next)chosen.push({...next,angle})
    }
    return chosen.sort((a,b)=>b.freshness-a.freshness)
  }
  if(proportion){
    const focus=[...topic].filter(w=>!/^(?:how|much|what|percentage|percent|fraction|proportion|share|according|accord|covered|cover|by|the|of|is|are|to)$/.test(w)&&w!==authority)
    const hits=c=>focus.filter(w=>c.vector.has(w)).length
    const direct=ranked.filter(c=>fraction.test(c.quote)&&(!physical||hits(c)>=Math.min(3,focus.length)))
      .sort((a,b)=>hits(b)-hits(a))
    if(direct.length||physical)return direct.filter((c,i)=>!direct.slice(0,i).some(p=>p.index===c.index||overlap(p.vector,c.vector)>.75)).slice(0,3)
  }
  const angles=[
    ['Answer',c=>!asksHow],
    ['Explanation',c=>asksHow&&explains(c)],
    ['Background',c=>!asksHow&&sources[c.index].source.includes('wikipedia')],
    ['Research finding',c=>!asksHow&&sources[c.index].source.includes('openalex')],
    ['Limitations',c=>!asksHow&&/\b(challenge|limitation|barrier|however|despite|difficult|risk|drawback|obstacle|problem)/i.test(c.quote)],
    ['Evidence',c=>!asksHow&&/\d+(\.\d+)?\s*(%|times|years|fold|cycles|million|billion)/i.test(c.quote)],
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

function explanationFit(source){
  if(/case study|market|sales|survey of|project of|prediction|versus|\bvs\b/i.test(source.title))return .1
  if(/\b(how|explained|basics|working|mechanism|overview|introduction)\b/i.test(source.title))return 3
  return source.source.includes('openalex')?.45:1
}

function answerLines(pool,intent){
  const chosen=[]
  for(const item of pool){
    if(intent.overview&&chosen.some(f=>f.angle===item.angle))continue
    if(intent.overview&&item.angle==='Limitations'&&chosen.length<2)continue
    chosen.push(item)
  }
  for(const item of pool)if(!chosen.includes(item)&&item.angle!=='Limitations')chosen.push(item)
  return chosen.slice(0,intent.detailed||intent.overview?4:3).map(f=>({index:f.index,quote:f.quote,angle:intent.overview||intent.current||intent.sides||intent.tradeoffs?f.angle:''}))
}

async function composeAnswer(report,question,isFollowUp=false){
  const previous=report.turns.at(-1)?.subject||report.intent.subject
  const intent=isFollowUp?researchIntent(question,previous):report.intent
  if(intent.summary){
    const last=report.turns.at(-1)
    if(!last?.lines.length){report.notice='No supported answer to shorten yet.';return}
    const first=last.lines[0]
    const pair=last.intent.tradeoffs||last.intent.sides&&!/direct comparison/i.test(first.angle)
    const lines=pair?last.lines.slice(0,2):[first]
    const point=last.points?.[0]
    report.turns.push({question,intent,subject:previous,lines:point?[point.line]:lines,short:last.short,points:point?[point]:undefined})
    return
  }
  const pool=isFollowUp?analyse(question,report.sources,intent):report.findings
  const seen=new Set(report.turns.flatMap(t=>t.lines.map(l=>l.quote)))
  const fresh=pool.filter(f=>!seen.has(f.quote))
  if(intent.continuation&&!fresh.length){
    report.notice='No new matching passages in this report. Try a fresh search for “'+intent.query+'”.'
    return
  }
  if(!pool.length){
    report.notice=datePolicy(question,intent).strict?'No matching passage with a sufficiently recent publication date. I can’t verify a current answer.':'I couldn’t find a passage that answers this question. Try a more specific search.'
    return
  }
  const available=intent.continuation?fresh:pool
  const turn={question,intent,subject:intent.subject,lines:answerLines(available,intent)}
  if(intent.tradeoffs&&['Benefits','Drawbacks'].some(label=>!turn.lines.some(l=>l.angle===label)))report.notice='These sources do not clearly support both sides of the trade-off.'
  if(!turn.lines.length){report.notice='No further explanation found in these sources.';return}
  report.turns.push(turn)
  const selected=available.slice(0,6)
  if(!selected.length||!selected.every(f=>report.sources[f.index].contextId))return
  report.composing=true
  try{
    const request={question:intent.query,ids:selected.map(row=>report.sources[row.index].contextId),
      ranges:selected.map(f=>[f.start,f.start+f.quote.length])}
    // The local search endpoint accepts 400 characters including the prefix.
    while(JSON.stringify(request).length>390&&selected.length>2){
      selected.pop()
      request.ids.pop()
      request.ranges.pop()
    }
    if(JSON.stringify(request).length>390)return
    const result=await post('/search',{query:'answer:'+JSON.stringify(request)})
    const points=result.items?.[0]?.points
    if(points?.length){
      turn.points=points.map(p=>({text:p.text,line:selected[p.source-1]}))
      turn.lines=[...new Map([...turn.points.map(p=>p.line),...turn.lines].map(l=>[claimKey(l),{quote:l.quote,index:l.index,angle:l.angle}])).values()]
      return
    }
    const scores=result.items?.[0]?.scores
    if(!Array.isArray(scores)||scores.length!==selected.length||!scores.every(Number.isFinite))throw Error('Model unavailable')
    const ranked=selected.map((f,i)=>({...f,priority:f.score*(1+scores[i]*2)}))
    ranked.sort((a,b)=>(b.vote||0)-(a.vote||0)||b.priority-a.priority)
    // Keep the overview first. Compare alternative excerpts within each section.
    if(intent.sides||intent.tradeoffs)ranked.sort((a,b)=>selected.findIndex(f=>f.angle===a.angle)-selected.findIndex(f=>f.angle===b.angle))
    if(intent.current)ranked.sort((a,b)=>b.freshness-a.freshness)
    const reranked=intent.overview?outline(ranked):ranked
    const originalLines=turn.lines
    turn.lines=answerLines(reranked.length>=turn.lines.length?reranked:available,intent)
    turn.extraExcerpts=originalLines.filter(line=>!turn.lines.some(item=>sameClaim(item,line)))
    const lead=turn.lines[0]
    const position=selected.findIndex(f=>f.index===lead.index&&f.quote===lead.quote)
    const short=result.items[0].replies?.[position]
    if(short&&!intent.sides&&!intent.tradeoffs&&!intent.current)turn.short=short
    turn.ranked=true
  }catch{
    report.notice='Showing source excerpts ranked without the local model.'
  }finally{
    report.composing=false
    if(brief===report&&researchMode){
      const typing=document.activeElement===document.querySelector('.follow input')
      render()
      if(typing)document.querySelector('.follow input')?.focus({preventScroll:true})
    }
  }
}


// Report analysis reads only the linked passages already fetched through Produck.
function claimKey(line){
  return line.index+':'+line.quote
}
function sameClaim(line,saved){
  // Older saved selections only stored the quotation.
  return line.quote===saved.quote&&(saved.index==null||line.index===saved.index)
}
function publisher(source){
  const host=new URL(source.url).hostname.replace(/^www\./,'')
  return host==='doi.org'?host+'/'+new URL(source.url).pathname.split('/')[1]:host
}
function publisherGroup(host){
  // Keep DOI registrants, IPs and common shared hosting suffixes distinct.
  if(host.includes('/')||/^[\d.]+$/.test(host))return host
  const depth=/(?:^|\.)(?:(?:co|com|org|net|ac|gov|edu|ne|or|go|nic|res)\.[a-z]{2}|github\.io|wordpress\.com|blogspot\.com|pages\.dev|onrender\.com)$/.test(host)?3:2
  return host.split('.').slice(-depth).join('.')
}
function claimWords(sentence){
  sentence=sentence.replace(/\bgasoline\b/gi,'petrol').replace(/\b(?:showing|provide[sd]?|across|suggests?|findings?)\b/gi,' ')
  return new Set([...terms(sentence)].filter(w=>w.length>2&&!/^(?:can|may|not|never|without|increase|decrease|rise|fall|could|should|would|does|doe|result|report|study|show|found|only|that|than|there|from|their|more|most|also|into|such|through)$/.test(w)))
}
function excerptKey(text){
  return text.toLowerCase().replace(/−/g,'-').replace(/[“”"‘’]/g,'').replace(/\s+/g,' ').trim().replace(/[.!?]+$/,'')
}
function claimFigures(text,bySubject){
  const clean=text.toLowerCase().replace(/−/g,'-')
    .replace(/\b(minus|negative|plus|positive)\s+(?=[₹$£€]?\d)/g,(_,word)=>/minus|negative/.test(word)?'-':'+')
    .replace(/(^|[^\d\s])(\s*[+-])\s+(?=[₹$£€]?\d)/g,'$1$2')
    .replace(/([₹$£€])\s*([+-])\s*(?=\d)/g,'$2$1')
    .replace(/\b(?:co\s*2|ch\s*4|n\s*2\s*o|[a-z]+-?\d+)\b|(?:浏览次数|views?)\s*[:：]\s*\d+/gu,'')
    .replace(/(\d)\s*(?:percentage points?\b|percent points?\b|pp\b)/g,'$1pp')
    .replace(/(\d)\s*(?:per\s*cent\b|%)/g,'$1%')
  const numbers=clean.matchAll(/(?:(?<!\d)[+-])?[₹$£€]?\d+(?:[.,]\d+)*(?:%|pp|\s*(?:million|billion|kg|km|kwh|mwh|gwh|kw|mw|gw|years?|hours?|usd|inr)\b)?/g)
  const values=new Set()
  let start=0
  for(const match of numbers){
    const value=match[0].replace(/^\+/,'').replace(/\s/g,'')
    values.add(value)
    if(bySubject){
      const clause=clean.slice(start,match.index).split(/[,;]|\b(?:and|but|while|whereas|versus|vs)\b/).pop()
      const subject=clause.match(/\b([a-z]+(?:\s+(?:power|energy|output|generation|sales|prices?|emissions))?)\s*(?:(?:rose|grew|fell|increased|decreased|produced|was|were|reached|dropped|gained|lost)\s+)?(?:by\s+|to\s+|[:=]\s*)?$/)?.[1]
      if(subject&&!/^(?:in|on|of|from|by|to|at|the)$/.test(subject)){
        if(!bySubject.has(subject))bySubject.set(subject,new Set())
        bySubject.get(subject).add(value)
      }
      start=match.index+match[0].length
    }
  }
  return [...values].sort()
}
function measurementsChanged(a,b){
  const left=new Map(),right=new Map()
  claimFigures(a,left)
  claimFigures(b,right)
  // Compare shared subjects, so reordering complete clauses is harmless.
  const common=[...left.keys()].filter(key=>right.has(key))
  return common.length>1&&common.some(key=>[...left.get(key)].some(n=>!right.get(key).has(n)))
}
function geographicScope(text){
  const names=text.replace(/\bU\.?S\.?(?:A\b)?(?=\s|$|[,;])/g,'United States').toLowerCase()
    .replace(/\bunited states of america\b/g,'united states')
    .replace(/\buk\b/g,'united kingdom').replace(/\bindian\b/g,'india').replace(/\bcanadian\b/g,'canada')
  return names.match(/\b(?:india|canada|united states|united kingdom|australia|china|japan|germany|france|brazil|pakistan|bangladesh|nepal|mexico|italy|spain|south africa|south korea|indonesia|singapore|russia|nigeria|kenya|new zealand)\b/g)||[]
}
function conflictSignals(a,b){
  const regions=geographicScope(a),other=geographicScope(b)
  if(regions.length&&other.length&&!regions.some(r=>other.includes(r)))return 'Different geographic scope'
  const neg=/\b(no|not|never|cannot|without|[a-z]+n['’]t)\b/i
  const up=/\b(increas\w*|higher|more|rose|rises?|grew|faster|improv\w*)\b/i
  const down=/\b(decreas\w*|lower|less|fell|falls?|declin\w*|slower|reduc\w*)\b/i
  if(neg.test(a)!==neg.test(b)||(up.test(a)&&down.test(b))||(up.test(b)&&down.test(a)))return 'Different direction or wording'
  const x=claimFigures(a),y=claimFigures(b)
  if(x.length&&y.length&&[...x,...y].some(v=>!x.includes(v)||!y.includes(v)))return 'Different numbers or dates'
  if(x.length>1&&y.length>1&&measurementsChanged(a,b))return 'Different numbers or dates'
  if(x.length&&!y.length)return 'Figure not repeated'
  return ''
}
function evidenceRole(flag){
  if(!flag)return 'support'
  return flag==='Figure not repeated'||flag==='Different geographic scope'?'scope':'conflict'
}
function checkClaims(report){
  const passages=report.sources.flatMap((s,index)=>(s.description||'').split(/(?<=[.!?])\s+/)
    .filter(t=>t.length>=30&&t.length<=400&&!/https?:|subscribe|sign in|cookie|copyright/i.test(t))
    .map(quote=>({index,quote,words:claimWords(quote),host:publisherGroup(publisher(s))})))
  const claims=[...new Map(report.turns.flatMap(t=>t.lines).map(l=>[claimKey(l),l])).values()]
  return claims.map(line=>{
    const host=publisherGroup(publisher(report.sources[line.index]))
    const words=claimWords(line.quote)
    const matches=new Map()
    const seen=new Set([excerptKey(line.quote)])
    for(const p of passages){
      if(host===p.host||seen.has(excerptKey(p.quote)))continue
      const shared=[...words].filter(w=>p.words.has(w)&&!/^[0-9]+$/.test(w)).length
      const similarity=overlap(words,p.words)
      if(shared<3||similarity<.48||shared<words.size*.42)continue
      const flag=conflictSignals(line.quote,p.quote)
      const key=p.host+'|'+evidenceRole(flag)
      const prior=matches.get(key)
      if(!prior||similarity>prior.similarity)matches.set(key,{...p,similarity,flag})
    }
    const related=[...matches.values()].sort((a,b)=>Number(!!b.flag)-Number(!!a.flag)||b.similarity-a.similarity)
      .filter(p=>{
        const key=excerptKey(p.quote)
        if(seen.has(key))return false
        seen.add(key)
        return true
      })
    const review=related.some(p=>p.flag)||report.challenges?.some(h=>sameClaim(line,h)&&h.review)
    const strength=review?'Review':related.length>=2?'Stronger':related.length?'Moderate':'Limited'
    return {...line,related,strength}
  })
}
// Keep both sides visible within the existing three-passage preview.
function comparisonLabel(p){
  if(!p.flag)return 'Possible support · Similar passage'
  return evidenceRole(p.flag)==='scope'?p.flag:'Possible conflict · '+p.flag
}
function claimReview(c){
  const similar=c.related.filter(p=>!p.flag)
  const differences=c.related.filter(p=>p.flag)
  const preview=[...new Set([differences.find(p=>evidenceRole(p.flag)==='conflict'),similar[0],...c.related].filter(Boolean))].slice(0,3)
  const reasons=[...new Set(differences.map(p=>p.flag))]
  if(!reasons.length&&c.strength==='Review')reasons.push('Challenge Mode flagged a discrepancy')
  const status=similar.length?'Possible support':'No corroborating match'
  return {preview,summary:[status,...reasons].join(' · ')}
}

function turnChecks(turn,checks){
  return [...new Set(turn.lines.map(l=>checks.find(c=>sameClaim(c,l))).filter(Boolean))]
}

function evidenceConclusion(rows){
  if(rows.length<2)return ''
  const matched=rows.filter(c=>c.related.some(p=>!p.flag)).length
  const review=rows.filter(c=>c.strength==='Review').length
  const reasons=[]
  if(review)reasons.push(review+' of '+rows.length+' need review for differences in wording, figures or scope.')
  if(matched<rows.length)reasons.push('Claims without a second matching passage remain uncertain.')
  else reasons.push('Similar wording alone cannot establish independent confirmation.')
  return 'Evidence balance: '+matched+' of '+rows.length+' claims have similar passages on another site. '+reasons.join(' ')
}

function assessment(checks){
  if(!checks.length)return 'No evidence'
  if(checks.some(c=>c.strength==='Review'))return 'Review needed'
  if(checks.every(c=>c.strength==='Stronger'))return 'Stronger'
  if(checks.filter(c=>c.related.length).length>=checks.length/2)return 'Moderate'
  return 'Limited'
}
function decide(rows,checks){
  const totals=[0,0]
  const used=[]
  for(const row of rows){
    const evidence=checks[row.claim]
    if(!evidence||evidence.strength==='Review'||!row.label.trim()||![0,1].includes(row.side))continue
    totals[row.side]+=row.weight
    used.push({...row,index:evidence.index})
  }
  const winner=totals[0]===totals[1]?null:Number(totals[1]>totals[0])
  return {totals,used,winner}
}

const memoryKey='aether-briefs-v1'
function savedReports(){
  try{return JSON.parse(localStorage.getItem(memoryKey)||'[]')}catch{return []}
}
function rememberReport(report){
  const {question,time,intent,turns,findings,decision,sources}=report
  const snapshot={question,time,intent,turns,findings,decision,demo:report.demo,stale:report.stale,sources:sources.map(({contextId,...s})=>s),warnings:reportStatus}
  snapshot.challenges=report.challenges||[]
  snapshot.selectedClaim=report.selectedClaim
  snapshot.selectedClaimIndex=report.selectedClaimIndex
  snapshot.baseline=report.baseline
  snapshot.scenario=report.scenario
  snapshot.trackedQuote=report.trackedQuote
  snapshot.trackedQuoteIndex=report.trackedQuoteIndex
  const rows=[snapshot,...savedReports().filter(r=>r.question!==question)].slice(0,8)
  localStorage.setItem(memoryKey,JSON.stringify(rows))
  renderMemory()
}
function renderMemory(){
  const box=el('memory')
  if(!box)return
  box.replaceChildren()
  const rows=savedReports()
  box.hidden=!rows.length
  box.append(node('summary','Saved research · '+rows.length))
  for(const entry of rows){
    const row=node('div','')
    row.className='saved-row'
    const open=node('button',entry.question)
    open.onclick=()=>{
      if(!researchMode)switchView('research')
      if(compact.matches)sidebar(false)
      searchNumber++
      loading=false
      el('go').disabled=false
      brief={...structuredClone(entry),archived:true}
      // Re-check legacy snippets locally when the relevance rules change.
      for(const item of brief.challenges||[]){
        const claim=brief.turns.flatMap(t=>t.lines).find(l=>sameClaim(l,item))
        if(!claim||item.filterVersion===4)continue
        const checked=assessChallenge(claim,brief.sources,item.evidence.map(e=>({...e,description:e.quote})))
        Object.assign(item,{evidence:checked.evidence,review:checked.review,filterVersion:checked.filterVersion})
      }
      el('reasoning').hidden=true
      reportStatus='Saved locally on '+entry.time+'. Open a new search to refresh the data. '+(entry.warnings||'')
      el('query').value=entry.question
      syncPrompt()
      render()
      el('results').scrollIntoView({block:'start'})
    }
    const remove=node('button','Remove')
    remove.onclick=()=>{
      localStorage.setItem(memoryKey,JSON.stringify(savedReports().filter(r=>r.question!==entry.question)))
      renderMemory()
    }
    row.append(open,node('small',entry.time),remove)
    box.append(row)
  }
}

function challengeQuery(quote){
  const focus=quote.replace(/https?:\/\/\S+|\S+@\S+/gi,'').replace(/\s+/g,' ').trim()
  return 'Counterevidence, exceptions and limitations: '+focus.slice(0,320)
}

function assessChallenge(claim,sources,items,local=false){
  const original=publisherGroup(publisher(sources[claim.index]))
  const known=new Set((local?[sources[claim.index]]:sources).map(s=>linkKey(s.url)))
  const topic=claimWords(claim.quote)
  const home=/\b(home[s]?|residential|households?|rooftop|domestic)\b/i
  const industrial=/\b(utility[- ]scale|industrial|wholesale|commercial)\b/i
  const compareHome=home.test(claim.quote)
  const unique=new Map()
  const seen=new Set([excerptKey(claim.quote)])
  for(const hit of items){
    if(!/^https?:\/\//i.test(hit.url)||!URL.canParse(hit.url)||known.has(linkKey(hit.url)))continue
    const site=publisher(hit)
    const group=publisherGroup(site)
    if(group===original)continue
    const text=String(hit.description||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')
    for(const raw of text.split(/(?<=[.!?])\s+/)){
      const quote=raw.trim()
      if(/©|all rights reserved|skip to content|advertisement|terms of use|privacy policy|^\s*#{1,6}\s/i.test(quote))continue
      if(compareHome&&industrial.test(quote)&&!home.test(quote))continue
      if(quote.length<32||quote.length>380||!/[.!]$/.test(quote)||/subscribe|cookie|click here|search the site|https?:|copyright|sign in|\.\.\.|…|@/i.test(quote))continue
      if(seen.has(excerptKey(quote)))continue
      const tokens=claimWords(quote)
      const shared=[...topic].filter(t=>tokens.has(t)&&!(/^\d+$/.test(t))).length
      const score=overlap(tokens,topic)
      if(shared<Math.max(2,Math.ceil(topic.size*.22))||score<.27)continue
      seen.add(excerptKey(quote))
      const signal=conflictSignals(claim.quote,quote)
      if(score>.96&&!signal)continue
      const caveat=/\b(except|unless|varies (?:by|with)|depends on|uncertain|not always|only (?:when|if)|lack of)\b/i.test(quote)
      const review=!!signal&&signal!=='Figure not repeated'&&score>=.48&&shared>=3
      const label=review?signal:caveat?'Possible limitation':'Related evidence'
      const priority=score+Number(review)*2+Number(caveat)
      const key=group+'|'+(review?evidenceRole(signal):'related')
      const previous=unique.get(key)
      if(!previous||priority>previous.priority){
        const {url,source,published,year}=hit
        const matched=[...topic].filter(w=>tokens.has(w)&&!/^(?:\d+|but|and|for|all|the|its|with|was|are|has|have|had|can|been|will|would)$/.test(w)).slice(0,6)
        unique.set(key,{site,url,source,published,year,quote,review,label,priority,matched})
      }
    }
  }
  const evidence=[...unique.values()].sort((a,b)=>b.priority-a.priority).slice(0,3)
  return {evidence,review:evidence.some(e=>e.review),scanned:items.length,filterVersion:4}
}

function evidenceRadar(report,checks){
  const byURL=new Map()
  for(const r of [report,...savedReports()]){
    for(const source of r.sources){
      if(!/^https?:\/\//i.test(source.url)||!URL.canParse(source.url))continue
      const id=linkKey(source.url)
      if(!byURL.has(id))byURL.set(id,source)
    }
  }
  const all=[...byURL.values()]
  return checks.map(c=>assessChallenge(c,report.sources,all,true))
}

function evidenceGaps(claim,scan,source){
  const gaps=[]
  const sample=[source,...scan.evidence]
  if(scan.review)gaps.push('Compare the dates, definitions and populations before using this claim.')
  if(!scan.evidence.length)gaps.push('Find a second publisher discussing this exact claim.')
  if(!sample.some(s=>s.published))gaps.push('Look for a dated publication to check freshness.')
  const figures=text=>text.replace(/\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/gi,'')
    .replace(/(\d)\s*percent\b/gi,'$1%').match(/\b\d+(?:[.,]\d+)?(?:%|\b)/g)||[]
  const echoed=new Set(scan.evidence.flatMap(e=>figures(e.quote)))
  const missing=[...new Set(figures(claim.quote).filter(n=>!echoed.has(n)))]
  if(missing.length)gaps.push('Check the original data for '+missing.join(', ')+'. These figures do not appear in the matched excerpts.')
  if(scan.evidence.some(e=>e.label==='Possible limitation'))gaps.push('Check which conditions must hold for the claim to apply.')
  return gaps
}

function challengeConclusion(result){
  if(result.review)return 'Review before deciding. Check whether the figures, dates and conditions are comparable.'
  if(!result.evidence.length)return 'Inconclusive. No sufficiently similar passage from another site was found.'
  if(result.evidence.some(e=>e.label==='Possible limitation'))return 'A possible exception surfaced. Check whether it applies to your situation.'
  return 'Related evidence found. No clear conflict detected in these excerpts.'
}

function challengeFailure(error){
  const reason=error.name==='TimeoutError'||/50[234]|timeout|timed out|temporarily unavailable/i.test(error.message)?'Provider timed out.':
    /usage limit|daily free|credits|429/i.test(error.message)?'Search allowance reached.':
    /provider authorization/i.test(error.message)?'The provider needs authorization.':
    /connect|access|key|authorization/i.test(error.message)?'Reconnect Produck for live results.':'No usable search results.'
  return reason+' Showing a local scan below.'
}

function stressDecision(rows,checks,sources,sides){
  const base=decide(rows,checks)
  const hosts=new Set(base.used.map(r=>publisherGroup(publisher(sources[r.index]))))
  if(!hosts.size)return []
  return [...hosts].map(host=>{
    const filtered=rows.filter(r=>checks[r.claim]&&publisherGroup(publisher(sources[checks[r.claim].index]))!==host)
    const test=decide(filtered,checks)
    const result=!test.used.length?'no evidence left':test.winner===null?'tie':sides[test.winner]
    return {host,changed:test.winner!==base.winner||!test.used.length,
      text:'Without '+host+' → '+result+' ('+test.totals.join(' vs ')+')'}
  })
}

function challengePanel(report,checks,area,lines,ref){
  if(!checks.length)return
  if(report.radar)report.radar=evidenceRadar(report,checks)
  const history=report.challenges??=[]
  const box=node('section','')
  box.className='challenge'
  const heading=node('div','')
  heading.append(node('h3','Challenge Mode'),node('small','Exa + Tavily via Produck'))
  const pick=node('select','')
  pick.setAttribute('aria-label','Claim to challenge')
  checks.forEach((c,i)=>{
    const option=node('option',(c.extra?'Source excerpt ':'Claim ')+(i+1)+' · '+c.quote.slice(0,70)+(c.quote.length>70?'…':''))
    option.value=String(i)
    pick.append(option)
  })
  const current=checks.findIndex(c=>sameClaim(c,{quote:report.selectedClaim,index:report.selectedClaimIndex}))
  pick.selectedIndex=current<0?0:current
  const display=node('div','')
  const status=node('p','')
  status.setAttribute('role','status')
  const go=node('button','Find counterevidence ↗')
  go.className='primary'
  const scan=node('button','Scan saved sources · Free')
  const radar=node('section','')
  radar.className='radar'
  radar.hidden=true
  const renderPassages=(container,result)=>{
    container.append(node('strong',challengeConclusion(result)))
    for(const e of result.evidence){
      const block=node('blockquote',e.quote+' ')
      block.append(citation(e,e.site+' · '+sourceDate(e)+' ↗'))
      container.append(node('b',e.label),block)
      if(e.matched?.length)container.append(node('small','Shared terms · '+e.matched.join(', ')))
    }
  }
  const drawRadar=()=>{
    if(!report.radar)return
    const results=report.radar
    const current=results[pick.selectedIndex]
    if(!current)return
    radar.hidden=false
    radar.replaceChildren(node('h4','Evidence Radar · Local scan'),node('p',current.scanned+' unique pages in this report and saved research. No web requests.'))
    const tabs=node('div','')
    results.forEach((r,i)=>{
      const state=r.review?'Review':r.evidence.length?'Related':'No match'
      const tab=node('button','Claim '+(i+1)+' · '+state)
      tab.disabled=!!report.challengeBusy
      tab.setAttribute('aria-pressed',String(i===pick.selectedIndex))
      tab.onclick=()=>{pick.selectedIndex=i;pick.onchange()}
      tabs.append(tab)
    })
    radar.append(tabs)
    const claim=checks[pick.selectedIndex]
    const gaps=evidenceGaps(claim,current,report.sources[claim.index])
    if(gaps.length){
      const list=node('ul','')
      for(const gap of gaps)list.append(node('li',gap))
      radar.append(node('h4','What to verify next'),list)
    }
    renderPassages(radar,current)
  }
  scan.onclick=()=>{
    report.radar=evidenceRadar(report,checks)
    drawRadar()
  }
  const caveat='These checks compare wording. Differences can reflect scope or date. No conflict does not prove a claim.'
  const paint=()=>{
    const c=checks[pick.selectedIndex]
    const saved=history.find(h=>sameClaim(c,h))
    const base=node('div','')
    base.className='claim-original'
    base.append(node('strong','Original claim'),node('blockquote',c.quote),ref(c.index))
    display.replaceChildren(base)
    status.textContent=report.challengeError||''
    go.textContent=saved?'Refresh counterevidence ↗':'Find counterevidence ↗'
    go.disabled=!!report.composing||!!report.challengeBusy||!live
    scan.disabled=!!report.composing||!!report.challengeBusy
    pick.disabled=!!report.challengeBusy
    drawRadar()
    if(!live&&!status.textContent)status.textContent='Connect Produck for live results or scan saved sources for free.'
    if(report.challengeBusy)status.textContent='Looking for exceptions and conflicting evidence…'
    if(!saved)return
    const side=node('div','')
    side.className='claim-response'
    renderPassages(side,saved)
    display.append(side)
    const preserved=report.challengeBusy||report.challengeError
    status.textContent=(preserved?status.textContent+' Previous result · ':'')+
      saved.scanned+' search results · '+saved.evidence.length+' '+(saved.evidence.length===1?'passage':'passages')+' shown · '+saved.time+(saved.cached?' · Cached':'')+
      (saved.providers?' · '+saved.providers:'')+(saved.warning?' · '+saved.warning:'')
  }
  pick.onchange=()=>{
    const c=checks[pick.selectedIndex]
    report.selectedClaim=c.quote
    report.selectedClaimIndex=c.index
    report.challengeError=''
    paint()
  }
  go.onclick=async()=>{
    if(report.challengeBusy||report.composing)return
    const c=checks[pick.selectedIndex]
    if(!confirm('Search for counterevidence to this passage? This sends the passage to Produck and may use credits.'))return
    report.selectedClaim=c.quote
    report.selectedClaimIndex=c.index
    report.challengeBusy=true
    report.challengeError=''
    paint()
    try{
      const result=await post('/search',{query:challengeQuery(c.quote)},AbortSignal.timeout(45000))
      if(!result.items?.length)throw Error((result.warnings||[]).join(' ')||'No results')
      const assessment=assessChallenge(c,report.sources,result.items)
      const old=history.findIndex(h=>sameClaim(c,h))
      if(old>=0)history.splice(old,1)
      history.push({...assessment,index:c.index,quote:c.quote,time:new Date().toLocaleString(),cached:!!result.cached,
        providers:[...new Set(result.items.map(s=>s.source))].join(', '),warning:(result.warnings||[]).join(' · ')})
    }catch(error){
      report.challengeError=challengeFailure(error)
      report.radar=true
    }finally{
      report.challengeBusy=false
      if(brief===report&&researchMode){
        render()
        el('report').querySelector('.challenge')?.scrollIntoView({block:'nearest'})
      }
    }
  }
  box.append(heading,node('p','Look for exceptions to a claim without losing this report. A new search may use credits.'),pick,display,go,scan,status,radar,node('small',caveat))
  area.append(box)
  paint()
  for(const item of history){
    lines.push('','## Challenge · '+item.time,item.quote,challengeConclusion(item),caveat,
      'Search results: '+item.scanned+' · '+item.providers,item.warning||'')
    for(const e of item.evidence)lines.push(e.label+' — '+e.quote,e.site+' · '+sourceDate(e)+' · '+e.url)
  }
}

function linkKey(url){
  const link=new URL(url)
  link.hash=''
  for(const key of [...link.searchParams.keys()])if(/^(utm_|fbclid$|gclid$)/i.test(key))link.searchParams.delete(key)
  return link.href
}
function baseline(report){
  return {time:report.time,question:report.question,
    sources:report.sources.map(({title,url,published,year})=>({title,url,published,year})),
    quotes:report.turns[0]?.lines.map(l=>l.quote)||[]}
}
function changedEvidence(report,old){
  const now=new Map(report.sources.map(s=>[linkKey(s.url),s]))
  const prior=new Map(old.sources.map(s=>[linkKey(s.url),s]))
  const added=[...now].filter(([id])=>!prior.has(id)).map(([,s])=>s)
  const missing=[...prior].filter(([id])=>!now.has(id)).map(([,s])=>s)
  const retained=now.size-added.length
  const quotes=report.turns[0]?.lines.map(l=>l.quote)||[]
  const before=old.quotes||old.turns?.[0]?.lines.map(l=>l.quote)||[]
  return {added,missing,retained,quotes:quotes.filter(t=>!before.includes(t))}
}

function chronological(sources){
  return sources.map((s,index)=>({s,index,date:s.published||String(s.year||'')}))
    .sort((a,b)=>b.date.localeCompare(a.date))
}
function compareSnapshots(report,area,lines){
  const versions=[report.baseline,...savedReports()].filter(Boolean)
    .filter((s,i,all)=>!(s.question===report.question&&s.time===report.time)&&
      all.findIndex(t=>s.question===t.question&&s.time===t.time)===i)
  const box=node('details','')
  box.className='change-view'
  box.append(node('summary','What changed? · Compare reports'))
  if(!versions.length){
    box.append(node('p','Save this report, then run Latest updates to compare the sources and passages.'))
  }else{
    const pick=node('select','')
    pick.setAttribute('aria-label','Compare against report')
    const target=node('div','')
    versions.forEach((v,i)=>pick.add(new Option(v.question+' · '+v.time,i)))
    const preferred=versions.findIndex(v=>v.question===report.question)
    pick.selectedIndex=report.baseline?0:Math.max(0,preferred)
    const update=()=>{
      const old=versions[pick.selectedIndex]
      const {added,missing,retained,quotes}=changedEvidence(report,old)
      const summary=added.length+' new links · '+retained+' shared · '+missing.length+' absent'
      target.replaceChildren(node('strong',summary),node('p','These are differences between search results. An absent link does not mean a source was withdrawn.'))
      const notes=['## What changed compared with '+old.question+' · '+old.time,summary]
      for(const [label,group] of [['New in this report',added],['Only in the comparison report',missing]]){
        if(!group.length)continue
        const list=node('details','')
        list.append(node('summary',label+' · '+group.length))
        for(const s of group){
          const p=node('p','')
          p.append(citation(s,(s.title||publisher(s))+' · '+sourceDate(s)))
          list.append(p)
          notes.push(label+' · '+s.url)
        }
        target.append(list)
      }
      if(quotes.length){
        target.append(node('p','Newly selected passages · '+quotes.length))
        for(const text of quotes){
          const l=report.turns[0].lines.find(item=>item.quote===text)
          const p=node('blockquote',text+' ')
          p.append(citation(report.sources[l.index],'['+(l.index+1)+']'))
          target.append(p)
          notes.push(text+' ['+(l.index+1)+']')
        }
      }
      report.exportChanges=notes
    }
    pick.onchange=()=>{report.exportChanges=null;update()}
    box.append(pick,target)
    box.ontoggle=()=>{if(box.open)update()}
    if(report.baseline)update()
  }
  area.append(box)
  const timeline=node('details','')
  const ordered=chronological(report.sources)
  const dated=ordered.filter(item=>item.date).length
  timeline.append(node('summary','Source timeline · '+dated+' dated of '+ordered.length),node('p','Publication dates, newest first. Dates do not necessarily indicate when an event occurred.'))
  lines.push('','## Publication timeline')
  for(const {s,index,date} of ordered){
    const row=node('p','')
    row.className='publication'
    row.append(node('strong',date||'Undated'),citation(s,'['+(index+1)+'] '+(s.title||publisher(s))))
    timeline.append(row)
    lines.push((date||'Undated')+' · ['+(index+1)+'] '+publisher(s))
  }
  area.append(timeline)
}

function citedText(report){
  const text=[report.question,report.time]
  const checks=checkClaims(report)
  const refs=new Set()
  for(const turn of report.turns){
    if(turn.question!==report.question)text.push('',turn.question)
    if(turn.points?.length){
      for(const p of turn.points){
        refs.add(p.line.index)
        text.push(p.text+' ['+(p.line.index+1)+']')
      }
    }else turn.lines.forEach((l,i)=>{
      refs.add(l.index)
      text.push((i===0&&turn.short?turn.short:'“'+l.quote+'”')+' ['+(l.index+1)+']')
    })
    const rows=turnChecks(turn,checks)
    const balance=evidenceConclusion(rows)
    if(balance){
      text.push(balance)
      for(const [i,c] of rows.entries()){
        const {summary,preview}=claimReview(c)
        refs.add(c.index)
        const original=turn.points?.length||turn.short?' — “'+c.quote+'”':''
        text.push('Claim '+(i+1)+' · '+summary+original+' ['+(c.index+1)+']')
        for(const p of preview){
          refs.add(p.index)
          text.push('  '+comparisonLabel(p)+' — “'+p.quote+'” ['+(p.index+1)+']')
        }
      }
    }
  }
  if(report.notice)text.push(report.notice)
  for(const c of report.challenges||[]){
    text.push('','Challenge: '+c.quote,challengeConclusion(c))
    for(const e of c.evidence)text.push(e.label+' · '+e.quote+' '+e.url)
  }
  text.push('','Sources')
  for(const i of refs){
    const s=report.sources[i]
    text.push('['+(i+1)+'] '+s.title+' · '+sourceDate(s)+' · '+s.url)
  }
  return text.join('\n')
}

function rippleValues(change,links){
  const values=[change]
  for(const link of links)values.push(values.at(-1)*link/100)
  return values
}

function compareExcerpts(anchor,other){
  const numbers=t=>claimFigures(t.replace(/\b((?:19|20)\d\d)-\d\d-\d\d\b/g,'$1'))
  const year=n=>/^(19|20)\d\d$/.test(n)
  const figures=t=>numbers(t).filter(n=>!year(n)).join(', ')
  const years=t=>numbers(t).filter(year).join(', ')
  const modal=t=>[...new Set(t.toLowerCase().replace(/\bmay\s+\d+\b|\b\d+\s+may\b/g,'').match(/\b(?:may|might|could|possibly|likely|will|must|always|certainly)\b/g)||[])].sort().join(', ')
  const negative=t=>/\b(?:no|never|not|cannot|without)\b|n['’]t\b/i.test(t)
  const flags=[]
  for(const [name,read] of [['Numbers',figures],['Possible years',years],['Certainty words',modal]]){
    const a=read(anchor),b=read(other)
    if(a!==b)flags.push(name+' · '+(a||'none')+' → '+(b||'none'))
  }
  if(!flags.some(f=>f.startsWith('Numbers'))&&numbers(anchor).length>1&&measurementsChanged(anchor,other))flags.push('Numbers · Values assigned to different subjects')
  if(negative(anchor)!==negative(other))flags.push('Negation '+(negative(other)?'added':'removed'))
  const up=/\b(?:increase[ds]?|increasing|rises?|rose|higher|grew|gain(?:ed|s)?)\b/i
  const down=/\b(?:decrease[ds]?|decreasing|falls?|fell|lower|decline[ds]?|drop(?:ped|s)?|reduced)\b/i
  const direction=t=>Number(up.test(t))-Number(down.test(t))
  if(direction(anchor)*direction(other)<0)flags.push('Opposite direction words · Check the measure and population')
  if(!flags.length)flags.push(anchor.trim()===other.trim()?'Same excerpt':'Different wording')
  return flags
}

function mutationRows(report,c,radar){
  const seen=new Set()
  const results=[]
  const meaningful=t=>[...claimWords(t)].filter(w=>!/^(?:finding|suggest|indicate|analysis|paper|author|researcher|effect|impact|examine|data|evidence|significant|statistically|positive|negative|these|this|our|they|which|with|have|has|are|the|and|for|\d+)$/.test(w))
  const keywords=new Set(meaningful(c.quote))
  const crops=text=>new Set((text.toLowerCase().match(/\b(?:corn|maize|rice|wheat|soybeans?|barley|sorghum)\b/g)||[]).map(x=>x==='corn'?'maize':x.replace(/s$/,'')))
  const referenceCrops=crops(c.quote)
  const history=(report.challenges||[]).filter(h=>sameClaim(c,h)).flatMap(h=>h.evidence||[])
  for(const s of [{...report.sources[c.index],quote:c.quote},...history,
    ...c.related.map(p=>({...report.sources[p.index],quote:p.quote})),...radar.evidence]){
    if(!s.quote||!/^https?:\/\//i.test(s.url)||!URL.canParse(s.url)||seen.has(linkKey(s.url)))continue
    if(results.length){
      const otherCrops=crops(s.quote)
      if(referenceCrops.size&&otherCrops.size&&![...otherCrops].some(crop=>referenceCrops.has(crop)))continue
      const words=meaningful(s.quote)
      const shared=words.filter(w=>keywords.has(w)).length
      if(shared<2||shared<Math.min(words.length,keywords.size)*.28||
        (shared===2&&shared<Math.max(words.length,keywords.size)*.6))continue
    }
    seen.add(linkKey(s.url))
    results.push({...s,date:String(s.published||s.year||''),flags:results.length?compareExcerpts(c.quote,s.quote):['Reference claim']})
  }
  return results.slice(0,1).concat(results.slice(1).sort((a,b)=>Number(!a.date)-Number(!b.date)||a.date.localeCompare(b.date)))
}

function initialScenario(question){
  const q=question.toLowerCase()
  const change=/\b(decreas\w*|drop\w*|fell|fall(?:s|ing)?|lower|less|reduc\w*|declin\w*|cut|shrink\w*)\b/.test(q)?-20:20
  const model=(a,b,c,first=60,second=80)=>({labels:[a,b,c],change,links:[first,second]})
  if(/\b(rainfall|rain|precipitation)\b/.test(q)&&/\b(crops?|yields?|agriculture|harvests?)\b/.test(q))
    return model('Rainfall','Soil moisture','Crop yield')
  if(/\b(remote work|work(?:ing)? from home|telework|hybrid work|wfh)\b/.test(q))
    return model('Remote work days','Uninterrupted work time','Employee productivity')
  if(/\b(fuel|gasoline|petrol|diesel|gas|oil) prices?\b/.test(q))
    return model('Fuel price','Distance driven','Fuel consumption',-30)
  if(/\b(electric (?:cars?|vehicles?)|evs?)\b/.test(q))
    return model('Electric vehicle use','Petrol vehicle kilometres','Tailpipe emissions',-60)
  if(/\b(solar|wind energy|wind power|renewable energy)\b/.test(q))
    return model('Renewable generation','Fossil generation','Power sector emissions',-60)
  if(/\b(public transport|public transit|bus ridership)\b/.test(q))
    return model('Public transit trips','Car journeys','Tailpipe emissions',-60)
  const pair=q.match(/^(?:how (?:does|do|will|can|would)|does|do|will|can) (.+?) (?:affect|impact|influence|change) (.+?)[?.!]*$/)
  if(pair)return model(pair[1].slice(0,60),'Intermediate effect',pair[2].slice(0,60))
  return model('Starting variable','Intermediate effect','Final outcome')
}

function preferredClaim(report,checks,scans){
  const selected=checks.findIndex(c=>sameClaim(c,{quote:report.trackedQuote,index:report.trackedQuoteIndex}))
  if(selected>=0)return selected
  let best=0,count=0
  checks.forEach((c,i)=>{
    const n=mutationRows(report,c,scans[i]).length-1
    if(n>count){best=i;count=n}
  })
  return best
}

function explorationTools(report,checks,area,saveButton){
  delete report.exportEffects
  delete report.exportMutations
  if(!checks.length)return
  function section(title,hint){
    const box=node('details','')
    box.className='explore'
    box.name='exploration'
    const head=node('summary',title)
    head.append(node('small',hint))
    box.append(head)
    area.append(box)
    return box
  }
  const engine=section('Butterfly Effect Engine','Model a chain of consequences')
  const tracker=section('Claim Mutation Tracker','Compare wording across sources')
  const dirty=()=>{saveButton.textContent='Save research'}
  const select=node('select','')
  select.setAttribute('aria-label','Reference claim for both tools')
  checks.forEach((c,i)=>select.append(node('option','Claim '+(i+1)+' · '+c.quote.slice(0,72))))
  let scans
  const context=node('blockquote','')
  const shared=node('div','')
  shared.append(node('small','Reference for both tools'),select,context)
  const state=report.scenario??=initialScenario(report.question)
  const flow=node('div','')
  const cards=state.labels.map((name,i)=>{
    const card=node('div','')
    card.className='ripple'
    const label=node('input','')
    label.type='text'
    label.maxLength=60
    label.value=name
    label.setAttribute('aria-label','Variable '+(i+1))
    label.oninput=()=>{state.labels[i]=label.value;dirty();update()}
    const range=node('input','')
    range.type='range'
    range.min=i?-100:-50
    range.max=i?100:50
    range.value=i?state.links[i-1]:state.change
    range.setAttribute('aria-label',i?'Pass-through to variable '+(i+1):'Starting change')
    range.oninput=()=>{
      if(i)state.links[i-1]=Number(range.value)
      else state.change=Number(range.value)
      dirty()
      update()
    }
    const result=node('strong',''),caption=node('small',''),bar=node('div',''),fill=node('span','')
    bar.append(fill)
    card.append(caption,label,result,bar,range)
    flow.append(card)
    return {result,caption,fill}
  })
  const pct=n=>(n>0?'+':'')+Number(n.toFixed(3))+'%'
  const note='Illustrative scenario. Edit the variables and assumptions. Each step takes a percentage of the previous change. Negative values reverse its direction. Sources provide context only.'
  function update(){
    const values=rippleValues(state.change,state.links)
    const lines=['','## Butterfly Effect Engine',note,checks[select.selectedIndex].quote]
    cards.forEach(({result,caption,fill},i)=>{
      const value=values[i]
      result.textContent=pct(value)
      caption.textContent=i?'↳ Step '+i+' · '+pct(state.links[i-1])+' pass-through':'Starting change'
      fill.style.width=Math.abs(value)+'%'
      fill.style.left=(50+Math.min(value,0))+'%'
      fill.style.background=value<0?'#7661a4':'#ba512d'
      lines.push(caption.textContent+' · '+state.labels[i]+' '+pct(value))
    })
    report.exportEffects=lines
  }
  const trace=node('button','Trace this claim')
  trace.onclick=()=>{tracker.open=true;tracker.scrollIntoView({block:'nearest'})}
  engine.append(node('p',note),flow,trace)
  const list=node('div','')
  const caveat='Related excerpts are listed oldest first when dated. Each comparison uses the reference above. Differences may reflect scope or timing and do not prove copying or contradiction.'
  tracker.append(node('p',caveat),list)
  const more=node('button','Review in Challenge Mode')
  more.onclick=()=>{
    const pick=area.querySelector('.challenge select')
    pick.selectedIndex=select.selectedIndex
    pick.onchange()
    pick.focus()
  }
  tracker.append(more)
  function refresh(){
    if(!scans){
      scans=evidenceRadar(report,checks)
      select.selectedIndex=preferredClaim(report,checks,scans)
      checks.forEach((claim,i)=>{
        const n=mutationRows(report,claim,scans[i]).length-1
        select.options[i].textContent=(claim.extra?'Source excerpt ':'Claim ')+(i+1)+' · '+n+(n===1?' match':' matches')+' · '+claim.quote.slice(0,72)
      })
    }
    const c=checks[select.selectedIndex]
    report.trackedQuote=c.quote
    report.trackedQuoteIndex=c.index
    context.replaceChildren(document.createTextNode(c.quote+' '),citation(report.sources[c.index],'View source'))
    if(engine.open)report.usedEngine=true
    if(tracker.open)report.usedTracker=true
    if(report.usedEngine)update()
    if(!report.usedTracker)return
    const rows=mutationRows(report,c,scans[select.selectedIndex])
    list.replaceChildren()
    const lines=['','## Claim Mutation Tracker',caveat]
    for(const row of rows){
      const item=node('div','')
      item.className='mutation'
      const title=publisher(row)+' · '+sourceDate(row)
      item.append(citation(row,title),node('p',row.quote))
      for(const flag of row.flags)item.append(node('small',flag))
      lines.push(title+' '+row.url,row.quote,row.flags.join(' / '))
      list.append(item)
    }
    if(rows.length<2){
      const empty='No second matching excerpt yet. Try a counterevidence search in Challenge Mode via Produck.'
      list.append(node('p',empty))
      lines.push(empty)
    }
    report.exportMutations=lines
  }
  select.onchange=()=>{
    const c=checks[select.selectedIndex]
    report.trackedQuote=c.quote
    report.trackedQuoteIndex=c.index
    dirty()
    refresh()
  }
  for(const box of [engine,tracker]){
    box.ontoggle=()=>{
      if(!box.isConnected)return
      const visible=engine.open?engine:tracker.open?tracker:null
      report.openTool=visible===engine?'engine':visible===tracker?'tracker':''
      if(visible&&shared.parentNode!==visible)visible.insertBefore(shared,visible.children[1])
      if(box.open)refresh()
    }
  }
  if(report.openTool==='engine')engine.open=true
  if(report.openTool==='tracker')tracker.open=true
  if(report.usedEngine||report.usedTracker)refresh()
}

function reportTools(report,panel,lines,checks){
  const strength=assessment(checks)
  const ref=i=>citation(report.sources[i],'['+(i+1)+'] '+publisher(report.sources[i])+' · '+sourceDate(report.sources[i]))
  const area=node('section','')
  area.className='analysis'
  const top=node('div','')
  top.className='analysis-top'
  const saveButton=node('button','Save research')
  saveButton.disabled=!!report.composing
  saveButton.title='Keep up to 8 reports on this browser'
  saveButton.onclick=()=>{
    try{rememberReport(report);saveButton.textContent='Saved on this browser'}
    catch{saveButton.textContent='Storage full · Download instead'}
  }
  const print=node('button','Print / PDF')
  print.disabled=!!report.composing
  print.onclick=()=>window.print()
  top.append(node('b','Evidence confidence · '+strength),saveButton,print)
  area.append(top)
  // Keep passages displaced by final ranking available without changing the answer's confidence score.
  const candidates=[...checks]
  for(const line of report.turns.flatMap(turn=>turn.extraExcerpts||[])){
    if(!candidates.some(c=>sameClaim(c,line)))candidates.push({...line,extra:true,related:[]})
  }
  explorationTools(report,candidates,area,saveButton)
  challengePanel(report,candidates,area,lines,ref)
  const note='Based on overlapping wording across source sites. Similar text can be copied. Differences may reflect dates or scope. This is not a truth score.'
  const details=node('details','')
  details.open=report.checksOpen??false
  details.ontoggle=()=>{report.checksOpen=details.open}
  const flagged=checks.filter(c=>c.strength==='Review').length
  details.append(node('summary','Fact check · '+checks.length+' passages · '+flagged+' to review'),node('p',note))
  lines.push('## Evidence confidence — '+strength,note,'')
  checks.forEach((c,i)=>{
    const row=node('details','')
    const {preview,summary}=claimReview(c)
    const title=node('summary','Claim '+(i+1)+' · '+c.strength+' · '+summary+' · '+c.quote.slice(0,88)+(c.quote.length>88?'…':''))
    const claim=node('blockquote',c.quote+' ')
    claim.append(ref(c.index))
    row.append(title,claim)
    lines.push('Claim '+(i+1)+' · '+c.strength+' · '+summary+' — '+c.quote+' ['+(c.index+1)+']')
    if(report.challenges?.some(h=>sameClaim(c,h)&&h.review))row.append(node('p','Challenge Mode found a possible discrepancy. Review it above before using this claim.'))
    else if(!c.related.length)row.append(node('p','No close match from another site in these results.'))
    for(const p of preview){
      const label=comparisonLabel(p)
      const block=node('blockquote',p.quote+' ')
      block.append(ref(p.index))
      row.append(node('strong',label),block)
      lines.push('  '+label+' — '+p.quote+' ['+(p.index+1)+']')
    }
    const more=node('button','Research this claim ↗')
    more.disabled=!!report.composing||!live
    more.title='Runs a new Produck search. Save this report first.'
    more.onclick=()=>{
      if(!confirm('Save this report and run a new search for evidence? A new search can use credits.'))return
      try{rememberReport(report)}catch{more.textContent='Save failed. Download this report first.';return}
      const query='Evidence for '+c.quote.slice(0,340)
      el('query').value=query
      void researchQuestion(query)
    }
    row.append(more)
    details.append(row)
  })
  area.append(details)
  compareSnapshots(report,area,lines)
  const chart=node('details','')
  const cited=new Set(checks.map(c=>c.index))
  const series=[
    ['Cited',(_,i)=>cited.has(i)],['Papers',s=>s.source.includes('openalex')],
    ['Web',s=>/exa|tavily/.test(s.source)],['Wikipedia',s=>s.source.includes('wikipedia')],
    ['Undated',s=>!s.year&&!s.published]
  ]
  chart.append(node('summary','Source breakdown · '+cited.size+' cited of '+report.sources.length))
  const list=node('div','')
  list.className='source-preview'
  const buttons=[]
  lines.push('','## Sources by group (groups can overlap)')
  for(const [label,test] of series){
    const indices=report.sources.map((s,i)=>test(s,i)?i:-1).filter(i=>i>=0)
    const button=node('button','')
    button.className='bar-row'
    const bar=node('progress','')
    bar.max=report.sources.length
    bar.value=indices.length
    button.append(node('span',label),bar,node('span',String(indices.length)))
    button.onclick=()=>{
      for(const b of buttons)b.setAttribute('aria-pressed',String(b===button))
      list.replaceChildren(...indices.map(ref))
      if(!indices.length)list.textContent='No sources in this group.'
    }
    buttons.push(button)
    chart.append(button)
    lines.push(label+' — '+indices.length)
  }
  chart.append(list)
  area.append(chart)
  buttons[0].click()
  if(checks.length){
    const decision=node('details','')
    decision.open=!!report.decisionOpen
    decision.ontoggle=()=>{report.decisionOpen=decision.open}
    const sides=report.intent.sides||['Proceed','Wait']
    const rows=report.decision??=['Cost','Performance','Practicality'].map(label=>({label,side:-1,weight:1,claim:-1}))
    decision.append(node('summary','Decision assistant · '+sides.join(' or ')),node('p','Choose a priority, its importance and a cited passage. Mark which option it supports. Passages flagged for review do not count.'))
    const advice=node('div','')
    advice.setAttribute('aria-live','polite')
    const update=()=>{
      const {winner,totals,used}=decide(rows,checks)
      const text=winner===null?(used.length?'Even score. Add a distinguishing criterion.':'Choose evidence to get a recommendation.'):'Your priorities favour '+sides[winner]+'.'
      advice.replaceChildren(node('strong',text))
      sides.forEach((name,i)=>{
        const bar=node('progress','')
        bar.max=Math.max(1,totals[0]+totals[1])
        bar.value=totals[i]
        advice.append(node('p',name+' · '+totals[i]+' points'),bar)
      })
      for(const row of used){
        const p=node('p',row.label+' → '+sides[row.side]+' × '+row.weight+' ')
        p.append(ref(row.index))
        advice.append(p)
      }
      report.exportDecision=['## Your decision criteria',text,...used.map(r=>r.label+' → '+sides[r.side]+' × '+r.weight+' ['+(r.index+1)+']')]
      const stress=stressDecision(rows,checks,report.sources,sides)
      if(stress.length){
        const summary=stress.some(s=>s.changed)?'The result depends on at least one site.':'The outcome holds when any one site is removed.'
        const test=node('section','')
        test.className='stress-test'
        test.append(node('strong','Decision stress test'),node('p',summary))
        for(const item of stress)test.append(node('p',item.text))
        advice.append(test)
        report.exportDecision.push('','## Decision stress test',summary,...stress.map(s=>s.text))
      }
      saveButton.textContent='Save research'
    }
    rows.forEach((r,i)=>{
      const group=node('div','')
      group.className='decision-row'
      const input=node('input','')
      input.setAttribute('aria-label','Priority '+(i+1))
      input.value=r.label
      input.maxLength=50
      input.oninput=()=>{r.label=input.value;update()}
      group.append(input)
      for(const [field,label,choices] of [
        ['weight','Importance',[[1,'1 · Low'],[2,'2 · Medium'],[3,'3 · High']]],
        ['side','Favours',[[-1,'No preference'],[0,sides[0]],[1,sides[1]]]],
        ['claim','Evidence',[[-1,'Choose evidence'],...checks.map((c,k)=>[k,'['+(c.index+1)+'] '+c.quote])]]
      ]){
        const select=node('select','')
        select.setAttribute('aria-label',label+' '+(i+1))
        for(const [value,name] of choices)select.add(new Option(name,value))
        if(field==='claim'){
          if(r.quote)r.claim=checks.findIndex(c=>sameClaim(c,{quote:r.quote,index:r.sourceIndex}))
          for(const [k,c] of checks.entries())select.options[k+1].disabled=c.strength==='Review'
        }
        select.value=String(r[field])
        select.onchange=()=>{
          r[field]=Number(select.value)
          if(field==='claim'){
            r.quote=checks[r.claim]?.quote
            r.sourceIndex=checks[r.claim]?.index
          }
          update()
        }
        group.append(select)
      }
      decision.append(group)
    })
    decision.append(advice)
    area.append(decision)
    update()
  }
  panel.append(area)
}

function freshnessNote(turn,sources){
  const dates=turn.lines.map(l=>sources[l.index].published).filter(Boolean).sort()
  const policy=datePolicy(turn.question,turn.intent||{})
  if(!dates.length)return 'No exact publication dates available.'
  const newest=dates.at(-1)
  const age=(Date.parse(policy.day)-Date.parse(newest))/86400000
  const missing=turn.lines.length-dates.length
  return 'Newest dated citation · '+newest+(missing?' · '+missing+' without an exact date':'')+
    (policy.strict&&age>30?' · Over 30 days old. I can’t confirm the current situation.':'')
}

function demoGuide(panel,report){
  const guide=node('section','')
  guide.className='demo-guide'
  guide.setAttribute('aria-label','Guided research demo')
  const caption=node('p','')
  caption.setAttribute('aria-live','polite')
  const controls=node('div','')
  const steps=['1 · Evidence','2 · Simulate','3 · Verdict']
  function show(step){
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===step)))
    if(step===0){
      caption.textContent='Consumption grew faster for higher-income households. That comparison alone cannot predict how much less fuel everyone will buy. '
      caption.append(citation(report.sources[0],'Read evidence ↗'))
    }else if(step===1){
      caption.textContent='Try a 50% price rise. Assume each 1% rise cuts driving by 0.3%, and each 1% drop in driving cuts fuel use by 0.8%.'
      const run=node('button','Run scenario ↓')
      run.onclick=()=>{
        const engine=panel.querySelector('.explore')
        const inputs=engine.querySelectorAll('input[type=range]')
        ;[50,-30,80].forEach((value,i)=>{
          inputs[i].value=value
          inputs[i].dispatchEvent(new Event('input'))
        })
        engine.open=true
        show(2)
        engine.querySelector('summary').focus()
        engine.scrollIntoView({block:'start'})
      }
      caption.append(' ',run)
    }else{
      caption.textContent='The example gives 50% × (−0.30) × 0.80 = −12%. That result depends on two assumptions. Neither excerpt establishes a 12% drop. '
      const compare=node('button','Review both excerpts ↓')
      compare.onclick=()=>{
        const details=panel.querySelectorAll('.generated details')
        for(const item of details)item.open=true
        panel.querySelector('.generated').scrollIntoView({block:'start'})
      }
      caption.append(compare)
    }
  }
  const buttons=steps.map((label,i)=>{
    const button=node('button',label)
    button.onclick=()=>show(i)
    controls.append(button)
    return button
  })
  show(0)
  guide.append(node('strong','Can we trust a predicted 12% drop?'),controls,caption)
  panel.append(guide)
}

function sampleResearch(){
  const question='How do rising petrol prices affect fuel consumption?'
  const intent=researchIntent(question)
  const sources=[
    {title:'Gasoline consumption across income groups',url:'https://www.pbs.org/newshour/economy/study-lower-income-americans-are-using-less-gas-but-being-hit-the-hardest-by-the-price-spike',published:'2026-05-07',source:'Produck snapshot',description:'With the sharp increases in gasoline prices in March, a K-shaped pattern in gasoline consumption emerged—showing faster consumption growth for high income households relative to low-income households.'},
    {title:'Who bears the burden of higher petrol prices?',url:'https://e61.in/who-bears-the-burden-of-higher-petrol-prices-the-elasticity-of-demand-for-petrol-and-its-distributional-implications/',published:'2026-07-01',source:'Produck snapshot',description:'Using aggregated, consented and de-identified bank transaction data, we provide new evidence on how petrol consumption responds to price changes and how it varies across households.'}
  ]
  const lines=sources.map((s,index)=>({index,quote:s.description}))
  return {question,intent,sources,time:'Demo · December 2026',archived:true,demo:true,findings:analyse(question,sources,intent),
    turns:[{question,intent,subject:intent.subject,lines,short:'Higher prices can affect households differently. The reported gap in consumption growth does not establish one percentage change for everyone.'}]}
}

function openDemo(){
  searchNumber++
  loading=false
  el('go').disabled=false
  brief=sampleResearch()
  el('query').value=brief.question
  el('reasoning').hidden=true
  reportStatus='Guided demo · Two saved excerpts · No live search required'
  syncPrompt()
  render()
  el('report').scrollIntoView({block:'start'})
}

function renderReport(){
  const report=el('report')
  report.replaceChildren()
  el('status').textContent=reportStatus
  if(!brief){
    el('title').textContent=loading?'Researching…':'Research sources'
    el('mode').textContent=providerLabel
    if(failedSearch&&!loading){
      const failure=failedSearch
      el('title').textContent='Search incomplete'
      report.append(node('h3',failure.question))
      if(failure.previous){
        const back=node('button','Return to previous report')
        back.onclick=()=>{
          brief=failure.previous
          reportStatus=failure.previousStatus
          failedSearch=null
          el('query').value=brief.question
          syncPrompt()
          render()
        }
        report.append(back)
      }
    }
    if(!reportStatus)el('status').textContent=live?'Search across Exa, Tavily, OpenAlex and Wikipedia.':'Connect Produck to search the web and research papers.'
    return
  }
  const {question,sources,findings}=brief
  el('title').textContent='Sources ('+sources.length+')'
  el('mode').textContent=brief.stale?'Saved copy · Refresh failed':brief.archived?'Saved snapshot':brief.cached?'Cached · Produck':'Live · Produck'
  const panel=node('section','')
  panel.className='brief'
  if(brief.previous){
    const back=node('button','← Previous conversation')
    back.onclick=()=>{brief=brief.previous;el('query').value=brief.question;reportStatus=brief.warnings||'';render()}
    panel.append(back)
  }
  panel.append(node('b',brief.demo?'DEMO · SAVED EXCERPTS':brief.stale?'SAVED COPY · LIVE REFRESH FAILED':'RESEARCH BRIEF'),node('h2',question))
  if(brief.intent?.sides){
    const labButton=node('button','Compare costs in What-If Lab ↗')
    labButton.onclick=()=>{
      for(const [i,k] of ['A','B'].entries()){
        el('name'+k).value=brief.intent.sides[i].slice(0,26)
        el('fee'+k).value=''
        el('rate'+k).value=''
      }
      el('lab-origin').textContent='Enter your own prices · No prices inferred from sources'
      openScenario()
    }
    panel.append(labButton)
  }
  const providers=[...new Set(sources.flatMap(s=>s.source.split(' + ')))]
  panel.append(node('p',providers.join('  ·  ')+'  ·  '+brief.time))
  if(brief.demo)demoGuide(panel,brief)
  const checks=checkClaims(brief)
  const lines=['# '+question,'',brief.time,'','## Key excerpts','']

  for(const [turnIndex,turn] of brief.turns.entries()){
    const answer=node('div','')
    answer.className='generated'
    if(turnIndex||turn.question!==question)answer.append(node('h3',turn.question))
    const selectedQuotes=turn.points?.length&&turn.points.every(p=>p.text.trim()===p.line.quote.trim())
    answer.append(node('b',selectedQuotes?'Aether · AI-selected excerpts':turn.points?'Aether · AI summary with citations':turn.intent.summary?'In short':turn.short?'Aether · Summary with citation':turn.ranked?'Aether · AI-ranked sources':'Aether'))
    const note=freshnessNote(turn,sources)
    const stamp=node('small',note)
    stamp.className='source-age'
    answer.append(stamp)
    if(turn.short){
      const lead=node('p',turn.short+' ')
      const id=turn.lines[0].index
      lead.append(citation(sources[id],'['+(id+1)+']'))
      answer.append(lead)
    }
    lines.splice(lines.length-2,0,'## '+turn.question)
    if(!turn.lines.length)answer.append(node('p','No supported answer found in these passages.'))
    lines.splice(lines.length-2,0,note)
    if(turn.short&&!turn.intent.summary)lines.splice(lines.length-2,0,turn.short+' ['+(turn.lines[0].index+1)+']')
    const caution=turnChecks(turn,checks).find(c=>c.related.some(p=>p.flag==='Different numbers or dates'))
    if(caution){
      const other=caution.related.find(p=>p.flag==='Different numbers or dates')
      const warning='Figures differ. Check dates, units and populations before comparing.'
      const note=node('p',warning+' ')
      note.className='figure-note'
      for(const i of [caution.index,other.index])note.append(citation(sources[i],'['+(i+1)+']'))
      answer.append(note)
      lines.splice(lines.length-2,0,warning+' ['+(caution.index+1)+'] ['+(other.index+1)+']')
    }
    let evidence=answer
    if(turn.points?.length){
      for(const {text,line} of turn.points){
        const p=node('p',text+' ')
        const label='['+(line.index+1)+']'
        p.append(citation(sources[line.index],label))
        answer.append(p)
        lines.splice(lines.length-2,0,text+' '+label)
      }
      evidence=node('details','')
      evidence.open=!selectedQuotes
      evidence.append(node('summary','Read source passages'))
      answer.append(evidence)
    }
    for(const [position,{index,quote,angle}] of turn.lines.entries()){
      if(turn.short&&turn.intent.summary){lines.splice(lines.length-2,0,turn.short+' ['+(index+1)+']');break}
      if(angle&&!turn.intent.summary){evidence.append(node('h4',angle));lines.splice(lines.length-2,0,'### '+angle)}
      const source=sources[index]
      const ref='['+(index+1)+']'
      const display=quote
      const paragraph=node('p',display+' ')
      paragraph.append(citation(source,ref+' '+new URL(source.url).hostname+' · '+sourceDate(source)))
      if(position===0&&turn.short){
        const proof=node('details','')
        proof.append(node('summary','See original passage'),paragraph)
        answer.append(proof)
      }else evidence.append(paragraph)
      if(source.source.includes('openalex')){
        const paper=node('p','')
        paper.className='paper-link'
        paper.append(citation(source,source.title+(source.year?' ('+source.year+')':'')+' ↗'))
        evidence.append(paper)
      }
      lines.splice(lines.length-2,0,display+' '+ref)
    }
    const caveats=[]
    const balance=evidenceConclusion(turnChecks(turn,checks))
    if(balance)caveats.push(balance)
    if(turn.intent?.overview&&!turn.lines.some(l=>processEvidence(l.quote)))caveats.push('The sources describe the topic but do not clearly explain the process.')
    if(turn.intent?.sides&&new Set(turn.lines.map(l=>new URL(sources[l.index].url).hostname)).size<2)caveats.push('This comparison relies on a single publisher.')
    if(turn.lines.length===1)caveats.push('Only one matching passage was available.')
    if(caveats.length){
      answer.append(node('p',caveats.join(' ')))
      lines.splice(lines.length-2,0,caveats.join(' '))
    }
    panel.append(answer)
  }
  if(brief.notice){panel.append(node('p',brief.notice));lines.push(brief.notice,'')}
  if(brief.composing) panel.append(node('p','Preparing your answer from these sources…'))
  if(sources.length){
    const follow=node('form','')
    follow.className='follow'
    const field=node('input','')
    field.placeholder='Ask a follow-up about this report'
    field.setAttribute('aria-label','Follow-up question')
    field.maxLength=180
    field.required=true
    const submit=node('button','Ask')
    field.value=brief.draft||''
    field.oninput=()=>{brief.draft=field.value}
    submit.disabled=Boolean(brief.composing)
    follow.append(field,submit)
    follow.onsubmit=event=>{
      event.preventDefault()
      if(!field.value.trim()||brief.composing)return
      brief.notice=''
      const next=researchIntent(field.value,brief.turns.at(-1)?.subject||brief.intent.subject)
      if(next.current||/\b(today|aaj|right now|abhi)\b/i.test(field.value)){
        if(!confirm('Search Produck for fresh sources on “'+next.subject+'”? This uses credits and opens a new report.'))return
        void researchQuestion(field.value.trim())
        return
      }
      brief.draft=''
      void composeAnswer(brief,field.value.trim(),true)
      render()
      if(brief.notice)el('report').querySelector('.follow')?.scrollIntoView({block:'nearest'})
      else [...el('report').querySelectorAll('.generated')].at(-1)?.scrollIntoView({block:'nearest'})
    }
    panel.append(follow)
    const actions=node('div','')
    actions.className='next-questions'
    for(const [title,prompt] of [['In short','In short'],['Explain further','Elaborate'],['Latest updates ↗','Latest updates']]){
      const button=node('button',title)
      button.type='button'
      button.disabled=!!brief.composing||(!brief.turns.length&&prompt!=='Latest updates')
      button.title=prompt==='Latest updates'?'New Produck search · uses credits':'Uses this report only'
      button.onclick=()=>{field.value=prompt;follow.requestSubmit()}
      actions.append(button)
    }
    actions.append(node('small','↗ New search uses Produck credits'))
    panel.append(actions)
  }
  reportTools(brief,panel,lines,checks)
  const training=node('p',trainingSummary())
  training.className='training'
  training.setAttribute('role','status')
  const rerank=node('button','Re-rank findings')
  rerank.disabled=Boolean(brief.composing)
  rerank.onclick=()=>{
    brief.findings=analyse(question,sources)
    brief.turns=brief.turns.filter(turn=>turn.question!==question)
    if(brief.findings.length)brief.turns.unshift({question,intent:brief.intent,subject:brief.intent.subject,lines:answerLines(brief.findings,brief.intent)})
    render()
    el('report').scrollIntoView({block:'start'})
  }
  const reset=node('button','Clear research ratings')
  reset.disabled=Boolean(brief.composing)
  reset.onclick=()=>{
    if(!ratings.size||!confirm('Clear all research ratings in this browser?'))return
    ratings.clear()
    localStorage.removeItem(ratingKey)
    rerank.click()
  }
  const tools=node('div','')
  tools.className='votes'
  tools.append(rerank,reset)
  const customise=node('details','')
  customise.append(node('summary','Review evidence & rate findings'),training,tools)
  panel.append(customise)
  if(!findings.length) panel.append(node('p','No matching passages remain. Review the sources below or refine your question.'))

  for(const finding of findings){
    const source=sources[finding.index]
    const ref='['+(finding.index+1)+']'
    const block=node('blockquote','“'+finding.quote+'” ')
    block.append(citation(source,ref+' '+new URL(source.url).hostname))
    customise.append(node('h4',finding.angle),block,ratingControls(finding,panel))
    lines.push(finding.angle,'> '+finding.quote+' '+ref,'')
  }
  const exportButton=node('button','Download brief ↓')
  exportButton.disabled=Boolean(brief.composing)
  const exporting=brief
  exportButton.onclick=()=>{
    const references=sources.map((s,i)=>'['+(i+1)+'] '+s.title+' ('+sourceDate(s)+')'+' — '+s.url)
    const blob=new Blob([[...lines,...(exporting.exportChanges||[]),...(exporting.exportDecision||[]),...(exporting.exportEffects||[]),...(exporting.exportMutations||[]),'','## Sources','',...references,'',reportStatus].join('\n')],{type:'text/plain'})
    const download=node('a','')
    download.href=URL.createObjectURL(blob)
    download.download='Aether-research.txt'
    download.click()
    setTimeout(()=>URL.revokeObjectURL(download.href),1000)
  }
  const copy=node('button','Copy with citations')
  copy.disabled=!!brief.composing||!brief.turns.length
  const preview=node('details','')
  const field=node('textarea','')
  field.value=citedText(exporting)
  field.readOnly=true
  field.setAttribute('aria-label','Answer with citations')
  field.rows=6
  field.style.width='100%'
  preview.append(node('summary','Preview or copy manually'),field)
  preview.ontoggle=()=>{if(preview.open)field.select()}
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(field.value)
      copy.textContent='Copied with citations'
    }catch{
      preview.open=true
      field.select()
    }
  }
  panel.append(exportButton,copy)
  if(!copy.disabled)panel.append(preview)
  report.append(panel)
  sources.forEach((source,i)=>{
    const card=node('article','')
    card.append(node('b','['+(i+1)+'] '+source.source+' · '+sourceDate(source)),node('h3',source.title),node('p',new URL(source.url).hostname),citation(source,'Open source ↗'))
    el('cards').append(card)
  })
}

async function researchQuestion(question,mode='auto'){
  const box=el('reasoning')
  box.hidden=true
  const solution=mode==='research'?null:localReasoning(question)
  if(mode==='local'&&!solution){
    box.replaceChildren(node('h2','I need more detail to solve this locally.'),node('p','Try a percentage change, ratio, average, travel time, comparison or a set of logical statements. Switch to Deep research to search the web.'))
    box.hidden=false
    return
  }
  if(solution){
    ++searchNumber
    loading=false
    failedSearch=null
    el('go').disabled=false
    reportStatus=''
    brief=null
    render()
    box.replaceChildren(node('small','LOCAL REASONING · Based on your inputs'),node('h2',solution.answer))
    const steps=node('ol','')
    for(const step of solution.steps)steps.append(node('li',step))
    box.append(steps)
    const labButton=node('button','Open What-If Lab ↗')
    labButton.onclick=openScenario
    if(['price','unit'].includes(solution.kind))box.append(labButton)
    box.hidden=false
    box.scrollIntoView({block:'nearest'})
    return
  }
  const intent=researchIntent(question,brief?.turns.at(-1)?.subject||brief?.intent.subject)
  if(intent.continuation||!intent.subject){
    if(!brief||!intent.subject){reportStatus='What would you like me to explain? Add a topic to your question.';render();return}
    if(brief.composing)return
    brief.notice=''
    void composeAnswer(brief,question,true)
    render()
    el('report').querySelector('.follow')?.scrollIntoView({block:'center'})
    return
  }
  if(!live){el('settings').showModal();return}
  const number=++searchNumber
  loading=true
  el('go').disabled=true
  const previousReport=brief||failedSearch?.previous
  const previousStatus=brief?reportStatus:failedSearch?.previousStatus
  failedSearch=null
  brief=null
  reportStatus='Finding web articles, papers and background via Produck…'
  render()
  try{
    const result=await post('/search',{query:'research:'+intent.query})
    if(number!==searchNumber)return
    const sources=result.items.filter(s=>URL.canParse(s.url)&&/^https?:\/\//i.test(s.url))
    reportStatus=[...new Set([...result.warnings,...sources.flatMap(s=>s.notes||[])])].join(' · ')
    if(sources.length){
      const update=!result.stale&&intent.current&&previousReport&&intent.subject===(previousReport.turns.at(-1)?.subject||previousReport.intent.subject)
      if(update)
        question=(/today|aaj/i.test(question)?'Today: ':'Latest updates on ')+intent.subject
      brief={question,intent,sources,cached:!!result.cached,stale:!!result.stale,archived:!!result.stale,findings:analyse(question,sources,intent),turns:[],time:new Date(result.retrievedAt||Date.now()).toLocaleString()}
      if(update){
        brief.baseline=baseline(previousReport)
        brief.previous=previousReport.previous||previousReport
        el('query').value=question
      }
      void composeAnswer(brief,question)
    }
    else reportStatus='No matching sources. '+(reportStatus||'Try a different topic.')
  }catch(error){
    if(number===searchNumber){
      brief=null
      reportStatus=/504|503|502|could not reach|timed out|failed to fetch/i.test(error.message)?'Produck is temporarily unavailable. Your question is still here. Press Search to try again.':error.message
    }
  }finally{
    if(number===searchNumber){
      if(!brief)failedSearch={question,previous:previousReport,previousStatus}
      loading=false
      el('go').disabled=false
      render()
      if(researchMode)el('results').scrollIntoView({behavior:'smooth',block:'start'})
    }
  }
}

function render(){
  if(brief)failedSearch=null
  document.body.classList.toggle('start',researchMode&&!brief&&!loading&&!failedSearch)
  el('tryDemo').hidden=!researchMode||!!brief||loading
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
let personalMode=false
function showAccess(state){
  if(typeof state.connected!=='boolean')return
  live=state.configured??state.connected
  providerLabel=({configured:'Produck configured · Awaiting first search',verified:'Produck verified',invalid:'Produck key rejected',unavailable:'Last search unavailable',offline:'Connect Produck to start'})[state.providerStatus]||'Connect Produck to start'
  if(state.expired)providerLabel='Personal session expired · '+providerLabel
  personalMode=state.personal??(live&&!state.shared)
  document.body.classList.toggle('live',live)
  const free=state.shared&&!personalMode
  const left=state.remaining
  el('connect').textContent=free?(left?left+'/5 free today':'Use my key'):personalMode?'My Produck key':'Connect Produck'
  el('allowance').hidden=!live&&!state.expired
  const verified=state.lastVerified?' · Last verified '+new Date(state.lastVerified).toLocaleString():''
  el('allowance').textContent=providerLabel+verified+(live?' · ':'')+(state.stale?'Saved copy · ':state.cached?'Cached result · ':'')+(free?
    left+' of 5 free searches left in this browser · Resets at midnight IST':
    personalMode?'Using your Produck credits':'')
  el('accessTitle').textContent=personalMode?providerLabel:free&&!left?'Free searches used for today':'Connect Produck'
  el('accessInfo').textContent=personalMode?'Disconnect to remove your key from this session.':
    free?'Each new search or deadline check uses one of five free searches per browser each day. Cached results and follow-ups are free. Your quota resets at midnight IST.':''
  el('keyHelp').hidden=personalMode
  el('auth').hidden=personalMode
  el('disconnect').hidden=!personalMode
}
async function post(path,data,signal){
  if(path==='/search')data.personal=personalMode
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal})
  const result=await response.json().catch(()=>{throw Error('Could not reach Aether. Retry in a moment.')})
  if(path==='/search'&&!data.query.startsWith('answer:'))showAccess(result)
  if(result.limit||response.status===409){
    el('message').textContent=result.limit?'Connect your key, then repeat the search to continue.':result.error
    if(!el('settings').open)el('settings').showModal()
  }
  if(!response.ok) throw Error(result.error||'Request failed. Please retry.')
  return result
}
function connection(state){
  showAccess(state)
  items=live?[]:samples.slice(0,3)
  render()
}
el('connect').onclick=()=>el('settings').showModal()
el('close').onclick=()=>el('settings').close()
el('settings').onclose=()=>{el('key').value='';el('message').textContent=''}
el('auth').onsubmit=async event=>{
  event.preventDefault()
  const submit=event.submitter
  submit.disabled=true
  el('message').textContent='Checking MCP tools…'
  try{
    const state=await post('/connect',{key:el('key').value})
    connection(state)
    el('message').textContent='Connected to search and execute.'
    el('settings').close()
  }catch(error){el('message').textContent=error.message}
  finally{el('key').value='';submit.disabled=false}
}
el('disconnect').onclick=async()=>{
  try{
    const state=await post('/disconnect',{})
    connection(state)
    el('settings').close()
  }catch(error){el('message').textContent=error.message}
}
el('search').onsubmit=async event=>{
  event.preventDefault()
  const query=el('query').value.trim()
  if(!query)return
  if(researchMode){
    revealTools(false)
    return researchQuestion(query,el('answerMode').value)
  }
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
el('tryDemo').onclick=openDemo
fetch('/status').then(r=>r.json()).then(status=>{
  if(!brief&&!loading)connection(status)
  else showAccess(status)
})

const canvas=el('orb')
const context=canvas.getContext('2d')
const gradient=context.createLinearGradient(-190,-110,190,110)
gradient.addColorStop(0,'#f6ac57')
gradient.addColorStop(.44,'#d25730')
gradient.addColorStop(.76,'#b6464b')
gradient.addColorStop(1,'#f2a65f')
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
  context.globalCompositeOperation='source-over'
  context.strokeStyle=gradient
  context.lineWidth=1.35
  context.globalAlpha=.31
  for(let i=0;i<56;i++){
    const angle=i*Math.PI/28
    const rotation=.72*Math.sin(angle+phase*.4)-.32
    context.beginPath()
    for(let j=0;j<=90;j++){
      const a=j*Math.PI/45
      const r=144+28*Math.sin(3*a+phase+angle)+15*Math.cos(2*angle-a)
      const x=r*Math.cos(a)
      const y=r*Math.sin(a)*(.65+.34*Math.cos(angle+phase))
      context.lineTo(x*Math.cos(rotation)-y*Math.sin(rotation),x*Math.sin(rotation)+y*Math.cos(rotation))
    }
    context.stroke()
  }
}
animate(0)
