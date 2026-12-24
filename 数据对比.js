(() => {
  const $=id=>document.getElementById(id), presets=[{front:[1,8,15,24,33],back:[3,6,9,12]},{front:[5,12,19,27,34],back:[2,11]}];
  const names={prizes:'大乐透奖级汇总',jackpot:'完整号码开出过',front5:'前区中5个',front4:'前区中4个',front3:'前区中3个',back2:'后区中2个',last:'最新一期比对'};
  // 用现行七奖级规则统一复核历史号码，不追溯当期奖金。
  const prizeDefs=[
    {tier:1,label:'一等奖',rule:'5+2'},
    {tier:2,label:'二等奖',rule:'5+1'},
    {tier:3,label:'三等奖',rule:'5+0 / 4+2'},
    {tier:4,label:'四等奖',rule:'4+1'},
    {tier:5,label:'五等奖',rule:'4+0 / 3+2'},
    {tier:6,label:'六等奖',rule:'3+1 / 2+2'},
    {tier:7,label:'七等奖',rule:'3+0 / 2+1 / 1+2 / 0+2'}
  ];
  function getPrizeTier(f,b){
    if(f===5&&b===2)return 1;
    if(f===5&&b===1)return 2;
    if((f===5&&b===0)||(f===4&&b===2))return 3;
    if(f===4&&b===1)return 4;
    if((f===4&&b===0)||(f===3&&b===2))return 5;
    if((f===3&&b===1)||(f===2&&b===2))return 6;
    if((f===3&&b===0)||(f===2&&b===1)||(f===1&&b===2)||(f===0&&b===2))return 7;
    return 0;
  }
  let promise,initialized=false,timer,revision=0, nextId=1, activeId=null;
  const savedKey="lotto_compare_saved_numbers_v1";
  const validDraw=d=>d&&/^\d{5}$/.test(String(d.issue))&&Array.isArray(d.front)&&d.front.length===5&&new Set(d.front).size===5&&d.front.every(n=>Number.isInteger(n)&&n>=1&&n<=35)&&Array.isArray(d.back)&&d.back.length===2&&new Set(d.back).size===2&&d.back.every(n=>Number.isInteger(n)&&n>=1&&n<=12);
  const slots=(group,zone)=>[...$(`compare-${zone}-${group}`).querySelectorAll('input')];
  function makeSlot(g,zone,index){const x=document.createElement('input');x.type='text';x.inputMode='numeric';x.autocomplete='off';x.maxLength=2;x.className='number-slot'+(zone==='back'?' back':'');x.dataset.zone=zone;x.dataset.group=g;x.setAttribute('aria-label',`第${g}组${zone==='front'?'前区':'后区'}第${index+1}个号码`);return x}
  function setCount(g,zone,n){const target=$(`compare-${zone}-${g}`);while(slots(g,zone).length<n)target.insertBefore(makeSlot(g,zone,slots(g,zone).length),target.querySelector('button'));while(slots(g,zone).length>n)slots(g,zone).at(-1).remove();const min=zone==='front'?5:2,max=zone==='front'?35:12;$(`minus-${zone}-${g}`).disabled=n<=min;$(`plus-${zone}-${g}`).disabled=n>=max}
  function createGroup(g){const wrap=document.createElement('div');wrap.className='compare-group';wrap.dataset.groupId=g;wrap.innerHTML=`<div class="compare-group-title"><span class="group-heading">第${g}组</span><span class="compare-group-actions"><button type="button" data-remove="${g}">删除本组</button></span></div><div class="compare-input-groups"><div class="compare-zone"><div class="compare-zone-label"><span class="compare-dot red"></span><strong>前区</strong><span>01—35，至少5个</span></div><div class="number-slots" id="compare-front-${g}"><button type="button" id="plus-front-${g}" class="slot-tool" aria-label="第${g}组增加前区号码">+</button><button type="button" id="minus-front-${g}" class="slot-tool slot-remove" aria-label="第${g}组减少前区号码">−</button></div></div><div class="compare-zone"><div class="compare-zone-label"><span class="compare-dot blue"></span><strong>后区</strong><span>01—12，至少2个</span></div><div class="number-slots" id="compare-back-${g}"><button type="button" id="plus-back-${g}" class="slot-tool" aria-label="第${g}组增加后区号码">+</button><button type="button" id="minus-back-${g}" class="slot-tool slot-remove" aria-label="第${g}组减少后区号码">−</button></div></div></div>`;$('compare-groups').append(wrap);activeId=g;updateGroupTitles();for(const zone of ['front','back']){setCount(g,zone,zone==='front'?5:2);$(`plus-${zone}-${g}`).onclick=()=>{setCount(g,zone,slots(g,zone).length+1);slots(g,zone).at(-1).focus();schedule()};$(`minus-${zone}-${g}`).onclick=()=>{setCount(g,zone,slots(g,zone).length-1);schedule()}}}
  function loadData(){if(!promise)promise=fetch('大乐透官方全部历史.json').then(r=>{if(!r.ok)throw Error('历史数据读取失败，请检查网络后重试');return r.json()}).then(d=>{if(!Array.isArray(d)||!d.length||!d.every(validDraw))throw Error('历史数据格式不正确');return d}).catch(e=>{promise=null;if(location.protocol==='file:')throw Error('当前为本地文件直接打开，浏览器限制读取本地 JSON，请通过在线网址或本地服务器打开');throw e});return promise}
  // 历史与冷热、守号比对共用同一份按期号去重的记录。
  window.getOfficialDrawHistory=async()=>{
    const data=await loadData();
    const map=new Map(data.map(d=>[String(d.issue),d]));
    let supplemental=[]; try { supplemental=JSON.parse(localStorage.getItem("dlt_official_updates_v1")||"[]"); } catch(e) { throw new Error('官方更新记录无法读取'); }
    if(!Array.isArray(supplemental)||!supplemental.every(validDraw)) throw new Error('官方更新记录格式异常');
    for(const d of supplemental) if(!map.has(String(d.issue)))map.set(String(d.issue),d);
    return [...map.values()].sort((a,b)=>Number(a.issue)-Number(b.issue));
  };
  window.getDrawHistory=async()=>{
    const official=await window.getOfficialDrawHistory();
    const map=new Map(official.map(d=>[String(d.issue),d]));
    for(const d of currentDraws.filter(validDraw)) if(!map.has(String(d.issue)))map.set(String(d.issue),d);
    return [...map.values()].sort((a,b)=>Number(a.issue)-Number(b.issue));
  };
  function inputGroup(g){const f=slots(g,'front'),b=slots(g,'back'),all=[...f,...b];all.forEach(x=>x.classList.remove('invalid'));if(all.every(x=>!x.value))return {empty:true};if(all.some(x=>!x.value))return {incomplete:true};for(const group of [f,b]){let nums=group.map(x=>Number(x.value));if(new Set(nums).size!==nums.length){group.forEach(x=>{if(nums.filter(n=>n===Number(x.value)).length>1)x.classList.add('invalid')});return {error:`第${groupIds().indexOf(g)+1}组同一区号码不能重复。`}}if(group.some(x=>Number(x.value)<1||Number(x.value)>(x.dataset.zone==='front'?35:12)))return {error:`第${groupIds().indexOf(g)+1}组号码超出范围。`}}return {front:f.map(x=>Number(x.value)),back:b.map(x=>Number(x.value))}}
  function groupIds(){return [...$('compare-groups').children].map(x=>Number(x.dataset.groupId))}
  function updateGroupTitles(){const ids=groupIds();ids.forEach((id,i)=>{let w=document.querySelector(`[data-group-id="${id}"]`);w.querySelector('.group-heading').textContent=`第${i+1}组`;w.querySelector('[data-remove]').hidden=ids.length===1});$('compare-active-hint').textContent='全部号码存为一个名称，点击即可一起调出。仅保存在当前浏览器。'}
  function addGroup(){let g=nextId++;createGroup(g);return g}
  function fillGroup(g,entry){for(const zone of ['front','back']){const nums=entry[zone];setCount(g,zone,nums.length);slots(g,zone).forEach((x,i)=>x.value=String(nums[i]).padStart(2,'0'))}activeId=g;updateGroupTitles()}
  function loadSet(groups){$('compare-groups').replaceChildren();for(const group of groups){let id=addGroup();fillGroup(id,group)}activeId=groupIds()[0];updateGroupTitles();refresh()}
  $('check-one').onclick=()=>{
    if(Array.isArray(currentSelectionList)&&currentSelectionList.length>1){
      $('tab-btn-compare').click();
      loadSet(currentSelectionList.map(x=>({front:x.front,back:x.back})));
      if(typeof showToast==='function')showToast(`已将 ${currentSelectionList.length} 组号码导入守号比对`,'info');
      return;
    }
    if(!currentSelection)return;
    $('tab-btn-compare').click();
    const ids=groupIds();
    const target=ids.find(g=>inputGroup(g).empty) ?? addGroup();
    fillGroup(target,currentSelection);
    refresh();
    document.querySelector('[data-group-id="'+target+'"]').scrollIntoView({block:'nearest'});
  };
  const checkFiveBtn=$('check-five');
  if(checkFiveBtn){
    checkFiveBtn.onclick=()=>{
      if(!Array.isArray(fiveBatchList)||!fiveBatchList.length)return;
      $('tab-btn-compare').click();
      loadSet(fiveBatchList.map(x=>({front:x.front,back:x.back})));
      if(typeof showToast==='function')showToast(`已将 ${fiveBatchList.length} 注号码导入守号比对`,'info');
    };
  }
  function setPreset(){loadSet(presets)}
  function readSaved(){try{const v=JSON.parse(localStorage.getItem(savedKey)||'[]');return Array.isArray(v)?v:[]}catch(e){return []}}
  function validSavedGroup(g){return g&&Array.isArray(g.front)&&g.front.length>=5&&g.front.length<=35&&new Set(g.front).size===g.front.length&&g.front.every(n=>Number.isInteger(n)&&n>=1&&n<=35)&&Array.isArray(g.back)&&g.back.length>=2&&g.back.length<=12&&new Set(g.back).size===g.back.length&&g.back.every(n=>Number.isInteger(n)&&n>=1&&n<=12)}
  function renderSaved(){$('compare-saved-presets').replaceChildren();readSaved().forEach((v,i)=>{let groups=Array.isArray(v?.groups)?v.groups:(validSavedGroup(v)?[{front:v.front,back:v.back}]:[]);if(!v||typeof v.name!=='string'||!groups.length||!groups.every(validSavedGroup))return;const wrap=document.createElement('span');wrap.className='saved-preset';const load=document.createElement('button');load.type='button';load.textContent=v.name;load.title=`调出${groups.length}组号码`;load.onclick=()=>loadSet(groups);const del=document.createElement('button');del.type='button';del.className='saved-delete';del.textContent='×';del.setAttribute('aria-label',`删除常用号码 ${v.name}`);del.onclick=()=>{if(!confirm(`删除常用号码“${v.name}”？`))return;let list=readSaved();list.splice(i,1);try{localStorage.setItem(savedKey,JSON.stringify(list));renderSaved()}catch(e){alert('删除失败，浏览器可能不允许保存数据。')}};wrap.append(load,del);$('compare-saved-presets').append(wrap)})}
  function saveSet(){const groups=groupIds().map(inputGroup);const bad=groups.findIndex(x=>!x.front);if(bad!==-1){$('compare-input-message').textContent=groups[bad].error||`请先填完第${bad+1}组号码再保存。`;$('compare-input-message').classList.add('error');return}let name=prompt(`给这${groups.length}组号码起个名字：`);if(name===null)return;name=name.trim();if(!name){$('compare-input-message').textContent='名称不能为空，号码尚未保存。';return}if(name.length>30){$('compare-input-message').textContent='名称请控制在30个字以内。';return}const saved=readSaved();if(saved.some(x=>x.name===name)){ $('compare-input-message').textContent='已有相同名称，请换一个名字。';return}saved.push({name,groups});try{localStorage.setItem(savedKey,JSON.stringify(saved));renderSaved();$('compare-input-message').classList.remove('error');$('compare-input-message').textContent=`已将${groups.length}组号码保存为“${name}”。`}catch(e){$('compare-input-message').textContent='保存失败，浏览器可能不允许保存数据。'}}
  function schedule(){revision++;clearTimeout(timer);timer=setTimeout(refresh,180)}
  function card(id,issues,content){let a=document.createElement('article');a.className='compare-result-card';let h=document.createElement('h4');h.textContent=names[id];let n=document.createElement('strong');n.textContent=content||(issues.length?`${issues.length}期`:'无');a.append(h,n);if(issues.length){let d=document.createElement('details'),sum=document.createElement('summary'),p=document.createElement('p');sum.textContent='查看期号';p.textContent=issues.slice().reverse().join('、');d.append(sum,p);a.append(d)}return a}
  function prizeCard(tierMap){
    let total=0;
    const hitDefs=prizeDefs.filter(def=>{const c=(tierMap[def.tier]||[]).length;total+=c;return c>0});
    const a=document.createElement('article');
    a.className='compare-result-card compare-prize-card';
    const h=document.createElement('h4');
    h.textContent=names.prizes;
    const n=document.createElement('strong');
    n.textContent=total?`共中奖 ${total} 期`:'暂无中奖记录';
    a.append(h,n);
    if(hitDefs.length){
      const tags=document.createElement('div');
      tags.className='prize-tags';
      hitDefs.forEach(def=>{
        const span=document.createElement('span');
        span.className='prize-tag'+(def.tier<=4?' prize-tag-high':'');
        span.textContent=`${def.label} ${tierMap[def.tier].length}期`;
        tags.append(span);
      });
      a.append(tags);
      const d=document.createElement('details'),sum=document.createElement('summary');
      sum.textContent='查看各奖级明细';
      const list=document.createElement('div');
      list.className='prize-detail-list';
      prizeDefs.forEach(def=>{
        const arr=tierMap[def.tier]||[];
        const row=document.createElement('p');
        const extra=arr.length&&def.tier<=6?`（期号：${arr.slice().reverse().slice(0,20).join('、')}${arr.length>20?'…':''}）`:'';
        row.textContent=`${def.label}（${def.rule}）：${arr.length} 期${extra}`;
        list.append(row);
      });
      d.append(sum,list);
      a.append(d);
    }
    return a;
  }
  function exportSaved(){
    const saved=readSaved();
    if(!saved.length){
      if(typeof showToast==='function')showToast('还没有已保存的守号可导出','info');
      else $('compare-input-message').textContent='还没有已保存的守号可导出。';
      return;
    }
    const payload=JSON.stringify({version:1,exportedAt:new Date().toISOString(),saved},null,2);
    const blob=new Blob([payload],{type:'application/json;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;
    a.download=`大乐透守号备份-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    if(typeof showToast==='function')showToast(`已导出 ${saved.length} 组常用号码备份`,'success');
  }
  function importSavedFile(file){
    if(!file)return;
    const reader=new FileReader();
    reader.onload=()=>{
      try{
        const raw=JSON.parse(String(reader.result||''));
        const list=Array.isArray(raw)?raw:(Array.isArray(raw?.saved)?raw.saved:null);
        if(!list)throw Error('文件格式不正确');
        const existing=readSaved();
        const existingNames=new Set(existing.map(x=>x.name));
        let added=0;
        for(const item of list){
          if(!item||typeof item.name!=='string')continue;
          const name=item.name.trim().slice(0,30);
          const groups=Array.isArray(item.groups)?item.groups:(validSavedGroup(item)?[{front:item.front,back:item.back}]:[]);
          if(!name||!groups.length||!groups.every(validSavedGroup))continue;
          if(existingNames.has(name))continue;
          existing.push({name,groups:groups.map(g=>({front:[...g.front].sort((a,b)=>a-b),back:[...g.back].sort((a,b)=>a-b)}))});
          existingNames.add(name);
          added++;
        }
        if(!added){
          if(typeof showToast==='function')showToast('没有新增可导入的守号（可能已存在同名项或格式不符）','info');
          return;
        }
        localStorage.setItem(savedKey,JSON.stringify(existing));
        renderSaved();
        if(typeof showToast==='function')showToast(`成功导入 ${added} 组常用号码！`,'success');
      }catch(e){
        if(typeof showToast==='function')showToast('导入失败：'+(e.message||'JSON 格式错误'),'error');
      }
    };
    reader.readAsText(file,'utf-8');
  }
  async function refresh(){const run=++revision,sel=[...document.querySelectorAll('[data-metric]:checked')].map(x=>x.dataset.metric),ids=groupIds(),groups=ids.map(inputGroup),status=$('compare-status'),result=$('compare-results'),hint=$('compare-input-message');hint.classList.remove('error');hint.textContent='每格输入两位数字后自动跳到下一格，例如 01、09、12。点 + 增加号码格。';let problem=groups.find(g=>g.error);if(problem){hint.classList.add('error');hint.textContent=problem.error}if(!sel.length){result.replaceChildren();status.textContent='请至少勾选一项对比内容。';return}if(!groups.some(g=>g.front)){result.replaceChildren();status.textContent=problem?'请先修正号码。':'填好号码后，结果会自动显示。';return}status.textContent='正在比对，请稍候…';try{const all=await window.getDrawHistory();if(run!==revision)return;const last=all[all.length-1];result.replaceChildren();groups.forEach((g,i)=>{let section=document.createElement('section');section.className='compare-result-group';let h=document.createElement('h4');h.textContent=`第${i+1}组`;section.append(h);if(!g.front){let p=document.createElement('p');p.className='compare-substatus';p.textContent=g.error|| (g.incomplete?'请填完这组号码。':'暂未填写号码。');section.append(p);result.append(section);return}let found={jackpot:[],front5:[],front4:[],front3:[],back2:[],last:[]};let prizeTiers={1:[],2:[],3:[],4:[],5:[],6:[],7:[],8:[],9:[]};for(const d of all){let f=d.front.filter(n=>g.front.includes(n)).length,b=d.back.filter(n=>g.back.includes(n)).length;if(f===5&&b===2)found.jackpot.push(d.issue);if(f===5)found.front5.push(d.issue);if(f===4)found.front4.push(d.issue);if(f===3)found.front3.push(d.issue);if(b===2)found.back2.push(d.issue);let tier=getPrizeTier(f,b);if(tier)prizeTiers[tier].push(d.issue)}let grid=document.createElement('div');grid.className='compare-result-grid';let msg=`前区${last.front.filter(n=>g.front.includes(n)).length}个 / 后区${last.back.filter(n=>g.back.includes(n)).length}个`;sel.forEach(id=>grid.append(id==='prizes'?prizeCard(prizeTiers):card(id,found[id],id==='last'?msg:null)));section.append(grid);result.append(section)});status.textContent=`已比对 ${all.length} 期：${all[0].issue}—${last.issue}期`;$('compare-dataset-status').textContent=`历史数据 · 更新至 ${last.issue} 期`}catch(e){if(run!==revision)return;result.replaceChildren();status.textContent=e.message||'比对失败，请重试。'}}
  window.refreshDataComparison=refresh;
  window.initDataComparison=()=>{if(!initialized){initialized=true;loadData().then(d=>{$('compare-dataset-status').textContent=`历史数据 · 已加载 ${d.length} 期`}).catch(e=>{$('compare-dataset-status').textContent=e.message})}refresh()};
  addGroup();renderSaved();$('compare-preset-own').onclick=setPreset;
  $('compare-save-set').onclick=saveSet;
  if($('compare-export-saved'))$('compare-export-saved').onclick=exportSaved;
  if($('compare-import-saved'))$('compare-import-saved').onclick=()=>$('compare-import-file').click();
  if($('compare-import-file'))$('compare-import-file').onchange=e=>{importSavedFile(e.target.files?.[0]);e.target.value=''};
  $('compare-add-group').onclick=()=>{let g=addGroup();slots(g,'front')[0].focus();schedule()};
  $('compare-clear').onclick=()=>{$('compare-groups').replaceChildren();let g=addGroup();schedule();slots(g,'front')[0].focus()};
  $('compare-groups').addEventListener('focusin',e=>{if(e.target.dataset.group){activeId=Number(e.target.dataset.group);updateGroupTitles()}});
  $('compare-groups').addEventListener('click',e=>{let remove=e.target.closest('[data-remove]');if(remove){let id=Number(remove.dataset.remove);document.querySelector(`[data-group-id="${id}"]`).remove();let ids=groupIds();if(!ids.length)addGroup();else if(activeId===id)activeId=ids[0];updateGroupTitles();schedule()}});
  document.querySelectorAll('[data-metric]').forEach(x=>x.addEventListener('change',refresh));
  $('compare-groups').addEventListener('input',e=>{let el=e.target;if(!el.matches('input'))return;let max=el.dataset.zone==='front'?35:12,s=el.value.replace(/\D/g,'').slice(0,2);if(s.length===2&&(Number(s)<1||Number(s)>max)){el.value=s[0];el.classList.add('invalid');$('compare-input-message').textContent=`${el.dataset.zone==='front'?'前区限01—35':'后区限01—12'}，请重新输入。`;schedule();return}el.value=s;el.classList.remove('invalid');if(s.length===2){let g=Number(el.dataset.group),list=[...slots(g,'front'),...slots(g,'back')],i=list.indexOf(el);if(i<list.length-1)list[i+1].focus()}schedule()});
  $('compare-groups').addEventListener('keydown',e=>{if(e.key==='Backspace'&&!e.target.value){let g=Number(e.target.dataset.group),list=[...slots(g,'front'),...slots(g,'back')],i=list.indexOf(e.target);if(i>0)list[i-1].focus()}});
})();
