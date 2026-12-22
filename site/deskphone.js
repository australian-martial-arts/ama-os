/* 18 Dec 2026 (Tate: "set up the call button to call the phone and connect it to the voip"; the desk phones are Yealink SIP-T54W;
   "add option for softphone too"; "make it so when u press call, you can pick"; "we have 2, let me set up multiple and give them names";
   "can i set up for everyone so its the same for ip address").
   Pressing a Call link in AMA OS asks how to call: one of the named Yealink desk phones (Action URI over the office network), a softphone
   on this computer (sip: link, e.g. MicroSIP signed in to the same VoIP account), or this device's own phone app (tel:).
   The office phones are set once for everyone by an owner (kept in AMA OS); a computer can add its own extra phones and remember a choice
   (kept in this browser). A computer with nothing set up keeps the plain Call link, unless an owner turns on "use on every computer". */
(function () {
  var K = 'amaDeskPhone', KS = 'amaDeskShared';
  var SH = (function () { try { return JSON.parse(localStorage.getItem(KS) || 'null') || { phones: [] }; } catch (e) { return { phones: [] }; } })();
  function loadShared() {
    if (!window.AMAOS_FN) return Promise.resolve(SH);
    return window.AMAOS_FN('amaos-conn', { act: 'phones' }).then(function (r) { if (r && r.ok) { SH = { phones: r.phones || [], all: !!r.all, intl: !!r.intl, ips: r.ips || [], ip: r.ip || '', here: !!r.here, by: r.by || '', canEdit: !!r.canEdit }; localStorage.setItem(KS, JSON.stringify(SH)); } return SH; }, function () { return SH; });
  }
  setTimeout(function () { loadShared(); }, 4000); setInterval(function () { if (document.visibilityState === 'visible') loadShared(); }, 300000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') loadShared(); }); window.addEventListener('online', function () { loadShared(); });
  /* "u need to be on the wifi or it doesnt show up": desk phones only from the office's internet address (when an owner has set one). */
  function here() { return !(SH.ips && SH.ips.length) || !!SH.here; }

  function get() {
    try { var p = JSON.parse(localStorage.getItem(K) || 'null'); if (!p) return null;
      if (!p.phones) { p.phones = p.ip ? [{ name: 'Desk phone', ip: p.ip, https: !!p.https, popup: !!p.popup }] : []; delete p.ip; delete p.https; delete p.popup; delete p.mode; }
      var fix = function (v) { if (v === 'desk') return p.phones.length ? 'desk:l:0' : ''; var m = /^desk:(\d+)$/.exec(v || ''); return m ? 'desk:l:' + m[1] : v; };
      p.pick = fix(p.pick) || 'ask'; p.last = fix(p.last); return p; } catch (e) { return null; } }
  function put(p) { if (p) localStorage.setItem(K, JSON.stringify(p)); else localStorage.removeItem(K); }
  /* What this computer does: its own settings, or (nothing set up here) everyone's phones when an owner has turned that on. */
  function eff() { var p = get(); if (p) return p; return SH.all && SH.phones && SH.phones.length ? { pick: 'ask', phones: [] } : null; }
  /* Every phone this computer can use: everyone's first, then this computer's own. */
  function allPhones(p) { var out = []; (SH.phones || []).forEach(function (ph, i) { out.push({ key: 'desk:s:' + i, ph: ph, shared: true }); }); ((p && p.phones) || []).forEach(function (ph, i) { out.push({ key: 'desk:l:' + i, ph: ph }); }); return out; }
  function phoneBy(key, p) { var m = /^desk:([sl]):(\d+)$/.exec(key || ''); if (!m) return null; return (m[1] === 's' ? (SH.phones || []) : ((p && p.phones) || []))[+m[2]] || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(raw, p) {
    var n = String(raw || '').replace(/[^\d+]/g, '');
    if (/^\+61/.test(n)) n = '0' + n.slice(3); else if (/^61\d{9}$/.test(n)) n = '0' + n.slice(2);
    n = n.replace(/\+/g, '');
    if (p && p.intl && /^0\d{9}$/.test(n)) n = '+61' + n.slice(1);
    return n;
  }
  function host(ip) { return String(ip || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); }
  /* 22 Dec 2026 (Tate: a second call locks the phone's sign-in page for 3 minutes): Yealink's guide says the phone only asks again
     "if the web browser does not remember the user name and password". So the login rides along on the first call from this browser
     tab only; later calls send none and the browser's remembered sign-in is used, instead of a fresh sign-in each call.
     Tate's and Mark's logins first, while it's tested on the desk phones. */
  function deskTry() { try { var f = (window.AMAOS_ME && window.AMAOS_ME().name || '').split(' ')[0].toLowerCase(); return f === 'tate' || f === 'mark'; } catch (e) { return false; } }
  function url(ph, n) { // 18 Dec 2026: a phone's limited "user" login rides along, so staff never see the sign-in box
    var ak = 'amaDeskAuth:' + host(ph.ip), once = deskTry(), sent = false; try { sent = once && sessionStorage.getItem(ak) === '1'; } catch (e) {}
    var cr = ph.user && ph.pw && !sent ? encodeURIComponent(ph.user) + ':' + encodeURIComponent(ph.pw) + '@' : '';
    if (cr && once) { try { sessionStorage.setItem(ak, '1'); } catch (e) {} }
    return (ph.https ? 'https://' : 'http://') + cr + host(ph.ip) + '/servlet?key=number=' + encodeURIComponent(n); }
  function toast(t) { if (window.AMAOS_TOAST) window.AMAOS_TOAST(t, null, 7000); }
  function popup(u) { var w = window.open(u, 'amaDeskDial', 'width=420,height=280'); if (w) setTimeout(function () { try { w.close(); } catch (e) {} }, 8000); return !!w; }
  function phName(ph) { return String(ph && ph.name || '').trim() || 'Desk phone'; }

  /* Ring out on a Yealink. cb(ok, error) for the setup test; without cb a note shows. */
  function deskDial(raw, ph, intl, cb) {
    if (!ph || !ph.ip) { setup(); return; } var n = num(raw, { intl: intl }); if (!n) return; var u = url(ph, n);
    /* 22 Dec 2026 (Tate: "if i do more than 1 request to the phones via remote control it locks us out"): one request per phone at a time.
       Only an accidental double press (within 4 seconds) is stopped; calling someone else after a no-answer always goes through. */
    var lk = 'amaDeskLast:' + host(ph.ip), last = Number(localStorage.getItem(lk) || 0), wait = 4000 - (Date.now() - last);
    if (wait > 0) { var msg = phName(ph) + ' was just sent this call.'; if (cb) cb(false, msg); else toast(msg); return; }
    localStorage.setItem(lk, String(Date.now()));
    /* 18 Dec 2026: always through a small window. Calling the phone straight from the AMA OS page made Chrome mark AMA OS
       "not secure" (the phone's own certificate isn't trusted, so it counted as content with certificate errors). */
    var ok = popup(u); if (cb) cb(ok, ok ? '' : 'The browser blocked the small window. Allow pop-ups for AMA OS.');
    if (!ok && !cb) { toast('The browser blocked the small window. Allow pop-ups for AMA OS, then press Call again.'); return; }
    if (!cb) toast('Calling ' + n + ' on ' + phName(ph) + '. Pick up the handset, or it goes to speaker.');
  }
  function softDial(raw, p) { var n = num(raw, p); if (!n) return; window.location.href = ((p && p.scheme) || 'sip') + ':' + n; }
  function appDial(raw) { window.location.href = 'tel:' + String(raw || '').replace(/[^\d+]/g, ''); }
  function intlOf(p) { return p && p.intl != null ? !!p.intl : !!SH.intl; }
  function callWith(how, raw) { var p = eff() || {};
    if (/^desk:/.test(how || '')) { var ph = phoneBy(how, p); if (!ph) { setup(); return; } deskDial(raw, ph, intlOf(p)); }
    else if (how === 'soft') { softDial(raw, { scheme: p.scheme, intl: intlOf(p) }); toast('Calling on the softphone.'); }
    else appDial(raw); }

  /* The little menu beside the Call link. */
  function closeMenu() { var m = document.getElementById('amaCallPick'); if (m) m.remove(); document.removeEventListener('keydown', menuKey, true); }
  function menuKey(e) { var m = document.getElementById('amaCallPick'); if (!m) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); return; }
    var b = m.querySelector('[data-k="' + e.key + '"]'); if (b) { e.preventDefault(); e.stopPropagation(); b.click(); } }
  function menu(a, raw, shown) {
    closeMenu(); var p = eff() || { phones: [] };
    var hh = here(), opts = allPhones(p).map(function (x) { return [x.key, phName(x.ph), hh ? 'Yealink desk phone' + (x.shared ? '' : ', this computer only') : 'Only on the office wifi', !hh]; });
    if (!opts.length) opts.push(['desk:new', 'Desk phone', 'Not set up yet']);
    opts.push(['soft', 'Softphone', 'MicroSIP or similar on this computer'], ['app', 'Phone app', 'This device\u2019s own calling app']);
    var last = opts.some(function (o) { return o[0] === p.last && !o[3]; }) ? p.last : (opts.filter(function (o) { return !o[3]; })[0] || opts[0])[0];
    var m = document.createElement('div'); m.id = 'amaCallPick'; m.setAttribute('role', 'menu');
    m.style.cssText = 'position:fixed;z-index:10000;min-width:250px;max-width:300px;background:var(--card,#fff);color:var(--ink,#1b1b1b);border:1px solid rgba(0,0,0,.12);border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:8px;font-size:14px';
    m.innerHTML = '<div style="padding:4px 8px 8px;font-weight:700">Call ' + esc(shown) + '</div>' + opts.map(function (o, i) {
      return '<button type="button" role="menuitem" data-how="' + o[0] + '" data-k="' + (i + 1) + '"' + (o[3] ? ' disabled' : '') + ' style="display:flex;gap:10px;align-items:center;width:100%;text-align:left;border:0;border-radius:8px;padding:8px;' + (o[3] ? 'opacity:.45;cursor:default;' : 'cursor:pointer;') + 'background:' + (o[0] === last ? 'rgba(29,107,58,.12)' : 'transparent') + ';color:inherit;font:inherit">' +
        '<span style="flex:none;width:22px;height:22px;border-radius:6px;background:rgba(0,0,0,.07);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700">' + (i + 1) + '</span>' +
        '<span><b style="display:block">' + esc(o[1]) + '</b><span style="font-size:12px;opacity:.7">' + esc(o[2]) + '</span></span></button>'; }).join('') +
      '<label style="display:flex;gap:6px;align-items:center;padding:8px 8px 2px;font-size:13px"><input type="checkbox" data-keep> Always use my choice on this computer</label>' +
      '<button type="button" data-set style="border:0;background:none;color:var(--brand,#1d6b3a);cursor:pointer;padding:4px 8px;font:inherit;font-size:13px">Phone settings\u2026</button>';
    document.body.appendChild(m);
    var r = a.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
    m.style.top = (r.bottom + h + 8 < window.innerHeight ? r.bottom + 4 : Math.max(8, r.top - h - 4)) + 'px';
    Array.prototype.forEach.call(m.querySelectorAll('[data-how]'), function (b) { b.onclick = function () {
      var how = b.dataset.how, keep = m.querySelector('[data-keep]').checked; closeMenu(); if (how === 'desk:new') { setup(); return; }
      var q = get() || { pick: 'ask', phones: [] }; q.last = how; if (keep) q.pick = how; put(q); callWith(how, raw); }; });
    m.querySelector('[data-set]').onclick = function () { closeMenu(); setup(); };
    document.addEventListener('keydown', menuKey, true);
    setTimeout(function () { var f = m.querySelector('[data-how="' + last + '"]'); if (f) f.focus(); }, 20);
  }
  document.addEventListener('mousedown', function (e) { var m = document.getElementById('amaCallPick'); if (m && !m.contains(e.target)) closeMenu(); }, true);
  window.addEventListener('scroll', function (e) { var m = document.getElementById('amaCallPick'); if (m && !m.contains(e.target)) closeMenu(); }, true);

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var a = e.target && e.target.closest && e.target.closest('a[href^="tel:"]'); if (!a) return;
    // 20 Dec 2026 (Tate: "update all call buttons to show options for the desk phones and stuff"): every Call link asks how to call,
    // on every computer and phone; away from the office wifi the desk phones show greyed out, and the softphone and phone app still work
    var p = eff() || { pick: 'ask', phones: [] }, raw = decodeURIComponent(String(a.getAttribute('href') || '').slice(4));
    if (!here()) loadShared();
    e.preventDefault();
    if (p.pick && p.pick !== 'ask' && (p.pick === 'soft' || p.pick === 'app' || (here() && phoneBy(p.pick, p)))) { callWith(p.pick, raw); return; }
    var t = String(a.textContent || '').trim(); menu(a, raw, /\d/.test(t) ? t : raw);
  });

  var INP = 'width:100%;padding:8px 10px;border:1px solid #bbb;border-radius:8px;font-size:15px;box-sizing:border-box';
  function phoneRows(list, tag, canEdit) {
    return list.map(function (ph, i) { var dis = canEdit ? '' : ' disabled'; return '<div data-' + tag + ' style="border:1px solid rgba(0,0,0,.12);border-radius:10px;padding:10px 12px;margin:0 0 8px">' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label style="display:block;font-weight:600;margin:0 0 2px">Name</label><input data-nm value="' + esc(ph.name || '') + '" placeholder="e.g. Front desk" style="' + INP + '"' + dis + '></div>' +
      '<div><label style="display:block;font-weight:600;margin:0 0 2px">IP address</label><input data-ip value="' + esc(ph.ip || '') + '" placeholder="192.168.1.50" style="' + INP + '"' + dis + '></div></div>' +
      '<label style="display:flex;gap:8px;align-items:center;margin:8px 0 0"><input type="checkbox" data-https' + (ph.https ? ' checked' : '') + dis + '> Its web page uses https</label>' +
      '<input type="checkbox" data-pop hidden' + (ph.popup ? ' checked' : '') + dis + '>' +
      (canEdit ? '<details style="margin:8px 0 0"' + (ph.user ? ' open' : '') + '><summary style="cursor:pointer">Phone login (only if the phone asks for one when you call)</summary>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0 0"><div><label style="display:block;font-weight:600;margin:0 0 2px">Username</label><input data-us value="' + esc(ph.user || '') + '" placeholder="user" autocomplete="off" style="' + INP + '"></div>' +
        '<div><label style="display:block;font-weight:600;margin:0 0 2px">Password</label><input data-pw type="password" value="" placeholder="' + (ph.haspw || ph.pw ? 'Saved. Leave blank to keep' : '') + '" autocomplete="new-password" style="' + INP + '"></div></div>' +
        '<p style="font-size:12px;opacity:.75;margin:4px 0 0">Use the phone\u2019s limited <b>user</b> login, never admin. Staff never see it. Clear the username to remove it.</p></details>'
        : (ph.user ? '<p style="font-size:12px;opacity:.75;margin:6px 0 0">Phone login saved by an owner.</p>' : '')) +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 0"><button type="button" data-testw="' + tag + ':' + i + '" class="chip">Test</button><span style="flex:1"></span>' +
      (canEdit ? '<button type="button" data-rm="' + tag + ':' + i + '" class="chip">Remove</button>' : '') + '</div></div>'; }).join('');
  }
  function setup() {
    var old = document.getElementById('amaDesk'); if (old) old.remove();
    var p = get() || { pick: 'ask', phones: [] };
    var o = document.createElement('div'); o.id = 'amaDesk';
    o.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:40px 12px';
    o.innerHTML = '<div role="dialog" aria-label="Calls from this computer" style="background:var(--card,#fff);color:var(--ink,#1b1b1b);max-width:620px;width:100%;border-radius:14px;padding:20px 22px;box-shadow:0 10px 40px rgba(0,0,0,.3);font-size:14px;line-height:1.45">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:18px">Calls from this computer</b><button type="button" data-x style="border:0;background:none;font-size:22px;cursor:pointer;color:inherit" aria-label="Close">&times;</button></div>' +
      '<p style="margin:6px 0 10px">How Call buttons in AMA OS work. The office phones are the same on every computer; the rest is just this computer.</p>' +
      '<label style="display:block;font-weight:600;margin:0 0 2px">When I press Call (this computer)</label><select data-pick style="' + INP + '"></select>' +
      '<h4 style="margin:16px 0 4px">Office desk phones (everyone)</h4><div data-shnote style="margin:0 0 6px;font-size:13px;opacity:.8"></div>' +
      '<details style="margin:0 0 8px"><summary style="cursor:pointer">Set up each phone first (once)</summary><ol style="margin:8px 0 0 18px;padding:0">' +
      '<li>On the phone press <b>OK</b> (or Menu, Status) to see its <b>IP address</b>, e.g. 192.168.1.50. Ask whoever runs the router to keep that address fixed for the phone.</li>' +
      '<li>On a computer open that address in a browser and sign in to the phone (admin).</li>' +
      '<li>Go to <b>Features, Remote Control</b> and put <b>any</b> (or each computer\u2019s IP address) in <b>Action URI Allow IP List</b>. Save.</li>' +
      '<li>The first time a computer dials, the phone asks <b>Allow remote control?</b> Press OK on the phone.</li></ol></details>' +
      '<div data-shared></div><div data-shedit></div>' +
      '<h4 style="margin:16px 0 4px">Extra phones on this computer only</h4><div data-local></div><button type="button" data-addl class="chip" style="margin:2px 0 0">+ Add a phone for this computer</button>' +
      '<h4 style="margin:16px 0 4px">Softphone (this computer)</h4><p style="margin:0 0 6px">Install a softphone such as <b>MicroSIP</b> and sign it in with the same SIP account as a desk phone (from GHL\u2019s phone settings). Let it handle call links when Windows asks.</p>' +
      '<label style="display:block;font-weight:600;margin:6px 0 2px">Link type</label><select data-scheme style="' + INP + '"><option value="sip"' + (p.scheme !== 'callto' ? ' selected' : '') + '>sip: (MicroSIP, Zoiper)</option><option value="callto"' + (p.scheme === 'callto' ? ' selected' : '') + '>callto:</option></select>' +
      '<h4 style="margin:16px 0 4px">Testing</h4>' +
      '<label style="display:block;font-weight:600;margin:0 0 2px">Test number (your own mobile)</label><input data-tn inputmode="tel" placeholder="04xx xxx xxx" style="' + INP + '">' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 0"><button type="button" data-t3 class="chip">Test softphone</button></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 0"><span style="flex:1"></span>' + (get() ? '<button type="button" data-off class="chip">Reset this computer</button>' : '') +
      '<button type="button" data-save class="chip" style="background:var(--brand,#1d6b3a);color:#fff">Save</button></div>' +
      '<p data-m style="margin:10px 0 0;min-height:1.2em"></p></div>';
    document.body.appendChild(o);
    var q = function (s) { return o.querySelector(s); }, m = q('[data-m]');
    var read = function (tag) { return Array.prototype.map.call(o.querySelectorAll('[data-' + tag + ']'), function (r) { return { name: r.querySelector('[data-nm]').value.trim(), ip: r.querySelector('[data-ip]').value.trim(), https: r.querySelector('[data-https]').checked, popup: r.querySelector('[data-pop]').checked, user: r.querySelector('[data-us]') ? r.querySelector('[data-us]').value.trim() : (r._ph && r._ph.user) || '', pw: (r.querySelector('[data-pw]') && r.querySelector('[data-pw]').value) || (r._ph && r._ph.pw) || '', haspw: !!(r._ph && r._ph.haspw) }; }).map(function (x) { if (!x.user) { x.pw = ''; x.haspw = false; } return x; }); };
    var drawPick = function (keep) { var v = keep || q('[data-pick]').value || p.pick, sh = SH.canEdit ? read('sh') : (SH.phones || []), lo = read('lo');
      var opt = [['ask', 'Ask me each time']].concat(sh.map(function (x, i) { return ['desk:s:' + i, 'Always ' + phName(x)]; }), lo.map(function (x, i) { return ['desk:l:' + i, 'Always ' + phName(x) + ' (this computer)']; }), [['soft', 'Always the softphone'], ['app', 'Always the phone app']]);
      if (!opt.some(function (x) { return x[0] === v; })) v = 'ask';
      q('[data-pick]').innerHTML = opt.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join(''); };
    var wire = function () {
      Array.prototype.forEach.call(o.querySelectorAll('[data-test],[data-testw]'), function (b) { b.onclick = function () { var t = (b.dataset.test || b.dataset.testw).split(':'); test(t[0], +t[1], b.hasAttribute('data-testw')); }; });
      Array.prototype.forEach.call(o.querySelectorAll('[data-rm]'), function (b) { b.onclick = function () { var t = b.dataset.rm.split(':'), l = read(t[0]); l.splice(+t[1], 1); draw(t[0], l); }; });
      Array.prototype.forEach.call(o.querySelectorAll('[data-nm]'), function (x) { x.oninput = function () { drawPick(); }; });
    };
    var draw = function (tag, list) { if (tag === 'sh') q('[data-shared]').innerHTML = phoneRows(list, 'sh', SH.canEdit); else q('[data-local]').innerHTML = phoneRows(list, 'lo', true);
      Array.prototype.forEach.call(o.querySelectorAll('[data-' + tag + ']'), function (r, i) { r._ph = list[i]; }); wire(); drawPick(); };
    var drawShared = function () {
      q('[data-shnote]').textContent = (here() ? '' : 'This computer isn\u2019t on the office Wi-Fi right now, so the desk phones are hidden here. ') + (SH.canEdit ? 'You can change these for everyone.' + (SH.by ? ' Last set by ' + SH.by + '.' : '') : (SH.phones && SH.phones.length ? 'Set by ' + (SH.by || 'an owner') + '. Ask an owner to change them.' : 'None yet. Ask an owner (Mark, Sarah, Hakan, Ridvan or Tate) to add the office phones.'));
      draw('sh', SH.phones && SH.phones.length ? SH.phones : (SH.canEdit ? [{ name: '', ip: '' }] : []));
      q('[data-shedit]').innerHTML = SH.canEdit ? '<button type="button" data-adds class="chip">+ Add an office phone</button>' +
        '<label style="display:flex;gap:8px;align-items:center;margin:10px 0 0"><input type="checkbox" data-all' + (SH.all ? ' checked' : '') + '> Use these on every computer (Call asks which phone, even where nobody has set this up)</label>' +
        '<label style="display:flex;gap:8px;align-items:center;margin:4px 0 0"><input type="checkbox" data-intl' + (SH.intl ? ' checked' : '') + '> Dial mobiles as +61 (only if 04\u2026 numbers don\u2019t connect)</label>' +
        '<label style="display:block;font-weight:600;margin:12px 0 2px">Office internet address (desk phones only show on the office Wi-Fi)</label><input data-ips value="' + esc((SH.ips || []).join(', ')) + '" placeholder="Leave empty to show them everywhere" style="' + INP + '">' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0 0"><button type="button" data-myip class="chip">Use this computer\u2019s address' + (SH.ip ? ' (' + esc(SH.ip) + ')' : '') + '</button><span style="font-size:12px;opacity:.75">Press this on a computer that\u2019s on the office Wi-Fi. Several addresses: separate with commas.</span></div>' : '';
      var mi = q('[data-myip]'); if (mi) mi.onclick = function () { if (!SH.ip) { m.textContent = 'Couldn\u2019t see this computer\u2019s address. Try again in a moment.'; loadShared(); return; } var cur = q('[data-ips]').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean); if (cur.indexOf(SH.ip) < 0) cur.push(SH.ip); q('[data-ips]').value = cur.join(', '); };
      var ad = q('[data-adds]'); if (ad) ad.onclick = function () { var l = read('sh'); l.push({ name: '', ip: '' }); draw('sh', l); };
    };
    var tn = function () { var n = q('[data-tn]').value; if (!num(n, {})) { m.textContent = 'Type your own mobile in Test number first.'; return ''; } return n; };
    var test = function (tag, i, pop) { var ph = read(tag)[i]; if (!ph) return; ph.popup = pop; if (!/^[\w.-]+(:\d+)?$/.test(host(ph.ip))) { m.textContent = 'Type ' + phName(ph) + '\u2019s IP address first.'; return; }
      var n = tn(); if (!n) return; var intl = q('[data-intl]') ? q('[data-intl]').checked : !!SH.intl;
      m.textContent = 'Sent ' + num(n, { intl: intl }) + ' to ' + phName(ph) + '\u2026 Did it start dialling? (If it asks "Allow remote control?", press OK on the phone.)';
      deskDial(n, ph, intl, function (ok, err) { if (!ok) m.textContent = err; else if (pop) { var r = o.querySelectorAll('[data-' + tag + ']')[i]; if (r && !r.querySelector('[data-pop]').disabled) r.querySelector('[data-pop]').checked = true; } }); };
    drawShared(); draw('lo', p.phones || []); drawPick(p.pick);
    loadShared().then(function () { if (document.body.contains(o)) { var keep = q('[data-pick]').value; drawShared(); drawPick(keep); } });
    q('[data-addl]').onclick = function () { var l = read('lo'); l.push({ name: '', ip: '' }); draw('lo', l); var nm = o.querySelectorAll('[data-lo] [data-nm]'); if (nm.length) nm[nm.length - 1].focus(); };
    q('[data-t3]').onclick = function () { var n = tn(); if (!n) return; m.textContent = 'Opening the softphone\u2026 Did it start dialling?'; softDial(n, { scheme: q('[data-scheme]').value, intl: !!SH.intl }); };
    q('[data-save]').onclick = function () {
      var lo = read('lo').filter(function (x) { return x.ip || x.name; }), sh = SH.canEdit ? read('sh').filter(function (x) { return x.ip || x.name; }) : null;
      var bad = lo.concat(sh || []).filter(function (x) { return !/^[\w.-]+(:\d+)?$/.test(host(x.ip)); })[0]; if (bad) { m.textContent = 'Type a proper IP address for ' + (bad.name || 'each phone') + ', or remove it.'; return; }
      var v = get() || {}; v.phones = lo; v.pick = q('[data-pick]').value; v.scheme = q('[data-scheme]').value; delete v.intl;
      var done = function () { put(v); o.remove(); toast('Saved.' + (sh ? ' Office phones updated for everyone.' : '')); };
      if (!sh) { done(); return; }
      var b = q('[data-save]'); b.disabled = true; m.textContent = 'Saving the office phones for everyone\u2026';
      window.AMAOS_FN('amaos-conn', { act: 'phonesset', phones: sh, all: q('[data-all]').checked, intl: q('[data-intl]').checked, ips: q('[data-ips]').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean) }).then(function (r) {
        b.disabled = false; if (!r || !r.ok) { m.textContent = (r && r.error) || 'The office phones didn\u2019t save. Try again.'; return; }
        SH = { phones: r.phones, all: r.all, intl: r.intl, ips: r.ips || [], ip: SH.ip, here: !(r.ips || []).length || (r.ips || []).indexOf(SH.ip) >= 0, by: 'you', canEdit: true }; localStorage.setItem(KS, JSON.stringify(SH)); done(); }, function () { b.disabled = false; m.textContent = 'No internet just now.'; }); };
    if (q('[data-off]')) q('[data-off]').onclick = function () { put(null); o.remove(); toast('Reset. This computer uses the office settings again.'); };
    q('[data-x]').onclick = function () { o.remove(); }; o.onclick = function (e) { if (e.target === o) o.remove(); };
  }
  window.AMA_DESKPHONE = { setup: setup, call: callWith, get: get, shared: function () { return SH; } };
})();
