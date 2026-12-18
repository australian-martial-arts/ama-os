/* 18 Dec 2026 (Tate: "set up the call button to call the phone and connect it to the voip"; the desk phones are Yealink SIP-T54W;
   "add option for softphone too"; "make it so when u press call, you can pick"; "we have 2, let me set up multiple and give them names").
   Pressing a Call link in AMA OS asks how to call: one of the named Yealink desk phones (Action URI over the office network), a softphone
   on this computer (sip: link, e.g. MicroSIP signed in to the same VoIP account), or this device's own phone app (tel:). A choice can be
   remembered per computer. Settings: Ctrl+K, "Desk phone or softphone for this computer". Kept in this browser only; a computer nobody
   has set up keeps the plain Call link. */
(function () {
  var K = 'amaDeskPhone';
  function get() {
    try { var p = JSON.parse(localStorage.getItem(K) || 'null'); if (!p) return null;
      if (!p.phones) { p.phones = p.ip ? [{ name: 'Desk phone', ip: p.ip, https: !!p.https, popup: !!p.popup }] : []; delete p.ip; delete p.https; delete p.popup; delete p.mode; }
      if (p.pick === 'desk') p.pick = p.phones.length ? 'desk:0' : 'ask'; if (p.last === 'desk') p.last = 'desk:0';
      if (!p.pick) p.pick = 'ask'; return p; } catch (e) { return null; } }
  function put(p) { if (p) localStorage.setItem(K, JSON.stringify(p)); else localStorage.removeItem(K); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(raw, p) {
    var n = String(raw || '').replace(/[^\d+]/g, '');
    if (/^\+61/.test(n)) n = '0' + n.slice(3); else if (/^61\d{9}$/.test(n)) n = '0' + n.slice(2);
    n = n.replace(/\+/g, '');
    if (p && p.intl && /^0\d{9}$/.test(n)) n = '+61' + n.slice(1);
    return n;
  }
  function host(ip) { return String(ip || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); }
  function url(ph, n) { return (ph.https ? 'https://' : 'http://') + host(ph.ip) + '/servlet?key=number=' + encodeURIComponent(n); }
  function toast(t) { if (window.AMAOS_TOAST) window.AMAOS_TOAST(t, null, 7000); }
  function popup(u) { var w = window.open(u, 'amaDeskDial', 'width=420,height=280'); if (w) setTimeout(function () { try { w.close(); } catch (e) {} }, 8000); return !!w; }
  function phName(ph, i) { return String(ph && ph.name || '').trim() || 'Desk phone ' + (i + 1); }

  /* Ring out on a Yealink. i: which phone. cb(ok, error) for the setup test (ph0 given); without cb a note shows. */
  function deskDial(raw, i, ph0, intl, cb) {
    var p = get() || { phones: [] }, ph = ph0 || p.phones[i]; if (!ph || !ph.ip) { setup(); return; }
    var n = num(raw, { intl: ph0 ? intl : p.intl }); if (!n) return; var u = url(ph, n);
    if (ph.popup) { var ok = popup(u); if (cb) cb(ok, ok ? '' : 'The browser blocked the small window. Allow pop-ups for AMA OS.'); }
    else {
      var opt = { mode: 'no-cors', cache: 'no-store', credentials: 'include' }; opt.targetAddressSpace = 'local';
      fetch(u, opt).then(function () { if (cb) cb(true, ''); }, function () {
        if (!ph0) { var q = get(); if (q && q.phones[i]) { q.phones[i].popup = true; put(q); } toast('The browser wouldn\u2019t reach ' + phName(ph, i) + ' directly. Press Call again: it will use a small window from now on.'); }
        if (cb) cb(false, 'The browser wouldn\u2019t reach the phone directly. Try "Test in a small window".');
      });
    }
    if (!cb) toast('Calling ' + n + ' on ' + phName(ph, i) + '. Pick up the handset, or it goes to speaker.');
  }
  function softDial(raw, p0) { var p = p0 || get() || {}, n = num(raw, p); if (!n) return; window.location.href = (p.scheme || 'sip') + ':' + n; if (!p0) toast('Calling ' + n + ' on the softphone.'); }
  function appDial(raw) { window.location.href = 'tel:' + String(raw || '').replace(/[^\d+]/g, ''); }
  function callWith(how, raw) { var m = /^desk:(\d+)$/.exec(how || ''); if (m) deskDial(raw, +m[1]); else if (how === 'soft') softDial(raw); else appDial(raw); }

  /* The little menu beside the Call link. */
  function closeMenu() { var m = document.getElementById('amaCallPick'); if (m) m.remove(); document.removeEventListener('keydown', menuKey, true); }
  function menuKey(e) { var m = document.getElementById('amaCallPick'); if (!m) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); return; }
    var b = m.querySelector('[data-k="' + e.key + '"]'); if (b) { e.preventDefault(); e.stopPropagation(); b.click(); } }
  function menu(a, raw, shown) {
    closeMenu(); var p = get() || { phones: [] };
    var opts = p.phones.map(function (ph, i) { return ['desk:' + i, phName(ph, i), 'Yealink desk phone' + (ph.ip ? '' : ' (not set up)')]; });
    if (!opts.length) opts.push(['desk:new', 'Desk phone', 'Not set up on this computer yet']);
    opts.push(['soft', 'Softphone', 'MicroSIP or similar on this computer'], ['app', 'Phone app', 'This device\u2019s own calling app']);
    var last = opts.some(function (o) { return o[0] === p.last; }) ? p.last : opts[0][0];
    var m = document.createElement('div'); m.id = 'amaCallPick'; m.setAttribute('role', 'menu');
    m.style.cssText = 'position:fixed;z-index:10000;min-width:250px;max-width:300px;background:var(--card,#fff);color:var(--ink,#1b1b1b);border:1px solid rgba(0,0,0,.12);border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:8px;font-size:14px';
    m.innerHTML = '<div style="padding:4px 8px 8px;font-weight:700">Call ' + esc(shown) + '</div>' + opts.map(function (o, i) {
      return '<button type="button" role="menuitem" data-how="' + o[0] + '" data-k="' + (i + 1) + '" style="display:flex;gap:10px;align-items:center;width:100%;text-align:left;border:0;border-radius:8px;padding:8px;cursor:pointer;background:' + (o[0] === last ? 'rgba(29,107,58,.12)' : 'transparent') + ';color:inherit;font:inherit">' +
        '<span style="flex:none;width:22px;height:22px;border-radius:6px;background:rgba(0,0,0,.07);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700">' + (i + 1) + '</span>' +
        '<span><b style="display:block">' + esc(o[1]) + '</b><span style="font-size:12px;opacity:.7">' + esc(o[2]) + '</span></span></button>'; }).join('') +
      '<label style="display:flex;gap:6px;align-items:center;padding:8px 8px 2px;font-size:13px"><input type="checkbox" data-keep> Always use my choice on this computer</label>' +
      '<button type="button" data-set style="border:0;background:none;color:var(--brand,#1d6b3a);cursor:pointer;padding:4px 8px;font:inherit;font-size:13px">Phone settings\u2026</button>';
    document.body.appendChild(m);
    var r = a.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
    m.style.top = (r.bottom + h + 8 < window.innerHeight ? r.bottom + 4 : Math.max(8, r.top - h - 4)) + 'px';
    Array.prototype.forEach.call(m.querySelectorAll('[data-how]'), function (b) { b.onclick = function () {
      var how = b.dataset.how; closeMenu(); if (how === 'desk:new') { setup(); return; }
      var q = get() || { phones: [] }; q.last = how; if (m.querySelector('[data-keep]').checked) q.pick = how; put(q); callWith(how, raw); }; });
    m.querySelector('[data-set]').onclick = function () { closeMenu(); setup(); };
    document.addEventListener('keydown', menuKey, true);
    setTimeout(function () { var f = m.querySelector('[data-how="' + last + '"]'); if (f) f.focus(); }, 20);
  }
  document.addEventListener('mousedown', function (e) { var m = document.getElementById('amaCallPick'); if (m && !m.contains(e.target)) closeMenu(); }, true);
  window.addEventListener('scroll', function (e) { var m = document.getElementById('amaCallPick'); if (m && !m.contains(e.target)) closeMenu(); }, true);

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var a = e.target && e.target.closest && e.target.closest('a[href^="tel:"]'); if (!a) return;
    var p = get(), raw = decodeURIComponent(String(a.getAttribute('href') || '').slice(4));
    // A computer nobody has set up (Ctrl+K, "Desk phone or softphone for this computer"): Call works as it always did.
    if (!p) return;
    e.preventDefault();
    if (p.pick && p.pick !== 'ask') { callWith(p.pick, raw); return; }
    var t = String(a.textContent || '').trim(); menu(a, raw, /\d/.test(t) ? t : raw);
  });

  function setup() {
    var old = document.getElementById('amaDesk'); if (old) old.remove();
    var p = get() || { pick: 'ask', phones: [] }, phones = p.phones.length ? p.phones.slice() : [{ name: '', ip: '' }];
    var o = document.createElement('div'); o.id = 'amaDesk';
    o.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:40px 12px';
    var inp = 'width:100%;padding:8px 10px;border:1px solid #bbb;border-radius:8px;font-size:15px;box-sizing:border-box';
    o.innerHTML = '<div role="dialog" aria-label="Calls from this computer" style="background:var(--card,#fff);color:var(--ink,#1b1b1b);max-width:600px;width:100%;border-radius:14px;padding:20px 22px;box-shadow:0 10px 40px rgba(0,0,0,.3);font-size:14px;line-height:1.45">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:18px">Calls from this computer</b><button type="button" data-x style="border:0;background:none;font-size:22px;cursor:pointer;color:inherit" aria-label="Close">&times;</button></div>' +
      '<p style="margin:6px 0 10px">How Call buttons in AMA OS work on this computer. Only this computer is changed.</p>' +
      '<label style="display:block;font-weight:600;margin:0 0 2px">When I press Call</label><select data-pick style="' + inp + '"></select>' +
      '<h4 style="margin:16px 0 4px">Yealink desk phones</h4>' +
      '<details style="margin:0 0 8px"><summary style="cursor:pointer">Set up each phone first (once)</summary><ol style="margin:8px 0 0 18px;padding:0">' +
      '<li>On the phone press <b>OK</b> (or Menu, Status) to see its <b>IP address</b>, e.g. 192.168.1.50. Ask whoever runs the router to keep that address fixed for the phone.</li>' +
      '<li>On this computer open that address in a browser and sign in to the phone (admin).</li>' +
      '<li>Go to <b>Features, Remote Control</b> and put this computer\u2019s IP address (or <b>any</b>) in <b>Action URI Allow IP List</b>. Save.</li>' +
      '<li>The first time AMA OS dials, the phone asks <b>Allow remote control?</b> Press OK on the phone.</li></ol></details>' +
      '<div data-phones></div><button type="button" data-add class="chip" style="margin:6px 0 0">+ Add another phone</button>' +
      '<h4 style="margin:16px 0 4px">Softphone</h4><p style="margin:0 0 6px">Install a softphone such as <b>MicroSIP</b> on this computer and sign it in with the same SIP account as a desk phone (from GHL\u2019s phone settings). Let it handle call links when Windows asks.</p>' +
      '<label style="display:block;font-weight:600;margin:6px 0 2px">Link type</label><select data-scheme style="' + inp + '"><option value="sip"' + (p.scheme !== 'callto' ? ' selected' : '') + '>sip: (MicroSIP, Zoiper)</option><option value="callto"' + (p.scheme === 'callto' ? ' selected' : '') + '>callto:</option></select>' +
      '<h4 style="margin:16px 0 4px">Testing</h4><label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" data-intl' + (p.intl ? ' checked' : '') + '> Dial mobiles as +61 (only if 04\u2026 numbers don\u2019t connect)</label>' +
      '<label style="display:block;font-weight:600;margin:10px 0 2px">Test number (your own mobile)</label><input data-tn inputmode="tel" placeholder="04xx xxx xxx" style="' + inp + '">' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 0"><button type="button" data-t3 class="chip">Test softphone</button></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 0"><span style="flex:1"></span>' + (get() ? '<button type="button" data-off class="chip">Reset this computer</button>' : '') +
      '<button type="button" data-save class="chip" style="background:var(--brand,#1d6b3a);color:#fff">Save</button></div>' +
      '<p data-m style="margin:10px 0 0;min-height:1.2em"></p></div>';
    document.body.appendChild(o);
    var q = function (s) { return o.querySelector(s); }, m = q('[data-m]');
    var rows = function () { return Array.prototype.map.call(o.querySelectorAll('[data-ph]'), function (r) { return { name: r.querySelector('[data-nm]').value.trim(), ip: r.querySelector('[data-ip]').value.trim(), https: r.querySelector('[data-https]').checked, popup: r.querySelector('[data-pop]').checked }; }); };
    var drawPick = function (keep) { var v = keep || q('[data-pick]').value || p.pick, ph = rows();
      var opt = [['ask', 'Ask me each time']].concat(ph.map(function (x, i) { return ['desk:' + i, 'Always ' + phName(x, i)]; }), [['soft', 'Always the softphone'], ['app', 'Always the phone app']]);
      if (!opt.some(function (x) { return x[0] === v; })) v = 'ask';
      q('[data-pick]').innerHTML = opt.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join(''); };
    var drawPhones = function (list) {
      q('[data-phones]').innerHTML = list.map(function (ph, i) { return '<div data-ph style="border:1px solid rgba(0,0,0,.12);border-radius:10px;padding:10px 12px;margin:0 0 8px">' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label style="display:block;font-weight:600;margin:0 0 2px">Name</label><input data-nm value="' + esc(ph.name || '') + '" placeholder="e.g. Front desk" style="' + inp + '"></div>' +
        '<div><label style="display:block;font-weight:600;margin:0 0 2px">IP address</label><input data-ip value="' + esc(ph.ip || '') + '" placeholder="192.168.1.50" style="' + inp + '"></div></div>' +
        '<label style="display:flex;gap:8px;align-items:center;margin:8px 0 0"><input type="checkbox" data-https' + (ph.https ? ' checked' : '') + '> Its web page uses https</label>' +
        '<label style="display:flex;gap:8px;align-items:center;margin:4px 0 0"><input type="checkbox" data-pop' + (ph.popup ? ' checked' : '') + '> Dial through a small window (if it doesn\u2019t dial otherwise)</label>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 0"><button type="button" data-t1="' + i + '" class="chip">Test</button><button type="button" data-t2="' + i + '" class="chip">Test in a small window</button><span style="flex:1"></span>' +
        (list.length > 1 ? '<button type="button" data-rm="' + i + '" class="chip">Remove</button>' : '') + '</div></div>'; }).join('');
      Array.prototype.forEach.call(o.querySelectorAll('[data-t1],[data-t2]'), function (b) { b.onclick = function () { testDesk(+(b.dataset.t1 || b.dataset.t2), b.hasAttribute('data-t2')); }; });
      Array.prototype.forEach.call(o.querySelectorAll('[data-rm]'), function (b) { b.onclick = function () { var l = rows(); l.splice(+b.dataset.rm, 1); drawPhones(l); drawPick(); }; });
      Array.prototype.forEach.call(o.querySelectorAll('[data-nm]'), function (x) { x.oninput = function () { drawPick(); }; });
    };
    var tn = function () { var n = q('[data-tn]').value; if (!num(n, {})) { m.textContent = 'Type your own mobile in Test number first.'; return ''; } return n; };
    var testDesk = function (i, pop) { var ph = rows()[i]; if (!ph) return; ph.popup = pop; if (!/^[\w.-]+(:\d+)?$/.test(host(ph.ip))) { m.textContent = 'Type ' + phName(ph, i) + '\u2019s IP address first.'; return; }
      var n = tn(); if (!n) return; var intl = q('[data-intl]').checked;
      m.textContent = 'Sent ' + num(n, { intl: intl }) + ' to ' + phName(ph, i) + '\u2026 Did it start dialling? (If it asks "Allow remote control?", press OK on the phone.)';
      deskDial(n, i, ph, intl, function (ok, err) { if (!ok) m.textContent = err; else if (pop) { var r = o.querySelectorAll('[data-ph]')[i]; if (r) r.querySelector('[data-pop]').checked = true; } }); };
    drawPhones(phones); drawPick(p.pick);
    q('[data-add]').onclick = function () { var l = rows(); l.push({ name: '', ip: '' }); drawPhones(l); drawPick(); var nm = o.querySelectorAll('[data-nm]'); if (nm.length) nm[nm.length - 1].focus(); };
    q('[data-t3]').onclick = function () { var n = tn(); if (!n) return; var v = { scheme: q('[data-scheme]').value, intl: q('[data-intl]').checked }; m.textContent = 'Opening the softphone with ' + num(n, v) + '\u2026 Did it start dialling?'; softDial(n, v); };
    q('[data-save]').onclick = function () {
      var l = rows().filter(function (x) { return x.ip || x.name; }), bad = l.filter(function (x) { return !x.ip; })[0]; if (bad) { m.textContent = 'Type the IP address for ' + (bad.name || 'each phone') + ', or remove it.'; return; }
      var pick = q('[data-pick]').value, dm = /^desk:(\d+)$/.exec(pick); if (dm && +dm[1] >= l.length) pick = 'ask';
      var v = get() || {}; v.phones = l; v.pick = pick; v.scheme = q('[data-scheme]').value; v.intl = q('[data-intl]').checked; if (v.last && /^desk:/.test(v.last) && +v.last.slice(5) >= l.length) delete v.last;
      put(v); o.remove();
      toast('Saved. Call buttons on this computer: ' + (pick === 'ask' ? 'you pick each time' : pick === 'soft' ? 'the softphone' : pick === 'app' ? 'the phone app' : phName(l[+dm[1]], +dm[1])) + '.'); };
    if (q('[data-off]')) q('[data-off]').onclick = function () { put(null); o.remove(); toast('Reset. Call buttons on this computer work as they did before.'); };
    q('[data-x]').onclick = function () { o.remove(); }; o.onclick = function (e) { if (e.target === o) o.remove(); };
  }
  window.AMA_DESKPHONE = { setup: setup, call: callWith, get: get };
})();
