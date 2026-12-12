/* AMA OS management dashboard (12 Dec 2026, Mark: "build this entire system and component in the OS so its native to the OS").
   Started from the hub's dashboard (#mgmt) so every section, number and tap-through is kept; it is AMA OS's own file from here on.
   Numbers come from AMA OS (kind 'mgmt' and friends through window.AMAOS_HUBACT). Drawn inside its own shadow root so AMA OS's page
   styles and these never clash. Opened by AMA OS's Management dashboard screen: window.AMA_MGMT_NATIVE(element). */
(function(){
var MGCSS = "\n.hb-label{display:flex;align-items:center;gap:10px;margin:22px 0 10px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--mute);font-weight:700}\n\n.hb-label:after{content:\"\";flex:1;height:1px;background:var(--line)}\n\n.hb-label .hb-mini{order:3;letter-spacing:0;text-transform:none;font-weight:500;color:var(--dim)}\n\n.hb-btn{appearance:none;border:1px solid var(--line2);background:var(--panel2);color:var(--ink);border-radius:999px;padding:6px 12px;font:600 12px Inter,-apple-system,Helvetica,Arial,sans-serif;cursor:pointer}\n\n.hb-btn:hover{border-color:var(--gold)}\n\n.hb-stat .k{font-size:11.5px;color:var(--mute);font-weight:600}\n\n.hb-stat .v{font-size:30px;font-weight:800;color:#15241b;margin-top:6px;font-variant-numeric:tabular-nums;line-height:1.05}\n\n.hb-stat .c{font-size:11.5px;color:var(--dim);margin-top:4px;line-height:1.35}\n\n.hb-stat.na .v{color:var(--dim)}\n\n.hb-card{background:var(--panel);border:1px solid var(--line);border-radius:16px;overflow:hidden}\n\n.hb-table{width:100%;border-collapse:collapse;font-size:13.5px}\n\n.hb-table th{text-align:right;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--dim);font-weight:700;padding:11px 12px;border-bottom:1px solid var(--line)}\n\n.hb-table th:first-child,.hb-table td:first-child{text-align:left}\n\n.hb-table td{text-align:right;padding:11px 12px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}\n\n.hb-table tr:last-child td{border-bottom:0}\n\n.hb-table tfoot td{font-weight:800;color:#15241b;background:rgba(255,210,0,.10)}\n\n.hb-table td.big{font-weight:800;color:#15241b;font-size:15px}\n\n.hb-table td .asof{display:block;font-size:10.5px;color:var(--dim);font-weight:500}\n\n.hb-note{font-size:12px;color:var(--dim);margin:8px 2px 0;line-height:1.5}\n\n.hb-chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}\n\n.hb-chip{appearance:none;border:1px solid var(--line2);background:transparent;color:var(--mute);border-radius:999px;padding:6px 11px;font:600 12px Inter,-apple-system,Helvetica,Arial,sans-serif;cursor:pointer}\n\n.hb-chip[aria-pressed=true]{background:var(--gold);border-color:var(--gold);color:#f3f5f4}\n\n.hb-trial .t{color:var(--mute);font-variant-numeric:tabular-nums}\n\n.hb-empty{padding:18px 14px;color:var(--dim);font-size:13px}\n\n.hb-list > a,.hb-list > div.hb-item{display:flex;align-items:center;gap:12px;padding:13px 14px;border-bottom:1px solid var(--line);text-decoration:none}\n\n.hb-list > :last-child{border-bottom:0}\n\n.hb-list > a:hover,.hb-sys:hover{background:rgba(255,210,0,.10)}\n\n.hb-bad{color:#c0392b}\n\n.hb-fu-meta{font-size:12.5px;color:var(--mute);margin-top:4px;line-height:1.45}\n\n.hb-fu-meta a{color:var(--gold);text-decoration:none;font-weight:700}\n.hb-table .hide-s{display:none}\n\n.hb-mg-top{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 6px}\n\n.hb-mg-top .hb-chips{margin:0}\n\n.hb-mg-top .hb-mini{font-size:12px;color:var(--dim);margin-left:auto}\n\n.hb-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}\n\n.hb-kpi{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 12px 11px;min-height:88px}\n\n.hb-kpi .k{font-size:11.5px;color:var(--mute);font-weight:600}\n\n.hb-kpi .v{font-size:26px;font-weight:800;color:#15241b;margin-top:5px;font-variant-numeric:tabular-nums;line-height:1.05}\n\n.hb-kpi .c{font-size:11.5px;color:var(--dim);margin-top:4px;line-height:1.35}\n\n.hb-kpi .up{color:#1B7A3D}\n.hb-kpi .down{color:#c0392b}\n\n.hb-kpi.gold{border-color:rgba(255,210,0,.45)}\n\n.hb-funnel{padding:14px 14px 6px}\n\n.hb-fn{display:grid;grid-template-columns:130px 1fr 92px;align-items:center;gap:10px;margin:0 0 9px;font-size:13px}\n\n.hb-fn .bar{height:22px;background:var(--panel2);border-radius:6px;overflow:hidden}\n\n.hb-fn .bar i{display:block;height:100%;background:var(--green);border-radius:6px}\n\n.hb-fn.last .bar i{background:var(--gold)}\n\n.hb-fn .n{text-align:right;font-variant-numeric:tabular-nums;color:var(--mute)}\n\n.hb-fn .n b{color:#15241b;font-size:14px;margin-right:4px}\n\n.hb-mg-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}\n\n.hb-list{padding:6px 14px 10px}\n\n.hb-list h4{margin:8px 0 8px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--mute)}\n\n.hb-li{display:grid;grid-template-columns:1fr 46px;gap:8px;align-items:center;font-size:12.5px;margin:0 0 7px}\n\n.hb-li .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n\n.hb-li .b{grid-column:1/-1;height:4px;background:var(--panel2);border-radius:3px;margin-top:-3px}\n\n.hb-li .b i{display:block;height:100%;background:var(--green);border-radius:3px}\n\n.hb-li .n{text-align:right;font-variant-numeric:tabular-nums;color:var(--ink);font-weight:700}\n\n.hb-chart{padding:12px 12px 6px}\n\n.hb-chart svg{display:block;width:100%;height:auto}\n\n.hb-legend{display:flex;flex-wrap:wrap;gap:12px;font-size:11.5px;color:var(--mute);padding:0 14px 12px}\n\n.hb-legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}\n\n.hb-table td{color:var(--ink)}\n.hb-table td.good{color:#1B7A3D}\n.hb-table td.bad{color:#c0392b}\n\n.hb-def{font-size:12px;color:var(--dim);line-height:1.55;margin:10px 2px 0}\n\n.hb-def b{color:var(--mute)}\n\n.hb-fnote{font-size:12px;color:var(--dim);margin:-6px 0 9px 140px}\n.hb-kpis{grid-template-columns:repeat(2,1fr)}\n.hb-fn{grid-template-columns:96px 1fr 80px}\n.hb-fnote{margin-left:106px}\n.hb-mg-grid{grid-template-columns:1fr}\n\n.cxT .n{font-size:28px;font-weight:800;line-height:1}\n\n.cxT .n.hot{color:#8a6d00}\n#apWrap .hb-empty{color:#566a5e}\n\n.st-t .n{font-size:28px;font-weight:800;line-height:1}\n\n.st-t .n.hot{color:#8a6d00}\n.ps-line .n{flex:1}\n.ps-line .n small{display:block;color:#566a5e}\n\n#pfSheet .sh-h .t{flex:1;min-width:0}\n\n.pf-sh .n{background:#ffd200;color:#111;border-radius:999px;padding:1px 8px;font-size:12px}\n\n.pf-subr .t{flex:1;font-size:13.5px}\n.kj-chip.b{background:#e0ecfb;color:#1d4f91}\n@media (max-width:760px){.hb-table .hide-s{display:none}}\n@media (max-width:760px){.hb-kpis{grid-template-columns:repeat(2,1fr)}.hb-fn{grid-template-columns:96px 1fr 80px}.hb-fnote{margin-left:106px}.hb-mg-grid{grid-template-columns:1fr}}\n:host{display:block} *{box-sizing:border-box} button,select{font:inherit} table{border-collapse:collapse}", ROOT = null;
function $(i){ return (ROOT && ROOT.getElementById(i)) || document.getElementById(i); }
function esc(t){ return String(t == null ? '' : t).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function user(){ return window.AMA_HUB_USER || (window.AMAOS_ME ? window.AMAOS_ME() : {}); }
/* 12 Dec 2026 (Mark: "it still glitched"): each part is drawn at once from the copy saved on this device, then redrawn only if the
   latest answer is different, so the page appears complete instead of "Loading..." boxes popping in. Refresh always asks fresh. */
function mgPost(b){
  var key = 'mgc:' + String((user() || {}).name || '') + ':' + JSON.stringify(b), cached = null, fns = [], errs = [], last = '';
  if (!b.fresh) { try { var c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && c.at && Date.now() - c.at < 7 * 864e5 && c.j && c.j.ok) cached = c.j; } catch (e) { } }
  var run = function(j){ var t = JSON.stringify(j); if (t === last) return; last = t; fns.forEach(function(f){ try { f(j); } catch (e) { console.warn(e); } }); };
  var live = window.AMA_HUB_POST(b);
  var th = { then: function(f, r){ if (f) fns.push(f); if (r) errs.push(r); if (cached && fns.length === 1) setTimeout(function(){ run(cached); }, 0); return th; }, catch: function(r){ errs.push(r); return th; } };
  live.then(function(j){ if (j && j.ok) { try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), j: j })); } catch (e) { } } if (cached && (!j || !j.ok)) return; run(j); })
    .catch(function(e){ if (!cached) errs.forEach(function(r){ try { r(e); } catch (x) { } }); });
  return th;
}
try {
/* ---------- Management dashboard (#mgmt) - Mark, Sarah and Hakan only (the server checks too) ---------- */
var mg=null, mgP='30', mgT='All schools', mgMonths={}, mgMonthNote='';
function mgViewer(){return ['mark','sarah','hakan','ridvan','busra','laurie','phu', 'tate'].indexOf(String(user().name||'').toLowerCase().split(' ')[0])>-1;}
function mgN(v,suf){return v===null||v===undefined||v===''?'&ndash;':esc(String(v))+(suf||'');}
function mgMoney(v){return v===null||v===undefined?'&ndash;':'$'+Math.round(v).toLocaleString('en-AU');}
function mgDelta(cur,prev,lowGood,money){
  if(cur===null||prev===null||cur===undefined||prev===undefined)return '';
  var d=Math.round((cur-prev)*10)/10; if(!d)return '<span>same as previous</span>';
  var good=lowGood?d<0:d>0, txt=(d>0?'+':'&minus;')+(money?mgMoney(Math.abs(d)):Math.abs(d));
  return '<span class="'+(good?'up':'down')+'">'+(d>0?'&#9650; ':'&#9660; ')+txt+'</span> vs previous';
}
function mgKpi(k,v,c,gold){return '<div class="hb-kpi'+(gold?' gold':'')+'"><div class="k">'+k+'</div><div class="v">'+v+'</div><div class="c">'+(c||'')+'</div></div>';}
function mgList(title,arr,max,suf){
  arr=(arr||[]).slice(0,max||8); if(!arr.length)return '<div class="hb-list"><h4>'+esc(title)+'</h4><div class="hb-note" style="margin:0 0 8px">Nothing recorded in this period.</div></div>';
  var top=Math.max.apply(null,arr.map(function(x){return x.n||0;}))||1;
  return '<div class="hb-list"><h4>'+esc(title)+'</h4>'+arr.map(function(x){return '<div class="hb-li"><span class="t" title="'+esc(x.k)+'">'+esc(x.k)+'</span><span class="n">'+esc(String(x.n))+(suf||'')+'</span><span class="b"><i style="width:'+Math.max(3,Math.round(100*x.n/top))+'%"></i></span></div>';}).join('')+'</div>';
}
function mgMins(m){m=Math.round(m);if(m<60)return m+' min';if(m<1440)return (Math.round(m/6)/10)+' hrs';return (Math.round(m/144)/10)+' days';}
function mgPct(v){return v===null||v===undefined?'&ndash;':v+'%';}
function mgChart(rows,series,opts){
  opts=opts||{}; var W=640,H=190,L=opts.money?50:34,R=8,T=10,B=26,n=rows.length; if(!n)return '';
  var max=0; rows.forEach(function(r){series.forEach(function(s){max=Math.max(max,Math.abs(r[s.k]||0));});}); max=max||1;
  var raw=max/4, mag=Math.pow(10,Math.floor(Math.log10(raw))), stp=[1,2,2.5,5,10].map(function(x){return x*mag;}).filter(function(x){return x>=raw;})[0]; max=stp*4;
  var cw=(W-L-R)/n, y=function(v){return T+(H-T-B)*(1-v/max);}, g='';
  for(var i=0;i<=4;i++){var v=max*i/4, yy=y(v); g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+yy+'" y2="'+yy+'" stroke="#e1e7e3" stroke-width="1"/><text x="'+(L-6)+'" y="'+(yy+3.5)+'" fill="#77897e" font-size="10" text-anchor="end">'+(opts.money?'$':'')+Math.round(v).toLocaleString('en-AU')+'</text>';}
  var bars=series.filter(function(s){return s.type==='bar';}), bw=Math.min(18,(cw-6)/Math.max(1,bars.length));
  rows.forEach(function(r,i){
    var x0=L+i*cw+(cw-bw*bars.length)/2;
    bars.forEach(function(s,j){var v=r[s.k]||0;g+='<rect x="'+(x0+j*bw)+'" y="'+y(v)+'" width="'+(bw-2)+'" height="'+(y(0)-y(v))+'" rx="2" fill="'+s.c+'"><title>'+esc(r.label)+': '+esc(s.name)+' '+(opts.money?'$':'')+v+'</title></rect>';});
    if(i%2===(n%2?0:1)||n<=8)g+='<text x="'+(L+i*cw+cw/2)+'" y="'+(H-8)+'" fill="#77897e" font-size="10" text-anchor="middle">'+esc(r.label)+'</text>';
  });
  series.filter(function(s){return s.type==='line';}).forEach(function(s){
    var pts=rows.map(function(r,i){return (L+i*cw+cw/2)+','+y(r[s.k]||0);}).join(' ');
    g+='<polyline points="'+pts+'" fill="none" stroke="'+s.c+'" stroke-width="2.2" stroke-linejoin="round"/>';
    rows.forEach(function(r,i){g+='<circle cx="'+(L+i*cw+cw/2)+'" cy="'+y(r[s.k]||0)+'" r="2.8" fill="'+s.c+'"><title>'+esc(r.label)+': '+esc(s.name)+' '+(r[s.k]||0)+'</title></circle>';});
  });
  return '<div class="hb-chart"><svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(opts.label||'chart')+'">'+g+'</svg></div><div class="hb-legend">'+series.map(function(s){return '<span><i style="background:'+s.c+'"></i>'+esc(s.name)+'</span>';}).join('')+'</div>';
}
/* 1 Nov 2026 (Mark): "This week's new systems" section at the top of the management dashboard. */
function mgExtra(){
  var b=$('hbMgBody'); if(!b||$('mgxBox'))return;
  var box=document.createElement('div'); box.id='mgxBox'; box.innerHTML='<div class="hb-label">This week’s new systems</div><div class="hb-empty">Loading...</div>';
  var top=b.querySelector('.hb-mg-top'); if(top&&top.nextSibling)b.insertBefore(box,top.nextSibling); else b.insertBefore(box,b.firstChild);
  /* 17 Nov (Mark): Christmas roster 2026 at a glance */
  (function(){ var xb=$('mgXmasBox'); if(xb)xb.remove(); xb=document.createElement('div'); xb.id='mgXmasBox'; xb.innerHTML='<div class="hb-label">Christmas roster 2026</div><div class="hb-empty">Loading...</div>'; if(box.parentNode)box.parentNode.insertBefore(xb,box.nextSibling);
    mgPost({kind:'xmashub'}).then(function(k){ if(!k||!k.ok){xb.remove();return;}
      var shifts=0, open=0; (k.days||[]).forEach(function(d){ if(d.closed)return; open++; d.s.forEach(function(s){shifts+=s[1].length;}); });
      var dp=k.deputy, h='<div class="hb-label">Christmas roster 2026 · 21 Dec – 10 Jan</div><div class="hb-kpis">';
      h+=mgKpi('Open days',open+' of '+k.days.length,'Closed 24–26, 28, 31 Dec and 1 Jan');
      h+=mgKpi('Shifts',String(shifts),'Across all five schools');
      h+=mgKpi('In Deputy',dp?(dp.published?dp.published+' published':dp.total+' loaded'):'&ndash;',dp?(dp.published?'of '+dp.total+' shifts':'Not published yet'):'');
      if(k.money){ var M=k.money; h+=mgKpi('Wage saving',mgMoney(M.saving),'vs 3 normal weeks ('+mgMoney(M.normal3)+' → '+mgMoney(M.roster)+'). Like for like '+esc(M.likeForLike),true); }
      h+='</div>';
      var acts=k.actions||[], dn=acts.filter(function(a){return a.s==='done';}).length;
      h+='<div class="hb-label" style="margin-top:14px">Actions · '+dn+' of '+acts.length+' done</div><div style="display:grid;gap:6px;margin:6px 0 14px">';
      acts.forEach(function(a){ var d=a.s==='done'; h+='<div style="display:flex;gap:10px;align-items:flex-start;padding:8px 10px;border:1px solid rgba(127,127,127,.25);border-radius:10px'+(d?';opacity:.75':'')+'"><span style="font-weight:700;color:'+(d?'#2e7d32':'#b26a00')+';min-width:18px">'+(d?'✓':'○')+'</span><div><div style="font-weight:600'+(d?';text-decoration:line-through':'')+'">'+esc(a.t)+'</div>'+(a.n?'<div style="font-size:12px;opacity:.75">'+esc(a.n)+'</div>':'')+'</div></div>'; });
      h+='</div><div class="hb-label">Day by day</div>';
      (k.days||[]).forEach(function(d){
        if(d.closed){ h+='<div style="padding:10px 12px;margin:6px 0;border-radius:10px;background:rgba(127,127,127,.08);opacity:.7"><b>'+esc(d.d)+'</b> &nbsp;<span style="font-size:13px">All schools closed · '+esc(d.closed)+'</span></div>'; return; }
        var n=0; d.s.forEach(function(s){n+=s[1].length;});
        h+='<details style="margin:6px 0;border:1px solid rgba(127,127,127,.25);border-radius:12px;padding:10px 12px"><summary style="cursor:pointer"><b style="font-size:16px">'+esc(d.d)+'</b> &nbsp;<span style="opacity:.7;font-size:13px">'+esc(d.s.map(function(s){return s[0];}).join(', '))+' · '+n+' shifts</span></summary><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin-top:10px">';
        d.s.forEach(function(s){ h+='<div><div style="color:#2e7d32;font-weight:700;letter-spacing:.06em;font-size:12px;text-transform:uppercase;margin-bottom:4px">'+esc(s[0])+'</div>';
          s[1].forEach(function(p){ h+='<div style="display:grid;grid-template-columns:90px 120px 1fr;gap:8px;padding:6px 0;border-top:1px solid rgba(127,127,127,.2);font-size:13px"><b>'+esc(p[0])+'</b><span>'+esc(p[1])+'</span><span style="opacity:.75">'+esc(p[2])+'</span></div>'; });
          h+='</div>'; });
        h+='</div></details>';
      });
      xb.innerHTML=h;
    }).catch(function(){xb.remove();});
  })();
  /* 9 Nov (Mark): holiday camp revenue and running costs in management reporting */
  (function(){ var cb=$('mgCampBox'); if(cb)cb.remove(); cb=document.createElement('div'); cb.id='mgCampBox'; cb.className=box.className; cb.innerHTML='<div class="hb-label">Holiday camp</div><div class="hb-empty">Loading...</div>'; box.parentNode.insertBefore(cb, box.nextSibling);
    mgPost({kind:'camphub'}).then(function(k){ if(!k||!k.ok){cb.remove();return;} var t=k.totals||{}, mo=k.money, f=function(n){return '$'+Math.round(n||0).toLocaleString();};
      var g='<div class="hb-label">Holiday camp (summer, Marrickville)'+(k.live?'':' · test mode')+'</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">';
      var tile=function(a,b){return '<div style="background:#f7f9f8;border:1px solid #e1e7e3;border-radius:10px;padding:8px 10px"><b style="display:block;font-size:18px;color:#15241b">'+a+'</b><span style="color:#566a5e;font-size:12px">'+b+'</span></div>';};
      g+=tile(t.places+' / '+t.capacity,'child-days booked'); if(mo){ g+=tile(f(mo.revenue),'revenue booked'); g+=tile(f(mo.paid),'paid so far'); g+=tile(f(mo.cost),'running costs (est.)'); g+=tile('<span style="color:'+(mo.profit>=0?'#1B7A3D':'#c0392b')+'">'+f(mo.profit)+'</span>','profit (est.)'); if(mo.refunded)g+=tile(f(mo.refunded),'refunded'); }
      g+='</div><p style="color:#566a5e;font-size:12px;margin:6px 0 0">Open Holiday Camp → Money for the day-by-day breakdown.</p>'; cb.innerHTML=g; }).catch(function(){cb.remove();}); })();
  mgPost({kind:'mgmtextra'}).then(function(j){
    if(!j||!j.ok){box.innerHTML='<div class="hb-label">This week’s new systems</div><div class="hb-empty">Could not load: '+esc(j&&j.error||'unknown')+'</div>';return;}
    var h='<div class="hb-label">Money waiting right now</div><div class="hb-kpis">';
    if(j.close)h+=mgKpi('Close the sale',mgN(j.close.families)+' families',(j.close.weekly!==null&&j.close.weekly!==undefined?'<b>$'+mgN(j.close.weekly)+' a week</b> in recommendations not yet joined. ':'')+mgN(j.close.due)+' due a call today.',true);
    if(j.absent)h+=mgKpi('Absentees',mgN(j.absent.families)+' families',mgN(j.absent.students)+' students not attending. '+mgN(j.absent.replied)+' replies to action.');
    if(j.newmem)h+=mgKpi('New members (first 90 days)',mgN(j.newmem.families)+' families',mgN(j.newmem.office)+' office calls due, '+mgN(j.newmem.concerns)+' concerns flagged.');
    if(j.holds)h+=mgKpi('Holds to action',mgN(j.holds.open),mgN(j.holds.starting)+' starting and '+mgN(j.holds.ending)+' ending in the next 7 days.');
    if(j.req){var rq=function(t,lab){var x=j.req[t]||{};return mgKpi(lab+' requests received',mgN(x.total||0),mgN(x.received||0)+' waiting to be logged'+(x.overdue?' (<span class="hb-bad">'+x.overdue+' over a day</span>)':'')+', '+mgN(x['logged in the hub']||0)+' logged, '+mgN(x['agreed by email']||0)+' agreed by email'+(t==='cancel'?', '+mgN(x['staying (saved)']||0)+' saved':'')+'. Agreed-by-email ones are not yet in the stops and holds counts above.');};h+=rq('hold','Hold')+rq('cancel','Cancel');}
    h+='</div>';
    if(j.grading&&j.grading.length){
      h+='<div class="hb-label">December gradings</div><div class="hb-card" style="padding:10px 14px;overflow-x:auto"><table class="hb-table" style="width:100%;font-size:13px"><tr><th style="text-align:left">School</th><th>Students</th><th>Ready</th><th>On track</th><th>Close</th><th>Not yet</th><th>Reviewed</th><th>Technique help</th><th>Texts sent</th><th>YES</th><th>No classes last month</th></tr>'+
        j.grading.map(function(g){return '<tr><td><b>'+esc(g.school)+'</b></td><td>'+g.total+'</td><td>'+g.ready+'</td><td>'+g.ontrack+'</td><td>'+g.close+'</td><td>'+g.notyet+'</td><td>'+g.reviewed+'</td><td>'+g.tech+'</td><td>'+g.sent+'</td><td>'+g.yes+'</td><td>'+(g.total&&g.noClasses/g.total>0.4?'<span class="hb-bad">'+g.noClasses+'</span>':g.noClasses)+'</td></tr>';}).join('')+'</table><div class="hb-mini" style="margin-top:6px">Lists must be reviewed before texts go out. A red "No classes last month" means attendance may not be recorded in EFC at that school.</div></div>';
    }
    if(j.team&&j.team.length){
      h+='<div class="hb-label">Team activity, last 7 days</div><div class="hb-card" style="padding:10px 14px;overflow-x:auto"><table class="hb-table" style="width:100%;font-size:13px"><tr><th style="text-align:left">Staff</th><th>Days active</th><th>Calls</th><th>Spoke to a person</th><th>Wins</th><th>Admin actions</th></tr>'+
        j.team.map(function(p){return '<tr><td><b>'+esc(p.name)+'</b></td><td>'+p.days+'</td><td>'+p.calls+'</td><td>'+p.reached+'</td><td>'+p.wins+'</td><td>'+p.admin+'</td></tr>';}).join('')+'</table><div class="hb-mini" style="margin-top:6px">From the hub activity log. SMS and emails sent from GHL will be added here.</div></div>';
    }
    h+='<div class="hb-label">Data health</div><div class="hb-kpis">'+mgKpi('To fix in EFC',mgN(j.efcFix||0),'Records flagged as wrong in EFC (cancelled, on hold, wrong belt, parent details).')+mgKpi('Trial reports missing',mgN(j.reportsMissing||0),'Past trial days with no after-trial check.')+'</div>';
    h+='<p class="hb-def">Updated '+esc(j.at||'')+'. Rebuilt every 30 minutes.</p>';
    box.innerHTML='<div class="hb-label" style="font-size:15px">This week’s new systems</div>'+h;
  }).catch(function(){box.innerHTML='<div class="hb-empty">Could not reach the server.</div>';});
}
var __drawMgmt=drawMgmt; drawMgmt=function(){__drawMgmt.apply(this,arguments);try{mgExtra();}catch(e){}};
/* 23 Nov 2026 (Mark): Grading pace - this round's paid colour belt gradings against past gradings (Mark, Sarah, Hakan, Ridvan only). */
var gpData=null, gpBusy=false, gpNo=false;
function gpMoney(n){return '$'+Math.round(+n||0).toLocaleString('en-AU');}
function gpPct(a,b){return b?Math.round(a/b*100)+'%':'-';}
function mgGradePace(){
  if(gpNo) return;
  var org=$('mgOrg');
  if(org&&!$('hbGpTile')){ var after=org.querySelector('[data-gnopen]')||org.querySelector('[data-gmopen]'); if(after){ var t=document.createElement('button'); t.type='button'; t.id='hbGpTile'; t.className=after.className; t.style.cssText=after.style.cssText; t.innerHTML='<div style="font-weight:700;letter-spacing:.04em;text-transform:uppercase;font-size:13px;margin-bottom:4px">Grading pace ›</div><div style="font-size:12px;opacity:.7">This round\'s paid gradings against past rounds at the same point: by school, belt and black belts.</div>'; t.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();gpOpen();}); after.parentNode.insertBefore(t,after.nextSibling); window.__gpTries=0; } else if((window.__gpTries=(window.__gpTries||0)+1)<25){ setTimeout(mgGradePace,700); } }
  if(!org&&(window.__gpTries=(window.__gpTries||0)+1)<25) setTimeout(mgGradePace,700);
  var box=$('hbGp'); if(!box) return;
  if(!gpData){ if(gpBusy) return; if(gpNo) return; gpBusy=true; box.innerHTML='<div class="hb-empty">Loading grading pace...</div>';
    mgPost({kind:'gradepace'}).then(function(j){gpBusy=false; if(!j||!j.ok){var b2=$('hbGp'); if(b2) b2.innerHTML='<div class="hb-empty">'+esc((j&&j.error)||'Could not load.')+'</div>'; return;} gpData=j; mgGradePace();}).catch(function(){gpBusy=false;});
    return; }
  var d=gpData, B=d.base, cyc={}; B.cycles.forEach(function(c){cyc[c[0]]=c[1];});
  var S={}; B.school.forEach(function(r){(S[r[1]]=S[r[1]]||{})[r[0]]={st:r[2],rev:r[3],stNow:r[4],revNow:r[5],dtg:r[6]};});
  var schools=Object.keys(S);
  var now={}; schools.forEach(function(s){ if(d.live){var x=(d.now.by||{})[s]||{students:0,revenue:0}; now[s]={st:x.students,rev:x.revenue};} else { var y=S[s].D26||{st:0,rev:0}; now[s]={st:y.st,rev:y.rev}; } });
  var tot=function(f){return schools.reduce(function(a,s){return a+f(s);},0);};
  var nowRev=tot(function(s){return now[s].rev;}), nowSt=tot(function(s){return now[s].st;});
  var sepRev=tot(function(s){return (S[s].S26||{}).rev||0;}), decNow=tot(function(s){return (S[s].D25||{}).revNow||0;}), decAll=tot(function(s){return (S[s].D25||{}).rev||0;});
  var asOf=d.live?'Live from the AMA Toolkit (refreshes every 15 minutes)':'Snapshot from Sat 21 Nov, 7:45pm (goes live once the Toolkit shares paid gradings)';
  var h='<div class="hb-label" style="font-size:15px">Grading pace: colour belts, Dec 2026</div><p class="hb-def">'+esc(asOf)+'. Past gradings are what went through EFC (cash and EFTPOS at the desk are missing, so past figures are a floor). Students counted at $70 each.</p>';
  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:10px 0">'+
    [['Paid so far',gpMoney(nowRev),nowSt+' students'],['Dec 2025 at the 21 Nov point',gpMoney(decNow),'This round is '+(decNow?(nowRev/decNow).toFixed(1)+'x':'-')+' that'],['Whole Sep 2026 grading',gpMoney(sepRev),gpPct(nowRev,sepRev)+' reached, '+gpMoney(Math.max(0,sepRev-nowRev))+' to match'],['Whole Dec 2025 grading',gpMoney(decAll),gpPct(nowRev,decAll)+' reached']].map(function(t){return '<div style="background:rgba(16,40,25,.04);border:1px solid rgba(16,40,25,.1);border-radius:12px;padding:10px 12px"><div class="hb-def" style="margin:0">'+esc(t[0])+'</div><div style="font-size:22px;font-weight:800">'+esc(t[1])+'</div><div class="hb-def" style="margin:0">'+esc(t[2])+'</div></div>';}).join('')+'</div>';
  h+='<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="text-align:left;color:#566a5e"><th style="padding:6px">School</th><th>Days to go</th><th>Paid now</th><th>Revenue now</th><th>Dec 2025 at 21 Nov point</th><th>Sep 2026 at 21 Nov point</th><th>Sep 2026 whole</th><th>Share of Sep 2026</th></tr></thead><tbody>'+
    schools.map(function(s){var x=S[s],dd=d.days[s]; return '<tr style="border-top:1px solid rgba(16,40,25,.08)"><td style="padding:6px"><b>'+esc(s)+'</b></td><td>'+(dd==null?'-':(dd<0?'done':dd))+'</td><td>'+now[s].st+'</td><td>'+gpMoney(now[s].rev)+'</td><td>'+(x.D25?x.D25.stNow+' / '+gpMoney(x.D25.revNow):'-')+'</td><td>'+(x.S26?x.S26.stNow+' / '+gpMoney(x.S26.revNow):'-')+'</td><td>'+(x.S26?x.S26.st+' / '+gpMoney(x.S26.rev):'-')+'</td><td><b>'+(x.S26?gpPct(now[s].rev,x.S26.rev):'-')+'</b></td></tr>';}).join('')+'</tbody></table></div>';
  var bNow=d.live?(d.now.belt||{}):B.belt.D26, past=['D25','M26','J26','S26'];
  h+='<div class="hb-label" style="margin-top:14px">Students paid by the belt they grade from</div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="text-align:left;color:#566a5e"><th style="padding:6px">Belt</th><th>Dec 2026 so far</th>'+past.map(function(c){return '<th>'+esc(cyc[c])+'</th>';}).join('')+'<th>Average of last four</th></tr></thead><tbody>'+
    B.belts.map(function(b){var av=past.reduce(function(a,c){return a+(B.belt[c][b]||0);},0)/4, n=bNow[b]||0; return '<tr style="border-top:1px solid rgba(16,40,25,.08)"><td style="padding:6px">'+esc(b)+'</td><td><b style="color:'+(n>=av?'#1B7A3D':'#8a6d00')+'">'+n+'</b></td>'+past.map(function(c){return '<td>'+(B.belt[c][b]||0)+'</td>';}).join('')+'<td>'+Math.round(av)+'</td></tr>';}).join('')+'</tbody></table></div><p class="hb-def">For past gradings the belt was worked out from the session booked and EFC belt history, so some land in Unknown.</p>';
  h+='<div class="hb-label" style="margin-top:14px">Black belt grading fees</div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="text-align:left;color:#566a5e"><th style="padding:6px">Grading</th><th>Payments</th><th>14 days before</th><th>Whole grading</th></tr></thead><tbody>'+
    B.black.map(function(r){ if(r[0]==='D26'&&d.live&&d.now&&d.now.black){ r=[r[0],r[1],r[2],d.now.black.payments,d.now.black.revenue,d.now.black.revenue]; } return '<tr style="border-top:1px solid rgba(16,40,25,.08)"><td style="padding:6px">'+esc(r[1])+'</td><td>'+r[3]+'</td><td>'+gpMoney(r[5])+'</td><td>'+gpMoney(r[4])+'</td></tr>';}).join('')+'</tbody></table></div><p class="hb-def">Prep session cash is kept separately in the Toolkit and is not included.</p>';
  box.innerHTML=h;
}
function gpOpen(){
  var w=$('gpWrap'); if(w) w.remove();
  w=document.createElement('div'); w.id='gpWrap'; w.style.cssText='position:fixed;inset:0;background:rgba(10,30,20,.45);z-index:9998;overflow:auto;padding:14px 8px';
  w.innerHTML='<div style="max-width:1040px;margin:0 auto;background:#ffffff;color:#15241b;border:1px solid #cdd8d1;border-radius:16px;padding:14px;font:14px/1.45 Inter,-apple-system,sans-serif"><div style="display:flex;justify-content:flex-end"><button type="button" data-gpx style="padding:7px 12px;border-radius:10px;border:1px solid #cdd8d1;background:transparent;color:#15241b;cursor:pointer;font:inherit">Close</button></div><div id="hbGp"><div class="hb-empty">Loading grading pace...</div></div></div>';
  document.body.appendChild(w);
  w.addEventListener('click',function(e){ if(e.target===w||(e.target.closest&&e.target.closest('[data-gpx]'))) w.remove(); });
  mgGradePace();
}
setInterval(function(){ try{ var o=$('mgOrg'); if(o&&o.offsetParent&&!$('hbGpTile')){ window.__gpTries=0; mgGradePace(); } }catch(e){ console.log('gp tile', e && e.message); } },1500); /* the dashboard menu is redrawn after load, so keep the tile in it */
var __drawMgmtGp=drawMgmt; drawMgmt=function(){__drawMgmtGp.apply(this,arguments);try{mgGradePace();}catch(e){ console.log('gp draw', e && e.message); }};


function renderMgmt(fresh,tries){
  tries=tries||0;
  var b=$('hbMgBody');
  if(!mgViewer()){b.innerHTML='<div class="hb-empty">The management dashboard is for Mark, Sarah and Hakan.</div>';return;}
  if(mg&&!fresh){drawMgmt();return;}
  if(!mg)b.innerHTML='<div class="hb-empty">Loading the numbers. The first load can take 20 seconds...</div>';
  mgPost({kind:'mgmt',fresh:!!fresh}).then(function(j){
    if(!j||!j.ok){b.innerHTML='<div class="hb-empty">Could not load: '+esc((j&&j.error)||'unknown')+'</div>';return;}
    mg=j; drawMgmt();
  }).catch(function(){if(tries<3){setTimeout(function(){renderMgmt(fresh,tries+1);},2000);return;}b.innerHTML='<div class="hb-empty">Could not reach the server. Try again in a minute.</div>';});
}
/* 26 Oct 2026: names behind the numbers + no dollar figures for people without money access. */
var mgPeople={}, mgPeopleTab='enrolled';
function mgAfter(d){
  var b=$('hbMgBody'); if(!b)return;
  if(d.noMoney){
    Array.prototype.forEach.call(b.querySelectorAll('.hb-label'),function(x){if(/^\s*Revenue/i.test(x.textContent)){var n=x.nextElementSibling;if(n)n.remove();x.remove();}});
    Array.prototype.forEach.call(b.querySelectorAll('.hb-kpi'),function(x){if(/revenue|cost of|weekly rate|\$|collected/i.test(x.textContent))x.remove();});
    Array.prototype.forEach.call(b.querySelectorAll('.hb-card'),function(x){var s=x.querySelector('svg');if(s&&/\$/.test(s.textContent))x.remove();});
    Array.prototype.forEach.call(b.querySelectorAll('table'),function(t){
      var hs=t.querySelectorAll('thead th, tr:first-child th'), drop=[];
      Array.prototype.forEach.call(hs,function(h,i){if(/weekly|revenue|\$|rate\b|cost/i.test(h.textContent))drop.push(i);});
      if(!drop.length)return;
      Array.prototype.forEach.call(t.querySelectorAll('tr'),function(r){for(var k=drop.length-1;k>=0;k--){var c=r.children[drop[k]];if(c)c.remove();}});
    });
  }
  var w=document.createElement('div');
  w.id='hbMgPeople';
  if(d.lastWeek&&d.lastWeek.byLoc&&d.lastWeek.byLoc.length){
    var lw=d.lastWeek, nmo=!!d.noMoney, pc=function(v){return v===null||v===undefined?'&ndash;':v+'%';};
    var tot={loc:'All schools',enrol:0,cancel:0,holds:0,net:0,trials:0,newWeekly:0};
    lw.byLoc.forEach(function(r){['enrol','cancel','holds','net','trials','newWeekly'].forEach(function(k){tot[k]+=Number(r[k])||0;});});
    var lrow=function(r,t){return '<tr'+(t?' style="font-weight:800;color:#15241b"':'')+'><td style="text-align:left">'+esc(r.loc)+'</td><td>'+(r.enrol||0)+'</td><td>'+(r.cancel||0)+'</td><td>'+(r.holds||0)+'</td><td>'+((r.net>0?'+':'')+(r.net||0))+'</td><td>'+(r.trials||0)+'</td>'+(t?'<td></td><td></td>':'<td>'+pc(r.showRate)+'</td><td>'+pc(r.conv)+'</td>')+(nmo?'':'<td>$'+Math.round(r.newWeekly||0)+'</td>')+'</tr>';};
    var lwd=document.createElement('div');
    lwd.innerHTML='<div class="hb-label">Last week by school <span class="hb-mini">'+esc(lw.label||'')+'</span></div><div class="hb-card" style="overflow-x:auto"><table class="hb-table" style="min-width:560px"><thead><tr><th style="text-align:left">School</th><th>Joined</th><th>Cancelled</th><th>Holds</th><th>Net</th><th>Trials</th><th>Show rate</th><th>Trial to join</th>'+(nmo?'':'<th>New $/wk</th>')+'</tr></thead><tbody>'+lw.byLoc.slice().sort(function(x,y){return String(x.loc).localeCompare(String(y.loc));}).map(function(r){return lrow(r,false);}).join('')+lrow(tot,true)+'</tbody></table></div>';
    b.appendChild(lwd);
  }
  w.innerHTML='<div class="hb-label">Who joined, held and cancelled <span class="hb-mini" id="hbMgPeLbl"></span></div><div class="hb-card" style="padding:12px"><div class="hb-chips" id="hbMgPeTabs"></div><div id="hbMgPeBody" style="margin-top:10px"><div class="hb-empty">Loading names...</div></div></div>';
  b.appendChild(w);
  mgPeopleLoad();
}
function mgPeopleKey(){return String(mgP);}
function mgPeopleLoad(){
  var k=mgPeopleKey();
  if(mgPeople[k]){mgPeopleDraw(mgPeople[k]);return;}
  var q=String(mgP).indexOf('m:')===0?{kind:'mgmtpeople',month:mgP.slice(2)}:{kind:'mgmtpeople',period:mgP};
  mgPost(q).then(function(j){
    if(!j||!j.ok){var e=$('hbMgPeBody');if(e)e.innerHTML='<div class="hb-empty">'+esc((j&&j.error)||'Could not load the names.')+'</div>';return;}
    mgPeople[k]=j; if(mgPeopleKey()===k)mgPeopleDraw(j);
  }).catch(function(){var e=$('hbMgPeBody');if(e)e.innerHTML='<div class="hb-empty">Could not load the names. Try Refresh.</div>';});
}
function mgPeTable(t,note){
  if(!t||!t.rows||!t.rows.length)return '';
  var cols=t.cols, keep=cols.map(function(c,i){return i;}).filter(function(i){return t.rows.some(function(r){return String(r[i]||'').trim()!=='';});});
  return (note?'<div class="hb-mini" style="margin:12px 0 6px">'+esc(note)+'</div>':'')+
    '<div style="overflow-x:auto;-webkit-overflow-scrolling:touch"><table class="hb-table" style="min-width:640px"><thead><tr>'+keep.map(function(i){return '<th style="text-align:left;white-space:nowrap">'+esc(cols[i])+'</th>';}).join('')+'</tr></thead><tbody>'+
    t.rows.map(function(r){return '<tr>'+keep.map(function(i,n){return '<td style="text-align:left;'+(n?'':'font-weight:700;color:#15241b;')+'white-space:'+(String(r[i]).length>40?'normal;min-width:220px':'nowrap')+'">'+esc(r[i])+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div>';
}
function mgPeopleDraw(j){
  var lbl=$('hbMgPeLbl'); if(lbl)lbl.textContent=j.label||'';
  var n=function(t){return (t&&t.rows)?t.rows.length:0;};
  var T=[['enrolled','Enrolled',n(j.enrolled)||n(j.oldStarts)],['holds','Holds',n(j.holds)+n(j.oldHolds)],['cancellations','Cancellations',n(j.cancellations)+n(j.oldStops)]];
  var tabs=$('hbMgPeTabs'); if(!tabs)return;
  tabs.innerHTML=T.map(function(x){return '<button class="hb-chip" type="button" data-pe="'+x[0]+'" aria-pressed="'+(x[0]===mgPeopleTab)+'">'+x[1]+' ('+x[2]+')</button>';}).join('');
  Array.prototype.forEach.call(tabs.querySelectorAll('[data-pe]'),function(x){x.onclick=function(){mgPeopleTab=x.getAttribute('data-pe');mgPeopleDraw(j);};});
  var h='';
  if(mgPeopleTab==='enrolled')h=n(j.enrolled)?mgPeTable(j.enrolled):mgPeTable(j.oldStarts,'From the old weekly start / stop / hold sheet (before 26 Oct 2026)');
  if(mgPeopleTab==='holds')h=mgPeTable(j.holds,(j.oldHolds&&n(j.oldHolds)&&n(j.holds))?'Logged in the hub':'')+mgPeTable(j.oldHolds,'From the old weekly start / stop / hold sheet (before 26 Oct 2026)');
  if(mgPeopleTab==='cancellations')h=mgPeTable(j.cancellations,(j.oldStops&&n(j.oldStops)&&n(j.cancellations))?'Logged in the hub':'')+mgPeTable(j.oldStops,'From the old weekly start / stop / hold sheet (before 26 Oct 2026)');
  var e=$('hbMgPeBody'); if(e)e.innerHTML=h||'<div class="hb-empty">Nobody in this period.</div>';
}
function drawMgmt(){
  var d=mg, s=d.snapshot, mm=(String(mgP).indexOf('m:')===0)?mgMonths[mgP.slice(2)]:null, p=mm?mm.p:d.periods[mgP], q=mm?mm.prev:d.prev[mgP], lbl=mm?mm.p.label:{'7':'Last 7 days','30':'Last 30 days','90':'Last 90 days'}[mgP], h='';
  h+='<div class="hb-mg-top"><div class="hb-chips">'+['7','30','90'].map(function(k){return '<button class="hb-chip" type="button" data-p="'+k+'" aria-pressed="'+(k===mgP)+'">'+k+' days</button>';}).join('')+'<select id="hbMgMonth" aria-label="Pick a month" style="margin-left:6px;padding:7px 10px;border-radius:999px;border:1px solid #e1e7e3;background:'+(mm?'#ffd200':'#f7f9f8')+';color:'+(mm?'#ffffff':'#15241b')+';font:inherit;font-size:13px"><option value="">Month\u2026</option>'+(d.monthList||[]).map(function(o){return '<option value="'+esc(o.k)+'"'+(mgP==='m:'+o.k?' selected':'')+'>'+esc(o.label)+'</option>';}).join('')+'</select>'+(mgMonthNote?'<span class="hb-mini" style="margin-left:6px">'+esc(mgMonthNote)+'</span>':'')+'</div><button class="hb-btn" type="button" id="hbMgRef">Refresh</button><span class="hb-mini">Updated '+esc(d.generatedText)+'</span></div>';
  h+='<div class="hb-label">Right now</div><div class="hb-kpis">'+
    mgKpi('Students',mgN(s.students),'From EFC counts, as of '+esc(s.studentsAsOf||'?')+', plus joins and minus cancellations since',true)+
    mgKpi('Trials next 7 days',mgN(s.upcomingTotal),(s.upcomingTrials||[]).filter(function(x){return x.n;}).map(function(x){return esc(x.loc)+' '+x.n;}).join(', ')||'None booked')+
    mgKpi('Open enquiries',mgN(s.openEnquiries),'Open in the Enquiries pipeline, last 6 months')+
    mgKpi('Notices running',mgN(s.noticesRunning),mgN(s.activeHolds)+' members on hold now')+
  '</div>';
  var TG=d.targets||[];
  if(TG.length){
    var tg=TG.filter(function(x){return x.school===mgT;})[0]||TG[0]; mgT=tg.school;
    var st=tg.starts, sp2=tg.stops, ahead=st.actual-st.pace;
    var stTag=st.actual>=st.target?['up','Goal hit']:(st.min&&st.actual>=st.min?['up','Beat last year +10%']:(ahead>=0?['up','On pace for goal']:(st.minPace!==null&&st.actual>=st.minPace?['up','On pace to beat last year +10%']:['down','Behind pace'])));
    h+='<div class="hb-label">Targets <span class="hb-mini">'+esc(tg.monthName)+', day '+tg.day+' of '+tg.daysInMonth+'</span></div><div class="hb-chips">'+TG.map(function(x){return '<button class="hb-chip" type="button" data-t="'+esc(x.school)+'" aria-pressed="'+(x.school===mgT)+'">'+esc(x.school)+'</button>';}).join('')+'</div><div class="hb-kpis">'+
      mgKpi('Starts this month',mgN(st.actual)+' <span style="font-size:15px;color:#566a5e">/ '+mgN(st.target)+'</span>','<span class="'+stTag[0]+'">'+stTag[1]+'</span>. Goal '+mgN(st.target)+' (30% above the average for this month in past years). To beat last year +10%: '+mgN(st.min)+'. Last year: '+mgN(st.lastYear)+'.',true)+
      mgKpi('Stops this month',mgN(sp2.actual)+' <span style="font-size:15px;color:#566a5e">/ under '+mgN(sp2.target)+'</span>','Goal under '+mgN(sp2.target)+', minimum under '+mgN(sp2.max)+' (last year -10%). Counted when the notice is logged in the hub'+(tg.stopsFrom?' (since '+esc(tg.stopsFrom)+')':'')+'.')+
      mgKpi('Net this month',((st.actual||0)-(sp2.actual||0)>0?'+':'')+((st.actual||0)-(sp2.actual||0)),'Target net: '+(function(v){return (v>0?'+':'')+v;})(Math.round((st.target||0)-(sp2.target||0))))+
      mgKpi('Starts this year',mgN(tg.ytd.starts)+' <span style="font-size:15px;color:#566a5e">/ '+mgN(tg.ytd.startsTarget)+'</span>','Same months last year: '+mgN(tg.ytd.startsLastYear)+(tg.last12?'. Last 12 months: '+mgN(tg.last12.starts)+' starts, '+mgN(tg.last12.stops)+' stops'+(tg.churn12!==null&&tg.churn12!==undefined?' (yearly churn '+mgPct(tg.churn12)+')':''):''))+
    '</div>';
    h+='<div class="hb-card" style="margin-top:10px">'+mgChart(tg.rows,[{k:'starts',name:'Starts this year',c:'#ffd200',type:'bar'},{k:'startsTarget',name:'Goal',c:'#1B7A3D',type:'line'},{k:'startsMin',name:'Last year +10%',c:'#15241b',type:'line'},{k:'lastStarts',name:'Last year',c:'#1d4f91',type:'line'}],{label:'Starts by month against target'})+'</div>';
    h+='<div class="hb-card" style="margin-top:10px">'+mgChart(tg.rows,[{k:'stops',name:'Stops this year',c:'#c0392b',type:'bar'},{k:'stopsTarget',name:'Goal (stay under)',c:'#1B7A3D',type:'line'},{k:'stopsMax',name:'Minimum (stay under)',c:'#15241b',type:'line'},{k:'lastStops',name:'Last year',c:'#1d4f91',type:'line'}],{label:'Stops by month against target'})+'</div>';
    h+='<p class="hb-note">Past months use the EFC numbers on the Targets tab; where a month is blank there, the old weekly stats sheet and the hub are used. This month counts from the hub. Edit targets on the Targets tab any time.</p>';
  }
  var HS=d.hist&&d.hist.bySchool?d.hist.bySchool:null, hy=HS?(HS[mgT]||HS['All schools']):null;
  if(hy){
    var yy=hy.ytd, MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], cm=new Date().getMonth();
    h+='<div class="hb-label">This year so far <span class="hb-mini">'+esc(mgT)+', old weekly stats sheet plus the hub</span></div><div class="hb-kpis">'+
      mgKpi('Starts',mgN(yy.starts),'Stops: '+mgN(yy.stops)+'. Net '+((yy.starts-yy.stops)>0?'+':'')+(yy.starts-yy.stops))+
      mgKpi('Holds',mgN(yy.holds),mgN(yy.holdWeeks)+' weeks in total'+(yy.avgHoldWeeks!==null?', '+yy.avgHoldWeeks+' weeks on average':''))+
      mgKpi('Cost of holds',mgMoney(yy.holdCost),'Weeks on hold &times; average weekly rate per student',true)+
      mgKpi('Stops in first 3 months',mgN((hy.tenure[0]||{}).n),'Of '+mgN(yy.stops)+' stops this year')+
    '</div>';
    h+='<div class="hb-card" style="margin-top:10px">'+mgChart(hy.months.slice(0,cm+1).map(function(x){return {label:MN[x.m],starts:x.starts,stops:x.stops,holds:x.holds};}),[{k:'starts',name:'Starts',c:'#ffd200',type:'bar'},{k:'stops',name:'Stops',c:'#c0392b',type:'bar'},{k:'holds',name:'Holds',c:'#1d4f91',type:'bar'}],{label:'Starts, stops and holds by month this year'})+'</div>';
    h+='<div class="hb-mg-grid" style="margin-top:10px"><div class="hb-card">'+mgList('Why students stopped',hy.stopReasons,9)+'</div><div class="hb-card">'+mgList('How long they had been with us',hy.tenure,5)+'</div><div class="hb-card">'+mgList('Why families asked for a hold',hy.holdReasons,8)+'</div><div class="hb-card">'+mgList('New students signed up by',hy.startStaff,8)+'</div></div>';
    h+='<p class="hb-note">Stops and holds come from the old "2026 Stats - Start, Stop, Hold" sheet up to the week before '+esc(d.hist.hubFrom||'26 Oct')+', and from the hub after that. New student numbers match the Targets section (EFC for past months, the hub for this month); the signed-up-by list uses the sheet and the enrolment form. Reason categories are worked out from the words staff typed; the full list is on the History 2026 tab.</p>';
  }
  h+='<div class="hb-label">Growth <span class="hb-mini">'+esc(lbl)+'</span></div><div class="hb-kpis">'+
    mgKpi('New students',mgN(p.enrolStudents),p.enrolFamilies+' families. '+mgDelta(p.enrolStudents,q.enrolStudents))+
    mgKpi('Students cancelled',mgN(p.cancelStudents),p.cancelFamilies+' families. '+mgDelta(p.cancelStudents,q.cancelStudents,true))+
    mgKpi('Net growth',(p.net>0?'+':'')+mgN(p.net),mgDelta(p.net,q.net),true)+
    mgKpi('Saves',mgN(p.saves+p.holdSaves),'Save rate '+mgPct(p.saveRate)+'. '+p.holds+' holds')+
  '</div>';
  h+='<div class="hb-label">Revenue (weekly) <span class="hb-mini">'+esc(lbl)+'</span></div><div class="hb-kpis">'+
    mgKpi('New weekly revenue',mgMoney(p.newWeekly),mgDelta(p.newWeekly,q.newWeekly,false,true))+
    mgKpi('Lost weekly revenue',mgMoney(p.lostWeekly),'Estimated from each family\'s rate')+
    mgKpi('Net weekly change',(p.netWeekly<0?'&minus;':'')+mgMoney(Math.abs(p.netWeekly)),'About '+mgMoney(p.netWeekly*52)+' a year',true)+
    mgKpi('Average weekly rate',p.avgRate===null?'&ndash;':'$'+Number(p.avgRate).toFixed(2),'Per new student')+
  '</div>';
  var F=[['Enquiries',p.enquiries,''],['Trial families',p.trialFamilies,'Show rate '+mgPct(p.showRate)],['Attended',p.attended,p.noShows+' no-shows'],['Rec sent',p.recSent,mgPct(p.recRate)+' of attended'],['Enrolled',p.trialEnrolled,mgPct(p.trialToEnrol)+' of attended']], fmax=Math.max.apply(null,F.map(function(x){return x[1]||0;}))||1;
  h+='<div class="hb-label">Funnel <span class="hb-mini">'+esc(lbl)+'</span></div><div class="hb-card hb-funnel">'+F.map(function(x,i){return '<div class="hb-fn'+(i===F.length-1?' last':'')+'"><span>'+x[0]+'</span><span class="bar"><i style="width:'+Math.max(2,Math.round(100*(x[1]||0)/fmax))+'%"></i></span><span class="n"><b>'+mgN(x[1])+'</b></span></div>'+(x[2]?'<div class="hb-fnote">'+x[2]+'</div>':'');}).join('')+
    '<p class="hb-note" style="margin:4px 0 10px">Enquiry to trial '+mgPct(p.enquiryToTrial)+', enquiry to enrolled '+mgPct(p.enquiryToEnrol)+'. '+p.trialsBooked+' trials booked in this period, '+p.walkins+' walk-ins. '+p.recsLogged+' recommendation forms sent.</p></div>';
  h+='<div class="hb-label">12-week trend</div><div class="hb-card">'+mgChart(d.trend,[{k:'enrolled',name:'New students',c:'#ffd200',type:'bar'},{k:'cancelled',name:'Cancelled',c:'#c0392b',type:'bar'},{k:'trials',name:'Trial families',c:'#1B7A3D',type:'line'},{k:'enquiries',name:'Enquiries',c:'#1d4f91',type:'line'}],{label:'Weekly enquiries, trials, joins and cancellations'})+'</div>';
  h+='<div class="hb-card" style="margin-top:10px">'+mgChart(d.trend,[{k:'newWeekly',name:'New weekly revenue',c:'#1B7A3D',type:'bar'},{k:'lostWeekly',name:'Lost weekly revenue',c:'#c0392b',type:'bar'}],{money:true,label:'New and lost weekly revenue per week'})+'</div>';
  h+='<div class="hb-label">By school <span class="hb-mini">'+esc(lbl)+'</span></div><div class="hb-card" style="overflow-x:auto"><table class="hb-table"><thead><tr><th>School</th><th>Students</th><th>Joined</th><th>Cancelled</th><th>Net</th><th class="hide-s">New $/wk</th><th>Trials</th><th class="hide-s">Show</th><th class="hide-s">Rec sent</th><th>Trial to join</th><th class="hide-s">Reported</th></tr></thead><tbody>'+
    p.byLoc.map(function(r){var st=(s.studentsByLoc||[]).filter(function(x){return x.loc===r.loc;})[0]||{};return '<tr><td>'+esc(r.loc)+'</td><td>'+mgN(st.n)+'</td><td>'+r.enrol+'</td><td>'+r.cancel+'</td><td class="'+(r.net>0?'good':r.net<0?'bad':'')+'">'+(r.net>0?'+':'')+r.net+'</td><td class="hide-s">'+mgMoney(r.newWeekly)+'</td><td>'+r.trials+'</td><td class="hide-s">'+mgPct(r.showRate)+'</td><td class="hide-s">'+mgPct(r.recRate)+'</td><td>'+mgPct(r.conv)+'</td><td class="hide-s">'+mgPct(r.reportRate)+'</td></tr>';}).join('')+'</tbody></table></div>';
  h+='<div class="hb-label">Staff <span class="hb-mini">'+esc(lbl)+'</span></div><div class="hb-card" style="overflow-x:auto"><table class="hb-table"><thead><tr><th>Staff</th><th>Recs sent</th><th>Joined from recs</th><th>Rec to join</th><th>Enrolments credited</th></tr></thead><tbody>'+
    (p.staff.length?p.staff.map(function(r){return '<tr><td>'+esc(r.k)+'</td><td>'+r.recs+'</td><td>'+r.enrolled+'</td><td>'+mgPct(r.conv)+'</td><td>'+r.credited+'</td></tr>';}).join(''):'<tr><td colspan="5" class="hb-empty">No recommendations in this period.</td></tr>')+'</tbody></table></div>';
  h+='<div class="hb-label">Classes <span class="hb-mini">'+esc(lbl)+', trial families</span></div><div class="hb-card" style="overflow-x:auto"><table class="hb-table"><thead><tr><th>Class</th><th>Trials</th><th>Attended</th><th>Joined</th><th>Trial to join</th></tr></thead><tbody>'+
    (p.classes.length?p.classes.map(function(r){return '<tr><td>'+esc(r.k)+'</td><td>'+r.trials+'</td><td>'+r.attended+'</td><td>'+r.enrolled+'</td><td>'+mgPct(r.conv)+'</td></tr>';}).join(''):'<tr><td colspan="5" class="hb-empty">No trials in this period.</td></tr>')+'</tbody></table></div>';
  var sp=p.speed||{};
  h+='<div class="hb-label">Speed to lead <span class="hb-mini">'+esc(lbl)+', new enquiries</span></div><div class="hb-kpis">'+
    mgKpi('Typical first reply',sp.median===null||sp.median===undefined?'&ndash;':mgMins(sp.median),'Median time to the first message or call from a person',true)+
    mgKpi('Replied within 5 min',mgPct(sp.in5),'Of '+(sp.checked||0)+' enquiries checked')+
    mgKpi('Replied within 1 hour',mgPct(sp.in60),'')+
    mgKpi('No reply from a person',mgN((sp.none||0)+(sp.autoOnly||0)),(sp.autoOnly||0)+' got an automatic message only')+
  '</div>';
  var se=p.speedEnq||{};
  if(se.checked)h+='<p class="hb-note">Enquiry form only (no trial booked yet): typical first reply '+(se.median===null||se.median===undefined?'&ndash;':mgMins(se.median))+', '+mgPct(se.in60)+' within 1 hour, '+((se.none||0)+(se.autoOnly||0))+' of '+se.checked+' with no reply from a person yet. Trial bookings get an automatic confirmation, so a personal reply matters most here.</p>';
  h+='<div class="hb-label">Lead sources <span class="hb-mini">'+esc(lbl)+', from GHL tracking</span></div><div class="hb-card" style="overflow-x:auto"><table class="hb-table"><thead><tr><th>Channel</th><th>Enquiries</th><th class="hide-s">Had a trial</th><th>New members</th><th class="hide-s">New $/wk</th><th>Of these enquiries, joined</th></tr></thead><tbody>'+
    ((p.channels||[]).length?p.channels.map(function(r){return '<tr><td>'+esc(r.k)+'</td><td>'+r.enquiries+'</td><td class="hide-s">'+r.trials+'</td><td>'+r.joined+'</td><td class="hide-s">'+mgMoney(r.newWeekly)+'</td><td>'+(r.enquiries?(r.enqJoined||0)+' ('+mgPct(r.conv)+')':'&ndash;')+'</td></tr>';}).join(''):'<tr><td colspan="6" class="hb-empty">Nothing yet.</td></tr>')+'</tbody></table></div>'+
    ((p.campaigns||[]).length?'<div class="hb-card" style="margin-top:10px;overflow-x:auto"><table class="hb-table"><thead><tr><th>Campaign</th><th>Enquiries</th><th>Joined</th></tr></thead><tbody>'+p.campaigns.map(function(r){return '<tr><td>'+esc(r.k)+'</td><td>'+r.enquiries+'</td><td>'+r.joined+'</td></tr>';}).join('')+'</tbody></table></div>':'')+
    '<p class="hb-note">New members counts everyone who joined in this period, including families who first enquired earlier. The last column follows only the enquiries made in this period, so recent enquiries that have not joined yet pull it down.</p>'+(s.leadsPending?'<p class="hb-note">Still looking up '+s.leadsPending+' older contacts; this fills in over the next few hours.</p>':'');
  h+='<div class="hb-label">Marketing <span class="hb-mini">'+esc(lbl)+'</span></div><div class="hb-mg-grid"><div class="hb-card">'+mgList('How new members heard about AMA',p.heard,8)+'</div><div class="hb-card">'+mgList('Where enquiries came from',p.enquirySources,8)+'</div><div class="hb-card">'+mgList('Packages chosen',p.packages,6)+'</div><div class="hb-card">'+mgList('Promotions used',p.promos,6)+'</div></div>';
  if(p.chase){var ch=p.chase; h+='<div class="hb-label">Close the sale <span class="hb-mini">'+esc(lbl)+', recommendations not joined</span></div><div class="hb-mg-grid"><div class="hb-card"><div class="hb-fu-meta">Families called: <b style="color:#15241b">'+mgN(ch.worked)+'</b> &middot; Joined: <b style="color:#15241b">'+mgN(ch.joined)+'</b> &middot; Calls made: <b style="color:#15241b">'+mgN(ch.attempts)+'</b> &middot; Not going ahead: <b style="color:#15241b">'+mgN(ch.lost)+'</b> &middot; Payment set up from the hub: <b style="color:#15241b">'+mgN(ch.setupDone)+'</b></div></div><div class="hb-card">'+mgList('Why they haven\u2019t joined',ch.reasons,7)+'</div></div>';}
  if(p.referrals){var rf=p.referrals; h+='<div class="hb-label">Referrals <span class="hb-mini">'+esc(lbl)+'</span></div><div class="hb-kpis">'+mgKpi('Joined through a referral',mgN(rf.students),(rf.share!==null?rf.share+'% of new students, ':'')+mgN(rf.families)+' referring famil'+(rf.families===1?'y':'ies'),true)+mgKpi('Members thanked',mgN(rf.thanked)+' <span style="font-size:15px;color:#566a5e">of '+mgN(rf.students)+'</span>','Called and offered a reward')+mgKpi('Rewards presented',mgN(rf.presented),'At mat chat')+mgKpi('Days to say thank you',rf.medianDays===null?'&ndash;':mgN(rf.medianDays),'Typical days from joining to the call')+'</div><div class="hb-mg-grid" style="margin-top:10px"><div class="hb-card">'+mgList('Top referring families',rf.top,8)+'</div></div>';}
  var hd=p.holdsDetail||{}, cd=p.cancelDetail||{};
  h+='<div class="hb-label">Holds <span class="hb-mini">'+esc(lbl)+(s.holdSince?', tracked since '+esc(s.holdSince):'')+'</span></div><div class="hb-kpis">'+
    mgKpi('Hold requests',mgN(hd.requests),mgN(hd.approved)+' approved, '+mgN(hd.declined)+' declined, '+mgN(hd.waiting)+' waiting. '+mgN(hd.saves)+' sorted without a hold.')+
    mgKpi('Weeks requested',mgN(hd.weeksRequested),mgN(hd.weeksGranted)+' weeks granted')+
    mgKpi('Cost of holds',mgMoney(hd.cost),'Payments paused for the weeks granted',true)+
    mgKpi('On hold now',mgN(s.activeHolds),mgMoney(s.pausedWeekly)+'/wk paused right now')+
  '</div>'+(hd.outside?'<p class="hb-note">'+hd.outside+' request'+(hd.outside===1?'':'s')+' outside the terms; '+hd.outsideApproved+' approved as an exception.</p>':'');
  h+='<div class="hb-label">Cancellations <span class="hb-mini">'+esc(lbl)+(s.cancelSince?', tracked since '+esc(s.cancelSince):'')+'</span></div><div class="hb-kpis">'+
    mgKpi('Cancellations logged',mgN(cd.logged),mgN(cd.saved)+' saved, '+mgN(cd.withdrawn)+' changed their mind, '+mgN(cd.lost)+' going ahead'+(cd.fromSheet?'. Plus '+cd.fromSheet+' stops from the old sheet before 26 Oct':''))+
    mgKpi('Save rate',mgPct(cd.saveRate),mgMoney(cd.savedWeekly)+'/wk kept by saves',true)+
    mgKpi('Notice periods',cd.avgNoticeWeeks===null||cd.avgNoticeWeeks===undefined?'&ndash;':cd.avgNoticeWeeks+' wks','Average notice. '+mgMoney(cd.noticeRevenue)+' collected during notice periods')+
    mgKpi('Early stops',mgN(cd.earlyApproved)+' <span style="font-size:15px;color:#566a5e">of '+mgN(cd.earlyAsked)+' asked</span>',mgMoney(cd.earlyCost)+' of notice given up')+
  '</div>'+((cd.waitingEmail||cd.waitingSig||cd.awaiting)?'<p class="hb-note">In progress: '+(cd.waitingEmail||0)+' waiting for the notice email, '+(cd.waitingSig||0)+' waiting for a signature, '+(cd.awaiting||0)+' waiting for your approval.</p>':'');
  h+='<div class="hb-label">Retention <span class="hb-mini">'+esc(lbl)+'</span></div><div class="hb-kpis">'+
    mgKpi('Churn (30 days)',mgPct(s.churn30),'Students cancelled in 30 days, of all students')+
    mgKpi('Churn (12 months)',mgPct(s.churn12),(s.stops12!==null&&s.stops12!==undefined?mgN(s.stops12)+' students stopped in the last 12 months, of all students now':'Students stopped in 12 months, of all students'))+
    mgKpi('Early leavers',p.tenure.known?p.tenure.under3+' of '+p.tenure.known:'&ndash;','Cancelled within 3 months. '+(p.tenure.avgMonths!==null?'Average '+p.tenure.avgMonths+' months':''))+
    mgKpi('Complaints',mgN(p.complaints),mgN(p.complaintsResolved||0)+' closed by Sarah. Short notice: '+mgN(p.shortNotice)+' (less than 30 days)')+
  '</div>'+(p.exitRatings||p.rejoined?'<p class="hb-note">Exit survey: '+(p.exitRatings?'average '+p.exitRating+'/5 from '+p.exitRatings+' repl'+(p.exitRatings===1?'y':'ies'):'no replies yet')+'. '+mgN(p.rejoined||0)+' cancelled famil'+(p.rejoined===1?'y has':'ies have')+' since rejoined.</p>':'')+'<div class="hb-mg-grid" style="margin-top:10px"><div class="hb-card">'+mgList('Why students cancelled',p.cancelReasons,8)+'</div><div class="hb-card">'+mgList('Offers that saved a member',p.offersThatSaved,6)+mgList('Offers made',p.offersMade,6)+'</div><div class="hb-card">'+mgList('Why families asked for a hold',p.holdReasons,6)+'</div><div class="hb-card">'+mgList('Open enquiries by stage',p.enquiryStages,8)+'</div></div>';
  h+='<p class="hb-def"><b>How these are counted.</b> Before 26 Oct, holds and stops come from the old weekly stats sheet, which has no saves or notice details. New students and revenue come from the Enrolments tab. Cancellations, saves and holds come from the hub forms'+(s.cancelSince?' (cancellations tracked since '+esc(s.cancelSince)+')':'')+'. A trial family is one family on one day; no-shows come from the after-trial check and GHL. "Trial to join" means the family attended a trial in this period and has since joined. "Reported" is the share of past trials with an after-trial check'+(s.reportSince?' (since '+esc(s.reportSince)+')':'')+'. Lost revenue uses the family\'s weekly rate where we have it, otherwise the average. Lead sources use GHL\'s first-touch tracking (UTM links, ad clicks, QR codes). Speed to lead counts the first text, email or call from a person after the enquiry; automatic messages do not count. Enrolments with no staff name are credited to whoever sent the recommendation. Rebuilt every 30 minutes; Refresh rebuilds now.</p>'+
    (d.notes&&d.notes.length?'<p class="hb-def" style="color:#c0392b">'+d.notes.map(esc).join(' ')+'</p>':'');
  $('hbMgBody').innerHTML=h; mgAfter(d);
  Array.prototype.forEach.call($('hbMgBody').querySelectorAll('[data-p]'),function(x){x.onclick=function(){mgP=x.getAttribute('data-p');mgMonthNote='';drawMgmt();};});
  var mgMs=$('hbMgMonth'); if(mgMs) mgMs.onchange=function(){var k=mgMs.value; mgMonthNote=''; if(!k){mgP='30';drawMgmt();return;} if(mgMonths[k]){mgP='m:'+k;drawMgmt();return;} mgMs.disabled=true; mgMonthNote='Loading...'; window.AMA_HUB_POST({kind:'mgmt',month:k}).then(function(j){ if(j&&j.ok){mgMonths[k]=j.data;mgP='m:'+k;mgMonthNote='';} else {mgMonthNote=(j&&j.error)||'Could not load that month.';} drawMgmt(); }).catch(function(){mgMonthNote='Could not load that month.';drawMgmt();});};
  Array.prototype.forEach.call($('hbMgBody').querySelectorAll('[data-t]'),function(x){x.onclick=function(){mgT=x.getAttribute('data-t');drawMgmt();};});
  $('hbMgRef').onclick=function(){this.disabled=true;this.textContent='Refreshing...';renderMgmt(true);};
}
} catch (e) { console.warn('management dashboard failed to load', e); }
window.AMA_MGMT_NATIVE = function(el){
  var host = el.querySelector('.mg-host');
  if (!host) { el.innerHTML = ''; host = document.createElement('div'); host.className = 'mg-host'; el.appendChild(host); ROOT = host.attachShadow({ mode: 'open' });
    ROOT.innerHTML = '<style>' + MGCSS + '</style><div class="hb" id="hbMgmt" style="--bg:#f3f5f4;--panel:#ffffff;--panel2:#f7f9f8;--line:#e1e7e3;--line2:#cdd8d1;--gold:#ffd200;--ink:#15241b;--mute:#566a5e;--dim:#77897e;--green:#1B7A3D;color:var(--ink);font-family:inherit"><div id="hbMgBody"><div class="hb-empty">Loading...</div></div></div>'; }
  else ROOT = host.shadowRoot;
  renderMgmt();
};
})();
