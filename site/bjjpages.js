/* 14 Dec 2026 (Mark: "design these with a similar design to what you've made Little Dragons, Dragons, Ninjas with, but make it relevant for
   BJJ"): draws the BJJ Kids and BJJ Adults pages (lesson plans, guides, month packs, worksheets) in the same look as the Taekwondo
   curriculum pages: header band in AMA green (kids) or black (adults) with the AMA logo and the BJJ mascots in AMA's bright blue gi, the mission bar, timed blocks down the
   side, Beginner / Intermediate / Advanced cards, scripts, tables, bingo cards and page footers. The page data comes from AMA OS
   (bjjgen.ts lays out each written piece). Also draws the 16:9 cover cards used in the course lists. Print-ready (one page per sheet). */
(function () {
  var LOGO = 'https://www.australianmartialarts.com.au/wp-content/uploads/2019/12/logo1.png';
  var ART = { kid: 'curriculum-art/bjj-kid.webp', girl: 'curriculum-art/bjj-girl.webp', adult: 'curriculum-art/bjj-adult.webp', bbcBoy: 'curriculum-art/bbc-boy.webp', bbcGirl: 'curriculum-art/bbc-girl.webp', master: 'curriculum-art/mc-master.webp' };
  var THEME = {
    'BJJ Kids': { a: '#0B6A35', b: '#064520', acc: '#FFD200', soft: '#E8F5EC', line: '#B9DEC6', foot: 'Australian Martial Arts Academy · BJJ Kids Curriculum (5–12 years)' },
    'BJJ Adults': { a: '#111827', b: '#2a3446', acc: '#FFD200', soft: '#F1F3F7', line: '#CED4DF', foot: 'Australian Martial Arts Academy · BJJ Adults Curriculum (13+)' },
    // 15 Dec 2026 (Mark): Black Belt Club (black and gold) and Masters Club (deep red and black) use the same page drawer
    'Black Belt Club': { a: '#0E0E0E', b: '#3b3109', acc: '#FFD200', soft: '#FBF7E6', line: '#E6D9A3', foot: 'Australian Martial Arts Academy · Black Belt Club Curriculum 2027', tag: 'Black Belt Club · Mixed ages', ban: 'BLACK BELT FOCUS', cov: 'linear-gradient(120deg,#0E0E0E 0%,#2a2408 60%,#5a4a0c 100%)' },
    'Masters Club': { a: '#6E0F14', b: '#1a0507', acc: '#FFD200', soft: '#FBEDEE', line: '#E8C3C6', foot: 'Australian Martial Arts Academy · Masters Club Curriculum 2027', tag: 'Masters Club · 2nd Dan Level 1 and up', ban: 'BLACK BELT FOCUS', cov: 'linear-gradient(120deg,#1a0507 0%,#4a0a0e 55%,#8a141b 100%)' }
  };
  var BLOCK = ['#0A2F86', '#F28C28', '#1AA5A5', '#1F9D55', '#1554D6', '#D83A3A', '#C05621', '#0A2F86', '#2B8FD6', '#7A3FC9'];
  var TIER = { Beginner: '#F28C28', Intermediate: '#1554D6', Advanced: '#7A3FC9' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function txt(v) { return esc(v).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>'); }
  function art(prog, n) { return prog === 'Masters Club' ? ART.master : prog === 'Black Belt Club' ? (n % 2 ? ART.bbcBoy : ART.bbcGirl) : prog === 'BJJ Adults' ? ART.adult : (n % 2 ? ART.kid : ART.girl); }

  if (!document.getElementById('bpFont')) { var fl = document.createElement('link'); fl.id = 'bpFont'; fl.rel = 'stylesheet'; fl.href = 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;700;800;900&display=swap'; document.head.appendChild(fl); }
  var css = document.createElement('style');
  css.textContent = [
    '.bp-page{position:relative;background:#fff;border-radius:14px;box-shadow:0 2px 14px rgba(10,30,80,.10);padding:22px 22px 16px;margin:0 0 18px;font:13.5px/1.45 Nunito,"Segoe UI",system-ui,sans-serif;color:#1d2433;overflow:hidden}',
    '.bp-head{position:relative;border-radius:14px;padding:16px 150px 16px 86px;color:#fff;min-height:96px}',
    '.bp-head img.lg{position:absolute;left:14px;top:50%;transform:translateY(-50%);width:58px;height:58px;border-radius:50%;background:#fff;padding:3px;object-fit:contain}',
    '.bp-head img.ms{position:absolute;right:8px;bottom:-16px;height:138px;filter:drop-shadow(0 4px 6px rgba(0,0,0,.25))}',
    '.bp-head h2{margin:0;font-size:25px;line-height:1.1;font-weight:900;letter-spacing:-.2px}',
    '.bp-head .sub{opacity:.92;font-weight:700;font-size:13px;margin-top:3px}',
    '.bp-chips{margin-top:8px;display:flex;flex-wrap:wrap;gap:6px}.bp-chips span{background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:2px 10px;font-size:11.5px;font-weight:800}',
    '.bp-ban{margin:12px 0 6px;border:2px solid var(--bpl);border-radius:12px;padding:7px 12px;display:flex;gap:10px;align-items:center;font-weight:800}',
    '.bp-ban b{background:var(--bpa);color:#fff;border-radius:999px;padding:2px 10px;font-size:11px;letter-spacing:.5px;white-space:nowrap}',
    '.bp-meta{font-size:12px;color:#3b4456;margin:6px 2px 10px}',
    '.bp-t{display:grid;grid-template-columns:62px 1fr;gap:8px;margin:0 0 9px}',
    '.bp-t .tm{border-radius:10px;color:#fff;text-align:center;padding:8px 2px;font-weight:900;font-size:15px;line-height:1.1}.bp-t .tm small{display:block;font-size:9.5px;opacity:.85;margin-top:2px;letter-spacing:.4px}',
    '.bp-c{border:1px solid #e3e8f2;border-top:3px solid var(--c);border-radius:10px;padding:9px 12px;background:#fff}',
    '.bp-c h4{margin:0 0 4px;color:var(--c);font-size:14px;font-weight:900}.bp-c p{margin:0 0 5px}.bp-c ol,.bp-c ul{margin:4px 0 4px 18px;padding:0}',
    '.bp-say{border-left:4px solid var(--bpa);background:var(--bps);border-radius:8px;padding:6px 10px;margin:6px 0;font-style:italic}.bp-say b{font-style:normal}',
    '.bp-why{font-size:12px;color:#4b5568;margin-top:4px}.bp-why b{color:#1d2433}',
    '.bp-tiers{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:6px 0 2px}',
    '.bp-tier{border:1px solid #e3e8f2;border-top:4px solid var(--tc);border-radius:9px;padding:7px 9px;font-size:12.5px;background:#fcfdff}',
    '.bp-tier h5{margin:0;color:var(--tc);font-size:13px;font-weight:900}.bp-tier .bl{font-size:10.5px;color:#6a7385;margin-bottom:3px}.bp-tier .gl{color:var(--tc);font-style:italic;font-size:12px;margin-top:4px}',
    '.bp-card{border:1.5px solid var(--bpl);border-radius:12px;padding:10px 13px;margin:0 0 10px}.bp-card h4{margin:0 0 5px;font-size:14.5px;font-weight:900;color:#0e1e3d;display:flex;gap:8px;align-items:center}',
    '.bp-card h4 i{font-style:normal;background:var(--bpa);color:#fff;border-radius:50%;width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;font-size:12px}',
    '.bp-card p{margin:0 0 6px}.bp-card ol,.bp-card ul{margin:4px 0 4px 18px;padding:0}',
    '.bp-call{border-radius:12px;padding:10px 13px;margin:0 0 10px}.bp-call.yellow{background:#FFF6CC;border:1.5px solid #F2D45C}.bp-call.blue{background:var(--bps);border:1.5px solid var(--bpl)}.bp-call.green{background:#E7F6EC;border:1.5px solid #9FD5B2}',
    '.bp-call h4{margin:0 0 4px;font-size:14px;font-weight:900}.bp-call p{margin:0}',
    '.bp-tab{width:100%;border-collapse:separate;border-spacing:0;margin:4px 0 10px;font-size:12.5px;border:1.5px solid var(--bpl);border-radius:12px;overflow:hidden}',
    '.bp-tab th{background:var(--bpa);color:#fff;text-align:left;padding:6px 9px;font-weight:800}.bp-tab td{padding:6px 9px;border-top:1px solid #e6ebf3;vertical-align:top}.bp-tab tr:nth-child(even) td{background:#f8faff}',
    '.bp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:6px 0}.bp-grid div{border:2.5px dashed var(--bpa);border-radius:12px;min-height:74px;display:flex;align-items:center;justify-content:center;text-align:center;padding:8px;font-weight:800;font-size:13px;background:#fff}',
    '.bp-checks{list-style:none;margin:4px 0 0;padding:0}.bp-checks li{padding:4px 0 4px 28px;position:relative}.bp-checks li:before{content:"";position:absolute;left:2px;top:5px;width:16px;height:16px;border:2px solid var(--bpa);border-radius:4px}',
    '.bp-h3{font-size:15px;font-weight:900;color:#0e1e3d;margin:6px 0 6px}',
    '.bp-foot{display:flex;justify-content:space-between;gap:10px;color:#8a93a6;font-size:11px;margin-top:10px;border-top:1px solid #edf0f6;padding-top:8px}',
    '.bp-cw{container-type:inline-size;display:block;width:100%}','.bp-cover{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;color:#fff;padding:7% 40% 7% 6%;box-sizing:border-box;font-family:Nunito,"Segoe UI",system-ui,sans-serif}',
    '.bp-cover .dots{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.13) 1px,transparent 1px);background-size:14px 14px}',
    '.bp-cover img.lg{width:12%;aspect-ratio:1;object-fit:contain;border-radius:50%;background:#fff;padding:2px;position:relative}',
    '.bp-cover img.ms{position:absolute;right:3%;bottom:0;height:92%;filter:drop-shadow(0 6px 8px rgba(0,0,0,.3))}',
    '.bp-cover .pill{display:inline-block;background:#FFD200;color:#0e1e3d;border-radius:999px;padding:.25em .8em;font-weight:900;font-size:3.6cqw;margin-top:4%;position:relative}',
    '.bp-cover .tg{position:absolute;right:3%;top:5%;background:#fff;color:#0e1e3d;border-radius:999px;padding:.25em .8em;font-weight:900;font-size:3cqw}',
    '.bp-cover h3{margin:3% 0 2%;font-size:8cqw;line-height:1.05;font-weight:900;position:relative}.bp-cover p{margin:0;font-weight:700;font-size:3.5cqw;opacity:.95;position:relative}',
    '.bp-cover img.ms{width:auto!important;height:92%!important;max-width:none!important;aspect-ratio:auto!important;object-fit:contain!important;border:0!important;border-radius:0!important;margin:0!important;display:block}',
    '.bp-cover img.lg{width:12%!important;min-width:0!important;height:auto!important;aspect-ratio:1!important;object-fit:contain!important;border:0!important;margin:0!important;display:inline-block}',
    '.cu-l .cu-bjjth{width:72px;flex:none;border-radius:7px}.cu-card .cu-bjjth{margin:0 0 10px;border-radius:10px}.cu-th.cu-bjjth{height:auto!important;border:0!important}.cu-bjjth .bp-cover{border-radius:inherit}',
    '.bp-head img.lg{width:58px!important;height:58px!important;aspect-ratio:1!important;object-fit:contain!important;border:0!important;margin:0!important}',
    '.bp-head img.ms{width:auto!important;aspect-ratio:auto!important;object-fit:contain!important;border:0!important}',
    '@media (max-width:700px){.bp-tiers,.bp-grid{grid-template-columns:1fr}.bp-head{padding:14px 96px 14px 72px}.bp-head img.ms{height:100px}.bp-head h2{font-size:20px}.bp-t{grid-template-columns:50px 1fr}}',
    '@media print{.bp-page{box-shadow:none;break-after:page;margin:0}}'
  ].join('\n');
  document.head.appendChild(css);

  function tiers(T) { return '<div class="bp-tiers">' + (T || []).map(function (t, i) { var c = TIER[t.name] || ['#F28C28', '#1554D6', '#7A3FC9', '#B8860B'][i % 4];
    return '<div class="bp-tier" style="--tc:' + c + '"><h5>' + esc(t.name) + '</h5>' + (t.belts ? '<div class="bl">' + esc(t.belts) + '</div>' : '') + '<div>' + txt(t.body) + '</div>' + (t.goal ? '<div class="gl">Goal: ' + esc(t.goal) + '</div>' : '') + '</div>'; }).join('') + '</div>'; }
  function list(L, ordered) { return L && L.length ? '<' + (ordered ? 'ol' : 'ul') + '>' + L.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</' + (ordered ? 'ol' : 'ul') + '>' : ''; }
  function say(s) { return s ? '<div class="bp-say"><b>Say:</b> “' + esc(String(s).replace(/^["“]|["”]$/g, '')) + '”</div>' : ''; }
  function item(x, i) {
    if (!x || typeof x !== 'object') return '';
    if (x.t === 'timed') { var c = BLOCK[i % BLOCK.length];
      return '<div class="bp-t"><div class="tm" style="background:' + c + '">' + esc(x.time) + '<small>' + esc(x.mins || '') + '</small></div><div class="bp-c" style="--c:' + c + '"><h4>' + esc(x.title) + '</h4>' +
        (x.body ? '<p>' + txt(x.body) + '</p>' : '') + list(x.list, true) + say(x.say) + (x.tiers && x.tiers.length ? tiers(x.tiers) : '') + (x.why ? '<div class="bp-why"><b>Why this game:</b> ' + esc(x.why) + '</div>' : '') + '</div></div>'; }
    if (x.t === 'tiers') return (x.title ? '<div class="bp-h3">' + esc(x.title) + '</div>' : '') + tiers(x.tiers) + '<div style="height:8px"></div>';
    if (x.t === 'table') return (x.title ? '<div class="bp-h3">' + esc(x.title) + '</div>' : '') + '<table class="bp-tab">' + (x.head && x.head.length ? '<tr>' + x.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr>' : '') +
      (x.rows || []).map(function (r) { return '<tr>' + (r || []).map(function (d) { return '<td>' + txt(d) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
    if (x.t === 'callout') return '<div class="bp-call ' + esc(x.tone || 'yellow') + '">' + (x.title ? '<h4>' + esc(x.title) + '</h4>' : '') + '<p>' + txt(x.body) + '</p></div>';
    if (x.t === 'grid') return '<div class="bp-card">' + (x.title ? '<h4>' + esc(x.title) + '</h4>' : '') + '<div class="bp-grid">' + (x.cells || []).map(function (c) { return '<div>' + esc(c) + '</div>'; }).join('') + '</div>' + (x.note ? '<p style="margin-top:6px;font-weight:700">' + esc(x.note) + '</p>' : '') + '</div>';
    if (x.t === 'checks') return '<div class="bp-card">' + (x.title ? '<h4>' + esc(x.title) + '</h4>' : '') + '<ul class="bp-checks">' + (x.list || []).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul></div>';
    return '<div class="bp-card">' + (x.title ? '<h4>' + (x.num ? '<i>' + esc(x.num) + '</i>' : '') + esc(x.title) + '</h4>' : '') + (x.body ? '<p>' + txt(x.body) + '</p>' : '') + list(x.list) + say(x.say) + '</div>';
  }
  /** One designed page. prog: 'BJJ Kids' | 'BJJ Adults'; n: the week or number (picks the mascot). */
  function page(p, prog, n) {
    var T = THEME[prog] || THEME['BJJ Kids'];
    var h = '<div class="bp-page" style="--bpa:' + T.a + ';--bpl:' + T.line + ';--bps:' + T.soft + '">' +
      '<div class="bp-head" style="background:linear-gradient(120deg,' + T.a + ' 0%,' + T.b + ' 100%)"><img class="lg" src="' + LOGO + '" alt="AMA"><img class="ms" src="' + art(prog, n) + '" alt="">' +
      '<h2>' + esc(p.title || p.name || '') + '</h2>' + (p.sub ? '<div class="sub">' + esc(p.sub) + '</div>' : '') +
      (p.chips && p.chips.length ? '<div class="bp-chips">' + p.chips.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' : '') + '</div>';
    if (p.banner && p.banner.text) h += '<div class="bp-ban"><b>' + esc(p.banner.label || T.ban || 'BJJ MISSION') + '</b><span>“' + esc(String(p.banner.text).replace(/^["“]|["”]$/g, '')) + '”</span></div>';
    else h += '<div style="height:12px"></div>';
    if (p.meta) h += '<div class="bp-meta">' + esc(p.meta).replace(/(Main skill:|Equipment:)/g, '<b>$1</b>') + '</div>';
    var ti = 0; h += (p.items || []).map(function (x) { return item(x, x && x.t === 'timed' ? ti++ : 0); }).join('');
    var f = p.foot && p.foot.length ? p.foot : [T.foot, ''];
    return h + '<div class="bp-foot"><span>' + esc(f[0] || T.foot) + '</span><span>' + esc(f[1] || '') + '</span></div></div>';
  }
  /** The 16:9 cover card for a course list: x = {programme, kind, week, month, title}, extra = {pill, sub}. */
  function cover(x, extra) {
    var T = THEME[x.programme] || THEME['BJJ Kids'], n = x.week || x.month || 1, e = extra || {};
    var bg = T.cov ? T.cov : x.programme === 'BJJ Adults' ? 'linear-gradient(120deg,#0E0E0E 0%,#1f2937 60%,#374151 100%)' : 'linear-gradient(120deg,#0B6A35 0%,#08512a 65%,#053a1e 100%)';
    return '<div class="bp-cw"><div class="bp-cover" style="background:' + bg + '"><div class="dots"></div><img class="lg" src="' + LOGO + '" alt="AMA"><img class="ms" src="' + art(x.programme, n) + '" alt="">' +
      '<span class="tg">' + esc(T.tag || (x.programme === 'BJJ Adults' ? 'BJJ Adults · 13+' : 'BJJ Kids · Ages 5–12')) + '</span><br><span class="pill">' + esc(e.pill || (x.week ? 'Week ' + x.week : x.kind === 'month' ? 'Month ' + x.month : 'Start here')) + '</span>' +
      '<h3>' + esc(x.title) + '</h3>' + (e.sub ? '<p>' + esc(e.sub) + '</p>' : '') + '</div></div>';
    void T;
  }
  window.AMA_BJJP = { page: page, cover: cover };
})();
