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
