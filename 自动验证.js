/* 按时间冻结候选方案，验证期结束后才作一次决策。 */
(() => {
  const KEY='dlt_forward_validation_v1';
  const VERSION=1;
  const initial={version:VERSION, round:1, boundary:'26147',candidate:{name:'取消前区最大号不小于30的限制',rules:{useAntiCollide:false}},training:{first:'08008',last:'26147',periods:2865,wins:885,originalWins:871},active:null,mode:'auto',phase:'pending',lastResult:null};
  let state,worker=null,busy=false;
  const status=document.getElementById('tuning-status');
  const detail=document.getElementById('tuning-detail');
  const check=document.getElementById('tuning-check');
  const mode=document.getElementById('tuning-mode');
  const validRuleNames=new Set(['useZone','useParity','usePrimes','useSum','useSpan','rejectTripleConsecutive','useTail','rejectTripleTail','useAc','useAntiCollide','useHotCold','useMarkov','useBackParity','useBackSpan','excludeLatestBack']);
  const numericRules=new Set(['sumMin','sumMax','spanMin','spanMax','acMin','acMax','hotMin','hotMax','warmMin','warmMax','coldMax','inheritedMin','inheritedMax','backSpanMin','backSpanMax']);
  function validCandidate(x){
    if(!x || typeof x.name!=='string' || !x.rules || Array.isArray(x.rules))return false;
    if(!Object.entries(x.rules).every(([k,v])=>(validRuleNames.has(k)&&typeof v==='boolean') || (numericRules.has(k)&&Number.isInteger(v)&&v>=0&&v<=200)))return false;
    try{resolveRules(x.rules);return true}catch(e){return false}
  }
  function validProof(p){
    if(!p || !Number.isInteger(p.round) || p.round<1 || p.round>10000)return false;
    const alpha=0.05/(p.round*(p.round+1));
    const threshold=Math.sqrt(2*Math.log(2/alpha)/300)+0.02;
    return p.passed===true && p.periods===300 && p.failed===0 && Number.isFinite(p.originalDiff) && Number.isFinite(p.randomDiff) && p.originalDiff>=threshold && p.randomDiff>=threshold;
  }
  function load(){try{let x=JSON.parse(localStorage.getItem(KEY)||'null');if(x?.version===VERSION&&/^\d{5}$/.test(x.boundary)&&validCandidate(x.candidate)&&(!x.active||(validCandidate(x.active)&&validProof(x.active.proof)))&&['pending','training','original-wait'].includes(x.phase)&&['auto','original'].includes(x.mode)){x.round=Number.isInteger(x.round)&&x.round>=1&&x.round<=10000?x.round:1;return x}}catch(e){}return structuredClone(initial)}
  function save(){localStorage.setItem(KEY,JSON.stringify(state))}
  state=load(); mode.value=state.mode;
  try { if(!localStorage.getItem(KEY)) save(); } catch(e) { status.textContent='浏览器无法保存验证计划，自动应用已停用。'; }
  window.getValidatedRules=()=> state.mode==='auto'&&state.active ? {...state.active.rules}:{};
  function show(message){status.textContent=message;mode.value=state.mode}
  function describe(){
    const selected=state.mode==='original'?'原始方法':state.active?`已验证方法（${state.active.name}）`:'原始方法（候选尚未完成验证）';
    const previous=state.lastResult?`上一轮${state.lastResult.passed?'通过':'未通过'}，验证期 ${state.lastResult.first}—${state.lastResult.last}，每期五注至少中奖一注的平均期数：候选 ${state.lastResult.stats.candidate.toFixed(1)}、原方法 ${state.lastResult.stats.original.toFixed(1)}、随机 ${state.lastResult.stats.random.toFixed(1)}（三次模拟取平均）。`:'';
    document.getElementById('tuning-badge').textContent=`当前方法：${state.mode==='auto'&&state.active ? state.active.name : '原始方法'}`;
    detail.textContent=`当前选号：${selected}。候选训练期 ${state.training?.first||'—'}—${state.training?.last||state.boundary}，共 ${state.training?.periods||0} 期。${previous} 每轮条件冻结后，须连续收集 300 期新开奖，再一次性验证。采用标准是同时比原方法及随机选号高出统计误差并至少高 2 个百分点，不足额生成视为失败。`;
  }
  function startWorker(message,callback){
    if(worker)worker.terminate();
    busy=true;check.disabled=true;
    worker=new Worker('自动验证-worker.js?v=1');
    worker.onmessage=event=>{
      const data=event.data;
      if(data.type==='progress'){show(data.message);return}
      worker.terminate();worker=null;busy=false;check.disabled=false;
      if(data.type==='error'){show(`回测失败：${data.message}。现有选号方法未改变，可稍后重试。`);return}
      try{callback(data)}catch(e){show(`保存失败：${e.message}。请检查浏览器存储。`)}
    };
    worker.onerror=()=>{worker.terminate();worker=null;busy=false;check.disabled=false;show('回测程序无法运行，现有选号方法未改变。')};
    worker.postMessage(message);
  }
  async function refresh(){
    if(busy)return;
    describe();
    try{
      const history=normalizeBacktestHistory(await window.getOfficialDrawHistory());
      const boundaryIndex=history.findIndex(d=>d.issue===state.boundary);
      if(boundaryIndex<100)throw Error('缺少训练截止期或之前的数据');
      const count=history.length-boundaryIndex-1;
      if(state.phase==='training'){
        show(`正在根据截至 ${state.boundary} 期的数据调整下一轮候选…`);
        startWorker({type:'train',history,boundary:state.boundary},data=>{
          if(data.type!=='trained')return;
          const next={...state,candidate:data.candidate,training:{first:data.first,last:data.last,periods:data.periods,wins:data.candidate.win},phase:data.candidate.name==='原始规则'?'original-wait':'pending'};
          localStorage.setItem(KEY,JSON.stringify(next));state=next;describe();refresh();
        });return;
      }
      if(count<300){show(`候选：${state.candidate.name}。训练截止第 ${state.boundary} 期，已收集 ${count}/300 期新开奖。未达验证期，继续使用当前方法。`);return}
      if(state.phase==='original-wait'){
        state.boundary=history[boundaryIndex+300].issue;state.phase='training';save();refresh();return;
      }
      show('正在独立验证候选、原方法和随机选号，请稍候…');
      startWorker({type:'validate',history,boundary:state.boundary,candidate:state.candidate,round:state.round},data=>{
        if(data.type!=='validated')return;
        const result=data.result;
        const next={...state,lastResult:result,active:result.passed?{...structuredClone(state.candidate),proof:result}:state.active,boundary:result.last,round:state.round+1,phase:'training'};
        localStorage.setItem(KEY,JSON.stringify(next));state=next;describe();
        show(result.passed?'验证通过，自动方案已更新。正在准备下一轮。':'验证未通过，继续使用当前方法。正在准备下一轮。');
        if(typeof renderHeroGeneration==='function')renderHeroGeneration(getHeroGenCount());
        if(typeof renderBatchFive==='function')renderBatchFive(getBatchGenCount());
        refresh();
      });
    }catch(e){show(`无法检查验证进度：${e.message}。当前方法未改变。`)}
  }
  mode.addEventListener('change',()=>{state.mode=mode.value;try{save();describe();renderHeroGeneration(getHeroGenCount());renderBatchFive(getBatchGenCount());refresh()}catch(e){show('切换失败：'+e.message)}});
  document.getElementById('tuning-reset').addEventListener('click',()=>{state.mode='original';mode.value='original';try{save();describe();renderHeroGeneration(getHeroGenCount());renderBatchFive(getBatchGenCount());show('已切换到原始方法，候选验证进度保留。')}catch(e){show('切换失败：'+e.message)}});
  check.addEventListener('click',refresh);
  window.autoTuner={check:refresh};
  window.addEventListener('DOMContentLoaded',refresh);
})();
