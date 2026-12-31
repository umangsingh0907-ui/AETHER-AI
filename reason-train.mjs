// Refit the question router offline with node reason-train.mjs.
import {readFileSync,writeFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const path=new URL('./app.js',import.meta.url)
const source=readFileSync(path,'utf8')
const rows={
  logic:['all cats are mammals','are all birds animals','does it follow','no squares are circles','if all cars are vehicles','is the conclusion true','is a member','are any included','every dog is an animal','deduce whether','is this true given','all members are students'],
  ratio:['split in the ratio','divide in ratio','share proportionally','split between','distribute in the ratio','ratio of parts','allocate in a ratio','share in ratio','divide among','split equally','divide equally between','ratio split'],
  average:['average of scores','mean of numbers','find the average','compute mean','weighted average','combined average','combined mean','average score','calculate average of values','what is their mean','overall average','arithmetic mean'],
  journey:['average speed','speed in km per hour','how far can it travel','distance travelled','total distance covered','how many kilometres','travel time','how long to travel','speed for the journey','what distance','how many hours to cover','how many miles'],
  price:['discount ke baad gst','price after discount and tax','discount then gst','off fir tax','pehle discount phir tax','offer ke baad tax kitna','discount ke baad final price','tax included after discount','chhoot aur gst','discount then sales tax','off plus gst','discount and gst kitna hua','price pe discount aur tax','discount lagao fir gst','price after off and tax','discount then vat'],
  unit:['kaunsa pack sasta','which pack is cheaper per kg','better value for money','cost per litre','kis ka rate kam hai','which is cheaper per unit','compare cost per gram','pack ka rate compare','kaun sa sasta padega','which is more economical','cheaper deal','sasti deal kaunsi hai','kaunsa best deal hai','which costs less per item','compare unit prices','dono mein sasta kaun'],
  rank:['who is fastest','sabse tez kaun','who is taller','sabse lamba kaun','which is the slowest','who is shortest','sabse dheere kaun','who is the oldest','which is the cheapest','rank by speed','kaun sabse chhota hai','sabse mehenga kya hai','who is the youngest','order by height','who is the tallest','which is the most expensive'],
  change:['percentage increase','percent change','growth rate','kitne percent badha','percentage difference from initial','percentage decrease','percent gira','kitna pratishat badha','what percent drop','percent growth','percentage rise','kitne percent kam hua','percentage decline','how much did it grow in percent','percent increase','kitna percent change hua'],
  other:['what is tax','explain gst','latest price','who is the richest person','price of a car','what is a discount','which train is fast','kitna kharcha aayega','why does inflation rise','why does tax change','rate of interest','what is speed','latest news about prices','how do solar cells work','difference between tax and discount','which is the best phone']
}
const features=runInNewContext(source.slice(source.indexOf('function reasoningWords('),source.indexOf('const routeModel='))+';reasoningWords')
const keys=Object.keys(rows), examples=Object.entries(rows).flatMap(([label,phrases])=>phrases.map(p=>[keys.indexOf(label),features(p)]))
const weights={}
for(let epoch=0;epoch<60;epoch++)for(const [target,words] of examples){
  const scores=keys.map((_,i)=>Math.exp(words.reduce((v,w)=>v+(weights[w]?.[i]||0),0)))
  const sum=scores.reduce((a,b)=>a+b)
  for(const word of words){
    const w=weights[word]??=keys.map(()=>0)
    scores.forEach((score,i)=>w[i]+=.08*((i===target?1:0)-score/sum-.002*w[i]))
  }
}
const json=JSON.stringify({keys,weights},(_,v)=>typeof v==='number'?+v.toFixed(3):v)
writeFileSync(path,source.replace(/^const routeModel=.*$/m,'const routeModel='+json))
console.log('Trained on',examples.length,'phrases')
