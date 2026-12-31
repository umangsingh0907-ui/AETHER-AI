import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'

const cases=[
  ['Where was the festival held?', 'The festival was held in Bhopal during the monsoon.', 'The festival was held in Bhopal.'],
  ['Who designed the bridge?', 'The bridge was designed by Tara Shah.', 'Tara Shah designed the bridge.'],
  ['How many passengers travelled?', 'The bus carried 42 passengers during the morning commute.', 'The bus carried 42 passengers.'],
  ['What is the price?', 'The backpack weighs 2 kg and has adjustable straps.', null],
  ['What is the event date?', 'The organizers published the venue but no event date.', null],
  ['Who financed the project?', 'The report lists the project goals without identifying any funder.', null]
]
const input=cases.map(([question,p])=>JSON.stringify({question,passages:[p]})).join('\n')+'\n'
const result=spawnSync(process.env.AETHER_PYTHON||'python',['language.py'],{
  cwd:new URL('.',import.meta.url),input,encoding:'utf8',timeout:150000
})
assert.equal(result.status,0,result.stderr||String(result.error))
const outputs=result.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line))
const source=readFileSync(new URL('./app.js',import.meta.url),'utf8')
const code=source.slice(source.indexOf('function answerLines('),source.indexOf('function publisher('))
for(const [i,[question,quote,expected]] of cases.entries()){
  const response=outputs[i]
  assert.equal(response.replies[0],expected,question)
  const compose=runInNewContext(code+'\n;composeAnswer',{brief:null,post:async()=>({items:[response]})})
  const report={intent:{subject:question,query:question},turns:[],sources:[{contextId:'test'}],
    findings:[{index:0,score:1,quote,start:0}]}
  await compose(report,question)
  const turn=report.turns[0]
  assert.equal(turn.short??null,expected)
  assert.equal(turn.lines[0].quote,quote)
  assert.equal(turn.lines[0].index,0)
}
console.log('Local adapter, citation mapping and fallback passed on six cases.')
