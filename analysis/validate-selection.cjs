const fs=require('fs'),vm=require('vm');
const context={console,window:{addEventListener(){}},document:{},Math};vm.createContext(context);
vm.runInContext(fs.readFileSync('函数代码.js','utf8')+'\nthis.api={buildHistoricalProfile,generateOptimalDraw,generateUniformDraw,seededRandom,normalizeBacktestHistory}',context);
const {buildHistoricalProfile,generateOptimalDraw,generateUniformDraw,seededRandom,normalizeBacktestHistory}=context.api;
const history=normalizeBacktestHistory(JSON.parse(fs.readFileSync('大乐透官方全部历史.json')));
const methods={原规则:{},取消三区:{useZone:false},取消奇偶:{useParity:false},取消质数:{usePrimes:false},取消和值:{useSum:false},取消跨度:{useSpan:false},允许三连:{rejectTripleConsecutive:false},取消同尾:{useTail:false,rejectTripleTail:false},取消AC:{useAc:false},取消大号:{useAntiCollide:false},取消冷热:{useHotCold:false},取消重邻:{useMarkov:false},取消后区限制:{useBackParity:false,useBackSpan:false,excludeLatestBack:false},均匀随机:null};
const endTrain=Math.floor(history.length*.7),results={};
const prize=(t,a)=>{const f=t.front.filter(x=>a.front.includes(x)).length,b=t.back.filter(x=>a.back.includes(x)).length;return f>=3||(f>=2&&b>=1)||b===2};
const selected=process.argv[2] ? process.argv[2].split(',') : Object.keys(methods);
const seed=Number(process.argv[3]||0x50731);
for(const [name,rules] of Object.entries(methods).filter(([name])=>selected.includes(name))){
 let train={periods:0,wins:0,tickets:0,wonTickets:0,failed:0},test={...train};
 for(let i=100;i<history.length;i++){
  const draw=history[i],profile=buildHistoricalProfile(history.slice(i-100,i).reverse());
  const rng=seededRandom((seed^Number(draw.issue))>>>0);let tickets=[],seen=new Set();
  for(let j=0;j<5;j++){
   let ticket;
   if(rules===null){do{ticket=generateUniformDraw(rng)}while(seen.has(ticket.front.join(',')+'|'+ticket.back.join(',')));}
   else {ticket=generateOptimalDraw(tickets,{profile,rng,rules});if(!ticket)ticket=generateOptimalDraw(tickets,{profile,rng,rules:{...rules,distinctBatchBack:false,maxFrontOverlap:3}});if(!ticket){for(let k=0;k<12;k++){const v=generateOptimalDraw([],{profile,rng,rules:{...rules,distinctBatchBack:false}});if(v&&!seen.has(v.front.join(',')+'|'+v.back.join(','))){ticket=v;break}}}}
   if(ticket){const key=ticket.front.join(',')+'|'+ticket.back.join(',');if(!seen.has(key)){seen.add(key);tickets.push(ticket)}}
  }
  const acc=i<endTrain?train:test;acc.periods++;acc.tickets+=tickets.length;acc.failed+=5-tickets.length;let hits=tickets.filter(t=>prize(t,draw)).length;acc.wonTickets+=hits;if(hits)acc.wins++;
 }
 results[name]={train,test};console.log(name,JSON.stringify(results[name]));
}
fs.writeFileSync(`analysis/selection-backtest-${seed}.json`,JSON.stringify({seed,historyCount:history.length,first:history[100].issue,split:history[endTrain].issue,last:history.at(-1).issue,trainEnd:history[endTrain-1].issue,results},null,2));
