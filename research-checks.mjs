import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'

const source=readFileSync(new URL('./app.js',import.meta.url),'utf8')
const code=source.split('\n').filter(line=>/^const (words|stop)=/.test(line)).join('\n')+'\n'+
  source.slice(source.indexOf('function terms('),source.indexOf('function renderReport('))
const {researchIntent,analyse,composeAnswer}=runInNewContext(code+'\n;({researchIntent,analyse,composeAnswer})',
  {URL,localStorage:{getItem:()=>null}})
const hit=(description,title='Overview',extra={})=>({description,title,url:'https://example.org/'+title,source:'exa',...extra})
const {checkClaims,assessment,decide,rememberReport,savedReports}=runInNewContext(code+'\n;({checkClaims,assessment,decide,rememberReport,savedReports})',
  {URL,reportStatus:'',el:()=>null,localStorage:{getItem(k){return this[k]},setItem(k,v){this[k]=v}}})
const claim='Electric buses reduce fuel consumption by 20 percent on urban routes.'
const sample={question:'Compare buses',turns:[{lines:[{index:0,quote:claim}]}],
  sources:[hit(claim,'A',{contextId:'temporary'}),hit(claim.replace('20','30'),'B',{url:'https://second.example/report'})]}
const review=checkClaims(sample)
const {conflictSignals}=runInNewContext(code+'\n;({conflictSignals})',{localStorage:{getItem:()=>null}})
assert.equal(conflictSignals('Growth was +20%','Growth was −20%'),'Different numbers or dates')
assert.equal(conflictSignals('Growth was 20 percentage points','Growth was 20 percent'),'Different numbers or dates')
assert.equal(conflictSignals('Price was ₹50','Price was $50'),'Different numbers or dates')
assert.equal(conflictSignals('Growth was +20%','Growth was 20 per cent'),'')
for(const signed of ['− 20%','minus 20%','negative 20%'])
  assert.equal(conflictSignals('Growth was +20%','Growth was '+signed),'Different numbers or dates')
assert.equal(conflictSignals('Cost was $-50','Cost was -$50'),'')
assert.equal(conflictSignals('Prices didn’t rise','Prices rose'),'Different direction or wording')
const copies=[sample.sources[0],
  hit(claim.replace('urban','busy urban'),'Original',{url:'https://news.example/item?ref=original'}),
  hit(claim.replace('urban','busy  urban').replace('.','!'),'Reprint',{url:'https://copy.example/story'}),
  hit(claim.replace('urban','other urban'),'Same publisher',{url:'https://press.example.org/story'})]
const [checked]=checkClaims({...sample,sources:copies})
assert.equal(checked.strength,'Moderate')
assert.equal(checked.related.length,1)
assert.equal(copies[checked.related[0].index].url,'https://news.example/item?ref=original')
assert.equal(checkClaims({...sample,sources:[copies[0],copies[3]]})[0].strength,'Limited')
const older={published:'2019-11-13',year:2019,url:'https://www.usgs.gov/water'}
const surface='How much of Earth surface is covered by water according to USGS?'
const water=hit("Water is found in glaciers. About 71 percent of Earth's surface is water-covered.",'Water',older)
const lakes=hit('Most of this water is locked up in ice, and another 20.9% is found in lakes.','Earth water surface',older)
const facts=analyse(surface,[lakes,water])
assert.equal(facts.length,1)
assert.equal(facts[0].index,1)
assert.equal(water.description.slice(facts[0].start),facts[0].quote)
assert.equal(analyse(surface,[lakes]).length,0)
assert.equal(analyse('How much of Earth surface is covered by water today?',[water]).length,0)
assert.equal(analyse('What percentage of dry air is nitrogen?',[hit('Nitrogen accounts for about 78% of dry air by volume.','Atmosphere',older)])[0]?.index,0)
assert.equal(assessment(review),'Review needed')
const priorities=[{label:'Fuel savings',weight:3,side:0,claim:0}]
assert.equal(decide(priorities,review).winner,null)
sample.sources[1].description=claim.replace('urban','busy urban')
const matched=checkClaims(sample)
assert.equal(assessment(matched),'Moderate')
assert.equal(decide(priorities,matched).winner,0)
rememberReport(sample)
assert.equal(savedReports()[0].sources[0].contextId,undefined)
assert.equal(savedReports()[0].turns[0].lines[0].quote,claim)
const checks=[
  ['Elaborate solar panel','solar panel'],
  ['Explain gravity in simple words','gravity'],
  ['cloud computing kya hota hai','cloud computing'],
  ['computer kaise kaam karta hai','computer'],
  ['How does a petrol engine work?','a petrol engine'],
  ['Compare Python and JavaScript','Python vs JavaScript'],
  ['tea aur coffee mein kya fark hai','tea vs coffee'],
  ['Pros and cons of remote work','remote work'],
  ['What’s new in offshore wind? Brief me with papers and sources.','offshore wind'],
  ['elborate','ocean waves'],['tell me more','ocean waves'],['examples','ocean waves']
]
for(const [input,subject] of checks)assert.equal(researchIntent(input,'ocean waves').subject,subject,input)
const compare='Compare trains and buses'
const trains=hit('Trains move many passengers on a fixed rail system.','Rail')
const buses=hit('Buses can travel on a variety of local road routes.','Road')
assert.equal(analyse(compare,[trains]).length,0)
assert.equal(analyse(compare,[trains,buses]).length,2)
const languages=analyse('Compare Python and JavaScript',[
  hit('Enable JavaScript to view Python examples on this page.','Notice'),
  hit('Python uses indentation while JavaScript uses braces to group statements.','Languages')
])
assert.equal(languages.length,1)
assert.equal(languages[0].index,1)
const trade=analyse('Pros and cons of remote work',[
  hit('Remote work saves commuting time for many employees.','Time'),
  hit('Remote work can lead to isolation for some employees.','Social')
])
assert.equal(trade.map(x=>x.angle).join(','),'Benefits,Drawbacks')
assert.equal(analyse('What was the rental fee?',[hit('The rental lasted for two days at the seaside.')]).length,0)
const topic='Elaborate solar panel'
const sources=[hit('The problem with a solar panel is that performance varies.','Issues'),
  hit('A solar panel is a device that converts light into electricity.','Definition'),
  hit('When sunlight reaches solar panels, the cells generate an electric current.','Process')]
const findings=analyse(topic,sources)
assert.equal(findings[0].angle,'Overview')
for(const f of findings)assert.equal(sources[f.index].description.slice(f.start,f.start+f.quote.length),f.quote)
const report={intent:researchIntent(topic),sources,findings,turns:[]}
await composeAnswer(report,topic)
await composeAnswer(report,'elborate',true)
assert.equal(report.turns.length,1)
assert.match(report.notice,/No new/)
console.log('Question parsing, comparison coverage, trade-offs, missing facts, citations and follow-up checks passed.')

const overview=analyse('Photosynthesis kya hota hai?',[
  hit('Photosynthesis is the process by which plants convert light into chemical energy.','Plants'),
  hit('Photosynthesis sustains life through its important role in food chains.','Context')
])
assert.equal(overview[0].index,0)
assert.ok(!overview.some(f=>f.index===1&&f.angle==='How it works'))
const energy=analyse('Compare solar energy and wind energy',[
  hit('We received inquiries about solar energy and wind energy for homes.','Requests'),
  hit('Solar energy uses sunlight whereas wind energy uses moving air.','Energy')
])
assert.equal(energy.length,1)
assert.equal(energy[0].index,1)

// Dates in a passage refer to the observation, not necessarily the publication.
const day=new Date().toISOString().slice(0,10)
const year=Number(day.slice(0,4))
const fresh={year,published:day}
const datedSources=[
  hit('Train ridership increased by 23 percent during 2019.','Archive',fresh),
  hit('Train ridership increased by 5 percent after the timetable change.','Transport',fresh),
  hit('Train ridership increased by 45 percent during construction.','Undated'),
  hit('Train ridership increased by 7 percent in the capital.','Future',{year:year+1}),
  hit('Train ridership increased by 9 percent after the price cut.','Older',{year:year-4})
]
const latest=analyse('Latest research on train ridership',datedSources)
assert.equal(latest.length,1)
assert.equal(latest[0].index,1)
assert.equal(analyse('Train ridership in 2019',datedSources)[0].index,0)
assert.equal(analyse('Train ridership today',[datedSources[2]]).length,0)
assert.equal(analyse('Compare trains and buses',[
  hit('In 2019 trains were 15 percent faster than buses.','Old figures',fresh)
]).length,0)
const process=analyse('Explain condensation',[
  hit('Condensation is a change of state in water vapor. Water vapor releases heat as it turns into liquid droplets. Both these molecules are important components of condensation.','Condensation')
])
assert.ok(process.some(c=>c.angle==='How it works'))
assert.ok(!process.some(c=>c.quote.startsWith('Both these')))
console.log('Freshness, historical requests, contextual explanations and stale comparisons passed.')

const {Router,publication}=await import('./produck.mjs')
assert.deepEqual(publication({publishedDate:'2024'}),{year:2024})
assert.deepEqual(publication({published_date:'2024-03'}),{year:2024})
assert.deepEqual(publication({publication_date:'2023-02-29'}),{})
assert.deepEqual(publication({datePublished:'2024-01-01T00:30:00+05:30'}),{published:'2024-01-01',year:2024})
assert.deepEqual(publication({published_date:'Thu, 29 Feb 2024 22:00:00 GMT'}),{published:'2024-02-29',year:2024})
assert.deepEqual(publication({publishedDate:'9999-01-01'}),{})
const original=globalThis.fetch
const responses=[]
globalThis.fetch=async url=>{
  const response=responses.shift()
  assert.ok(response,'Unexpected retry')
  assert.ok(url.endsWith(response.path))
  if(response.error)throw response.error
  return Response.json(response.data||{},{status:response.status||200})
}
try{
  const router=new Router('offline-test')
  responses.push({path:'/mcp',status:504},{path:'/mcp',status:504},{path:'/search'},{path:'/call',data:{ok:true}})
  await router.init()
  assert.equal(router.restOnly,true)
  assert.ok((await router.request('execute','call',{},'exa')).ok)
  const live=new Router('offline-test')
  live.descriptions={search:'search'}
  for(const failure of [{status:504},{error:new DOMException('timeout','TimeoutError')}]){
    responses.push({path:'/mcp',...failure},{path:'/search',data:{ok:true}})
    assert.ok((await live.request('search','search',{},'tavily')).ok)
  }
  responses.push({path:'/mcp',status:401})
  await assert.rejects(live.init(),/Check your Produck key/)
  assert.equal(responses.length,0)
  console.log('Explanation, comparison, 504, timeout, REST fallback and auth checks passed.')
}finally{globalThis.fetch=original}

const followLatest=researchIntent('iska latest batao','solar energy')
assert.equal(followLatest.subject,'solar energy')
assert.equal(followLatest.current,true)
assert.equal(researchIntent('Latest updates on solar energy vs wind energy').current,true)
assert.equal(analyse('Latest updates on solar energy vs wind energy',[
  hit('Search the site info@example.org Wind and solar energy production increased by 12 percent.','Navigation',fresh),
  hit('The energy requirements of new buildings have increased in several regions.','Unrelated',fresh)
]).length,0)
const conversation={question:'Solar energy',intent:{subject:'solar energy'},turns:[{
  subject:'solar energy',intent:{},lines:[{quote:'First.',index:0},{quote:'Second.',index:1}]
}]}
await composeAnswer(conversation,'short mein batao',true)
assert.equal(conversation.turns.at(-1).lines.length,1)
assert.equal(conversation.turns.at(-1).lines[0].quote,'First.')
const {synthesize}=await import('./produck.mjs')
try{
  globalThis.fetch=async()=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({points:[
    {text:'There are 12 routes.',source:1},{text:'There are 120 routes.',source:1},{text:'Bad link.',source:3}
  ]})}}]})})
  assert.deepEqual(await synthesize('How many routes?',['The city has 12 routes.'],['2026-01-02']),[{text:'There are 12 routes.',source:1}])
  for(const passage of ['The city may have 12 routes.','The city has 12 routes only in winter.','The city has 12 buses.','The city does not have 12 routes.']){
    assert.equal((await synthesize('How many routes?',[passage],['2026-01-02'])).length,0)
  }
  assert.equal((await synthesize('How many routes?',['There are 12 routes.'],['2026-01-02'])).length,1)
}finally{globalThis.fetch=original}
console.log('Context, summaries and simulated GPT citations passed.')

const lab=runInNewContext(code+'\n;({challengeQuery,assessChallenge,challengeConclusion,checkClaims,stressDecision,decide,chronological,changedEvidence,baseline,citedText,rememberReport,savedReports})',
  {URL,reportStatus:'',el:()=>null,localStorage:{getItem(k){return this[k]},setItem(k,v){this[k]=v}}})
const line={index:0,quote:'Insulation reduces energy consumption in urban schools.'}
const src={url:'https://a.example/report',title:'Schools',published:'2025-01-01',description:line.quote}
const other={url:'https://b.example/report',description:'Insulation does not reduce energy consumption in urban schools.',source:'exa'}
const reviewCase={question:'Does insulation help?',time:'test',sources:[src],turns:[{question:'Does insulation help?',lines:[line]}]}
// Three flagged sources must not hide a fourth matching excerpt.
const second={index:1,quote:'School gardens improve student nutrition during summer holidays.'}
const mixed={...reviewCase,turns:[{question:reviewCase.question,lines:[line,second]}],
  sources:[src,hit(second.quote,'Gardens'),other,
    ...['never','cannot'].map(word=>({...other,url:'https://'+word+'.example/report',description:other.description.replace('does not',word)})),
    hit(line.quote.replace('urban','large urban'),'Survey',{url:'https://survey.example/report'})]}
const mixedText=lab.citedText(mixed)
assert.equal(lab.checkClaims(mixed)[0].related.filter(p=>p.flag).length,3)
assert.match(mixedText,/1 of 2 claims have similar passages/)
assert.match(mixedText,/1 of 2 need review/)
assert.ok(mixedText.includes('“'+other.description+'” [3]'))
assert.ok(mixedText.includes('“'+mixed.sources[5].description+'” [6]'))
assert.ok(mixedText.includes(mixed.sources[5].url))
assert.match(mixedText,/Claim 2 · No corroborating match/)
assert.match(mixedText,/Possible conflict · Different direction or wording/)
const reversed=lab.citedText({...mixed,turns:[...mixed.turns,{question:'Reverse order',lines:[second,line]}]})
assert.match(reversed.split('Reverse order')[1],/Claim 1 · No corroborating match/)
assert.doesNotMatch(lab.citedText(reviewCase),/Evidence balance/)
// Audit regressions: the same excerpt can belong to different sources across turns.
const repeat={...mixed,sources:[src,mixed.sources[1],{...src,url:'https://copy.example/report'}],
  turns:[mixed.turns[0],{question:'Follow-up',lines:[{...line,index:2},second]}]}
const [firstBrief,nextBrief]=lab.citedText(repeat).split('Follow-up')
assert.match(firstBrief,/Claim 1 · No corroborating match \[1\]/)
assert.match(nextBrief,/Claim 1 · No corroborating match \[3\]/)

const owned=lab.checkClaims({...repeat,challenges:[{...line,index:2,review:true}]})
assert.equal(owned.find(c=>c.index===0).strength,'Limited')
assert.equal(owned.find(c=>c.index===2).strength,'Review')
const india=line.quote.replace('schools','schools in India')
const evidenceCase=(...items)=>({...reviewCase,turns:[{question:reviewCase.question,lines:[{index:0,quote:india}]}],
  sources:[{...src,description:india},...items]})
const supporting=india.replace('urban','large urban')
const opposing='Insulation does not reduce energy consumption in urban schools in India during winter months.'
const both=evidenceCase({...other,description:supporting+' '+opposing})
const [paired]=lab.checkClaims(both)
assert.equal(paired.strength,'Review')
assert.ok(paired.related.some(p=>p.quote===supporting&&!p.flag&&p.index===1))
assert.ok(paired.related.some(p=>p.quote===opposing&&p.flag&&p.index===1))
const scanBoth=lab.assessChallenge(paired,[both.sources[0]],[both.sources[1]])
assert.ok(scanBoth.evidence.some(e=>e.review&&e.quote===opposing))
assert.ok(scanBoth.evidence.some(e=>!e.review&&e.quote===supporting))
const solar='Solar rose 10% and wind rose 20%.'
assert.equal(conflictSignals(solar,'Solar rose 20% and wind rose 10%.'),'Different numbers or dates')
assert.equal(conflictSignals(solar,'Wind rose 20 percent and solar rose 10%.'),'')
assert.equal(conflictSignals('Solar produced 10 MW and wind produced 20 MW.',
  'Solar produced 10 GW and wind produced 20 MW.'),'Different numbers or dates')
assert.equal(conflictSignals('Solar power rose by 10 MW and wind power rose by 20 MW.',
  'Solar power rose by 20 MW and wind power rose by 10 MW.'),'Different numbers or dates')
assert.equal(conflictSignals('Schools in India saw savings.','Schools in India reported savings.'),'')
const abroad=lab.checkClaims(evidenceCase({...other,description:india.replace('India','Canada')}))[0]
assert.equal(abroad.strength,'Review')
assert.ok(abroad.related.every(p=>p.flag==='Different geographic scope'))
const publishers=(one,two)=>lab.checkClaims(evidenceCase(
  {...other,url:'https://'+one,description:supporting},
  {...other,url:'https://'+two,description:india.replace('urban','small urban')}))[0]
assert.equal(publishers('news.b.example','press.b.example').strength,'Moderate')
assert.equal(publishers('first.co.uk','second.co.uk').strength,'Stronger')
const analysis=lab.assessChallenge(line,[src],[other,{...other,url:'https://b.example/same'},src,{...other,url:'https://press.a.example/report'},{...other,url:'javascript:void(0)'}])
assert.equal(analysis.evidence.length,1)
assert.equal(analysis.review,true)
assert.match(lab.challengeConclusion(analysis),/Review/)
assert.ok(lab.challengeQuery('a'.repeat(900)).length<=400)
assert.match(lab.challengeConclusion(lab.assessChallenge(line,[src],[src])),/Inconclusive/)
reviewCase.challenges=[{...analysis,quote:line.quote}]
assert.equal(lab.checkClaims(reviewCase)[0].strength,'Review')
assert.equal(lab.decide(priorities,lab.checkClaims(reviewCase)).used.length,0)
const risk=lab.stressDecision([{claim:0,label:'A',side:0,weight:3},{claim:1,label:'B',side:1,weight:1}],
  [{index:0},{index:1}],[src,other],['A','B'])
assert.equal(risk[0].changed,true)
assert.equal(risk[1].changed,false)
const base=lab.baseline(reviewCase)
const delta=lab.changedEvidence({...reviewCase,sources:[other,{...src,url:src.url+'?utm_source=new#note'}]},base)
assert.equal(delta.added.length,1)
assert.equal(delta.retained,1)
assert.equal(delta.missing.length,0)
assert.equal(delta.quotes.length,0)
assert.equal(lab.chronological([other,src])[0].index,1)
const copied=lab.citedText(reviewCase)
assert.ok(copied.includes(src.url)&&copied.includes(other.url)&&copied.includes('[1]'))
lab.rememberReport(reviewCase)
assert.equal(lab.savedReports()[0].challenges[0].review,true)
console.log('Challenge filters, decision sensitivity, snapshots, timeline, citations and saved reviews passed.')

const mixedClaim={index:0,quote:'Solar power is more practical for residential use than utility-scale wind power.'}
const dirty=[
  'Why wind power is less practical than solar power for residential use © 2026 Static Media.',
  'The cost of utility scale solar power declined by 88 percent worldwide.'
].map((description,i)=>({url:'https://excluded'+i+'.example/',description}))
assert.equal(lab.assessChallenge(mixedClaim,[src],dirty).evidence.length,0)
const related={description:'Small wind turbines can work at home, but residential wind power presents more challenges than solar power.',url:'https://wind.example/data'}
const clean=lab.assessChallenge(mixedClaim,[src],[related])
assert.equal(clean.evidence[0].label,'Related evidence')
assert.ok(clean.evidence[0].matched.includes('solar'))
const radar=runInNewContext(code+'\n;evidenceRadar',{URL,localStorage:{getItem(){return JSON.stringify([{sources:[other,{...other,url:other.url+'?utm_source=dup'}]}])}}})
const local=radar(reviewCase,[line])
assert.equal(local[0].scanned,2)
assert.equal(local[0].review,true)
assert.equal(local[0].evidence.length,1)
assert.equal(lab.assessChallenge(line,[src,other],[other]).evidence.length,0)
console.log('Local cross-report radar, tracked links, scope and footer filters passed.')

const {evidenceGaps,challengeFailure}=runInNewContext(code+'\n;({evidenceGaps,challengeFailure})',{localStorage:{getItem:()=>null}})
const gaps=evidenceGaps({quote:'Costs fell by 15% in 2024.'},{evidence:[]},{})
assert.equal(gaps.length,3)
assert.match(gaps[2],/15%, 2024/)
assert.equal(evidenceGaps({quote:'It cost 20 dollars.'},{evidence:[{quote:'It was 20 dollars.'}]},src).length,0)
assert.match(challengeFailure(Error('Produck returned HTTP 504')),/timed out/)
assert.match(challengeFailure(Error('Daily free searches used')),/allowance/)
assert.match(challengeFailure(Error('Check your Produck key.')),/Reconnect/)
console.log('Evidence gaps and timeouts, quota and reconnection guidance passed.')
assert.equal(evidenceGaps({quote:'On 28 December the change was 19.9%.'},{evidence:[{quote:'It was 19.9 percent.'}]},src).length,0)
const toolsForReports=runInNewContext(code+'\n;({rippleValues,mutationRows,compareExcerpts})',{URL,localStorage:{getItem:()=>null}})
assert.deepEqual([...toolsForReports.rippleValues(20,[-60,80])],[20,-12,-9.6])
assert.deepEqual([...toolsForReports.rippleValues(-10,[0,-50])].map(Math.abs),[10,0,0])
assert.equal(toolsForReports.compareExcerpts('20 percent','20%')[0],'Different wording')
assert.equal(toolsForReports.compareExcerpts('may reduce by 20%','will not reduce by 10%').length,3)
const versions=toolsForReports.mutationRows(sample,{index:0,quote:claim,related:[]},{evidence:[
  {url:'https://b.test',quote:claim},{url:'https://b.test/?utm_source=test',quote:claim},
  {url:'javascript:void(0)',quote:claim},{url:'https://c.test',year:2024,quote:claim},
  {url:'https://d.test',year:2022,quote:claim}]})
assert.deepEqual(versions.slice(1).map(r=>r.date).join(','),'2022,2024,')
console.log('Scenario and mutation checks passed')
const {initialScenario,preferredClaim,compareExcerpts,mutationRows}=runInNewContext(code+'\n;({initialScenario,preferredClaim,compareExcerpts,mutationRows})',{URL,localStorage:{getItem:()=>null}})
const rainfall=initialScenario('What happens to crop yields when rainfall decreases?')
assert.equal(rainfall.change,-20)
assert.equal(rainfall.labels[2],'Crop yield')
assert.equal(initialScenario('How does remote work affect employee productivity?').labels[2],'Employee productivity')
assert.equal(initialScenario('How do rising petrol prices affect fuel consumption?').links[0],-30)
assert.equal(initialScenario('How does ocean warming affect coral growth?').labels[2],'coral growth')
assert.equal(compareExcerpts('COVID-19 in May 2024','2024-07-17 浏览次数： 362')[0],'Different wording')
assert.equal(compareExcerpts('fell by -10%','rose by 10%')[0],'Numbers · -10% → 10%')
const fuelCheck={index:0,quote:'Fuel prices in Australia increased sharply in early 2026.',related:[]}
const weak={evidence:[{url:'https://a.test',quote:'Rising fuel 2026 prices directly impact overall vehicle ownership costs.'}]}
assert.equal(mutationRows(sample,fuelCheck,weak).length,1)
const choices=[fuelCheck,{index:0,quote:claim,related:[],extra:true}]
const scans=[weak,{evidence:[{url:'https://b.test',quote:claim.replace('20','40')}]}]
assert.equal(preferredClaim(sample,choices,scans),1)
assert.equal(preferredClaim({...sample,trackedQuote:fuelCheck.quote},choices,scans),0)
assert.equal(compareExcerpts('Elevated CO 2 levels in C3 crops','CO2 levels')[0],'Different wording')
const maizeCheck={index:0,quote:'Drought can reduce crop yields for maize.',related:[]}
const crops={evidence:['rice','corn'].map(name=>({url:'https://'+name+'.test',quote:'Drought can reduce crop yields for '+name+'.'}))}
assert.equal(mutationRows(sample,maizeCheck,crops).length,2)
assert.equal(mutationRows(sample,maizeCheck,crops)[1].url,'https://corn.test')
console.log('Live topic regressions, matching, dates and selection passed')
const demoTools=runInNewContext(code+'\n;({sampleResearch,checkClaims,evidenceRadar,mutationRows})',{URL,localStorage:{getItem:()=>null}})
const demoReport=demoTools.sampleResearch()
const demoClaims=demoTools.checkClaims(demoReport)
assert.equal(demoClaims.length,2)
const comparisons=demoTools.evidenceRadar(demoReport,demoClaims)
assert.equal(demoTools.mutationRows(demoReport,demoClaims[0],comparisons[0]).length,2)
