const fs=require('fs'),vm=require('vm'),assert=require('assert');
(async()=>{
 const elements={};
 for(const id of ['tuning-status','tuning-detail','tuning-check','tuning-mode','tuning-reset','tuning-badge'])elements[id]={textContent:'',value:'',disabled:false,events:{},addEventListener(type,fn){this.events[type]=fn}};
 const storage=new Map(); const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
 const history=Array.from({length:401},(_,i)=>({issue:String(26047+i)}));let available=history.slice(0,101),validations=0;
 const result={passed:true,round:1,periods:300,failed:0,originalDiff:.3,randomDiff:.3,first:history[101].issue,last:history[400].issue,stats:{candidate:270,original:180,random:170}};
 class Worker{constructor(){this.onmessage=null;this.onerror=null}terminate(){}postMessage(msg){if(msg.type==='validate'){validations++;this.onmessage({data:{type:'validated',result}})}}}
 const window={addEventListener(){},getOfficialDrawHistory:async()=>available};
 const context={window,document:{getElementById:id=>elements[id]},localStorage,Worker,structuredClone,Set,Math,JSON,Number,console,normalizeBacktestHistory:x=>x,resolveRules:x=>x,renderHeroGeneration(){},renderBatchFive(){},getHeroGenCount:()=>1,getBatchGenCount:()=>5};
 vm.createContext(context);vm.runInContext(fs.readFileSync('自动验证.js','utf8'),context);
 await window.autoTuner.check();assert.equal(validations,0);assert.equal(JSON.stringify(window.getValidatedRules()),'{}');assert.match(elements['tuning-status'].textContent,/0\/300/);
 available=history;await window.autoTuner.check();assert.equal(validations,1);assert.equal(window.getValidatedRules().useAntiCollide,false);assert.equal(JSON.parse(storage.get('dlt_forward_validation_v1')).active.proof.passed,true);
 elements['tuning-reset'].events.click();assert.equal(JSON.stringify(window.getValidatedRules()),'{}');assert.equal(elements['tuning-mode'].value,'original');
 console.log('未满300期不验证，通过后应用，切回原始方法与进度保存均检查通过');
})().catch(e=>{console.error(e);process.exitCode=1});
