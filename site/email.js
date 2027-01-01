/* 10 Dec 2026 (Mark): Email. The shared info@ Gmail inbox inside AMA OS for front desk and management, as a working queue:
   inbox, unread, starred, sent, search; an AI tag for each conversation (filter by Cancellation, Hold, Enquiry...); "Waiting for a reply";
   who is handling each one and Done; private team notes; the AMA family beside each email (children, belts, classes, what's open);
   one tap to log a cancellation or hold request, or book a trial; replies with approved templates or an AI draft that uses the family's details.
   Nothing sends by itself: every email is a person pressing Send. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'email' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var S = { el: null, box: 'inbox', tag: 'inbox', more: (function () { try { return localStorage.getItem('amaEmMore') === '1'; } catch (e) { return false; } })(), sel: {}, cur: -1, cache: {}, files: [], syncAt: 0, q: '', items: [], next: '', open: null, th: null, busy: false, compose: null, st: null, counts: null, labels: {}, tpls: null, work: null, ins: null, fam: undefined };
  var TZ = 'Australia/Sydney';
  var TAGC = { cancel: '#b3261e', hold: '#8a5a00', enquiry: '#1e6b3a', billing: '#5b3fa3', classes: '#1d5f8a', events: '#a0457a', staff: '#555', supplier: '#777', spam: '#999', other: '#777' };
  function when(ms) { var d = new Date(ms), now = new Date(), same = d.toDateString() === now.toDateString();
    return same ? d.toLocaleTimeString('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-AU', { timeZone: TZ, day: 'numeric', month: 'short' }); }
  function longWhen(ms) { return new Date(ms).toLocaleString('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); }
  function who(f) { var m = String(f || '').match(/^\s*"?([^"<]*)"?\s*<([^>]+)>/); return m ? (m[1].trim() || m[2]) : String(f || ''); }
  function addr(f) { var m = String(f || '').match(/<([^>]+)>/); return m ? m[1] : String(f || '').trim(); }
  function first(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function pill(tag) { if (!tag) return ''; var l = S.labels[tag] || tag; return '<span class="em-tag" style="--c:' + (TAGC[tag] || '#777') + '">' + esc(l) + '</span>'; }
  /* 15 Dec 2026 (Tate: "make it look like Gmail"): Gmail's layout and behaviour (folder rail with Compose, search bar, toolbar, dense rows,
     reading view, pop-up compose), drawn with AMA OS's own icons and font, no Google branding. */
  var IC = (function () { var s = function (d, f) { return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="' + (f ? 'currentColor' : 'none') + '" stroke="' + (f ? 'none' : 'currentColor') + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
    return { pen: s('<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>'), inbox: s('<path d="M3 13l2.5-8h13L21 13v6H3z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>'),
      tray: s('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>'), star: s('<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>'),
      clock: s('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'), user: s('<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.3 7.5-5.3s6.3 1.7 7.5 5.3"/>'),
      send: s('<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>'), file: s('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>'),
      mail: s('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5L12 13l8.5-6.5"/>'), open: s('<path d="M3 10l9-6 9 6v10H3z"/><path d="M3.5 10.5L12 16l8.5-5.5"/>'),
      stack: s('<path d="M4 7h16M4 12h16M4 17h16"/>'), tag: s('<path d="M3 7.5V4h3.5L20 12l-5 5z" /><circle cx="6.5" cy="6.5" r=".8"/>'), lab: s('<path d="M4 6h11l5 6-5 6H4z"/>', true),
      doc: s('<path d="M5 4h14v16H5z"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/>'), search: s('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'),
      ref: s('<path d="M19 12a7 7 0 1 1-2-4.9"/><path d="M19 4.5V8h-3.5"/>'), arch: s('<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/>'),
      check: s('<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.7 2.7L16 9.5"/>'), back: s('<path d="M20 12H5M11 6l-6 6 6 6"/>'), reply: s('<path d="M10 7L4 12l6 5"/><path d="M4 12h9a7 7 0 0 1 7 7"/>'),
      right: s('<path d="M9 5l7 7-7 7"/>'), left: s('<path d="M15 5l-7 7 7 7"/>'), x: s('<path d="M6 6l12 12M18 6L6 18"/>'), min: s('<path d="M6 17h12"/>'), clip: s('<path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7-7L13 4.5a3.4 3.4 0 0 1 4.8 4.8l-7.8 7.8a1.7 1.7 0 0 1-2.4-2.4L15 7.3"/>'),
      trash: s('<path d="M5 7h14M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>'), phone: s('<path d="M5 4h3.5l1.5 4.5-2 1.5a11 11 0 0 0 6 6l1.5-2 4.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5A16.5 16.5 0 0 1 3.5 5.5 1.5 1.5 0 0 1 5 4z"/>'), pin: s('<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'), copy: s('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>'), ai: s('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>') }; })();
  function beltC(b) { var m = String(b || '').toLowerCase(), C = { white: '#e8eaed', yellow: '#fbbc04', orange: '#f57c00', green: '#188038', blue: '#1a73e8', purple: '#8430ce', brown: '#795548', red: '#d93025', black: '#202124', grey: '#9aa0a6', gray: '#9aa0a6' };
    for (var k in C) if (m.indexOf(k) > -1) return C[k]; return 'transparent'; }
  function daysAgo(v) { if (!v) return null; var t = Date.parse(/^\d{4}-\d\d-\d\d$/.test(v) ? v + 'T12:00:00' : v); if (isNaN(t)) return null; var d = Math.floor((Date.now() - t) / 864e5); return d < 0 ? null : d; }
  var AVC = ['#1a73e8', '#188038', '#c5221f', '#e37400', '#9334e6', '#00897b', '#d01884', '#5f6368', '#a142f4', '#12858d'];
  function avatar(n) { n = String(n || '?').trim(); var h = 0; for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; return '<span class="gm-av" style="background:' + AVC[h % AVC.length] + '">' + esc((n.replace(/[^A-Za-z0-9]/g, '')[0] || '?').toUpperCase()) + '</span>'; }
  var CSS = '<style>' +
    '.gm{--g-bg:transparent;--g-pan:#fff;--g-read:#fff;--g-line:rgba(20,30,25,.09);--g-ink:#1f1f1f;--g-ink2:#444746;--g-ink3:#5f6368;--g-sel:#e2efe6;--g-cmp:#1b6b3a;--g-cmph:#155a30;--g-blue:#1b6b3a;--g-bluet:#fff;--g-hov:#f1f3f2;--g-chk:#e2efe6;--g-srch:#fff;--g-head:#f7f8f8;--g-chip:#eef0ef;' +
      'display:grid;grid-template-columns:248px minmax(0,1fr);gap:0 8px;background:var(--g-bg);color:var(--g-ink);border-radius:16px;padding:8px 12px 12px 0;min-height:calc(100vh - 120px);font-size:14px}' +
    'html[data-theme=dark] .gm{--g-bg:transparent;--g-pan:#1e1f20;--g-read:#1e1f20;--g-line:rgba(255,255,255,.08);--g-ink:#e3e3e3;--g-ink2:#c4c7c5;--g-ink3:#9aa0a6;--g-sel:#203a2a;--g-cmp:#8fd1a5;--g-cmph:#a6dcb7;--g-blue:#8fd1a5;--g-bluet:#0b2715;--g-hov:#252728;--g-chk:#203a2a;--g-srch:#1e1f20;--g-head:#232425;--g-chip:#2c2e2f}' +
    '.gm.solo{display:block;padding:16px}.gm button{font:inherit;color:inherit}.gm svg{flex:none;display:block}' +
    '.gm-nav{display:flex;flex-direction:column;padding:0 0 12px;min-width:0;position:sticky;top:8px;align-self:start;max-height:calc(100vh - 24px);overflow:auto}' +
    '.gm-cmpb{display:inline-flex;align-items:center;gap:12px;align-self:flex-start;margin:0 0 14px 8px;background:var(--g-cmp);color:var(--g-ink)!important;border:0;border-radius:16px;height:56px;padding:0 24px 0 18px;font-weight:600!important;cursor:pointer;transition:box-shadow .15s}' +
    '.gm-cmpb:hover{box-shadow:0 1px 3px rgba(0,0,0,.3),0 4px 8px 3px rgba(0,0,0,.15)}' +
    '.gm-nv{display:flex;align-items:center;gap:16px;height:32px;padding:0 12px 0 26px;margin:0;border:0;background:none;border-radius:0 16px 16px 0;cursor:pointer;text-align:left;color:var(--g-ink2)!important;white-space:nowrap}' +
    '.gm-nv span{flex:1;overflow:hidden;text-overflow:ellipsis}.gm-nv em{font-style:normal;font-size:12.5px;letter-spacing:.2px}.gm-nv.b span,.gm-nv.b em{font-weight:700}.gm-nv:hover{background:var(--g-hov)}' +
    '.gm-mo{display:contents}.gm-more{color:var(--g-ink3)!important}.gm-nv.on{background:var(--g-sel);color:var(--g-ink)!important;font-weight:700}.gm-nv.on em{font-weight:700}.gm-nh{font-size:16px;font-weight:500;color:var(--g-ink);padding:16px 12px 6px 26px}' +
    '.gm-main{min-width:0;display:flex;flex-direction:column}' +
    '.gm-top{display:flex;align-items:center;gap:12px;margin:0 0 8px}.gm-srch{flex:1;max-width:720px;display:flex;align-items:center;gap:10px;background:var(--g-srch);border-radius:24px;height:48px;padding:0 6px 0 16px;color:var(--g-ink2);transition:background .15s,box-shadow .15s}' +
    '.gm-srch:focus-within{background:var(--g-pan);box-shadow:0 1px 1px rgba(65,69,73,.3),0 1px 3px 1px rgba(65,69,73,.15)}.gm-srch input{flex:1;min-width:0;border:0;background:none;outline:0;font:inherit;font-size:16px;color:var(--g-ink)}' +
    '.gm-srch button,.gm-ib{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;border:0;background:none;cursor:pointer;color:var(--g-ink2)!important;flex:none;padding:0}' +
    '.gm-srch button:hover,.gm-ib:hover{background:rgba(68,71,70,.1)}html[data-theme=dark] .gm-ib:hover{background:rgba(227,227,227,.1)}.gm-acct{margin-left:auto;font-size:12.5px;color:var(--g-ink3);white-space:nowrap}' +
    '.gm-pan{flex:1 0 auto;background:var(--g-pan);border-radius:16px;overflow:hidden;min-width:0}' +
    '.gm-bar{display:flex;align-items:center;gap:4px;height:48px;padding:0 8px 0 10px;border-bottom:1px solid var(--g-line);position:sticky;top:0;z-index:4;background:var(--g-pan)}' +
    '.gm-bar input[type=checkbox],.gm-ck input{width:16px;height:16px;margin:0;cursor:pointer;accent-color:var(--g-blue)}.gm-bar label.gm-ib{cursor:pointer}.gm-sp{flex:1}.gm-pg{font-size:12.5px;color:var(--g-ink3);padding:0 6px;white-space:nowrap}.gm-bn{font-size:13px;color:var(--g-ink2);padding:0 6px}' +
    '.gm-note{padding:10px 20px;font-size:13px;color:var(--g-ink2);border-bottom:1px solid var(--g-line);background:var(--g-head)}.gm-note.err{color:#c5221f}' +
    '.gm-r{display:grid;grid-template-columns:34px 30px 200px minmax(0,1fr) 92px;align-items:center;height:40px;padding:0 16px 0 10px;border-bottom:1px solid var(--g-line);background:var(--g-read);cursor:pointer;position:relative;color:var(--g-ink2)}' +
    '.gm-r.u{background:var(--g-pan);color:var(--g-ink)}.gm-r.u .f,.gm-r.u .s b,.gm-r.u .d{font-weight:700;color:var(--g-ink)}.gm-r.sel{background:var(--g-chk)}' +
    '.gm-r:hover{box-shadow:inset 1px 0 0 #dadce0,inset -1px 0 0 #dadce0,0 1px 2px 0 rgba(60,64,67,.3),0 1px 3px 1px rgba(60,64,67,.15);z-index:2}html[data-theme=dark] .gm-r:hover{box-shadow:0 1px 3px rgba(0,0,0,.6),0 2px 6px 2px rgba(0,0,0,.35)}' +
    '.gm-r.cur::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--g-blue)}' +
    '.gm-ck{display:flex;align-items:center;justify-content:center;height:100%}.gm-st{border:0;background:none;padding:0;width:24px;height:24px;cursor:pointer;color:#9aa0a6!important}.gm-st svg{width:18px;height:18px}.gm-st.on{color:#f4b400!important}.gm-st.on svg{fill:#f4b400}' +
    '.gm-r .f{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:16px}.gm-r .f .n{font-weight:400;color:var(--g-ink3);font-size:12.5px;margin-left:4px}' +
    '.gm-r .s{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.gm-r .s b{font-weight:500;color:var(--g-ink)}.gm-r:not(.u) .s b{font-weight:400}.gm-r .sn{color:var(--g-ink3)}' +
    '.gm-r .d{text-align:right;font-size:12.5px;white-space:nowrap}.gm-r .hv{display:none;position:absolute;right:8px;top:0;bottom:0;align-items:center;background:inherit}.gm-r:hover .hv{display:flex}.gm-r:hover .d{visibility:hidden}.gm-r .hv .gm-ib{width:36px;height:36px}' +
    '.gm-lb{display:inline-block;vertical-align:1px;font-size:12px;line-height:18px;font-weight:500;border-radius:4px;padding:0 6px;margin-right:6px;background:var(--g-chip);color:var(--g-ink2)}' +
    '.em-tag{display:inline-block;vertical-align:1px;font-size:12px;line-height:18px;font-weight:500;border-radius:4px;padding:0 6px;margin-right:6px;color:#fff;background:var(--c)}' +
    '.gm-lb.draft{background:#d93025;color:#fff;font-weight:600;display:inline-flex;align-items:center;gap:3px}.gm-lb.draft svg{width:12px;height:12px}' +
    '.em-drb{display:flex;align-items:center;gap:8px;background:#fdecea;color:#a50e0e;border:1px solid #f5c2c0;border-radius:8px;padding:8px 12px;margin:0 0 8px;font-size:14px;font-weight:600}.em-drb svg{width:16px;height:16px;flex:none}html[data-theme=dark] .em-drb{background:#4a1714;color:#fbc9c4;border-color:#7a2622}' +
    '.gm-m.isdr{outline:2px dashed #d93025;outline-offset:4px;border-radius:8px}' +
    '.gm-lb.need{background:#fce8b2;color:#7a4f01}.gm-lb.rp{background:#fad2cf;color:#a50e0e}.gm-lb.dn{background:#ceead6;color:#0d652d}html[data-theme=dark] .gm-lb.need{background:#5c4300;color:#fde293}html[data-theme=dark] .gm-lb.rp{background:#601410;color:#f6aea9}html[data-theme=dark] .gm-lb.dn{background:#0d3d1f;color:#a8dab5}' +
    '.em-wt{width:8px;height:8px;border-radius:50%;background:#e37400;display:inline-block;margin-right:6px;vertical-align:1px}' +
    '.gm-empty{padding:48px 20px;text-align:center;color:var(--g-ink3)}.gm-keys{font-size:12px;color:var(--g-ink3);padding:14px 20px}.gm-keys kbd{border:1px solid var(--g-line);border-bottom-width:2px;border-radius:4px;padding:0 5px;font:inherit;font-size:11px}' +
    /* reading view */
    '.gm-th{padding:0 0 24px}.gm-subj{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:20px 24px 8px 72px;font-size:22px;line-height:28px;font-weight:400;color:var(--g-ink)}.gm-subj .em-tag,.gm-subj .gm-lb{font-size:12px}' +
    '.em-grid{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:0;align-items:start}.em-side{padding:12px 16px 12px 0}' +
    '.gm-m{display:grid;grid-template-columns:56px minmax(0,1fr);padding:16px 24px 8px 16px;border-bottom:1px solid var(--g-line)}.gm-m:last-of-type{border-bottom:0}.gm-av{width:40px;height:40px;border-radius:50%;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:18px;font-weight:500;margin-left:8px}' +
    '.gm-mh{display:flex;align-items:flex-start;gap:8px}.gm-mh .w{flex:1;min-width:0;font-size:14px;line-height:20px}.gm-mh .w b{font-weight:700;color:var(--g-ink)}.gm-mh .w .a{color:var(--g-ink3);font-size:12px}.gm-mh .w .t{color:var(--g-ink3);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.gm-mh .tm{font-size:12px;color:var(--g-ink3);white-space:nowrap;padding-top:2px}.gm-mb{margin-top:14px;font-size:14px;line-height:1.55;white-space:pre-wrap;word-break:break-word;color:var(--g-ink)}.gm-m iframe{width:100%;border:0;min-height:80px;margin-top:10px;background:#fff;border-radius:6px}' +
    '.gm-att{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 6px}.gm-att button{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--g-line);background:var(--g-pan);border-radius:8px;padding:8px 12px;cursor:pointer;max-width:260px;font-size:13px}.gm-att button span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.gm-rbtns{display:flex;gap:12px;padding:16px 24px 0 72px}.gm-pill{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 20px 0 16px;border-radius:20px;border:1px solid #747775;background:none;cursor:pointer;font-weight:500!important;color:var(--g-ink2)!important}.gm-pill:hover{background:rgba(68,71,70,.08)}' +
    /* side panel */
    '.em-card{background:var(--g-pan);border:1px solid var(--g-line);border-radius:12px;padding:12px 14px;margin:0 0 10px;font-size:13.5px;color:var(--g-ink)}.em-card h4{margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--g-ink3)}' +
    '.em-card .k{padding:6px 0;border-top:1px solid var(--g-line)}.em-card h4+.k{border-top:0}.em-card small{color:var(--g-ink3)}.em-card.fam{background:var(--g-read)}.em-card.need{border-color:#e37400}.em-card .acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}' +
    '.em-side textarea,.em-card textarea{width:100%;box-sizing:border-box;min-height:60px;padding:8px;border-radius:8px;border:1px solid var(--g-line);font:inherit;background:var(--g-pan);color:inherit;margin-top:6px}' +
    /* compose */
    '.em-cmp{background:var(--g-pan);color:var(--g-ink);display:flex;flex-direction:column;font-size:14px}.em-cmp.pop{position:fixed;right:24px;bottom:0;width:560px;max-width:calc(100vw - 16px);height:min(600px,calc(100vh - 80px));z-index:9000;border-radius:8px 8px 0 0;box-shadow:0 8px 10px 1px rgba(0,0,0,.14),0 3px 14px 2px rgba(0,0,0,.12),0 5px 5px -3px rgba(0,0,0,.2);overflow:hidden}' +
    '.em-cmp.pop.min{height:40px}.em-cmp.inl{margin:8px 24px 0 72px;border-radius:12px;box-shadow:0 1px 2px 0 rgba(60,64,67,.3),0 2px 6px 2px rgba(60,64,67,.15);min-height:330px}' +
    '.gm-ch{display:flex;align-items:center;height:40px;padding:0 6px 0 16px;background:var(--g-head);font-size:14px;font-weight:500;cursor:default;flex:none}.gm-ch span{flex:1}.gm-ch .gm-ib{width:30px;height:30px}.gm-ch .gm-ib svg{width:18px;height:18px}.em-cmp.inl .gm-ch{background:none;border-bottom:1px solid var(--g-line)}' +
    '.gm-cf{display:flex;align-items:center;gap:8px;margin:0 16px;border-bottom:1px solid var(--g-line);min-height:38px}.gm-cf label{color:var(--g-ink3);font-size:14px;min-width:24px}.gm-cf input,.gm-cf select{flex:1;min-width:0;border:0;outline:0;background:none;font:inherit;color:var(--g-ink);padding:8px 0}' +
    '.gm-cf select option,.gm-cf select optgroup{background:var(--g-pan);color:var(--g-ink)}.em-cmp textarea#emBody,.em-cmp div#emBody{flex:1;min-height:160px;border:0;outline:0;resize:none;background:none;font:inherit;color:var(--g-ink);padding:12px 16px;line-height:1.5}.em-cmp div#emBody{overflow:auto;word-wrap:break-word}.em-cmp div#emBody a{color:#1a73e8}.em-cmp div#emBody ul,.em-cmp div#emBody ol{margin:4px 0;padding-left:24px}.em-cmp div#emBody blockquote{margin:4px 0 4px 8px;padding-left:10px;border-left:3px solid var(--g-line);color:var(--g-ink2,inherit)}' +
    '.em-fmt{display:flex;flex-wrap:wrap;gap:2px;align-items:center;padding:4px 10px;border-top:1px solid var(--g-line)}.em-fmt button{font:inherit;font-size:14px;min-width:30px;height:30px;border:0;border-radius:6px;background:none;color:var(--g-ink);cursor:pointer;padding:0 6px}.em-fmt button:hover{background:rgba(127,127,127,.15)}.em-fmt .sep{width:1px;height:20px;background:var(--g-line);margin:0 4px}.em-fmt .clr{display:none;position:absolute;gap:4px;padding:6px;background:var(--g-pan);border:1px solid var(--g-line);border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.2);z-index:5}.em-fmt .clr.on{display:flex}.em-fmt .clr button{min-width:22px;width:22px;height:22px;border-radius:50%;padding:0;border:1px solid rgba(0,0,0,.15)}' +
    '.em-files{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 6px}.em-files .f{display:inline-flex;align-items:center;gap:6px;background:var(--g-read);border:1px solid var(--g-line);border-radius:6px;padding:4px 8px;font-size:12.5px}.em-files a{color:var(--g-ink3);text-decoration:none;font-weight:700}' +
    '.gm-cb{display:flex;align-items:center;gap:4px;padding:10px 12px 12px 16px;flex-wrap:wrap}.gm-send{height:36px;padding:0 24px;border-radius:18px;border:0;background:var(--g-blue);color:var(--g-bluet)!important;font-weight:600!important;cursor:pointer}.gm-send:hover{box-shadow:0 1px 2px rgba(0,0,0,.3),0 1px 3px 1px rgba(0,0,0,.15)}.gm-send:disabled{opacity:.6}' +
    '.gm-cb .gm-ib{width:36px;height:36px}.gm-cmsg{flex-basis:100%;font-size:12px;color:var(--g-ink3);padding:6px 0 0}.gm-cmsg:empty{display:none}.gm-hint{margin:0 16px 4px;border:0;border-bottom:1px dashed var(--g-line);background:none;font:inherit;font-size:13px;color:var(--g-ink);padding:6px 0;outline:0}' +
    '.em-undo{position:fixed;left:24px;bottom:24px;z-index:9999;background:#323232;color:#fff;border-radius:4px;padding:14px 16px 14px 24px;display:flex;gap:24px;align-items:center;font-size:14px;box-shadow:0 3px 5px -1px rgba(0,0,0,.2),0 6px 10px 0 rgba(0,0,0,.14)}.em-undo button{background:none;border:0;color:#8ab4f8;font:inherit;font-weight:600;cursor:pointer}' +
    '.em-side .chip{display:inline-flex;align-items:center;height:32px;padding:0 14px;border-radius:16px;border:1px solid #747775;background:none;color:var(--g-ink2);font-size:13px;font-weight:500;cursor:pointer}.em-side .chip:hover{background:rgba(68,71,70,.08)}' +
    '.em-side .btn{display:inline-flex;align-items:center;height:32px!important;padding:0 16px!important;border-radius:16px;border:0;background:var(--g-blue);color:var(--g-bluet);font-size:13px;font-weight:600;cursor:pointer;width:auto!important}' +
    /* side panel (15 Dec 2026) */
    '.em-side{position:sticky;top:56px;max-height:calc(100vh - 72px);overflow:auto;gap:0!important;border-left:1px solid var(--g-line);padding:4px 16px 16px!important;margin:8px 0}' +
    '.sx-who2{display:flex;align-items:center;gap:10px;padding:8px 0 10px}.sx-who2 .gm-av{margin:0;width:36px;height:36px;font-size:15px;flex:none}.sx-who2 .sx-id{flex:1}.sx-who2 .sx-id b{font-size:15px}.sx-who2 .sx-id a{color:inherit;text-decoration:none}.sx-who2 .gm-ib{width:34px;height:34px}.sx-who2 .gm-ib svg{width:18px;height:18px}' +
    '.sx-tabs{display:flex;gap:2px;border-bottom:1px solid var(--g-line);margin:0 -4px 10px;position:sticky;top:-4px;background:var(--g-pan);z-index:1}.sx-t{flex:1;border:0;background:none;padding:10px 4px 9px;font-size:13px!important;font-weight:500!important;color:var(--g-ink3)!important;cursor:pointer;border-bottom:3px solid transparent;white-space:nowrap}' +
    '.sx-t:hover{color:var(--g-ink)!important}.sx-t.on{color:var(--g-blue)!important;border-bottom-color:var(--g-blue)}.sx-t em{font-style:normal;font-size:11px;margin-left:4px;background:var(--g-hov);border-radius:8px;padding:0 5px}.sx-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#e37400;font-style:normal}.sx-t em:has(.sx-dot){background:none;padding:0}' +
    '.sx-body .sx-sub:first-child{margin-top:4px}.sx-warn{border:1px solid #e37400;border-radius:8px;padding:8px 10px;font-size:13px}.sx-more{border:0;background:none;color:var(--g-blue)!important;font-size:12.5px!important;padding:2px 0 6px;cursor:pointer}.sx-body .sx-quote{max-height:150px}' +
    '.em-side{display:flex;flex-direction:column;gap:12px;padding:12px 16px 16px 0}.em-side .em-card{margin:0;padding:14px 16px;border-radius:12px}.em-side .em-card.warn{border-color:#e37400}' +
    '.sx-h{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--g-ink);margin:0 0 10px}.sx-h svg{width:18px;height:18px;color:var(--g-ink3)}' +
    '.sx-top{display:flex;align-items:center;gap:12px}.sx-top .gm-av{margin:0;width:44px;height:44px;flex:none}.sx-id{min-width:0;display:flex;flex-direction:column}.sx-id b{font-size:16px;font-weight:600;color:var(--g-ink)}.sx-id span{font-size:12.5px;color:var(--g-ink3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.sx-meta{display:flex;flex-wrap:wrap;gap:6px 16px;margin:12px 0 0;font-size:13px;color:var(--g-ink2)}.sx-meta a,.sx-meta span{display:inline-flex;align-items:center;gap:6px;color:inherit;text-decoration:none}.sx-meta a:hover{color:var(--g-blue)}.sx-meta svg{width:16px;height:16px;color:var(--g-ink3)}' +
    '.gm-mc{cursor:pointer;align-items:center;padding-top:10px;padding-bottom:10px}.gm-mc:hover{background:rgba(127,127,127,.06)}.gm-mc .gm-av{width:32px;height:32px;font-size:14px}.gm-mcl{min-width:0;display:flex;gap:12px;align-items:baseline;overflow:hidden}.gm-mcl b{flex:none;font-weight:600}.gm-mcl span{color:#5f6368;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}.gm-mc{grid-template-columns:56px minmax(0,1fr) auto}.gm-mc .tm{font-size:12px;color:#5f6368;padding-left:12px;white-space:nowrap}'+
    '.gm-fold{display:flex;align-items:center;gap:12px;width:100%;border:0;border-bottom:1px solid var(--g-line);background:none;padding:6px 16px;cursor:pointer;font:inherit;font-size:13px;color:#1a73e8}.gm-fold span{display:inline-grid;place-items:center;width:32px;height:32px;border-radius:50%;border:1px solid #dadce0;background:#fff;color:#444;font-weight:600;margin-left:12px}.gm-fold:hover{background:rgba(127,127,127,.06)}'+
    '.gm-dots{display:inline-block;margin:6px 0 4px;padding:0 8px;height:18px;line-height:12px;border:0;border-radius:6px;background:#e8eaed;color:#444;font-size:14px;letter-spacing:1px;cursor:pointer}.gm-dots:hover{background:#dadce0}'+
    '.sx-give{margin-top:10px}.sx-give label{display:flex;align-items:center;gap:8px;font-size:13px;color:#5f6368}.sx-give select{flex:1;min-width:0;padding:7px 8px;border:1px solid #dadce0;border-radius:8px;font:inherit;color:#202124;background:#fff}'+'.sx-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}.sx-col{display:flex;flex-direction:column;gap:6px;margin-top:12px}.sx-col:empty{display:none}.sx-col .sx-b{justify-content:center;height:36px;border-radius:18px}' +
    '.sx-b{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:8px;border:1px solid var(--g-line);background:var(--g-pan);color:var(--g-ink2)!important;font-size:13px!important;font-weight:500!important;cursor:pointer}.sx-b:hover{background:var(--g-hov)}.sx-b svg{width:16px;height:16px}.sx-b:disabled{opacity:.6}' +
    '.sx-b.pri{background:var(--g-blue);border-color:var(--g-blue);color:var(--g-bluet)!important}.sx-b.pri:hover{filter:brightness(1.08);background:var(--g-blue)}' +
    '.sx-sub{font-size:11.5px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--g-ink3);margin:16px 0 6px}.sx-sub span{text-transform:none;letter-spacing:0;font-weight:400}' +
    '.sx-kid{display:flex;gap:10px;padding:8px 0;border-top:1px solid var(--g-line)}.sx-sub+.sx-kid{border-top:0;padding-top:2px}.sx-belt{width:10px;height:28px;border-radius:3px;flex:none;margin-top:2px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}' +
    '.sx-kid b{font-weight:600;font-size:14px;color:var(--g-ink)}.sx-kid small{display:block;font-size:12.5px;color:var(--g-ink3);line-height:1.45}.sx-kid small.sx-cold{color:#c5221f}html[data-theme=dark] .sx-kid small.sx-cold{color:#f28b82}' +
    '.sx-tg{font-style:normal;font-size:11px;font-weight:600;background:#e8f0fe;color:#1a56c4;border-radius:4px;padding:1px 6px;margin-left:6px}html[data-theme=dark] .sx-tg{background:#0b3a6b;color:#a8c7fa}' +
    '.sx-need{display:flex;gap:8px;align-items:flex-start;background:#fef7e0;color:#7a4f01;border-radius:8px;padding:8px 10px;margin:0 0 6px;font-size:13px}.sx-need svg{width:16px;height:16px;flex:none;margin-top:1px}html[data-theme=dark] .sx-need{background:#3d2e00;color:#fde293}' +
    '.sx-none{display:block;color:var(--g-ink3);font-size:13px}.sx-who .sx-none{margin-top:10px}.sx-sum{font-size:14px;line-height:1.5;color:var(--g-ink)}.sx-msg{font-size:13px;margin-top:6px}.sx-msg:empty{display:none}' +
    '.sx-quote{white-space:pre-wrap;font-size:13.5px;line-height:1.5;max-height:220px;overflow:auto;background:var(--g-read);border-radius:8px;padding:10px 12px;margin:2px 0 0;color:var(--g-ink)}' +
    '.sx-st{display:flex;align-items:center;gap:10px}.sx-st .gm-av{margin:0;width:36px;height:36px;font-size:15px;flex:none}.sx-st b{display:block;font-weight:600;color:var(--g-ink)}.sx-st small{display:block;font-size:12.5px;color:var(--g-ink3)}.sx-nob{background:var(--g-hov)!important;color:var(--g-ink3)!important}.sx-nob svg{width:18px;height:18px}' +
    '.sx-note{background:var(--g-read);border-radius:8px;padding:8px 10px;margin:0 0 6px;font-size:13.5px}.sx-note small{display:block;color:var(--g-ink3);font-size:12px;margin-top:2px}.em-side textarea{min-height:44px!important;border-radius:8px!important;margin-top:4px!important}' +
    '.sx-lk{display:flex;align-items:center;gap:6px;padding:6px 4px;border-radius:6px;cursor:pointer;font-size:13px;color:var(--g-ink2)}.sx-lk:hover{background:var(--g-hov)}.sx-lk svg{width:14px;height:14px;flex:none;transition:transform .15s}.sx-lk.on svg{transform:rotate(90deg)}' +
    '.sx-det{background:var(--g-read);border-radius:8px;padding:8px 10px;margin:2px 0 6px 20px;font-size:12.5px}.sx-det span{color:var(--g-ink3)}.sx-go{margin-top:6px;height:28px}' +
    '.gm-sec{padding:10px 16px 6px;font-size:12px;font-weight:600;color:var(--g-ink2);background:var(--g-pan);border-bottom:1px solid var(--g-line)}.gm-sec em{font-style:normal;font-weight:400;color:var(--g-ink3);margin-left:4px}' +
    '.em-sig{margin:4px 0 6px;padding:10px 12px;border:1px dashed var(--g-line,#dadce0);border-radius:8px;background:#fff}.em-sig1{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;padding:6px 10px;font-size:12.5px;color:var(--g-ink3)}.em-sig1 b{color:var(--g-ink)}.em-sigc{pointer-events:none;overflow:auto;max-height:150px;flex-basis:100%;zoom:.75}.em-sige{display:inline-block;font-size:12.5px;color:#0b5a3c}.em-sigf{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:8px}.em-sigf label{display:flex;flex-direction:column;font-size:12px;color:var(--g-ink3);gap:4px}.em-sigf input,.em-sigf select{height:32px;border:1px solid #dadce0;border-radius:6px;padding:0 8px;font:inherit;font-size:13px}@media(max-width:700px){.em-sigf{grid-template-columns:1fr 1fr}}' +
    '/* 20 Dec 2026 tidy (Tate: looks ugly): AMA green, quiet chips, tighter rhythm */'+'.em-pol{height:36px;padding:0 14px;margin-left:8px;font-size:13.5px}.em-pol+.em-pol{margin-left:4px}.gm{padding:4px 0 12px;gap:0 16px;min-height:0}.gm-cmpb{height:40px;border-radius:10px;padding:0 16px 0 12px;gap:8px;margin:0 8px 12px;background:var(--g-cmp);color:var(--g-bluet)!important;font-weight:500!important;transition:background-color .15s}.gm-cmpb:hover{box-shadow:none;background:var(--g-cmph)}.gm-cmpb svg{width:18px;height:18px}.gm-nv{height:32px;margin:0 8px 2px;padding:0 10px;gap:12px;border-radius:8px;transition:background-color .12s}.gm-nv svg{width:18px;height:18px;color:var(--g-ink3)}.gm-nv.on svg{color:var(--g-blue)}.gm-nv.b span,.gm-nv.b em{font-weight:600}.gm-nv.on{font-weight:600}.gm-nv em{color:var(--g-ink3);font-variant-numeric:tabular-nums;font-size:12px}.gm-nv.on em{color:var(--g-ink2)}.gm-nh{font-size:12px;font-weight:500;color:var(--g-ink3);padding:16px 18px 4px}.gm-more{margin-top:8px!important}.gm-mo .gm-nv span{color:var(--g-ink2)}.gm-dot{width:18px;height:18px;display:flex;align-items:center;justify-content:center;flex:none}.gm-dot::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--c)}.gm-top{margin:0 0 12px}.gm-srch{height:40px;border-radius:10px;border:1px solid var(--g-line);padding:0 4px 0 12px}.gm-srch input{font-size:14px}.gm-srch:focus-within{box-shadow:0 0 0 3px var(--g-sel);border-color:var(--g-blue)}.gm-acct{font-size:12px}.gm-pan{flex:0 0 auto;border:1px solid var(--g-line);border-radius:12px}.gm-bar{height:44px;background:var(--g-pan)}.gm-r{height:44px;background:var(--g-pan)}.gm-r:hover{box-shadow:none;background:var(--g-hov)}html[data-theme=dark] .gm-r:hover{box-shadow:none}.gm-r.u .f,.gm-r.u .s b,.gm-r.u .d{font-weight:600}.gm-r.sel{background:var(--g-chk)}.gm-r .d{color:var(--g-ink3);font-variant-numeric:tabular-nums}.em-tag{background:none;color:var(--g-ink2);border:1px solid var(--g-line);border-radius:6px;padding:0 6px 0 5px;line-height:18px;display:inline-flex;align-items:center;gap:5px;vertical-align:0}.em-tag::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--c);flex:none}.gm-lb{background:none;color:var(--g-ink3);font-weight:400;padding:0;margin-right:8px}.gm-lb.need{background:none;color:#9a5b00;font-weight:500}.gm-lb.rp{background:none;color:#b3261e}.gm-lb.dn{background:none;color:#1b6b3a}html[data-theme=dark] .gm-lb.need{background:none;color:#f0c46b}html[data-theme=dark] .gm-lb.rp{background:none;color:#f2a49e}html[data-theme=dark] .gm-lb.dn{background:none;color:#8fd1a5}.gm-lb.draft{background:#b3261e;color:#fff;padding:0 6px;border-radius:6px}.gm-keys{padding:12px 16px;border-top:1px solid var(--g-line)}.gm-r.cur::before{background:var(--g-blue)}' +
    '@media(max-width:1100px){.em-grid{grid-template-columns:1fr}.em-side{padding:0 16px}}' +
    '@media(max-width:860px){.gm{grid-template-columns:1fr;padding:8px;align-content:start}.gm-keys:last-child{display:none}.gm-nav{align-items:center}.gm-nav{position:static;flex-direction:row;overflow-x:auto;max-height:none;gap:4px;padding:0 0 8px}.gm-cmpb{height:34px;margin:0;padding:0 12px 0 10px;flex:none}.gm-nv{border-radius:8px;padding:0 10px;margin:0;flex:none;gap:6px;border:1px solid var(--g-line)}.gm-nv.on{border-color:transparent}.gm-nh,.gm-acct{display:none}' +
      '.gm-r{grid-template-columns:28px 24px minmax(0,1fr) auto;grid-template-rows:auto auto;height:auto;padding:8px 10px}.gm-r .f{grid-column:3}.gm-r .d{grid-column:4;grid-row:1}.gm-r .s{grid-column:3/5;grid-row:2}.gm-r .gm-ck,.gm-r .gm-st{grid-row:1/3}.gm-r:hover .hv{display:none}.gm-r:hover .d{visibility:visible}' +
      '.gm-subj{padding:16px}.gm-m{padding:12px}.gm-rbtns{padding:12px 16px 0}.em-cmp.inl{margin:8px 12px 0}.em-cmp.pop{right:8px}}' +
    '</style>';
  function nav() {
    var C = S.counts || { tags: {} };
    var it = function (attr, val, ic, label, n, title, bold) { var on = attr === 'tag' ? S.tag === val : (!S.tag && S.box === val);
      return '<button type="button" class="gm-nv' + (on ? ' on' : '') + (n && bold ? ' b' : '') + '" data-' + attr + '="' + val + '"' + (title ? ' title="' + esc(title) + '"' : '') + '>' + ic + '<span>' + label + '</span>' + (n ? '<em>' + n + '</em>' : '') + '</button>'; };
    // 20 Dec 2026 (Tate: "redo the email tab. 2 things: team inbox, my inbox"): two inboxes up top; every other folder is under More
    var main = ['inbox', 'mine', 'sent', 'drafts'].concat(Object.keys(S.labels)), cur = S.q ? '' : (S.tag || S.box), inMore = cur && main.indexOf(cur) < 0, open = S.more || inMore;
    return '<aside class="gm-nav"><button type="button" class="gm-cmpb" id="emNew">' + IC.pen + '<span>Compose</span></button>' +
      it('tag', 'inbox', IC.inbox, 'Team inbox', C.unread > 0 ? C.unread : '', 'Unread emails only. Once read, an email is under More, in Waiting for a reply or All mail. The number is how many are unread (every email), the same as the Email tab.', true) +
      it('tag', 'mine', IC.user, 'My inbox', C.mine || '', 'Emails given to you (or you took) that are still open', true) +
      it('box', 'sent', IC.send, 'Sent') +
      it('tag', 'drafts', IC.file, 'Drafts', C.drafts || '') +
      (Object.keys(S.labels).some(function (k) { return (C.tags || {})[k]; }) ? '<div class="gm-nh">Labels</div>' + Object.keys(S.labels).filter(function (k) { return (C.tags || {})[k]; }).map(function (k) {
        return it('tag', k, '<i class="gm-dot" style="--c:' + (TAGC[k] || '#777') + '"></i>', esc(S.labels[k]), C.tags[k]); }).join('') : '') +
      '<button type="button" class="gm-nv gm-more" id="emMoreNav" aria-expanded="' + open + '">' + (open ? IC.left.replace('M15 5l-7 7 7 7', 'M5 15l7-7 7 7') : IC.right.replace('M9 5l7 7-7 7', 'M5 9l7 7 7-7')) + '<span>' + (open ? 'Less' : 'More') + '</span></button>' +
      (!open ? '' : '<div class="gm-mo">' +
      it('tag', 'families', IC.user, 'Families only', C.famUnread || '', 'Families and real people only (no automatic emails or newsletters). The number is how many are unread.') +
      it('tag', 'team', IC.tray, 'Not given to anyone', C.team || '', 'Emails from families not given to anyone yet') +
      it('tag', 'waiting', IC.clock, 'Waiting for a reply', C.waiting || '', 'The last message is theirs') +
      it('box', 'starred', IC.star, 'Starred') +
      it('box', 'unread', IC.mail, 'Unread', C.unread > 0 ? C.unread : '') +
      it('box', 'all', IC.stack, 'All mail') +
      (efcOn() ? it('tag', 'efc', '<i class="gm-dot" style="--c:' + EFCC + '"></i>', 'EFC and GHL', E.unread || '', 'Each school\u2019s EFC Messages and GHL\u2019s emails. They also show in Team inbox with an EFC or GHL tag. The number is how many are unread.') : '') +
      '<button type="button" class="gm-nv" id="emTpls" title="Templates and automatic emails">' + IC.doc + '<span>Templates</span></button></div>') +
      '</aside>';
  }
  function shell(inner) { var c = !!(S.st && S.st.connected);
    S.el.innerHTML = CSS + '<div class="gm' + (c ? '' : ' solo') + '">' + (c ? nav() : '') + '<div class="gm-main">' +
      (c ? '<div class="gm-top"><label class="gm-srch">' + IC.search + '<input id="emQ" placeholder="Search mail" value="' + esc(S.q) + '" autocomplete="off">' + (S.q ? '<button type="button" id="emQx" title="Clear search">' + IC.x + '</button>' : '') + '</label><span class="gm-acct">info@australianmartialarts.com.au</span></div>'
        : '<h2 class="sec">Email <span class="tsum" style="font-weight:400">info@australianmartialarts.com.au</span></h2>') +
      '<div class="gm-pan">' + inner + '</div></div></div>';
    if (c) wireNav(); }
  function leave() { E.open = null; S.open = null; S.th = null; if (S.compose && S.compose.threadId) S.compose = null; S.sel = {}; S.cur = -1; }
  function wireNav() {
    var mo = S.el.querySelector('#emMoreNav'); if (mo) mo.onclick = function () { S.more = mo.getAttribute('aria-expanded') !== 'true'; try { localStorage.setItem('amaEmMore', S.more ? '1' : '0'); } catch (e) {} if (!S.more && (S.tag ? ['inbox', 'mine', 'drafts'].concat(Object.keys(S.labels)).indexOf(S.tag) < 0 : ['sent'].indexOf(S.box) < 0)) { leave(); S.tag = 'inbox'; S.q = ''; list(); return; } var nv = S.el.querySelector('.gm-nav'); if (nv) { nv.outerHTML = nav(); wireNav(); } };
    Array.prototype.forEach.call(S.el.querySelectorAll('.gm-nav [data-box]'), function (b) { b.onclick = function () { leave(); S.box = b.dataset.box; S.tag = ''; S.q = ''; list(); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('.gm-nav [data-tag]'), function (b) { b.onclick = function () { leave(); S.tag = b.dataset.tag; S.q = ''; list(); }; });
    var q = S.el.querySelector('#emQ'); if (q) q.onkeydown = function (e) { if (e.key === 'Enter') { leave(); S.q = q.value.trim(); S.tag = ''; if (!S.q) S.tag = 'inbox'; list(); } };
    var qx = S.el.querySelector('#emQx'); if (qx) qx.onclick = function (e) { e.preventDefault(); leave(); S.q = ''; S.tag = 'inbox'; list(); };
    var tp = S.el.querySelector('#emTpls'); if (tp) tp.onclick = function () { if (typeof window.AMAOS_GO === 'function') window.AMAOS_GO('emtpl'); else location.hash = '#/emtpl'; };
    var nw = S.el.querySelector('#emNew'); if (nw) nw.onclick = function () { if (S.compose && !S.compose.threadId) { S.compose.min = false; } else S.compose = { to: '', subject: '', body: sig() }; if (S.open && S.th) drawThread(); else drawList(); var t = S.el.querySelector('#emTo'); if (t) t.focus(); };
  }

  function start() {
    shell('<p class="note">Loading the inbox…</p>');
    // Google sends the person back with the connect result as ?gm=...; show it once, then tidy the address.
    try { var gm = new URLSearchParams(location.search).get('gm'); if (gm) { S.gm = gm; history.replaceState(history.state, '', location.pathname + location.hash); } } catch (e) {}
    API({ op: 'status' }).then(function (j) {
      S.st = j;
      if (!j || !j.ok) { shell('<p class="msg err">' + esc((j && j.error) || 'Couldn\'t load.') + '</p>'); return; }
      if (!j.connected) { shell('<div class="em-msg"><b>The info@ inbox isn\'t connected yet.</b><p class="note">' + (S.gm && !/^Connected/.test(S.gm) ? '<b>' + esc(S.gm) + '</b> ' : '') + (j.why ? esc(j.why) + ' ' : '') + (j.canConnect ? 'Press Connect, sign in as info@australianmartialarts.com.au and allow AMA OS. It only needs doing once.' : 'Mark connects it once; then it shows here for the front desk and management.') + '</p>' +
        (j.canConnect ? '<button type="button" class="btn" id="emConn" style="width:auto;padding:9px 18px">Connect Gmail</button> <span class="note" id="emConnMsg"></span>' : '') + '</div>');
        var c = S.el.querySelector('#emConn'); if (c) c.onclick = function () { c.disabled = true; API({ op: 'connect' }).then(function (r) { if (r && r.ok && r.url) location.href = r.url; else { c.disabled = false; S.el.querySelector('#emConnMsg').textContent = (r && r.error) || 'Couldn\'t start.'; } }); };
        return; }
      if (S.want) { var w = S.want; S.want = null; list(true, true); openThread(w); return; }
      list();
    }).catch(function () { shell('<p class="msg err">Couldn\'t reach AMA OS. Please try again.</p>'); });
  }

  function counts() { return API({ op: 'counts' }).then(function (j) { if (j && j.ok) { S.counts = j; S.labels = j.labels || S.labels; if (window.AMAOS_EMAILN) window.AMAOS_EMAILN(j.unread >= 0 ? j.unread : j.famUnread) /* 21 Dec 2026 (Tate): every unread email, same as Team inbox */; if (!S.open && !S.compose && S.el) drawList(); } }).catch(function () {}); }

  // 17 Dec 2026 (Tate: "faster-feeling screens"): the last list shown for each box comes up at once (kept for this tab only), then the fresh one replaces it
  var LC = {}; function lcKey(k) { return 'amaosLC_em_' + k; }
  function lcGet(k) { if (LC[k]) return LC[k]; try { var v = JSON.parse(sessionStorage.getItem(lcKey(k)) || 'null'); if (v) LC[k] = v; return v; } catch (e) { return null; } }
  function lcPut(k, v) { LC[k] = v; try { sessionStorage.setItem(lcKey(k), JSON.stringify(v)); } catch (e) {} }
  // 29 Dec 2026 (Tate: "make it work like gmail works with reading emails"): what was just opened, answered or marked keeps that for two minutes,
  // so a list that was already on its way can't put it back; a newer message in the conversation still shows as unread
  var RD = {};
  function rdSet(x, u) { if (!x) return; if (S.counts && !x.efc && !!x.unread !== u) { var d = u ? 1 : -1; S.counts.unread = Math.max(0, (S.counts.unread || 0) + d); if (!NOWAIT[(x.meta || {}).tag]) S.counts.famUnread = Math.max(0, (S.counts.famUnread || 0) + d); if (window.AMAOS_EMAILN) window.AMAOS_EMAILN(S.counts.unread); }
    if (x.efc && !!x.unread !== u) E.unread = Math.max(0, E.unread + (u ? 1 : -1));
    x.unread = u; RD[x.id] = { u: u, at: x.at || 0, t: Date.now() }; }
  function rdKeep(l) { l.forEach(function (x) { var r = RD[x.id]; if (!r) return; if (Date.now() - r.t > 120000) { delete RD[x.id]; return; } if ((x.at || 0) <= r.at) x.unread = r.u; }); return l; }
  function itemOf(id) { return S.items.filter(function (x) { return x.id === id; })[0] || null; }
  function list(more, quiet) {
    if (S.tag === 'efc') { if (more) return; S.items = []; S.next = ''; S.busy = false; drawList(); counts(); efcLoad(true); return; }
    efcLoad();
    var ck = (S.tag || '') + '|' + S.box + '|' + (S.q || ''), cached = !more && !quiet ? lcGet(ck) : null;
    if (!more || quiet) { S.items = cached ? cached.items.slice() : []; S.next = cached ? cached.next : ''; }
    S.busy = !cached; if (!quiet) drawList(); counts();
    var req = S.tag === 'drafts' ? API({ op: 'drafts' }) : S.tag ? API({ op: 'queue', tag: S.tag === 'mine' ? '' : S.tag, who: S.tag === 'mine' ? 'me' : '' }) : API({ op: 'list', box: S.box, q: S.q, page: more && !quiet ? S.next : '' });
    if (S.tag && S.tag !== 'drafts') sync();
    req.then(function (j) {
      S.busy = false; if (!j || !j.ok) { if (!S.open) shell('<p class="msg err">' + esc((j && j.error) || 'Couldn\'t load.') + '</p>'); return; }
      if (j.tags) S.labels = j.tags;
      if (!more || quiet) { S.items = []; S.hid = []; } S.items = S.items.concat(rdKeep(j.items)); S.next = j.next || ''; if (!S.open) drawList(); if (!more) lcPut(ck, { items: j.items, next: j.next || '' });
      S.tagError = j.tagError || ''; if (S.tagError && !S.open) drawList();
    }).catch(function () { S.busy = false; if (!S.open) drawList(); });
  }
  /* AMA OS's own copy shows at once; Gmail is checked in the background and the list quietly updates if anything changed. */
  function sync(force) { if (S.syncing || (!force && Date.now() - S.syncAt < 30000)) return; S.syncing = true; S.syncAt = Date.now();
    API({ op: 'sync' }).then(function (r) { S.syncing = false; if (r && r.ok && r.changed) { counts(); requery(); } }).catch(function () { S.syncing = false; }); }
  function requery() { if (!S.tag) return; API({ op: 'queue', tag: S.tag === 'mine' ? '' : S.tag, who: S.tag === 'mine' ? 'me' : '' }).then(function (j) { if (!j || !j.ok) return; S.items = rdKeep(j.items); S.hid = []; if (!S.open && !S.compose) drawList(); }); }
  setInterval(function () { var t = document.getElementById('tabEmail'); if (t && !t.hidden && document.visibilityState === 'visible' && S.st && S.st.connected) sync(); }, 60000);
  function refreshMeta() { var ids = S.items.map(function (x) { return x.id; }); if (!ids.length) return;
    API({ op: 'meta', ids: ids }).then(function (j) { if (!j || !j.ok) return; if (j.tags) S.labels = j.tags; S.items.forEach(function (x) { if (j.meta[x.id]) x.meta = j.meta[x.id]; }); if (!S.open) drawList(); counts(); }); }

  function pv() { return true; } // 15 Dec 2026 (Mark): unread and reply-needed counts, preview on Mark's and Tate's logins first
  var NOWAIT = { spam: 1, supplier: 1, system: 1 };
  function drawList() {
    E.open = null; if (/^efc:/.test(S.open || '')) S.open = null;
    hideRead();
    var R = rows();
    var C = S.counts || { tags: {}, waiting: 0, mine: 0 }, nsel = Object.keys(S.sel).length, all = S.items.length && nsel >= S.items.length;
    var h = '<div class="gm-bar"><label class="gm-ib" title="Select all"><input type="checkbox" id="emAll"' + (all ? ' checked' : '') + '></label>' +
      (nsel ? [['done', 'Done (sorted)', IC.check], ['archive', 'Archive', IC.arch], ['read', 'Mark as read', IC.open], ['unread', 'Mark as unread', IC.mail]].map(function (b) { return '<button type="button" class="gm-ib" data-bulk="' + b[0] + '" title="' + b[1] + '">' + b[2] + '</button>'; }).join('') +
        '<span class="gm-bn">' + nsel + ' selected</span><span class="gm-bn" id="emBulkMsg"></span>'
        : '<button type="button" class="gm-ib" id="emRef" title="Refresh">' + IC.ref + '</button>') +
      '<span class="gm-sp"></span><span class="gm-pg">' + (S.items.length ? '1–' + S.items.length + (S.next ? ' of many' : ' of ' + S.items.length) : '') + '</span>' +
      '<button type="button" class="gm-ib" disabled style="opacity:.35" title="Newer">' + IC.left + '</button><button type="button" class="gm-ib" id="emMore" title="Older"' + (S.next ? '' : ' disabled style="opacity:.35"') + '>' + IC.right + '</button></div>';
    if (S.tagError && !S.tag) h += '<div class="gm-note err">The AI couldn\'t sort these emails just now (' + esc(S.tagError) + '). Labels will appear on the next try.</div>';
    if (S.tag === 'waiting') h += '<div class="gm-note">Emails in the inbox where the last message is theirs' + (pv() ? ', read or not' : '') + ', oldest first' + (C.oldestHours ? ' (the oldest has waited ' + C.oldestHours + ' working hours)' : '') + '. Press Done when it\'s sorted.</div>';
    if (S.q) h += '<div class="gm-note">Results for <b>' + esc(S.q) + '</b></div>';
    if (S.tag === 'efc') h += '<div class="gm-note">Messages in EFC for each school. Replies go from that school\u2019s EFC email (or its text number) and show in EFC. Read, unread and done here are AMA OS\u2019s own: EFC keeps its own marks.<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">' +
      [''].concat(EFCS, '_done').map(function (k) { return '<button type="button" class="gm-lb" data-efs="' + k + '" style="cursor:pointer;border:0;' + (E.school === k ? 'background:' + EFCC + ';color:#fff' : '') + '">' + (k === '_done' ? 'Done' : k || 'All schools') + '</button>'; }).join('') + '</div></div>';
    if (efcOn() && E.errs.length && (S.tag === 'efc' || R.length !== S.items.length)) h += '<div class="gm-note err">EFC: ' + E.errs.map(function (e) { return esc(e.school) + ': ' + esc(e.error); }).join(' \u00b7 ') + '</div>';
    var nU = splitRead() ? R.filter(function (x) { return x.unread; }).length : -1;
    var secH = function (t, n) { return '<div class="gm-sec">' + t + ' <em>' + n + '</em></div>'; };
    h += '<div class="gm-list">' + (R.length ? R.map(function (x, k) { var hd = nU < 0 ? '' : k === 0 && nU ? secH('Unread', nU) : k === nU ? secH('Read', R.length - nU) : ''; return hd + (function () { if (x.efc) return efcRowHtml(x); var i = S.items.indexOf(x); var m = x.meta || {}, nm = S.box === 'sent' && !S.tag ? 'To: ' + who(x.to) : (m.fam || who(x.from)), open = m.status !== 'done' && (S.box !== 'sent' || S.tag);
      var lbl = (m.replying ? '<span class="gm-lb rp">' + esc(first(m.replying)) + ' is replying</span>' : '') + pill(m.tag) + (m.handler ? '<span class="gm-lb" title="Handling it">' + esc(first(m.handler)) + '</span>' : '') +
        (m.status === 'done' ? '<span class="gm-lb dn">Done</span>' : '') + (pv() && m.waiting && open && !NOWAIT[m.tag] ? '<span class="gm-lb need" title="The last message is theirs: still needs our reply">Reply needed</span>' : '') + (m.draft ? '<span class="gm-lb draft" title="A reply was started but not sent">' + IC.file + (m.draft === 'you' ? 'Your draft' : esc(first(m.draft)) + '\u2019s draft') + ', not sent</span>' : '') + (m.answered && open ? '<span class="gm-lb dn" title="We answered this family outside this email conversation">Answered by ' + esc(m.answered === 'GHL email' ? 'email in GHL' : m.answered === 'email' ? 'another email' : m.answered) + '</span>' : '') + (m.label ? '<span class="gm-lb">' + esc(m.label) + '</span>' : '');
      return '<div class="gm-r' + (x.unread ? ' u' : '') + (S.sel[x.id] ? ' sel' : '') + (i === S.cur ? ' cur' : '') + '" data-th="' + esc(x.id) + '" data-i="' + i + '">' +
        '<label class="gm-ck" title="Select (X)"><input type="checkbox" class="ck" data-sel="' + esc(x.id) + '"' + (S.sel[x.id] ? ' checked' : '') + '></label>' +
        '<button type="button" class="gm-st' + (x.starred ? ' on' : '') + '" data-star="' + esc(x.id) + '" title="' + (x.starred ? 'Starred' : 'Not starred') + '">' + IC.star + '</button>' +
        '<div class="f">' + (m.waiting && open && x.unread && !NOWAIT[m.tag] ? '<span class="em-wt" title="Unread and waiting for our reply"></span>' : '') /* 27 Dec 2026 (Tate): no dot once it's read in Gmail, and never on newsletters or automatic emails */ + esc(nm) + (x.n > 1 ? '<span class="n">' + x.n + '</span>' : '') + '</div>' +
        '<div class="s">' + lbl + '<b>' + esc(x.subject || '(no subject)') + '</b><span class="sn"> - ' + esc(m.summary || x.snippet) + '</span></div>' +
        '<div class="d">' + when(x.at) + '</div>' +
        '<div class="hv"><button type="button" class="gm-ib" data-hv="archive" title="Archive">' + IC.arch + '</button><button type="button" class="gm-ib" data-hv="done" title="Done (sorted)">' + IC.check + '</button>' +
        '<button type="button" class="gm-ib" data-hv="' + (x.unread ? 'read' : 'unread') + '" title="' + (x.unread ? 'Mark as read' : 'Mark as unread') + '">' + (x.unread ? IC.open : IC.mail) + '</button></div></div>'; })(); }).join('')
      : '<div class="gm-empty">' + (S.busy || (S.tag === 'efc' && E.busy) ? 'Loading…' : S.tag === 'waiting' ? 'Nothing waiting. Every family has a reply.' : splitRead() ? 'Nothing unread. Emails you\u2019ve read are under More, in Waiting for a reply or All mail.' : S.q ? 'No messages matched your search.' : 'Nothing here.') + '</div>') + '</div>' +
      (S.next ? '<div class="gm-keys" style="text-align:center"><button type="button" class="gm-pill" id="emMore2">' + (S.busy ? 'Loading…' : 'Show older') + '</button></div>' : '') +
      '<div class="gm-keys">Keys: <kbd>J</kbd>/<kbd>K</kbd> next/previous · <kbd>Enter</kbd> open · <kbd>R</kbd> reply · <kbd>E</kbd> archive · <kbd>D</kbd> done · <kbd>X</kbd> select · <kbd>U</kbd> back to the list · <kbd>/</kbd> search</div>';
    if (S.compose) h += composeBox();
    shell(h); wireList();
  }

  function wireList() {
    var more = function () { if (S.next && !S.busy) list(true); };
    var m = S.el.querySelector('#emMore'); if (m) m.onclick = more; var m2 = S.el.querySelector('#emMore2'); if (m2) m2.onclick = more;
    var rf = S.el.querySelector('#emRef'); if (rf) rf.onclick = function () { rf.style.transform = 'rotate(360deg)'; rf.style.transition = 'transform .6s'; if (S.tag && S.tag !== 'drafts') sync(true); list(false, S.items.length > 0); };
    var al = S.el.querySelector('#emAll'); if (al) al.onchange = function () { if (al.checked) S.items.forEach(function (x) { S.sel[x.id] = 1; }); else S.sel = {}; drawList(); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-th]'), function (r) { r.onclick = function (e) { if (e.target.closest('[data-star]') || e.target.closest('.gm-ck') || e.target.closest('[data-hv]')) return; var dr = /^draft:(\d+)$/.exec(r.dataset.th); if (dr) openDraft(+dr[1]); else openThread(r.dataset.th); };
      var t = 0; r.onmouseenter = function () { t = setTimeout(function () { prefetch(r.dataset.th); }, 150); }; r.onmouseleave = function () { clearTimeout(t); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-efc]'), function (r) { r.onclick = function (e) { var h = e.target.closest('[data-efm]'), x = h && efcItem(r.dataset.efc); if (x) { efcMark(x, h.dataset.efm === 'unread').then(function () { if (!S.open) drawList(); }); return; } if (e.target.closest('[data-efdone]')) efcDone(r.dataset.efc); else efcOpen(r.dataset.efc); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-efs]'), function (b) { b.onclick = function () { E.school = b.dataset.efs; try { localStorage.setItem('amaosEfcmSch', E.school); } catch (e) {} E.items = []; drawList(); efcLoad(true); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-sel]'), function (c) { c.onchange = function () { if (c.checked) S.sel[c.dataset.sel] = 1; else delete S.sel[c.dataset.sel]; drawList(); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-bulk]'), function (b) { b.onclick = function () { bulk(b.dataset.bulk, Object.keys(S.sel)); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-hv]'), function (b) { b.onclick = function (e) { e.stopPropagation(); var id = b.closest('[data-th]').dataset.th; if (/^draft:/.test(id)) return; bulk(b.dataset.hv, [id]); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-star]'), function (b) { b.onclick = function () { var x = S.items.filter(function (i) { return i.id === b.dataset.star; })[0]; x.starred = !x.starred; b.classList.toggle('on', x.starred); API({ op: 'modify', id: x.id, action: x.starred ? 'star' : 'unstar' }); }; });
    wireCompose();
  }

  function bulk(a, ids) { if (!ids.length) return; var m = S.el.querySelector('#emBulkMsg'); if (m) m.textContent = 'Working…';
    API({ op: 'bulk', action: a, ids: ids }).then(function (r) { if (!r || !r.ok) { if (m) m.textContent = (r && r.error) || 'Didn\'t work.'; return; }
      if (a === 'read' || a === 'unread') S.items.forEach(function (x) { if (ids.indexOf(x.id) > -1) rdSet(x, a === 'unread'); }); else S.items = S.items.filter(function (x) { return ids.indexOf(x.id) < 0; });
      S.sel = {}; if (S.cur >= S.items.length) S.cur = S.items.length - 1; drawList(); counts(); }); }
  /* Opening is instant: the conversation is fetched while the pointer rests on it (without marking it read). */
  function prefetch(id) { if (S.cache[id]) return; S.cache[id] = API({ op: 'thread', id: id, peek: true }).then(function (j) { if (!j || !j.ok) delete S.cache[id]; return j; }, function () { delete S.cache[id]; return null; }); }
  /* A new email saved as a draft (not a reply): opens it in the box above the list. */
  function openDraft(n) { API({ op: 'draftbyid', draftId: n }).then(function (r) { if (!r || !r.ok) { alert((r && r.error) || 'Couldn\'t open it.'); list(); return; }
    var d = r.draft; S.compose = { to: d.to, cc: d.cc, subject: d.subject, body: d.body, html: d.html || '', threadId: d.threadId, inReplyTo: d.inReplyTo, refs: d.refs, draftId: d.draftId, savedAt: d.at, by: d.mine ? '' : d.by };
    if (d.threadId) openThread(d.threadId); else { drawList(); window.scrollTo(0, 0); var gmm = document.querySelector('#tabEmail .gm-main'); if (gmm) gmm.scrollTop = 0; } }); }
  function staffFirst() { return (S.st && S.st.staff) || ''; }
  function sig() { return (S.st && S.st.sig) ? '\n\nKind regards,' : '\n\nKind regards,\n' + staffFirst() + '\nAustralian Martial Arts'; } // 30 Dec 2026: with the signature card, the card follows "Kind regards,"
  /* 30 Dec 2026 (Tate): the signature card, shown under the message as it will be sent, and editable */
  function sigBox() { var g = S.st && S.st.sig; if (!g) return '';
    if (S.sigEdit) { var SC = ['', 'Marrickville', 'Sydenham', 'Concord', 'Auburn', 'Sylvania'];
      return '<div class="em-sig"><div class="em-sigf"><label>Name<input id="sgN" value="' + esc(g.name) + '"></label><label>Pronouns<input id="sgP" value="' + esc(g.pronouns) + '" placeholder="e.g. she/her (optional)"></label>' +
        '<label>Role<input id="sgT" value="' + esc(g.title) + '" placeholder="' + esc(g.auto && g.auto.title || 'Instructor') + '"></label><label>Review link for<select id="sgS">' + SC.map(function (x) { return '<option value="' + x + '"' + (x === g.school ? ' selected' : '') + '>' + (x || 'Marrickville (default)') + '</option>'; }).join('') + '</select></label></div>' +
        '<button type="button" class="gm-send" id="sgSave" style="height:32px">Save signature</button> <button type="button" class="gm-ib" id="sgCancel" style="width:auto;padding:0 10px">Cancel</button></div>'; }
    return '<div class="em-sig em-sig1"><span>Signature card added when sent: <b>' + esc(g.name) + '</b>, ' + esc(g.title) + '</span><a href="#" id="sgShow" class="em-sige">' + (S.sigShow ? 'Hide' : 'Show') + '</a><a href="#" id="sgEdit" class="em-sige">Edit</a>' +
      (S.sigShow ? '<div class="em-sigc">' + g.html + '</div>' : '') + '</div>'; }
  function sigWire() {
    var sh = S.el.querySelector('#sgShow'); if (sh) sh.onclick = function (ev) { ev.preventDefault(); S.sigShow = !S.sigShow; keepC(); drawThread2(); };
    var e = S.el.querySelector('#sgEdit'); if (e) e.onclick = function (ev) { ev.preventDefault(); S.sigEdit = true; keepC(); drawThread2(); };
    var c = S.el.querySelector('#sgCancel'); if (c) c.onclick = function () { S.sigEdit = false; keepC(); drawThread2(); };
    var sv = S.el.querySelector('#sgSave'); if (sv) sv.onclick = function () { sv.disabled = true; var v = function (id) { return S.el.querySelector('#' + id).value; };
      API({ op: 'sigsave', name: v('sgN'), pronouns: v('sgP'), title: v('sgT'), school: v('sgS') }).then(function (r) { sv.disabled = false; if (r && r.ok) { S.st.sig = r.sig; S.sigEdit = false; keepC(); drawThread2(); } else alert((r && r.error) || 'Could not save.'); }); };
  }
  function keepC() { var c = S.compose; if (!c || !S.el) return; var q = function (id) { return S.el.querySelector('#' + id); }; if (q('emTo')) c.to = q('emTo').value; if (q('emCc')) c.cc = q('emCc').value; if (q('emSub')) c.subject = q('emSub').value; var eb = q('emBody'); if (eb) { c.body = eb.innerText.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n'); c.html = isFormatted(eb.innerHTML) ? eb.innerHTML : ''; } }
  function drawThread2() { if (S.open && S.th) drawThread(); else drawList(); }

  /* 16 Dec 2026 (Tate: "images don't show"): pictures inside an email (src="cid:...") are parts of the email itself; fetch each one and show it in place */
  function emCidOf(f) { return String(f.cid || '').toLowerCase(); }
  function emInl(m, f) { var c = emCidOf(f); return !!(f.inline || (c && String(m.html || '').toLowerCase().indexOf('cid:' + c) >= 0)); }
  var EMIMG = {};   // pictures already fetched (msg:att -> data URL), so a redraw shows them at once instead of fetching again
  function emCids(fr, m, fit) {
    var d; try { d = fr.contentDocument; } catch (e) { return; } if (!d) return;
    Array.prototype.forEach.call(d.querySelectorAll('img'), function (img) {
      var src = img.getAttribute('src') || ''; if (!/^cid:/i.test(src)) return;
      var c = src.slice(4).replace(/^<|>$/g, '').toLowerCase(), nm = (img.getAttribute('alt') || '').toLowerCase();
      var f = m.files.filter(function (x) { return emCidOf(x) === c; })[0] || m.files.filter(function (x) { return nm && String(x.name || '').toLowerCase() === nm && /^image\//.test(x.type || ''); })[0]; if (!f) return;
      var key = m.id + ':' + (f.id || f.cid);
      var show = function (url) { img.onload = fit; img.src = url; };
      if (EMIMG[key]) { show(EMIMG[key]); return; }
      img.style.minHeight = '40px'; img.setAttribute('alt', 'Loading picture…');
      var p = f.data ? Promise.resolve({ ok: true, data: f.data }) : (EMIMG[key + ':p'] || (EMIMG[key + ':p'] = API({ op: 'attachment', msg: m.id, att: f.id })));
      p.then(function (r) { if (!r || !r.ok || !r.data) { delete EMIMG[key + ':p']; img.setAttribute('alt', 'Couldn’t load ' + (f.name || 'the picture') + ' (try the download in Gmail)'); return; }
        EMIMG[key] = 'data:' + (f.type || 'image/jpeg') + ';base64,' + String(r.data).replace(/-/g, '+').replace(/_/g, '/'); if (img.isConnected) show(EMIMG[key]); },
        function () { delete EMIMG[key + ':p']; img.setAttribute('alt', 'Couldn’t load the picture'); });
    });
  }

  /* 18 Dec 2026 (Tate: "make attachments show up like preview rather than downloading"): pictures, PDFs, text, audio and video open in a
     preview over the page (Esc or click outside to close), with Download and Open in a new tab. Anything else (Word, Excel...) still downloads. */
  function amaPreview(f) {
    var name = String(f.name || 'file'), ty = String(f.type || '').toLowerCase(), ext = (name.split('.').pop() || '').toLowerCase(), url = f.url;
    var kind = /^image\//.test(ty) || /^(png|jpe?g|gif|webp|bmp|svg|heic)$/.test(ext) ? 'img' : ty === 'application/pdf' || ext === 'pdf' ? 'pdf' : /^video\//.test(ty) || /^(mp4|mov|webm)$/.test(ext) ? 'video' : /^audio\//.test(ty) || /^(mp3|m4a|wav|ogg)$/.test(ext) ? 'audio' : /^text\//.test(ty) || /^(txt|csv|log)$/.test(ext) ? 'text' : '';
    var dl = function () { var a = document.createElement('a'); a.href = url; a.download = name; a.rel = 'noopener'; if (!f.blob) a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove(); };
    if (!kind) { dl(); return; }
    var old = document.getElementById('amaPv'); if (old) old.remove();
    var o = document.createElement('div'); o.id = 'amaPv'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', name);
    o.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.72);display:flex;flex-direction:column;padding:16px;gap:10px';
    var bs = 'font:600 14px system-ui,-apple-system,sans-serif;border-radius:999px;padding:7px 14px;cursor:pointer;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.12);color:#fff;text-decoration:none';
    var body = kind === 'img' ? '<img alt="' + esc(name) + '" style="max-width:100%;max-height:100%;object-fit:contain;border-radius:8px;background:#fff">' : kind === 'pdf' ? '<iframe title="' + esc(name) + '" style="width:min(1000px,100%);height:100%;border:0;border-radius:8px;background:#fff"></iframe>' :
      kind === 'video' ? '<video controls autoplay style="max-width:100%;max-height:100%;border-radius:8px;background:#000"></video>' : kind === 'audio' ? '<audio controls autoplay style="width:min(520px,100%)"></audio>' : '<pre style="width:min(1000px,100%);height:100%;overflow:auto;margin:0;padding:16px;border-radius:8px;background:#fff;color:#111;font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap">Loading\u2026</pre>';
    o.innerHTML = '<div style="display:flex;align-items:center;gap:8px;color:#fff"><b style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 15px system-ui,-apple-system,sans-serif">' + esc(name) + '</b><button type="button" data-pv="dl" style="' + bs + '">Download</button><a href="#" data-pv="tab" target="_blank" rel="noopener" style="' + bs + '">New tab</a><button type="button" data-pv="x" aria-label="Close" style="' + bs + '">Close</button></div>' +
      '<div data-pv="b" style="flex:1;min-height:0;display:flex;align-items:center;justify-content:center">' + body + '</div>';
    var el = o.querySelector('[data-pv="b"]').firstChild; o.querySelector('[data-pv="tab"]').href = url;
    if (kind === 'text') fetch(url).then(function (r) { return r.text(); }).then(function (s) { el.textContent = s.slice(0, 500000); }, function () { el.textContent = 'Couldn\u2019t show it: use Download.'; }); else el.src = url;
    var close = function () { o.remove(); document.removeEventListener('keydown', esc1, true); if (f.blob) setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 60000); };
    var esc1 = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('keydown', esc1, true);
    o.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('[data-pv]'); if (e.target === o || (a && a.dataset.pv === 'b' && e.target === a)) close(); else if (a && a.dataset.pv === 'x') close(); else if (a && a.dataset.pv === 'dl') dl(); });
    document.body.appendChild(o); o.querySelector('[data-pv="x"]').focus();
  }
  window.AMA_PREVIEW = amaPreview;

  /* 16 Dec 2026: the quoted part of a reply (Gmail, Apple Mail, Outlook, Yahoo), hidden until ••• is pressed */
  var EMQSEL = '.gmail_quote,blockquote[type=cite],#appendonsend~*,#divRplyFwdMsg,#divRplyFwdMsg~*,.yahoo_quoted,[id^=mail-editor-reference-message],.moz-cite-prefix,blockquote.moz-cite';
  var EMQCSS = EMQSEL.split(',').map(function (x) { return '.amaq ' + x; }).join(',') + '{display:none!important}';
  var EMQRE = /^(?:On\s.{4,300}\swrote:\s*$|-{2,}\s*Original Message|_{8,}\s*$|From:\s.+\n(?:Sent|Date):\s)|^>/m;
  function emMain(t) { t = String(t || ''); var k = t.search(EMQRE); return k > 0 ? t.slice(0, k).replace(/\s+$/, '') : t; }
  function emHasQ(m) { return m.html ? /gmail_quote|type="?cite|appendonsend|divRplyFwdMsg|yahoo_quoted|mail-editor-reference-message|moz-cite/i.test(m.html) : emMain(m.text) !== String(m.text || ''); }
  function emSnip(m) {
    var t = '';
    if (m.html) { try { var d = new DOMParser().parseFromString(String(m.html).replace(/<(br|\/div|\/p|\/li|\/h\d|\/tr)\b/gi, ' <$1'), 'text/html'); Array.prototype.forEach.call(d.querySelectorAll(EMQSEL + ',style,script,title'), function (x) { x.remove(); }); t = d.body ? d.body.textContent : ''; } catch (e) { t = String(m.html).replace(/<[^>]+>/g, ' '); } }
    else t = emMain(m.text);
    return t.replace(/\s+/g, ' ').trim().slice(0, 160);
  }
  function openThread(id) {
    S.open = id; S.th = null; if (S.compose && S.compose.threadId && S.compose.threadId !== id) S.compose = null; S.work = null; S.ins = null; S.sug = null; S.fam = undefined; shell('<p class="note">Opening…</p>');
    var pre = S.cache[id]; delete S.cache[id];
    (pre ? pre.then(function (j) { if (j && j.ok) { var it0 = itemOf(id); if (j.unread || (it0 && it0.unread)) API({ op: 'modify', id: id, action: 'read' }); } return j && j.ok ? j : API({ op: 'thread', id: id }); }) : API({ op: 'thread', id: id })).then(function (j) {
      if (S.open !== id) return;
      S.cur = S.items.map(function (x) { return x.id; }).indexOf(id);
      if (!j || !j.ok) { shell('<p class="msg err">' + esc((j && j.error) || 'Couldn\'t open it.') + '</p><button type="button" class="chip" id="emBack">Back</button>'); S.el.querySelector('#emBack').onclick = back; return; }
      S.th = j; S.fam = j.family || null; var it = S.items.filter(function (x) { return x.id === id; })[0]; rdSet(it, false); S.other = null;
      if (S.compose && S.compose.threadId && S.compose.threadId !== id) S.compose = null; drawThread();
      // A saved draft for this email: yours opens straight away; someone else's is offered on the right.
      if (!S.compose || !S.compose.threadId) API({ op: 'draftget', threadId: id }).then(function (r) { if (S.open !== id || (S.compose && S.compose.threadId) || !r || !r.ok || !r.draft) return; var d = r.draft;
        if (d.mine && !S.compose) { S.compose = { to: d.to, cc: d.cc, subject: d.subject, body: d.body, html: d.html || '', threadId: id, inReplyTo: d.inReplyTo, refs: d.refs, draftId: d.draftId, savedAt: d.at }; drawThread(); }
        else { S.other = d; drawSide(); } });
      var refs = []; j.messages.forEach(function (m) { ((m.subject || '') + ' ' + (m.text || String(m.html || '').replace(/<[^>]+>/g, ' '))).replace(/\b([A-Z]{1,3}[0-9][0-9A-Z-]{3,19})\b/g, function (x) { if (refs.indexOf(x) < 0 && refs.length < 8) refs.push(x); return x; }); });
      S.links = null; API({ op: 'links', email: j.email, key: (j.family && j.family.key) || '', refs: refs }).then(function (r) { if (S.open !== id) return; S.links = r && r.ok ? r.groups : []; drawSide(); });
      API({ op: 'work', id: id }).then(function (w) { if (S.open !== id || !w || !w.ok) return; S.work = w; if (w.tags) S.labels = w.tags; drawSide(); });
      API({ op: 'insight', id: id, email: j.email }).then(function (r) { if (S.open !== id) return; S.ins = r && r.ok ? r.insight : { error: (r && r.error) || 'No answer' }; drawSide();
        if (S.ins && !S.ins.error && ['system', 'spam', 'supplier'].indexOf(S.ins.tag) < 0) { S.sug = { busy: true }; drawSide(); suggest(id); } });
    });
  }
  function suggest(id) { API({ op: 'suggest', id: id }).then(function (r) { if (S.open !== id) return; S.sug = r && r.ok ? { text: r.text } : { error: (r && r.error) || 'The AI didn\'t answer.' }; drawSide(); }); }
  function back() { S.open = null; S.th = null; S.compose = null; if (!S.items.length) list(); else drawList(); counts(); }

  function drawThread() {
    var j = S.th, ms = j.messages, it = S.items.filter(function (x) { return x.id === j.id; })[0], tg = (it && it.meta && it.meta.tag) || (S.ins && S.ins.tag) || '';
    var h = '<div class="gm-bar"><button type="button" class="gm-ib" id="emBack" title="Back to the list (U)">' + IC.back + '</button>' +
      '<button type="button" class="gm-ib" data-act="archive" title="Archive (E)">' + IC.arch + '</button><button type="button" class="gm-ib" id="emDoneT" title="Done (D)">' + IC.check + '</button>' +
      '<button type="button" class="gm-ib" data-act="unread" title="Mark as unread">' + IC.mail + '</button><span class="gm-sp"></span>' +
      (S.cur > -1 && S.items.length ? '<span class="gm-pg">' + (S.cur + 1) + ' of ' + S.items.length + (S.next ? '+' : '') + '</span><button type="button" class="gm-ib" data-nav="-1" title="Newer (K)"' + (S.cur > 0 ? '' : ' disabled style="opacity:.35"') + '>' + IC.left + '</button><button type="button" class="gm-ib" data-nav="1" title="Older (J)"' + (S.cur < S.items.length - 1 ? '' : ' disabled style="opacity:.35"') + '>' + IC.right + '</button>' : '') + '</div>' +
      '<div class="gm-th"><div class="gm-subj">' + esc(ms[0].subject || '(no subject)') + (tg ? pill(tg) : '') + '</div><div class="em-grid"><div>';
    // 16 Dec 2026 (Tate: "email chains look ugly"): like Gmail, only the newest message is open; older ones are one line each (tap to open),
    // a long run of them folds into "N more", and each message's quoted copy of the earlier emails is hidden behind •••
    var X = S.exp && S.exp.id === j.id ? S.exp : (S.exp = { id: j.id, open: {}, all: false, q: {} }), last = ms.length - 1;
    var isOpen = function (m, i) { return i === last || !!X.open[m.id]; };
    var shut = []; ms.forEach(function (m, i) { if (!isOpen(m, i)) shut.push(i); });
    var fold = !X.all && shut.length > 3 ? shut.slice(1, -1) : [];
    var foldShown = false;
    h += ms.map(function (m, i) { var nm = who(m.from);
      if (fold.indexOf(i) >= 0) { if (foldShown) return ''; foldShown = true; return '<button type="button" class="gm-fold" id="emFold"><span>' + fold.length + '</span>more messages</button>'; }
      if (!isOpen(m, i)) return '<div class="gm-m gm-mc' + (m.draft ? ' isdr' : '') + '" data-mx="' + esc(m.id) + '" title="Open this message">' + avatar(nm) + '<div class="gm-mcl"><b>' + (m.draft ? '<span class="gm-lb draft">Draft</span>' : '') + esc(nm) + '</b><span>' + esc(emSnip(m)) + '</span></div><div class="tm">' + esc(when(m.at)) + '</div></div>';
      var q = emHasQ(m), showQ = !!X.q[m.id], body = m.html ? '<iframe sandbox="allow-same-origin" data-i="' + i + '"></iframe>' : '<div class="gm-mb">' + esc(showQ ? m.text : emMain(m.text)) + '</div>';
      return (m.draft ? '<div class="em-drb" style="margin-left:72px">' + IC.file + 'Draft, not sent. The family hasn\u2019t seen this.</div>' : '') + '<div class="gm-m' + (m.draft ? ' isdr' : '') + (i < last ? ' gm-mo' : '') + '"' + (i < last ? ' data-mx="' + esc(m.id) + '"' : '') + '>' + avatar(nm) + '<div style="min-width:0"><div class="gm-mh"><div class="w"><b>' + esc(nm) + '</b> <span class="a">&lt;' + esc(addr(m.from)) + '&gt;</span><div class="t">to ' + esc(m.to) + (m.cc ? ', cc ' + esc(m.cc) : '') + '</div></div><div class="tm">' + longWhen(m.at) + '</div>' +
        '<button type="button" class="gm-ib" data-rep="1" title="Reply" style="width:36px;height:36px;margin-top:-6px">' + IC.reply + '</button></div>' +
        body + (q ? '<button type="button" class="gm-dots" data-q="' + i + '" title="' + (showQ ? 'Hide' : 'Show') + ' the earlier emails quoted in this one">•••</button>' : '') +
        (m.files.some(function (f) { return !emInl(m, f); }) ? '<div class="gm-att">' + m.files.map(function (f, k) { if (emInl(m, f)) return ''; return '<button type="button" data-att="' + i + ':' + k + '" title="Open ' + esc(f.name) + '">' + IC.clip + '<span>' + esc(f.name) + '</span></button>'; }).join('') + '</div>' : '') + '</div></div>';
    }).join('');
    if (S.compose && S.compose.threadId === j.id) h += composeBox();
    else h += '<div class="gm-rbtns"><button type="button" class="gm-pill" id="emReply">' + IC.reply + 'Reply</button></div>';
    h += '</div><div class="em-side" id="emSide"></div></div></div>';
    if (S.compose && !S.compose.threadId) h += composeBox();
    shell(h); drawSide();
    Array.prototype.forEach.call(S.el.querySelectorAll('iframe[data-i]'), function (f) { var m = ms[+f.dataset.i]; f.setAttribute('scrolling', 'no'); f.srcdoc = '<base target="_blank"><style>' + EMQCSS + 'html,body{overflow:hidden}body{font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;margin:0;color:#222;word-break:break-word}img{max-width:100%;height:auto}</style>' + m.html;
      f.onload = function () { try { if (!(S.exp && S.exp.q[m.id])) f.contentDocument.body.classList.add('amaq'); } catch (e) { /* shows everything */ }
        var fit = function () { try { f.style.height = (f.contentDocument.body.scrollHeight + 16) + 'px'; } catch (e) { f.style.height = '500px'; } }; fit(); emCids(f, m, fit);
        try { if (window.ResizeObserver) new ResizeObserver(fit).observe(f.contentDocument.body); } catch (e) { /* refits on picture load anyway */ }
        // 16 Dec 2026 (Tate: "wouldn't let me scroll"): the mouse wheel over an email scrolls the page, not the email's frame
        try { f.contentDocument.addEventListener('wheel', function (e) { var sc = f.parentNode; while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentNode;
          (sc && sc !== document.body ? sc : document.scrollingElement || document.documentElement).scrollBy(0, e.deltaY); e.preventDefault(); }, { passive: false }); } catch (e) { /* not reachable */ }
      }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('.gm-mc[data-mx]'), function (r) { r.onclick = function () { X.open[r.dataset.mx] = true; drawThread(); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('.gm-mo[data-mx] .gm-mh .w'), function (r) { r.onclick = function () { delete X.open[r.closest('[data-mx]').dataset.mx]; drawThread(); }; r.title = 'Fold this message'; r.style.cursor = 'pointer'; });
    var fd = S.el.querySelector('#emFold'); if (fd) fd.onclick = function () { X.all = true; drawThread(); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-q]'), function (b) { b.onclick = function () { var m = ms[+b.dataset.q], on = !X.q[m.id]; X.q[m.id] = on; b.title = (on ? 'Hide' : 'Show') + ' the earlier emails quoted in this one';
      var box = b.parentNode, fr = box.querySelector('iframe[data-i]');
      if (fr) { try { fr.contentDocument.body.classList.toggle('amaq', !on); fr.style.height = (fr.contentDocument.body.scrollHeight + 16) + 'px'; } catch (e) { /* not reachable */ } }
      else { var mb = box.querySelector('.gm-mb'); if (mb) mb.textContent = on ? m.text : emMain(m.text); } }; });
    S.el.querySelector('#emBack').onclick = back;
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-act]'), function (b) { b.onclick = function () { API({ op: 'modify', id: j.id, action: b.dataset.act }).then(function () { if (b.dataset.act === 'archive') { S.items = S.items.filter(function (x) { return x.id !== j.id; }); undoMsg(j.id, 'archive'); } else { rdSet(itemOf(j.id), true); } back(); }); }; });
    var dn = S.el.querySelector('#emDoneT'); if (dn) dn.onclick = function () { dn.disabled = true; API({ op: 'done', id: j.id }).then(function () { S.items = S.items.filter(function (x) { return x.id !== j.id; }); back(); undoMsg(j.id, 'done'); }); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-nav]'), function (b) { b.onclick = function () { var n = S.items[S.cur + Number(b.dataset.nav)]; if (n) { S.cur += Number(b.dataset.nav); openThread(n.id); } }; });
    var rp = S.el.querySelector('#emReply'); if (rp) rp.onclick = function () { startReply(''); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-rep]'), function (b) { b.onclick = function () { startReply(''); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-att]'), function (b) { b.onclick = function () { var p = b.dataset.att.split(':'), m = ms[+p[0]], f = m.files[+p[1]], sp = b.querySelector('span'), was = sp.textContent; sp.textContent = 'Opening…';
      API({ op: 'attachment', msg: m.id, att: f.id }).then(function (r) { sp.textContent = was; if (!r || !r.ok) { alert((r && r.error) || 'Couldn\'t open it.'); return; }
        var bin = atob(r.data.replace(/-/g, '+').replace(/_/g, '/')), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        var url = URL.createObjectURL(new Blob([u8], { type: f.type || 'application/octet-stream' })); amaPreview({ name: f.name, type: f.type, url: url, blob: true }); }); }; });
    wireCompose();
  }
  function startReply(body) { var j = S.th, ms = j.messages, last = ms[ms.length - 1];
    var re = /^re:/i.test(ms[0].subject) ? ms[0].subject : 'Re: ' + ms[0].subject, fr = addr(last.from).toLowerCase() === 'info@australianmartialarts.com.au' ? last.to : addr(last.from);
    if (!S.compose) S.compose = { to: fr, subject: re, body: body || sig(), threadId: j.id, inReplyTo: last.msgId, refs: last.refs };
    drawThread();
    var c = S.el.querySelector('#emCmp'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); var t = S.el.querySelector('#emBody'); if (t) { t.focus(); try { var rg = document.createRange(); rg.setStart(t, 0); rg.collapse(true); var sl = getSelection(); sl.removeAllRanges(); sl.addRange(rg); } catch (e) {} } }

  /* The side panel: the family, what the email is about (with one-tap actions), who is handling it, and team notes. */
  // 27 Dec 2026: the family card (who, children with belts, what's open), shared by Gmail and EFC/GHL emails
  function famParts(f, em) { var h = '', fb = '';
      var mob = String(f.mobile || '');
      h += '<div class="sx-who2">' + avatar(f.title) + '<div class="sx-id"><b>' + esc(f.title) + '</b><span>' + (mob ? '<a href="tel:' + esc(mob.replace(/[^\d+]/g, '')) + '">' + esc(mob) + '</a>' : esc(em)) + (f.school ? ' · ' + esc(f.school) : '') + '</span></div>' +
        (em ? '<button type="button" class="gm-ib" id="emCopy" title="Copy ' + esc(em) + '">' + IC.copy + '</button>' : '') + '<button type="button" class="gm-ib" id="emFam" title="Open their family page">' + IC.user + '</button></div>';
      if ((f.students || []).length) fb += '<div class="sx-sub">' + (f.students.length === 1 ? 'Student' : f.students.length + ' students') + '</div>' + f.students.map(function (x) { var d = daysAgo(x.last), cold = d != null && d > 21 && !x.trial;
        return '<div class="sx-kid"><span class="sx-belt" style="background:' + beltC(x.belt) + '" title="' + esc(x.belt ? x.belt + ' belt' : 'Belt not known') + '"></span><div><b>' + esc(x.name) + '</b>' + (x.trial ? '<em class="sx-tg">Trial</em>' : '') +
          '<small>' + esc([x.belt && x.belt + ' belt', x.program, x.school && x.school !== f.school ? x.school : ''].filter(Boolean).join(' · ')) + '</small>' +
          (x.last ? '<small class="' + (cold ? 'sx-cold' : '') + '">Last class ' + esc(d != null ? (d === 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago') : x.last) + (x.lastMonth !== '' && x.lastMonth != null ? ' · ' + esc(x.lastMonth) + ' last month' : '') + '</small>' : '') + '</div></div>'; }).join('');
      if ((f.need || []).length) fb += '<div class="sx-sub">Open for this family</div>' + f.need.map(function (n) { return '<div class="sx-need">' + IC.clock + '<span>' + esc(n) + '</span></div>'; }).join('');
    return [h, fb]; }
  function drawSide() {
    var el = S.el && S.el.querySelector('#emSide'); if (!el || !S.th) return;
    var f = S.fam, I = S.ins, W = S.work, h = '', fb = '', me = String((S.work && S.work.me) || '');
    var sec = function (ic, title, body, cls) { return '<div class="em-card' + (cls ? ' ' + cls : '') + '"><div class="sx-h">' + ic + '<span>' + title + '</span></div>' + body + '</div>'; };
    // 15 Dec 2026 (Tate: "the info on the side should be better"): who it's from first (contact card, children with belts and how often
    // they train, what's open), then what the email is about with the one-tap actions, the suggested reply, who's on it and notes.
    if (f) { var fp = famParts(f, S.th.email || ''); h += fp[0]; fb += fp[1];
    } else if (S.fam === null) h += '<div class="sx-who2">' + avatar(who(S.th.messages[0].from)) + '<div class="sx-id"><b>' + esc(who(S.th.messages[0].from)) + '</b><span>Not an AMA family yet</span></div></div>';
    else h += '<div class="sx-who2"><small class="sx-none">Looking up the family…</small></div>';
    var ab = '';
    if (!I) ab = '<small class="sx-none">Reading the email…</small>';
    else if (I.error) ab = '<small class="sx-none">' + esc(I.error) + '</small>';
    else {
      ab = '<div class="sx-sum">' + pill(I.tag) + esc(I.summary || '') + '</div><div class="sx-col">';
      if (I.action === 'cancel' || I.tag === 'cancel') ab += '<button type="button" class="sx-b pri" data-req="cancel">Log cancellation request</button>';
      if (I.action === 'hold' || I.tag === 'hold') ab += '<button type="button" class="sx-b pri" data-req="hold">Log hold request</button>';
      if (I.action === 'trial' || I.tag === 'enquiry') ab += '<button type="button" class="sx-b pri" id="emTrial">Book a trial (filled in)</button>';
      if (I.party || (I.go || []).indexOf('parties') > -1) ab += '<button type="button" class="sx-b pri" id="emParty">Add party enquiry</button>';
      if (I.private || (I.go || []).indexOf('privates') > -1) ab += '<button type="button" class="sx-b pri" id="emPv">Book a private lesson</button>';
      ab += '</div><div class="sx-acts">';
      var GOL = { trials: 'Trials', close: 'Close the sale', parties: 'Birthday parties', privates: 'Private lessons', camp: 'Holiday camp', pno: 'Parents\' Night Out', holds: 'Holds', cancels: 'Cancels', grading: 'Gradings', shop: 'Shop', referrals: 'Referrals' };
      (I.go || []).forEach(function (g) { if (GOL[g]) ab += '<button type="button" class="sx-b" data-go="' + g + '">' + GOL[g] + IC.right + '</button>'; });
      ab += '<button type="button" class="sx-b" id="emAiR">' + IC.ai + 'Draft with AI</button></div><div id="emReqMsg" class="sx-msg"></div>';
      if ((I.quick || []).length) ab += '<div class="sx-sub">Quick replies</div><div class="sx-acts">' + I.quick.slice(0, 3).map(function (q, i) { return '<button type="button" class="sx-b" data-quick="' + i + '" title="' + esc(q.text) + '">' + IC.reply + esc(q.label) + '</button>'; }).join('') + '</div>';
    }
    if (S.other && !(S.compose && S.compose.threadId)) ab += '<div class="sx-sub">Draft reply</div><div class="sx-warn"><div><b>' + esc(first(S.other.by)) + '</b> started a reply (' + esc(longWhen(S.other.at)) + ').</div><div class="sx-quote">' + esc(String(S.other.body).slice(0, 400)) + '</div><div class="sx-acts"><button type="button" class="sx-b pri" id="emOther">Open their draft</button></div></div>';
    if (S.sug) ab += '<div class="sx-sub">Suggested reply</div>' + (S.sug.busy ? '<small class="sx-none">Writing a reply using the family’s details…</small>' : S.sug.error ? '<small class="sx-none">' + esc(S.sug.error) + '</small>' :
      '<div class="sx-quote">' + esc(S.sug.text).replace(/\[check:[^\]]*\]/g, function (m) { return '<mark>' + m + '</mark>'; }) + '</div><div class="sx-acts"><button type="button" class="sx-b pri" id="emSugUse">Use this reply</button><button type="button" class="sx-b" id="emSugNew">Write another</button></div><small class="sx-none">Read it and fill in anything highlighted before sending.</small>');
    var wb = '';
    if (!W) wb = '<small class="sx-none">Loading…</small>';
    else {
      var hn = W.status === 'done' ? W.doneBy : W.handler;
      wb = '<div class="sx-st">' + (hn ? avatar(hn) : '<span class="gm-av sx-nob">' + IC.user + '</span>') + '<div>' + (W.status === 'done' ? '<b>Done</b><small>by ' + esc(first(W.doneBy)) + (W.doneAt ? ', ' + longWhen(W.doneAt) : '') + '</small>' : W.handler ? '<b>' + esc(W.handler) + '</b><small>is handling this' + (W.handlerAt ? ' since ' + longWhen(W.handlerAt) : '') + '</small>' : '<b>Nobody yet</b><small>Take it so the team knows</small>') + '</div></div>' +
        '<div class="sx-acts">' + (W.status !== 'done' ? (W.handler && W.handler === me ? '<button type="button" class="sx-b" data-w="unclaim">Let go</button>' : '<button type="button" class="sx-b" data-w="claim">I’m handling this</button>') +
        '<button type="button" class="sx-b pri" data-w="done">' + IC.check + 'Done</button>' : '<button type="button" class="sx-b" data-w="reopen">Reopen</button>') + '</div>' +
        (W.status !== 'done' ? '<div class="sx-give"><label>Give to <select id="emGive"><option value="">' + (W.handler ? 'Team inbox (nobody)' : 'Choose a person…') + '</option>' +
          (S.people || []).map(function (p) { return '<option' + (p === W.handler ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select></label></div>' : '') +
        '<div class="sx-sub">Team notes <span>(never sent)</span></div>' + (S.allNotes ? W.notes || [] : (W.notes || []).slice(-2)).map(function (n) { return '<div class="sx-note">' + esc(n.text) + '<small>' + esc(first(n.by)) + ', ' + longWhen(n.at) + '</small></div>'; }).join('') +
        '<textarea id="emNote" placeholder="Add a note for the team"></textarea><div class="sx-acts"><button type="button" class="sx-b" id="emNoteGo">Add note</button></div>';
    }
    // Everything this family has across AMA's systems, each a tap away (trials, joining, parties, private lessons, camp, holds...)
    var rb = S.links && S.links.length ? (S.links.map(function (g, gi) { return '<div class="sx-sub">' + esc(g.sys) + '</div>' +
      g.items.map(function (it, ii) { var k = gi + '_' + ii, op = S.linkOpen === k; return '<div class="sx-lk' + (op ? ' on' : '') + '" data-lk="' + k + '">' + IC.right + '<span>' + esc([it.when, it.what, it.status].filter(Boolean).join(' · ')) + '</span></div>' +
        (op ? '<div class="sx-det">' + (it.detail || []).map(function (kv) { return '<div><span>' + esc(kv[0]) + '</span> ' + esc(kv[1]) + '</div>'; }).join('') + '</div>' : ''); }).join('') +
      (g.screen ? '<button type="button" class="sx-b sx-go" data-go="' + esc(g.screen) + '">Open ' + esc(g.sys.replace(/^Mentioned in the email: /, '')) + IC.right + '</button>' : ''); }).join('') +
      (f && f.key ? '<div class="sx-acts"><button type="button" class="sx-b" id="emFam2">Everything on their family page</button></div>' : '')) : '';
    // 15 Dec 2026 (Tate: "too long still"): one short contact line, then tabs so only one part shows at a time
    var nn = W && (W.notes || []).length, tabs = [['about', 'About', ''], f ? ['family', 'Family', (f.need || []).length ? '<i class="sx-dot"></i>' : ''] : null, ['team', 'Team', nn ? nn : ''], rb ? ['records', 'Records', S.links.reduce(function (a, g) { return a + g.items.length; }, 0)] : null].filter(Boolean);
    if (!tabs.some(function (t) { return t[0] === S.sideTab; })) S.sideTab = 'about';
    if (W && W.notes && W.notes.length > 2 && !S.allNotes) wb = wb.replace('<textarea id="emNote"', '<button type="button" class="sx-more" id="emAllNotes">Show all ' + W.notes.length + ' notes</button><textarea id="emNote"');
    var body = { about: ab, family: fb || '<small class="sx-none">No students on this family.</small>', team: wb, records: rb }[S.sideTab];
    h += '<div class="sx-tabs">' + tabs.map(function (t) { return '<button type="button" class="sx-t' + (t[0] === S.sideTab ? ' on' : '') + '" data-stab="' + t[0] + '">' + t[1] + (t[2] !== '' ? '<em>' + t[2] + '</em>' : '') + '</button>'; }).join('') + '</div><div class="sx-body">' + body + '</div>';
    el.innerHTML = h;
    Array.prototype.forEach.call(el.querySelectorAll('[data-stab]'), function (b) { b.onclick = function () { S.sideTab = b.dataset.stab; drawSide(); }; });
    var an = el.querySelector('#emAllNotes'); if (an) an.onclick = function () { S.allNotes = true; drawSide(); };
    var cp = el.querySelector('#emCopy'); if (cp) cp.onclick = function () { try { navigator.clipboard.writeText(S.th.email); cp.title = 'Copied'; cp.style.color = 'var(--g-blue)'; } catch (e) {} };
    var reload = function () { API({ op: 'work', id: S.th.id }).then(function (w) { if (w && w.ok && S.th) { S.work = w; drawSide(); } }); };
    var fb = el.querySelector('#emFam'); if (fb) fb.onclick = function () { if (window.AMAOS_OPEN_FAMILY) window.AMAOS_OPEN_FAMILY(f.key); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-w]'), function (b) { b.onclick = function () { var op = b.dataset.w; b.disabled = true;
      API({ op: op, id: S.th.id }).then(function () { if (op === 'done') { var id = S.th.id; S.items = S.items.filter(function (x) { return x.id !== id; }); back(); return; } reload(); }); }; });
    // 16 Dec 2026 (Tate): give the email to one person (it goes into their own inbox, out of the team inbox; their phone gets a note)
    if (!S.people && !S.peopleAsk) { S.peopleAsk = true; API({ op: 'people' }).then(function (r) { if (r && r.ok && r.people && r.people.length) { S.people = r.people; if (S.th) drawSide(); } else setTimeout(function () { S.peopleAsk = false; }, 20000); }, function () { setTimeout(function () { S.peopleAsk = false; }, 20000); }); }
    var gv = el.querySelector('#emGive'); if (gv) gv.onchange = function () { var to = gv.value; if (to === (W && W.handler || '')) return; gv.disabled = true;
      API({ op: 'assign', id: S.th.id, to: to }).then(function (r) { if (!r || !r.ok) { alert((r && r.error) || 'That didn’t work. Try again.'); gv.disabled = false; return; }
        var it2 = S.items.filter(function (x) { return x.id === S.th.id; })[0]; if (it2 && it2.meta) it2.meta.handler = to; reload(); }); };
    var ng = el.querySelector('#emNoteGo'); if (ng) ng.onclick = function () { var t = el.querySelector('#emNote').value.trim(); if (!t) return; ng.disabled = true; API({ op: 'note', id: S.th.id, text: t, key: (f && f.key) || '' }).then(function (r) { reload(); if (r && r.ghl) setTimeout(function () { var x = S.el.querySelector('#emNote'); if (x) x.placeholder = 'Saved here and on their GHL contact.'; }, 400); }); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-quick]'), function (b) { b.onclick = function () { var q = I.quick[+b.dataset.quick]; S.compose = null; startReply(fill(q.text) + sig()); }; });
    if (W && W.replying) el.insertAdjacentHTML('afterbegin', '<div class="em-card" style="border-color:#b3261e"><b style="color:#b3261e">' + esc(W.replying) + ' is replying to this right now.</b><br><small>Check with them before you reply too.</small></div>');
    var ob = el.querySelector('#emOther'); if (ob) ob.onclick = function () { var d = S.other; S.compose = { to: d.to, cc: d.cc, subject: d.subject, body: d.body, html: d.html || '', threadId: d.threadId, inReplyTo: d.inReplyTo, refs: d.refs, draftId: d.draftId, savedAt: d.at, by: d.by }; S.other = null; drawThread(); var c = S.el.querySelector('#emCmp'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-lk]'), function (r) { r.onclick = function () { S.linkOpen = S.linkOpen === r.dataset.lk ? '' : r.dataset.lk; drawSide(); }; });
    var f2 = el.querySelector('#emFam2'); if (f2) f2.onclick = function () { if (window.AMAOS_OPEN_FAMILY) window.AMAOS_OPEN_FAMILY(f.key); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-go]'), function (b) { b.onclick = function () { if (window.AMAOS_GO) window.AMAOS_GO(b.dataset.go); }; });
    var su = el.querySelector('#emSugUse'); if (su) su.onclick = function () { S.compose = null; startReply(S.sug.text); };
    var sn = el.querySelector('#emSugNew'); if (sn) sn.onclick = function () { var id = S.th.id; S.sug = { busy: true }; drawSide(); API({ op: 'draft', id: id }).then(function (r) { if (S.open !== id) return; S.sug = r && r.ok ? { text: r.text } : { error: (r && r.error) || 'The AI didn\'t answer.' }; drawSide(); }); };
    var air = el.querySelector('#emAiR'); if (air) air.onclick = function () { startReply(''); var d = S.el.querySelector('#emDraft'); if (d) d.click(); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-req]'), function (b) { b.onclick = function () { var type = b.dataset.req, m = el.querySelector('#emReqMsg');
      var p = { op: 'logreq', id: S.th.id, type: type, from: (f && f.title) || I.from || who(S.th.messages[0].from), email: S.th.email, mobile: (f && f.mobile) || I.mobile || '', school: (f && f.school) || I.school || '', students: I.students || (f ? (f.students || []).filter(function (x) { return !x.trial; }).map(function (x) { return x.name; }).join(', ') : ''), summary: I.request || I.summary || S.th.messages[0].subject };
      if (!confirm('Log a ' + (type === 'cancel' ? 'cancellation' : 'hold') + ' request for ' + p.from + (p.students ? ' (' + p.students + ')' : '') + '?\n\nIt goes on Requests received, like any other request. Nothing is sent to the family.')) return;
      b.disabled = true; m.textContent = 'Logging…';
      API(p).then(function (r) { if (r && r.ok) { var done = '<b style="color:var(--ok,#1e6b3a)">Logged (' + esc(r.id) + ').</b> It\'s on Requests received now.'; m.innerHTML = done;
          API({ op: 'work', id: S.th.id }).then(function (w) { if (w && w.ok) { S.work = w; drawSide(); var mm = S.el.querySelector('#emReqMsg'); if (mm) mm.innerHTML = done; } }); }
        else { b.disabled = false; m.textContent = (r && r.error) || 'Couldn\'t log it.'; } }); }; });
    var tb = el.querySelector('#emTrial'); if (tb) tb.onclick = function () { var nm = ((f && f.title) || I.from || who(S.th.messages[0].from)).split(/\s+/), kid = (I.students || '').split(/\s*,\s*/)[0] || '';
      if (window.AMAOS_BOOK) window.AMAOS_BOOK({ bkFirst: nm[0] || '', bkLast: nm.slice(1).join(' '), bkPhone: (f && f.mobile) || I.mobile || '', bkEmail: S.th.email || '', bkK1: kid, bkWhy: 'Email to info@: ' + [I.summary, I.facts && I.facts.age && 'age ' + I.facts.age, I.facts && I.facts.days && 'prefers ' + I.facts.days, I.facts && I.facts.experience && 'experience: ' + I.facts.experience, I.facts && I.facts.goals && 'hopes for: ' + I.facts.goals].filter(Boolean).join('; '), loc: (I.facts && I.facts.school) || (f && f.school) || I.school || '' }); };
    var pb = el.querySelector('#emParty'); if (pb) pb.onclick = function () { var P = I.party || {}, nm2 = (f && f.title) || I.from || who(S.th.messages[0].from);
      var p = { op: 'partyenq', id: S.th.id, parent: nm2, mobile: (f && f.mobile) || I.mobile || '', email: S.th.email, child: P.child || (I.students || '').split(/\s*,\s*/)[0] || '', turning: P.turning || '', kids: P.kids || '', date: P.date || '', school: P.school || (f && f.school) || '', notes: I.summary || '' };
      if (!confirm('Add a party enquiry to Birthday parties?\n\n' + p.parent + (p.child ? ' for ' + p.child + (p.turning ? ' (turning ' + p.turning + ')' : '') : '') + (p.date ? ', ' + p.date : '') + (p.kids ? ', ' + p.kids + ' kids' : '') + '\n\nNothing is sent to the family.')) return;
      pb.disabled = true; var m = el.querySelector('#emReqMsg'); m.textContent = 'Adding…';
      API(p).then(function (r) { if (r && r.ok) { m.innerHTML = '<b style="color:var(--ok,#1e6b3a)">On Birthday parties (' + esc(r.id) + ').</b> <a href="#" id="emPartyGo">Open it</a>'; var g = el.querySelector('#emPartyGo'); if (g) g.onclick = function (e) { e.preventDefault(); window.AMAOS_GO && window.AMAOS_GO('parties'); }; } else { pb.disabled = false; m.textContent = (r && r.error) || 'Couldn\'t add it.'; } }); };
    var pvb = el.querySelector('#emPv'); if (pvb) pvb.onclick = function () { var V = I.private || {};
      if (window.AMAOS_PV) window.AMAOS_PV({ family: (f && f.title) || I.from || who(S.th.messages[0].from), mobile: (f && f.mobile) || I.mobile || '', student: V.student || (I.students || '').split(/\s*,\s*/)[0] || '', notes: ['Email to info@', V.instructor && 'asked for ' + V.instructor, V.times && 'times: ' + V.times].filter(Boolean).join('; '), instructor: V.instructor || '' }); };
  }

  function fill(t) { var f = S.fam || {}, I = S.ins || {};
    var kids = (f.students || []).filter(function (x) { return !x.trial; }).map(function (x) { return first(x.name); }); if (!kids.length && I.students) kids = String(I.students).split(/\s*,\s*/).map(first).filter(Boolean);
    var par = first(f.title || I.from || (S.th ? who(S.th.messages[0].from) : ''));
    return String(t || '').replace(/\{first\}/g, par || 'there').replace(/\{child\}/g, kids.length ? kids.slice(0, -1).join(', ') + (kids.length > 1 ? ' and ' : '') + kids[kids.length - 1] : '[check: child\'s name]')
      .replace(/\{school\}/g, f.school || I.school || '[check: school]').replace(/\{staff\}/g, staffFirst()); }

  // 17 Dec 2026 (Tate: "add email bold and all that"): formatting in the compose box, sent as a formatted email (the plain words go with it)
  function txt2html(t) { return esc(t || '').replace(/\n/g, '<br>'); }
  function bodyHtml(c) { return c.html || txt2html(c.body); }
  var FMT = [['bold', '<b>B</b>', 'Bold (Ctrl+B)'], ['italic', '<i>I</i>', 'Italic (Ctrl+I)'], ['underline', '<u>U</u>', 'Underline (Ctrl+U)'], ['strikeThrough', '<s>S</s>', 'Strikethrough'], '|',
    ['color', '<span style="border-bottom:3px solid #d93025;padding:0 2px">A</span>', 'Text colour'], '|', ['insertUnorderedList', '&#8226; List', 'Bulleted list'], ['insertOrderedList', '1. List', 'Numbered list'],
    ['formatBlock', '&#8220;', 'Quote'], ['link', 'Link', 'Add a link'], '|', ['removeFormat', 'T&#824;', 'Clear formatting']];
  var COLOURS = ['#202124', '#d93025', '#e37400', '#188038', '#1a73e8', '#9334e6', '#5f6368'];
  function fmtBar() { return '<div class="em-fmt" id="emFmt" style="position:relative">' + FMT.map(function (f) { return f === '|' ? '<span class="sep"></span>' : '<button type="button" data-fmt="' + f[0] + '" title="' + f[2] + '" aria-label="' + f[2] + '">' + f[1] + '</button>'; }).join('') +
    '<div class="clr" id="emClr">' + COLOURS.map(function (c) { return '<button type="button" data-clr="' + c + '" title="' + c + '" style="background:' + c + '"></button>'; }).join('') + '</div></div>'; }
  function isFormatted(h) { return /<(b|strong|i|em|u|s|strike|ul|ol|a|font|blockquote)\b|style="[^"]*(color|font-weight|font-style|text-decoration)/i.test(h || ''); }
  function setBody(text) { S.compose.body = text; S.compose.html = ''; var e = S.el.querySelector('#emBody'); if (e) e.innerHTML = txt2html(text); }
  // 27 Dec 2026 (Tate: "look the same between ghl emails, gmail emails and efc emails"): one reply box look for all three; Polish and Undo on each
  function polishBtns(p) { return '<button type="button" class="gm-pill em-pol" id="' + p + 'Polish" title="Fix spelling and grammar and make it read well. Nothing sends until you press Send.">' + IC.ai + 'Polish</button><button type="button" class="gm-pill em-pol" id="' + p + 'Undo" style="display:none">Undo</button>'; }
  function composeBox() {
    var c = S.compose, T = S.tpls || [], pop = !c.threadId;
    return '<div class="em-cmp ' + (pop ? 'pop' : 'inl') + (pop && c.min ? ' min' : '') + '" id="emCmp"><div class="gm-ch" id="emCmpH"><span>' + (c.threadId ? (c.by ? esc(first(c.by)) + '’s reply' : 'Reply') : (c.subject ? esc(c.subject) : 'New message')) + '</span>' +
      (pop ? '<button type="button" class="gm-ib" id="emMin" title="' + (c.min ? 'Open' : 'Minimise') + '">' + IC.min + '</button>' : '') + '<button type="button" class="gm-ib" id="emCancel" title="Save and close">' + IC.x + '</button></div>' +
      '<div class="em-drb" style="margin:8px 12px 0">' + IC.file + '<span>Draft, not sent yet. ' + (c.savedAt ? 'Saved ' + esc(longWhen(c.savedAt)) + (c.by ? ' by ' + esc(first(c.by)) : '') + '. ' : '') + 'Press Send when it\u2019s ready.</span></div>' +
      '<div class="gm-cf"><label for="emTo">To</label><input id="emTo" value="' + esc(c.to) + '" autocomplete="off"></div>' +
      '<div class="gm-cf"><label for="emCc">Cc</label><input id="emCc" value="' + esc(c.cc || '') + '" autocomplete="off"></div>' +
      '<div class="gm-cf"><input id="emSub" placeholder="Subject" value="' + esc(c.subject) + '"></div>' +
      '<div class="gm-cf"><select id="emTpl" title="Approved templates"><option value="">' + (S.tpls ? (T.length ? 'Insert a template…' : 'No approved templates yet') : 'Loading templates…') + '</option>' + groupOpts(T) + '</select></div>' +
      '<div id="emBody" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Message">' + bodyHtml(c) + '</div>' + sigBox() + fmtBar() +
      (c.threadId ? '<input id="emHint" class="gm-hint" placeholder="Optional: what the AI reply should say (e.g. offer Tuesday 4pm instead)" value="' + esc(c.hint || '') + '">' : '') +
      '<div class="em-files">' + S.files.map(function (f, i) { return '<span class="f">' + IC.clip + esc(f.name) + ' (' + Math.max(1, Math.round(f.size / 1024)) + ' KB) <a href="#" data-rmf="' + i + '" title="Remove">×</a></span>'; }).join('') + '</div>' +
      '<div class="gm-cb"><button type="button" class="gm-send" id="emSend">Send</button>' +
      '<label class="gm-ib" title="Attach files" style="cursor:pointer;margin-left:8px">' + IC.clip + '<input type="file" id="emFile" multiple hidden></label>' +
      (c.threadId ? '<button type="button" class="gm-ib" id="emDraft" title="Draft a reply with AI">' + IC.ai + '</button>' : '') + polishBtns('em') +
      '<span class="gm-sp"></span><span class="gm-pg" id="emSaved">' + (c.savedAt ? (c.by ? esc(first(c.by)) + '\'s draft, saved ' : 'Draft saved ') + esc(longWhen(c.savedAt)) : '') + '</span>' +
      '<button type="button" class="gm-ib" id="emDiscard" title="Discard draft">' + IC.trash + '</button>' +
      '<span class="gm-cmsg" id="emMsg">Sends from info@australianmartialarts.com.au, signed by you.</span></div></div>';
  }
  function groupOpts(T) { var by = {}; T.forEach(function (t) { (by[t.section] = by[t.section] || []).push(t); });
    var tag = (S.ins && S.ins.tag) || '', fit = { enquiry: /enquir|trial/i, hold: /hold|cancel/i, cancel: /hold|cancel/i, billing: /bill|pay/i, classes: /class|grad/i, events: /event|part|camp/i }[tag];
    return Object.keys(by).sort(function (a, b) { return fit ? (fit.test(b) ? 1 : 0) - (fit.test(a) ? 1 : 0) : 0; }).map(function (k) { return '<optgroup label="' + esc(k) + '">' + by[k].map(function (t) { return '<option value="' + esc(t.key) + '">' + esc(t.name) + '</option>'; }).join('') + '</optgroup>'; }).join(''); }
  function presence(on) { var id = S.compose && S.compose.threadId; clearInterval(S.pres); if (!id && on) return;
    var tid = id || S.presId; if (!tid) return; S.presId = on ? tid : '';
    API({ op: 'replying', id: tid, on: !!on }); if (on) S.pres = setInterval(function () { if (!S.compose) { presence(false); return; } API({ op: 'replying', id: tid, on: true }); }, 30000); }
  function wireCompose() {
    var box = S.el.querySelector('#emCmp'); if (!box) { if (S.presId) presence(false); return; }
    if (S.compose.threadId && S.presId !== S.compose.threadId) presence(true);
    var fi = S.el.querySelector('#emFile'); if (fi) fi.onchange = function () { Array.prototype.forEach.call(fi.files, function (f) { if (f.size > 15e6) { alert(f.name + ' is too big (15 MB at most).'); return; }
      var rd = new FileReader(); rd.onload = function () { S.files.push({ name: f.name, type: f.type || 'application/octet-stream', size: f.size, data: String(rd.result).split(',')[1] || '' }); if (S.open) drawThread(); else drawList(); }; rd.readAsDataURL(f); }); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-rmf]'), function (a) { a.onclick = function (e) { e.preventDefault(); S.files.splice(+a.dataset.rmf, 1); if (S.open) drawThread(); else drawList(); }; });
    if (!S.tpls) API({ op: 'tpl', a: 'list' }).then(function (j) { S.tpls = j && j.ok ? j.items.filter(function (t) { return t.status === 'approved'; }) : []; var sel = S.el.querySelector('#emTpl'); if (sel) sel.innerHTML = '<option value="">' + (S.tpls.length ? 'Start from a template…' : 'No approved templates yet') + '</option>' + groupOpts(S.tpls); });
    var keep = function () { S.compose.to = S.el.querySelector('#emTo').value; S.compose.cc = S.el.querySelector('#emCc').value; S.compose.subject = S.el.querySelector('#emSub').value; var eb = S.el.querySelector('#emBody'); S.compose.body = eb.innerText.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n'); S.compose.html = isFormatted(eb.innerHTML) ? eb.innerHTML : ''; var hi = S.el.querySelector('#emHint'); if (hi) S.compose.hint = hi.value; };
    /* Saved as you type (2 seconds after you stop), in AMA OS and in Gmail's Drafts. */
    var save = function () { clearTimeout(S.saveT); S.saveT = setTimeout(function () { var c = S.compose; if (!c || !(String(c.body || '').replace(sig(), '').trim() || c.subject && !c.threadId)) return;
      var sv = S.el.querySelector('#emSaved'); if (sv) sv.textContent = 'Saving draft…';
      API({ op: 'draftsave', draftId: c.draftId || 0, to: c.to, cc: c.cc, subject: c.subject, body: c.body, html: c.html || '', threadId: c.threadId || '', inReplyTo: c.inReplyTo || '', refs: c.refs || '' }).then(function (r) {
        if (!r || !r.ok || S.compose !== c) return; c.draftId = r.draftId; c.savedAt = r.at; c.by = ''; var sv2 = S.el.querySelector('#emSaved'); if (sv2) sv2.textContent = 'Draft saved ' + longWhen(r.at);
         }); }, 2000); };
    S.saveNow = save;
    box.oninput = function () { keep(); save(); };
    var eb = S.el.querySelector('#emBody'), clr = S.el.querySelector('#emClr'), saved = null;
    var mark = function () { var sl = getSelection(); if (sl.rangeCount && eb.contains(sl.anchorNode)) saved = sl.getRangeAt(0).cloneRange(); };
    var restoreSel = function () { eb.focus(); if (saved) { var sl = getSelection(); sl.removeAllRanges(); sl.addRange(saved); } };
    eb.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key).toLowerCase() === 'k') { e.preventDefault(); mark(); var lb = S.el.querySelector('[data-fmt=link]'); if (lb) lb.click(); } }); // Ctrl+K: add a link, as in Gmail
    eb.onkeyup = mark; eb.onmouseup = mark; eb.onblur = mark;
    var fmtDone = function () { mark(); keep(); save(); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-fmt]'), function (b) { b.onmousedown = function (e) { e.preventDefault(); }; b.onclick = function () { var f = b.dataset.fmt; restoreSel();
      if (f === 'color') { clr.classList.toggle('on'); clr.style.left = b.offsetLeft + 'px'; clr.style.top = (b.offsetTop - 38) + 'px'; return; }
      if (f === 'link') { var sl = getSelection(), u = prompt('Link address (web page or email address)', 'https://'); if (!u || u === 'https://') return; restoreSel();
        u = u.trim(); if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u)) u = 'mailto:' + u; else if (!/^(https?:|mailto:)/i.test(u)) u = 'https://' + u;
        if (sl.isCollapsed) document.execCommand('insertHTML', false, '<a href="' + esc(u) + '">' + esc(u.replace(/^mailto:/, '')) + '</a>&nbsp;'); else document.execCommand('createLink', false, u); fmtDone(); return; }
      if (f === 'formatBlock') { document.execCommand('formatBlock', false, 'blockquote'); fmtDone(); return; }
      document.execCommand(f, false, null); fmtDone(); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-clr]'), function (b) { b.onmousedown = function (e) { e.preventDefault(); }; b.onclick = function () { restoreSel(); document.execCommand('foreColor', false, b.dataset.clr); clr.classList.remove('on'); fmtDone(); }; });
    eb.onpaste = function (e) { /* pasted from Word or a web page: keep the words and simple formatting only */ var h = e.clipboardData && e.clipboardData.getData('text/html'); if (!h) return; e.preventDefault();
      var d = document.createElement('div'); d.innerHTML = h.replace(/<(script|style|meta|link|title|head)[\s\S]*?(<\/\1>|>)/gi, '');
      Array.prototype.forEach.call(d.querySelectorAll('*'), function (n) { var keepT = /^(B|STRONG|I|EM|U|S|BR|P|DIV|UL|OL|LI|A|BLOCKQUOTE|SPAN)$/.test(n.tagName); if (!keepT) { n.replaceWith.apply(n, Array.prototype.slice.call(n.childNodes)); return; }
        Array.prototype.slice.call(n.attributes).forEach(function (a) { if (!(n.tagName === 'A' && a.name === 'href' && /^(https?:|mailto:)/i.test(a.value))) n.removeAttribute(a.name); }); });
      document.execCommand('insertHTML', false, d.innerHTML); fmtDone(); };
    var wireDiscard = function () { var dz = S.el.querySelector('#emDiscard'); if (dz) dz.onclick = function () { if (!confirm('Discard this draft? It can\'t be got back.')) return; var c = S.compose; clearTimeout(S.saveT);
      if (c && c.draftId) API({ op: 'draftdel', draftId: c.draftId }); S.compose = null; S.files = []; presence(false); counts(); if (S.tag === 'drafts') list(); else if (S.open) drawThread(); else drawList(); }; };
    wireDiscard();
    var mn = S.el.querySelector('#emMin'); if (mn) mn.onclick = function (e) { e.stopPropagation(); keep(); S.compose.min = !S.compose.min; box.classList.toggle('min', S.compose.min); };
    var hd = S.el.querySelector('#emCmpH'); if (hd) hd.onclick = function (e) { if (S.compose && S.compose.min && !e.target.closest('#emCancel')) { S.compose.min = false; box.classList.remove('min'); } };
    S.el.querySelector('#emTpl').onchange = function () { var v = this.value, t = (S.tpls || []).filter(function (x) { return x.key === v; })[0]; if (!t) return; keep();
      if (S.compose.body.replace(sig(), '').trim() && !confirm('Replace what you\'ve written with this template?')) { this.value = ''; return; }
      setBody(fill(t.text)); if (t.subject && !S.compose.threadId) S.compose.subject = fill(t.subject); S.el.querySelector('#emSub').value = S.compose.subject;
      S.el.querySelector('#emMsg').textContent = 'Template added: fill in anything in [check: …], then send.'; save(); };
    S.el.querySelector('#emCancel').onclick = function () { keep(); var c = S.compose; clearTimeout(S.saveT); if (c && (String(c.body || '').replace(sig(), '').trim())) { S.compose = c; S.saveT = 0; API({ op: 'draftsave', draftId: c.draftId || 0, to: c.to, cc: c.cc, subject: c.subject, body: c.body, html: c.html || '', threadId: c.threadId || '', inReplyTo: c.inReplyTo || '', refs: c.refs || '' }).then(function () { counts(); }); }
      S.compose = null; S.files = []; presence(false); if (S.open) drawThread(); else drawList(); };
    var d = S.el.querySelector('#emDraft'); if (d) d.onclick = function () { keep(); d.disabled = true; d.style.opacity = '.5'; d.title = 'Writing…';
      API({ op: 'draft', id: S.compose.threadId, hint: S.compose.hint || '' }).then(function (r) { d.disabled = false; d.style.opacity = ''; d.title = 'Draft a reply with AI'; if (r && r.ok) { setBody(r.text); save(); S.el.querySelector('#emMsg').textContent = 'AI draft using the family\'s details: read it, fill in anything in [check: …], then send.'; } else alert((r && r.error) || 'The AI didn\'t answer.'); }); };
    var gp = S.el.querySelector('#emPolish'), gu = S.el.querySelector('#emUndo'); if (S.polUndo != null && gu) gu.style.display = '';
    if (gp) gp.onclick = function () { keep(); var c = S.compose, before = String(c.body || ''), m = S.el.querySelector('#emMsg');
      if (!before.replace(sig(), '').trim()) { m.textContent = 'Write your reply first.'; return; }
      gp.disabled = true; gp.innerHTML = IC.ai + 'Polishing…';
      API({ op: 'polish', text: before, to: who(c.to || '') }).then(function (r) { gp.disabled = false; gp.innerHTML = IC.ai + 'Polish';
        if (!r || !r.ok) { m.innerHTML = '<span style="color:#b3261e">' + esc((r && r.error) || 'Couldn\u2019t polish it just now.') + '</span>'; return; }
        if (S.compose !== c || String(c.body || '') !== before) return; S.polUndo = before; setBody(r.text); save(); if (gu) gu.style.display = ''; m.textContent = 'Polished. Check it, then press Send.'; })
        .catch(function () { gp.disabled = false; gp.innerHTML = IC.ai + 'Polish'; m.textContent = 'Couldn\u2019t polish it just now.'; }); };
    if (gu) gu.onclick = function () { if (S.polUndo == null) return; setBody(S.polUndo); S.polUndo = null; save(); gu.style.display = 'none'; S.el.querySelector('#emMsg').textContent = 'Put back what you wrote.'; };
    sigWire();
    S.el.querySelector('#emSend').onclick = function () { keep(); var c = S.compose, m = S.el.querySelector('#emMsg');
      if (/\[check:/i.test(c.body) || /\[check:/i.test(c.subject)) { m.innerHTML = '<span style="color:#b3261e">Fill in the [check: …] parts first.</span>'; return; }
      if (/\{(first|child|school|staff)\}/.test(c.body)) { m.innerHTML = '<span style="color:#b3261e">Replace the {…} parts first.</span>'; return; }
      if (!String(c.to || '').trim()) { m.innerHTML = '<span style="color:#b3261e">Add who it\'s to.</span>'; return; }
      var b = this; b.disabled = true; var files = S.files.slice(), left = 10;
      /* Undo send: 10 seconds to change your mind, then it goes. */
      var bar = document.createElement('div'); bar.className = 'em-undo'; bar.innerHTML = '<span>Sending to ' + esc(c.to) + ' in <b>10</b>…</span><button type="button">Undo</button>'; document.body.appendChild(bar);
      var cd = undoCountdown(bar, left, go);
      bar.querySelector('button').onclick = function () { cd.stop(); bar.remove(); b.disabled = false; m.textContent = 'Not sent. Change anything you like, then press Send again.'; };
      function go() { bar.querySelector('span').textContent = 'Sending…'; bar.querySelector('button').remove(); m.textContent = 'Sending…';
      clearTimeout(S.saveT);
      API({ op: 'send', to: c.to, cc: c.cc, subject: c.subject, body: c.body, html: c.html || '', threadId: c.threadId, inReplyTo: c.inReplyTo, refs: c.refs, files: files, draftId: c.draftId || 0 }).then(function (r) {
        bar.remove();
        if (r && r.ok) { var t = c.threadId; S.compose = null; S.files = []; presence(false); if (t) openThread(t); else { S.box = 'sent'; S.tag = ''; list(); } } else { b.disabled = false; m.innerHTML = '<span style="color:#b3261e">' + esc((r && r.error) || 'Not sent.') + '</span>'; } }, function () { bar.remove(); b.disabled = false; m.innerHTML = '<span style="color:#b3261e">Not sent: no connection. Try again.</span>'; }); } };
  }

  /* 19 Dec 2026 (Tate: "make it look exactly the same as Gmail, integrate it, with a tag"): each school's EFC Messages in this screen, drawn as
     Gmail rows and conversations with an EFC tag and the school. They sit in Families and Whole inbox by time, and under their own EFC label.
     Replies go from the school's EFC email (or its text number) through act efcmail (_shared/efcmail.ts), with the same 10 seconds to undo.
     Reading here doesn't mark anything read in EFC. Mark's and Tate's logins first (preview). */
  var EAPI = function (b) { return window.AMAOS_API({ act: 'efcmail' }, b); };
  var EFCC = '#0b6e4f', GHLC = '#c25e00', EFCS = ['Marrickville', 'Concord', 'Sydenham', 'Auburn', 'Sylvania', 'GHL'], CHL = { email: 'Email', sms: 'Text', phoneCall: 'Call', faceToFace: 'Meeting', print: 'Letter' };
  var E = { items: [], sch: '', at: 0, sumAt: 0, busy: false, unread: 0, errs: [], school: (function () { try { return localStorage.getItem('amaosEfcmSch') || ''; } catch (e) { return ''; } })(), open: null, th: null, draft: null, msg: '', exp: {} };
  function efcOn() { return /^(mark|tate)\b/i.test(String((S.st && S.st.staff) || '')); }
  // 20 Dec 2026 (Tate: "include ghl emails"): GHL's email conversations come in as one more mailbox, school "GHL"
  function isG(x) { return x && x.school === 'GHL'; }
  function srcTag(x) { return isG(x) ? '<span class="em-tag" style="--c:' + GHLC + '">GHL</span>' : '<span class="em-tag" style="--c:' + EFCC + '">EFC</span><span class="gm-lb">' + esc(x.school || '') + '</span>'; }
  function srcName(x) { return isG(x) ? 'GHL' : x.school + '\u2019s EFC'; }
  function efcRow(c) { return { efc: true, id: 'efc:' + c.school + '|' + c.id, school: c.school, cid: c.id, channel: c.channel, name: c.name, address: c.address, memberId: c.memberId, subject: c.subject, snippet: c.preview, at: Date.parse(c.at) || 0, unread: c.unread > 0, n: c.n, doneBy: c.doneBy || '' }; }
  // 21 Dec 2026 (Tate: "make this so it by timestamp like when it comes in, oldest at bottom"): every list newest first by time
  // ("Reply needed" stays oldest first, as it says on screen)
  // 21 Dec 2026 (Tate: "Team inbox unread and read"): Team inbox puts Unread first, then Read, each newest first
  function splitRead() { return S.tag === 'inbox' && !S.q; }
  // 30 Dec 2026 (Tate: "for team inbox just show unread"): read emails leave the Team inbox list. They're kept in S.hid only so a GHL
  // or EFC copy of an email that has been read stays hidden too (see dup in rows). Select all and J/K then only reach what is on screen.
  function hideRead() { if (!splitRead()) return; var cur = (S.items[S.cur] || {}).id; S.hid = (S.hid || []).concat(S.items.filter(function (x) { return !x.unread; })); S.items = S.items.filter(function (x) { return x.unread; });
    S.hid.forEach(function (x) { delete S.sel[x.id]; }); S.cur = S.items.map(function (x) { return x.id; }).indexOf(cur); }
  function byTime(l) { return S.tag === 'waiting' ? l : l.slice().sort(function (a, b) { return (splitRead() ? (b.unread ? 1 : 0) - (a.unread ? 1 : 0) : 0) || (b.at || 0) - (a.at || 0); }); }
  function rows() {
    if (S.tag === 'efc') return byTime(E.items);
    if (!efcOn() || S.q || (S.tag !== 'families' && S.tag !== 'inbox') || !E.items.length || E.sch) return byTime(S.items);
    var g = S.items, oldest = S.next && g.length ? g.reduce(function (a, x) { return Math.min(a, x.at || a); }, Infinity) : 0;
    // 20 Dec 2026 (Tate): the same email often lands in GHL and in info@ Gmail: hide the EFC/GHL copy when Gmail has it
    var sj = function (t) { return String(t || '').toLowerCase().replace(/^((re|fw|fwd)\s*:\s*)+/g, '').replace(/\s+/g, ' ').trim(); }, seen = {};
    g.concat(splitRead() ? S.hid || [] : []).forEach(function (x) { var a = (String(x.from || '').match(/<([^>]+)>/) || [, x.from])[1]; a = String(a || '').trim().toLowerCase(); if (a) (seen[a] = seen[a] || []).push({ s: sj(x.subject), at: x.at || 0 }); });
    var dup = function (x) { var l = seen[String(x.address || '').trim().toLowerCase()]; if (!l || x.channel === 'sms') return false; var s = sj(x.subject);
      return l.some(function (m) { return (s && m.s && (m.s === s || m.s.indexOf(s) === 0 || s.indexOf(m.s) === 0)) || Math.abs((m.at || 0) - (x.at || 0)) < 36e5; }); };
    return g.concat(E.items.filter(function (x) { return x.at >= oldest && (x.unread || !splitRead()) && !dup(x); })).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }
  function efcLoad(force) {
    if (!efcOn()) return;
    if (force || Date.now() - E.sumAt > 60000) { E.sumAt = Date.now(); EAPI({ op: 'summary' }).then(function (r) { if (!r || !r.ok) return; E.unread = 0; (r.schools || []).forEach(function (x) { E.unread += x.unread || 0; }); if (!S.open && S.el && S.st && S.st.connected) drawList(); }).catch(function () {}); }
    var sch = S.tag === 'efc' ? E.school : ''; if (E.busy || (!force && sch === E.sch && Date.now() - E.at < 60000)) return; E.busy = true;
    EAPI(sch === '_done' ? { op: 'list', school: '', done: true } : { op: 'list', school: sch }).then(function (r) { E.busy = false; E.at = Date.now();
      if (!r || !r.ok) E.errs = [{ school: 'EFC', error: (r && r.error) || 'Couldn\u2019t load.' }]; else { E.items = rdKeep(efcMerge((r.items || []).map(efcRow))); E.errs = r.errors || []; E.sch = sch; }
      if (!S.open && S.el) drawList(); }, function () { E.busy = false; E.errs = [{ school: 'AMA OS', error: 'Couldn\u2019t reach AMA OS.' }]; if (!S.open && S.el) drawList(); });
  }
  function efcRowHtml(x) {
    return '<div class="gm-r' + (x.unread && !x.doneBy ? ' u' : '') + '" data-efc="' + esc(x.id) + '"><span class="gm-ck"></span><span class="gm-st"></span>' +
      '<div class="f">' + esc(x.name || x.address || 'Unknown') + (x.n > 1 ? '<span class="n">' + x.n + '</span>' : '') + '</div>' +
      '<div class="s">' + srcTag(x) + (x.doneBy ? '<span class="gm-lb dn">Done by ' + esc(first(x.doneBy)) + '</span>' : '') + (x.channel !== 'email' ? '<span class="gm-lb">' + esc(CHL[x.channel] || x.channel) + '</span>' : '') +
      (isG(x) && !x.subject ? '<span class="sn">' : '<b>' + esc(x.subject || (x.channel === 'sms' ? 'Text messages' : '(no subject)')) + '</b><span class="sn"> - ') + esc(x.snippet) + '</span></div><div class="d">' + when(x.at) + '</div>' +
      '<div class="hv"><button type="button" class="gm-ib" data-efdone="1" title="' + (x.doneBy ? 'Put back in the list' : 'Done (sorted)') + '">' + (x.doneBy ? IC.back : IC.check) + '</button>' +
      (x.doneBy ? '' : '<button type="button" class="gm-ib" data-efm="' + (x.unread ? 'read' : 'unread') + '" title="' + (x.unread ? 'Mark as read' : 'Mark as unread') + '">' + (x.unread ? IC.open : IC.mail) + '</button>') + '</div></div>';
  }
  // 27 Dec 2026 (Tate: "i replyed and now its double"): EFC starts a new conversation for every reply sent from AMA OS (its send has no
  // conversation to reply into), so the same email chain is put back together here: same school, same person, same subject = one row and one thread.
  function efcMerge(list) {
    var key = function (x) { return [x.school, String(x.address || x.name || '').trim().toLowerCase(), x.channel === 'sms' ? 'sms' : String(x.subject || '').toLowerCase().replace(/^((re|fw|fwd)\s*:\s*)+/g, '').replace(/\s+/g, ' ').trim()].join('|'); };
    var by = {}, out = [];
    list.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).forEach(function (x) {
      if (isG(x) || !(x.address || x.name)) { out.push(x); return; }
      var k = key(x), g = by[k];
      if (!g) { x.cids = [x.cid]; by[k] = x; out.push(x); return; }
      g.cids.push(x.cid); g.n = (g.n || 1) + (x.n || 1); g.unread = g.unread || x.unread; if (!g.memberId && x.memberId) g.memberId = x.memberId; });
    return out;
  }
  function efcItem(id) { return E.items.filter(function (x) { return x.id === id; })[0] || null; }
  function efcOpen(id) { var x = efcItem(id); if (!x) return; E.open = id; S.open = id; E.th = null; E.draft = null; E.msg = ''; E.exp = {}; E.q = {}; E.undo = null; drawEfc();
    if (x.address && x.channel === 'email' && !(E.fam && E.fam.email === x.address)) API({ op: 'family', email: x.address }).then(function (r) { E.fam = { email: x.address, f: (r && r.ok && r.family) || null }; if (E.open === id && !E.draft) drawEfc(); }).catch(function () {});
    var ids = x.cids && x.cids.length ? x.cids : [x.cid];
    Promise.all(ids.map(function (c) { return EAPI({ op: 'thread', school: x.school, id: c }); })).then(function (rs) { if (E.open !== id) return;
      var ok = rs.filter(function (r) { return r && r.ok; }), seen = {}, ms = [];
      ok.forEach(function (r) { (r.messages || []).forEach(function (m) { if (!m.id || !seen[m.id]) { if (m.id) seen[m.id] = 1; ms.push(m); } }); });
      ms.sort(function (a, b) { return (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0); });
      E.th = ok.length ? { ok: true, messages: ms } : (rs[0] || { ok: false }); rdSet(x, false); drawEfc(); },
      function () { if (E.open === id) { E.th = { ok: false, error: 'Couldn\u2019t reach AMA OS.' }; drawEfc(); } }); }
  function efcMark(x, u) { return EAPI({ op: 'mark', school: x.school, ids: x.cids && x.cids.length ? (u ? [x.cid] : x.cids) : [x.cid], unread: u }).then(function (r) { if (r && r.ok) rdSet(x, u); }).catch(function () {}); }
  // 29 Dec 2026 (Tate: "why cant i mark as done"): Done on EFC and GHL messages, with Undo. AMA OS remembers it (EFC and GHL are not changed); a newer message brings it back
  function efcDone(id) { var x = efcItem(id); if (!x) return; var was = !!x.doneBy, at = x.at || 0;
    if (E.open === id) { if (E.draft && String(E.draft.body || '').replace(sig().trim(), '').trim()) { E.msg = 'Send or discard your reply first.'; var em = S.el.querySelector('#efMsg'); if (em) em.textContent = E.msg; return; }
      ((E.th && E.th.messages) || []).forEach(function (m) { at = Math.max(at, Date.parse(m.at) || 0); }); }
    if (x.sent) at = Math.max(at, x.sent + 120000); // EFC logs a reply as its own conversation up to a minute later
    var say = function (op) { return EAPI({ op: op, school: x.school, ids: x.cids && x.cids.length ? x.cids : [x.cid], channel: x.channel, name: x.name, address: x.address, subject: x.subject, upto: at }).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || 'It didn\u2019t save.'); }); };
    var put = function () { if (!efcItem(id)) E.items = E.items.concat([x]); if (!S.open && S.el) drawList(); }, bad = function (e) { put(); window.alert('Not saved: ' + (e.message || 'couldn\u2019t reach AMA OS') + ' Try again.'); };
    E.items = E.items.filter(function (y) { return y !== x; }); E.at = Date.now(); efcBack();
    say(was ? 'undone' : 'done').then(function () { if (window.AMAOS_TOAST) window.AMAOS_TOAST(was ? 'Put back in the list.' : 'Marked done.', function () { say(was ? 'done' : 'undone').then(put, bad); }); }, bad); }
  function efcBack() { E.open = null; S.open = null; E.th = null; E.draft = null; drawList(); }
  function efcOut(m) { return m.dir !== 'inbound' && m.dir !== 'received' && m.status !== 'received'; }
  function efcReply() { var x = efcItem(E.open), ms = (E.th && E.th.messages) || [], last = ms.filter(function (m) { return m.subject; }).slice(-1)[0];
    E.draft = { subject: last && last.subject ? (/^re:/i.test(last.subject) ? last.subject : 'Re: ' + last.subject) : (x && x.subject ? 'Re: ' + x.subject : ''), body: x && x.channel === 'sms' ? '' : sig() }; E.msg = ''; drawEfc();
    var c = S.el.querySelector('#efCmp'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); var t = S.el.querySelector('#efBody'); if (t) { t.focus(); try { t.setSelectionRange(0, 0); t.scrollTop = 0; } catch (e) {} } }
  // 21 Dec 2026 (Tate: "kelly hender email isnt showing properly"): a plain-text email (no HTML tags) keeps its lines and any <address>,
  // and the quoted earlier message ("On Mon, 21 Dec ... wrote:") folds away like Gmail's three dots
  // 27 Dec 2026 (Tate: "make efc emails look better like u did for gmail"): the earlier emails quoted in a reply fold behind •••, as in Gmail
  function efHasQ(b) { b = String(b || ''); return /gmail_quote|<blockquote|appendonsend|divRplyFwdMsg|yahoo_quoted|moz-cite/i.test(b) || /(^|\s)On (Mon|Tue|Wed|Thu|Fri|Sat|Sun|\d)[^]{4,240}?wrote:|(^|\n)\s*-{2,} ?Original Message/i.test(b.replace(/<[^>]+>/g, ' ')); }
  function efMarkQ(body) { // the "On Sat, 26 Dec ... wrote:" line and everything after it in the same block
    var all = body.querySelectorAll('div,p,span,font'), re = /^\s*On\s[\s\S]{4,300}\swrote:\s*$/;
    for (var i = 0; i < all.length; i++) { var el = all[i]; if (el.children.length > 2 || !re.test(el.textContent || '')) continue; el.classList.add('amaqr'); break; } }
  function efBodyHtml(b) {
    b = String(b || ''); if (/<(html|body|div|p|br|table|span|a|img|font|b|i|u|ul|ol|li|h\d|blockquote)\b[^>]*>/i.test(b)) return b;
    var t = b.replace(/\r\n?/g, '\n'), q = t.search(/(^|\s)On (Mon|Tue|Wed|Thu|Fri|Sat|Sun|\d)[^]{4,240}?wrote:|(^|\n)\s*(-{2,} ?Original Message|From: .+\n)/i);
    var main = q > 0 ? t.slice(0, q) : t, rest = q > 0 ? t.slice(q) : '';
    return '<div class="pt">' + esc(main.trim()) + '</div>' + (rest ? '<div class="pt amaqr">' + esc(rest.trim()) + '</div>' : '');
  }
  function drawEfc() {
    var x = efcItem(E.open) || {}, t = E.th, sms = x.channel === 'sms', can = x.channel === 'email' || sms;
    var h = '<style>.ef-src{margin-top:16px;padding-top:12px;border-top:1px solid var(--g-line);font-size:13px}.ef-src>div{display:flex;justify-content:space-between;gap:12px;padding:4px 0}.ef-src span{color:var(--g-ink3)}.ef-src b{font-weight:500;color:var(--g-ink)}.ef-src p{margin:8px 0 0;color:var(--g-ink3);font-size:12.5px;line-height:1.45}.ef-file{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--g-line);background:var(--g-pan);border-radius:8px;padding:8px 12px;max-width:260px;font-size:13px;color:inherit;text-decoration:none}.ef-file span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ef-file:hover{background:var(--g-hov,rgba(0,0,0,.04))}.ef-body{display:block;width:100%;box-sizing:border-box;min-height:200px;border:0;outline:0;resize:none;background:none;font:inherit;color:var(--g-ink);padding:12px 16px;line-height:1.5}</style>' +
      '<div class="gm-bar"><button type="button" class="gm-ib" id="efBack" title="Back to the list (U)">' + IC.back + '</button><button type="button" class="gm-ib" id="efUnread" title="Mark as unread">' + IC.mail + '</button><span class="gm-sp"></span><span class="gm-pg">Read here, not in ' + (isG(x) ? 'GHL' : 'EFC') + '</span><button type="button" class="gm-ib" id="efDone" title="' + (x.doneBy ? 'Put back in the list' : 'Done (D)') + '">' + (x.doneBy ? IC.inbox || IC.open : IC.check) + '</button></div>' +
      '<div class="gm-th"><div class="gm-subj">' + esc(x.subject || (sms ? 'Text messages' : '(no subject)')) + srcTag(x) + (x.channel && x.channel !== 'email' ? '<span class="gm-lb">' + esc(CHL[x.channel] || x.channel) + '</span>' : '') + '</div><div class="em-grid"><div>';
    if (!t) h += '<p class="note" style="padding:0 24px 0 72px">Opening\u2026</p>';
    else if (!t.ok) h += '<p class="msg err" style="margin:0 24px 0 72px">' + esc(t.error || 'Couldn\u2019t open it.') + '</p>';
    else {
      var ms = t.messages, last = ms.length - 1;
      h += ms.map(function (m, i) { var out = efcOut(m), nm = out ? (m.from.name || (isG(x) ? 'AMA' : 'AMA ' + x.school)) : (m.from.name || x.name || m.from.address || 'Unknown'), ad = m.from.address || (out ? '' : x.address), at = Date.parse(m.at) || 0, html = m.channel === 'email' || /<[a-z][\s\S]*>/i.test(m.body);
        var plain = html ? String(m.body).replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim() : m.body;
        if (i < last && !E.exp[i]) return '<div class="gm-m gm-mc" data-efx="' + i + '" title="Open this message">' + avatar(nm) + '<div class="gm-mcl"><b>' + esc(nm) + '</b><span>' + esc(plain.slice(0, 160)) + '</span></div><div class="tm">' + esc(at ? when(at) : '') + '</div></div>';
        return '<div class="gm-m">' + avatar(nm) + '<div style="min-width:0"><div class="gm-mh"><div class="w"><b>' + esc(nm) + '</b>' + (ad ? ' <span class="a">&lt;' + esc(ad) + '&gt;</span>' : '') + '<div class="t">to ' + esc(m.to.name || m.to.address || (out ? x.name : (isG(x) ? 'AMA' : 'AMA ' + x.school))) + (m.status === 'pending' ? ' \u00b7 sending' : '') + '</div></div><div class="tm">' + (at ? longWhen(at) : '') + '</div>' +
          (can ? '<button type="button" class="gm-ib" data-efrep="1" title="Reply" style="width:36px;height:36px;margin-top:-6px">' + IC.reply + '</button>' : '') + '</div>' +
          (html ? '<iframe sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" data-ei="' + i + '" title="Message"></iframe>' : '<div class="gm-mb">' + esc(m.body) + '</div>') +
          (efHasQ(m.body) ? '<button type="button" class="gm-dots" data-efq="' + i + '" title="' + (E.q && E.q[i] ? 'Hide' : 'Show') + ' the earlier emails quoted in this one">•••</button>' : '') +
          (m.files.length ? '<div class="gm-att">' + m.files.map(function (f) { return f.url ? '<a class="ef-file" href="' + esc(f.url) + '" target="_blank" rel="noopener" title="Open ' + esc(f.name || 'the attachment') + '">' + IC.clip + '<span>' + esc(f.name || 'Attachment') + '</span></a>' : '<span class="ef-file">' + IC.clip + '<span>' + esc(f.name) + '</span></span>'; }).join('') + '</div>' : '') + '</div></div>'; }).join('');
      if (!can) h += '<div class="gm-note" style="margin:16px 24px 0 72px">This is a logged ' + esc((CHL[x.channel] || x.channel || 'note').toLowerCase()) + ' in EFC, so there\u2019s nothing to reply to.</div>';
      else if (E.draft) h += '<div class="em-cmp inl" id="efCmp"><div class="gm-ch"><span>' + (sms ? 'Reply by text' : 'Reply') + '</span><button type="button" class="gm-ib" id="efCancel" title="Close">' + IC.x + '</button></div>' +
        '<div class="gm-cf"><label>To</label><input value="' + esc((x.name ? x.name + ' ' : '') + '<' + (x.address || '') + '>') + '" disabled></div>' +
        (sms ? '' : '<div class="gm-cf"><input id="efSub" placeholder="Subject" value="' + esc(E.draft.subject) + '"></div>') +
        '<textarea id="efBody" class="ef-body" placeholder="' + (sms ? 'Your text (no emoji, 640 characters at most)' : 'Your reply') + '">' + esc(E.draft.body) + '</textarea>' +
                '<div class="gm-cb"><button type="button" class="gm-send" id="efSend">Send</button>' + polishBtns('ef') + '<span class="gm-sp"></span>' + (sms ? '<span class="gm-pg" id="efLen"></span>' : '') + '<button type="button" class="gm-ib" id="efDiscard" title="Discard">' + IC.trash + '</button>' +
        '<span class="gm-cmsg" id="efMsg">' + (E.msg ? esc(E.msg) : (isG(x) ? 'Sends from GHL and shows in the family\u2019s GHL conversation.' : 'Sends from ' + esc(x.school) + '\u2019s EFC ' + (sms ? 'text number' : 'email') + ' and shows in EFC.')) + '</span></div></div>';
      else h += '<div class="gm-rbtns"><button type="button" class="gm-pill" id="efReply">' + IC.reply + 'Reply</button>' + (E.msg ? '<span class="gm-cmsg" style="align-self:center">' + esc(E.msg) + '</span>' : '') + '</div>';
    }
    // 27 Dec 2026 (Tate: "make efc emails look better like u did for gmail"): the side panel as Gmail's: who, the family (children, belts, last class), then where it came from
    var fam = E.fam && E.fam.email === x.address ? E.fam.f : undefined, fp = fam ? famParts(fam, x.address || '') : null;
    h += '</div><div class="em-side">' + (fp ? fp[0] : '<div class="sx-who2">' + avatar(x.name || x.address) + '<div class="sx-id"><b>' + esc(x.name || 'Unknown') + '</b><span>' + esc(x.address || '') + '</span></div>' +
        (x.address && x.channel === 'email' ? '<button type="button" class="gm-ib" id="efCopy" title="Copy ' + esc(x.address) + '">' + IC.copy + '</button>' : '') + '</div>' +
        (fam === undefined && x.address && x.channel === 'email' ? '<small class="sx-none">Looking up the family\u2026</small>' : fam === null ? '<small class="sx-none">Not found in AMA\u2019s families</small>' : '')) +
      (fp ? fp[1] : '') +
      '<div class="ef-src"><div><span>From</span><b>' + (isG(x) ? 'GHL' : esc(x.school || '') + '\u2019s EFC') + '</b></div><div><span>Channel</span><b>' + esc(CHL[x.channel] || x.channel || '') + '</b></div>' +
      '<p>' + 'Press Done when it\u2019s sorted. It leaves this list, and comes back if they write again. It stays unread in ' + (isG(x) ? 'GHL' : 'EFC') + ' until someone marks it read there.' + '</p></div></div></div></div>';
    shell(h);
    S.el.querySelector('#efBack').onclick = efcBack; S.el.querySelector('#efDone').onclick = function () { efcDone(E.open); };
    S.el.querySelector('#efUnread').onclick = function () { efcMark(x, true).then(efcBack); };
    if (t && t.ok) Array.prototype.forEach.call(S.el.querySelectorAll('iframe[data-ei]'), function (f) { var m = t.messages[+f.dataset.ei]; f.setAttribute('scrolling', 'no');
      f.srcdoc = '<!doctype html><base target="_blank"><style>' + EMQCSS + '.amaq blockquote,.amaq .amaqr,.amaq .amaqr~*{display:none!important}html,body{overflow:hidden}body{font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;margin:0;color:#222;word-break:break-word}body>:last-child{margin-bottom:0}img{max-width:100%;height:auto}.pt{white-space:pre-wrap}p{margin:0 0 .8em}</style>' + efBodyHtml(m.body);
      f.onload = function () { var d = f.contentDocument; try { efMarkQ(d.body); if (!(E.q && E.q[+f.dataset.ei])) d.body.classList.add('amaq'); } catch (e) { /* shows everything */ }
        var fit = function () { try { f.style.height = (d.body.scrollHeight + 4) + 'px'; } catch (e) { f.style.height = '500px'; } }; fit();
        try { if (window.ResizeObserver) new ResizeObserver(fit).observe(f.contentDocument.body); } catch (e) {} }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-efx]'), function (r) { r.onclick = function () { E.exp[r.dataset.efx] = true; drawEfc(); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-efq]'), function (b) { b.onclick = function () { var i = +b.dataset.efq; E.q = E.q || {}; E.q[i] = !E.q[i]; b.title = (E.q[i] ? 'Hide' : 'Show') + ' the earlier emails quoted in this one';
      var f = S.el.querySelector('iframe[data-ei="' + i + '"]'); try { f.contentDocument.body.classList.toggle('amaq', !E.q[i]); f.style.height = (f.contentDocument.body.scrollHeight + 4) + 'px'; } catch (e) {} }; });
    var ecp = S.el.querySelector('#efCopy') || S.el.querySelector('#emCopy'); if (ecp) ecp.onclick = function () { try { navigator.clipboard.writeText(x.address || ''); ecp.title = 'Copied'; ecp.style.color = 'var(--g-blue)'; } catch (e) {} };
    var efm = S.el.querySelector('#emFam'); if (efm) efm.onclick = function () { var f = E.fam && E.fam.f; if (f && window.AMAOS_OPEN_FAMILY) window.AMAOS_OPEN_FAMILY(f.key); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-efrep]'), function (b) { b.onclick = efcReply; });
    var rp = S.el.querySelector('#efReply'); if (rp) rp.onclick = efcReply;
    var cn = S.el.querySelector('#efCancel'), dc = S.el.querySelector('#efDiscard'); if (cn) cn.onclick = function () { E.draft = null; E.undo = null; drawEfc(); }; if (dc) dc.onclick = cn.onclick;
    var sb = S.el.querySelector('#efSub'), bd = S.el.querySelector('#efBody'), keep = function () { if (!E.draft) return; if (sb) E.draft.subject = sb.value; if (bd) E.draft.body = bd.value; var l = S.el.querySelector('#efLen'); if (l && bd) l.textContent = bd.value.length + ' characters'; };
    if (sb) sb.oninput = keep; if (bd) { bd.oninput = keep; keep(); }
    // 27 Dec 2026 (Tate: "have this add a polish feature"): AI tidies the reply in the box; Undo puts back what was there
    var po = S.el.querySelector('#efPolish'), un = S.el.querySelector('#efUndo');
    if (po && bd) po.onclick = function () { keep(); var m = S.el.querySelector('#efMsg'), before = bd.value; if (!before.replace(sig().trim(), '').trim()) { m.textContent = 'Write your reply first.'; return; }
      po.disabled = true; var lbl = po.innerHTML; po.innerHTML = IC.ai + 'Polishing…';
      API({ op: 'polish', text: before, sms: !!sms, to: x.name || '' }).then(function (r) { po.disabled = false; po.innerHTML = lbl;
        if (!r || !r.ok) { m.innerHTML = '<span style="color:#b3261e">' + esc((r && r.error) || 'Couldn\u2019t polish it just now.') + '</span>'; return; }
        if (!E.draft || bd.value !== before) return; bd.value = r.text; keep(); E.undo = before; if (un) un.style.display = ''; m.textContent = 'Polished. Check it, then press Send.'; })
        .catch(function () { po.disabled = false; po.innerHTML = lbl; m.textContent = 'Couldn\u2019t polish it just now.'; }); };
    if (un && bd) { if (E.undo != null) un.style.display = ''; un.onclick = function () { if (E.undo == null) return; bd.value = E.undo; E.undo = null; keep(); un.style.display = 'none'; S.el.querySelector('#efMsg').textContent = 'Put back what you wrote.'; }; }
    var go = S.el.querySelector('#efSend'); if (go) go.onclick = function () { keep(); var d = E.draft, m = S.el.querySelector('#efMsg'), id = E.open, body = String(d.body || '').trim();
      var bad = function (s) { m.innerHTML = '<span style="color:#b3261e">' + esc(s) + '</span>'; };
      if (!body || !body.replace(sig().trim(), '').trim()) return bad('Write your reply first.'); if (!sms && !String(d.subject || '').trim()) return bad('Add a subject.');
      if (sms && body.length > 640) return bad('That\u2019s too long for a text (640 characters at most).');
      go.disabled = true; var left = 10, bar = document.createElement('div'); bar.className = 'em-undo'; bar.innerHTML = '<span>Sending to ' + esc(x.name || x.address) + ' from ' + esc(srcName(x)) + ' in <b>10</b>\u2026</span><button type="button">Undo</button>'; document.body.appendChild(bar);
      var cd = undoCountdown(bar, left, send);
      bar.querySelector('button').onclick = function () { cd.stop(); bar.remove(); go.disabled = false; m.textContent = 'Not sent. Change anything you like, then press Send again.'; };
      function send() { bar.querySelector('span').textContent = 'Sending\u2026'; var ub = bar.querySelector('button'); if (ub) ub.remove();
        EAPI({ op: 'send', school: x.school, channel: sms ? 'sms' : 'email', to: x.address, name: x.name, memberId: x.memberId, conversationId: x.cid, subject: d.subject || '', body: body, replyTo: isG(x) ? ((((E.th && E.th.messages) || []).filter(function (q) { return !efcOut(q) && q.emailId; }).slice(-1)[0]) || {}).emailId || '' : '' }).then(function (r) { bar.remove();
          if (!r || !r.ok) { if (E.open === id) { go.disabled = false; bad((r && r.error) || 'It didn\u2019t send.'); } return; }
          x.sent = Date.now(); if (E.open === id) { E.draft = null; var sm = isG(x) ? 'Sent through GHL.' : 'Sent. EFC sends it within a minute.'; E.msg = sm; efcOpen(id); E.msg = sm; } },
          function () { bar.remove(); if (E.open === id) { go.disabled = false; bad('Couldn\u2019t reach AMA OS. Check ' + (isG(x) ? 'GHL' : 'EFC') + ' before sending again.'); } }); }
    };
  }

  /* 27 Dec 2026 (Tate: "make it still work even if i go off screen"): the Undo countdown keeps time by the clock, and if you switch app,
     tab or screen off before it ends, the email goes straight away (a hidden page is paused, so it would otherwise wait for you to come back). */
  function undoCountdown(bar, secs, fire) {
    var end = Date.now() + secs * 1000, done = false, iv = setInterval(step, 250);
    function finish() { if (done) return; done = true; clearInterval(iv); document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', finish); fire(); }
    function step() { var left = Math.ceil((end - Date.now()) / 1000), b = bar.querySelector('b'); if (b) b.textContent = Math.max(0, left); if (left <= 0) finish(); }
    function vis() { if (document.visibilityState === 'hidden') finish(); else step(); }
    document.addEventListener('visibilitychange', vis); window.addEventListener('pagehide', finish);
    return { stop: function () { done = true; clearInterval(iv); document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', finish); } };
  }
  /* Keyboard shortcuts for the desk (only on the Email screen, never while typing). */
  document.addEventListener('keydown', function (e) {
    var t = document.getElementById('tabEmail'); if (!t || t.hidden || !S.el || e.metaKey || e.ctrlKey || e.altKey) return;
    var tg = e.target, typing = tg && (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable); if (typing) { if (e.key === 'Escape') tg.blur(); return; }
    var k = e.key.toLowerCase(), it = S.items[S.cur];
    if (E.open) { if (k === 'u' || k === 'escape') { e.preventDefault(); efcBack(); } else if (k === 'd') { e.preventDefault(); efcDone(E.open); } else if (k === 'r' && E.th && E.th.ok && !E.draft) { e.preventDefault(); efcReply(); } return; }
    if (k === '/') { e.preventDefault(); if (S.open) back(); setTimeout(function () { var q = S.el.querySelector('#emQ'); if (q) q.focus(); }, 0); return; }
    if (k === 'j' || k === 'k') { e.preventDefault(); if (!S.items.length) return; S.cur = Math.max(0, Math.min(S.items.length - 1, S.cur + (k === 'j' ? 1 : -1)));
      if (S.open) openThread(S.items[S.cur].id); else { drawList(); var r = S.el.querySelector('.gm-r.cur'); if (r) { r.scrollIntoView({ block: 'nearest' }); prefetch(S.items[S.cur].id); } } return; }
    if ((k === 'enter' || k === 'o') && !S.open && it) { e.preventDefault(); openThread(it.id); return; }
    if (k === 'u' || k === 'escape') { if (S.open) { e.preventDefault(); back(); } return; }
    if (k === 'x' && !S.open && it) { e.preventDefault(); if (S.sel[it.id]) delete S.sel[it.id]; else S.sel[it.id] = 1; drawList(); return; }
    if (k === 'r' && S.open && S.th) { e.preventDefault(); startReply(''); return; }
    if ((k === 'e' || k === 'd') && (S.open || it)) { e.preventDefault(); var id = S.open || it.id, a = k === 'e' ? 'archive' : 'done';
      var nx = S.items[S.items.map(function (x) { return x.id; }).indexOf(id) + 1];
      API(a === 'done' ? { op: 'done', id: id } : { op: 'modify', id: id, action: 'archive' }).then(function () { counts(); undoMsg(id, a); });
      S.items = S.items.filter(function (x) { return x.id !== id; });
      if (S.open) { if (nx) openThread(nx.id); else back(); } else { if (S.cur >= S.items.length) S.cur = S.items.length - 1; drawList(); } }
  });
  /* Any screen can start an email to a family: opens Email with a new email to them (and a template that fits, if one is approved). */
  // 17 Dec 2026 (Tate): Done and Archive happen at once, with Undo for 10 seconds
  function undoMsg(id, a) { if (!window.AMAOS_TOAST) return; window.AMAOS_TOAST(a === 'done' ? 'Marked done.' : 'Archived.', function () {
    API(a === 'done' ? { op: 'reopen', id: id } : { op: 'modify', id: id, action: 'inbox' }).then(function () { counts(); if (!S.open) list(); }); }); }
  window.AMAOS_EMAIL_TO = function (to, name) { S.open = null; S.tag = S.tag || 'inbox'; S.compose = { to: to || '', subject: '', body: 'Hi ' + (first(name) || 'there') + ',\n\n' + sig().replace(/^\n\n/, '\n\n') }; if (window.AMAOS_GO) window.AMAOS_GO('email'); };
  window.AMA_EMAIL = {
    open: function (el) { S.el = el; if (S.wantQ) { S.q = S.wantQ; S.wantQ = ''; S.tag = ''; S.open = null; S.th = null; S.items = []; } if (S.want) { start(); return; } if (S.st && S.st.connected && S.open && S.th) { drawThread(); return; } if (S.st && S.st.connected) { if (S.items.length) { drawList(); counts(); } else list(); return; } start(); },
    show: function (id) { S.want = id; S.open = null; },
    search: function (q) { S.wantQ = String(q || ''); }, // 17 Dec 2026: from the Ctrl+K search // the family page opens an email here (then goes to the Email screen)
    queue: function (tag) { S.tag = tag || 'waiting'; S.open = null; S.items = []; }
  };
  var t0 = document.getElementById('tabEmail'); if (t0 && !t0.hidden && !t0.querySelector('.gm')) window.AMA_EMAIL.open(t0);
})();
