import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const code=readFileSync(new URL('./app.js',import.meta.url),'utf8')
const math=code.slice(code.indexOf('function scenarioMath('),code.indexOf('function drawScenario('))
const logic=code.slice(code.indexOf('function reasoningWords('),code.indexOf('function researchIntent('))
const {scenarioMath:lab,localReasoning:solve}=runInNewContext(math+logic+';({scenarioMath,localReasoning})')
const trial=n=>lab([0,30000],[500,200],n)
assert.equal(trial(80).winner,0)
assert.equal(trial(100).winner,null)
assert.equal(trial(101).winner,1)
assert.equal(trial(100).stable,false)
assert.equal(trial(150).stable,true)
assert.equal(trial(150).delta,15000)
assert.equal(lab([12,12],[3,3],10).cross,null)
assert.equal(lab([10,20],[3,3],50).winner,0)
assert.equal(lab([10,20],[3,1],12).cross,5)
assert.equal(lab([10,20],[3,4],12).cross,null)
assert.equal(lab([0,21],[3,1],0).cross,10.5)
for(const [q,pattern] of [
  ['Price 1200 with 20% discount then 18% GST',/1132.80/],
  ['800 with 25% discount and 10% tax',/660.00/],
  ['800 with 125% discount and 10% tax',/specify/],
  ['500 g at 90 or 1 kg at 160, which is cheaper?',/Pack 2/],
  ['Which pack is cheaper, 250 ml for 30 or 1 litre for 120?',/same unit/],
  ['Which pack is cheaper, 250 g for 30 or 1 litre for 120?',/specify/],
  ['Percentage change from 75 to 60',/-20%/],
  ['Percentage change from 0 to 60',/undefined/],
  ['Ria is faster than Sam. Sam is faster than Tom. Who is fastest?',/Ria is the fastest/],
  ['Kim is taller than Bao. Bao is taller than Jo. Who is shortest?',/Jo is the shortest/],
  ['Joe is older than Raj. Raj is older than Joe. Who is the oldest?',/consistent/]
])assert.match(solve(q)?.answer||'',pattern,q)
assert.equal(solve('Explain the history of solar power'),undefined)
assert.equal(solve('Who is the fastest runner in 2025?'),undefined)
console.log('What-If Lab and local reasoning passed.')
