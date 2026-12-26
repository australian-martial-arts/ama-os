/* 16 Dec 2026 (Hakan, via Mark: "a team communication system within the Hub as well as a project management system like Slack";
   Mark: "look at slack and build an exact system we can use for things like this. end to end").
   Team: AMA's own Slack inside AMA OS, laid out like Slack. Sidebar: Activity, My tasks, Saved, then Starred, Projects, Channels and
   Direct messages with unread counts. Each conversation: messages by day, grouped by person, with reactions, threads (replies open on
   the right), pins, saved items, edit and delete, @mentions (a person, or @channel), files and photos (drop, paste or attach).
   Projects add a Tasks tab (a list by section, or a board by status): owners, due dates, priority, checklists, comments, files, and
   a progress bar to the big day. Keys: Enter sends, Shift+Enter new line, Up edits your last message, Ctrl/Cmd+K jumps to a
   conversation, Esc closes. Guests (people who aren't staff) use the same screen from their private link (/team/).
   Phone alerts come from AMA OS (never a text or email). Nothing is deleted outright. */
(function () {
  var CFG = window.AMA_TEAM_CFG || {};
  var API = CFG.api || function (b) { return window.AMAOS_API({ act: 'team' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var TZ = 'Australia/Sydney';
  var S = { el: null, me: null, chans: [], people: [], P: {}, view: 'chan', ch: null, data: null, msgs: [], thread: null, task: null, taskTab: 'msgs', taskMode: 'list',
    tasks: [], myTasks: 0, files: {}, draft: {}, comp: {}, poll: null, bootT: 0, since: null, busy: false, q: '', list: null, edit: null, modal: null, err: '' };
  var QUICK = ['\u{1F44D}', '✅', '\u{1F64C}', '❤️', '\u{1F602}', '\u{1F440}', '\u{1F389}', '\u{1F64F}'];
  var MORE = ['\u{1F44D}', '\u{1F44E}', '✅', '❌', '\u{1F64C}', '\u{1F44F}', '❤️', '\u{1F602}', '\u{1F60A}', '\u{1F914}', '\u{1F440}', '\u{1F389}', '\u{1F525}', '\u{1F4AA}', '\u{1F64F}', '\u{1F60D}', '\u{1F622}', '\u{1F62E}', '\u{1F4AF}', '⭐', '\u{1F94B}', '\u{1F3C6}', '\u{1F4C5}', '\u{1F4CC}', '\u{1F4A1}', '⚠️', '\u{1F680}', '\u{1F44B}', '☕', '\u{1F382}'];
  var ST = { todo: 'To do', doing: 'In progress', blocked: 'Stuck', done: 'Done' }, PRI = { '': 'No priority', low: 'Low', high: 'High', urgent: 'Urgent' };
  var ic = function (d, w) { return '<svg viewBox="0 0 24 24" width="' + (w || 18) + '" height="' + (w || 18) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  var I = { hash: ic('<path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/>', 16), lock: ic('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>', 15),
    proj: ic('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h5"/><path d="M8 17l1.5 1.5L13 15"/>', 16), at: ic('<circle cx="12" cy="12" r="4"/><path d="M16 12v1.5a2.5 2.5 0 005 0V12a9 9 0 10-3.5 7.1"/>', 17),
    tasks: ic('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>', 17), save: ic('<path d="M7 4h10v16l-5-4-5 4z"/>', 17), plus: ic('<path d="M12 5v14M5 12h14"/>', 16),
    search: ic('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>', 16), x: ic('<path d="M6 6l12 12M18 6L6 18"/>', 18), send: ic('<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>', 18),
    clip: ic('<path d="M20 11.5l-8.2 8.2a5 5 0 01-7-7l8.5-8.5a3.3 3.3 0 014.7 4.7l-8.4 8.4a1.7 1.7 0 01-2.4-2.4l7.7-7.7"/>', 18), smile: ic('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.5c1.8 2 5.2 2 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>', 18),
    thread: ic('<path d="M4 5h16v11H9l-5 4z"/>', 17), pin: ic('<path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 13v7"/>', 17), more: ic('<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>', 17),
    people: ic('<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.9-3 3.3-4.6 6-4.6s5.1 1.6 6 4.6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.6c2.3.2 4 1.6 4.8 4.4"/>', 17),
    file: ic('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>', 17), gear: ic('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>', 17),
    back: ic('<path d="M20 12H5M11 6l-6 6 6 6"/>', 18), star: ic('<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>', 16), bell: ic('<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 004 0"/>', 16),
    board: ic('<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="9.5" y="4" width="5" height="11" rx="1.5"/><rect x="16" y="4" width="5" height="7" rx="1.5"/>', 16), list: ic('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', 16),
    edit: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 16), menu: ic('<path d="M4 6h16M4 12h16M4 18h16"/>', 20), back: ic('<path d="M15 5l-7 7 7 7"/>', 24), link: ic('<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>', 16) };

  // ---------- small helpers
  function day(v) { return new Date(v).toLocaleDateString('en-AU', { timeZone: TZ }); }
  function clock(v) { return new Date(v).toLocaleTimeString('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }); }
  function dayLabel(v) { var d = new Date(v), now = new Date(); if (day(d) === day(now)) return 'Today'; if (day(d) === day(new Date(now - 864e5))) return 'Yesterday';
    return d.toLocaleDateString('en-AU', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }); }
  function ago(v) { var m = Math.round((Date.now() - new Date(v)) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; var h = Math.round(m / 60); if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago'); return dayLabel(v).replace(/^(Today|Yesterday)$/, function (x) { return x.toLowerCase(); }); }
  function dueLabel(d) { if (!d) return ''; var t = new Date(d + 'T00:00:00'), n = new Date(new Date().toLocaleDateString('en-CA', { timeZone: TZ }) + 'T00:00:00'), x = Math.round((t - n) / 864e5);
    var nice = t.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: t.getFullYear() === n.getFullYear() ? undefined : 'numeric' });
    return { txt: x === 0 ? 'Today' : x === 1 ? 'Tomorrow' : x === -1 ? 'Yesterday' : nice, late: x < 0, soon: x >= 0 && x <= 3, days: x }; }
  function initials(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
  function hue(k) { var h = 0; for (var i = 0; i < String(k).length; i++) h = (h * 31 + String(k).charCodeAt(i)) % 360; return h; }
  function av(k, size) { var p = S.P[k] || { name: '?' }; size = size || 36; return '<span class="tm-av" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.4) + 'px;background:hsl(' + hue(k) + ' 45% 42%)" title="' + esc(p.name) + '">' + esc(initials(p.name)) + '</span>'; }
  function nm(k) { var p = S.P[k]; return p ? p.name : 'Someone'; }
  function first(k) { return nm(k).split(' ')[0]; }
  function chanIcon(c) { return c.kind === 'project' ? I.proj : c.kind === 'dm' ? '' : c.private ? I.lock : I.hash; }
  function chanTitle(c) { return c.kind === 'channel' ? c.name : c.name; }
  function toast(t, bad) { var d = document.createElement('div'); d.className = 'tm-toast' + (bad ? ' bad' : ''); d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 3500); }
  function call(b) { return Promise.resolve(API(b)).then(function (r) { if (!r || r.ok === false) { var e = (r && r.error) || 'Something went wrong.'; if (r && r.gone && CFG.onGone) CFG.onGone(e); throw new Error(e); } return r; }); }
  function fail(e) { toast(String((e && e.message) || e), true); }
  function size(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

  // message text: escape, then mentions, code, bold, italic, strike, links, quotes and lists (Slack's marks)
  function fmt(body) {
    var parts = String(body || '').split(/```/), out = '';
    parts.forEach(function (p, i) { if (i % 2) { out += '<pre class="tm-pre">' + esc(p.replace(/^\n/, '')) + '</pre>'; return; }
      var lines = p.split('\n'), h = '', inList = false;
      lines.forEach(function (ln, j) { var t = inline(ln), q = /^&gt;\s?/.test(t), li = /^\s*[-•*]\s+/.test(ln), ol = /^\s*\d+[.)]\s+/.test(ln);
        if (li || ol) { if (!inList) { h += '<ul class="tm-ul">'; inList = true; } h += '<li>' + t.replace(/^\s*([-•*]|\d+[.)])\s+/, ol ? function (m) { return '<b>' + m.trim() + '</b> '; } : '') + '</li>'; return; }
        if (inList) { h += '</ul>'; inList = false; }
        h += q ? '<div class="tm-q">' + t.replace(/^&gt;\s?/, '') + '</div>' : t + (j < lines.length - 1 ? '<br>' : ''); });
      if (inList) h += '</ul>'; out += h; });
    return out;
  }
  function inline(t) {
    var codes = []; t = esc(t).replace(/`([^`]+)`/g, function (_, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    t = t.replace(/&lt;@((?:s:[^&\s]+)|(?:g:[0-9a-f-]{36}))&gt;/g, function (_, k) { return '<span class="tm-men' + (S.me && k === S.me.key ? ' me' : '') + '" data-k="' + esc(k) + '">@' + esc(nm(k)) + '</span>'; })
      .replace(/(^|\s)@(channel|here|everyone)\b/gi, '$1<span class="tm-men all">@$2</span>')
      .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,!?:;])/g, '$1<b>$2</b>').replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?:;])/g, '$1<i>$2</i>').replace(/(^|[\s(])~([^~\n]+)~(?=$|[\s).,!?:;])/g, '$1<s>$2</s>');
    return t.replace(/\u0000(\d+)\u0000/g, function (_, i) { return '<code class="tm-code">' + codes[+i] + '</code>'; });
  }
  function plainOf(body) { return String(body || '').replace(/<@([^>]+)>/g, function (_, k) { return '@' + nm(k); }); }

  // ---------- styles
  var CSS = '.tm-root *,.tm-mod *{box-sizing:border-box}.tm-root{--tm-side:#14422a;--tm-side2:#0f3520;--tm-sidei:#dbe9e0;--tm-sidea:#ffd200;display:flex;height:calc(100dvh - 120px);min-height:520px;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--panel);color:var(--ink);font-size:15px;position:relative;container-type:inline-size}' +
    'body.fullapp .tm-root{height:auto;flex:1;border:0;border-radius:0}.tm-root button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}' +
    '.tm-side{width:260px;flex:none;background:var(--tm-side);color:var(--tm-sidei);display:flex;flex-direction:column;min-height:0}.tm-ws{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.1)}' +
    '.tm-ws b{font-size:17px;color:#fff;flex:1}.tm-ws button{padding:6px;border-radius:6px;color:#fff}.tm-ws button:hover{background:rgba(255,255,255,.12)}' +
    '.tm-find{margin:10px 12px 4px;display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.1);border-radius:7px;padding:6px 9px;color:#cfe0d5;font-size:14px;cursor:pointer}.tm-find:hover{background:rgba(255,255,255,.16)}' +
    '.tm-sc{overflow:auto;flex:1;padding:6px 0 14px}.tm-sec{display:flex;align-items:center;padding:12px 14px 4px;font-size:13px;font-weight:600;color:#a9c4b3;gap:6px}.tm-sec span{flex:1}.tm-sec button{color:#a9c4b3;padding:2px 4px;border-radius:5px}.tm-sec button:hover{background:rgba(255,255,255,.12);color:#fff}' +
    '.tm-it{display:flex;align-items:center;gap:8px;width:calc(100% - 16px);margin:1px 8px;padding:5px 8px;border-radius:7px;text-align:left;color:var(--tm-sidei);min-height:30px}.tm-it:hover{background:rgba(255,255,255,.08)}' +
    '.tm-it.on{background:#ffd200;color:#14241b}.tm-it.unr{color:#fff;font-weight:700}.tm-it .n{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tm-it .bd{background:#e0533d;color:#fff;border-radius:10px;font-size:12px;font-weight:700;padding:1px 7px}.tm-it.on .bd{background:#14422a}' +
    '.tm-it .mut{opacity:.55}.tm-it .tm-av{border-radius:5px}.tm-it .pg{width:34px;height:5px;border-radius:3px;background:rgba(255,255,255,.18);overflow:hidden}.tm-it .pg i{display:block;height:100%;background:#7fd6a2}.tm-it.on .pg{background:rgba(0,0,0,.15)}.tm-it.on .pg i{background:#14592d}' +
    '.tm-main{flex:1;min-width:0;display:flex;flex-direction:column;min-height:0}.tm-hd{display:flex;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--line);min-height:56px}.tm-hd h2{margin:0;font-size:18px;display:flex;align-items:center;gap:6px;cursor:pointer;min-width:0}' +
    '.tm-hd h2 span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tm-hd .tp{color:var(--ink-3);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0}.tm-hb{display:flex;align-items:center;gap:4px;padding:5px 8px;border-radius:7px;border:1px solid var(--line)!important;font-size:13px;white-space:nowrap}.tm-hb:hover{background:var(--panel-2)}' +
    '.tm-tabs{display:flex;gap:2px;padding:0 16px;border-bottom:1px solid var(--line)}.tm-tabs button{padding:9px 12px;font-weight:600;color:var(--ink-3);border-bottom:2px solid transparent!important;margin-bottom:-1px;display:flex;gap:6px;align-items:center}.tm-tabs button.on{color:var(--ink);border-bottom-color:var(--green)!important}' +
    '.tm-ms{flex:1;overflow:auto;padding:8px 0 12px;min-height:0}.tm-day{display:flex;align-items:center;gap:10px;margin:14px 16px 6px;color:var(--ink-3);font-size:12.5px;font-weight:700}.tm-day:before,.tm-day:after{content:"";flex:1;height:1px;background:var(--line)}' +
    '.tm-new{display:flex;align-items:center;gap:8px;margin:6px 16px;color:#e0533d;font-size:12px;font-weight:700}.tm-new:before{content:"";flex:1;height:1px;background:#e0533d}' +
    '.tm-m{display:flex;gap:10px;padding:4px 16px;position:relative}.tm-m:hover{background:var(--panel-2)}.tm-m.hl{background:var(--warn-bg)}.tm-m.pinned{background:color-mix(in srgb,var(--gold) 12%,transparent)}.tm-m .g{width:36px;flex:none}.tm-m .g .t{display:none;font-size:11px;color:var(--ink-3);padding-top:3px;text-align:right}.tm-m.cont:hover .g .t{display:block}' +
    '.tm-av{display:inline-grid;place-items:center;color:#fff;border-radius:8px;font-weight:700;flex:none;user-select:none}.tm-m .b{flex:1;min-width:0}.tm-m .who{display:flex;gap:8px;align-items:baseline}.tm-m .who b{cursor:pointer}.tm-m .who b:hover{text-decoration:underline}.tm-m .who small{color:var(--ink-3);font-size:12px}' +
    '.tm-x{line-height:1.47;overflow-wrap:anywhere}.tm-x a{color:#1264a3}.tm-x .ed{color:var(--ink-3);font-size:12px}.tm-x.del{color:var(--ink-3);font-style:italic}.tm-ev{color:var(--ink-3);font-size:14px}.tm-pre{background:var(--panel-2);border:1px solid var(--line);border-radius:6px;padding:8px 10px;margin:4px 0;white-space:pre-wrap;font:13px/1.45 ui-monospace,Menlo,monospace}' +
    '.tm-code{background:var(--panel-2);border:1px solid var(--line);border-radius:4px;padding:0 4px;font:13px ui-monospace,Menlo,monospace;color:#c0392b}.tm-q{border-left:4px solid var(--line-2);padding-left:10px;color:var(--ink-2)}.tm-ul{margin:2px 0;padding-left:22px}' +
    '.tm-men{background:color-mix(in srgb,#1264a3 14%,transparent);color:#1264a3;border-radius:4px;padding:0 3px;cursor:pointer}.tm-men.me,.tm-men.all{background:color-mix(in srgb,var(--gold) 45%,transparent);color:var(--ink)}' +
    '.tm-rx{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}.tm-rx button{display:inline-flex;gap:4px;align-items:center;border:1px solid var(--line)!important;border-radius:12px;padding:1px 8px;font-size:13px;background:var(--panel-2)}.tm-rx button.me{border-color:#1264a3!important;background:color-mix(in srgb,#1264a3 10%,transparent)}.tm-rx .add{opacity:.6}' +
    '.tm-rep{display:inline-flex;align-items:center;gap:6px;margin-top:4px;padding:3px 6px;border-radius:6px;font-size:13px;color:#1264a3;font-weight:700}.tm-rep:hover{background:var(--panel);outline:1px solid var(--line)}.tm-rep small{color:var(--ink-3);font-weight:400}.tm-rep .tm-av{border-radius:4px}' +
    '.tm-act{position:absolute;right:14px;top:-14px;display:none;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:0 2px 6px rgba(0,0,0,.12);z-index:3}.tm-m:hover .tm-act,.tm-m.menu .tm-act{display:flex}.tm-act button{padding:5px 7px;border-radius:6px}.tm-act button:hover{background:var(--panel-2)}' +
    '.tm-files{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}.tm-img{max-width:360px;max-height:260px;border-radius:8px;border:1px solid var(--line);cursor:zoom-in;display:block;background:var(--panel-2);min-width:120px;min-height:80px}.tm-fc{display:flex;align-items:center;gap:8px;border:1px solid var(--line)!important;border-radius:8px;padding:8px 10px;max-width:320px;text-align:left}.tm-fc small{display:block;color:var(--ink-3)}' +
    '.tm-cp{padding:0 16px 14px}.tm-box{border:1px solid var(--line-2);border-radius:10px;background:var(--panel)}.tm-box:focus-within{border-color:var(--ink-3);box-shadow:0 0 0 1px var(--ink-3)}.tm-tb{display:flex;gap:2px;padding:4px 6px;border-bottom:1px solid var(--line)}.tm-tb button{padding:4px 7px;border-radius:5px;color:var(--ink-2);font-weight:700;font-size:13px}.tm-tb button:hover{background:var(--panel-2)}' +
    '.tm-ta{width:100%;border:0;outline:0;resize:none;padding:10px 12px;font:inherit;background:transparent;color:var(--ink);max-height:240px;min-height:44px;display:block}.tm-bt{display:flex;align-items:center;gap:4px;padding:4px 6px}.tm-bt .sp{flex:1}.tm-bt button{padding:6px;border-radius:6px;color:var(--ink-2)}.tm-bt button:hover{background:var(--panel-2)}' +
    '.tm-snd{background:var(--green)!important;color:#fff!important;padding:6px 10px!important}.tm-snd:disabled{background:var(--line)!important;color:var(--ink-3)!important;cursor:default}.tm-hint{font-size:11.5px;color:var(--ink-3);padding:4px 2px 0;display:flex;justify-content:space-between}' +
    '.tm-att{display:flex;flex-wrap:wrap;gap:6px;padding:6px 10px 0}.tm-att span{display:inline-flex;align-items:center;gap:6px;background:var(--panel-2);border:1px solid var(--line);border-radius:7px;padding:3px 4px 3px 8px;font-size:13px}.tm-att button{padding:2px}' +
    '.tm-pop{position:absolute;z-index:20;background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:6px;max-height:280px;overflow:auto;min-width:220px}.tm-pop button{display:flex;align-items:center;gap:8px;width:100%;padding:6px 8px;border-radius:6px;text-align:left}.tm-pop button:hover,.tm-pop button.sel{background:#1264a3;color:#fff}' +
    '.tm-emo{display:grid;grid-template-columns:repeat(8,34px);gap:2px}.tm-emo button{font-size:20px;justify-content:center;padding:4px;width:34px}' +
    '.tm-side-pane{display:flex;min-height:0}.tm-pane{width:400px;flex:none;border-left:1px solid var(--line);display:flex;flex-direction:column;min-height:0;background:var(--panel)}.tm-pane .tm-hd{min-height:52px}.tm-pane .tm-hd h3{margin:0;font-size:16px;flex:1}.tm-pane .tm-hd small{color:var(--ink-3)}' +
    '.tm-join{padding:16px;text-align:center;border-top:1px solid var(--line);background:var(--panel-2)}.tm-btn{background:var(--green);color:#fff!important;border-radius:8px!important;padding:8px 14px!important;font-weight:700}.tm-btn.sec{background:var(--panel)!important;color:var(--ink)!important;border:1px solid var(--line-2)!important}.tm-btn.bad{background:#c0392b}' +
    '.tm-empty{padding:40px 24px;text-align:center;color:var(--ink-3)}.tm-intro{padding:22px 16px 8px}.tm-intro h3{margin:0 0 4px;font-size:22px}.tm-intro p{margin:0;color:var(--ink-2)}' +
    '.tm-list{flex:1;overflow:auto;padding:8px 16px 20px}.tm-row{display:flex;gap:10px;padding:10px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px;cursor:pointer;background:var(--panel)}.tm-row:hover{border-color:var(--line-2);background:var(--panel-2)}.tm-row .tm-x{max-height:4.5em;overflow:hidden}.tm-row small{color:var(--ink-3)}' +
    '.tm-prog{padding:12px 16px;border-bottom:1px solid var(--line);display:flex;gap:16px;align-items:center;flex-wrap:wrap}.tm-bar{flex:1;min-width:160px;height:10px;border-radius:6px;background:var(--line);overflow:hidden}.tm-bar i{display:block;height:100%;background:var(--green)}.tm-prog b{font-size:20px}.tm-prog small{color:var(--ink-3)}' +
    '.tm-tk{flex:1;overflow:auto;padding:4px 16px 24px;min-height:0}.tm-ts{margin-top:14px}.tm-ts h4{margin:0 0 6px;font-size:14px;display:flex;gap:8px;align-items:center;color:var(--ink-2)}.tm-ts h4 small{color:var(--ink-3);font-weight:400}' +
    '.tm-t{display:grid;grid-template-columns:26px 1fr auto auto auto;gap:10px;align-items:center;padding:8px 10px;border:1px solid var(--line);border-top:0;background:var(--panel);cursor:pointer}.tm-t:first-of-type{border-top:1px solid var(--line);border-radius:8px 8px 0 0}.tm-t:last-child{border-radius:0 0 8px 8px}.tm-t:only-of-type{border-radius:8px}.tm-t:hover{background:var(--panel-2)}' +
    '.tm-t.dn .tt{text-decoration:line-through;color:var(--ink-3)}.tm-t .tt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tm-t .tt small{color:var(--ink-3);margin-left:6px}.tm-ck{width:20px;height:20px;border-radius:50%;border:2px solid var(--line-2)!important;display:grid;place-items:center;color:#fff}.tm-ck.on{background:var(--green);border-color:var(--green)!important}' +
    '.tm-pill{font-size:12px;font-weight:700;border-radius:10px;padding:2px 8px;white-space:nowrap}.tm-pill.todo{background:var(--panel-2);color:var(--ink-2);border:1px solid var(--line)}.tm-pill.doing{background:#e3eefc;color:#1d4f91}.tm-pill.blocked{background:#fde5e1;color:#a5301f}.tm-pill.done{background:#e2f3e8;color:#1b6b39}' +
    '.tm-pill.urgent{background:#c0392b;color:#fff}.tm-pill.high{background:#fde9cf;color:#8a4b00}.tm-pill.low{background:var(--panel-2);color:var(--ink-3)}.tm-due{font-size:13px;color:var(--ink-2);white-space:nowrap}.tm-due.late{color:#c0392b;font-weight:700}.tm-due.soon{color:#a86200;font-weight:700}' +
    '.tm-add{display:flex;gap:8px;margin-top:8px}.tm-add input{flex:1}.tm-in{border:1px solid var(--line-2);border-radius:8px;padding:8px 10px;font:inherit;background:var(--panel);color:var(--ink);width:100%}.tm-in:focus{outline:2px solid color-mix(in srgb,var(--green) 40%,transparent)}' +
    '.tm-bd{display:grid;grid-template-columns:repeat(4,minmax(220px,1fr));gap:12px;overflow:auto;padding:12px 16px 24px;flex:1;min-height:0;align-items:start}.tm-col{background:var(--panel-2);border:1px solid var(--line);border-radius:10px;padding:8px;min-height:120px}.tm-col h4{margin:2px 4px 8px;font-size:13px;display:flex;justify-content:space-between}' +
    '.tm-col.over{outline:2px dashed var(--green)}.tm-card{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin-bottom:8px;cursor:grab}.tm-card .tt{font-weight:600;margin-bottom:6px}.tm-card .mt{display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12px}' +
    '.tm-f{display:grid;gap:12px;padding:14px 16px;overflow:auto;flex:1;min-height:0}.tm-f label{display:grid;gap:4px;font-size:13px;font-weight:600;color:var(--ink-2)}.tm-f .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}.tm-sub{display:flex;gap:8px;align-items:center;padding:4px 0}.tm-sub.dn span{text-decoration:line-through;color:var(--ink-3)}' +
    '.tm-mod{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:200;display:grid;place-items:center;padding:16px}.tm-mb{background:var(--panel);color:var(--ink);border-radius:14px;width:min(560px,100%);max-height:88vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.3)}' +
    '.tm-mb header{display:flex;align-items:center;padding:16px 18px 8px}.tm-mb header h3{margin:0;flex:1;font-size:19px}.tm-mb .bd2{padding:8px 18px 12px;overflow:auto;display:grid;gap:12px}.tm-mb footer{display:flex;gap:8px;justify-content:flex-end;padding:12px 18px 16px;border-top:1px solid var(--line)}' +
    '.tm-mb label{display:grid;gap:4px;font-size:13px;font-weight:600;color:var(--ink-2)}.tm-pk{max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:8px}.tm-pk button{display:flex;gap:10px;align-items:center;width:100%;padding:7px 10px;text-align:left}.tm-pk button:hover{background:var(--panel-2)}.tm-pk button.on{background:color-mix(in srgb,var(--green) 12%,transparent)}' +
    '.tm-pk small{color:var(--ink-3)}.tm-chips{display:flex;flex-wrap:wrap;gap:6px}.tm-chips span{display:inline-flex;align-items:center;gap:4px;background:var(--panel-2);border:1px solid var(--line);border-radius:14px;padding:2px 4px 2px 8px;font-size:13px}' +
    '.tm-tog{display:flex!important;grid-template-columns:none!important;align-items:center;gap:10px;font-weight:400!important;color:var(--ink)!important}.tm-mem{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--line)}.tm-mem div{flex:1}.tm-mem small{color:var(--ink-3);display:block}' +
    '.tm-toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#14241b;color:#fff;padding:10px 16px;border-radius:10px;z-index:400;font-size:14px;box-shadow:0 6px 20px rgba(0,0,0,.25)}.tm-toast.bad{background:#a5301f}' +
    '.tm-lb{position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:300;display:grid;place-items:center;cursor:zoom-out}.tm-lb img{max-width:94vw;max-height:90vh;border-radius:6px}.tm-burger{display:none!important}' +
    '.tm-phchips,.tm-cav,.tm-when,.tm-it .pv{display:none}' +
    // phone (WhatsApp-like): list of chats, then a full-screen chat
    '.tm-root.ph .tm-side{position:absolute;inset:0;width:auto;z-index:15;transform:translateX(-100%);transition:none;background:var(--panel);color:var(--ink)}.tm-root.ph.sideon .tm-side{transform:none;box-shadow:none}' +
    '.tm-root.ph .tm-ws{padding:12px 12px 6px 16px;border:0}.tm-root.ph .tm-ws b{font-size:26px;color:var(--ink)}.tm-root.ph .tm-ws button{color:var(--ink-2);padding:9px;border-radius:50%}.tm-root.ph .tm-ws button:hover{background:var(--panel-2)}' +
    '.tm-root.ph .tm-phchips{display:flex;gap:8px;overflow-x:auto;padding:4px 12px 10px;scrollbar-width:none}.tm-root.ph .tm-phchips button{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;border-radius:18px;background:var(--panel-2);border:1px solid var(--line)!important;padding:7px 12px;font-size:14px;font-weight:600;color:var(--ink-2)}.tm-root.ph .tm-phchips b{background:#1f8a4c;color:#fff;border-radius:9px;padding:0 6px;font-size:12px}' +
    '.tm-root.ph .tm-sc{padding:0 0 20px}.tm-root.ph .tm-it{display:grid;grid-template-columns:48px 1fr auto;grid-template-areas:"av n t" "av pv bd";column-gap:12px;row-gap:2px;width:100%;margin:0;padding:10px 16px;border-radius:0;color:var(--ink);min-height:72px;align-items:center}' +
    '.tm-root.ph .tm-it:hover,.tm-root.ph .tm-it:active{background:var(--panel-2)}.tm-root.ph .tm-it > .tm-av,.tm-root.ph .tm-cav{grid-area:av;border-radius:50%}.tm-root.ph .tm-it .n{grid-area:n;font-size:16.5px;font-weight:600;color:var(--ink)}.tm-root.ph .tm-it.unr{color:var(--ink)}.tm-root.ph .tm-it.unr .n{font-weight:800}' +
    '.tm-root.ph .tm-cav{display:grid;place-items:center;width:48px;height:48px;background:#e3efe7;color:#14592d}.tm-root.ph .tm-cav svg{width:22px;height:22px}.tm-root.ph .tm-cav.project{background:#fff2c2;color:#7a5a00}' +
    '.tm-root.ph .tm-when{display:block;grid-area:t;font-size:12.5px;color:var(--ink-3);white-space:nowrap}.tm-root.ph .tm-it.unr .tm-when{color:#1f8a4c;font-weight:700}.tm-root.ph .tm-it .pv{display:block;grid-area:pv;font-size:14.5px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.tm-root.ph .tm-it.unr .pv{color:var(--ink-2)}' +
    '.tm-root.ph .tm-it .bd{grid-area:bd;justify-self:end;background:#1f8a4c;border-radius:11px;min-width:22px;text-align:center}.tm-root.ph .tm-it .bd.dot{min-width:0;width:10px;height:10px;padding:0;border-radius:50%}' +
    '.tm-root.ph .tm-hd{padding:6px 8px;gap:4px;min-height:56px}.tm-root.ph .tm-hd h2{font-size:17px;flex:1;gap:8px}.tm-root.ph .tm-hd h2 .tm-av{border-radius:50%}.tm-root.ph .tm-hb{border:0!important;padding:8px;border-radius:50%}.tm-root.ph .tm-back{padding:6px!important}.tm-root.ph .tm-tabs{padding:0 8px}' +
    '.tm-root.ph .tm-ms{background:color-mix(in srgb,var(--panel-2) 70%,var(--panel));padding:4px 0 8px}.tm-root.ph .tm-day{margin:12px auto 6px;justify-content:center}.tm-root.ph .tm-day:before,.tm-root.ph .tm-day:after{display:none}.tm-root.ph .tm-day{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:3px 10px;width:max-content}' +
    '.tm-root.ph .tm-m{padding:2px 8px;gap:6px;align-items:flex-end}.tm-root.ph .tm-m:hover{background:none}.tm-root.ph .tm-m .g{width:28px}.tm-root.ph .tm-m .g .tm-av{width:28px!important;height:28px!important;font-size:11px!important;border-radius:50%}.tm-root.ph .tm-m.cont .g .t{display:none!important}' +
    '.tm-root.ph .tm-m .b{flex:0 1 auto;max-width:82%;background:var(--panel);border:1px solid var(--line);border-radius:16px 16px 16px 4px;padding:6px 11px 7px;box-shadow:0 1px 1px rgba(0,0,0,.04)}.tm-root.ph .tm-m.cont .b{border-radius:16px 16px 16px 4px}' +
    '.tm-root.ph .tm-m.mine{flex-direction:row-reverse}.tm-root.ph .tm-m.mine .g{display:none}.tm-root.ph .tm-m.mine .b{background:#d9fdd3;border-color:#c4ecbd;border-radius:16px 16px 4px 16px;color:#14241b}.tm-root.ph .tm-m.mine .who b{display:none}.tm-root.ph .tm-m.mine .who{justify-content:flex-end}' +
    ':root[data-theme="dark"] .tm-root.ph .tm-m.mine .b{background:#155238;border-color:#1d6446;color:#eaf6ee}:root[data-theme="dark"] .tm-root.ph .tm-cav{background:#1d3a28;color:#9fe0b6}' +
    '.tm-root.ph .tm-m .who{font-size:13px}.tm-root.ph .tm-m .who small{font-size:11.5px}.tm-root.ph .tm-m.ev{justify-content:center}.tm-root.ph .tm-m.ev .g{display:none}.tm-root.ph .tm-m.ev .b{background:transparent;border:0;box-shadow:none;text-align:center;max-width:90%}.tm-root.ph .tm-m.ev .tm-ev{font-size:13px}' +
    '.tm-root.ph .tm-m.pinned .b{box-shadow:0 0 0 2px color-mix(in srgb,var(--gold) 60%,transparent)}.tm-root.ph .tm-m.hl .b{box-shadow:0 0 0 2px #e0a400}.tm-root.ph .tm-img{max-width:100%;max-height:300px}.tm-root.ph .tm-fc{max-width:100%}' +
    '.tm-root.ph .tm-act{top:auto;bottom:calc(100% - 6px);right:auto;left:42px}.tm-root.ph .tm-m.mine .tm-act{left:auto;right:10px}.tm-root.ph .tm-m:hover .tm-act{display:none}.tm-root.ph .tm-m.menu .tm-act{display:flex}.tm-root.ph .tm-act button{padding:8px 9px;font-size:18px}' +
    '.tm-root.ph .tm-intro{padding:16px 16px 4px;text-align:center}.tm-root.ph .tm-intro h3{font-size:18px}.tm-root.ph .tm-intro p{font-size:13.5px}' +
    '.tm-root.ph .tm-cp{padding:6px 8px calc(8px + env(safe-area-inset-bottom));background:var(--panel)}.tm-root.ph .tm-tb,.tm-root.ph .tm-hint,.tm-root.ph .tm-bt [data-emo]{display:none}' +
    '.tm-root.ph .tm-box{display:flex;flex-wrap:wrap;align-items:flex-end;border-radius:24px;padding:2px 4px;box-shadow:none!important}.tm-root.ph .tm-bt{display:contents}.tm-root.ph .tm-att{width:100%;order:0;padding:6px 8px 0}' +
    '.tm-root.ph .tm-bt [data-clip]{order:1;padding:10px}.tm-root.ph .tm-bt [data-at]{order:3;padding:10px}.tm-root.ph .tm-ta{order:2;flex:1;width:auto;min-width:0;font-size:16px;padding:10px 4px;min-height:44px;max-height:140px}.tm-root.ph .tm-bt .sp{display:none}' +
    '.tm-root.ph .tm-snd{order:4;width:40px;height:40px;border-radius:50%!important;padding:0!important;display:grid;place-items:center;margin:2px}.tm-root.ph .tm-bt label{order:5;width:100%;padding:0 10px 6px}' +
    '.tm-root.ph .tm-pane{box-shadow:none}.tm-root.ph .tm-pane .tm-hd [data-close]{order:-1}.tm-root.ph .tm-list,.tm-root.ph .tm-tk{padding-left:10px;padding-right:10px}' +
    '@media (max-width:700px){body.tmchat .main > .bar,body.tmchat .main > #alertBar,body.tmchat .main > #migBar,body.tmchat .main > #eosBar,body.tmchat #pbar,body.tmchat #askB,body.tmchat #askP{display:none!important}body.tmchat.fullapp .main{padding-bottom:0}}' +
    '.tm-guestb{font-size:11px;font-weight:700;background:#f0e2ff;color:#5b2b8c;border-radius:4px;padding:0 5px;margin-left:4px}' +
    '@container (max-width:1100px){.tm-pane{position:absolute;right:0;top:0;bottom:0;z-index:10;box-shadow:-8px 0 24px rgba(0,0,0,.15);width:min(420px,100%)}}' +
    '@container (max-width:760px){.tm-side{position:absolute;left:0;top:0;bottom:0;z-index:15;transform:translateX(-100%);transition:transform .2s}.tm-root.sideon .tm-side{transform:none;box-shadow:8px 0 24px rgba(0,0,0,.25)}.tm-burger{display:inline-flex!important}.tm-hd .tp{display:none}.tm-hb .lb{display:none}.tm-t{grid-template-columns:26px 1fr auto}.tm-t .ow,.tm-t .pr{display:none}.tm-img{max-width:100%}.tm-bd{grid-template-columns:repeat(4,80%)}}' +
    ':root[data-theme="dark"] .tm-x a,:root[data-theme="dark"] .tm-rep{color:#6cb6ff}:root[data-theme="dark"] .tm-men{color:#6cb6ff}:root[data-theme="dark"] .tm-pill.doing{background:#1a3050;color:#9cc5ff}:root[data-theme="dark"] .tm-pill.blocked{background:#4a1f18;color:#ffb3a5}:root[data-theme="dark"] .tm-pill.done{background:#173a26;color:#8fe0ad}:root[data-theme="dark"] .tm-pill.high{background:#3f2a0c;color:#ffcf8a}';
  function css() { if (document.getElementById('tmCss')) return; var st = document.createElement('style'); st.id = 'tmCss'; st.textContent = CSS; document.head.appendChild(st); }

  // ---------- boot and polling
  function boot(quiet) {
    return call({ op: 'boot' }).then(function (r) {
      S.me = r.me; S.chans = r.chans; S.myTasks = r.myTasks; S.people = r.people; S.P = {}; r.people.forEach(function (p) { S.P[p.key] = p; }); S.P[r.me.key] = S.P[r.me.key] || { key: r.me.key, name: r.me.name, guest: r.me.guest };
      S.bootT = Date.now(); if (!quiet) return; drawSide(); badge();
    });
  }
  function badge() { var n = 0; S.chans.forEach(function (c) { if (!c.muted) n += c.kind === 'dm' ? c.unread : c.mentions; }); if (window.AMA_TEAM_BADGE) window.AMA_TEAM_BADGE(n); if (CFG.title) document.title = (n ? '(' + n + ') ' : '') + CFG.title; }
  function tick() {
    if (!S.el || !document.body.contains(S.el) || document.visibilityState === 'hidden') return;
    if (S.view === 'chan' && S.ch && !S.busy) refreshChan();
    if (S.thread && !S.busy) loadThread(S.thread.id, true);
    if (Date.now() - S.bootT > 15000) boot(true).catch(function () {});
  }
  function startPoll() { if (S.poll) clearInterval(S.poll); S.poll = setInterval(tick, 4000); }

  // ---------- phone: works like WhatsApp. A full-screen list of chats; a chat opens full screen with a back arrow and the
  // message box pinned at the bottom; threads, tasks and pins open full screen over it. Phone back goes to the list.
  function isPh() { return !!(window.matchMedia && matchMedia('(max-width: 700px)').matches); }
  function inChat() { var r = root(); return !!(r && r.classList.contains('ph') && !r.classList.contains('sideon') && document.body.contains(r)); }
  function phSync() {
    var r = root(); if (r) r.classList.toggle('ph', isPh());
    var on = inChat() && !CFG.guest; document.body.classList.toggle('tmchat', on);
    var mn = document.querySelector('.main'), vv = window.visualViewport;
    if (mn && !CFG.guest) mn.style.height = on && vv ? Math.round(vv.height) + 'px' : '';
    if (on) window.scrollTo(0, 0);
  }
  function showList() { var r = root(); if (!r) return; r.classList.add('sideon'); if (S.view === 'chan') { S.view = 'list'; S.ch = null; } S.thread = null; S.task = null; S.pane = null; drawPane(); drawSide(); phSync(); }
  function showChat() { var r = root(); if (!r) return; var was = r.classList.contains('sideon'); r.classList.remove('sideon'); phSync();
    if (was && isPh()) try { history.pushState({ tmc: 1 }, '', location.href); } catch (e) {} }
  window.addEventListener('popstate', function () { if (inChat()) { S.popped = Date.now(); showList(); } });
  window.addEventListener('resize', function () { if (root()) phSync(); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { if (inChat()) phSync(); });

  // ---------- layout
  function open(el) {
    css();
    if (S.el === el && root() && S.chans && Date.now() - (S.popped || 0) < 1500) { phSync(); return; } // Back from a chat on a phone: stay on the list
    if (S.el === el && root() && S.chans) { var hm = /[?&]c=([0-9a-f-]{36})/.exec(location.hash); if (hm && hm[1] !== S.ch) goChan(hm[1]); if (isPh() && !hm) showList(); else if (hm) showChat(); phSync(); return; }
    S.el = el; el.innerHTML = '<div class="tm-empty">Opening Team…</div>';
    boot().then(function () {
      var h = location.hash, m = /[?&]c=([0-9a-f-]{36})/.exec(h), t = /[?&]t=(\d+)/.exec(h), k = /[?&]k=(\d+)/.exec(h);
      var start = m ? m[1] : (function () { try { return localStorage.getItem('amaosTeamCh') || ''; } catch (e) { return ''; } })();
      if (!S.chans.some(function (c) { return c.id === start; })) start = (S.chans.filter(function (c) { return c.kind === 'project'; })[0] || S.chans[0] || {}).id;
      S.el.innerHTML = '<div class="tm-root' + (isPh() ? ' ph' + (m ? '' : ' sideon') : '') + '"><aside class="tm-side"></aside><main class="tm-main"></main></div>';
      drawSide(); badge(); phSync();
      if (start && !(isPh() && !m)) goChan(start, { thread: t ? +t[1] : 0, task: k ? +k[1] : 0 }); else drawMain();
      startPoll();
    }).catch(function (e) { el.innerHTML = '<div class="tm-empty">' + esc(e.message) + '</div>'; });
    document.removeEventListener('keydown', keys); document.addEventListener('keydown', keys);
  }
  function root() { return S.el && S.el.querySelector('.tm-root'); }
  function drawSide() {
    var side = S.el && S.el.querySelector('.tm-side'); if (!side) return;
    var act = S.chans.reduce(function (n, c) { return n + (c.muted ? 0 : (c.kind === 'dm' ? c.unread : c.mentions)); }, 0), ph = isPh();
    var item = function (c) { var on = S.view === 'chan' && S.ch === c.id, unr = c.unread > 0 && !c.muted, bd = c.kind === 'dm' ? c.unread : c.mentions;
      var lead = c.kind === 'dm' ? av((c.members || []).filter(function (k) { return k !== S.me.key; })[0] || S.me.key, 20) : chanIcon(c);
      var pg = c.kind === 'project' && c.tasks ? '<span class="pg" title="' + c.done + ' of ' + c.tasks + ' done"><i style="width:' + Math.round(100 * c.done / c.tasks) + '%"></i></span>' : '';
      if (ph) return '<button class="tm-it' + (unr ? ' unr' : '') + '" data-ch="' + c.id + '">' + (c.kind === 'dm' ? av((c.members || []).filter(function (k) { return k !== S.me.key; })[0] || S.me.key, 48) : '<span class="tm-cav ' + c.kind + '">' + (chanIcon(c) || '#') + '</span>') +
        '<span class="n' + (c.muted ? ' mut' : '') + '">' + esc(chanTitle(c)) + '</span><small class="tm-when">' + esc(when(c.last_at)) + '</small><span class="pv">' + preview(c) + '</span>' + (bd && !c.muted ? '<span class="bd">' + bd + '</span>' : (unr ? '<span class="bd dot"></span>' : '')) + '</button>';
      return '<button class="tm-it' + (on ? ' on' : '') + (unr ? ' unr' : '') + '" data-ch="' + c.id + '">' + lead + '<span class="n' + (c.muted ? ' mut' : '') + '">' + esc(chanTitle(c)) + '</span>' + pg + (bd && !c.muted ? '<span class="bd">' + bd + '</span>' : '') + '</button>'; };
    var star = S.chans.filter(function (c) { return c.starred; }), rest = S.chans.filter(function (c) { return !c.starred; });
    var by = function (k) { return rest.filter(function (c) { return c.kind === k && !(k === 'dm' && c.muted && !c.unread); }).sort(function (a, b) { return k === 'dm' ? new Date(b.last_at) - new Date(a.last_at) : a.name.localeCompare(b.name); }); };
    var sec = function (t, list, add, addT) { return '<div class="tm-sec"><span>' + t + '</span>' + (add && !S.me.guest ? '<button data-add="' + add + '" title="' + addT + '">' + I.plus + '</button>' : '') + '</div>' + list.map(item).join(''); };
    if (ph) side.innerHTML = '<div class="tm-ws"><b>Team</b><button data-v="search" title="Search Team">' + I.search + '</button>' + (S.me.guest ? '' : '<button data-add="dm" title="New message">' + I.edit + '</button>') + '</div>' +
      '<div class="tm-phchips"><button data-v="activity">' + I.at + ' Activity' + (act ? ' <b>' + act + '</b>' : '') + '</button><button data-v="mytasks">' + I.tasks + ' My tasks' + (S.myTasks ? ' <b>' + S.myTasks + '</b>' : '') + '</button><button data-v="saved">' + I.save + ' Saved</button>' +
      (S.me.guest ? '' : '<button data-v="browse">' + I.hash + ' Channels</button><button data-add="project">' + I.plus + ' Project</button>') + '</div><div class="tm-sc">' +
      S.chans.filter(function (c) { return !(c.kind === 'dm' && c.muted && !c.unread); }).slice().sort(function (a, b) { return (b.starred ? 1 : 0) - (a.starred ? 1 : 0) || new Date(b.last_at) - new Date(a.last_at); }).map(item).join('') + '</div>';
    else side.innerHTML = '<div class="tm-ws"><b>AMA Team</b>' + (S.me.mgmt ? '<button data-v="people" title="People and guests">' + I.people + '</button>' : '') + '</div>' +
      '<div class="tm-find" data-v="search">' + I.search + ' Search Team</div><div class="tm-sc">' +
      '<button class="tm-it' + (S.view === 'activity' ? ' on' : '') + '" data-v="activity">' + I.at + '<span class="n">Activity</span>' + (act ? '<span class="bd">' + act + '</span>' : '') + '</button>' +
      '<button class="tm-it' + (S.view === 'mytasks' ? ' on' : '') + '" data-v="mytasks">' + I.tasks + '<span class="n">My tasks</span>' + (S.myTasks ? '<span class="bd" style="background:rgba(255,255,255,.2)">' + S.myTasks + '</span>' : '') + '</button>' +
      '<button class="tm-it' + (S.view === 'saved' ? ' on' : '') + '" data-v="saved">' + I.save + '<span class="n">Saved</span></button>' +
      (star.length ? sec('Starred', star) : '') + sec('Projects', by('project'), 'project', 'New project') + sec('Channels', by('channel'), 'channel', 'New channel') +
      (S.me.guest ? '' : '<button class="tm-it" data-v="browse">' + I.plus + '<span class="n">Browse channels</span></button>') +
      sec('Direct messages', by('dm'), 'dm', 'New message') + '</div>';
    side.querySelectorAll('[data-ch]').forEach(function (b) { b.onclick = function () { showChat(); goChan(b.getAttribute('data-ch')); }; });
    side.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { var v = b.getAttribute('data-v'); if (v === 'browse') return browse(); if (v === 'people') return guestsModal(); showChat(); goView(v); }; });
    side.querySelectorAll('[data-add]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); var k = b.getAttribute('data-add'); if (k === 'dm') dmModal(); else createModal(k); }; });
  }
  function burger() { return isPh() ? '<button class="tm-hb tm-burger tm-back" data-burger title="Back to chats">' + I.back + '</button>' : '<button class="tm-hb tm-burger" data-burger title="Conversations">' + I.menu + '</button>'; }
  function wireBurger(m) { var b = m.querySelector('[data-burger]'); if (b) b.onclick = function () { if (!isPh()) return root().classList.toggle('sideon');
    if (history.state && history.state.tmc) history.back(); else showList(); }; }
  function when(v) { if (!v) return ''; var d = dayLabel(v); return d === 'Today' ? clock(v) : d === 'Yesterday' ? 'Yesterday' : new Date(v).toLocaleDateString('en-AU', { timeZone: TZ, day: 'numeric', month: 'short' }); }
  function preview(c) { var l = c.last; if (!l) return c.kind === 'project' && c.tasks ? c.done + ' of ' + c.tasks + ' tasks done' : esc(c.topic || 'No messages yet');
    var t = l.k === 'event' ? plainOf(l.b) : (l.b ? plainOf(l.b).replace(/[*_~`]/g, '').replace(/\s+/g, ' ') : (l.f ? 'Photo or file' : ''));
    var who = l.k === 'event' ? '' : l.by === S.me.key ? 'You: ' : c.kind !== 'dm' || (c.members || []).length > 2 ? first(l.by) + ': ' : '';
    return esc(who + t); }

  // ---------- a conversation
  function curChan() { return S.chans.filter(function (c) { return c.id === S.ch; })[0]; }
  function goChan(id, o) {
    o = o || {}; S.view = 'chan'; S.ch = id; S.msgs = []; S.data = null; S.since = null; S.thread = null; S.task = null; S.taskTab = o.task ? 'tasks' : (S.taskTabFor && S.taskTabFor[id]) || 'msgs';
    try { localStorage.setItem('amaosTeamCh', id); } catch (e) {}
    try { history.replaceState(history.state, '', location.pathname + location.search + (CFG.guest ? location.hash : '#/team?c=' + id)); } catch (e) {}
    var c = curChan(); if (c) { c.unread = 0; c.mentions = 0; } drawSide(); badge();
    drawMain(); S.busy = true;
    call({ op: 'msgs', ch: id }).then(function (r) { S.busy = false; if (S.ch !== id) return; S.data = r; S.msgs = r.msgs; S.since = r.now; S.newAt = r.readAt; S.more = r.more; drawMain(true);
      if (o.thread) loadThread(o.thread); if (o.task) openTask(o.task); if (r.chan.kind === 'project') loadTasks(); })
      .catch(function (e) { S.busy = false; var m = S.el.querySelector('.tm-main'); if (m) m.innerHTML = burger() + '<div class="tm-empty">' + esc(e.message) + '</div>'; wireBurger(m); });
  }
  function refreshChan() {
    if (!S.data) return; var last = S.msgs.length ? S.msgs[S.msgs.length - 1].id : 0, ch = S.ch; S.busy = true;
    call({ op: 'msgs', ch: ch, after: last || 0.5, since: S.since, from: S.msgs.length ? S.msgs[0].id : 0, peek: document.hasFocus() ? 0 : 1 }).then(function (r) {
      S.busy = false; if (S.ch !== ch) return; S.since = r.now; S.data.members = r.members; S.data.chan = r.chan; S.data.joined = r.joined; S.data.role = r.role;
      var changed = false; (r.touched || []).forEach(function (m) { for (var i = 0; i < S.msgs.length; i++) if (S.msgs[i].id === m.id) { S.msgs[i] = m; changed = true; } });
      var fresh = (r.msgs || []).filter(function (m) { return !S.msgs.some(function (x) { return x.id === m.id; }); });
      if (fresh.length) { S.msgs = S.msgs.concat(fresh); changed = true; }
      if (changed) drawMsgs(fresh.length > 0); if (S.data.chan.kind === 'project' && S.taskTab === 'tasks' && !S.taskDrag) loadTasks(true);
    }).catch(function () { S.busy = false; });
  }
  function drawMain(loaded) {
    var m = S.el.querySelector('.tm-main'); if (!m) return; var c = curChan();
    if (S.view !== 'chan') return drawOther();
    if (!c && !S.data) { m.innerHTML = burger() + '<div class="tm-empty">Pick a conversation on the left.</div>'; wireBurger(m); return; }
    var d = S.data && S.data.chan, k = d ? d.kind : c.kind, name = d ? (k === 'dm' ? (c ? c.name : 'Direct message') : d.name) : c.name;
    var mem = S.data ? S.data.members : [], proj = k === 'project';
    var title = (k === 'dm' ? (isPh() && c ? av((c.members || []).filter(function (x) { return x !== S.me.key; })[0] || S.me.key, 30) : '') : chanIcon(d || c)) + '<span>' + esc(name) + '</span>';
    var hd = '<div class="tm-hd">' + burger() + '<h2 data-set>' + title + '</h2><div class="tp">' + esc((d && d.topic) || '') + '</div>' +
      (k !== 'dm' ? '<button class="tm-hb" data-mem title="Members">' + I.people + '<span class="lb"> ' + mem.length + '</span></button>' : '') +
      '<button class="tm-hb" data-pins title="Pinned">' + I.pin + '<span class="lb"> Pins</span></button><button class="tm-hb" data-files title="Files">' + I.file + '<span class="lb"> Files</span></button>' +
      (k !== 'dm' ? '<button class="tm-hb" data-set title="Settings">' + I.gear + '</button>' : '') + '</div>';
    var tabs = proj ? '<div class="tm-tabs"><button data-tab="msgs" class="' + (S.taskTab === 'msgs' ? 'on' : '') + '">' + I.thread + ' Messages</button><button data-tab="tasks" class="' + (S.taskTab === 'tasks' ? 'on' : '') + '">' + I.tasks + ' Tasks</button></div>' : '';
    var body = !S.data ? '<div class="tm-ms"><div class="tm-empty">Loading…</div></div>' : proj && S.taskTab === 'tasks' ? '<div class="tm-tasks" style="display:flex;flex-direction:column;flex:1;min-height:0"></div>' : '<div class="tm-ms"></div>' + composer('main');
    var foot = S.data && !S.data.joined && !(proj && S.taskTab === 'tasks') ? '<div class="tm-join"><p style="margin:0 0 8px">You’re looking at <b>#' + esc(name) + '</b>.</p><button class="tm-btn" data-join>Join channel</button></div>' : '';
    if (foot) body = body.replace(composer('main'), '');
    m.innerHTML = '<div style="display:flex;flex:1;min-height:0"><div style="flex:1;min-width:0;display:flex;flex-direction:column;min-height:0">' + hd + tabs + body + foot + '</div><div class="tm-side-pane"></div></div>';
    wireBurger(m);
    m.querySelectorAll('[data-set]').forEach(function (b) { b.onclick = function () { if (k !== 'dm') settingsModal(); }; });
    var x;
    if ((x = m.querySelector('[data-mem]'))) x.onclick = membersModal;
    if ((x = m.querySelector('[data-pins]'))) x.onclick = function () { listPane('pins'); };
    if ((x = m.querySelector('[data-files]'))) x.onclick = function () { listPane('files'); };
    if ((x = m.querySelector('[data-join]'))) x.onclick = function () { call({ op: 'join', ch: S.ch }).then(function () { return boot(); }).then(function () { goChan(S.ch); }).catch(fail); };
    m.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { S.taskTab = b.getAttribute('data-tab'); S.taskTabFor = S.taskTabFor || {}; S.taskTabFor[S.ch] = S.taskTab; drawMain(); if (S.taskTab === 'tasks') loadTasks(); }; });
    if (S.data) { if (proj && S.taskTab === 'tasks') drawTasks(); else { drawMsgs(true); wireComposer(m.querySelector('[data-comp="main"]'), 'main'); } }
    drawPane();
  }

  function msgHtml(m, prev, ctx) {
    if (m.kind === 'event') return '<div class="tm-m ev" data-id="' + m.id + '"><div class="g">' + '</div><div class="b"><div class="tm-ev">' + fmt(m.body) + ' <small>' + clock(m.at) + '</small></div></div></div>';
    var cont = prev && prev.kind !== 'event' && prev.by === m.by && day(prev.at) === day(m.at) && (new Date(m.at) - new Date(prev.at)) < 5 * 60000 && !m.pinned && !prev.pinned;
    var guest = (S.P[m.by] || {}).guest ? '<span class="tm-guestb">guest</span>' : '';
    var files = (m.files || []).map(function (f) { return /^image\/(png|jpeg|gif|webp)$/.test(f.mime) ? '<img class="tm-img" data-img="' + f.id + '" alt="' + esc(f.name) + '">' : '<button class="tm-fc" data-file="' + f.id + '">' + I.file + '<span>' + esc(f.name) + '<small>' + size(f.size) + '</small></span></button>'; }).join('');
    var rx = (m.rx || []).map(function (r) { var mine = S.me && r.who.indexOf(S.me.key) > -1; return '<button class="' + (mine ? 'me' : '') + '" data-rx="' + esc(r.e) + '" title="' + esc(r.who.map(first).join(', ')) + '">' + r.e + ' ' + r.who.length + '</button>'; }).join('');
    var rep = ctx !== 'thread' && m.replies ? '<button class="tm-rep" data-th>' + (m.replyWho || []).slice(0, 4).map(function (k) { return av(k, 20); }).join('') + m.replies + (m.replies === 1 ? ' reply' : ' replies') + ' <small>Last reply ' + ago(m.replyAt) + '</small></button>' : '';
    var acts = m.deleted ? '' : '<div class="tm-act">' + QUICK.slice(0, 3).map(function (e) { return '<button data-q="' + e + '" title="React">' + e + '</button>'; }).join('') + '<button data-emo title="Add reaction">' + I.smile + '</button>' +
      (ctx !== 'thread' && !m.parent ? '<button data-th title="Reply in thread">' + I.thread + '</button>' : '') + '<button data-sv title="' + (m.saved ? 'Remove from saved' : 'Save for later') + '"' + (m.saved ? ' style="color:#e0533d"' : '') + '>' + I.save + '</button><button data-mo title="More">' + I.more + '</button></div>';
    var also = m.parent && ctx !== 'thread' ? '<div class="tm-ev" style="font-size:12.5px">Replied to a thread <button class="tm-rep" style="padding:0 4px" data-th>View thread</button></div>' : '';
    var head = cont ? '' : '<div class="who"><b data-k="' + esc(m.by) + '">' + esc(nm(m.by) === 'Someone' ? m.byName : nm(m.by)) + '</b>' + guest + '<small title="' + esc(new Date(m.at).toLocaleString('en-AU', { timeZone: TZ })) + '">' + clock(m.at) + '</small></div>';
    var text = m.deleted ? '<div class="tm-x del">This message was deleted.</div>' : (m.body ? '<div class="tm-x">' + fmt(m.body) + (m.edited ? ' <span class="ed">(edited)</span>' : '') + '</div>' : '');
    return '<div class="tm-m' + (cont ? ' cont' : '') + (S.me && m.by === S.me.key ? ' mine' : '') + (m.pinned ? ' pinned' : '') + '" data-id="' + m.id + '">' + '<div class="g">' + (cont ? '<div class="t">' + clock(m.at).replace(/\s?[ap]m$/i, '') + '</div>' : av(m.by)) + '</div><div class="b">' +
      (m.pinned ? '<div class="tm-ev" style="font-size:12px">' + I.pin + ' Pinned by ' + esc(m.pinnedBy || '') + '</div>' : '') + also + head + (S.edit === m.id ? editBox(m) : text) + (files ? '<div class="tm-files">' + files + '</div>' : '') + (rx ? '<div class="tm-rx">' + rx + '<button class="add" data-emo title="Add reaction">' + I.smile + '</button></div>' : '') + rep + '</div>' + acts + '</div>';
  }
  function editBox(m) { return '<div class="tm-box" style="margin-top:4px"><textarea class="tm-ta" data-edit>' + esc(m.body) + '</textarea><div class="tm-bt"><span class="sp"></span><button class="tm-btn sec" data-ecancel>Cancel</button><button class="tm-btn" data-esave>Save</button></div></div>'; }
  function msgList(list, ctx) {
    var h = '', prev = null, newShown = false;
    list.forEach(function (m) { if (!prev || day(prev.at) !== day(m.at)) { h += '<div class="tm-day">' + dayLabel(m.at) + '</div>'; prev = null; }
      if (ctx === 'main' && !newShown && S.newAt && new Date(m.at) > new Date(S.newAt) && m.by !== S.me.key && S.msgs.indexOf(m) > 0) { h += '<div class="tm-new">New</div>'; newShown = true; }
      h += msgHtml(m, prev, ctx); prev = m; });
    return h;
  }
  function drawMsgs(toBottom) {
    var box = S.el.querySelector('.tm-main .tm-ms'); if (!box || !S.data) return;
    var atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80, keep = box.scrollHeight - box.scrollTop;
    var c = S.data.chan, intro = S.more ? '<div style="text-align:center;padding:8px"><button class="tm-btn sec" data-older>Show older messages</button></div>' :
      '<div class="tm-intro"><h3>' + (c.kind === 'dm' ? esc((curChan() || {}).name || '') : (c.kind === 'channel' ? '#' : '') + esc(c.name)) + '</h3><p>' + (c.kind === 'dm' ? 'This is the start of your direct message history.' : esc(c.about || 'This is the very beginning of ' + (c.kind === 'project' ? 'the ' + c.name + ' project.' : '#' + c.name + '.'))) + '</p></div>';
    box.innerHTML = intro + (S.msgs.length ? msgList(S.msgs, 'main') : '');
    wireMsgs(box, 'main');
    var o = box.querySelector('[data-older]'); if (o) o.onclick = older;
    if (toBottom && (atBottom || toBottom === true)) box.scrollTop = box.scrollHeight; else box.scrollTop = box.scrollHeight - keep;
    loadImgs(box);
  }
  function older() { var ch = S.ch, box = S.el.querySelector('.tm-main .tm-ms'), h0 = box ? box.scrollHeight : 0;
    call({ op: 'msgs', ch: ch, before: S.msgs[0].id, peek: 1 }).then(function (r) { if (S.ch !== ch) return; S.msgs = r.msgs.concat(S.msgs); S.more = r.more; drawMsgs(false); if (box) box.scrollTop = box.scrollHeight - h0; }).catch(fail); }
  function findMsg(id) { var all = S.msgs.concat(S.thread ? [S.thread.parent].concat(S.thread.replies) : []).concat(S.list && S.list.items ? S.list.items : []).concat(S.taskData ? S.taskData.comments : []);
    for (var i = 0; i < all.length; i++) if (all[i] && all[i].id === id) return all[i]; }
  function wireMsgs(box, ctx) {
    box.querySelectorAll('.tm-m[data-id]').forEach(function (row) {
      var id = +row.getAttribute('data-id'), m = findMsg(id); if (!m) return;
      row.querySelectorAll('[data-q],[data-rx]').forEach(function (b) { b.onclick = function () { react(m, b.getAttribute('data-q') || b.getAttribute('data-rx')); }; });
      row.querySelectorAll('[data-emo]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); emoPop(b, function (em) { react(m, em); }); }; });
      row.querySelectorAll('[data-th]').forEach(function (b) { b.onclick = function () { if (ctx === 'list' && m.ch !== S.ch) { goChan(m.ch, { thread: m.parent || m.id }); return; } loadThread(m.parent || m.id); }; });
      var sv = row.querySelector('[data-sv]'); if (sv) sv.onclick = function () { call({ op: 'save', id: m.id }).then(function (r) { m.saved = r.on; toast(r.on ? 'Saved. Find it under Saved.' : 'Removed from saved.'); redraw(); }).catch(fail); };
      var mo = row.querySelector('[data-mo]'); if (mo) mo.onclick = function (e) { e.stopPropagation(); moreMenu(mo, m, ctx); };
      row.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { person(b.getAttribute('data-k')); }; });
      row.querySelectorAll('[data-file]').forEach(function (b) { b.onclick = function () { getFile(b.getAttribute('data-file'), true); }; });
      if (S.edit === id) { var ta = row.querySelector('[data-edit]'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); autosize(ta);
        var save = function () { var v = ta.value.trim(); call({ op: 'edit', id: id, body: v }).then(function () { m.body = v; m.edited = new Date().toISOString(); S.edit = null; redraw(); }).catch(fail); };
        ta.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); } if (e.key === 'Escape') { S.edit = null; redraw(); } }; ta.oninput = function () { autosize(ta); };
        row.querySelector('[data-esave]').onclick = save; row.querySelector('[data-ecancel]').onclick = function () { S.edit = null; redraw(); }; } }
      if (ctx !== 'list' && isPh()) row.onclick = function (e) { if (e.target.closest('button,a,img,textarea')) return; var was = row.classList.contains('menu');
        box.querySelectorAll('.tm-m.menu').forEach(function (x) { x.classList.remove('menu'); }); if (!was) row.classList.add('menu'); };
      if (ctx === 'list') row.onclick = function (e) { if (e.target.closest('button,a,img')) return; goChan(m.ch, { thread: m.parent || (m.task ? 0 : 0), task: m.task || 0 }); setTimeout(function () { var r2 = S.el.querySelector('.tm-m[data-id="' + m.id + '"]'); if (r2) { r2.classList.add('hl'); r2.scrollIntoView({ block: 'center' }); } }, 900); };
    });
  }
  function redraw() { if (S.view === 'chan') { if (S.taskTab !== 'tasks' || !S.data || S.data.chan.kind !== 'project') drawMsgs(false); } else drawOther(); drawPane(); }
  function react(m, e) { var r = (m.rx || []).filter(function (x) { return x.e === e; })[0], mine = r && r.who.indexOf(S.me.key) > -1;
    if (mine) { r.who = r.who.filter(function (k) { return k !== S.me.key; }); if (!r.who.length) m.rx = m.rx.filter(function (x) { return x !== r; }); }
    else if (r) r.who.push(S.me.key); else (m.rx = m.rx || []).push({ e: e, who: [S.me.key] });
    redraw(); call({ op: 'react', id: m.id, e: e }).catch(fail); }
  function moreMenu(btn, m, ctx) {
    var mine = m.by === S.me.key, mgr = S.me.mgmt || (S.data && S.data.role === 'owner');
    var items = [['Copy text', function () { try { navigator.clipboard.writeText(plainOf(m.body)); toast('Copied.'); } catch (e) {} }],
      ['Copy link', function () { try { navigator.clipboard.writeText(location.origin + '/#/team?c=' + m.ch + (m.parent ? '&t=' + m.parent : '')); toast('Link copied.'); } catch (e) {} }],
      [m.pinned ? 'Unpin' : 'Pin to this conversation', function () { call({ op: 'pin', id: m.id }).then(function (r) { m.pinned = r.on; m.pinnedBy = S.me.name; redraw(); }).catch(fail); }]];
    if (ctx === 'main') items.push(['Mark unread from here', function () { call({ op: 'prefs', ch: S.ch, unread: m.at }).then(function () { toast('Marked unread.'); return boot(true); }).catch(fail); }]);
    if (mine && !m.deleted) items.push(['Edit message', function () { S.edit = m.id; redraw(); }]);
    if ((mine || mgr) && !m.deleted) items.push(['Delete message', function () { if (!confirm('Delete this message? Everyone will see “This message was deleted”.')) return; call({ op: 'del', id: m.id }).then(function () { m.deleted = true; m.body = ''; m.files = []; redraw(); }).catch(fail); }]);
    pop(btn, items.map(function (x) { return '<button>' + esc(x[0]) + '</button>'; }).join(''), function (p) { p.querySelectorAll('button').forEach(function (b, i) { b.onclick = function () { closePop(); items[i][1](); }; }); });
  }
  function person(k) { var p = S.P[k]; if (!p) return;
    pop(S.el.querySelector('.tm-main'), '<div style="padding:10px;display:flex;gap:12px;align-items:center">' + av(k, 56) + '<div><b style="font-size:17px">' + esc(p.name) + '</b>' + (p.guest ? '<span class="tm-guestb">guest</span>' : '') + '<div style="color:var(--ink-3);font-size:13px">' + esc(p.note || (p.guest ? 'Guest' : 'AMA')) + '</div></div></div>' + (k !== S.me.key && !S.me.guest ? '<button data-dm>' + I.thread + ' Message</button>' : ''),
      function (pp) { var b = pp.querySelector('[data-dm]'); if (b) b.onclick = function () { closePop(); openDm([k]); }; }, true); }

  // ---------- popups
  function closePop() { var p = document.querySelector('.tm-pop'); if (p) p.remove(); document.removeEventListener('click', closePopOut, true); }
  function closePopOut(e) { var p = document.querySelector('.tm-pop'); if (p && !p.contains(e.target)) closePop(); }
  function pop(anchor, html, wire, center) {
    closePop(); var p = document.createElement('div'); p.className = 'tm-pop'; p.innerHTML = html; var host = root() || document.body; host.appendChild(p);
    var hr = host.getBoundingClientRect(), r = anchor.getBoundingClientRect();
    if (center) { p.style.left = Math.max(8, (hr.width - p.offsetWidth) / 2) + 'px'; p.style.top = '80px'; }
    else { var left = Math.min(r.left - hr.left, hr.width - p.offsetWidth - 8), top = r.bottom - hr.top + 4; if (top + p.offsetHeight > hr.height - 8) top = Math.max(8, r.top - hr.top - p.offsetHeight - 4);
      p.style.left = Math.max(8, left) + 'px'; p.style.top = top + 'px'; }
    if (wire) wire(p); setTimeout(function () { document.addEventListener('click', closePopOut, true); }, 0); return p;
  }
  function emoPop(anchor, pick) { pop(anchor, '<div class="tm-emo">' + MORE.map(function (e) { return '<button data-e="' + e + '">' + e + '</button>'; }).join('') + '</div>', function (p) { p.querySelectorAll('[data-e]').forEach(function (b) { b.onclick = function () { closePop(); pick(b.getAttribute('data-e')); }; }); }); }

  // ---------- the message box (Slack's composer): formatting, @mentions, emoji, files
  function composer(id, ph) {
    var c = curChan(), name = c ? (c.kind === 'dm' ? c.name : (c.kind === 'channel' ? '#' : '') + c.name) : '';
    return '<div class="tm-cp" data-comp="' + id + '"><div class="tm-box"><div class="tm-tb"><button data-f="*" title="Bold"><b>B</b></button><button data-f="_" title="Italic"><i>I</i></button><button data-f="~" title="Strikethrough"><s>S</s></button>' +
      '<button data-f="`" title="Code">&lt;/&gt;</button><button data-f="- " title="List">• List</button><button data-f="> " title="Quote">“</button></div><div class="tm-att" hidden></div>' +
      '<textarea class="tm-ta" rows="1" placeholder="' + esc(ph || ('Message ' + name)) + '"></textarea><div class="tm-bt"><button data-at title="Mention someone">' + I.at + '</button><button data-emo title="Emoji">' + I.smile + '</button><button data-clip title="Attach a file or photo">' + I.clip + '</button>' +
      (id === 'thread' ? '<label style="display:flex;gap:6px;align-items:center;font-size:13px;color:var(--ink-2);margin-left:6px"><input type="checkbox" data-also> Also send to the channel</label>' : '') +
      '<span class="sp"></span><button class="tm-snd" data-send title="Send (Enter)" disabled>' + I.send + '</button></div></div><div class="tm-hint"><span><b>Enter</b> to send, <b>Shift+Enter</b> for a new line</span><span></span></div><input type="file" multiple hidden></div>';
  }
  function autosize(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(240, ta.scrollHeight) + 'px'; }
  function wireComposer(box, id, opts) {
    if (!box) return; opts = opts || {};
    var ta = box.querySelector('textarea'), send = box.querySelector('[data-send]'), file = box.querySelector('input[type=file]'), att = box.querySelector('.tm-att');
    var key = id + ':' + (opts.key || S.ch), st = S.comp[key] = S.comp[key] || { files: [], men: {} };
    ta.value = S.draft[key] || ''; if (ta.value) autosize(ta);
    var ok = function () { send.disabled = !(ta.value.trim() || st.files.length); };
    var drawAtt = function () { att.hidden = !st.files.length; att.innerHTML = st.files.map(function (f, i) { return '<span>' + esc(f.name) + ' <small>' + size(f.size) + '</small><button data-rm="' + i + '">' + I.x + '</button></span>'; }).join('');
      att.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { st.files.splice(+b.getAttribute('data-rm'), 1); drawAtt(); ok(); }; }); ok(); };
    var addFiles = function (list) { Array.prototype.forEach.call(list, function (f) { if (f.size > 8 * 1048576) { toast(f.name + ' is over 8 MB.', true); return; }
      var rd = new FileReader(); rd.onload = function () { st.files.push({ name: f.name || 'pasted-image.png', mime: f.type || 'application/octet-stream', size: f.size, data: String(rd.result) }); drawAtt(); }; rd.readAsDataURL(f); }); };
    drawAtt();
    ta.oninput = function () { S.draft[key] = ta.value; autosize(ta); ok(); mentionAc(ta, st); };
    ta.onkeydown = function (e) {
      var ac = document.querySelector('.tm-pop[data-ac]');
      if (ac && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === 'Tab')) { e.preventDefault(); var bs = ac.querySelectorAll('button'), i = [].indexOf.call(bs, ac.querySelector('.sel'));
        if (e.key === 'Enter' || e.key === 'Tab') { if (bs[i]) bs[i].click(); return; } i = (i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs.forEach(function (b) { b.classList.remove('sel'); }); bs[i].classList.add('sel'); return; }
      if (e.key === 'Escape' && ac) { closePop(); return; }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !isPh()) { e.preventDefault(); go(); }
      if (e.key === 'ArrowUp' && !ta.value && id === 'main') { var last = S.msgs.slice().reverse().filter(function (m) { return m.by === S.me.key && !m.deleted && m.kind === 'msg'; })[0]; if (last) { e.preventDefault(); S.edit = last.id; drawMsgs(false); } }
      if ((e.metaKey || e.ctrlKey) && (e.key === 'b' || e.key === 'i')) { e.preventDefault(); wrap(ta, e.key === 'b' ? '*' : '_'); }
    };
    ta.onpaste = function (e) { var fs = e.clipboardData && e.clipboardData.files; if (fs && fs.length) { e.preventDefault(); addFiles(fs); } };
    box.ondragover = function (e) { e.preventDefault(); box.style.outline = '2px dashed var(--green)'; }; box.ondragleave = function () { box.style.outline = ''; };
    box.ondrop = function (e) { e.preventDefault(); box.style.outline = ''; if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); };
    box.querySelector('[data-clip]').onclick = function () { file.click(); }; file.onchange = function () { addFiles(file.files); file.value = ''; };
    box.querySelector('[data-emo]').onclick = function (e) { e.stopPropagation(); emoPop(e.currentTarget, function (em) { ins(ta, em); ta.oninput(); }); };
    box.querySelector('[data-at]').onclick = function () { ins(ta, (ta.value && !/\s$/.test(ta.value) ? ' ' : '') + '@'); ta.oninput(); };
    box.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { var f = b.getAttribute('data-f'); if (/ $/.test(f)) { var s0 = ta.selectionStart, ls = ta.value.lastIndexOf('\n', s0 - 1) + 1; ta.setRangeText(f, ls, ls, 'end'); } else wrap(ta, f); ta.focus(); ta.oninput(); }; });
    send.onclick = go;
    function go() {
      var raw = ta.value.trim(); if (!raw && !st.files.length) return;
      var body = raw; Object.keys(st.men).sort(function (a, b) { return b.length - a.length; }).forEach(function (n) { body = body.split('@' + n).join('<@' + st.men[n] + '>'); });
      var b = { op: 'post', ch: opts.ch || S.ch, body: body, files: st.files.slice() };
      if (id === 'thread') { b.parent = S.thread.id; var al = box.querySelector('[data-also]'); b.also = al && al.checked; }
      if (opts.task) b.task = opts.task;
      ta.value = ''; S.draft[key] = ''; st.files = []; st.men = {}; drawAtt(); autosize(ta);
      var temp = { id: -Date.now(), ch: b.ch, by: S.me.key, byName: S.me.name, body: body, at: new Date().toISOString(), rx: [], files: [], kind: 'msg', replies: 0 };
      if (id === 'main') { S.msgs.push(temp); drawMsgs(true); } else if (id === 'thread') { S.thread.replies.push(temp); drawPane(); } else if (opts.task && S.taskData) { S.taskData.comments.push(temp); drawPane(); }
      call(b).then(function (r) { var put = function (arr) { for (var i = 0; i < arr.length; i++) if (arr[i] === temp) { arr[i] = r.msg; return; } };
        if (id === 'main') { put(S.msgs); drawMsgs(true); } else if (id === 'thread') { put(S.thread.replies); var p = findMsg(S.thread.id); if (p) { p.replies = (p.replies || 0) + 1; p.replyAt = r.msg.at; if ((p.replyWho || []).indexOf(S.me.key) < 0) (p.replyWho = p.replyWho || []).push(S.me.key); } if (b.also) S.msgs.push(r.msg); redraw(); }
        else if (S.taskData) { put(S.taskData.comments); drawPane(); loadTasks(true); } })
        .catch(function (e) { fail(e); ta.value = raw; S.draft[key] = raw; ok();
          if (id === 'main') { S.msgs = S.msgs.filter(function (m) { return m !== temp; }); drawMsgs(false); } else if (id === 'thread') { S.thread.replies = S.thread.replies.filter(function (m) { return m !== temp; }); drawPane(); } });
    }
    if (!opts.nofocus && !('ontouchstart' in window)) setTimeout(function () { ta.focus(); }, 30);
  }
  function wrap(ta, m) { var a = ta.selectionStart, b = ta.selectionEnd, t = ta.value.slice(a, b) || (m === '`' ? 'code' : 'text'); ta.setRangeText(m + t + m, a, b, 'select'); ta.setSelectionRange(a + m.length, a + m.length + t.length); }
  function ins(ta, t) { var a = ta.selectionStart; ta.setRangeText(t, a, ta.selectionEnd, 'end'); ta.focus(); }
  function mentionAc(ta, st) {
    var a = ta.selectionStart, before = ta.value.slice(0, a), m = /(^|\s)@([\w' .-]{0,20})$/.exec(before);
    if (!m || /\s{2}/.test(m[2])) { var old = document.querySelector('.tm-pop[data-ac]'); if (old) closePop(); return; }
    var q = m[2].toLowerCase().trim(), mem = S.data ? S.data.members.map(function (x) { return x.key; }) : [];
    var list = S.people.filter(function (p) { return p.key !== S.me.key && (!q || p.name.toLowerCase().indexOf(q) === 0 || p.name.toLowerCase().indexOf(' ' + q) > -1); })
      .sort(function (x, y) { return (mem.indexOf(y.key) > -1) - (mem.indexOf(x.key) > -1) || x.name.localeCompare(y.name); }).slice(0, 8);
    var all = 'channel'.indexOf(q) === 0 && S.data && S.data.chan.kind !== 'dm';
    if (!list.length && !all) { closePop(); return; }
    var p = pop(ta, (all ? '<button data-key="@channel"><b>@channel</b><small style="opacity:.7">Tell everyone here</small></button>' : '') + list.map(function (x) { return '<button data-key="' + esc(x.key) + '">' + av(x.key, 22) + esc(x.name) + (x.guest ? ' <span class="tm-guestb">guest</span>' : '') + (mem.indexOf(x.key) < 0 ? ' <small style="opacity:.7">not in here</small>' : '') + '</button>'; }).join(''),
      function (pp) { pp.setAttribute('data-ac', '1'); var bs = pp.querySelectorAll('button'); if (bs[0]) bs[0].classList.add('sel');
        bs.forEach(function (b) { b.onmousedown = function (e) { e.preventDefault(); }; b.onclick = function () { var k = b.getAttribute('data-key'), start = a - m[2].length - 1, nmx = k === '@channel' ? 'channel' : nm(k);
          ta.setRangeText('@' + nmx + ' ', start, a, 'end'); if (k !== '@channel') st.men[nmx] = k; closePop(); ta.focus(); ta.oninput(); }; }); });
    p.setAttribute('data-ac', '1'); var hr = (root() || document.body).getBoundingClientRect(), tr = ta.getBoundingClientRect(); p.style.top = Math.max(8, tr.top - hr.top - p.offsetHeight - 4) + 'px';
  }

  // ---------- the right-hand pane: a thread, a task, pins, files, members
  function drawPane() {
    var host = S.el && S.el.querySelector('.tm-side-pane'); if (!host) return;
    if (S.thread) { var t = S.thread;
      host.innerHTML = '<div class="tm-pane"><div class="tm-hd"><h3>Thread <small>' + esc((curChan() || {}).name ? ((curChan().kind === 'channel' ? '#' : '') + curChan().name) : '') + '</small></h3><button class="tm-hb" data-close>' + (isPh() ? I.back : I.x) + '</button></div>' +
        '<div class="tm-ms" data-tms>' + msgHtml(t.parent, null, 'thread') + (t.replies.length ? '<div class="tm-day">' + t.replies.length + (t.replies.length === 1 ? ' reply' : ' replies') + '</div>' : '') + t.replies.map(function (m, i) { return msgHtml(m, t.replies[i - 1], 'thread'); }).join('') + '</div>' +
        (S.data && S.data.joined ? composer('thread', 'Reply…') : '') + '</div>';
      var tms = host.querySelector('[data-tms]'); wireMsgs(tms, 'thread'); tms.scrollTop = tms.scrollHeight; loadImgs(tms);
      wireComposer(host.querySelector('[data-comp="thread"]'), 'thread', { key: 't' + t.id });
      host.querySelector('[data-close]').onclick = function () { S.thread = null; drawPane(); }; return; }
    if (S.task) return drawTaskPane(host);
    if (S.pane) return drawListPane(host);
    host.innerHTML = '';
  }
  function loadThread(id, quiet) {
    call({ op: 'thread', id: id }).then(function (r) { if (quiet && S.thread && S.thread.id === id && S.thread.replies.length === r.replies.length && JSON.stringify(S.thread.parent.rx) === JSON.stringify(r.parent.rx)) return;
      if (quiet && !S.thread) return; S.task = null; S.pane = null; S.thread = { id: id, parent: r.parent, replies: r.replies }; drawPane(); }).catch(function (e) { if (!quiet) fail(e); });
  }
  function listPane(kind) { S.thread = null; S.task = null; S.pane = { kind: kind, items: null }; drawPane();
    call({ op: kind, ch: S.ch }).then(function (r) { if (!S.pane || S.pane.kind !== kind) return; S.pane.items = r.list; drawPane(); }).catch(fail); }
  function drawListPane(host) {
    var p = S.pane, title = p.kind === 'pins' ? 'Pinned' : 'Files', body;
    if (!p.items) body = '<div class="tm-empty">Loading…</div>';
    else if (!p.items.length) body = '<div class="tm-empty">' + (p.kind === 'pins' ? 'Nothing pinned yet. Use the … on a message to pin it here for everyone.' : 'No files yet. Drop a file or photo in the message box.') + '</div>';
    else if (p.kind === 'pins') body = '<div class="tm-ms">' + p.items.map(function (m) { return msgHtml(m, null, 'thread'); }).join('') + '</div>';
    else body = '<div class="tm-list">' + p.items.map(function (f) { return '<button class="tm-fc" style="width:100%;max-width:none;margin-bottom:6px" data-file="' + f.id + '">' + I.file + '<span>' + esc(f.name) + '<small>' + size(f.size) + ' · ' + esc(first(f.by_member)) + ' · ' + esc(dayLabel(f.at)) + '</small></span></button>'; }).join('') + '</div>';
    host.innerHTML = '<div class="tm-pane"><div class="tm-hd"><h3>' + title + '</h3><button class="tm-hb" data-close>' + (isPh() ? I.back : I.x) + '</button></div>' + body + '</div>';
    host.querySelector('[data-close]').onclick = function () { S.pane = null; drawPane(); };
    host.querySelectorAll('[data-file]').forEach(function (b) { b.onclick = function () { getFile(b.getAttribute('data-file'), true); }; });
    if (p.kind === 'pins' && p.items) { S.list = { items: p.items }; var ms = host.querySelector('.tm-ms'); if (ms) { wireMsgs(ms, 'thread'); loadImgs(ms); } }
  }

  // files and photos
  function getFile(id, save) {
    if (S.files[id]) return Promise.resolve(S.files[id]).then(function (f) { if (save) dl(f); return f; });
    var pr = call({ op: 'file', id: id }).then(function (r) { var mt = /^(image\/(png|jpeg|gif|webp)|application\/pdf)$/.test(r.mime) ? r.mime : 'application/octet-stream'; var f = { name: r.name, mime: mt, url: 'data:' + mt + ';base64,' + String(r.data || '').replace(/[^A-Za-z0-9+\/=]/g, '') }; S.files[id] = f; if (save) dl(f); return f; });
    S.files[id] = pr; return pr.catch(function (e) { delete S.files[id]; fail(e); });
  }
  function dl(f) { if (/^image\/(png|jpeg|gif|webp)$/.test(f.mime)) { var lb = document.createElement('div'); lb.className = 'tm-lb'; var im0 = document.createElement('img'); im0.alt = ''; im0.src = f.url; lb.appendChild(im0); /* 22 Dec 2026: never built as HTML */ lb.onclick = function () { lb.remove(); }; document.body.appendChild(lb); return; }
    var a = document.createElement('a'); a.href = f.url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }
  function loadImgs(box) { box.querySelectorAll('img[data-img]').forEach(function (im) { var id = im.getAttribute('data-img'); im.onclick = function () { getFile(id, true); };
    getFile(id).then(function (f) { if (f && f.url) im.src = f.url; }); }); }

  // ---------- projects: tasks
  function loadTasks(quiet) { var ch = S.ch; call({ op: 'tasks', ch: ch }).then(function (r) { if (S.ch !== ch) return; var same = JSON.stringify(r.tasks) === JSON.stringify(S.tasks); S.tasks = r.tasks; S.tasksFor = ch; if (!(quiet && same) && S.taskTab === 'tasks') drawTasks(); }).catch(function (e) { if (!quiet) fail(e); }); }
  function drawTasks() {
    var box = S.el.querySelector('.tm-tasks'); if (!box) return; var c = S.data.chan, ts = S.tasksFor === S.ch ? S.tasks : null;
    if (!ts) { box.innerHTML = '<div class="tm-empty">Loading tasks…</div>'; return; }
    var done = ts.filter(function (t) { return t.status === 'done'; }).length, n = ts.length, due = dueLabel(c.due), stuck = ts.filter(function (t) { return t.status === 'blocked'; }).length, late = ts.filter(function (t) { return t.status !== 'done' && t.due && dueLabel(t.due).late; }).length;
    var prog = '<div class="tm-prog"><div><b>' + (n ? Math.round(100 * done / n) : 0) + '%</b> <small>' + done + ' of ' + n + ' done</small></div><div class="tm-bar"><i style="width:' + (n ? 100 * done / n : 0) + '%"></i></div>' +
      (due ? '<div><b style="font-size:16px">' + (due.days > 1 ? due.days + ' days' : due.txt) + '</b> <small>' + (due.days > 1 ? 'to go (' + new Date(c.due + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }) + ')' : '') + '</small></div>' : (S.data.joined ? '<button class="tm-hb" data-setdue>' + I.edit + ' Set the big day</button>' : '')) +
      (late ? '<span class="tm-pill blocked">' + late + ' overdue</span>' : '') + (stuck ? '<span class="tm-pill blocked">' + stuck + ' stuck</span>' : '') +
      '<span style="display:flex;gap:4px;margin-left:auto"><button class="tm-hb' + (S.taskMode === 'list' ? '" style="background:var(--panel-2)' : '') + '" data-mode="list">' + I.list + '<span class="lb"> List</span></button><button class="tm-hb' + (S.taskMode === 'board' ? '" style="background:var(--panel-2)' : '') + '" data-mode="board">' + I.board + '<span class="lb"> Board</span></button></span></div>';
    var sections = []; ts.forEach(function (t) { if (sections.indexOf(t.section) < 0) sections.push(t.section); }); if (!sections.length) sections = [''];
    var owner = function (t) { return t.owner ? av(t.owner, 24) : '<span class="tm-av" style="width:24px;height:24px;background:var(--line);color:var(--ink-3);font-size:11px" title="No owner">?</span>'; };
    var dueH = function (t) { var d = dueLabel(t.due); return d ? '<span class="tm-due' + (t.status !== 'done' && d.late ? ' late' : t.status !== 'done' && d.soon ? ' soon' : '') + '">' + esc(d.txt) + '</span>' : '<span class="tm-due"></span>'; };
    var row = function (t) { var sub = t.subs.length ? ' <small>' + t.subs.filter(function (x) { return x.done; }).length + '/' + t.subs.length + '</small>' : '';
      return '<div class="tm-t' + (t.status === 'done' ? ' dn' : '') + '" data-t="' + t.id + '"><button class="tm-ck' + (t.status === 'done' ? ' on' : '') + '" data-ck title="' + (t.status === 'done' ? 'Not done' : 'Mark done') + '">' + (t.status === 'done' ? ic('<path d="M6 12.5l4 4 8-9"/>', 13) : '') + '</button>' +
        '<div class="tt">' + esc(t.title) + sub + (t.comments ? ' <small>' + I.thread.replace('width="17" height="17"', 'width="12" height="12"') + t.comments + '</small>' : '') + '</div><span class="pr">' + (t.priority ? '<span class="tm-pill ' + t.priority + '">' + PRI[t.priority] + '</span>' : '') + (t.status !== 'todo' && t.status !== 'done' ? ' <span class="tm-pill ' + t.status + '">' + ST[t.status] + '</span>' : '') + '</span>' + dueH(t) + '<span class="ow">' + owner(t) + '</span></div>'; };
    var main;
    if (S.taskMode === 'board') main = '<div class="tm-bd">' + ['todo', 'doing', 'blocked', 'done'].map(function (st) { var l = ts.filter(function (t) { return t.status === st; });
      return '<div class="tm-col" data-col="' + st + '"><h4><span class="tm-pill ' + st + '">' + ST[st] + '</span><small>' + l.length + '</small></h4>' + l.map(function (t) { return '<div class="tm-card" draggable="true" data-t="' + t.id + '"><div class="tt">' + esc(t.title) + '</div><div class="mt">' + owner(t) + dueH(t) + (t.priority ? '<span class="tm-pill ' + t.priority + '">' + PRI[t.priority] + '</span>' : '') + (t.section ? '<small style="color:var(--ink-3)">' + esc(t.section) + '</small>' : '') + '</div></div>'; }).join('') +
        (st === 'todo' && S.data.joined ? '<button class="tm-hb" style="width:100%;justify-content:center" data-addcard>' + I.plus + ' Add a task</button>' : '') + '</div>'; }).join('') + '</div>';
    else main = '<div class="tm-tk">' + (n ? '' : '<div class="tm-empty" style="padding:24px">No tasks yet. Add the first one below: what needs doing, who owns it and by when.</div>') +
      sections.map(function (sec) { var l = ts.filter(function (t) { return t.section === sec; }); if (!l.length && n) return '';
        return '<div class="tm-ts"><h4>' + esc(sec || (sections.length > 1 ? 'Other' : 'Tasks')) + ' <small>' + l.filter(function (t) { return t.status === 'done'; }).length + '/' + l.length + '</small></h4><div>' + l.map(row).join('') + '</div></div>'; }).join('') +
      (S.data.joined ? '<div class="tm-add"><input class="tm-in" data-new placeholder="Add a task and press Enter (e.g. Book the venue)"><input class="tm-in" data-newsec placeholder="Section (optional)" list="tmSecs" style="max-width:200px"><datalist id="tmSecs">' + sections.filter(Boolean).map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></div>' : '') + '</div>';
    box.innerHTML = prog + main;
    box.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { S.taskMode = b.getAttribute('data-mode'); drawTasks(); }; });
    var sd = box.querySelector('[data-setdue]'); if (sd) sd.onclick = settingsModal;
    box.querySelectorAll('[data-t]').forEach(function (r) { var id = +r.getAttribute('data-t'); r.onclick = function (e) { if (e.target.closest('[data-ck]')) return; openTask(id); };
      var ck = r.querySelector('[data-ck]'); if (ck) ck.onclick = function () { var t = ts.filter(function (x) { return x.id === id; })[0]; setTask(t, { status: t.status === 'done' ? 'todo' : 'done' }); };
      if (r.classList.contains('tm-card')) { r.ondragstart = function (e) { S.taskDrag = id; e.dataTransfer.setData('text/plain', String(id)); }; r.ondragend = function () { S.taskDrag = null; }; } });
    box.querySelectorAll('[data-col]').forEach(function (col) { col.ondragover = function (e) { e.preventDefault(); col.classList.add('over'); }; col.ondragleave = function () { col.classList.remove('over'); };
      col.ondrop = function (e) { e.preventDefault(); col.classList.remove('over'); var id = +e.dataTransfer.getData('text/plain'), t = ts.filter(function (x) { return x.id === id; })[0]; if (t) setTask(t, { status: col.getAttribute('data-col') }); }; });
    var nw = box.querySelector('[data-new]'), ns = box.querySelector('[data-newsec]');
    if (nw) nw.onkeydown = function (e) { if (e.key !== 'Enter' || !nw.value.trim()) return; var title = nw.value.trim(); nw.value = '';
      call({ op: 'taskadd', ch: S.ch, title: title, section: ns ? ns.value.trim() : '' }).then(function (r) { loadTasks(); openTask(r.id); }).catch(fail); };
    var ac = box.querySelector('[data-addcard]'); if (ac) ac.onclick = function () { var t = prompt('What needs doing?'); if (t && t.trim()) call({ op: 'taskadd', ch: S.ch, title: t.trim() }).then(function (r) { loadTasks(); openTask(r.id); }).catch(fail); };
  }
  function setTask(t, f) { Object.keys(f).forEach(function (k) { t[k] = f[k]; }); if (S.taskTab === 'tasks' && S.view === 'chan') drawTasks(); if (S.view === 'mytasks') drawOther(); if (S.task === t.id) drawPane();
    return call({ op: 'taskupd', id: t.id, f: f }).then(function () { if (f.status === 'done') toast('Done. Nice work.'); if (S.view === 'chan') loadTasks(true); boot(true); }).catch(function (e) { fail(e); if (S.view === 'chan') loadTasks(); }); }
  function openTask(id) { S.thread = null; S.pane = null; S.task = id; S.taskData = null; drawPane();
    call({ op: 'task', id: id }).then(function (r) { if (S.task !== id) return; S.taskData = r; drawPane(); }).catch(function (e) { S.task = null; drawPane(); fail(e); }); }
  function drawTaskPane(host) {
    var d = S.taskData; if (!d) { host.innerHTML = '<div class="tm-pane"><div class="tm-empty">Loading…</div></div>'; return; }
    var t = d.task, mem = (S.data && S.data.chan.id === t.ch ? S.data.members.map(function (x) { return x.key; }) : S.people.map(function (p) { return p.key; })), can = !S.data || S.data.joined || S.view === 'mytasks';
    var secs = []; (S.tasks || []).forEach(function (x) { if (x.section && secs.indexOf(x.section) < 0) secs.push(x.section); });
    var opt = function (o, v) { return Object.keys(o).map(function (k) { return '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + o[k] + '</option>'; }).join(''); };
    host.innerHTML = '<div class="tm-pane"><div class="tm-hd"><h3>Task</h3><button class="tm-hb" data-arch title="Archive the task">Archive</button><button class="tm-hb" data-close>' + (isPh() ? I.back : I.x) + '</button></div><div class="tm-f">' +
      '<div style="display:flex;gap:10px;align-items:flex-start"><button class="tm-ck' + (t.status === 'done' ? ' on' : '') + '" style="margin-top:9px" data-ck>' + (t.status === 'done' ? ic('<path d="M6 12.5l4 4 8-9"/>', 13) : '') + '</button><textarea class="tm-in" data-k="title" rows="1" style="font-size:17px;font-weight:700;resize:none">' + esc(t.title) + '</textarea></div>' +
      '<div class="two"><label>Owner<select class="tm-in" data-k="owner"><option value="">No owner</option>' + mem.map(function (k) { return '<option value="' + esc(k) + '"' + (k === t.owner ? ' selected' : '') + '>' + esc(nm(k)) + '</option>'; }).join('') + '</select></label>' +
      '<label>Status<select class="tm-in" data-k="status">' + opt(ST, t.status) + '</select></label></div>' +
      (t.fam ? '<div style="font-size:13px"><b>About:</b> <a href="#/family?fam=' + encodeURIComponent(t.fam.key) + '">' + esc(t.fam.name || 'the family') + '</a></div>' : '') + // 22 Dec 2026: a task added from a family card
      '<div data-dep style="font-size:13px;color:var(--ink-2)"></div>' + // 22 Dec 2026 (Tate): their next Deputy shift, and the task on it
      '<div class="two"><label>Due<input type="date" class="tm-in" data-k="due" value="' + esc(t.due) + '"></label><label>Priority<select class="tm-in" data-k="priority">' + opt(PRI, t.priority) + '</select></label></div>' +
      '<label>Section<input class="tm-in" data-k="section" value="' + esc(t.section) + '" list="tmSecs2" placeholder="e.g. Venue, Invitations, Food"><datalist id="tmSecs2">' + secs.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></label>' +
      '<label>Notes<textarea class="tm-in" data-k="notes" rows="3" placeholder="Details, links, what done looks like">' + esc(t.notes) + '</textarea></label>' +
      '<div><div style="font-size:13px;font-weight:600;color:var(--ink-2);margin-bottom:4px">Checklist ' + (t.subs.length ? t.subs.filter(function (x) { return x.done; }).length + '/' + t.subs.length : '') + '</div>' +
      t.subs.map(function (x) { return '<div class="tm-sub' + (x.done ? ' dn' : '') + '"><input type="checkbox" data-sub="' + x.id + '"' + (x.done ? ' checked' : '') + '><span style="flex:1">' + esc(x.title) + '</span><button data-subx="' + x.id + '" title="Remove">' + I.x + '</button></div>'; }).join('') +
      '<input class="tm-in" data-subadd placeholder="Add a step and press Enter" style="margin-top:4px"></div>' +
      '<div style="font-size:12.5px;color:var(--ink-3)">Added by ' + esc(first(t.created_by)) + ' ' + esc(ago(t.created_at)) + (t.done_at ? ' · Done by ' + esc(t.done_by) + ' ' + esc(ago(t.done_at)) : '') + '</div>' +
      '<div style="font-size:13px;font-weight:600;color:var(--ink-2)">Comments</div><div class="tm-ms" data-tcm style="padding:0;flex:none;overflow:visible">' + (d.comments.length ? d.comments.map(function (m, i) { return msgHtml(m, d.comments[i - 1], 'thread'); }).join('') : '<div style="color:var(--ink-3);font-size:13px">No comments yet.</div>') + '</div></div>' +
      (can ? composer('task', 'Comment on this task…') : '') + '</div>';
    var upd = function (k, v) { var f = {}; f[k] = v; var tt = (S.tasks || []).filter(function (x) { return x.id === t.id; })[0] || t; t[k] = v; setTask(tt, f); };
    host.querySelectorAll('[data-k]').forEach(function (el) { var k = el.getAttribute('data-k'); if (el.tagName === 'TEXTAREA' && k === 'title') autosize(el);
      el.onchange = function () { if (k === 'title' && !el.value.trim()) { el.value = t.title; return; } if (String(t[k] || '') !== el.value) upd(k, el.value); }; if (!can) el.disabled = true; });
    host.querySelector('[data-ck]').onclick = function () { upd('status', t.status === 'done' ? 'todo' : 'done'); };
    host.querySelector('[data-close]').onclick = function () { S.task = null; S.taskData = null; drawPane(); };
    host.querySelector('[data-arch]').onclick = function () { call({ op: 'taskarchive', id: t.id }).then(function () { S.task = null; drawPane(); loadTasks(); // 17 Dec 2026: at once, with Undo
      if (window.AMAOS_TOAST) window.AMAOS_TOAST('Task archived.', function () { call({ op: 'taskarchive', id: t.id, undo: true }).then(function () { loadTasks(); }).catch(fail); }); else toast('Task archived.'); }).catch(fail); };
    var sa = host.querySelector('[data-subadd]'); sa.onkeydown = function (e) { if (e.key === 'Enter' && sa.value.trim()) { var v = sa.value.trim(); sa.value = ''; call({ op: 'sub', task: t.id, add: v }).then(function () { openTask(t.id); loadTasks(true); }).catch(fail); } };
    host.querySelectorAll('[data-sub]').forEach(function (cb) { cb.onchange = function () { call({ op: 'sub', task: t.id, toggle: +cb.getAttribute('data-sub') }).then(function () { openTask(t.id); loadTasks(true); }).catch(fail); }; });
    host.querySelectorAll('[data-subx]').forEach(function (b) { b.onclick = function () { call({ op: 'sub', task: t.id, drop: +b.getAttribute('data-subx') }).then(function () { openTask(t.id); loadTasks(true); }).catch(fail); }; });
    depBox(host.querySelector('[data-dep]'), t, can);
    var tcm = host.querySelector('[data-tcm]'); wireMsgs(tcm, 'thread'); loadImgs(tcm);
    wireComposer(host.querySelector('[data-comp="task"]'), 'task', { key: 'k' + t.id, task: t.id, ch: t.ch, nofocus: true });
  }

  /* 22 Dec 2026 (Tate: "it shows when their next shift is from deputy and then also when that happens it adds the task to their shift on deputy"):
     the owner's next shift, and a tick to put the task on it. AMA OS adds it to that shift's note in Deputy from 3 hours before it starts. */
  function depBox(el, t, can) {
    if (!el) return; var dep = t.dep || {}, o = t.owner || '';
    // 22 Dec 2026: for all staff (Mark's OK, via Tate)
    if (!o || o.indexOf('s:') !== 0) { el.innerHTML = ''; return; }
    var who = first(o);
    var draw = function (shift, err) {
      var done = !!dep.at, on = !!dep.on;
      el.innerHTML = '<div style="border:1px solid var(--line,#e5e5e5);border-radius:10px;padding:10px 12px">' +
        '<div><b>' + esc(who) + '\u2019s next shift:</b> ' + (shift ? esc(shift) : err ? '<span style="color:#b42318">' + esc(err) + '</span>' : 'None in Deputy in the next 2 weeks') + '</div>' +
        (done ? '<div style="margin-top:6px">Added to their shift in Deputy' + (dep.shift ? ' (' + esc(dep.shift) + ')' : '') + ' ' + esc(ago(dep.at)) + '.</div>'
          : '<label style="display:flex;gap:8px;align-items:center;margin-top:6px;font-weight:400"><input type="checkbox" data-depon' + (on ? ' checked' : '') + (can ? '' : ' disabled') + '> Add this task to their next shift in Deputy</label>' +
            (on ? '<div style="color:var(--ink-3);margin-top:4px">It goes on the shift\u2019s note in Deputy 3 hours before the shift starts, so ' + esc(who) + ' sees it on that shift.' + (dep.err ? ' <span style="color:#b42318">' + esc(dep.err) + '</span>' : '') + '</div>' : '')) + '</div>';
      var cb = el.querySelector('[data-depon]'); if (cb) cb.onchange = function () { dep.on = cb.checked; t.dep = dep; call({ op: 'taskupd', id: t.id, f: { dep: cb.checked } }).then(function () { draw(shift, err); loadTasks(true); }).catch(fail); };
    };
    el.innerHTML = '<div style="color:var(--ink-3)">Checking ' + esc(who) + '\u2019s next shift in Deputy\u2026</div>';
    call({ op: 'nextshift', member: o }).then(function (r) { if (!el.isConnected) return; draw(r && r.shift, r && !r.ok ? r.error : ''); }).catch(function (e) { draw(null, String(e && e.message || e)); });
  }

  // ---------- other views: Activity, My tasks, Saved, Search
  function goView(v) { S.view = v; S.ch = null; S.thread = null; S.task = null; S.pane = null; S.list = null; drawSide(); drawMain();
    if (v === 'activity') call({ op: 'activity' }).then(function (r) { S.list = { kind: v, items: r.list, seenAt: r.seenAt }; drawOther(); boot(true); }).catch(fail);
    if (v === 'saved') call({ op: 'saved' }).then(function (r) { S.list = { kind: v, items: r.list }; drawOther(); }).catch(fail);
    if (v === 'mytasks') call({ op: 'mytasks' }).then(function (r) { S.list = { kind: v, tasks: r.list }; drawOther(); }).catch(fail); }
  function chanName(id) { var c = S.chans.filter(function (x) { return x.id === id; })[0]; return c ? (c.kind === 'channel' ? '#' : '') + c.name : ''; }
  function drawOther() {
    var m = S.el.querySelector('.tm-main'); if (!m || S.view === 'list') return; var v = S.view, L = S.list, title = { activity: 'Activity', saved: 'Saved', mytasks: 'My tasks', search: 'Search' }[v];
    var head = '<div class="tm-hd">' + burger() + '<h2>' + title + '</h2>' + (v === 'search' ? '<input class="tm-in" data-q placeholder="Search messages, files and tasks" style="flex:1" value="' + esc(S.q) + '">' : '') + '</div>';
    var body;
    if (v === 'search' && !S.q) body = '<div class="tm-empty">Type at least two letters. Searches every conversation you’re in.</div>';
    else if (!L) body = '<div class="tm-empty">Loading…</div>';
    else if (v === 'mytasks') {
      body = !L.tasks.length ? '<div class="tm-empty">Nothing on your plate. Tasks given to you in any project show here.</div>' : '<div class="tm-tk">' + ['blocked', 'doing', 'todo', 'done'].map(function (st) { var l = L.tasks.filter(function (t) { return t.status === st; }); if (!l.length) return '';
        return '<div class="tm-ts"><h4><span class="tm-pill ' + st + '">' + ST[st] + '</span> <small>' + l.length + '</small></h4><div>' + l.map(function (t) { var d = dueLabel(t.due);
          return '<div class="tm-t' + (t.status === 'done' ? ' dn' : '') + '" data-mt="' + t.id + '" data-ch="' + t.channel_id + '"><button class="tm-ck' + (t.status === 'done' ? ' on' : '') + '" data-ck>' + (t.status === 'done' ? ic('<path d="M6 12.5l4 4 8-9"/>', 13) : '') + '</button><div class="tt">' + esc(t.title) + ' <small>' + esc((t.kind === 'channel' ? '#' : '') + t.chan) + (t.section ? ' · ' + esc(t.section) : '') + '</small></div><span class="pr">' + (t.priority ? '<span class="tm-pill ' + t.priority + '">' + PRI[t.priority] + '</span>' : '') + '</span>' +
            (d ? '<span class="tm-due' + (t.status !== 'done' && d.late ? ' late' : t.status !== 'done' && d.soon ? ' soon' : '') + '">' + esc(d.txt) + '</span>' : '<span></span>') + '<span class="ow"></span></div>'; }).join('') + '</div></div>'; }).join('') + '</div>';
    } else {
      var items = L.items || [];
      var extra = v === 'search' ? ((L.tasks || []).map(function (t) { return '<div class="tm-row" data-tk="' + t.id + '" data-ch="' + t.channel_id + '">' + I.tasks + '<div><b>' + esc(t.title) + '</b><br><small>Task · ' + esc(chanName(t.channel_id)) + ' · ' + ST[t.status] + '</small></div></div>'; }).join('') +
        (L.files || []).map(function (f) { return '<div class="tm-row" data-file="' + f.id + '">' + I.file + '<div><b>' + esc(f.name) + '</b><br><small>File · ' + esc(chanName(f.channel_id)) + ' · ' + size(f.size) + '</small></div></div>'; }).join('')) : '';
      body = !items.length && !extra ? '<div class="tm-empty">' + (v === 'activity' ? 'No mentions or replies yet. When someone @mentions you, replies in your thread or comments on your task, it shows here.' : v === 'saved' ? 'Nothing saved. Use the bookmark on any message to keep it here.' : 'Nothing found for “' + esc(S.q) + '”.') + '</div>'
        : '<div class="tm-list">' + extra + items.map(function (x) { var isNew = v === 'activity' && L.seenAt && new Date(x.at) > new Date(L.seenAt);
          return '<div class="tm-row"' + (isNew ? ' style="border-color:#e0533d"' : '') + '><div style="flex:1;min-width:0"><small>' + esc(chanName(x.ch) || 'Direct message') + (x.parent ? ' · thread' : x.task ? ' · task comment' : '') + ' · ' + esc(ago(x.at)) + '</small>' +
            '<div class="tm-m" data-id="' + x.id + '" style="padding:4px 0">' + msgHtml(x, null, 'list').replace(/^<div class="tm-m[^"]*" data-id="\d+">/, '').replace(/<\/div>$/, '') + '</div></div></div>'; }).join('') + '</div>';
    }
    m.innerHTML = head + body; wireBurger(m);
    var q = m.querySelector('[data-q]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); var tm; q.oninput = function () { S.q = q.value; clearTimeout(tm); tm = setTimeout(function () { if (S.q.trim().length < 2) { S.list = null; drawOther(); return; } search(); }, 300); }; }
    if (L && L.items) { var lst = m.querySelector('.tm-list'); if (lst) { wireMsgs(lst, 'list'); loadImgs(lst); } }
    m.querySelectorAll('[data-tk]').forEach(function (r) { r.onclick = function () { goChan(r.getAttribute('data-ch'), { task: +r.getAttribute('data-tk') }); }; });
    m.querySelectorAll('.tm-row[data-file]').forEach(function (r) { r.onclick = function () { getFile(r.getAttribute('data-file'), true); }; });
    m.querySelectorAll('[data-mt]').forEach(function (r) { var id = +r.getAttribute('data-mt'), t = L.tasks.filter(function (x) { return x.id === id; })[0];
      r.onclick = function (e) { if (e.target.closest('[data-ck]')) { setTask(t, { status: t.status === 'done' ? 'todo' : 'done' }); return; } goChan(r.getAttribute('data-ch'), { task: id }); }; });
    var mm = S.el.querySelector('.tm-main'); if (mm && !mm.querySelector('.tm-side-pane')) { /* other views have no right pane */ }
  }
  function search() { var q = S.q.trim(); call({ op: 'search', q: q }).then(function (r) { if (S.view !== 'search' || S.q.trim() !== q) return; S.list = { kind: 'search', items: r.list, files: r.files, tasks: r.tasks }; drawOther(); }).catch(fail); }

  // ---------- modals: new channel or project, new message, members, settings, browse, guests
  function modal(title, body, foot, wire) {
    var old = document.querySelector('.tm-mod'); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'tm-mod'; d.innerHTML = '<div class="tm-mb" role="dialog" aria-label="' + esc(title) + '"><header><h3>' + esc(title) + '</h3><button data-x>' + I.x + '</button></header><div class="bd2">' + body + '</div>' + (foot ? '<footer>' + foot + '</footer>' : '') + '</div>';
    document.body.appendChild(d); var close = function () { d.remove(); }; d.querySelector('[data-x]').onclick = close; d.onclick = function (e) { if (e.target === d) close(); };
    if (wire) wire(d, close); var f = d.querySelector('input,textarea'); if (f) f.focus(); return d;
  }
  function picker(sel, opts) { // pick people (staff and guests)
    opts = opts || {}; var q = '';
    var draw = function (box) { var list = S.people.filter(function (p) { return p.key !== S.me.key && (opts.exclude || []).indexOf(p.key) < 0 && (!q || p.name.toLowerCase().indexOf(q) > -1) && (opts.guests !== false || !p.guest); });
      box.querySelector('.tm-chips').innerHTML = sel.map(function (k) { return '<span>' + esc(nm(k)) + '<button data-un="' + esc(k) + '">' + I.x + '</button></span>'; }).join('');
      box.querySelector('.tm-pk').innerHTML = list.map(function (p) { return '<button class="' + (sel.indexOf(p.key) > -1 ? 'on' : '') + '" data-pk="' + esc(p.key) + '">' + av(p.key, 28) + '<span style="flex:1">' + esc(p.name) + (p.guest ? ' <span class="tm-guestb">guest</span>' : '') + (p.note ? '<br><small>' + esc(p.note) + '</small>' : '') + '</span>' + (sel.indexOf(p.key) > -1 ? '✓' : '') + '</button>'; }).join('') || '<div class="tm-empty" style="padding:14px">No one found.</div>';
      box.querySelectorAll('[data-pk]').forEach(function (b) { b.onclick = function () { var k = b.getAttribute('data-pk'), i = sel.indexOf(k); if (i > -1) sel.splice(i, 1); else sel.push(k); draw(box); }; });
      box.querySelectorAll('[data-un]').forEach(function (b) { b.onclick = function () { sel.splice(sel.indexOf(b.getAttribute('data-un')), 1); draw(box); }; }); };
    return { html: '<div class="tm-chips"></div><input class="tm-in" data-pq placeholder="Type a name"><div class="tm-pk"></div>', wire: function (box) { box.querySelector('[data-pq]').oninput = function (e) { q = e.target.value.toLowerCase().trim(); draw(box); }; draw(box); } };
  }
  function createModal(kind) {
    var sel = [], pk = picker(sel), proj = kind === 'project';
    modal(proj ? 'New project' : 'New channel', '<label>Name<input class="tm-in" data-n placeholder="' + (proj ? 'e.g. 45 year anniversary' : 'e.g. front-desk') + '" maxlength="80"></label>' +
      '<label>What is it for?<textarea class="tm-in" data-a rows="2" placeholder="' + (proj ? 'The goal, and what done looks like' : 'A line so people know what goes here') + '"></textarea></label>' +
      (proj ? '<label>The big day (optional)<input type="date" class="tm-in" data-d></label>' : '') +
      '<label class="tm-tog"><input type="checkbox" data-p' + (proj ? ' checked' : '') + '> Private: only the people you add can see it</label><label>People<div style="display:grid;gap:6px">' + pk.html + '</div></label>',
      '<button class="tm-btn sec" data-c>Cancel</button><button class="tm-btn" data-ok>Create</button>', function (d, close) { pk.wire(d); d.querySelector('[data-c]').onclick = close;
        d.querySelector('[data-ok]').onclick = function () { var n = d.querySelector('[data-n]').value.trim(); if (!n) return toast('Give it a name.', true);
          call({ op: 'create', kind: kind, name: n, about: d.querySelector('[data-a]').value, private: d.querySelector('[data-p]').checked, due: proj ? d.querySelector('[data-d]').value : '', members: sel })
            .then(function (r) { close(); return boot().then(function () { drawSide(); S.taskTabFor = S.taskTabFor || {}; if (proj) S.taskTabFor[r.id] = 'tasks'; goChan(r.id); }); }).catch(fail); }; });
  }
  function dmModal() { var sel = [], pk = picker(sel);
    modal('New message', '<p style="margin:0;color:var(--ink-2)">Pick one person, or a few for a group message.</p>' + pk.html, '<button class="tm-btn sec" data-c>Cancel</button><button class="tm-btn" data-ok>Start</button>',
      function (d, close) { pk.wire(d); d.querySelector('[data-c]').onclick = close; d.querySelector('[data-ok]').onclick = function () { if (!sel.length) return toast('Pick someone.', true); close(); openDm(sel); }; }); }
  function openDm(keys) { call({ op: 'dm', members: keys }).then(function (r) { return boot().then(function () { drawSide(); goChan(r.id); }); }).catch(fail); }
  function membersModal() {
    var d0 = S.data, mgr = S.me.mgmt || d0.role === 'owner', ex = d0.members.map(function (m) { return m.key; }), sel = [], pk = picker(sel, { exclude: ex });
    var list = d0.members.slice().sort(function (a, b) { return (b.role === 'owner') - (a.role === 'owner') || nm(a.key).localeCompare(nm(b.key)); }).map(function (m) { var p = S.P[m.key] || {};
      return '<div class="tm-mem">' + av(m.key, 32) + '<div><b>' + esc(nm(m.key)) + '</b>' + (p.guest ? ' <span class="tm-guestb">guest</span>' : '') + '<small>' + (m.role === 'owner' ? 'Owner' : 'Member') + (p.note ? ' · ' + esc(p.note) : '') + '</small></div>' +
        (mgr && m.key !== S.me.key ? '<button class="tm-hb" data-role="' + esc(m.key) + '">' + (m.role === 'owner' ? 'Make member' : 'Make owner') + '</button><button class="tm-hb" data-rm="' + esc(m.key) + '">Remove</button>' : '') + '</div>'; }).join('');
    modal('People in ' + (d0.chan.kind === 'channel' ? '#' : '') + d0.chan.name + ' (' + d0.members.length + ')', list + (d0.joined && !S.me.guest ? '<h4 style="margin:10px 0 0">Add people</h4>' + pk.html + (S.me.mgmt ? '<button class="tm-hb" data-newg style="justify-self:start">' + I.plus + ' Someone who isn’t staff (a guest)</button>' : '') : ''),
      d0.joined && !S.me.guest ? '<button class="tm-btn sec" data-c>Close</button><button class="tm-btn" data-ok>Add</button>' : '', function (d, close) {
        if (d.querySelector('[data-pq]')) pk.wire(d); var c = d.querySelector('[data-c]'); if (c) c.onclick = close;
        var ok = d.querySelector('[data-ok]'); if (ok) ok.onclick = function () { if (!sel.length) return close(); call({ op: 'add', ch: S.ch, members: sel }).then(function () { close(); toast('Added.'); refreshAfter(); }).catch(fail); };
        d.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { if (!confirm('Remove ' + nm(b.getAttribute('data-rm')) + ' from here?')) return; call({ op: 'remove', ch: S.ch, member: b.getAttribute('data-rm') }).then(function () { close(); refreshAfter(); }).catch(fail); }; });
        d.querySelectorAll('[data-role]').forEach(function (b) { b.onclick = function () { var k = b.getAttribute('data-role'), m = d0.members.filter(function (x) { return x.key === k; })[0]; call({ op: 'role', ch: S.ch, member: k, role: m.role === 'owner' ? 'member' : 'owner' }).then(function () { close(); refreshAfter(); }).catch(fail); }; });
        var ng = d.querySelector('[data-newg]'); if (ng) ng.onclick = function () { close(); guestAdd([S.ch]); }; });
  }
  function refreshAfter() { return boot().then(function () { drawSide(); if (S.ch) goChan(S.ch); }); }
  function settingsModal() {
    var d0 = S.data, c = d0.chan, mgr = S.me.mgmt || d0.role === 'owner', me = curChan() || {}, proj = c.kind === 'project';
    modal((proj ? 'Project' : 'Channel') + ' settings', '<label>Name<input class="tm-in" data-f="name" value="' + esc(c.name) + '"' + (d0.joined ? '' : ' disabled') + '></label><label>Topic (shows at the top)<input class="tm-in" data-f="topic" value="' + esc(c.topic) + '"></label>' +
      '<label>About<textarea class="tm-in" data-f="about" rows="3">' + esc(c.about) + '</textarea></label>' +
      (proj ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><label>The big day<input type="date" class="tm-in" data-f="due" value="' + esc(c.due) + '"></label><label>Project status<select class="tm-in" data-f="status">' + ['active', 'on hold', 'done'].map(function (x) { return '<option' + (c.status === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label></div>' : '') +
      (mgr ? '<label class="tm-tog"><input type="checkbox" data-f="private"' + (c.private ? ' checked' : '') + '> Private: only members can see it</label>' : '') +
      (d0.joined ? '<label class="tm-tog"><input type="checkbox" data-mute' + (me.muted ? ' checked' : '') + '> Mute: no phone alerts or badges, except when someone @mentions you</label><label class="tm-tog"><input type="checkbox" data-star' + (me.starred ? ' checked' : '') + '> Star: keep it at the top of the sidebar</label>' : '') +
      '<p style="margin:4px 0 0;color:var(--ink-3);font-size:13px">Made by ' + esc(nm(c.created_by)) + ' on ' + esc(new Date(c.created_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })) + '.</p>',
      (d0.joined && c.name !== 'general' ? '<button class="tm-btn sec" data-leave style="margin-right:auto">Leave</button>' : '') + (mgr ? '<button class="tm-btn sec" data-arch>Archive</button>' : '') + '<button class="tm-btn" data-ok>Save</button>', function (d, close) {
        d.querySelector('[data-ok]').onclick = function () { var f = {}; d.querySelectorAll('[data-f]').forEach(function (el) { var k = el.getAttribute('data-f'), v = el.type === 'checkbox' ? el.checked : el.value; if (String(c[k] == null ? '' : c[k]) !== String(v)) f[k] = v; });
          var pr = [], mu = d.querySelector('[data-mute]'), st = d.querySelector('[data-star]');
          if (mu && mu.checked !== !!me.muted) pr.push(call({ op: 'prefs', ch: S.ch, muted: mu.checked })); if (st && st.checked !== !!me.starred) pr.push(call({ op: 'prefs', ch: S.ch, starred: st.checked }));
          if (Object.keys(f).length) pr.push(call({ op: 'update', ch: S.ch, f: f }));
          Promise.all(pr).then(function () { close(); refreshAfter(); }).catch(fail); };
        var lv = d.querySelector('[data-leave]'); if (lv) lv.onclick = function () { if (!confirm('Leave ' + c.name + '?')) return; call({ op: 'leave', ch: S.ch }).then(function () { close(); S.ch = null; return boot(); }).then(function () { drawSide(); goView('activity'); }).catch(fail); };
        var ar = d.querySelector('[data-arch]'); if (ar) ar.onclick = function () { if (!confirm('Archive ' + c.name + '? It leaves everyone’s sidebar. Nothing is deleted, and Mark, Hakan or Sarah can bring it back from Browse channels.')) return;
          call({ op: 'archive', ch: S.ch }).then(function () { close(); S.ch = null; return boot(); }).then(function () { drawSide(); goView('activity'); }).catch(fail); }; });
  }
  function browse() {
    call({ op: 'browse' }).then(function (r) {
      modal('Browse channels and projects', r.list.map(function (c) { return '<div class="tm-mem"><span style="color:var(--ink-3)">' + (c.kind === 'project' ? I.proj : I.hash) + '</span><div><b>' + esc(c.name) + '</b><small>' + c.n + ' members' + (c.topic ? ' · ' + esc(c.topic) : '') + '</small></div>' + (c.joined ? '<button class="tm-hb" data-go="' + c.id + '">Open</button>' : '<button class="tm-hb" data-go="' + c.id + '">View</button><button class="tm-btn" data-j="' + c.id + '">Join</button>') + '</div>'; }).join('') +
        ((r.archived || []).length ? '<h4 style="margin:12px 0 0">Archived</h4>' + r.archived.map(function (c) { return '<div class="tm-mem"><div><b>' + esc(c.name) + '</b><small>Archived ' + esc(dayLabel(c.archived_at)) + '</small></div><button class="tm-hb" data-un="' + c.id + '">Bring back</button></div>'; }).join('') : ''),
        '<button class="tm-btn sec" data-nc>' + I.plus + ' New channel</button>', function (d, close) {
          d.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { close(); goChan(b.getAttribute('data-go')); }; });
          d.querySelectorAll('[data-j]').forEach(function (b) { b.onclick = function () { call({ op: 'join', ch: b.getAttribute('data-j') }).then(function () { close(); return boot(); }).then(function () { drawSide(); goChan(b.getAttribute('data-j')); }).catch(fail); }; });
          d.querySelectorAll('[data-un]').forEach(function (b) { b.onclick = function () { call({ op: 'archive', ch: b.getAttribute('data-un'), undo: 1 }).then(function () { close(); return boot(); }).then(function () { drawSide(); }).catch(fail); }; });
          d.querySelector('[data-nc]').onclick = function () { close(); createModal('channel'); }; });
    }).catch(fail);
  }
  function guestsModal() {
    call({ op: 'guests' }).then(function (r) {
      modal('People and guests', '<p style="margin:0;color:var(--ink-2)">Staff are here automatically. Guests are people who aren’t staff (a venue, a supplier, a helper). They see only the channels and projects you add them to, from a private link you send them yourself.</p>' +
        (r.list.length ? r.list.map(function (g) { return '<div class="tm-mem">' + av('g:' + g.id, 32) + '<div><b>' + esc(g.name) + '</b>' + (g.revoked_at ? ' <small style="display:inline;color:#c0392b">turned off</small>' : '') + '<small>' + esc([g.note, g.email, g.phone].filter(Boolean).join(' · ')) + '</small><small>In: ' + esc((g.chans || []).join(', ') || 'nothing yet') + (g.last_seen_at ? ' · last in ' + esc(ago(g.last_seen_at)) : ' · hasn’t opened it yet') + '</small></div>' +
          '<button class="tm-hb" data-link="' + g.id + '">' + I.link + ' New link</button>' + (g.revoked_at ? '' : '<button class="tm-hb" data-off="' + g.id + '">Turn off</button>') + '</div>'; }).join('') : '<div class="tm-empty" style="padding:12px">No guests yet.</div>'),
        '<button class="tm-btn" data-add>' + I.plus + ' Add a guest</button>', function (d, close) {
          d.querySelector('[data-add]').onclick = function () { close(); guestAdd(S.ch ? [S.ch] : []); };
          d.querySelectorAll('[data-link]').forEach(function (b) { b.onclick = function () { if (!confirm('Make a new private link? The old one stops working.')) return; call({ op: 'guestlink', id: b.getAttribute('data-link') }).then(function (x) { close(); showLink(x.link); }).catch(fail); }; });
          d.querySelectorAll('[data-off]').forEach(function (b) { b.onclick = function () { if (!confirm('Turn this guest off? Their link stops working straight away. Their messages stay.')) return; call({ op: 'guestrevoke', id: b.getAttribute('data-off') }).then(function () { close(); toast('Turned off.'); boot(true); }).catch(fail); }; }); });
    }).catch(fail);
  }
  function guestAdd(chans) {
    var mine = S.chans.filter(function (c) { return c.kind !== 'dm'; });
    modal('Add a guest', '<label>Name<input class="tm-in" data-n></label><label>Who they are (shows beside their name)<input class="tm-in" data-note placeholder="e.g. Venue manager, Marrickville Town Hall"></label>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><label>Email (optional)<input class="tm-in" data-e type="email"></label><label>Mobile (optional)<input class="tm-in" data-ph></label></div>' +
      '<label>Add them to<div class="tm-pk">' + mine.map(function (c) { return '<label class="tm-tog" style="padding:6px 10px"><input type="checkbox" value="' + c.id + '"' + (chans.indexOf(c.id) > -1 ? ' checked' : '') + '> ' + esc((c.kind === 'channel' ? '#' : '') + c.name) + '</label>'; }).join('') + '</div></label>',
      '<button class="tm-btn sec" data-c>Cancel</button><button class="tm-btn" data-ok>Add and make their link</button>', function (d, close) { d.querySelector('[data-c]').onclick = close;
        d.querySelector('[data-ok]').onclick = function () { var n = d.querySelector('[data-n]').value.trim(); if (!n) return toast('Their name, please.', true);
          var ch = [].map.call(d.querySelectorAll('.tm-pk input:checked'), function (x) { return x.value; });
          call({ op: 'guestadd', name: n, note: d.querySelector('[data-note]').value, email: d.querySelector('[data-e]').value, phone: d.querySelector('[data-ph]').value, chans: ch }).then(function (r) { close(); showLink(r.link); refreshAfter(); }).catch(fail); }; });
  }
  function showLink(link) {
    modal('Their private link', '<p style="margin:0">Send this link to them yourself (text or email). Anyone with it can open what they’re added to, so send it only to them. It shows once: if it’s lost, make a new one.</p><input class="tm-in" readonly value="' + esc(link) + '" data-l>',
      '<button class="tm-btn" data-cp>Copy link</button>', function (d, close) { var l = d.querySelector('[data-l]'); l.onclick = function () { l.select(); };
        d.querySelector('[data-cp]').onclick = function () { try { navigator.clipboard.writeText(link); toast('Copied.'); close(); } catch (e) { l.select(); } }; });
  }
  function jump() { // Ctrl/Cmd+K: jump to any conversation
    var q = '', draw = function (d) { var l = S.chans.filter(function (c) { return !q || c.name.toLowerCase().indexOf(q) > -1; }).slice(0, 12);
      d.querySelector('.tm-pk').innerHTML = l.map(function (c, i) { return '<button data-go="' + c.id + '"' + (i === 0 ? ' class="on"' : '') + '>' + (c.kind === 'dm' ? av((c.members || []).filter(function (k) { return k !== S.me.key; })[0] || S.me.key, 22) : chanIcon(c)) + '<span style="flex:1">' + esc(c.name) + '</span>' + (c.unread ? '<small>' + c.unread + ' new</small>' : '') + '</button>'; }).join('');
      d.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { d.remove(); goChan(b.getAttribute('data-go')); }; }); };
    modal('Jump to', '<input class="tm-in" data-jq placeholder="Channel, project or person"><div class="tm-pk"></div>', '', function (d) { var i = d.querySelector('[data-jq]'); draw(d);
      i.oninput = function () { q = i.value.toLowerCase().trim(); draw(d); }; i.onkeydown = function (e) { if (e.key === 'Enter') { var b = d.querySelector('[data-go]'); if (b) b.click(); } }; });
  }
  function keys(e) {
    if (!S.el || !document.body.contains(S.el) || !S.el.offsetParent) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); jump(); }
    if (e.key === 'Escape' && !document.querySelector('.tm-mod') && !document.querySelector('.tm-pop')) { if (S.thread || S.task || S.pane) { S.thread = null; S.task = null; S.pane = null; drawPane(); } }
  }

  window.AMA_TEAM = { open: open };
  var t0 = document.getElementById('tabTeam'); if (t0 && !t0.hidden) open(t0);
  window.addEventListener('focus', function () { if (S.el && document.body.contains(S.el)) tick(); });
})();
