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

function render(){
  const cards=el('cards')
  cards.replaceChildren()
  const list=planning?Object.values(saved):items
  el('hero').hidden=planning
  el('title').textContent=planning?'My preparation plan':'Explore opportunities'
  el('mode').textContent=planning?'Saved on this device':live?'Live search · Produck':'Sample data'
  el('discover').classList.toggle('active',!planning)
  el('planner').classList.toggle('active',planning)
  if(planning) el('status').textContent=list.length?'Check off tasks as you go.':'Save an opportunity from Discover to start a plan.'
  for(const item of list){
    const id=identifier(item)
    const card=node('article','')
    card.append(node('b',(planning && item.sample?'Sample · ':'')+item.source),node('h3',item.title),node('p',item.description))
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

function showPlan(value){
  planning=value
  el('status').textContent=''
  render()
}
el('planner').onclick=()=>showPlan(true)
el('discover').onclick=()=>showPlan(false)
async function post(path,data){
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const result=await response.json()
  if(!response.ok) throw Error(result.error||'Request failed. Please retry.')
  return result
}
function connection(active){
  live=active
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
  if(!planning)el('status').textContent=message
  render()
  el('results').scrollIntoView({behavior:'smooth',block:'nearest'})
}
for(const button of el('suggestions').children){
  button.onclick=()=>{
    if(el('go').disabled)return
    el('query').value=button.textContent
    el('search').requestSubmit()
  }
}
save()
render()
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
