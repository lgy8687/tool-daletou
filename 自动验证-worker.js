/* 回测在独立线程执行，避免页面冻结。 */
self.window = { addEventListener() {} };
importScripts('函数代码.js?v=auto20261224e');
const variants = [
  {name:'原始规则',rules:{}},
  {name:'取消三区限制',rules:{useZone:false}},
  {name:'取消奇偶限制',rules:{useParity:false}},
  {name:'取消质数限制',rules:{usePrimes:false}},
  {name:'取消和值限制',rules:{useSum:false}},
  {name:'取消跨度限制',rules:{useSpan:false}},
  {name:'允许三连号',rules:{rejectTripleConsecutive:false}},
  {name:'取消同尾限制',rules:{useTail:false,rejectTripleTail:false}},
  {name:'取消AC限制',rules:{useAc:false}},
  {name:'取消大号限制',rules:{useAntiCollide:false}},
  {name:'取消冷热配比限制',rules:{useHotCold:false}},
  {name:'取消重邻号限制',rules:{useMarkov:false}},
  {name:'取消后区形态限制',rules:{useBackParity:false,useBackSpan:false,excludeLatestBack:false}},
  {name:'前区和值放宽至70—110',rules:{sumMin:70,sumMax:110}},
  {name:'前区和值收紧至80—100',rules:{sumMin:80,sumMax:100}},
  {name:'前区跨度放宽至18—32',rules:{spanMin:18,spanMax:32}},
  {name:'AC范围放宽至3—6',rules:{acMin:3,acMax:6}},
  {name:'冷热上限放宽',rules:{hotMax:4,warmMax:4,coldMax:3}},
  {name:'重邻号码放宽至0—4',rules:{inheritedMin:0,inheritedMax:4}},
  {name:'后区跨度放宽至2—8',rules:{backSpanMin:2,backSpanMax:8}}
];
const seeds=[329521,74561,912731];
const won=(ticket,actual)=>{
  const f=ticket.front.filter(n=>actual.front.includes(n)).length;
  const b=ticket.back.filter(n=>actual.back.includes(n)).length;
  return f>=3 || (f>=2 && b>=1) || b===2;
};
function generateFive(profile,rules,rng) {
  const list=[],seen=new Set();
  const key=t=>`${t.front.join(',')}|${t.back.join(',')}`;
  for(let i=0;i<5;i++){
    let ticket;
    if(rules===null){
      do{ticket=generateUniformDraw(rng)}while(seen.has(key(ticket)));
    }else{
      ticket=generateOptimalDraw(list,{profile,rules,rng});
      if(!ticket) ticket=generateOptimalDraw(list,{profile,rng,rules:{...rules,distinctBatchBack:false,maxFrontOverlap:3}});
      if(!ticket){for(let retry=0;retry<12;retry++){const x=generateOptimalDraw([],{profile,rng,rules:{...rules,distinctBatchBack:false}});if(x&&!seen.has(key(x))){ticket=x;break}}}
    }
    if(!ticket || seen.has(key(ticket)))return null;
    seen.add(key(ticket));list.push(ticket);
  }
  return list;
}
function scorePeriod(draws,index,rules,seed){
  const profile=buildHistoricalProfile(draws.slice(index-100,index).reverse());
  const rng=seededRandom((seed^Number(draws[index].issue))>>>0);
  const tickets=generateFive(profile,rules,rng);
  return tickets===null?null:(tickets.some(x=>won(x,draws[index]))?1:0);
}
self.onmessage=event=>{
 try{
  const {type,history,boundary,candidate,round=1}=event.data;
  if(!Number.isInteger(round)||round<1||round>10000)throw Error('验证轮次错误');
  const draws=normalizeBacktestHistory(history);
  if(type==='validate'){
    const start=draws.findIndex(x=>x.issue===boundary)+1;
    if(start<101 || draws.length-start<300)throw Error('未找到完整的300期验证数据');
    const stats={candidate:0,original:0,random:0},sumDiff={original:0,random:0};let failed=0;
    for(let i=start;i<start+300;i++){
      let vals={candidate:0,original:0,random:0};
      for(const seed of seeds){
        for(const [key,rules] of [['candidate',candidate.rules],['original',{}],['random',null]]){
          const value=scorePeriod(draws,i,rules,seed);
          if(value===null){failed++;continue} vals[key]+=value/seeds.length;
        }
      }
      for(const k of Object.keys(stats))stats[k]+=vals[k];
      sumDiff.original+=vals.candidate-vals.original;sumDiff.random+=vals.candidate-vals.random;
      if((i-start)%20===0)postMessage({type:'progress',message:`正在验证 ${i-start+1}/300 期`});
    }
    // 各轮分配递减的显著性预算，两项比较使用 Bonferroni 校正的单侧 Hoeffding 界，按开奖期计样本。
    const alpha=0.05/(round*(round+1));
    const margin=Math.sqrt(2*Math.log(2/alpha)/300);
    const originalDiff=sumDiff.original/300,randomDiff=sumDiff.random/300;
    const passed=failed===0 && originalDiff-margin>=0.02 && randomDiff-margin>=0.02;
    postMessage({type:'validated',result:{passed,stats,originalDiff,randomDiff,margin,failed,round,periods:300,first:draws[start].issue,last:draws[start+299].issue,seeds:seeds.length}});
  }else if(type==='train'){
    const end=draws.findIndex(x=>x.issue===boundary)+1;
    if(end<401)throw Error('训练数据不足');
    const start=Math.max(100,end-1200),scores=[];
    for(let j=0;j<variants.length;j++){
      const v=variants[j];let win=0,failed=0;
      for(let i=start;i<end;i++){
        const val=scorePeriod(draws,i,v.rules,329521);
        if(val===null)failed++;else win+=val;
        if((i-start)%100===0)postMessage({type:'progress',message:`调整候选 ${j+1}/${variants.length}，已计算 ${i-start+1}/${end-start} 期`});
      }
      scores.push({name:v.name,rules:v.rules,win,failed});
    }
    scores.sort((a,b)=>(a.failed-b.failed)||(b.win-a.win)||a.name.localeCompare(b.name));
    postMessage({type:'trained',candidate:scores[0],first:draws[start].issue,last:draws[end-1].issue,periods:end-start,scores});
  }else throw Error('未知任务');
 }catch(error){postMessage({type:'error',message:error.message||'回测失败'});}
};
