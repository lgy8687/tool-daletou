const period = document.getElementById('period');
document.getElementById('go-history').onclick = () => document.getElementById('tab-btn-trends').click();
period.onchange = () => renderOverview(currentDraws);

function renderOverview(history) {
  document.getElementById('draw-date').textContent = history[0]?.date || '';
  const balls = document.getElementById('latest-anchor-balls');
  document.getElementById('recent').replaceChildren(...Array.from(balls.children, b => b.cloneNode(true)));
  const points = history.slice(0, Number(period.value)).reverse().map(d => ({
    issue: d.issue, sum: d.front.reduce((a,b) => a+b,0)
  }));
  const chart = document.getElementById('spark');
  if(points.length < 2) {
    chart.textContent = '暂无足够数据';
    return;
  }
  const values = points.map(p=>p.sum);
  const min = Math.floor(Math.min(...values)/10)*10;
  const max = Math.max(min+10, Math.ceil(Math.max(...values)/10)*10);
  const xy = points.map(({sum},i)=>[32+i*280/(points.length-1),8+72*(max-sum)/(max-min)]);
  const line = xy.map(p=>p.join(',')).join(' ');
  chart.innerHTML = `<svg viewBox="0 0 320 102" role="img" aria-label="前区和值，最低 ${Math.min(...values)}，最高 ${Math.max(...values)}">
    <defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#ff5840" stop-opacity=".22"/><stop offset="1" stop-color="#ff5840" stop-opacity=".01"/></linearGradient></defs>
    ${[0,1,2].map(i=>`<text x="0" y="${12+36*i}">${max-(max-min)*i/2}</text><path d="M32 ${8+36*i}h280" stroke="#e3e4e6" stroke-dasharray="3 3"/>`).join('')}
    <polygon fill="url(#fade)" points="32,80 ${line} 312,80"/>
    <polyline fill="none" stroke="#ef493a" stroke-width="2" stroke-linejoin="round" points="${line}"/>
    ${xy.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i===xy.length-1?4:2}" fill="#ec4032"/><rect x="${x-140/(xy.length-1)}" width="${280/(xy.length-1)}" height="86" fill="transparent"><title>第 ${points[i].issue} 期 · 和值 ${points[i].sum}</title></rect>`).join('')}
    <text x="32" y="100">${points[0].issue}</text><text x="316" text-anchor="end" y="100">${points.at(-1).issue}</text>
  </svg>`;
}


// 逐页读取官方数据，直到与内置历史衔接；完整核验后才写入浏览器。
document.getElementById('update-draws').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const updateStatus = document.getElementById('update-status');
  updateStatus.textContent = '正在查询官方开奖…';
  button.disabled = true;
  button.textContent = '正在检查…';
  try {
    let archiveResponse;
    try {
      archiveResponse = await fetch('大乐透官方全部历史.json');
    } catch (e) {
      if (location.protocol === 'file:') throw new Error('当前为本地文件直接打开，浏览器限制读取本地 JSON，请通过在线网址或本地服务器打开');
      throw e;
    }
    if (!archiveResponse.ok) throw new Error('历史数据读取失败');
    const archive = await archiveResponse.json();
    if (!Array.isArray(archive) || !archive.length) throw new Error('历史数据格式错误');
    const boundary = Math.max(...archive.map(d => Number(d.issue)));
    const currentHistory = await window.getDrawHistory();
    const known = new Set(currentHistory.map(d => String(d.issue)));
    const incoming = [];
    let linked = false;
    let previous = Infinity;
    for (let page = 1; page <= 100; page++) {
      const url = new URL('https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry');
      url.search = new URLSearchParams({gameNo:'85', provinceId:'0', pageSize:'100', isVerify:'1', pageNo:String(page)});
      const response = await fetch(url, {cache:'no-store', signal:AbortSignal.timeout(15000)});
      if (!response.ok) throw new Error('官网暂时无法访问');
      const payload = await response.json();
      const list = payload?.value?.list;
      if (!payload.success || !Array.isArray(list) || !list.length) throw new Error('官网数据为空或格式错误');
      for (const row of list) {
        const issue = String(row.lotteryDrawNum || '');
        const date = String(row.lotteryDrawTime || '');
        const nums = String(row.lotteryDrawResult || '').trim().split(/\s+/).map(Number);
        if (!/^\d{5}$/.test(issue) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || nums.length !== 7 || nums.slice(0,5).some(n=>!Number.isInteger(n)||n<1||n>35) || nums.slice(5).some(n=>!Number.isInteger(n)||n<1||n>12) || new Set(nums.slice(0,5)).size!==5 || new Set(nums.slice(5)).size!==2 || Number(issue)>=previous) throw new Error('官网数据异常，请稍后重试');
        previous = Number(issue);
        if (previous <= boundary) { linked = true; break; }
        incoming.push({issue,date,front:nums.slice(0,5).sort((a,b)=>a-b),back:nums.slice(5).sort((a,b)=>a-b)});
      }
      if (linked) break;
    }
    if (!linked) throw new Error('未能与已有历史数据衔接');
    const added = incoming.filter(d=>!known.has(d.issue)).length;
    const previousSaved = JSON.parse(localStorage.getItem('dlt_official_updates_v1') || '[]');
    if (!Array.isArray(previousSaved)) throw new Error('本机更新记录格式异常');
    const merged = new Map(previousSaved.map(d=>[String(d.issue),d]));
    incoming.forEach(d=>merged.set(d.issue,d));
    localStorage.setItem('dlt_official_updates_v1', JSON.stringify([...merged.values()]));
    const recent = [...new Map([...currentHistory,...incoming].map(d=>[String(d.issue),d])).values()].sort((a,b)=>Number(b.issue)-Number(a.issue)).slice(0,100);
    saveDraws(recent);
    await loadTrendHistory('100');
    await window.refreshDataComparison();
    const latest = recent[0].issue;
    updateStatus.textContent = added ? `更新成功，补充 ${added} 期，最新第 ${latest} 期` : `已经是最新，当前第 ${latest} 期`;
    showToast(updateStatus.textContent);
  } catch (error) {
    updateStatus.textContent = `更新失败：${error.message}，请稍后重试`;
    showToast(updateStatus.textContent, 'error');
  } finally {
    button.disabled = false;
    button.textContent = '检查更新';
  }
});
