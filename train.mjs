import {readFileSync,writeFileSync} from 'node:fs'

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

// Synthetic sentence pairs for ranking practice only. No pair is used as research evidence.
// Each first sentence is more informative than the second for the same subject.
const training=[
  ['A battery cell stores energy because a chemical reaction separates charges.','This review discusses the future directions of battery cells.'],
  ['The prototype lasted 120 cycles longer than the reference cell.','The charging feature of the prototype is explored.'],
  ['The authors measured resistance at three temperatures.','This paper presents a survey of resistance.'],
  ['The sample was restricted to urban schools.','Schools are an important subject of this article.'],
  ['Access to tutoring increased in the remote cohort.','The guide introduces tutoring and its potential.'],
  ['The trial found no change in reading speed compared with baseline.','The trial is discussed in the next section.'],
  ['A solar cell converts light into electricity.','Learn more about the best solar cell designs.'],
  ['Output depends on both light intensity and panel temperature.','The panel is a promising option for future projects.'],
  ['The experiment recorded a 9% decline in output after shading.','Download the experiment report for 2025.'],
  ['The model cannot distinguish clouds from snow.','Our study introduces the model and its applications.'],
  ['The sensor detected movement only when the door opened.','Click here for additional sensor information.'],
  ['Noise was lower in rooms with acoustic panels.','The report focuses on noise in rooms.'],
  ['A heat pump uses a refrigerant to move heat between spaces.','Discover the best heat pump for your home.'],
  ['The control group showed fewer errors than the treatment group.','Various errors are discussed in this chapter.'],
  ['A sample of 60 participants completed both sessions.','The sessions are explored in this article.'],
  ['The team estimated travel times using bus arrival data.','The team is excited about travel times.'],
  ['Bus delays increased due to road closures.','The report describes the importance of buses.'],
  ['The study found higher attendance after fares were reduced.','The study aims to investigate attendance.'],
  ['Census data revealed a shift toward smaller households.','This section provides an overview of census data.'],
  ['The dataset does not include seasonal residents.','The dataset has significant potential for future work.'],
  ['A glacier is a persistent mass of ice moving under gravity.','This paper reviews the history of glacier science.'],
  ['Warmer water causes faster melting near the ice front.','Read more about the latest ice research.'],
  ['The survey of farmers found crop losses in two districts.','Farmers were interviewed for this report.'],
  ['The estimate remains uncertain because rainfall varied across sites.','These findings are interesting and important.'],
  ['The increase was limited by the capacity of the grid.','The grid is a significant part of our work.'],
  ['The treatment reduced leakage relative to untreated samples.','Our work presents the treatment results.'],
  ['Latency refers to the delay before data arrives.','Sign up to learn more about latency.'],
  ['Caching allows repeated queries to reuse stored answers.','The benefits of caching are outlined.'],
  ['The server processed 35% more requests in the second run.','This guide is based on a server test.'],
  ['A smaller vocabulary reduced the size of the index.','The index is an exciting research direction.'],
  ['Researchers observed higher wind speeds at altitude.','The article reviews various wind speed measurements.'],
  ['Calibration is essential because humidity affects the readings.','Calibration is essential in many settings.'],
  ['The map shows tree cover instead of canopy height.','Contact us to buy the map.'],
  ['The instrument measures pressure changes over time.','An instrument overview is presented here.'],
  ['The pilot lasted 14 days and enrolled 300 participants.','Read more about the 14 days of the pilot.'],
  ['Heat stress may fail to appear in averages because they hide extremes.','Heat stress is a topic of discussion.']
]

const validation=[
  ['Wetlands slow runoff by increasing surface storage.','This paper presents a review of wetlands.'],
  ['The experiment found fewer leaks in the new pipes.','The potential of new pipes is discussed.'],
  ['A linguist recorded speech from 25 participants.','The article describes several important questions in linguistics.'],
  ['Housing demand was higher near transit stations.','Discover our best housing offers.'],
  ['The estimate does not account for weekend trips.','The estimate is explored in this section.'],
  ['A telescope collects light from distant objects.','This article reviews telescope designs.'],
  ['The west route takes half an hour longer.','The west route is a significant part of the network.'],
  ['The survey of 40 farms showed lower soil loss.','The survey of farms is discussed in our report.'],
  ['A pendulum swings around a fixed pivot.','Pendulums have been studied for centuries.'],
  ['Plastic particles accumulate in sediments.','The team measured several things.']
]

const differences=training.map(([good,weak])=>{
  const other=passageFeatures(weak)
  return passageFeatures(good).map((v,i)=>v-other[i])
})
const weights=differences[0].map(()=>0)
const score=x=>weights.reduce((total,w,i)=>total+w*x[i],0)
for(let epoch=0;epoch<250;epoch++){
  const gradient=weights.map(w=>-0.025*w)
  for(const pair of differences){
    const update=1/(1+Math.exp(score(pair)))
    pair.forEach((value,i)=>gradient[i]+=value*update/training.length)
  }
  gradient.forEach((value,i)=>weights[i]+=0.4*value)
}
const margins=validation.map(([a,b])=>score(passageFeatures(a))-score(passageFeatures(b)))
const wins=margins.filter(m=>m>0).length
const ties=margins.filter(m=>m===0).length
console.log({trainingPairs:training.length,validationPairs:margins.length,wins,ties,losses:margins.length-wins-ties})
const file=new URL('./app.js',import.meta.url)
const source=readFileSync(file,'utf8')
const start=source.indexOf('const passageWeights=')
const end=source.indexOf('function passageWeight(')
if(start<0||end<=start) throw Error('Missing passage model section')
const model='const passageWeights='+JSON.stringify(weights.map(w=>Number(w.toFixed(6))))+'\n'+passageFeatures.toString()+'\n'
writeFileSync(file,source.slice(0,start)+model+source.slice(end))

