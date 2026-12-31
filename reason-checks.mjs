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
for(const [q,pattern] of [
  ['Split 720 in the ratio 2:3:4',/160, 240, 320/],
  ['Divide 27 in ratio 0:3',/positive ratio/],
  ['20 students average 60 and 30 students average 80. What is their combined average?',/72/],
  ['What is the mean of 12, 15 and 21?',/16/],
  ['A train travels 135 km in 90 minutes. What is its average speed?',/90 km/],
  ['How far can a car travel at 60 km/h for 45 minutes?',/45 km/],
  ['How long to travel 144 km at 48 km/h?',/3 hours/],
  ['All cats are mammals. All mammals are animals. Luna is a cat. Is Luna an animal?',/^Yes/],
  ['No dogs are cats. Milo is a dog. Is Milo a cat?',/^No,/],
  ['All roses are flowers. Daisy is a flower. Is Daisy a rose?',/not enough/],
  ['All members are students. No members are students. Sam is a member. Is Sam a student?',/conflict/],
  ['Maya is faster than Kai. Maya is faster than Sam. Who is fastest?',/Maya/],
  ['Maya is faster than Kai. Maya is faster than Sam. Who is slowest?',/not enough/]
])assert.match(solve(q)?.answer||'',pattern,q)
console.log('New multi-step logic and numerical reasoning checks passed.')
