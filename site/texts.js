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
  var S = { why: {}, chan: {}, tc: {}, tcBusy: {}, el: null, box: 'open', q: '', rows: [], counts: {}, sync: {}, canSend: false, open: null, cur: -1, th: null, fam: {}, busy: false, more: true, draft: {}, side: true, pending: null };
  var EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}]/u;
  var BOXES = [['open', 'Open'], ['unread', 'Unread'], ['waiting', 'Reply needed'], ['mine', 'Mine'], ['done', 'Done'], ['snoozed', 'Snoozed'], ['spam', 'Spam'], ['staff', 'Staff'], ['all', 'All'], ['calls', 'Calls'], ['problems', 'Problem calls'], ['fb', 'Facebook'], ['ig', 'Instagram']];
  // 15 Dec 2026 (Tate: "a section in the texts for meta messages from insta and facebook from ghl"): Messenger and Instagram DMs from GHL
  var CH = { sms: 'Text', fb: 'Messenger', ig: 'Instagram' };
  var IC = (function () { var s = function (d) { return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
    return { fb: s('<path d="M12 3C7 3 3 6.7 3 11.3c0 2.6 1.3 4.9 3.3 6.4V21l3-1.7c.9.3 1.8.4 2.7.4 5 0 9-3.7 9-8.4S17 3 12 3z"/><path d="M7.5 13.5l3-3 2.2 2 3.8-3"/>'),
      ig: s('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor"/>'),
      open: s('<path d="M3 13l2.5-8h13L21 13v6H3z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>'), unread: s('<circle cx="12" cy="12" r="4" fill="currentColor"/>'), waiting: s('<path d="M4 5h16v11H8l-4 4z"/><path d="M9 10h6"/>'),
      mine: s('<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.3 7.5-5.3s6.3 1.7 7.5 5.3"/>'), done: s('<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.7 2.7L16 9.5"/>'), snoozed: s('<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5M5 4.5L3 6.5M19 4.5l2 2"/>'), staff: s('<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.9-3 3.1-4.4 6-4.4s5.1 1.4 6 4.4"/><path d="M16 5.5a3 3 0 0 1 0 5.6M18 14.8c1.5.6 2.5 1.9 3 4.2"/>'), all: s('<path d="M4 7h16M4 12h16M4 17h16"/>'),
      back: s('<path d="M20 12H5M11 6l-6 6 6 6"/>'), send: s('<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>'), side: s('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>'),
      ext: s('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5H5V6h5"/>'), spark: s('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>'), search: s('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'), dot: s('<circle cx="12" cy="12" r="3.5" fill="currentColor"/>'),
      problems: s('<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17.5v.01"/>'), spam: s('<path d="M8.5 3h7L21 8.5v7L15.5 21h-7L3 15.5v-7z"/><path d="M12 7.5v5.5M12 16.5v.01"/>'),
      calls: s('<path d="M5 4h3.5l1.5 4.5-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5C10.6 20 4 13.4 3.5 5.6A1.5 1.5 0 0 1 5 4z"/>') }; })();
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
  function me() { var m = typeof window.AMAOS_ME === 'function' ? window.AMAOS_ME() : null; return String((m && m.name) || window.AMAOS_ME_NAME || '').split(' ')[0].toLowerCase(); }
  function css() { if (document.getElementById('txCss')) return; var st = document.createElement('style'); st.id = 'txCss'; st.textContent =
    '.tx{--blue:#1a73e8;--me:#1f5fae;--auto:#6b7685;display:grid;grid-template-columns:200px minmax(280px,360px) 1fr 290px;height:calc(100vh - 120px);min-height:520px;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--panel)}' +
    '.tx.noside{grid-template-columns:200px minmax(280px,360px) 1fr}.tx.noside .tx-side{display:none}' +
    '.tx-nav{background:var(--panel-2);border-right:1px solid var(--line);display:flex;flex-direction:column;padding:12px 8px;gap:2px;min-width:0}.tx-nav h2{font-size:17px;margin:2px 8px 10px}' +
    '.tx-nb{display:flex;align-items:center;gap:10px;width:100%;font:inherit;font-size:14px;text-align:left;background:none;border:0;border-radius:8px;padding:7px 10px;color:var(--ink);cursor:pointer}' +
    '.tx-nb:hover{background:rgba(0,0,0,.05)}.tx-nb[aria-current=true]{background:var(--panel);box-shadow:0 1px 2px rgba(0,0,0,.08);font-weight:700}.tx-nb svg{flex:none;color:var(--ink-2)}.tx-nb[data-box=unread] svg{color:var(--blue)}' +
    '.tx-nb .c{margin-left:auto;font-size:12.5px;color:var(--ink-3);font-weight:600}.tx-nb .s2{display:block;font-size:11px;color:var(--ink-3);font-weight:400}' +
    '.tx-nh{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-3);margin:12px 10px 4px}.tx-nb[data-box=fb] svg{color:#0866ff}.tx-nb[data-box=ig] svg{color:#c13584}' +
    '.tx-ch{display:inline-flex;align-items:center;gap:3px;font-size:11px;font-weight:700;border-radius:999px;padding:1px 7px}.tx-ch svg{width:12px;height:12px}.tx-ch.fb{background:#e7f0ff;color:#0a4fc4}.tx-ch.ig{background:#fde8f1;color:#a3195b}' +
    'html[data-theme=dark] .tx-ch.fb{background:rgba(8,102,255,.2);color:#9cc1ff}html[data-theme=dark] .tx-ch.ig{background:rgba(193,53,132,.22);color:#f3a6cf}' +
    '.tx-b.out.fb{background:#0866ff}.tx-b.out.ig{background:#a3195b}.tx-b.in.fb{box-shadow:inset 3px 0 0 #0866ff}.tx-b.in.ig{box-shadow:inset 3px 0 0 #c13584}' +
    '.tx-chs{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px;font-size:12.5px;color:var(--ink-3)}.tx-chs button{display:inline-flex;align-items:center;gap:5px;font:inherit;font-size:12.5px;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:999px;padding:3px 10px;cursor:pointer}' +
    '.tx-chs button svg{width:14px;height:14px}.tx-chs button[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}.tx-win{margin-left:auto}.tx-win.bad{color:var(--err,#b3261e);font-weight:700}' +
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
    '.tx-hd .who{min-width:0;flex:1}.tx-hd .nm{font-weight:700;font-size:15.5px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tx-hd .ph{font-size:12.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tx-hd .sp{display:none}.tx-hd .acts{display:flex;gap:6px;flex:0 1 auto;flex-wrap:wrap;justify-content:flex-end;min-width:0}.tx-hd .acts .tx-ib{white-space:nowrap}.tx-hd .who{min-width:120px}' +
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
    '.tx-cbox:focus-within{border-color:var(--blue);box-shadow:0 0 0 3px rgba(26,115,232,.15)}.tx-cbox textarea{flex:1;border:0;outline:0;resize:none;font:inherit;font-size:14.5px;background:transparent;color:var(--ink);min-height:22px;max-height:110px;padding:6px 0;line-height:1.4}' +
    '.tx-sd{flex:none;width:36px;height:36px;border-radius:50%;border:0;background:var(--blue);color:#fff;display:grid;place-items:center;cursor:pointer}.tx-sd[disabled]{background:var(--line);color:var(--ink-3);cursor:default}' +
    '.tx-cf{display:flex;gap:10px;font-size:11.5px;color:var(--ink-3);margin:6px 4px 0;flex-wrap:wrap}.tx-cf .bad{color:var(--err,#b3261e);font-weight:700}.tx-cf .sp{flex:1}' +
    '.tx-undo{display:flex;align-items:center;gap:10px;background:var(--ink);color:var(--bg);border-radius:10px;padding:8px 12px;font-size:13.5px;margin-bottom:8px}.tx-undo button{margin-left:auto;font:inherit;font-weight:700;background:none;border:0;color:inherit;text-decoration:underline;cursor:pointer}' +
    '.tx-side{border-left:1px solid var(--line);overflow:auto;padding:14px;display:flex;flex-direction:column;gap:14px;min-width:0;background:var(--panel)}.tx-side h4{margin:0 0 6px;font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-3)}' +
    '.tx-who{display:flex;gap:10px;align-items:center}.tx-who .nm{font-weight:700;font-size:15px}.tx-who .ph{font-size:12.5px;color:var(--ink-3)}' +
    '.tx-kid{padding:7px 0;border-top:1px solid var(--line-2,var(--line))}.tx-kid:first-of-type{border-top:0}.tx-kid b{font-size:13.5px}.tx-kid div{font-size:12.5px;color:var(--ink-2)}' +
    '.tx-open{font-size:12.5px;background:#fff3c4;color:#5a4500;border-radius:8px;padding:6px 8px;margin-top:5px}html[data-theme=dark] .tx-open{background:rgba(255,210,0,.1);color:#f3d36b}' +
    '.tx-nt{font-size:13px;padding:7px 9px;background:var(--panel-2);border-radius:8px;margin-bottom:6px}.tx-nt small{display:block;color:var(--ink-3);font-size:11px;margin-top:2px}' +
    '.tx-side textarea{width:100%;box-sizing:border-box;min-height:54px;border:1px solid var(--line);border-radius:8px;padding:7px 9px;font:inherit;font-size:13px;background:var(--bg);color:var(--ink);resize:vertical}' +
    '.tx-ai{display:inline-flex;align-items:center;gap:5px;font:inherit;font-size:12.5px;font-weight:600;color:#6a3fc1;background:#f3edff;border:1px solid #e0d3ff;border-radius:999px;padding:3px 10px;cursor:pointer}.tx-ai[disabled]{opacity:.45;cursor:default}.tx-ai+.tx-ai{margin-left:-4px}.tx-ai svg{width:15px;height:15px}' +
    'html[data-theme=dark] .tx-ai{background:rgba(140,100,255,.16);color:#c8b4ff;border-color:rgba(140,100,255,.35)}' +
    '.tx-sug{border:1px solid #e0d3ff;background:#faf7ff;border-radius:12px;padding:10px 12px;margin-bottom:8px}html[data-theme=dark] .tx-sug{background:rgba(140,100,255,.08);border-color:rgba(140,100,255,.3)}' +
    '.tx-sugh{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;color:#6a3fc1}.tx-sugh .n{margin-left:auto;font-weight:400;color:var(--ink-3)}html[data-theme=dark] .tx-sugh{color:#c8b4ff}.tx-sugh svg{width:15px;height:15px}' +
    '.tx-sugt{white-space:pre-wrap;font-size:14.5px;line-height:1.4;margin:6px 0 8px;max-height:140px;overflow:auto}.tx-sugb{display:flex;gap:6px;flex-wrap:wrap}' +
    '.tx-empty{padding:40px 20px;color:var(--ink-3);text-align:center;font-size:14px}.tx-blank{flex:1;display:grid;place-items:center;color:var(--ink-3);font-size:14px;text-align:center;padding:20px}' +
    '.tx-kbd{font-size:11.5px;color:var(--ink-3);margin-top:8px}.tx-kbd kbd{font:inherit;font-size:11px;border:1px solid var(--line);border-radius:4px;padding:0 4px;background:var(--panel)}' +
    '.tx-wrap{container-type:inline-size}.tx{position:relative}' +
    '@container (max-width:1299px){.tx,.tx.sideon,.tx.noside{grid-template-columns:190px minmax(250px,320px) 1fr}.tx .tx-side{display:none}.tx.drawer .tx-side{display:flex;position:absolute;right:0;top:0;bottom:0;width:min(320px,90%);z-index:5;box-shadow:-8px 0 24px rgba(0,0,0,.12)}}' +
    '@container (max-width:1100px){.tx-hd .hide-s{display:none}}' +
    '@container (max-width:1000px){.tx,.tx.sideon,.tx.noside{grid-template-columns:minmax(240px,300px) 1fr}.tx-nav{display:none}.tx-mchips{display:flex!important}}' +
    '.tx-mchips{display:none;gap:6px;overflow-x:auto;padding:0 10px 10px}.tx-mchips button{flex:none;font:inherit;font-size:12.5px;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:999px;padding:4px 10px}' +
    '.tx-mchips button[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}' +
    '@container (max-width:640px){.tx,.tx.sideon,.tx.noside{grid-template-columns:1fr;height:calc(100vh - 100px)}.tx.op .tx-lc{display:none}.tx:not(.op) .tx-th{display:none}.tx-bk{display:inline-flex}.tx-b{max-width:84%}.tx-hd .hide-s{display:none}.tx.drawer .tx-side{width:100%}}';
    document.head.appendChild(st); }

  function boxes() { return BOXES.filter(function (b) { return b[0] !== 'staff' || /^(mark|tate)$/.test(me()); }); }
  // 16 Dec 2026 (Tate): calls from GHL. A call row opens its conversation; the family card and calling back in GHL are on the conversation.
  function callTxt(c) { var miss = c.dir === 'in' && (!c.duration || /no-answer|missed|busy|cancel|voicemail|fail/.test(c.status || '')), live = /ringing|in-progress|initiated|queued|answered/.test(c.status || '') && !c.duration && Date.now() - new Date(c.at).getTime() < 5 * 60000;
    var len = c.duration ? (c.duration >= 60 ? Math.round(c.duration / 60) + ' min' : c.duration + ' sec') : '';
    return { miss: miss && !live, t: live ? (c.dir === 'in' ? 'Calling now' : 'Calling out') : c.dir === 'in' ? (miss ? (/voicemail/.test(c.status || '') ? 'Missed call, voicemail' : 'Missed call') : 'Incoming call' + (len ? ', ' + len : '')) : (c.duration ? 'Outgoing call, ' + len : 'Outgoing call, no answer') }; }
  function ghlCall(id) { return 'https://app.gohighlevel.com/v2/location/' + LOC + '/conversations/conversations/' + encodeURIComponent(id); }
  function callRow(r, i) { var c = callTxt(r);
    return '<div class="tx-row' + (S.open === r.id ? ' on' : '') + (i === S.cur && S.open !== r.id ? ' kb' : '') + '" data-id="' + esc(r.id) + '" data-i="' + i + '">' + av(r.name || r.phone) +
      '<div style="min-width:0"><div class="tx-r1"><span class="tx-nm">' + esc(r.name || phone(r.phone) || 'Unknown caller') + '</span><span class="tx-tm">' + when(r.at) + '</span></div>' +
      '<div class="tx-r2"><div class="tx-sn"' + (c.miss ? ' style="color:#c0392b"' : '') + '>' + esc(c.t + (r.by_name && !c.miss ? ' · ' + first(r.by_name) : '')) + '</div></div>' +
      (r.ai_problem ? '<div class="tx-r2"><div class="tx-sn" style="color:#c0392b;font-weight:600">Needs a look: ' + esc(r.ai_why || r.ai_summary || '') + '</div></div>' : r.ai_summary ? '<div class="tx-r2"><div class="tx-sn">' + esc(r.ai_summary) + '</div></div>' : '') + '</div></div>'; }
  // 17 Dec 2026 (Tate: "see the call recordings on ama os, and u can like ai the transcription and if there is a problem it alerts selected people")
  // 21 Dec 2026 (Tate: "the transcript keeps disappearing when I'm looking at it"): the screen refreshes every few seconds; an open transcript stays open
  var TROPEN = {}, TRSC = {}; document.addEventListener('scroll', function (e) { var d = e.target; if (d && d.dataset && d.dataset.trsc) TRSC[d.dataset.trsc] = d.scrollTop; }, true);
  function trKeep(root) { Array.prototype.forEach.call(root.querySelectorAll('[data-trsc]'), function (d) { if (TRSC[d.dataset.trsc]) d.scrollTop = TRSC[d.dataset.trsc]; }); } document.addEventListener('toggle', function (e) { var d = e.target; if (d && d.matches && d.matches('details[data-tr]')) { if (d.open) TROPEN[d.dataset.tr] = 1; else delete TROPEN[d.dataset.tr]; } }, true);
  function callAi(c) { var h = '';
    if (c.ai_summary) h += '<div style="margin-top:6px;font-size:13px;color:var(--ink);text-align:left">' + (c.ai_problem ? '<b style="color:#c0392b">Needs a look' + (c.ai_kind ? ' (' + esc(c.ai_kind) + ')' : '') + ':</b> ' + esc(c.ai_why || '') + '<br>' : '') + esc(c.ai_summary) + '</div>';
    else if (c.duration >= 15 && c.ai_status === 'waiting') h += '<div style="margin-top:4px;font-size:12px;color:var(--ink-3)">Summary comes once GHL has the transcript.</div>';
    var tr = Array.isArray(c.ai_tr) ? c.ai_tr : [];
    if (tr.length) h += '<details data-tr="' + esc(c.id) + '"' + (TROPEN[c.id] ? ' open' : '') + ' style="margin-top:6px;text-align:left;font-size:12.5px"><summary style="cursor:pointer;color:var(--ink-2)">Transcript</summary><div data-trsc="' + esc(c.id) + '" style="max-height:260px;overflow:auto;padding:6px 0;line-height:1.5">' + tr.map(function (l) { var w = l.w === 's' ? (c.ai_staff ? c.ai_staff + ' (AMA)' : 'AMA') : l.w === 'c' ? (c.ai_caller || 'Caller') : l.w === 'x' ? 'Recorded message' : 'Not sure';
      return '<div' + (l.w === 's' ? ' style="padding-left:14px"' : '') + '><span style="font-weight:600;color:' + (l.w === 's' ? '#1d6fb8' : l.w === 'c' ? 'var(--ink)' : 'var(--ink-3)') + '">' + esc(w) + ':</span> ' + esc(l.text) + '</div>'; }).join('') + '</div></details>';
    return h; }
  function callRec(c) { return c.duration > 0 ? '<div style="margin-top:6px"><button type="button" class="tx-ib" data-rec="' + esc(c.id) + '">Play recording</button></div>' : ''; }
  function cnt(b) { var C = S.counts || {}; return { open: C.open, unread: C.unread, waiting: C.waiting, mine: C.mine, staff: C.staff, spam: C.spam, fb: C.fb, ig: C.ig, calls: S.callMissed, problems: S.callProblems }[b]; }
  function socs(r) { return String((r && r.social) || '').split(',').filter(Boolean); }
  function chTag(c) { return '<span class="tx-ch ' + c + '">' + IC[c] + CH[c] + '</span>'; }
  // the channels a reply can go on: a text if there's a mobile, Messenger / Instagram if they've written there
  function chans(t) { var o = []; if (String(t.phone || '').replace(/\D/g, '').length >= 9) o.push('sms'); socs(t).forEach(function (c) { if (CH[c]) o.push(c); }); return o.length ? o : ['sms']; }
  function chanOf(t) { var o = chans(t), c = S.chan[t.id]; if (c && o.indexOf(c) >= 0) return c; if (o.indexOf(t.last_channel) >= 0 && t.last_channel !== 'sms' && (winLeft(t, t.last_channel) > 0 || o.indexOf('sms') < 0)) return t.last_channel; return o.indexOf('sms') >= 0 ? 'sms' : o[0]; }
  function winLeft(t, c) { var at = t[c + '_in_at']; return at ? 24 * 36e5 - (Date.now() - new Date(at).getTime()) : -1; }
  function draw() {
    css(); var el = S.el; if (!el) return; var C = S.counts || {};
    var nav = '<nav class="tx-nav" aria-label="Text boxes"><h2>Texts</h2>' + boxes().map(function (b) { var n = cnt(b[0]);
      return (b[0] === 'fb' ? '<div class="tx-nh">Facebook and Instagram</div>' : '') + '<button type="button" class="tx-nb" data-box="' + b[0] + '" aria-current="' + (!S.q && S.box === b[0]) + '">' + IC[b[0]] + '<span>' + b[1] + (b[0] === 'waiting' && C.waiting ? '<span class="s2">' + (C.waiting_read || 0) + ' already read</span>' : '') + '</span>' + (n ? '<span class="c">' + n + '</span>' : '') + '</button>'; }).join('') +
      '<div class="tx-sync">' + syncLine() + '</div></nav>';
    var bx = BOXES.filter(function (b) { return b[0] === S.box; })[0] || BOXES[0];
    var lc = '<section class="tx-lc"><div class="tx-srch">' + IC.search + '<input id="txQ" type="search" placeholder="Search name, mobile or words" value="' + esc(S.q) + '" aria-label="Search texts"></div>' +
      '<div class="tx-mchips">' + boxes().map(function (b) { var n = cnt(b[0]); return '<button type="button" data-box="' + b[0] + '" aria-pressed="' + (!S.q && S.box === b[0]) + '">' + b[1] + (n ? ' ' + n : '') + '</button>'; }).join('') + '</div>' +
      '<div class="tx-bh"><b>' + esc(S.q ? 'Search results' : bx[1]) + '</b>' + (S.q ? '' : S.box === 'waiting' ? 'the family texted last' : S.box === 'snoozed' ? 'they come back on their own' : S.box === 'spam' ? 'marked spam, or caught by the spam filter; press Not spam to put one back' : S.box === 'done' ? 'recently done first' : S.box === 'fb' ? 'Messenger messages from GHL, newest first' : S.box === 'ig' ? 'Instagram messages from GHL, newest first' : S.box === 'problems' ? 'calls the AI thinks need a look, newest first' + alertLine() : S.box === 'calls' ? 'GHL calls, newest first' + (S.callMissed ? ' · ' + S.callMissed + ' missed today' : '') : 'newest first') + '</div>' +
      '<div class="tx-list" id="txList">' + (S.rows.length ? S.rows.map((S.box === 'calls' || S.box === 'problems') && !S.q ? callRow : row).join('') + (S.more ? '<div class="tx-empty"><button type="button" class="tx-ib" id="txMore">Show more</button></div>' : '') :
        '<div class="tx-empty">' + (S.busy ? 'Loading…' : S.q ? 'No texts match “' + esc(S.q) + '”.' : S.box === 'waiting' ? 'Nothing waiting for a reply.' : S.box === 'snoozed' ? 'Nothing snoozed. Press Snooze on a conversation to hide it till later.' : S.box === 'spam' ? 'No spam. Press Spam on a conversation to move it here.' : S.box === 'unread' ? 'All read.' : S.box === 'problems' ? 'No problem calls. Each answered call gets an AI summary once GHL has its transcript, and any that sound like a problem show here.' : S.box === 'calls' ? 'No calls yet. Calls show here as GHL logs them (new calls from 16 December).' : S.box === 'fb' || S.box === 'ig' ? (S.sync && S.sync.socialLeft ? 'Bringing in ' + CH[S.box] + ' messages from GHL. They show here as each conversation is read.' : 'No ' + CH[S.box] + ' messages.') : 'Nothing here.') + '</div>') + '</div></section>';
    var th = '<section class="tx-th" id="txTh">' + (S.open ? thread() : S.to ? '<div class="tx-blank"><div role="status">' + (S.to.err ? esc(S.to.err) + '<div style="margin-top:12px"><button type="button" class="tx-ib" id="txToX">See all texts</button></div>' : 'Opening the conversation' + (S.to.name ? ' with ' + esc(S.to.name) : '') + '…') + '</div></div>' : '<div class="tx-blank"><div>Pick a conversation<div class="tx-kbd"><kbd>j</kbd> <kbd>k</kbd> move · <kbd>Enter</kbd> open · <kbd>e</kbd> done · <kbd>u</kbd> unread · <kbd>/</kbd> search</div></div></div>') + '</section>';
    var sd = '<aside class="tx-side" id="txSide">' + (S.open ? side() : '') + '</aside>';
    var scroll = el.querySelector('#txList') ? el.querySelector('#txList').scrollTop : 0; var mOld = el.querySelector('#txMsgs'), mTop = mOld ? mOld.scrollTop : null, mOpen = !!(mOld && mOld.querySelector('details[data-tr][open]'));
    var ta = document.activeElement, keep = ta && ta.id === 'txText' && S.drawn === S.open ? [ta.selectionStart, ta.selectionEnd] : null; S.drawn = S.open; // 29 Dec 2026: messages arriving don't take the cursor out of the typing box
    el.innerHTML = '<div class="tx-wrap"><div class="tx' + (S.open || S.to ? ' op' : '') + (S.side ? ' sideon' : ' noside') + (S.drawer && S.open ? ' drawer' : '') + '">' + nav + lc + th + sd + '</div></div>';
    var L = el.querySelector('#txList'); if (L) L.scrollTop = scroll;
    wire(); var mNew = el.querySelector('#txMsgs'); if (mOpen && mNew && mTop != null) mNew.scrollTop = mTop; else bottom(); if (keep) { var tn = el.querySelector('#txText'); if (tn) { tn.focus(); try { tn.setSelectionRange(keep[0], keep[1]); } catch (e) {} } } trKeep(el); // keep your place while a transcript is open
  }
  function bottom() { var m = S.el && S.el.querySelector('#txMsgs'); if (m) m.scrollTop = m.scrollHeight; }
  function syncLine() { var y = S.sync || {}, t = (S.counts && S.counts.total) || 0;
    return t.toLocaleString() + ' conversations' + (y.socialLeft ? '<br>Adding Facebook and Instagram messages: ' + Number(y.socialLeft).toLocaleString() + ' conversations to go' : '') + (y.histDone ? '' : '<br>Importing the full history from GHL: ' + (y.histConvs || 0).toLocaleString() + ' listed' + (y.left ? ', ' + Number(y.left).toLocaleString() + ' to read' : '')) + '<br>New texts every 2 minutes'; }
  function row(r, i) {
    var un = !!r.unread && r.status !== 'spam', need = r.last_in && r.status !== 'done' && r.status !== 'spam', pre = r.last_in ? '' : (r.last_auto ? 'Auto: ' : 'You: '), sc = socs(r);
    return '<div class="tx-row' + (S.open === r.id ? ' on' : '') + (i === S.cur && S.open !== r.id ? ' kb' : '') + (un ? ' un' : '') + '" data-id="' + esc(r.id) + '" data-i="' + i + '">' + av(r.name || r.phone) +
      '<div style="min-width:0"><div class="tx-r1"><span class="tx-nm">' + esc(r.name || phone(r.phone) || 'Unknown') + '</span><span class="tx-tm">' + when(r.last_at) + '</span></div>' +
      '<div class="tx-r2"><div class="tx-sn">' + esc(pre + (r.last_body || '')) + '</div>' + (un ? '<span class="tx-bd" title="Unread"></span>' : '') + '</div>' +
      ((need || r.handler || r.status === 'done' || r.status === 'snoozed' || r.status === 'spam' || sc.length) ? '<div class="tx-tags">' + sc.map(chTag).join('') + (need ? '<span class="tx-tg need">Reply needed</span>' : '') + (r.handler && r.status !== 'done' ? '<span class="tx-tg">' + esc(first(r.handler)) + '</span>' : '') + (r.status === 'done' ? '<span class="tx-tg dn">Done</span>' : '') + (r.status === 'snoozed' ? '<span class="tx-tg dn">' + esc(snzTxt(r)) + '</span>' : '') + (r.status === 'spam' ? '<span class="tx-tg dn" title="' + esc(r.spam_why || '') + '">Spam' + (r.spam_by ? ': ' + esc(r.spam_by === 'Spam filter' ? (r.spam_why || 'filter') : first(r.spam_by)) : '') + '</span>' : '') + '</div>' : '') + '</div></div>';
  }
  function thread() {
    var t = S.th && S.th.thread; if (!t) return '<div class="tx-blank">Loading…</div>';
    var items = (S.th.msgs || []).map(function (m) { return { k: 'm', at: m.at, m: m }; }).concat((S.th.notes || []).map(function (n) { return { k: 'n', at: n.at, n: n }; })).concat((S.th.calls || []).map(function (c) { return { k: 'c', at: c.at, c: c }; })).sort(function (a, b) { return new Date(a.at) - new Date(b.at); });
    var out = '', lastDay = '', prev = null;
    items.forEach(function (x, i) {
      var d = dayLabel(x.at); if (d !== lastDay) { out += '<div class="tx-day">' + esc(d) + '</div>'; lastDay = d; prev = null; }
      if (x.k === 'c') { var ct = callTxt(x.c); out += '<div class="tx-note" style="text-align:center;background:none;border:0' + (ct.miss ? ';color:#c0392b' : '') + '">' + IC.calls.replace('width="18" height="18"', 'width="14" height="14" style="vertical-align:-2px"') + ' ' + esc(ct.t) + ' · ' + clock(x.at) + (x.c.by_name ? ' · ' + esc(first(x.c.by_name)) : '') + callRec(x.c) + callAi(x.c) + '</div>'; prev = null; return; }
      if (x.k === 'n') { out += '<div class="tx-note"><b>Team note</b> · ' + esc(x.n.by_name) + ', ' + clock(x.at) + '<br>' + esc(x.n.text) + '</div>'; prev = null; return; }
      var m = x.m, dir = m.dir === 'in' ? 'in' : 'out', nx = items[i + 1], nm = nx && nx.k === 'm' ? nx.m : null;
      var gap = prev && (prev.dir !== m.dir || new Date(m.at) - new Date(prev.at) > 10 * 60000);
      var mc = m.channel || 'sms', last = !nm || nm.dir !== m.dir || new Date(nm.at) - new Date(m.at) > 10 * 60000 || dayLabel(nm.at) !== d || (nm.dir === 'out' && !!nm.auto !== !!m.auto) || (nm.channel || 'sms') !== mc;
      var files = Array.isArray(m.files) ? m.files.map(function (u, k) { var ex = (/\.([a-z0-9]{2,5})(?:\?|$)/i.exec(u) || [])[1] || '', im = /^(png|jpe?g|gif|webp|heic)$/i.test(ex), vd = /^(mp4|mov|webm)$/i.test(ex);
        return (m.body || k ? '<br>' : '') + '<a href="' + esc(u) + '" target="_blank" rel="noopener" data-pvu="' + esc(u) + '">' + (im ? '<img src="' + esc(u) + '" alt="Picture" loading="lazy" onerror="this.replaceWith(\'Open the picture\')" style="max-width:220px;max-height:220px;border-radius:8px;display:block;margin-top:4px">' : vd ? 'Play the video' : /^pdf$/i.test(ex) ? 'Open the PDF' : 'Picture or file') + '</a>'; }).join('') : '';
      out += '<div class="tx-b ' + dir + (mc !== 'sms' ? ' ' + mc : '') + (m.auto ? ' auto' : '') + (last ? ' last' : '') + (gap ? ' gap' : '') + '">' + esc(m.body) + files + '</div>';
      if (last) { var who = dir === 'in' ? '' : (m.auto ? (/bulk|campaign/i.test(m.source) ? 'Bulk text' : /workflow|automation|trigger/i.test(m.source) ? 'GHL workflow' : 'AMA system') : esc(first(m.by_name) || 'AMA'));
        out += '<div class="tx-meta ' + dir + '">' + clock(m.at) + (mc !== 'sms' ? ' · ' + CH[mc] : '') + (who ? ' · ' + who : '') + (m.status && /fail|undeliver/i.test(m.status) ? ' · <span class="bad">Not delivered</span> · <button type="button" class="link tx-why" data-why="' + esc(m.id) + '" style="font-size:inherit;padding:0">Why?</button>' + (S.why[m.id] ? '<div class="tx-whyt" style="margin-top:4px;padding:8px 10px;border-radius:10px;background:var(--panel-2);border:1px solid var(--line);color:var(--ink);font-size:13px;max-width:420px;margin-left:auto;text-align:left">' + esc(S.why[m.id]) + '</div>' : '') : '') + '</div>'; }
      prev = m;
    });
    var mine = t.handler && first(t.handler).toLowerCase() === me();
    var hd = '<div class="tx-hd"><button type="button" class="tx-ib icon tx-bk" id="txBack" aria-label="Back">' + IC.back + '</button>' + av(t.name || t.phone, 36) +
      '<div class="who"><div class="nm">' + esc(t.name || phone(t.phone)) + '</div><div class="ph">' + esc([phone(t.phone)].concat(socs(t).map(function (c) { return CH[c]; })).filter(Boolean).join(' · ')) + (t.handler ? ' · ' + esc(first(t.handler)) + ' has it' : '') + '</div></div><div class="acts">' +
      (true ? (S.fam[t.id] && window.AMAOS_OPEN_FAMILY ? '<button type="button" class="tx-ib" id="txFam2">Family card</button>' : '') +
        '<a class="tx-ib" href="' + ghlCall(t.id) + '" target="_blank" rel="noopener" title="Opens this conversation in GHL: press the phone icon there to call">' + IC.calls + ' Call in GHL</a>' : '') +
      '<button type="button" class="tx-ib hide-s" data-op="unread" title="Mark as unread (u)">Mark unread</button>' +
      (t.status === 'spam' ? '<button type="button" class="tx-ib" data-op="notspam" title="Not spam: back to Open">Not spam</button>' : '<button type="button" class="tx-ib" data-op="spam" title="Spam: move to the Spam box (their next message goes there too)">' + IC.spam + ' Spam</button>') +
      '<button type="button" class="tx-ib hide-s" data-op="' + (mine ? 'drop' : 'take') + '">' + (mine ? 'Let go' : 'Assign to me') + '</button>' +
      (t.status === 'snoozed' ? '<button type="button" class="tx-ib" data-op="undone" title="Wake it now">' + esc(snzTxt(t)) + ' · Wake</button>' : t.status === 'done' ? '' : '<button type="button" class="tx-ib" id="txSnz" title="Snooze (z)" aria-haspopup="true">Snooze</button>') +
      '<button type="button" class="tx-ib ' + (t.status === 'done' ? 'ok' : 'pri') + '" data-op="' + (t.status === 'done' ? 'undone' : 'done') + '" title="Done (e)">' + (t.status === 'done' ? IC.done + ' Done' : 'Mark done') + '</button>' +
      '<button type="button" class="tx-ib icon" id="txSideT" title="Family details" aria-label="Family details">' + IC.side + '</button></div></div>';
    var ch = chanOf(t), soc = ch !== 'sms', wl = soc ? winLeft(t, ch) : 1, shut = soc && wl <= 0, os = chans(t);
    var d = S.draft[t.id] || '', sg = segs(d), bad = !soc && EMOJI.test(d), fn = first(t.name);
    var chs = (os.length > 1 || soc) ? '<div class="tx-chs">Reply by ' + os.map(function (c) { return '<button type="button" data-ch="' + c + '" aria-pressed="' + (c === ch) + '">' + (IC[c] || IC.waiting) + CH[c] + '</button>'; }).join('') +
      (soc ? '<span class="tx-win' + (shut || wl < 2 * 36e5 ? ' bad' : '') + '">' + (shut ? 'Closed: ' + CH[ch] + ' only allows replies within 24 hours of their last message' : 'Reply window: ' + (wl >= 36e5 ? Math.floor(wl / 36e5) + ' h ' : '') + Math.max(1, Math.floor(wl % 36e5 / 6e4)) + ' min left') + '</span>' : '') + '</div>' : '';
    var cmp = '<div class="tx-cmp">' + (S.pending && S.pending.id === t.id ? '<div class="tx-undo">Sending to ' + esc(fn || phone(t.phone)) + (S.pending.ch && S.pending.ch !== 'sms' ? ' on ' + CH[S.pending.ch] : '') + ' in <b id="txCd">' + S.pending.left + '</b>…<button type="button" id="txUndo">Undo</button></div>' : '') +
      (S.sug && S.sug.id === t.id ? sugCard() : '') +
      (S.canSend ? chs + '<div class="tx-cbox"><textarea id="txText" rows="1" placeholder="' + (soc ? 'Message ' + esc(fn || 'them') + ' on ' + CH[ch] : 'Text ' + esc(fn || 'them')) + '">' + esc(d) + '</textarea><button type="button" class="tx-sd" id="txSend" aria-label="Send"' + (!d.trim() || bad || shut ? ' disabled' : '') + '>' + IC.send + '</button></div>' +
        '<div class="tx-cf"><span id="txCnt" class="' + (bad || (!soc && sg.parts > 3) ? 'bad' : '') + '">' + (soc ? (d.length ? d.length + ' characters' : '') : cnt2(d)) + '</span><span class="sp"></span>' + (!soc && window.AMA_LINKS && window.AMA_LINKS.on() ? '<button type="button" class="tx-ai" id="txLinks">Send a link</button>' : '') + '<button type="button" class="tx-ai" id="txSuggest"' + (S.sug && S.sug.busy ? ' disabled' : '') + '>' + IC.spark + ' Suggest a reply</button><button type="button" class="tx-ai" id="txTidy"' + (S.sug && S.sug.busy || !d.trim() ? ' disabled' : '') + ' title="' + (d.trim() ? 'Polish what you wrote' : 'Type your reply first') + '">' + IC.spark + ' Edit with AI</button><span>' + (soc ? 'On ' + CH[ch] : 'To ' + esc(phone(t.phone))) + ' · Enter sends</span></div>'
        : '<div class="tx-cf" style="font-size:13px">Replying from AMA OS is being checked by Mark first. Reply in GHL for now, or add a team note on the right.</div>') + '</div>';
    return hd + '<div class="tx-msgs" id="txMsgs">' + (out || '<div class="tx-blank">' + (S.th.stub ? 'Loading messages…' : 'No texts yet.') + '</div>') + '</div>' + cmp;
  }
  function plain(v) { return String(v).replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u2033]/g, '"').replace(/[\u2012\u2013\u2014\u2015]/g, '-').replace(/\u2026/g, '...').replace(/\u00A0/g, ' '); }
  function sugCard() { var g = S.sug;
    if (g.busy) return '<div class="tx-sug"><div class="tx-sugh">' + IC.spark + ' ' + (g.from === 'tidy' ? 'Editing your text…' : g.auto ? 'They need a reply. Writing a suggestion…' : 'Writing a suggestion…') + '</div></div>';
    if (g.error) return '<div class="tx-sug"><div class="tx-sugh">' + esc(g.error) + '</div><div class="tx-sugb"><button type="button" class="tx-ib" data-sug="close">Close</button></div></div>';
    var sg = segs(g.text || '');
    return '<div class="tx-sug"><div class="tx-sugh">' + IC.spark + ' ' + (g.from === 'tidy' ? 'Edited with AI' : 'Suggested reply') + '<span class="n">' + sg.n + ' characters · ' + sg.parts + ' text' + (sg.parts === 1 ? '' : 's') + '</span></div>' +
      '<div class="tx-sugt">' + esc(g.text) + '</div><div class="tx-sugb"><button type="button" class="tx-ib pri" data-sug="use">Use this</button><button type="button" class="tx-ib" data-sug="how" data-how="Shorter">Shorter</button><button type="button" class="tx-ib" data-sug="how" data-how="Warmer">Warmer</button><button type="button" class="tx-ib" data-sug="how" data-how="More formal">More formal</button><button type="button" class="tx-ib" data-sug="again">Try again</button><button type="button" class="tx-ib" data-sug="close">' + (g.from === 'tidy' ? 'Keep mine' : 'Close') + '</button>' + (g.auto ? '<button type="button" class="link" data-sug="autooff" style="margin-left:auto;font-size:12px;opacity:.7">Stop suggesting on its own</button>' : '') + '</div></div>'; }
  function tidy(mode, how, prev) { var tx = S.el.querySelector('#txText'), v = tx ? plain(tx.value).trim() : (S.draft[S.open] || ''), id = S.open; if (!id) return;
    mode = mode || (v ? 'edit' : 'suggest'); if (mode === 'edit' && !v) return;
    var was = S.sug && S.sug.id === id ? S.sug : {}; S.sug = { id: id, busy: true, from: mode === 'edit' ? 'tidy' : 'suggest', mode: mode, base: v, auto: mode === 'suggest' && was.auto, key: mode === 'suggest' ? was.key : '' }; draw();
    API({ op: 'tidy', id: id, mode: mode, text: v, how: how || '', prev: prev || '', channel: S.th && S.th.thread ? chanOf(S.th.thread) : 'sms' }).then(function (j) { if (!S.sug || S.sug.id !== id) return;
      S.sug = j && j.ok ? { id: id, text: j.text, from: j.from, mode: mode, base: v, auto: S.sug.auto, key: S.sug.key } : { id: id, error: (j && j.error) || 'No suggestion this time.' };
      if (S.sug.key && S.sug.text) S.sugMem[S.sug.key] = S.sug; draw(); }); }
  /* 17 Dec 2026 (Tate): when someone opens a conversation the family is waiting on, the suggested reply starts on its own
     (same AI and wording as the Suggest a reply button; nothing sends until they press Send). Kept per message, so opening it again costs nothing. */
  S.sugMem = {};
  function autoOn() { try { return localStorage.getItem('amaosTxAutoSug') !== '0'; } catch (e) { return true; } }
  function autoSug(id, j) { if (!autoOn() || !j || !j.ok || !j.canSend || S.open !== id) return;
    var t = j.thread || {}, m = (j.msgs || [])[0]; if (!m || m.dir !== 'in' || t.status !== 'open' || (S.draft[id] || '').trim() || (S.sug && S.sug.id === id)) return;
    if (Date.now() - new Date(m.at) > 7 * 864e5) return;
    var key = id + '|' + m.id; if (S.sugMem[key]) { S.sug = S.sugMem[key]; draw(); return; }
    S.sug = { id: id, auto: true, key: key }; tidy('suggest'); if (S.sug) { S.sug.auto = true; S.sug.key = key; draw(); } }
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
    h += '<div><h4>Conversation</h4><div style="font-size:12.5px;color:var(--ink-2);line-height:1.6">' + (t.n || 0) + (socs(t).length ? ' messages' : ' texts') + (t.status === 'done' && t.done_by ? '<br>Done by ' + esc(first(t.done_by)) + (t.done_at ? ', ' + when(t.done_at) : '') : '') + (t.handler ? '<br>' + esc(t.handler) + ' has it' : '') + '</div>' +
      '<div style="margin-top:8px"><a class="tx-ib" href="https://app.gohighlevel.com/v2/location/' + LOC + '/conversations/conversations/' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">' + IC.ext + ' Open in GHL</a></div></div>';
    return h;
  }

  function wire() {
    var el = S.el, q = el.querySelector('#txQ'), tmr;
    if (q) { q.oninput = function () { clearTimeout(tmr); tmr = setTimeout(function () { S.q = q.value.trim(); S.cur = -1; load(); }, 300); }; if (S.qFocus) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); S.qFocus = false; } }
    Array.prototype.forEach.call(el.querySelectorAll('[data-box]'), function (b) { b.onclick = function () { S.box = b.dataset.box; S.q = ''; S.cur = -1; load(); }; });
    Array.prototype.forEach.call(el.querySelectorAll('.tx-row'), function (r) { r.onclick = function () { S.cur = Number(r.dataset.i); openThread(r.dataset.id); }; r.onmouseenter = function () { prefetch(r.dataset.id); }; r.ontouchstart = function () { prefetch(r.dataset.id); }; });
    wireAlert(el);
    var mo = el.querySelector('#txMore'); if (mo) mo.onclick = function () { load(true); };
    var tox = el.querySelector('#txToX'); if (tox) tox.onclick = function () { S.to = null; draw(); };
    var bk = el.querySelector('#txBack'); if (bk) bk.onclick = function () { S.open = null; S.th = null; draw(); };
    var st = el.querySelector('#txSideT'); if (st) st.onclick = function () { var w = S.el.querySelector('.tx-wrap'); if (w && w.clientWidth < 1300) { S.drawer = !S.drawer; draw(); return; } S.side = !S.side; try { localStorage.setItem('amaosTxSide', S.side ? '1' : '0'); } catch (e) {} draw(); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-op]'), function (b) { b.onclick = function () { act(b.dataset.op); }; });
    Array.prototype.forEach.call(el.querySelectorAll('[data-why]'), function (b) { b.onclick = function () { var mid = b.dataset.why; S.why[mid] = 'Asking GHL…'; draw();
      API({ op: 'why', mid: mid }).then(function (j) { S.why[mid] = j && j.ok ? j.why + (j.code ? ' (code ' + j.code + ')' : '') : (j && j.error) || 'Could not get the reason.'; draw(); }); }; });
    var x0; if ((x0 = el.querySelector('#txSnz'))) x0.onclick = function (e) { e.stopPropagation(); snzMenu(x0); };
    var tx = el.querySelector('#txText'), sd = el.querySelector('#txSend'), cn = el.querySelector('#txCnt');
    var grow = function () { if (!tx) return; tx.style.height = 'auto'; tx.style.height = Math.min(110, tx.scrollHeight) + 'px'; };
    if (tx) { grow(); tx.oninput = function () { var pv = plain(tx.value); if (pv !== tx.value) { var c0 = tx.selectionStart, d0 = tx.value.length - pv.length; tx.value = pv; try { tx.setSelectionRange(c0 - d0, c0 - d0); } catch (e) {} } S.draft[S.open] = tx.value; grow(); var th0 = S.th && S.th.thread, c0 = th0 ? chanOf(th0) : 'sms', so0 = c0 !== 'sms'; if (cn) { cn.textContent = so0 ? (tx.value.length ? tx.value.length + ' characters' : '') : cnt2(tx.value); cn.className = !so0 && (EMOJI.test(tx.value) || segs(tx.value).parts > 3 || segs(tx.value).uni) ? 'bad' : ''; } if (sd) sd.disabled = !tx.value.trim() || (!so0 && EMOJI.test(tx.value)) || (so0 && winLeft(th0, c0) <= 0); var eb = S.el.querySelector('#txTidy'); if (eb && !(S.sug && S.sug.busy)) eb.disabled = !tx.value.trim(); };
      tx.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } }; if (S.replyFocus) { tx.focus(); S.replyFocus = false; } }
    if (sd) sd.onclick = send;
    Array.prototype.forEach.call(el.querySelectorAll('[data-ch]'), function (b) { b.onclick = function () { if (S.open) { S.chan[S.open] = b.dataset.ch; S.replyFocus = true; draw(); } }; });
    var ti = el.querySelector('#txTidy'); if (ti) ti.onclick = function () { tidy('edit'); };
    var lkb = el.querySelector('#txLinks'); if (lkb) lkb.onclick = function () { var id = S.open, t = (S.th && S.th.thread) || {}; window.AMA_LINKS.open({ name: t.name, phone: phone(t.phone), use: function (v) { putIn(id, v); if (S.open === id) draw(); } }); };
    var sgb = el.querySelector('#txSuggest'); if (sgb) sgb.onclick = function () { tidy('suggest'); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-sug]'), function (b) { b.onclick = function () { var a = b.dataset.sug;
      if (a === 'autooff') { try { localStorage.setItem('amaosTxAutoSug', '0'); } catch (e) {} S.sug = null; draw(); if (window.AMAOS_TOAST) window.AMAOS_TOAST('Suggestions now only come when you press Suggest a reply.', function () { try { localStorage.removeItem('amaosTxAutoSug'); } catch (e) {} }); return; }
      if (a === 'use' && S.sug) { S.draft[S.open] = S.sug.text; S.sug = null; S.replyFocus = true; draw(); return; }
      if (a === 'again' && S.sug) { tidy(S.sug.mode); return; }
      if (a === 'how' && S.sug) { tidy(S.sug.mode, b.dataset.how, S.sug.text); return; }
      S.sug = null; draw(); }; });
    var un = el.querySelector('#txUndo'); if (un) un.onclick = function () { if (S.pending) { clearInterval(S.pending.iv); S.draft[S.pending.id] = S.pending.text; S.pending = null; S.replyFocus = true; draw(); } };
    var fb2 = el.querySelector('#txFam2'); if (fb2) fb2.onclick = function () { var f = S.fam[S.open]; if (f && window.AMAOS_OPEN_FAMILY) window.AMAOS_OPEN_FAMILY(f.key); };
    var fb = el.querySelector('#txFam'); if (fb) fb.onclick = function () { var f = S.fam[S.open]; if (f && window.AMAOS_OPEN_FAMILY) window.AMAOS_OPEN_FAMILY(f.key); };
    var nb = el.querySelector('#txNoteB'), nt = el.querySelector('#txNoteT'); if (nb) nb.onclick = function () { var v = (nt.value || '').trim(); if (!v) return; nb.disabled = true; API({ op: 'note', id: S.open, text: v }).then(function () { refresh(); }); };
  }
  function send() {
    var tx = S.el.querySelector('#txText'), v = tx ? plain(tx.value).trim() : '', th = S.th && S.th.thread, ch = th ? chanOf(th) : 'sms'; if (!v || (ch === 'sms' && EMOJI.test(v)) || S.pending || (ch !== 'sms' && winLeft(th, ch) <= 0)) return;
    var id = S.open; S.draft[id] = ''; S.pending = { id: id, text: v, left: 5, ch: ch };
    S.pending.iv = setInterval(function () { if (!S.pending) return; S.pending.left--; var c = S.el.querySelector('#txCd'); if (c) c.textContent = S.pending.left;
      if (S.pending.left <= 0) { var p = S.pending; clearInterval(p.iv); S.pending = null;
        API({ op: 'send', id: p.id, text: p.text, channel: p.ch }).then(function (j) { if (!j || !j.ok) { S.draft[p.id] = p.text; window.alert((j && j.error) || 'Not sent.'); } refresh(); }); draw(); } }, 1000);
    draw();
  }
  /* 17 Dec 2026 (Tate): snooze. Hides a conversation until a time, or until the family replies (their text reopens it). */
  var SZ_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function szHm(d) { var h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + (m ? ':' + (m < 10 ? '0' : '') + m : '') + (h < 12 ? 'am' : 'pm'); }
  function szWhen(d) { var n = new Date(), t = new Date(n.getFullYear(), n.getMonth(), n.getDate()), dd = new Date(d.getFullYear(), d.getMonth(), d.getDate()), days = Math.round((dd - t) / 864e5);
    return (days === 0 ? 'today ' : days === 1 ? 'tomorrow ' : days < 7 ? SZ_DAYS[d.getDay()] + ' ' : d.getDate() + '/' + (d.getMonth() + 1) + ' ') + szHm(d); }
  function snzTxt(r) { return r.snooze_until ? 'Snoozed till ' + szWhen(new Date(r.snooze_until)) : 'Snoozed till they reply'; }
  function szAt(days, h) { var d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d; }
  function snzOpts() { var n = new Date(), o = [], mon = (8 - n.getDay()) % 7 || 7;
    o.push(['In 3 hours', new Date(Date.now() + 3 * 36e5)]);
    if (n.getHours() < 16) o.push(['This evening', szAt(0, 18)]);
    o.push(['Tomorrow morning', szAt(1, 9)]);
    if (mon > 1) o.push(['Monday morning', szAt(mon, 9)]);
    o.push(['In a week', szAt(7, 9)]);
    return o; }
  function snooze(until) { var id = S.open; if (!id) return; snzShut();
    var i = S.rows.map(function (r) { return r.id; }).indexOf(id), nx = S.rows[i + 1] || S.rows[i - 1];
    API({ op: 'snooze', id: id, until: until ? until.toISOString() : '' }).then(function (j) { if (!j || !j.ok) { window.alert((j && j.error) || 'Could not snooze.'); refresh(); return; } counts();
      if (window.AMAOS_TOAST) window.AMAOS_TOAST(until ? 'Snoozed till ' + szWhen(until) + '.' : 'Snoozed till they reply.', function () { API({ op: 'undone', id: id }).then(function () { refresh(); }); }); });
    if (S.box !== 'all' && !S.q) { S.rows = S.rows.filter(function (r) { return r.id !== id; }); if (nx) { S.cur = S.rows.indexOf(nx); openThread(nx.id); } else { S.open = null; S.th = null; draw(); } }
    else { S.th.thread.status = 'snoozed'; S.th.thread.snooze_until = until ? until.toISOString() : null; draw(); } }
  function snzShut() { var m = document.getElementById('txSnzM'); if (m) m.remove(); document.removeEventListener('mousedown', snzOut, true); }
  function snzOut(e) { var m = document.getElementById('txSnzM'); if (m && !m.contains(e.target)) snzShut(); }
  function snzMenu(btn) { if (!btn) return; snzShut(); var o = snzOpts(), m = document.createElement('div'), r = btn.getBoundingClientRect();
    m.id = 'txSnzM'; m.setAttribute('role', 'menu');
    m.style.cssText = 'position:fixed;z-index:80;min-width:230px;background:var(--panel,#fff);color:var(--ink,#222);border:1px solid var(--line,#ddd);border-radius:12px;box-shadow:0 10px 28px rgba(0,0,0,.18);padding:6px;font-size:14px';
    m.style.top = Math.min(r.bottom + 6, window.innerHeight - 330) + 'px'; m.style.left = Math.max(8, Math.min(r.right - 240, window.innerWidth - 248)) + 'px';
    var bs = 'display:flex;justify-content:space-between;gap:12px;width:100%;padding:9px 10px;border:0;border-radius:8px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer';
    m.innerHTML = '<div style="padding:6px 10px 4px;font-weight:700">Snooze until…</div>' + o.map(function (x, i) { return '<button type="button" role="menuitem" data-sz="' + i + '" style="' + bs + '"><span>' + x[0] + '</span><span style="opacity:.6">' + esc(szWhen(x[1])) + '</span></button>'; }).join('') +
      '<button type="button" role="menuitem" data-sz="reply" style="' + bs + '"><span>They reply</span><span style="opacity:.6">no time</span></button>' +
      '<div style="border-top:1px solid var(--line,#eee);margin:4px 0 0;padding:8px 10px 4px"><label style="font-size:12px;opacity:.7">Pick a time</label><div style="display:flex;gap:6px;margin-top:4px"><input type="datetime-local" id="txSnzT" style="flex:1;min-width:0;padding:6px;border:1px solid var(--line,#ccc);border-radius:8px;font:inherit;background:transparent;color:inherit"><button type="button" id="txSnzGo" class="tx-ib pri">Set</button></div></div>';
    document.body.appendChild(m);
    Array.prototype.forEach.call(m.querySelectorAll('[data-sz]'), function (b) { b.onmouseenter = function () { b.style.background = 'rgba(127,127,127,.12)'; }; b.onmouseleave = function () { b.style.background = 'none'; };
      b.onclick = function () { snooze(b.dataset.sz === 'reply' ? null : o[+b.dataset.sz][1]); }; });
    m.querySelector('#txSnzGo').onclick = function () { var v = m.querySelector('#txSnzT').value, d = v ? new Date(v) : null; if (!d || isNaN(+d) || +d < Date.now() + 60000) { window.alert('Pick a time later than now.'); return; } snooze(d); };
    m.onkeydown = function (e) { var it = Array.prototype.slice.call(m.querySelectorAll('[data-sz]')), i = it.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.stopPropagation(); snzShut(); btn.focus(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); (it[(i + (e.key === 'ArrowDown' ? 1 : it.length - 1)) % it.length] || it[0]).focus(); } };
    setTimeout(function () { document.addEventListener('mousedown', snzOut, true); var f = m.querySelector('[data-sz]'); if (f) f.focus(); }, 0); }
  function act(op) { var id = S.open; if (!id) return;
    if (op === 'done') { var i = S.rows.map(function (r) { return r.id; }).indexOf(id), nx = S.rows[i + 1] || S.rows[i - 1];
      API({ op: 'done', id: id }).then(function () { counts(); if (window.AMAOS_TOAST) window.AMAOS_TOAST('Marked done.', function () { API({ op: 'undone', id: id }).then(function () { refresh(); }); }); }); // 17 Dec 2026: with Undo
      if (S.box !== 'all' && S.box !== 'done' && !S.q) { S.rows = S.rows.filter(function (r) { return r.id !== id; }); if (nx) { S.cur = S.rows.indexOf(nx); openThread(nx.id); } else { S.open = null; S.th = null; draw(); } }
      else { S.th.thread.status = 'done'; draw(); } return; }
    if (op === 'snooze') return snzMenu(S.el.querySelector('#txSnz'));
    if (op === 'spam' || op === 'notspam') { var j2 = S.rows.map(function (r) { return r.id; }).indexOf(id), nx2 = S.rows[j2 + 1] || S.rows[j2 - 1]; // 18 Dec 2026 (Tate): Spam, with Undo
      API({ op: op, id: id }).then(function () { counts(); if (window.AMAOS_TOAST) window.AMAOS_TOAST(op === 'spam' ? 'Moved to Spam.' : 'Not spam: back in Open.', function () { API({ op: op === 'spam' ? 'notspam' : 'spam', id: id }).then(function () { refresh(); }); }); });
      S.rows = S.rows.filter(function (r) { return r.id !== id; }); if (nx2 && S.rows.indexOf(nx2) >= 0) { S.cur = S.rows.indexOf(nx2); openThread(nx2.id); } else { S.open = null; S.th = null; draw(); } return; }
    if (op === 'undone' && S.th && S.th.thread && S.th.thread.status === 'snoozed' && S.box === 'snoozed') { API({ op: 'undone', id: id }).then(function () { refresh(); }); S.rows = S.rows.filter(function (r) { return r.id !== id; }); S.open = null; S.th = null; draw(); return; }
    if (op === 'unread') { API({ op: 'unread', id: id }).then(function () { refresh(); }); S.open = null; S.th = null; draw(); return; }
    API({ op: op, id: id }).then(function () { refresh(); }); }
  function counts() { API({ op: 'list', box: S.box === 'calls' || S.box === 'problems' ? 'open' : S.box, q: S.q, limit: 1 }).then(function (j) { if (j && j.ok) { S.counts = j.counts || {}; S.sync = j.sync || {}; S.canSend = !!j.canSend; draw(); } });
    if (S.box !== 'calls' && S.box !== 'problems') API({ op: 'calls', limit: 1 }).then(function (j) { if (j && j.ok) { S.callMissed = (j.counts || {}).missed || 0; S.callProblems = (j.counts || {}).problems || 0; draw(); } }); }
  // 17 Dec 2026 (Tate: "faster-feeling screens"): the last list shown for each box comes up at once (kept for this tab only), then the fresh one replaces it
  var LC = {}; function lcKey(k) { return 'amaosLC_tx_' + k; }
  function lcGet(k) { if (LC[k]) return LC[k]; try { var v = JSON.parse(sessionStorage.getItem(lcKey(k)) || 'null'); if (v) LC[k] = v; return v; } catch (e) { return null; } }
  function lcPut(k, v) { LC[k] = v; try { sessionStorage.setItem(lcKey(k), JSON.stringify(v)); } catch (e) {} }
  function loadCalls(more) {
    return API({ op: 'calls', box: S.box === 'problems' ? 'problems' : undefined, offset: more ? S.rows.length : 0, limit: 60 }).then(function (j) { S.busy = false; if (!j || !j.ok) { if (!S.rows.length) draw(); return; }
      var rows = (j.rows || []).map(function (c) { return Object.assign({}, c, { call_id: c.id, id: c.conv_id }); });
      S.rows = more ? S.rows.concat(rows) : rows; if (!more) lcPut(S.box, { rows: rows }); S.more = rows.length === 60; S.callMissed = (j.counts || {}).missed || 0; S.callProblems = (j.counts || {}).problems || 0; draw(); });
  }
  // who gets the problem-call alerts (Mark and Tate set it; off until they switch it on)
  var ALERT_WHO = ['Mark', 'Sarah', 'Tate']; // Tate: "only mark, sarah and me"
  function alertLine() { var a = S.alert; if (!a) return ''; var on = a.on && (a.people || []).length;
    return '<div style="margin-top:6px;font-size:12.5px">' + (on ? 'Alerts go to ' + esc(a.people.map(function (x) { return x.charAt(0).toUpperCase() + x.slice(1); }).join(', ')) : 'Alerts are off') + (a.canSet ? ' · <button type="button" class="tx-ib" id="txAlertSet" style="padding:2px 8px">Change</button>' : '') + '</div>' +
      (S.alertEdit ? '<div style="margin-top:6px;font-size:12.5px;display:flex;flex-wrap:wrap;gap:8px;align-items:center"><label><input type="checkbox" id="txAlOn"' + (a.on ? ' checked' : '') + '> Alerts on</label>' +
        ALERT_WHO.map(function (n) { return '<label><input type="checkbox" data-alp="' + n + '"' + ((a.people || []).indexOf(n.toLowerCase()) >= 0 ? ' checked' : '') + '> ' + n + '</label>'; }).join('') + '<button type="button" class="tx-ib" id="txAlSave" style="padding:2px 8px">Save</button></div>' : ''); }
  function loadAlert() { API({ op: 'callalert' }).then(function (j) { if (j && j.ok) { S.alert = j; draw(); } }); }
  function wireAlert(el) {
    var b = el.querySelector('#txAlertSet'); if (b) b.onclick = function () { S.alertEdit = !S.alertEdit; draw(); };
    var sv = el.querySelector('#txAlSave'); if (sv) sv.onclick = function () { var ppl = Array.prototype.filter.call(el.querySelectorAll('[data-alp]'), function (x) { return x.checked; }).map(function (x) { return x.dataset.alp; });
      sv.disabled = true; API({ op: 'callalert', set: true, on: !!(el.querySelector('#txAlOn') || {}).checked, people: ppl }).then(function (j) { if (j && j.ok) { S.alertEdit = false; loadAlert(); } else { sv.disabled = false; alert((j && j.error) || 'Could not save.'); } }); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-rec]'), function (r) { r.onclick = function () { var id = r.dataset.rec; r.disabled = true; r.textContent = 'Getting the recording…';
      window.AMAOS_BLOB({ act: 'texts', op: 'callaudio', id: id }).then(function (bl) { var a = document.createElement('audio'); a.controls = true; a.autoplay = true; a.style.cssText = 'width:100%;max-width:360px;margin-top:6px'; a.src = URL.createObjectURL(bl); r.replaceWith(a); })
        .catch(function (e) { r.disabled = false; r.textContent = 'Play recording'; alert(String((e && e.message) || e || 'No recording.')); }); }; }); }
  function load(more) {
    var ck = S.box + '|' + (S.q || ''), cached = !more ? lcGet(ck) : null;
    S.busy = !cached; if (!more) { S.rows = cached ? cached.rows.slice() : []; S.more = true; } draw();
    if ((S.box === 'calls' || S.box === 'problems') && !S.q) { if (!more) { var cc = lcGet(S.box); S.rows = cc ? cc.rows.slice() : []; S.busy = !cc; draw(); } counts(); if (S.box === 'problems' && !S.alert) loadAlert(); return loadCalls(more); }
    return API({ op: 'list', box: S.box, q: S.q, offset: more ? S.rows.length : 0, limit: 50 }).then(function (j) { S.busy = false; if (!j || !j.ok) { S.el.innerHTML = '<p class="note">' + esc((j && j.error) || 'Texts could not load.') + '</p>'; return; }
      S.rows = more ? S.rows.concat(j.rows || []) : (j.rows || []); S.more = (j.rows || []).length === 50; if (!more) lcPut(ck, { rows: j.rows || [] }); S.counts = j.counts || {}; S.sync = j.sync || {}; S.canSend = !!j.canSend; draw();
      if (!more && S.autoOne) { S.autoOne = false; if (S.rows.length === 1) { S.cur = 0; openThread(S.rows[0].id); } }
      if (!more) S.rows.slice(0, 8).forEach(function (r) { prefetch(r.id); }); });
  }
  // 15 Dec 2026 (Tate: "why does it take so long to load the message"): a conversation opens at once from what's already here
  // (opened before, or fetched ahead for the top of the list and on hover), then the fresh copy replaces it a moment later.
  function prefetch(id) { if (!id || S.tc[id] || S.tcBusy[id]) return; S.tcBusy[id] = 1;
    API({ op: 'thread', id: id, peek: true }).then(function (j) { delete S.tcBusy[id]; if (j && j.ok) { S.tc[id] = j; if (S.open === id && (!S.th || S.th.stub)) { S.th = j; draw(); } } }, function () { delete S.tcBusy[id]; }); }
  function openThread(id, peek) {
    S.to = null; S.drawer = false; S.open = id; var row = S.rows.filter(function (r) { return r.id === id; })[0];
    S.th = S.tc[id] ? Object.assign({}, S.tc[id], { thread: Object.assign({}, S.tc[id].thread, row ? { status: row.status, handler: row.handler } : {}) }) : row ? { stub: true, thread: row, msgs: [], notes: [] } : null; draw();
    API({ op: 'thread', id: id, peek: !!peek }).then(function (j) { if (j && j.ok) S.tc[id] = j; if (S.open !== id) return; S.th = j && j.ok ? j : (S.th && !S.th.stub ? S.th : { thread: { id: id, name: 'Could not load' }, msgs: [] }); S.canSend = !!(j && j.canSend);
      if (!peek) S.rows.forEach(function (r) { if (r.id === id) r.unread = false; }); draw(); if (!peek) { counts(); autoSug(id, j); } });
    if (S.fam[id] === undefined) API({ op: 'family', id: id }).then(function (j) { S.fam[id] = j && j.ok ? j.family : null; if (S.open === id) { if (S.fam[id]) { draw(); return; } var sd = S.el.querySelector('#txSide'); if (sd) { sd.innerHTML = side(); wire(); } } });
  }
  function refresh() { var id = S.open; if ((S.box === 'calls' || S.box === 'problems') && !S.q) { return Promise.all([loadCalls(), id ? API({ op: 'thread', id: id }) : null]).then(function (r) { if (id && r[1] && r[1].ok) { S.tc[id] = r[1]; if (S.open === id) S.th = r[1]; draw(); } }); }
    return Promise.all([API({ op: 'list', box: S.box, q: S.q, limit: Math.max(50, S.rows.length) }), id ? API({ op: 'thread', id: id }) : null]).then(function (r) {
    if (r[0] && r[0].ok) { S.rows = r[0].rows || []; S.counts = r[0].counts || {}; S.sync = r[0].sync || {}; }
    if (id && r[1] && r[1].ok) { S.tc[id] = r[1]; if (S.open === id) S.th = r[1]; } draw(); }); }
  document.addEventListener('keydown', function (e) {
    if (!S.el || !S.el.isConnected || S.el.closest('[hidden]')) return; var a = document.activeElement, typing = a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable);
    if (e.key === 'Escape') { if (typing) { a.blur(); return; } if (S.open) { S.open = null; S.th = null; draw(); } return; }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return; var k = e.key;
    if (k === '/') { e.preventDefault(); var q = S.el.querySelector('#txQ'); if (q) q.focus(); return; }
    if (k === 'j' || k === 'ArrowDown' || k === 'k' || k === 'ArrowUp') { if (!S.rows.length) return; e.preventDefault(); var dn = k === 'j' || k === 'ArrowDown';
      S.cur = Math.max(0, Math.min(S.rows.length - 1, (S.cur < 0 ? (dn ? -1 : 1) : S.cur) + (dn ? 1 : -1))); openThread(S.rows[S.cur].id, true);
      var r = S.el.querySelector('.tx-row[data-i="' + S.cur + '"]'); if (r) r.scrollIntoView({ block: 'nearest' }); return; }
    if (k === 'Enter' && S.cur >= 0 && S.rows[S.cur]) { e.preventDefault(); if (S.open === S.rows[S.cur].id) API({ op: 'read', id: S.open }).then(counts); else openThread(S.rows[S.cur].id); S.replyFocus = true; draw(); return; }
    if (k === 'z' && S.open && S.th && S.th.thread && S.th.thread.status === 'open') { e.preventDefault(); snzMenu(S.el.querySelector('#txSnz')); return; }
    if (k === 'e' && S.open) { e.preventDefault(); act(S.th && S.th.thread && S.th.thread.status === 'done' ? 'undone' : 'done'); return; }
    if (k === 'u' && S.open) { e.preventDefault(); act('unread'); return; }
    if (k === 'r' && S.open) { e.preventDefault(); var t = S.el.querySelector('#txText'); if (t) t.focus(); return; }
  });
  var poll = null;
  window.AMA_TEXTS_OPEN_CONV = function (id, text) { S.want = id; if (text) putIn(id, text); };
  // 29 Dec 2026 (Tate): Send a link (calllinks.js): the text goes in the box as an SMS, after anything already typed there. Nothing sends until Send.
  function putIn(id, text) { var d = (S.draft[id] || '').trim(); S.draft[id] = d ? d + '\n' + text : text; S.chan[id] = 'sms'; S.replyFocus = true; }
  // 29 Dec 2026 (Tate: "make text opens up a convo in texts"): the Text button on a family opens their conversation, ready to type
  window.AMA_TEXTS_TO = function (phone, name, text) { S.wantTo = { phone: String(phone || ''), name: String(name || ''), text: String(text || '') }; };
  function openTo(w) { S.box = 'all'; S.q = ''; S.open = null; S.th = null; S.cur = -1; S.to = w; load();
    API({ op: 'to', phone: w.phone }).then(function (j) { if (S.to !== w) return; if (j && j.ok) { S.replyFocus = true; if (w.text) putIn(j.id, w.text); openThread(j.id); } else { w.err = (j && j.error) || 'The conversation could not be opened.'; draw(); } },
      function () { if (S.to === w) { w.err = 'The conversation could not be opened. Check the internet and try again.'; draw(); } }); }
  window.AMA_TEXTS_SEARCH = function (q, one) { S.wantQ = String(q || ''); S.wantOne = !!one; }; // 17 Dec 2026: from the Ctrl+K search (one: open it if there's just one)
  window.AMA_TEXTS_BOX = function (b) { S.wantBox = String(b || ''); }; // 17 Dec 2026: the bell opens a box (calls, missed, problems)
  window.AMA_TEXTS = { open: function (el) { S.el = el; try { S.side = localStorage.getItem('amaosTxSide') !== '0'; } catch (e) {} S.to = null; if (S.wantBox) { S.box = S.wantBox; S.wantBox = ''; S.q = ''; S.open = null; S.th = null; S.cur = -1; } if (S.wantQ) { S.q = S.wantQ; S.wantQ = ''; S.open = null; S.th = null; S.cur = -1; S.autoOne = S.wantOne; S.wantOne = false; } if (S.want) { var w = S.want; S.want = null; S.box = 'calls'; S.q = ''; load().then(function () { openThread(w); }); } else if (S.wantTo) { var wt = S.wantTo; S.wantTo = null; openTo(wt); } else load(); clearInterval(poll);
    poll = setInterval(function () { if (S.el && S.el.isConnected && !S.el.closest('[hidden]') && !document.hidden && !S.pending) { var a = document.activeElement; if (!(a && (a.id === 'txText' || a.id === 'txNoteT' || a.id === 'txQ'))) refresh(); } }, 15000); } };
  var t0 = document.getElementById('tabTexts'); if (t0 && !t0.hidden) window.AMA_TEXTS.open(t0);
})();
/* 18 Dec 2026 (Tate): pictures and files in a text open in the preview (email.js AMA_PREVIEW) instead of a new tab */
document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[data-pvu]'); if (!a || !window.AMA_PREVIEW || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault();
  var u = a.dataset.pvu, nm = decodeURIComponent((u.split('?')[0].split('/').pop() || 'file')); window.AMA_PREVIEW({ name: nm, url: u }); });
