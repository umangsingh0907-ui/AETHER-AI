import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'

const source=readFileSync(new URL('./app.js',import.meta.url),'utf8')
const code=source.split('\n').filter(line=>/^const (words|stop)=/.test(line)).join('\n')+'\n'+
  source.slice(source.indexOf('function terms('),source.indexOf('function renderReport('))
const {researchIntent,analyse,composeAnswer}=runInNewContext(code+'\n;({researchIntent,analyse,composeAnswer})',
  {localStorage:{getItem:()=>null}})
const hit=(description,title='Overview',extra={})=>({description,title,url:'https://example.org/'+title,source:'exa',...extra})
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
