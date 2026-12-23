/* 23 Dec 2026 (Laurie's brief, via Tate): Social posts. Make one post and one thumbnail, pick the channels, and AMA OS posts it to each
   one through GHL now or at a set time. Calendar for everyone with access, drafts, story approval by Laurie or Mark, saved tags.
   The thumbnail templates and video work are in socialmedia.js; the rules are checked again on the server (_shared/social.ts). */
(function () {
  var M = window.AMA_SOCM, API = function (b) { return Promise.resolve(window.AMAOS_API({ act: 'social' }, b)).then(function (r) { if (!r || r.ok === false) { var e = new Error((r && r.error) || 'Could not reach AMA OS. Try again.'); e.r = r; throw e; } return r; }); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var TZ = 'Australia/Sydney', CH = { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok', youtube: 'YouTube', google: 'Google Business' };
  var KIND = { reel: 'Reel', video: 'Video post', photo: 'Photo post', story: 'Story' };
  var ST = { draft: 'Draft', waiting: 'Waiting for approval', back: 'Sent back', scheduled: 'Scheduled', sending: 'Going out', done: 'Posted', problem: 'Needs a look', cancelled: 'Cancelled', missed: 'Not posted', test: 'Test only, not posted' };
  var TST = { queued: 'Next up', sending: 'Sending', sent: 'With GHL', live: 'Posted', failed: 'Didn\u2019t post', check: 'Check the channel' };
  var S = { el: null, tab: 'cal', boot: null, posts: null, month: '', E: null, busy: false }, seq = 0;
  var $ = function (q) { return S.el.querySelector(q); }, all = function (q) { return Array.prototype.slice.call(S.el.querySelectorAll(q)); };
  function toast(t, bad) { document.querySelectorAll('.soc-toast').forEach(function (x) { x.remove(); }); var d = document.createElement('div'); d.className = 'soc-toast' + (bad ? ' bad' : ''); d.setAttribute('role', 'status'); d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, bad ? 7000 : 4000); }
  function ymd(d) { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d)); }
  function when(d) { return d ? new Date(d).toLocaleString('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''; }
  function time(d) { return new Date(d).toLocaleTimeString('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).replace(' ', ''); }
  function local(d) { return new Date(d).toLocaleString('sv-SE', { timeZone: TZ }).slice(0, 16).replace(' ', 'T'); } // for a date box, Sydney time whatever the device is set to
  function fromLocal(v) { var g = new Date(v + ':00Z').getTime(); if (isNaN(g)) return null; for (var i = 0, t = g; i < 2; i++) t += g - new Date(local(t) + ':00Z').getTime(); return new Date(t); }

  var CSS = '#tabSoc .soc{max-width:1080px}#tabSoc .soc *{box-sizing:border-box;min-width:0}#tabSoc .soc-top{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:0 0 16px}#tabSoc .soc-top h2{margin:0;flex:1}' +
    '#tabSoc .soc-b{border:1px solid var(--line-2);background:var(--panel);color:var(--ink);border-radius:10px;min-height:44px;padding:10px 16px;font:inherit;font-size:15px;cursor:pointer}#tabSoc .soc-b.go{background:var(--green);border-color:var(--green);color:#fff;font-weight:600}#tabSoc .soc-b.sm{min-height:36px;padding:6px 12px;font-size:14px}#tabSoc .soc-b:disabled{opacity:.55;cursor:default}#tabSoc .soc-b.on,#tabSoc .soc-b[aria-pressed=true]{border-color:var(--green);background:#e6f3ea;color:#14592d;font-weight:600}' +
    'html[data-theme=dark] #tabSoc .soc-b[aria-pressed=true]{background:#183424;color:#7fd6a2}#tabSoc :focus-visible{outline:3px solid #14A36C;outline-offset:2px}' +
    '#tabSoc .soc-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#tabSoc .soc-tabs{margin:0 0 16px}#tabSoc .soc-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px;margin:0 0 16px}#tabSoc .soc-card h3{margin:0 0 12px;font-size:17px}#tabSoc .soc-l{display:block;font-weight:600;font-size:14px;margin:14px 0 6px}#tabSoc .soc-n{font-size:14px;color:var(--ink-2);line-height:1.45;margin:8px 0 0}' +
    '#tabSoc .soc-in{width:100%;font:inherit;font-size:16px;padding:10px 12px;border:1px solid var(--line-2);border-radius:10px;background:var(--panel);color:var(--ink)}#tabSoc textarea.soc-in{min-height:96px;resize:vertical;line-height:1.45}#tabSoc input[type=range]{width:100%;height:32px;accent-color:#1B7A3D;touch-action:pan-y;margin:0}#tabSoc input[type=range]:disabled{opacity:.4}' +
    '#tabSoc .soc-warn{background:var(--warn-bg);border:1px solid var(--warn-line);color:var(--ink);border-radius:10px;padding:10px 14px;margin:0 0 16px;font-size:14px;line-height:1.45}#tabSoc .soc-warn .soc-b{margin-top:8px}#tabSoc .soc-err{color:var(--err);font-size:14px;margin:8px 0 0;line-height:1.45}' +
    '#tabSoc .soc-cal{display:grid;grid-template-columns:repeat(7,1fr);border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--line);gap:1px}#tabSoc .soc-cal>div{background:var(--panel);min-height:104px;padding:6px}#tabSoc .soc-cal>.hd{min-height:0;font-size:12px;font-weight:600;color:var(--ink-3);text-align:center}#tabSoc .soc-cal>.soc-out{background:var(--panel-2)}#tabSoc .soc-cal .d{font-size:12px;color:var(--ink-3)}#tabSoc .soc-cal .soc-now .d{font-weight:700;color:var(--green)}' +
    '#tabSoc .soc-p{display:flex;gap:6px;align-items:center;width:100%;text-align:left;border:0;border-left:3px solid var(--line-2);background:var(--panel-2);color:var(--ink);border-radius:4px;padding:4px 6px;margin-top:4px;font:inherit;font-size:12px;line-height:1.25;cursor:pointer}#tabSoc .soc-p img{width:20px;height:34px;object-fit:cover;border-radius:3px;flex:none}#tabSoc .soc-p span{overflow:hidden;text-overflow:ellipsis}#tabSoc .soc-p small{display:block;color:var(--ink-2);font-size:11px;font-weight:400}' +
    '#tabSoc .s-scheduled,#tabSoc .s-sending{border-left-color:#2563a8}#tabSoc .s-done{border-left-color:var(--green)}#tabSoc .s-waiting,#tabSoc .s-back{border-left-color:#d9a200}#tabSoc .s-problem,#tabSoc .s-missed{border-left-color:var(--err)}' +
    '#tabSoc .soc-list .soc-p{font-size:15px;padding:10px 12px;margin:0 0 8px;border-radius:8px;gap:12px;background:var(--panel);border-top:1px solid var(--line);border-right:1px solid var(--line);border-bottom:1px solid var(--line)}#tabSoc .soc-list .soc-p img{width:36px;height:64px}#tabSoc .soc-list .soc-p small{font-size:13px;margin-top:2px}#tabSoc .soc-day{font-weight:600;font-size:14px;margin:16px 0 8px}' +
    '#tabSoc .soc-two{display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:24px;align-items:start}#tabSoc .soc-stage{width:100%;display:block;border-radius:10px;background:#17211c;touch-action:pan-y;cursor:grab}#tabSoc .soc-media{width:100%;max-height:60vh;border-radius:10px;background:#17211c;display:block;object-fit:contain}' +
    '#tabSoc .soc-w{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}#tabSoc .soc-w button{font-family:"AMA Poppins",Poppins,sans-serif;font-weight:700;background:#17211c;color:#fff;border:1.5px solid #17211c;border-radius:8px;min-height:40px;padding:6px 12px;font-size:15px;cursor:pointer}#tabSoc .soc-w button[aria-pressed=true]{color:#FAEC1E;border-color:#FAEC1E}' +
    '#tabSoc .soc-emo{display:grid;grid-template-columns:repeat(auto-fill,minmax(40px,1fr));gap:4px;margin-top:8px}#tabSoc .soc-emo button{border:0;background:none;border-radius:8px;height:40px;cursor:pointer;padding:7px}#tabSoc .soc-emo button:hover{background:var(--panel-2)}#tabSoc .soc-emo img{width:26px;height:26px;display:block;margin:auto}' +
    '#tabSoc .soc-g{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;align-items:end;max-width:420px;margin-top:16px}#tabSoc .soc-g figure{margin:0}#tabSoc .soc-g canvas{width:100%;display:block;border-radius:4px}#tabSoc .soc-g figcaption{font-size:12px;color:var(--ink-2);margin-top:4px}' +
    '#tabSoc .soc-pv{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}#tabSoc .soc-pv article{border:1px solid var(--line);border-radius:10px;padding:12px}#tabSoc .soc-pv b{font-size:14px}#tabSoc .soc-pv img{width:100%;max-height:260px;object-fit:contain;border-radius:6px;background:#17211c;margin:8px 0;display:block}#tabSoc .soc-pv p{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;margin:0;line-height:1.45;max-height:170px;overflow:auto}' +
    '#tabSoc .soc-t{display:grid;grid-template-columns:1fr auto;gap:4px 12px;padding:10px 0;border-top:1px solid var(--line);font-size:15px}#tabSoc .soc-t p{grid-column:1/-1;margin:0;font-size:14px}#tabSoc progress{width:100%;height:10px;accent-color:#1B7A3D}' +
    '#tabSoc .soc-end{position:sticky;bottom:0;background:var(--bg);padding:12px 0 calc(12px + env(safe-area-inset-bottom));border-top:1px solid var(--line);z-index:5}' +
    '.soc-toast{position:fixed;bottom:88px;left:50%;transform:translateX(-50%);background:#14241b;color:#fff;padding:10px 16px;border-radius:10px;z-index:400;font-size:14px;max-width:90vw}.soc-toast.bad{background:#a5301f}' +
    '@media(max-width:719px){#tabSoc .soc-cal{display:none}#tabSoc .soc-two{grid-template-columns:minmax(0,1fr)}#tabSoc .soc-stage{max-width:240px;margin:auto}}@media(min-width:720px){#tabSoc .soc-ml{display:none}}';

  // ---------- opening and moving around ----------
  function open(el, focus) {
    if (!document.getElementById('socCss')) { var st = document.createElement('style'); st.id = 'socCss'; st.textContent = CSS; document.head.appendChild(st); }
    S.el = el; if (S.E && !focus) return composer(); // coming back to a half-made post
    if (!S.month) S.month = ymd(Date.now()).slice(0, 7);
    el.innerHTML = '<div class="soc"><h2 class="sec">Social posts</h2><p class="note">Loading\u2026</p></div>';
    API({ op: 'boot' }).then(function (b) { S.boot = b; if (focus) return detail(focus); return refresh(); }).catch(function (e) { el.innerHTML = '<div class="soc"><h2 class="sec">Social posts</h2><p class="msg err">' + esc(e.message) + '</p></div>'; });
  }
  function refresh() { var my = ++seq, y = +S.month.slice(0, 4), m = +S.month.slice(5) - 1;
    focusSet(''); if (!S.posts) shell('<p class="note">Loading\u2026</p>'); else home();
    return API({ op: 'list', from: new Date(Date.UTC(y, m, -6)).toISOString().slice(0, 10), to: new Date(Date.UTC(y, m + 1, 7)).toISOString().slice(0, 10) }).then(function (r) { if (my !== seq || S.E) return; S.posts = r.posts; home(); }).catch(function (e) { if (my === seq) toast(e.message, true); }); }
  function focusSet(id) { if (window.AMA_SOC_FOCUS) window.AMA_SOC_FOCUS(id); }
  function shell(inner) {
    var B = S.boot, P = S.posts || [], n = P.filter(function (p) { return p.status === 'waiting'; }).length, d = P.filter(function (p) { return p.status === 'draft' || p.status === 'back' || p.status === 'missed'; }).length;
    var tabs = [['cal', 'Calendar'], ['ok', 'To approve' + (n ? ' (' + n + ')' : '')], ['dr', 'Drafts' + (d ? ' (' + d + ')' : '')]].concat(B.level === 'pub' ? [['tags', 'Saved tags']] : []);
    S.el.innerHTML = '<div class="soc"><div class="soc-top"><h2 class="sec">Social posts</h2><button type="button" class="soc-b go" id="socNew">' + (B.level === 'pub' ? 'New post' : 'New story') + '</button></div>' +
      (B.live ? '' : '<div class="soc-warn"><b>Posting is switched off.</b> You can make, schedule and approve posts, but nothing reaches a channel.' + (B.canSwitch ? '<br><button type="button" class="soc-b sm" data-sw="1">Switch posting on</button>' : '') + '</div>') +
      (B.accountsError ? '<div class="soc-warn"><b>Channels didn\u2019t load.</b> ' + esc(B.accountsError) + '</div>' : '') +
      '<div class="soc-row soc-tabs" role="group" aria-label="View">' + tabs.map(function (t) { return '<button type="button" class="soc-b sm" data-tab="' + t[0] + '" aria-pressed="' + (S.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div><div id="socBody">' + inner + '</div>' +
      (B.live && B.canSwitch ? '<p class="soc-n"><button type="button" class="soc-b sm" data-sw="0">Switch posting off</button></p>' : '') + '</div>';
    $('#socNew').onclick = function () { start(); };
    all('[data-tab]').forEach(function (b) { b.onclick = function () { S.tab = b.dataset.tab; home(); }; });
    all('[data-sw]').forEach(function (b) { b.onclick = function () { var on = b.dataset.sw === '1'; if (!confirm(on ? 'Switch posting on? From now, scheduled posts go out to AMA\u2019s real channels.' : 'Switch posting off? Posts that come due won\u2019t go out.')) return;
      b.disabled = true; API({ op: 'switch', on: on }).then(function (r) { S.boot.live = r.live; home(); }).catch(function (e) { b.disabled = false; toast(e.message, true); }); }; });
  }
  function title(p) { return String(p.caption || '').split('\n')[0].slice(0, 70) || KIND[p.kind]; }
  function chans(p) { return (p.accounts || []).map(function (a) { return CH[a.platform]; }).filter(function (x, i, l) { return l.indexOf(x) === i; }).join(', '); }
  function item(p, big) { var t = p.publish_at; return '<button type="button" class="soc-p s-' + esc(p.status) + '" data-id="' + p.id + '">' + (p.pic ? '<img alt="" loading="lazy" src="' + esc(p.pic) + '">' : '') + '<span>' + (big ? '<b>' + esc(title(p)) + '</b><small>' + esc(KIND[p.kind] + (chans(p) ? ' to ' + chans(p) : '')) + '</small><small>' + esc((t ? when(t) + ', ' : '') + ST[p.status].toLowerCase() + ', by ' + String(p.by_name).split(' ')[0]) + '</small>' : (t ? time(t) + ' ' : '') + esc(KIND[p.kind]) + '<small>' + esc(ST[p.status]) + '</small><small>' + esc(chans(p)) + '</small>') + '</span></button>'; }
  function home() {
    var P = S.posts || [], h = '';
    if (S.tab === 'tags') return tags();
    if (S.tab === 'ok') { var W = P.filter(function (p) { return p.status === 'waiting'; }); h = '<div class="soc-list">' + (W.map(function (p) { return item(p, 1); }).join('') || '<p class="note">No stories waiting.</p>') + '</div>'; }
    else if (S.tab === 'dr') { var D = P.filter(function (p) { return p.status === 'draft' || p.status === 'back' || p.status === 'missed'; }); h = '<div class="soc-list">' + (D.map(function (p) { return item(p, 1); }).join('') || '<p class="note">No drafts.</p>') + '</div>'; }
    else { var y = +S.month.slice(0, 4), m = +S.month.slice(5) - 1, first = new Date(Date.UTC(y, m, 1)), lead = (first.getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), today = ymd(Date.now()), by = {};
      P.forEach(function (p) { if (p.status === 'draft') return; var k = ymd(p.publish_at || p.updated_at); (by[k] = by[k] || []).push(p); });
      h = '<div class="soc-row" style="margin:0 0 12px"><button type="button" class="soc-b sm" data-mo="-1" aria-label="Month before">\u2039</button><b style="min-width:140px;text-align:center">' + first.toLocaleDateString('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' }) + '</b><button type="button" class="soc-b sm" data-mo="1" aria-label="Month after">\u203a</button></div><div class="soc-cal">' +
        ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (d) { return '<div class="hd">' + d + '</div>'; }).join('');
      var cells = Math.ceil((lead + days) / 7) * 7, list = '';
      for (var i = 0; i < cells; i++) { var dt = new Date(Date.UTC(y, m, i - lead + 1)), k = dt.toISOString().slice(0, 10), out = dt.getUTCMonth() !== m; h += '<div class="' + (out ? 'soc-out ' : '') + (k === today ? 'soc-now' : '') + '"><span class="d">' + dt.getUTCDate() + '</span>' + (by[k] || []).map(function (p) { return item(p); }).join('') + '</div>';
        if (!out && by[k]) list += '<p class="soc-day">' + dt.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) + '</p>' + by[k].map(function (p) { return item(p, 1); }).join(''); }
      h += '</div><div class="soc-list soc-ml">' + (list || '<p class="note">Nothing this month.</p>') + '</div>'; }
    shell(h);
    all('[data-mo]').forEach(function (b) { b.onclick = function () { var d = new Date(Date.UTC(+S.month.slice(0, 4), +S.month.slice(5) - 1 + +b.dataset.mo, 1)); S.month = d.toISOString().slice(0, 7); refresh(); }; });
    all('[data-id]').forEach(function (b) { b.onclick = function () { detail(+b.dataset.id); }; });
  }
  function tags() {
    var B = S.boot; shell('<div class="soc-card"><h3>Saved tags</h3><p class="soc-n" style="margin-top:0">Regular partners and their usernames. Staff tap a name and the right one is added to Instagram and TikTok.</p>' + (B.partners.map(function (p) { return '<div class="soc-t"><b>' + esc(p.name) + '</b>' + (B.partnerEdit ? '<button type="button" class="soc-b sm" data-rm="' + p.id + '">Remove</button>' : '<span></span>') + '<p>' + esc([p.instagram && 'Instagram @' + p.instagram, p.tiktok && 'TikTok @' + p.tiktok].filter(Boolean).join(', ')) + '</p></div>'; }).join('') || '<p class="note">None saved yet.</p>') +
      (B.partnerEdit ? '<label class="soc-l" for="spN">Name</label><input class="soc-in" id="spN" maxlength="80"><label class="soc-l" for="spI">Instagram username</label><input class="soc-in" id="spI" autocapitalize="none" placeholder="@username"><label class="soc-l" for="spT">TikTok username</label><input class="soc-in" id="spT" autocapitalize="none" placeholder="@username"><p style="margin:14px 0 0"><button type="button" class="soc-b go" id="spA">Save partner</button></p>' : '') + '</div>');
    var done = function (r) { B.partners = r.partners; home(); }, bad = function (e) { toast(e.message, true); };
    all('[data-rm]').forEach(function (b) { b.onclick = function () { if (confirm('Remove this partner from the saved tags?')) API({ op: 'partner', id: +b.dataset.rm, remove: true }).then(done, bad); }; });
    if ($('#spA')) $('#spA').onclick = function () { API({ op: 'partner', name: $('#spN').value, instagram: $('#spI').value, tiktok: $('#spT').value }).then(done, bad); };
  }

  // ---------- one post ----------
  function detail(id) { focusSet(id); shell('<p class="note">Loading\u2026</p>'); return API({ op: 'get', id: id }).then(function (r) { detailDraw(r.post); }).catch(function (e) { toast(e.message, true); refresh(); }); }
  function detailDraw(p) {
    var m = p.media || {}, acts = [];
    if (p.canEdit) acts.push(['edit', p.status === 'draft' || p.status === 'back' || p.status === 'missed' || p.status === 'test' ? 'Open and finish' : 'Change or reschedule', 1]); if (p.kind === 'story' || S.boot.level === 'pub') acts.push(['copy', 'Make a copy']); if (p.canEdit) acts.push(['cancel', p.status === 'draft' ? 'Remove draft' : 'Cancel post']);
    S.el.innerHTML = '<div class="soc"><div class="soc-top"><button type="button" class="soc-b sm" id="sdBack">\u2039 All posts</button></div><div class="soc-two"><div>' + (p.file ? (m.type === 'video' ? '<video class="soc-media" controls playsinline preload="metadata" src="' + esc(p.file) + '"' + (p.pic ? ' poster="' + esc(p.pic) + '"' : '') + '></video>' : '<img class="soc-media" alt="The photo" src="' + esc(p.file) + '">') : '') + '</div><div>' +
      '<div class="soc-card"><h3>' + esc(KIND[p.kind]) + ': ' + esc(ST[p.status].toLowerCase()) + '</h3><p class="soc-n" style="margin-top:0">' + esc((p.publish_at ? when(p.publish_at) + '. ' : p.status === 'waiting' ? 'Goes out as soon as it\u2019s approved. ' : '') + 'Made by ' + p.by_name + '.' + (p.decided_by ? ' ' + (p.status === 'back' ? 'Sent back' : 'Approved') + ' by ' + p.decided_by + '.' : '')) + '</p>' + (p.note ? '<p class="soc-warn" style="margin:12px 0 0">' + esc(p.note) + '</p>' : '') +
      (p.canDecide ? '<label class="soc-l" for="sdNote">Note (needed if you send it back)</label><textarea class="soc-in" id="sdNote" maxlength="1000"></textarea><div class="soc-row" style="margin-top:12px"><button type="button" class="soc-b go" data-dec="1">' + (p.publish_at ? 'Approve' : 'Approve and post now') + '</button><button type="button" class="soc-b" data-dec="0">Send back</button></div>' : '') + '</div>' +
      '<div class="soc-card"><h3>Channels</h3>' + (p.targets.length ? p.targets.map(function (t) { return '<div class="soc-t"><b>' + esc(CH[t.platform]) + '</b><span>' + esc(TST[t.status]) + '</span>' + (t.name ? '<p>' + esc(t.name) + '</p>' : '') + (t.link ? '<p><a href="' + esc(t.link) + '" target="_blank" rel="noopener">See the live post</a></p>' : '') + (t.error ? '<p class="soc-err">' + esc(t.error) + '</p>' : '') + (t.status === 'failed' && (p.mine || S.boot.level === 'pub') ? '<p><button type="button" class="soc-b sm" data-re="' + esc(t.account_id) + '">Try again</button></p>' : '') + '</div>'; }).join('') : (p.accounts || []).map(function (a) { return '<div class="soc-t"><b>' + esc(CH[a.platform]) + '</b><span>' + esc(a.name) + '</span></div>'; }).join('') || '<p class="note">None picked yet.</p>') + '</div>' +
      (p.kind !== 'story' && (p.caption || p.tags) ? '<div class="soc-card"><h3>Caption</h3><p style="white-space:pre-wrap;margin:0;overflow-wrap:anywhere">' + esc([p.caption, p.tags].filter(Boolean).join('\n\n')) + '</p></div>' : '') + '<div class="soc-row">' + acts.map(function (a) { return '<button type="button" class="soc-b' + (a[2] && !p.canDecide ? ' go' : '') + '" data-a="' + a[0] + '">' + a[1] + '</button>'; }).join('') + '</div></div></div></div>';
    window.scrollTo(0, 0); $('#sdBack').onclick = function () { refresh(); };
    var lock = function (on) { all('button').forEach(function (b) { b.disabled = on; }); }, bad = function (e) { lock(false); toast(e.message, true); if (e.r && e.r.reload) detail(p.id); };
    all('[data-a]').forEach(function (b) { b.onclick = function () { var a = b.dataset.a; if (a === 'edit') return start(p); if (a === 'cancel' && !confirm(p.status === 'draft' ? 'Remove this draft?' : 'Cancel this post? It won\u2019t go out.')) return; lock(true);
      API({ op: a, id: p.id }).then(function (r) { if (a === 'copy') start(r.post); else { toast(p.status === 'draft' ? 'Draft removed.' : 'Cancelled.'); refresh(); } }).catch(bad); }; });
    all('[data-dec]').forEach(function (b) { b.onclick = function () { var yes = b.dataset.dec === '1', note = $('#sdNote').value.trim(); if (!yes && !note) { $('#sdNote').focus(); return toast('Add a note so they know what to change.', true); } lock(true); API({ op: 'decide', id: p.id, rev: p.rev, yes: yes, note: note }).then(function (r) { toast(yes ? 'Approved.' : 'Sent back.'); detailDraw(r.post); }).catch(bad); }; });
    all('[data-re]').forEach(function (b) { b.onclick = function () { lock(true); API({ op: 'retry', id: p.id, account: b.dataset.re }).then(function (r) { toast('Trying again. It takes a minute or two.'); detailDraw(r.post); }).catch(bad); }; });
  }

  // ---------- making a post ----------
  /* E: the post being made. file = the finished photo or MP4 on this device (null when it's only in AMA OS: E.url); src = what the
     thumbnail is drawn from; m.path / m.cover / m.front = uploaded files, cleared whenever what they were made from changes. */
  function start(p) {
    drop(); p = p || {}; var th = Object.assign(M.fresh(), { t: 0.05, hold: 0.1 }, p.thumb || {});
    S.E = { id: p.id || 0, rev: p.rev || 0, kind: p.kind || (S.boot.level === 'pub' ? 'reel' : 'story'), accounts: (p.accounts || []).slice(), caption: p.caption || '', tags: p.tags || '', per: p.per || {}, mentions: Object.assign({ instagram: '', tiktok: '' }, p.mentions || {}), m: Object.assign({}, p.media || {}), th: th, at: p.publish_at && new Date(p.publish_at) > new Date() ? local(p.publish_at) : '', status: p.status || '', file: null, url: p.file || '', src: null, sw: 0, sh: 0, chan: '', touched: false };
    composer(); if (S.E.url) source(S.E.url, S.E.m.type === 'video', S.E.m.path).catch(function (e) { toast(e.message, true); });
  }
  function drop() { var E = S.E; if (E && E.obj) URL.revokeObjectURL(E.obj); S.E = null; }
  function source(url, video) { // the picture or video the thumbnail is drawn from
    var E = S.E; if (!video) return M.loadImg(url).then(function (i) { if (S.E !== E) return; E.src = i; E.sw = i.naturalWidth; E.sh = i.naturalHeight; paint(); });
    return new Promise(function (ok, no) { var v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
      v.onloadeddata = function () { if (S.E !== E) return; E.src = v; E.sw = v.videoWidth; E.sh = v.videoHeight; E.m.dur = v.duration; seek(E.th.t); composer(); ok(); };
      v.onseeked = function () { E.seeking = false; if (S.E !== E) return; paint(); if (E.want != null) { var t = E.want; E.want = null; seek(t); } }; v.onerror = function () { no(new Error('This browser can\u2019t open that video. Try Safari on the phone it came from, or save it as an MP4.')); }; v.src = url; v.load(); });
  }
  function seek(t) { var E = S.E; if (!E || !E.src || !E.src.duration) return; if (E.seeking) { E.want = t; return; } E.seeking = true; E.src.currentTime = Math.min(E.src.duration - 0.05, Math.max(0.01, t)); }
  function pick(f) {
    var E = S.E, video = /^video\//.test(f.type) || /\.(mp4|mov|m4v)$/i.test(f.name), L = S.boot.limit; if (E.obj) URL.revokeObjectURL(E.obj); E.obj = ''; E.src = null; E.url = ''; E.touched = true;
    if (video && E.kind === 'photo') E.kind = 'reel'; if (!video && (E.kind === 'reel' || E.kind === 'video')) E.kind = 'photo';
    E.m = { type: video ? 'video' : 'photo' }; E.th.t = 0.05; E.th.z = 1; E.th.fx = E.th.fy = 0; tidyAcc();
    if (!video) { busy('Getting the photo ready\u2026'); return M.photo(f, L.photoMb * 1048576).then(function (r) { if (S.E !== E) return; E.file = r.blob; E.m.w = r.w; E.m.h = r.h; E.obj = URL.createObjectURL(r.blob); return source(E.obj, false); }).then(function () { idle(); composer(); }).catch(fail); }
    E.file = f; E.raw = !(f.type === 'video/mp4' && f.size <= L.maxMb * 1048576); // turned into an MP4, or made smaller, when it's saved
    E.obj = URL.createObjectURL(f); composer(); source(E.obj, true).catch(fail);
  }
  function fail(e) { idle(); if (S.E) { S.E.file = null; S.E.m = {}; composer(); } toast(e.message, true); }
  function tidyAcc() { var E = S.E, ok = usable(); E.accounts = E.accounts.filter(function (a) { return ok.some(function (x) { return x.id === a.id; }); }); }
  function why(a) { var E = S.E; return a.off ? a.off : E.kind === 'story' && a.platform !== 'facebook' && a.platform !== 'instagram' ? 'not for stories' : E.kind !== 'photo' && E.kind !== 'story' && a.platform === 'google' ? 'photos only' : ''; }
  function usable() { return S.boot.accounts.filter(function (a) { return !why(a); }); }
  function needThumb() { var E = S.E; return E.m.type === 'video' && E.kind !== 'story'; }
  function stale() { var E = S.E; E.m.cover = ''; E.m.front = ''; E.touched = true; }

  function words(a) { // the same words the server sends (words() in _shared/social.ts)
    var E = S.E, o = E.per[a.id] || {}, cap = String(o.caption != null ? o.caption : E.caption).trim(), uniq = function (x, i, l) { return x && l.indexOf(x) === i; };
    var at = (a.platform === 'instagram' || a.platform === 'tiktok') ? String(E.mentions[a.platform] || '').split(/[\s,]+/).map(function (x) { return x.replace(/^@+/, ''); }).filter(uniq).map(function (x) { return '@' + x; }).join(' ') : '';
    var tg = String(o.tags != null ? o.tags : E.tags).split(/[\s,]+/).map(function (x) { return x.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, ''); }).filter(uniq).slice(0, 30).map(function (x) { return '#' + x; }).join(' ');
    return [cap, at, tg].filter(Boolean).join('\n\n'); }
  function warnings() { var E = S.E, out = [], dur = +E.m.dur || 0, r = E.sw / E.sh; if (E.kind === 'story') { if (E.m.type === 'video' && dur && (dur < S.boot.limit.storyMin || dur > S.boot.limit.storyMax + 0.5)) out.push('A story video must be 3 to 60 seconds. This one is ' + Math.round(dur) + '.'); return out; }
    E.accounts.forEach(function (a) { var n = words(a).length, max = { instagram: 2200, tiktok: 2200, linkedin: 3000, google: 1500 }[a.platform];
      if (a.platform === 'facebook' && E.kind === 'reel' && dur + E.th.hold > 90) out.push('Facebook Reels can be up to 90 seconds. This one is ' + Math.round(dur) + ', so Facebook may turn it down. Trim it or choose Video post.');
      if (max && n > max) out.push(CH[a.platform] + ' takes up to ' + max + ' characters. This is ' + n + '.');
      if (a.platform === 'instagram' && E.kind === 'photo' && E.sw && (r < 0.795 || r > 1.92)) out.push('Instagram may turn down a photo this ' + (r < 1 ? 'tall. Crop it to 4:5.' : 'wide. Crop it to 1.91:1 or squarer.')); });
    return out.filter(function (x, i, l) { return l.indexOf(x) === i; }); }

  function composer() {
    var E = S.E, B = S.boot, vid = E.m.type === 'video', has = !!(E.file || E.url), pub = B.level === 'pub', story = E.kind === 'story'; if (!has && E.m.type) E.m = {};
    var kinds = !has ? (pub ? ['reel', 'video', 'photo', 'story'] : ['story']) : (pub ? (vid ? ['reel', 'video', 'story'] : ['photo', 'story']) : ['story']);
    var h = '<div class="soc"><div class="soc-top"><h2 class="sec">' + (E.id ? 'Change post' : pub ? 'New post' : 'New story') + '</h2><button type="button" class="soc-b sm" id="scX">Close</button></div>';
    h += '<div class="soc-card"><h3>Photo or video</h3><div class="soc-row"><label class="soc-b' + (has ? '' : ' go') + '" style="position:relative">' + (has ? 'Choose a different one' : 'Choose photo or video') + '<input type="file" id="scF" accept="image/*,video/*,.mov,.mp4" style="position:absolute;inset:0;opacity:0;width:100%;cursor:pointer"></label></div>' +
      (kinds.length > 1 ? '<span class="soc-l">Post it as</span><div class="soc-row">' + kinds.map(function (k) { return '<button type="button" class="soc-b sm" data-k="' + k + '" aria-pressed="' + (E.kind === k) + '">' + KIND[k] + '</button>'; }).join('') + '</div>' : '') +
      '<span class="soc-l">Channels</span><div class="soc-row">' + B.accounts.map(function (a) { var w = why(a), on = E.accounts.some(function (x) { return x.id === a.id; }), many = B.accounts.filter(function (x) { return x.platform === a.platform; }).length > 1; return '<button type="button" class="soc-b sm" data-ac="' + esc(a.id) + '" aria-pressed="' + on + '"' + (w ? ' disabled title="' + esc(w) + '"' : '') + '>' + esc(CH[a.platform] + (many ? ': ' + a.name : '')) + (w ? ' (' + esc(w) + ')' : '') + '</button>'; }).join('') + '</div>' +
      (story ? '<p class="soc-n">Any words must already be on the photo or video. Stickers, links, music and tags can\u2019t be added to a story from here.</p>' : '') + '</div>';
    if (has && story) h += '<div class="soc-card"><h3>Your story</h3>' + (vid ? '<video class="soc-media" controls playsinline muted src="' + esc(E.obj || E.url) + '"></video>' : '<img class="soc-media" alt="Your photo" src="' + esc(E.obj || E.url) + '">') + '</div>';
    if (has && needThumb()) h += thumbHtml();
    if (!story) h += capHtml();
    if (has && !story && E.accounts.length) h += '<div class="soc-card"><h3>Preview</h3><div class="soc-pv" id="scPv"></div></div>';
    h += '<div class="soc-card"><h3>When</h3><div class="soc-row"><button type="button" class="soc-b sm" data-w="now" aria-pressed="' + !E.at + '">' + (pub ? 'Now' : 'As soon as it\u2019s approved') + '</button><button type="button" class="soc-b sm" data-w="at" aria-pressed="' + !!E.at + '">Pick a time</button></div>' + (E.at ? '<label class="soc-l" for="scAt">Date and time (Sydney)</label><input class="soc-in" type="datetime-local" id="scAt" style="max-width:280px" min="' + local(Date.now()) + '" value="' + esc(E.at) + '">' + (pub ? '' : '<p class="soc-n">If it isn\u2019t approved by then, it won\u2019t be posted.</p>') : '') + '</div>';
    h += '<div id="scWarn"></div><div class="soc-end"><div id="scEnd"></div></div></div>'; var y = window.scrollY; S.el.innerHTML = h; window.scrollTo(0, y); bind(); end();
  }
  function range(id, label, min, max, v, step) { return '<label class="soc-l" for="' + id + '"><span id="' + id + 'L">' + label + '</span></label><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + (step || 1) + '" value="' + v + '">'; }
  function thumbHtml() { var E = S.E, t = E.th, fun = t.tpl === 'fun';
    return '<div class="soc-card"><h3>Thumbnail</h3><div class="soc-two"><div><canvas class="soc-stage" id="scS" width="1080" height="1920" role="img" aria-label="Thumbnail preview. Drag sideways to move the picture."></canvas></div><div>' +
      '<div class="soc-row"><button type="button" class="soc-b sm" data-tp="serious" aria-pressed="' + !fun + '">Serious</button><button type="button" class="soc-b sm" data-tp="fun" aria-pressed="' + fun + '">Fun</button></div><p class="soc-n">' + (fun ? 'For light-hearted posts.' : 'For news, gradings and business posts.') + '</p>' + range('scT', 'Video frame', 0, 1000, E.src && E.src.duration ? Math.round(t.t / E.src.duration * 1000) : 0) +
      '<label class="soc-l" for="scW">Words</label><textarea class="soc-in" id="scW" maxlength="' + M.TITLE_MAX + '" placeholder="Press Enter to choose where a line breaks">' + esc(t.title) + '</textarea>' + (fun ? '<details><summary class="soc-n" style="cursor:pointer">Add an emoji</summary><div class="soc-emo">' + M.EMOJI.map(function (e) { return '<button type="button" data-em="' + e + '" aria-label="' + e + '"><img alt="" loading="lazy" src="' + M.emoSrc(e) + '"></button>'; }).join('') + '</div></details>' : '<p class="soc-n">Tap a word to make it yellow.</p><div class="soc-w" id="scH"></div>') + '<p class="soc-err" id="scTe" role="status"></p>' +
      range('scZ', 'Text size', 50, M.TPL[t.tpl].smax, Math.min(t.size, M.TPL[t.tpl].smax)) + (fun ? range('scP', 'Height of the words', 0, 100, t.pos) : '') + range('scK', 'Zoom the picture', 100, 300, Math.round(t.z * 100)) + range('scXx', 'Move left or right', -100, 100, Math.round(t.fx * 100)) + range('scY', 'Move up or down', -100, 100, Math.round(t.fy * 100)) + range('scO', '', 0.1, 1, t.hold, 0.1) +
      '<div class="soc-g"><figure><canvas id="g34" width="270" height="360"></canvas><figcaption>Instagram grid</figcaption></figure><figure><canvas id="g45" width="270" height="338"></canvas><figcaption>Feed post</figcaption></figure><figure><canvas id="g916" width="270" height="480"></canvas><figcaption>Facebook grid</figcaption></figure></div></div></div></div>'; }
  function capHtml() { var E = S.E, one = E.accounts.filter(function (a) { return a.id === E.chan; })[0], o = one ? E.per[one.id] || {} : {}, ig = E.accounts.some(function (a) { return a.platform === 'instagram'; }), tt = E.accounts.some(function (a) { return a.platform === 'tiktok'; });
    return '<div class="soc-card"><h3>Caption</h3>' + (E.accounts.length > 1 ? '<div class="soc-row" role="group" aria-label="Caption for"><button type="button" class="soc-b sm" data-cc="" aria-pressed="' + !one + '">Every channel</button>' + E.accounts.map(function (a) { return '<button type="button" class="soc-b sm" data-cc="' + esc(a.id) + '" aria-pressed="' + (one === a) + '">' + esc(CH[a.platform]) + (E.per[a.id] ? ' (own)' : '') + '</button>'; }).join('') + '</div>' : '') +
      (one ? '' : '<label class="soc-l" for="scA">What\u2019s it about? (for a suggestion)</label><div class="soc-row" style="flex-wrap:nowrap"><input class="soc-in" id="scA" maxlength="1500" value="' + esc(E.about || '') + '"><button type="button" class="soc-b sm" id="scAi" style="flex:none;min-height:44px">Suggest</button></div>') +
      '<label class="soc-l" for="scC">' + (one ? 'Caption for ' + esc(CH[one.platform]) + ' only' : 'Caption') + '</label><textarea class="soc-in" id="scC" maxlength="5000">' + esc(one && o.caption != null ? o.caption : E.caption) + '</textarea><label class="soc-l" for="scG">Hashtags</label><input class="soc-in" id="scG" maxlength="1000" autocapitalize="none" value="' + esc(one && o.tags != null ? o.tags : E.tags) + '">' + (one && E.per[one.id] ? '<p style="margin:10px 0 0"><button type="button" class="soc-b sm" id="scU">Use the same as every channel</button></p>' : '') +
      (one || !(ig || tt) ? '' : (S.boot.partners.length ? '<span class="soc-l">Tag a regular partner</span><div class="soc-row">' + S.boot.partners.map(function (p) { return '<button type="button" class="soc-b sm" data-pt="' + p.id + '">' + esc(p.name) + '</button>'; }).join('') + '</div>' : '') + (ig ? '<label class="soc-l" for="scMi">Tag on Instagram</label><input class="soc-in" id="scMi" autocapitalize="none" placeholder="@username" value="' + esc(E.mentions.instagram) + '">' : '') + (tt ? '<label class="soc-l" for="scMt">Tag on TikTok</label><input class="soc-in" id="scMt" autocapitalize="none" placeholder="@username" value="' + esc(E.mentions.tiktok) + '">' : '') + '<p class="soc-n">GHL can\u2019t add Instagram collaborators, or tag pages on Facebook and LinkedIn. Add those in the app once it\u2019s posted.</p>') + '</div>'; }

  var painting = 0;
  function paint() { if (painting) return; painting = requestAnimationFrame(function () { painting = 0; draw(); }); }
  function draw() {
    var E = S.E; if (!E || !S.el.isConnected) return; var c = $('#scS'), t = E.th;
    if (c) { var r = M.draw(c, t, E.src, E.sw, E.sh); E.sp = r; E.fits = r.ok; $('#scTe').textContent = r.ok ? '' : 'That\u2019s too long to fit neatly. Try fewer words.'; $('#scXx').disabled = r.spareX < 1; $('#scY').disabled = r.spareY < 1; $('#scOL').textContent = 'Shows for ' + (+t.hold).toFixed(1) + ' seconds at the start on Facebook and TikTok';
      $('#g34').getContext('2d').drawImage(c, 0, 240, 1080, 1440, 0, 0, 270, 360); $('#g45').getContext('2d').drawImage(c, 0, 285, 1080, 1350, 0, 0, 270, 338); $('#g916').getContext('2d').drawImage(c, 0, 0, 1080, 1920, 0, 0, 270, 480); }
    clearTimeout(draw.t); draw.t = setTimeout(preview, 150);
  }
  function preview() { var E = S.E, b = E && $('#scPv'); if (E && $('#scWarn')) $('#scWarn').innerHTML = warnings().map(function (w) { return '<p class="soc-warn">' + esc(w) + '</p>'; }).join(''); if (!b) return;
    var c = $('#scS'), th = '', th45 = ''; if (c) { var s = document.createElement('canvas'); s.width = 270; s.height = 480; s.getContext('2d').drawImage(c, 0, 0, 270, 480); th = s.toDataURL('image/jpeg', 0.8); var f = document.createElement('canvas'); M.fitTo(f, c, 270, Math.round(270 * (E.sh || 1920) / (E.sw || 1080))); th45 = f.toDataURL('image/jpeg', 0.8); }
    b.innerHTML = E.accounts.map(function (a) { var front = a.platform === 'facebook' || a.platform === 'tiktok'; return '<article><b>' + esc(CH[a.platform]) + '</b>' + (a.name ? '<div class="soc-n" style="margin:0">' + esc(a.name) + '</div>' : '') + '<img alt="" src="' + esc(c ? (front ? th45 : th) : E.obj || E.url) + '"><p>' + (esc(words(a)) || '<span class="soc-n">No caption</span>') + '</p></article>'; }).join(''); }
  function chips() { var b = $('#scH'), t = S.E.th; if (!b) return; b.innerHTML = [].concat.apply([], M.lines(t)).map(function (o) { return '<button type="button" data-hi="' + o.i + '" aria-pressed="' + (t.hi.indexOf(o.i) > -1) + '">' + esc(M.quotes(o.w)[1] || o.w) + '</button>'; }).join('');
    all('[data-hi]').forEach(function (x) { x.onclick = function () { var i = +x.dataset.hi, k = t.hi.indexOf(i); if (k > -1) t.hi.splice(k, 1); else t.hi.push(i); x.setAttribute('aria-pressed', String(k < 0)); stale(); paint(); }; }); }
  function bind() {
    var E = S.E, t = E.th, on = function (q, f, ev) { var x = $(q); if (x) x[ev || 'oninput'] = function () { E.touched = true; f(x); }; };
    $('#scX').onclick = function () { if (S.busy) { if (!confirm('Stop and close?')) return; S.stop = true; } else if (E.touched && !confirm('Close without saving? Tap Save draft first to keep it.')) return; idle(); var id = E.id; drop(); if (id) detail(id); else refresh(); };
    $('#scF').onchange = function () { var f = this.files[0]; this.value = ''; if (f) pick(f); };
    all('[data-k]').forEach(function (b) { b.onclick = function () { E.kind = b.dataset.k; E.touched = true; tidyAcc(); composer(); }; });
    all('[data-ac]').forEach(function (b) { b.onclick = function () { var a = S.boot.accounts.filter(function (x) { return x.id === b.dataset.ac; })[0], i = E.accounts.findIndex(function (x) { return x.id === a.id; }); if (i > -1) E.accounts.splice(i, 1); else E.accounts.push({ id: a.id, platform: a.platform, name: a.name }); if (E.chan === a.id) E.chan = ''; E.touched = true; composer(); }; });
    all('[data-w]').forEach(function (b) { b.onclick = function () { E.at = b.dataset.w === 'now' ? '' : E.at || local(Math.ceil((Date.now() + 36e5) / 9e5) * 9e5); E.touched = true; composer(); }; });
    on('#scAt', function (x) { E.at = x.value || E.at; });
    // thumbnail
    all('[data-tp]').forEach(function (b) { b.onclick = function () { t.tpl = b.dataset.tp; t.size = 100; stale(); composer(); }; });
    var words1 = function () { stale(); chips(); M.emoLoad(t.title).then(paint, function (e) { toast(e.message, true); }); paint(); };
    on('#scW', function (x) { t.title = x.value; words1(); });
    all('[data-em]').forEach(function (b) { b.onclick = function () { var x = $('#scW'), i = x.selectionStart, v = x.value; if (v.length + 2 > M.TITLE_MAX) return; x.value = v.slice(0, i) + b.dataset.em + v.slice(x.selectionEnd); x.selectionStart = x.selectionEnd = i + b.dataset.em.length; t.title = x.value; words1(); }; });
    on('#scT', function (x) { if (E.src && E.src.duration) { t.t = x.value / 1000 * E.src.duration; stale(); seek(t.t); } });
    var sl = function (q, f) { on(q, function (x) { f(+x.value); stale(); paint(); }); }; sl('#scZ', function (v) { t.size = v; }); sl('#scP', function (v) { t.pos = v; }); sl('#scK', function (v) { t.z = v / 100; }); sl('#scXx', function (v) { t.fx = v / 100; }); sl('#scY', function (v) { t.fy = v / 100; }); sl('#scO', function (v) { t.hold = v; });
    var c = $('#scS'), d = null; if (c) { // on a phone a swipe up or down scrolls the page (touch-action: pan-y); sideways moves the picture
      c.onpointerdown = function (e) { d = [e.clientX, e.clientY, t.fx, t.fy]; c.setPointerCapture(e.pointerId); }; c.onpointerup = c.onpointercancel = function () { d = null; };
      c.onpointermove = function (e) { if (!d || !E.sp) return; var k = 1080 / c.clientWidth, lim = function (v) { return Math.max(-1, Math.min(1, v)); }; if (E.sp.spareX >= 1) t.fx = lim(d[2] + (e.clientX - d[0]) * k / E.sp.spareX); if (E.sp.spareY >= 1 && e.pointerType === 'mouse') t.fy = lim(d[3] - (e.clientY - d[1]) * k / E.sp.spareY); $('#scXx').value = t.fx * 100; $('#scY').value = t.fy * 100; stale(); paint(); };
      chips(); M.fonts().then(function () { return M.emoLoad(t.title); }).then(paint, function (e) { toast(e.message, true); }); }
    // caption
    var own = function (k) { return function (x) { if (E.chan) { var o = E.per[E.chan] || (E.per[E.chan] = {}); o[k] = x.value; } else E[k] = x.value; paint(); }; }; on('#scC', own('caption')); on('#scG', own('tags')); on('#scA', function (x) { E.about = x.value; }); on('#scMi', function (x) { E.mentions.instagram = x.value; paint(); }); on('#scMt', function (x) { E.mentions.tiktok = x.value; paint(); });
    all('[data-cc]').forEach(function (b) { b.onclick = function () { E.chan = b.dataset.cc; composer(); }; }); if ($('#scU')) $('#scU').onclick = function () { delete E.per[E.chan]; E.touched = true; composer(); };
    all('[data-pt]').forEach(function (b) { b.onclick = function () { var p = S.boot.partners.filter(function (x) { return String(x.id) === b.dataset.pt; })[0]; ['instagram', 'tiktok'].forEach(function (k) { if (p[k] && E.mentions[k].split(/[\s,@]+/).indexOf(p[k]) < 0) E.mentions[k] = (E.mentions[k] + ' @' + p[k]).trim(); }); E.touched = true; composer(); }; });
    if ($('#scAi')) $('#scAi').onclick = function () { var b = this; if ((E.caption || E.tags) && !confirm('Replace the caption and hashtags with a suggestion?')) return; b.disabled = true; b.textContent = 'Writing\u2026'; API({ op: 'ai', about: E.about || '', title: t.title }).then(function (r) { if (S.E !== E) return; E.caption = r.caption; E.tags = r.tags; E.touched = true; composer(); }).catch(function (e) { b.disabled = false; b.textContent = 'Suggest'; toast(e.message, true); }); };
    paint();
  }
  function end() { var b = $('#scEnd'), E = S.E, pub = S.boot.level === 'pub'; if (!b) return;
    if (S.busy) { b.innerHTML = '<p class="soc-n" style="margin:0 0 8px" role="status"><span id="scBt">' + esc(S.busy) + '</span> Keep this screen open.</p><progress id="scBp" max="1"></progress>'; return; }
    b.innerHTML = '<div class="soc-row"><button type="button" class="soc-b go" id="scGo">' + (!pub ? 'Send for approval' : E.at ? 'Schedule' : 'Post now') + '</button><button type="button" class="soc-b" id="scDr">Save draft</button></div>';
    $('#scDr').onclick = function () { save(false); }; $('#scGo').onclick = ask; }
  function busy(t, f) { S.busy = t; if (!$('#scBp')) end(); if ($('#scBt')) $('#scBt').textContent = t; var p = $('#scBp'); if (p) { if (f == null) p.removeAttribute('value'); else p.value = f; } } function idle() { S.busy = false; if (S.E) end(); }
  window.addEventListener('beforeunload', function (e) { if (S.busy || (S.E && S.E.touched)) e.preventDefault(); });

  function ask() { // the last look before it goes
    var E = S.E, pub = S.boot.level === 'pub', at = E.at ? fromLocal(E.at) : null, e = !(E.file || E.url) ? 'Add a photo or video.' : !E.accounts.length ? 'Pick at least one channel.' : needThumb() && !M.lines(E.th).length ? 'Add the words for the thumbnail.' : needThumb() && E.fits === false ? 'The thumbnail words are too long. Try fewer.' : needThumb() && !E.src ? 'The video is still loading. Try again in a moment.' : E.at && (!at || at < new Date()) ? 'That time has already passed. Pick a later one.' : E.kind === 'story' && warnings().length ? warnings()[0] : '';
    if (e) return toast(e, true);
    var names = E.accounts.map(function (a) { return CH[a.platform]; }), stuck = names.filter(function (n) { return n === 'Instagram' || n === 'TikTok'; }).filter(function (x, i, l) { return l.indexOf(x) === i; });
    $('#scEnd').innerHTML = '<p style="margin:0 0 6px"><b>' + (pub ? '' : 'Send for approval: ') + esc(KIND[E.kind]) + ' to ' + esc(names.join(', ')) + ', ' + (at ? esc(when(at)) : pub ? 'now' : 'as soon as it\u2019s approved') + '.</b></p><p class="soc-n" style="margin:0 0 10px">' + (S.boot.live ? (stuck.length ? stuck.join(' and ') + ' posts can\u2019t be deleted from GHL once they\u2019re out, only in the app.' : 'Check the words and picture once more.') : 'Posting is switched off, so this is a test. Nothing will reach a channel.') + '</p><div class="soc-row"><button type="button" class="soc-b go" id="scYes">' + (!pub ? 'Yes, send it' : at ? 'Yes, schedule it' : 'Yes, post it now') + '</button><button type="button" class="soc-b" id="scNo">Go back</button></div>';
    $('#scNo').onclick = end; $('#scYes').onclick = function () { save(true); }; $('#scYes').focus();
  }
  function put(blob, ext, label) { return API({ op: 'upload', ext: ext }).then(function (u) { return new Promise(function (ok, no) { var x = new XMLHttpRequest(); x.open('PUT', u.url); x.setRequestHeader('content-type', ext === 'mp4' ? 'video/mp4' : 'image/jpeg');
    x.upload.onprogress = function (e) { if (S.stop) return x.abort(); if (e.lengthComputable) busy(label, e.loaded / e.total); }; x.onload = function () { if (x.status < 300) return ok(u.path); var m = ''; try { m = JSON.parse(x.responseText).message; } catch (e) {} no(new Error(/size|large/i.test(m) ? 'The file is too big for AMA OS\u2019s storage. Tell Tate.' : 'The upload didn\u2019t finish. ' + (m || 'Try again.'))); };
    x.onerror = function () { no(new Error('The upload stopped. Check your connection and try again.')); }; x.onabort = function () { var e = new Error('Stopped.'); e.stopped = true; no(e); }; x.send(blob); }); }); }
  async function save(submit) {
    var E = S.E, L = S.boot.limit, stop = function () { return S.stop || S.E !== E; }; if (S.busy) return; S.stop = false;
    var vid = E.m.type === 'video', thumb = needThumb() && E.src, front = E.accounts.some(function (a) { return a.platform === 'facebook' || a.platform === 'tiktok'; });
    try {
      busy('Saving\u2026'); S.el.querySelectorAll('.soc-card').forEach(function (x) { x.inert = true; x.style.opacity = '.6'; });
      var cv = null; if (thumb) { await M.fonts(); await M.emoLoad(E.th.title); cv = document.createElement('canvas'); M.draw(cv, E.th, E.src, E.sw, E.sh); }
      if (E.file && !E.m.path) {
        if (E.raw) { var c = await M.video(E.file, { maxBytes: L.maxMb * 1048576, stop: stop, onProgress: function (f) { busy('Getting the video ready\u2026', f); } }); E.file = c.blob; E.raw = false; E.m.w = c.w; E.m.h = c.h; }
        E.m.path = await put(E.file, vid ? 'mp4' : 'jpg', vid ? 'Uploading the video\u2026' : 'Uploading the photo\u2026'); }
      if (thumb && !E.m.cover) E.m.cover = await put(await M.jpeg(cv), 'jpg', 'Uploading the thumbnail\u2026');
      if (submit && thumb && front && !E.m.front) { // only made when it's really going out: it takes the longest
        if (!E.file) { busy('Fetching the video\u2026'); var r = await fetch(E.url); if (!r.ok) throw new Error('Could not fetch the video. Open the post again.'); E.file = await r.blob(); }
        var o = await M.video(E.file, { thumb: cv, hold: +E.th.hold, maxBytes: L.maxMb * 1048576, stop: stop, onProgress: function (f) { busy('Adding the thumbnail for Facebook and TikTok\u2026', f); } }); E.m.hold = o.hold;
        E.m.front = await put(o.blob, 'mp4', 'Uploading the Facebook and TikTok version\u2026'); }
      busy('Saving\u2026'); var at = E.at ? fromLocal(E.at) : null;
      var res = await API({ op: 'save', go: submit ? 'submit' : 'draft', id: E.id || undefined, rev: E.rev, at: at ? at.toISOString() : '', post: { kind: E.kind, accounts: E.accounts, caption: E.caption, tags: E.tags, per: E.per, mentions: E.mentions, media: E.m, thumb: E.th } });
      if (S.E !== E) return; E.touched = false; idle(); if (!submit) { E.id = res.post.id; E.rev = res.post.rev; composer(); return toast('Draft saved.'); }
      drop(); toast(res.post.status === 'waiting' ? 'Sent to Laurie and Mark.' : at ? 'Scheduled for ' + when(at) + '.' : 'It goes out in the next minute.'); S.posts = null; focusSet(res.post.id); detailDraw(res.post);
    } catch (e) { S.busy = false; if (S.E === E) { composer(); if (!e.stopped) toast(e.message || 'Something went wrong.', true); } }
  }
  window.AMA_SOCIAL = { open: open };
})();
