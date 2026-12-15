/* 15 Dec 2026 (Mark: "look at the best sms systems in the world and replicate the design and functions and look").
   Texts, laid out like Quo (OpenPhone), Front and Apple Messages: boxes on the left (Open, Unread, Reply needed, Mine, Done, All),
   conversations newest first in the middle column, the conversation itself opening at the latest text, and the family beside it
   (children, belts, school, what's open) with private team notes. Done clears a conversation from Open until the family texts again;
   Mark as unread brings it back. Keys: j/k or arrows to move (preview without marking read), Enter to open, e Done, u unread, / search,
   r reply, Esc back. Replies go through GHL from AMA's number, with 5 seconds to undo. GHL still owns its automatic texts. No emoji. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'texts' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var TZ = 'Australia/Sydney', LOC = 'mJHWOMMUzCTf7U6UVESA';
  var S = { el: null, box: 'open', q: '', rows: [], counts: {}, sync: {}, canSend: false, open: null, cur: -1, th: null, fam: {}, busy: false, more: true, draft: {}, side: true, pending: null };
  var EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}]/u;
  var BOXES = [['open', 'Open'], ['unread', 'Unread'], ['waiting', 'Reply needed'], ['mine', 'Mine'], ['done', 'Done'], ['all', 'All']];
  var IC = (function () { var s = function (d) { return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
    return { open: s('<path d="M3 13l2.5-8h13L21 13v6H3z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>'), unread: s('<circle cx="12" cy="12" r="4" fill="currentColor"/>'), waiting: s('<path d="M4 5h16v11H8l-4 4z"/><path d="M9 10h6"/>'),
      mine: s('<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.3 7.5-5.3s6.3 1.7 7.5 5.3"/>'), done: s('<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.7 2.7L16 9.5"/>'), all: s('<path d="M4 7h16M4 12h16M4 17h16"/>'),
      back: s('<path d="M20 12H5M11 6l-6 6 6 6"/>'), send: s('<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>'), side: s('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>'),
      ext: s('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5H5V6h5"/>'), search: s('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'), dot: s('<circle cx="12" cy="12" r="3.5" fill="currentColor"/>') }; })();
  function day(v) { return new Date(v).toLocaleDateString('en-AU', { timeZone: TZ }); }
  function when(v) { var d = new Date(v), now = new Date(); if (isNaN(d)) return ''; if (day(d) === day(now)) return d.toLocaleTimeString('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
    var y = new Date(now.getTime() - 864e5); if (day(d) === day(y)) return 'Yesterday';
    if (now - d < 6 * 864e5) return d.toLocaleDateString('en-AU', { timeZone: TZ, weekday: 'short' });
    return d.toLocaleDateString('en-AU', { timeZone: TZ, day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : '2-digit' }); }
  function dayLabel(v) { var d = new Date(v), now = new Date(); if (day(d) === day(now)) return 'Today'; if (day(d) === day(new Date(now - 864e5))) return 'Yesterday';
    return d.toLocaleDateString('en-AU', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }); }
  function clock(v) { return new Date(v).toLocaleTimeString('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }); }
  function phone(p) { var d = String(p || '').replace(/\D/g, ''); if (/^614\d{8}$/.test(d)) d = '0' + d.slice(2); return d.length === 10 ? d.slice(0, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7) : String(p || ''); }
  function segs(t) { var uni = /[^\x0A\x0D\x20-\x7E£¥èéùìòÇØøÅå_ÆæßÉÄÖÑÜ§¿äöñüà€]/.test(t), n = t.length, one = uni ? 70 : 160, more = uni ? 67 : 153; return { n: n, uni: uni, parts: n === 0 ? 0 : n <= one ? 1 : Math.ceil(n / more) }; }
  function hue(n) { var h = 0, x = String(n || ''); for (var i = 0; i < x.length; i++) h = (h * 31 + x.charCodeAt(i)) % 360; return h; }
  function av(name, sz) { var p = String(name || '?').trim().split(/\s+/), t = ((p[0] || '?')[0] + ((p[1] || '')[0] || '')).toUpperCase().replace(/[^A-Z0-9?]/g, '') || '#';
    return '<span class="tx-av" style="--h:' + hue(name) + (sz ? ';width:' + sz + 'px;height:' + sz + 'px;font-size:' + Math.round(sz * 0.38) + 'px' : '') + '">' + esc(t) + '</span>'; }
  function first(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function me() { return String(window.AMAOS_ME_NAME || '').split(' ')[0].toLowerCase(); }
  function css() { if (document.getElementById('txCss')) return; var st = document.createElement('style'); st.id = 'txCss'; st.textContent =
    '.tx{--blue:#1a73e8;--me:#1f5fae;--auto:#6b7685;display:grid;grid-template-columns:200px minmax(280px,360px) 1fr 290px;height:calc(100vh - 120px);min-height:520px;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--panel)}' +
    '.tx.noside{grid-template-columns:200px minmax(280px,360px) 1fr}.tx.noside .tx-side{display:none}' +
    '.tx-nav{background:var(--panel-2);border-right:1px solid var(--line);display:flex;flex-direction:column;padding:12px 8px;gap:2px;min-width:0}.tx-nav h2{font-size:17px;margin:2px 8px 10px}' +
    '.tx-nb{display:flex;align-items:center;gap:10px;width:100%;font:inherit;font-size:14px;text-align:left;background:none;border:0;border-radius:8px;padding:7px 10px;color:var(--ink);cursor:pointer}' +
    '.tx-nb:hover{background:rgba(0,0,0,.05)}.tx-nb[aria-current=true]{background:var(--panel);box-shadow:0 1px 2px rgba(0,0,0,.08);font-weight:700}.tx-nb svg{flex:none;color:var(--ink-2)}.tx-nb[data-box=unread] svg{color:var(--blue)}' +
    '.tx-nb .c{margin-left:auto;font-size:12.5px;color:var(--ink-3);font-weight:600}.tx-nb .s2{display:block;font-size:11px;color:var(--ink-3);font-weight:400}' +
    '.tx-sync{margin-top:auto;font-size:11px;color:var(--ink-3);padding:8px 10px;line-height:1.4}' +
    '.tx-lc{border-right:1px solid var(--line);display:flex;flex-direction:column;min-width:0;min-height:0}.tx-srch{padding:10px;border-bottom:1px solid var(--line);position:relative}' +
    '.tx-srch input{width:100%;box-sizing:border-box;padding:8px 10px 8px 34px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);font:inherit;font-size:14px}.tx-srch svg{position:absolute;left:20px;top:19px;color:var(--ink-3)}' +
    '.tx-bh{display:flex;align-items:center;padding:8px 14px;font-size:12px;color:var(--ink-3);border-bottom:1px solid var(--line)}.tx-bh b{color:var(--ink);font-size:13px;margin-right:6px}' +
    '.tx-list{overflow:auto;flex:1;min-height:0}.tx-row{display:grid;grid-template-columns:auto 1fr;gap:10px;padding:10px 12px;cursor:pointer;border-bottom:1px solid var(--line-2,var(--line));position:relative}' +
    '.tx-row:hover{background:var(--panel-2)}.tx-row.on{background:rgba(26,115,232,.09)}.tx-row.kb{outline:2px solid rgba(26,115,232,.35);outline-offset:-2px}' +
    '.tx-av{flex:none;width:38px;height:38px;border-radius:50%;background:hsl(var(--h) 45% 88%);color:hsl(var(--h) 45% 28%);display:grid;place-items:center;font-size:14px;font-weight:700}' +
    'html[data-theme=dark] .tx-av{background:hsl(var(--h) 30% 26%);color:hsl(var(--h) 60% 85%)}' +
    '.tx-r1{display:flex;gap:8px;align-items:baseline;min-width:0}.tx-nm{font-size:14.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}.tx-tm{font-size:12px;color:var(--ink-3);white-space:nowrap}' +
    '.tx-row.un .tx-nm{font-weight:800}.tx-row.un .tx-tm{color:var(--blue);font-weight:700}.tx-r2{display:flex;gap:8px;align-items:flex-start;margin-top:2px}' +
    '.tx-sn{flex:1;min-width:0;color:var(--ink-2);font-size:13px;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.tx-row.un .tx-sn{color:var(--ink)}' +
    '.tx-bd{flex:none;width:9px;height:9px;border-radius:50%;background:var(--blue);margin-top:5px}.tx-tags{display:flex;gap:5px;flex-wrap:wrap;margin-top:5px}' +
    '.tx-tg{font-size:11px;font-weight:600;border-radius:999px;padding:1px 7px;background:var(--panel-2);color:var(--ink-2)}.tx-tg.need{background:#fff3c4;color:#7a5600}.tx-tg.dn{background:#e6f4ea;color:#1e6b3a}' +
    'html[data-theme=dark] .tx-tg.need{background:rgba(255,210,0,.14);color:#f3d36b}html[data-theme=dark] .tx-tg.dn{background:rgba(52,168,83,.18);color:#8fd6a5}' +
    '.tx-th{display:flex;flex-direction:column;min-width:0;min-height:0;background:var(--bg)}.tx-hd{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line);background:var(--panel)}' +
    '.tx-hd .nm{font-weight:700;font-size:15.5px;line-height:1.2}.tx-hd .ph{font-size:12.5px;color:var(--ink-3)}.tx-hd .sp{flex:1}' +
    '.tx-ib{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:13px;border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:8px;padding:6px 10px;cursor:pointer;text-decoration:none;white-space:nowrap}' +
    '.tx-ib:hover{background:var(--panel-2)}.tx-ib.pri{background:var(--ink);color:var(--bg);border-color:var(--ink);font-weight:700}.tx-ib.ok{background:#e6f4ea;color:#1e6b3a;border-color:#b7dfc3}.tx-ib.icon{padding:6px 8px}' +
    '.tx-bk{display:none}.tx-msgs{flex:1;overflow:auto;padding:16px 18px 8px;display:flex;flex-direction:column;min-height:0}' +
    '.tx-day{align-self:center;font-size:11.5px;font-weight:600;color:var(--ink-3);margin:14px 0 8px;background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:2px 10px}' +
    '.tx-b{max-width:72%;padding:8px 12px;border-radius:18px;white-space:pre-wrap;word-wrap:break-word;font-size:14.5px;line-height:1.38;margin-top:2px}' +
    '.tx-b.in{align-self:flex-start;background:var(--panel-2);color:var(--ink)}.tx-b.out{align-self:flex-end;background:var(--me);color:#fff}.tx-b.out.auto{background:var(--auto)}' +
    '.tx-b.in.last{border-bottom-left-radius:5px}.tx-b.out.last{border-bottom-right-radius:5px}.tx-b.gap{margin-top:12px}' +
    '.tx-meta{font-size:11px;color:var(--ink-3);margin:3px 6px 0}.tx-meta.out{align-self:flex-end}.tx-meta.in{align-self:flex-start}.tx-meta .bad{color:var(--err,#b3261e);font-weight:700}' +
    '.tx-b a{color:inherit}.tx-note{align-self:center;max-width:85%;background:#fff8dc;color:#5a4500;border:1px solid #efd98b;border-radius:10px;padding:7px 11px;font-size:13px;margin:10px 0}' +
    'html[data-theme=dark] .tx-note{background:rgba(255,210,0,.08);color:#f3d36b;border-color:rgba(255,210,0,.3)}' +
    '.tx-cmp{border-top:1px solid var(--line);background:var(--panel);padding:10px 12px 12px}.tx-cbox{display:flex;gap:8px;align-items:flex-end;border:1px solid var(--line);border-radius:14px;padding:6px 6px 6px 12px;background:var(--bg)}' +
    '.tx-cbox:focus-within{border-color:var(--blue);box-shadow:0 0 0 3px rgba(26,115,232,.15)}.tx-cbox textarea{flex:1;border:0;outline:0;resize:none;font:inherit;font-size:14.5px;background:transparent;color:var(--ink);min-height:22px;max-height:180px;padding:6px 0;line-height:1.4}' +
    '.tx-sd{flex:none;width:36px;height:36px;border-radius:50%;border:0;background:var(--blue);color:#fff;display:grid;place-items:center;cursor:pointer}.tx-sd[disabled]{background:var(--line);color:var(--ink-3);cursor:default}' +
    '.tx-cf{display:flex;gap:10px;font-size:11.5px;color:var(--ink-3);margin:6px 4px 0;flex-wrap:wrap}.tx-cf .bad{color:var(--err,#b3261e);font-weight:700}.tx-cf .sp{flex:1}' +
    '.tx-undo{display:flex;align-items:center;gap:10px;background:var(--ink);color:var(--bg);border-radius:10px;padding:8px 12px;font-size:13.5px;margin-bottom:8px}.tx-undo button{margin-left:auto;font:inherit;font-weight:700;background:none;border:0;color:inherit;text-decoration:underline;cursor:pointer}' +
    '.tx-side{border-left:1px solid var(--line);overflow:auto;padding:14px;display:flex;flex-direction:column;gap:14px;min-width:0;background:var(--panel)}.tx-side h4{margin:0 0 6px;font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-3)}' +
    '.tx-who{display:flex;gap:10px;align-items:center}.tx-who .nm{font-weight:700;font-size:15px}.tx-who .ph{font-size:12.5px;color:var(--ink-3)}' +
    '.tx-kid{padding:7px 0;border-top:1px solid var(--line-2,var(--line))}.tx-kid:first-of-type{border-top:0}.tx-kid b{font-size:13.5px}.tx-kid div{font-size:12.5px;color:var(--ink-2)}' +
    '.tx-open{font-size:12.5px;background:#fff3c4;color:#5a4500;border-radius:8px;padding:6px 8px;margin-top:5px}html[data-theme=dark] .tx-open{background:rgba(255,210,0,.1);color:#f3d36b}' +
    '.tx-nt{font-size:13px;padding:7px 9px;background:var(--panel-2);border-radius:8px;margin-bottom:6px}.tx-nt small{display:block;color:var(--ink-3);font-size:11px;margin-top:2px}' +
    '.tx-side textarea{width:100%;box-sizing:border-box;min-height:54px;border:1px solid var(--line);border-radius:8px;padding:7px 9px;font:inherit;font-size:13px;background:var(--bg);color:var(--ink);resize:vertical}' +
    '.tx-empty{padding:40px 20px;color:var(--ink-3);text-align:center;font-size:14px}.tx-blank{flex:1;display:grid;place-items:center;color:var(--ink-3);font-size:14px;text-align:center;padding:20px}' +
    '.tx-kbd{font-size:11.5px;color:var(--ink-3);margin-top:8px}.tx-kbd kbd{font:inherit;font-size:11px;border:1px solid var(--line);border-radius:4px;padding:0 4px;background:var(--panel)}' +
    '@media(max-width:1280px){.tx{grid-template-columns:190px minmax(260px,330px) 1fr}.tx .tx-side{display:none}.tx.sideon{grid-template-columns:190px minmax(260px,330px) 1fr 270px}.tx.sideon .tx-side{display:flex}}' +
    '@media(max-width:980px){.tx,.tx.sideon,.tx.noside{grid-template-columns:minmax(250px,320px) 1fr}.tx-nav{display:none}.tx-mchips{display:flex!important}.tx.sideon .tx-side{display:none}#txSideT{display:none}}' +
    '.tx-mchips{display:none;gap:6px;overflow-x:auto;padding:0 10px 10px}.tx-mchips button{flex:none;font:inherit;font-size:12.5px;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:999px;padding:4px 10px}' +
    '.tx-mchips button[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}' +
    '@media(max-width:700px){.tx,.tx.sideon,.tx.noside{grid-template-columns:1fr;height:calc(100vh - 100px)}.tx.op .tx-lc{display:none}.tx:not(.op) .tx-th{display:none}.tx-bk{display:inline-flex}.tx-b{max-width:84%}.tx-hd .hide-s{display:none}}';
    document.head.appendChild(st); }

  function cnt(b) { var C = S.counts || {}; return { open: C.open, unread: C.unread, waiting: C.waiting, mine: C.mine }[b]; }
  function draw() {
    css(); var el = S.el; if (!el) return; var C = S.counts || {};
    var nav = '<nav class="tx-nav" aria-label="Text boxes"><h2>Texts</h2>' + BOXES.map(function (b) { var n = cnt(b[0]);
      return '<button type="button" class="tx-nb" data-box="' + b[0] + '" aria-current="' + (!S.q && S.box === b[0]) + '">' + IC[b[0]] + '<span>' + b[1] + (b[0] === 'waiting' && C.waiting ? '<span class="s2">' + (C.waiting_read || 0) + ' already read</span>' : '') + '</span>' + (n ? '<span class="c">' + n + '</span>' : '') + '</button>'; }).join('') +
      '<div class="tx-sync">' + syncLine() + '</div></nav>';
    var bx = BOXES.filter(function (b) { return b[0] === S.box; })[0] || BOXES[0];
    var lc = '<section class="tx-lc"><div class="tx-srch">' + IC.search + '<input id="txQ" type="search" placeholder="Search name, mobile or words" value="' + esc(S.q) + '" aria-label="Search texts"></div>' +
      '<div class="tx-mchips">' + BOXES.map(function (b) { var n = cnt(b[0]); return '<button type="button" data-box="' + b[0] + '" aria-pressed="' + (!S.q && S.box === b[0]) + '">' + b[1] + (n ? ' ' + n : '') + '</button>'; }).join('') + '</div>' +
      '<div class="tx-bh"><b>' + esc(S.q ? 'Search results' : bx[1]) + '</b>' + (S.q ? '' : S.box === 'waiting' ? 'the family texted last' : S.box === 'done' ? 'recently done first' : 'newest first') + '</div>' +
      '<div class="tx-list" id="txList">' + (S.rows.length ? S.rows.map(row).join('') + (S.more ? '<div class="tx-empty"><button type="button" class="tx-ib" id="txMore">Show more</button></div>' : '') :
        '<div class="tx-empty">' + (S.busy ? 'Loading…' : S.q ? 'No texts match “' + esc(S.q) + '”.' : S.box === 'waiting' ? 'Nothing waiting for a reply.' : S.box === 'unread' ? 'All read.' : 'Nothing here.') + '</div>') + '</div></section>';
    var th = '<section class="tx-th" id="txTh">' + (S.open ? thread() : '<div class="tx-blank"><div>Pick a conversation<div class="tx-kbd"><kbd>j</kbd> <kbd>k</kbd> move · <kbd>Enter</kbd> open · <kbd>e</kbd> done · <kbd>u</kbd> unread · <kbd>/</kbd> search</div></div></div>') + '</section>';
    var sd = '<aside class="tx-side" id="txSide">' + (S.open ? side() : '') + '</aside>';
    var scroll = el.querySelector('#txList') ? el.querySelector('#txList').scrollTop : 0;
    el.innerHTML = '<div class="tx' + (S.open ? ' op' : '') + (S.side ? ' sideon' : ' noside') + '">' + nav + lc + th + sd + '</div>';
    var L = el.querySelector('#txList'); if (L) L.scrollTop = scroll;
    wire(); bottom();
  }
  function bottom() { var m = S.el && S.el.querySelector('#txMsgs'); if (m) m.scrollTop = m.scrollHeight; }
  function syncLine() { var y = S.sync || {}, t = (S.counts && S.counts.total) || 0;
    return t.toLocaleString() + ' conversations' + (y.histDone ? '' : '<br>Importing the full history from GHL: ' + (y.histConvs || 0).toLocaleString() + ' listed' + (y.left ? ', ' + Number(y.left).toLocaleString() + ' to read' : '')) + '<br>New texts every 2 minutes'; }
  function row(r, i) {
    var un = !!r.unread, need = r.last_in && r.status !== 'done', pre = r.last_in ? '' : (r.last_auto ? 'Auto: ' : 'You: ');
    return '<div class="tx-row' + (S.open === r.id ? ' on' : '') + (i === S.cur && S.open !== r.id ? ' kb' : '') + (un ? ' un' : '') + '" data-id="' + esc(r.id) + '" data-i="' + i + '">' + av(r.name || r.phone) +
      '<div style="min-width:0"><div class="tx-r1"><span class="tx-nm">' + esc(r.name || phone(r.phone) || 'Unknown') + '</span><span class="tx-tm">' + when(r.last_at) + '</span></div>' +
      '<div class="tx-r2"><div class="tx-sn">' + esc(pre + (r.last_body || '')) + '</div>' + (un ? '<span class="tx-bd" title="Unread"></span>' : '') + '</div>' +
      ((need || r.handler || r.status === 'done') ? '<div class="tx-tags">' + (need ? '<span class="tx-tg need">Reply needed</span>' : '') + (r.handler && r.status !== 'done' ? '<span class="tx-tg">' + esc(first(r.handler)) + '</span>' : '') + (r.status === 'done' ? '<span class="tx-tg dn">Done</span>' : '') + '</div>' : '') + '</div></div>';
  }
  function thread() {
    var t = S.th && S.th.thread; if (!t) return '<div class="tx-blank">Loading…</div>';
    var items = (S.th.msgs || []).map(function (m) { return { k: 'm', at: m.at, m: m }; }).concat((S.th.notes || []).map(function (n) { return { k: 'n', at: n.at, n: n }; })).sort(function (a, b) { return new Date(a.at) - new Date(b.at); });
    var out = '', lastDay = '', prev = null;
    items.forEach(function (x, i) {
      var d = dayLabel(x.at); if (d !== lastDay) { out += '<div class="tx-day">' + esc(d) + '</div>'; lastDay = d; prev = null; }
      if (x.k === 'n') { out += '<div class="tx-note"><b>Team note</b> · ' + esc(x.n.by_name) + ', ' + clock(x.at) + '<br>' + esc(x.n.text) + '</div>'; prev = null; return; }
      var m = x.m, dir = m.dir === 'in' ? 'in' : 'out', nx = items[i + 1], nm = nx && nx.k === 'm' ? nx.m : null;
      var gap = prev && (prev.dir !== m.dir || new Date(m.at) - new Date(prev.at) > 10 * 60000);
      var last = !nm || nm.dir !== m.dir || new Date(nm.at) - new Date(m.at) > 10 * 60000 || dayLabel(nm.at) !== d || (nm.dir === 'out' && !!nm.auto !== !!m.auto);
      var files = Array.isArray(m.files) ? m.files.map(function (u) { return '<br><a href="' + esc(u) + '" target="_blank" rel="noopener">Picture or file</a>'; }).join('') : '';
      out += '<div class="tx-b ' + dir + (m.auto ? ' auto' : '') + (last ? ' last' : '') + (gap ? ' gap' : '') + '">' + esc(m.body) + files + '</div>';
      if (last) { var who = dir === 'in' ? '' : (m.auto ? (/bulk|campaign/i.test(m.source) ? 'Bulk text' : /workflow|automation|trigger/i.test(m.source) ? 'GHL workflow' : 'AMA system') : esc(first(m.by_name) || 'AMA'));
        out += '<div class="tx-meta ' + dir + '">' + clock(m.at) + (who ? ' · ' + who : '') + (m.status && /fail|undeliver/i.test(m.status) ? ' · <span class="bad">Not delivered</span>' : '') + '</div>'; }
      prev = m;
    });
    var mine = t.handler && first(t.handler).toLowerCase() === me();
    var hd = '<div class="tx-hd"><button type="button" class="tx-ib icon tx-bk" id="txBack" aria-label="Back">' + IC.back + '</button>' + av(t.name || t.phone, 36) +
      '<div style="min-width:0"><div class="nm">' + esc(t.name || phone(t.phone)) + '</div><div class="ph">' + esc(phone(t.phone)) + (t.handler ? ' · ' + esc(first(t.handler)) + ' has it' : '') + '</div></div><span class="sp"></span>' +
      '<button type="button" class="tx-ib hide-s" data-op="unread" title="Mark as unread (u)">Mark unread</button>' +
      '<button type="button" class="tx-ib hide-s" data-op="' + (mine ? 'drop' : 'take') + '">' + (mine ? 'Let go' : 'Assign to me') + '</button>' +
      '<button type="button" class="tx-ib ' + (t.status === 'done' ? 'ok' : 'pri') + '" data-op="' + (t.status === 'done' ? 'undone' : 'done') + '" title="Done (e)">' + (t.status === 'done' ? IC.done + ' Done' : 'Mark done') + '</button>' +
      '<button type="button" class="tx-ib icon" id="txSideT" title="Family details" aria-label="Family details">' + IC.side + '</button></div>';
    var d = S.draft[t.id] || '', sg = segs(d), bad = EMOJI.test(d), fn = first(t.name);
    var cmp = '<div class="tx-cmp">' + (S.pending && S.pending.id === t.id ? '<div class="tx-undo">Sending to ' + esc(fn || phone(t.phone)) + ' in <b id="txCd">' + S.pending.left + '</b>…<button type="button" id="txUndo">Undo</button></div>' : '') +
      (S.canSend ? '<div class="tx-cbox"><textarea id="txText" rows="1" placeholder="Text ' + esc(fn || 'them') + '">' + esc(d) + '</textarea><button type="button" class="tx-sd" id="txSend" aria-label="Send"' + (!d.trim() || bad ? ' disabled' : '') + '>' + IC.send + '</button></div>' +
        '<div class="tx-cf"><span id="txCnt" class="' + (bad || sg.parts > 3 ? 'bad' : '') + '">' + cnt2(d) + '</span><span class="sp"></span><span>From AMA\'s number to ' + esc(phone(t.phone)) + ' · Enter to send, Shift+Enter for a new line</span></div>'
        : '<div class="tx-cf" style="font-size:13px">Replying from AMA OS is being checked by Mark first. Reply in GHL for now, or add a team note on the right.</div>') + '</div>';
    return hd + '<div class="tx-msgs" id="txMsgs">' + (out || '<div class="tx-blank">No texts yet.</div>') + '</div>' + cmp;
  }
  function cnt2(d) { var sg = segs(d); if (EMOJI.test(d)) return 'No emoji in texts (they make each text cost much more)'; return sg.n ? sg.n + ' characters · ' + sg.parts + ' text' + (sg.parts === 1 ? '' : 's') + (sg.uni ? ' (special characters make each text shorter)' : '') : ''; }
  function side() {
    var t = S.th && S.th.thread; if (!t) return ''; var f = S.fam[t.id];
    var h = '<div class="tx-who">' + av(t.name || t.phone, 44) + '<div><div class="nm">' + esc(t.name || phone(t.phone)) + '</div><div class="ph">' + esc(phone(t.phone)) + '</div></div></div>';
    h += '<div><h4>AMA family</h4>' + (f === undefined ? '<div class="ph">Looking up…</div>' : !f ? '<div class="ph" style="font-size:13px;color:var(--ink-3)">No AMA family matches this mobile.</div>' :
      (f.school ? '<div style="font-size:13px;margin-bottom:4px">' + esc(f.school) + '</div>' : '') + (f.students || []).map(function (k) { return '<div class="tx-kid"><b>' + esc(k.name) + '</b>' + (k.trial ? ' <span class="tx-tg">Trial</span>' : '') +
        '<div>' + esc([k.belt, k.program, k.school].filter(Boolean).join(' · ')) + '</div>' + (k.last ? '<div>Last class ' + esc(k.last) + '</div>' : '') + '</div>'; }).join('') +
      (f.need || []).map(function (n) { return '<div class="tx-open">' + esc(n) + '</div>'; }).join('') +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' + (window.AMAOS_OPEN_FAMILY ? '<button type="button" class="tx-ib" id="txFam">Open family page</button>' : '') + '</div>') + '</div>';
    h += '<div><h4>Team notes</h4>' + ((S.th.notes || []).slice().reverse().map(function (n) { return '<div class="tx-nt">' + esc(n.text) + '<small>' + esc(first(n.by_name)) + ' · ' + when(n.at) + '</small></div>'; }).join('') || '') +
      '<textarea id="txNoteT" placeholder="Add a note for the team (families never see this)"></textarea><div style="margin-top:6px"><button type="button" class="tx-ib" id="txNoteB">Add note</button></div></div>';
    h += '<div><h4>Conversation</h4><div style="font-size:12.5px;color:var(--ink-2);line-height:1.6">' + (t.n || 0) + ' texts' + (t.status === 'done' && t.done_by ? '<br>Done by ' + esc(first(t.done_by)) + (t.done_at ? ', ' + when(t.done_at) : '') : '') + (t.handler ? '<br>' + esc(t.handler) + ' has it' : '') + '</div>' +
      '<div style="margin-top:8px"><a class="tx-ib" href="https://app.gohighlevel.com/v2/location/' + LOC + '/conversations/conversations/' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">' + IC.ext + ' Open in GHL</a></div></div>';
    return h;
  }

  function wire() {
    var el = S.el, q = el.querySelector('#txQ'), tmr;
    if (q) { q.oninput = function () { clearTimeout(tmr); tmr = setTimeout(function () { S.q = q.value.trim(); S.cur = -1; load(); }, 300); }; if (S.qFocus) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); S.qFocus = false; } }
    Array.prototype.forEach.call(el.querySelectorAll('[data-box]'), function (b) { b.onclick = function () { S.box = b.dataset.box; S.q = ''; S.cur = -1; load(); }; });
    Array.prototype.forEach.call(el.querySelectorAll('.tx-row'), function (r) { r.onclick = function () { S.cur = Number(r.dataset.i); openThread(r.dataset.id); }; });
    var mo = el.querySelector('#txMore'); if (mo) mo.onclick = function () { load(true); };
    var bk = el.querySelector('#txBack'); if (bk) bk.onclick = function () { S.open = null; S.th = null; draw(); };
    var st = el.querySelector('#txSideT'); if (st) st.onclick = function () { S.side = !S.side; try { localStorage.setItem('amaosTxSide', S.side ? '1' : '0'); } catch (e) {} draw(); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-op]'), function (b) { b.onclick = function () { act(b.dataset.op); }; });
    var tx = el.querySelector('#txText'), sd = el.querySelector('#txSend'), cn = el.querySelector('#txCnt');
    var grow = function () { if (!tx) return; tx.style.height = 'auto'; tx.style.height = Math.min(180, tx.scrollHeight) + 'px'; };
    if (tx) { grow(); tx.oninput = function () { S.draft[S.open] = tx.value; grow(); if (cn) { cn.textContent = cnt2(tx.value); cn.className = EMOJI.test(tx.value) || segs(tx.value).parts > 3 ? 'bad' : ''; } if (sd) sd.disabled = !tx.value.trim() || EMOJI.test(tx.value); };
      tx.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } }; if (S.replyFocus) { tx.focus(); S.replyFocus = false; } }
    if (sd) sd.onclick = send;
    var un = el.querySelector('#txUndo'); if (un) un.onclick = function () { if (S.pending) { clearInterval(S.pending.iv); S.draft[S.pending.id] = S.pending.text; S.pending = null; S.replyFocus = true; draw(); } };
    var fb = el.querySelector('#txFam'); if (fb) fb.onclick = function () { var f = S.fam[S.open]; if (f && window.AMAOS_OPEN_FAMILY) window.AMAOS_OPEN_FAMILY(f.key); };
    var nb = el.querySelector('#txNoteB'), nt = el.querySelector('#txNoteT'); if (nb) nb.onclick = function () { var v = (nt.value || '').trim(); if (!v) return; nb.disabled = true; API({ op: 'note', id: S.open, text: v }).then(function () { refresh(); }); };
  }
  function send() {
    var tx = S.el.querySelector('#txText'), v = tx ? tx.value.trim() : ''; if (!v || EMOJI.test(v) || S.pending) return;
    var id = S.open; S.draft[id] = ''; S.pending = { id: id, text: v, left: 5 };
    S.pending.iv = setInterval(function () { if (!S.pending) return; S.pending.left--; var c = S.el.querySelector('#txCd'); if (c) c.textContent = S.pending.left;
      if (S.pending.left <= 0) { var p = S.pending; clearInterval(p.iv); S.pending = null;
        API({ op: 'send', id: p.id, text: p.text }).then(function (j) { if (!j || !j.ok) { S.draft[p.id] = p.text; window.alert((j && j.error) || 'Not sent.'); } refresh(); }); draw(); } }, 1000);
    draw();
  }
  function act(op) { var id = S.open; if (!id) return;
    if (op === 'done') { var i = S.rows.map(function (r) { return r.id; }).indexOf(id), nx = S.rows[i + 1] || S.rows[i - 1];
      API({ op: 'done', id: id }).then(function () { counts(); });
      if (S.box !== 'all' && S.box !== 'done' && !S.q) { S.rows = S.rows.filter(function (r) { return r.id !== id; }); if (nx) { S.cur = S.rows.indexOf(nx); openThread(nx.id); } else { S.open = null; S.th = null; draw(); } }
      else { S.th.thread.status = 'done'; draw(); } return; }
    if (op === 'unread') { API({ op: 'unread', id: id }).then(function () { refresh(); }); S.open = null; S.th = null; draw(); return; }
    API({ op: op, id: id }).then(function () { refresh(); }); }
  function counts() { API({ op: 'list', box: S.box, q: S.q, limit: 1 }).then(function (j) { if (j && j.ok) { S.counts = j.counts || {}; S.sync = j.sync || {}; draw(); } }); }
  function load(more) {
    S.busy = true; if (!more) { S.rows = []; S.more = true; } draw();
    return API({ op: 'list', box: S.box, q: S.q, offset: more ? S.rows.length : 0, limit: 50 }).then(function (j) { S.busy = false; if (!j || !j.ok) { S.el.innerHTML = '<p class="note">' + esc((j && j.error) || 'Texts could not load.') + '</p>'; return; }
      S.rows = more ? S.rows.concat(j.rows || []) : (j.rows || []); S.more = (j.rows || []).length === 50; S.counts = j.counts || {}; S.sync = j.sync || {}; S.canSend = !!j.canSend; draw(); });
  }
  function openThread(id, peek) {
    S.open = id; S.th = null; draw();
    API({ op: 'thread', id: id, peek: !!peek }).then(function (j) { if (S.open !== id) return; S.th = j && j.ok ? j : { thread: { id: id, name: 'Could not load' }, msgs: [] }; S.canSend = !!(j && j.canSend);
      if (!peek) S.rows.forEach(function (r) { if (r.id === id) r.unread = false; }); draw(); if (!peek) counts(); });
    if (S.fam[id] === undefined) API({ op: 'family', id: id }).then(function (j) { S.fam[id] = j && j.ok ? j.family : null; if (S.open === id) { var sd = S.el.querySelector('#txSide'); if (sd) { sd.innerHTML = side(); wire(); } } });
  }
  function refresh() { var id = S.open; return Promise.all([API({ op: 'list', box: S.box, q: S.q, limit: Math.max(50, S.rows.length) }), id ? API({ op: 'thread', id: id }) : null]).then(function (r) {
    if (r[0] && r[0].ok) { S.rows = r[0].rows || []; S.counts = r[0].counts || {}; S.sync = r[0].sync || {}; }
    if (id && r[1] && r[1].ok && S.open === id) S.th = r[1]; draw(); }); }
  document.addEventListener('keydown', function (e) {
    if (!S.el || !S.el.isConnected || S.el.closest('[hidden]')) return; var a = document.activeElement, typing = a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable);
    if (e.key === 'Escape') { if (typing) { a.blur(); return; } if (S.open) { S.open = null; S.th = null; draw(); } return; }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return; var k = e.key;
    if (k === '/') { e.preventDefault(); var q = S.el.querySelector('#txQ'); if (q) q.focus(); return; }
    if (k === 'j' || k === 'ArrowDown' || k === 'k' || k === 'ArrowUp') { if (!S.rows.length) return; e.preventDefault(); var dn = k === 'j' || k === 'ArrowDown';
      S.cur = Math.max(0, Math.min(S.rows.length - 1, (S.cur < 0 ? (dn ? -1 : 1) : S.cur) + (dn ? 1 : -1))); openThread(S.rows[S.cur].id, true);
      var r = S.el.querySelector('.tx-row[data-i="' + S.cur + '"]'); if (r) r.scrollIntoView({ block: 'nearest' }); return; }
    if (k === 'Enter' && S.cur >= 0 && S.rows[S.cur]) { e.preventDefault(); if (S.open === S.rows[S.cur].id) API({ op: 'read', id: S.open }).then(counts); else openThread(S.rows[S.cur].id); S.replyFocus = true; draw(); return; }
    if (k === 'e' && S.open) { e.preventDefault(); act(S.th && S.th.thread && S.th.thread.status === 'done' ? 'undone' : 'done'); return; }
    if (k === 'u' && S.open) { e.preventDefault(); act('unread'); return; }
    if (k === 'r' && S.open) { e.preventDefault(); var t = S.el.querySelector('#txText'); if (t) t.focus(); return; }
  });
  var poll = null;
  window.AMA_TEXTS = { open: function (el) { S.el = el; try { S.side = localStorage.getItem('amaosTxSide') !== '0'; } catch (e) {} load(); clearInterval(poll);
    poll = setInterval(function () { if (S.el && S.el.isConnected && !S.el.closest('[hidden]') && !document.hidden && !S.pending) { var a = document.activeElement; if (!(a && (a.id === 'txText' || a.id === 'txNoteT' || a.id === 'txQ'))) refresh(); } }, 30000); } };
  var t0 = document.getElementById('tabTexts'); if (t0 && !t0.hidden) window.AMA_TEXTS.open(t0);
})();
