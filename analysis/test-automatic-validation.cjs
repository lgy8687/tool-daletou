const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const messages = [];
const context = { console, Math, JSON, Set, Map, Array, Date, Number, String, Object, Infinity, postMessage: m => { if(m.type !== 'progress') messages.push(m); } };
context.self=context;
vm.createContext(context);
context.importScripts=()=>vm.runInContext(fs.readFileSync('函数代码.js','utf8'),context);
vm.runInContext(fs.readFileSync('自动验证-worker.js','utf8'),context);
const archive=JSON.parse(fs.readFileSync('大乐透官方全部历史.json','utf8'));
const normalized=vm.runInContext('normalizeBacktestHistory',context)(archive);
const boundary=normalized[200].issue;
const input={type:'validate',history:normalized,boundary,candidate:{name:'test',rules:{useAntiCollide:false}}};
// 给检验器注入可控得分，确认冻结期数、通过/失败与生成异常处理。
vm.runInContext('scorePeriod = (d,i,r,s) => r && r.useAntiCollide === false ? 1 : 0',context);
context.onmessage({data:input});
let result=messages.pop();assert.equal(result.type,'validated');assert.equal(result.result.passed,true);assert.equal(result.result.periods,300);assert.equal(result.result.first,normalized[201].issue);assert.equal(result.result.last,normalized[500].issue);
vm.runInContext('scorePeriod = () => 1',context);
context.onmessage({data:input});result=messages.pop();assert.equal(result.result.passed,false);
vm.runInContext('scorePeriod = (d,i,r,s) => r && r.useAntiCollide === false ? null : 0',context);
context.onmessage({data:input});result=messages.pop();assert.equal(result.result.passed,false);assert.ok(result.result.failed>0);
context.onmessage({data:{...input,history:normalized.slice(0,500)}});result=messages.pop();assert.equal(result.type,'error');
// 调参只能读取截止期及以前的开奖，候选输出冻结在该期。
vm.runInContext('scorePeriod = (d,i,r,s) => { if (i >= 501) throw Error("读取了未来期数"); return r && r.useAntiCollide === false ? 1 : 0; }',context);
context.onmessage({data:{type:'train',history:normalized,boundary:normalized[500].issue,round:1}});
result=messages.pop();assert.equal(result.type,'trained');assert.equal(result.last,normalized[500].issue);assert.equal(result.candidate.rules.useAntiCollide,false);
console.log('通过、未通过、生成失败、数据不足、冻结300期及调参无未来数据均检查通过');
