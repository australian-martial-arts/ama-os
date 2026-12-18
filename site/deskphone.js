/* 18 Dec 2026 (Tate: "set up the call button to call the phone and connect it to the voip"; the desk phones are Yealink SIP-T54W;
   "add option for softphone too"; "make it so when u press call, you can pick").
   Pressing a Call link in AMA OS asks how to call: the Yealink desk phone (Action URI over the office network), a softphone on this
   computer (sip: link, e.g. MicroSIP signed in to the same VoIP account), or this device's own phone app (tel:). A choice can be
   remembered per computer. Settings: Ctrl+K, "Desk phone or softphone for this computer". Kept in this browser only. */
(function () {
  var K = 'amaDeskPhone';
  function get() { try { var p = JSON.parse(localStorage.getItem(K) || 'null'); if (p && p.mode && !p.pick) p.pick = 'ask'; return p; } catch (e) { return null; } }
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
  function url(p, n) { return (p.https ? 'https://' : 'http://') + host(p.ip) + '/servlet?key=number=' + encodeURIComponent(n); }
  function toast(t) { if (window.AMAOS_TOAST) window.AMAOS_TOAST(t, null, 7000); }
  function popup(u) { var w = window.open(u, 'amaDeskDial', 'width=420,height=280'); if (w) setTimeout(function () { try { w.close(); } catch (e) {} }, 8000); return !!w; }

  /* Ring out on the Yealink. cb(ok, error) for the setup test; without cb a note shows. */
  function deskDial(raw, p0, cb) {
    var p = p0 || get() || {}; if (!p.ip) { setup(); return; } var n = num(raw, p); if (!n) return; var u = url(p, n);
    if (p.popup) { var ok = popup(u); if (cb) cb(ok, ok ? '' : 'The browser blocked the small window. Allow pop-ups for AMA OS.'); }
    else {
      var opt = { mode: 'no-cors', cache: 'no-store', credentials: 'include' }; opt.targetAddressSpace = 'local';
      fetch(u, opt).then(function () { if (cb) cb(true, ''); }, function () {
        if (!p0) { p.popup = true; put(p); toast('The browser wouldn\u2019t reach the desk phone directly. Press Call again: it will use a small window from now on.'); }
        if (cb) cb(false, 'The browser wouldn\u2019t reach the phone directly. Try "Test desk phone in a small window".');
      });
    }
    if (!cb) toast('Calling ' + n + ' on the desk phone. Pick up the handset, or it goes to speaker.');
  }
  function softDial(raw, p0) { var p = p0 || get() || {}, n = num(raw, p); if (!n) return; window.location.href = (p.scheme || 'sip') + ':' + n; if (!p0) toast('Calling ' + n + ' on the softphone.'); }
  function appDial(raw) { window.location.href = 'tel:' + String(raw || '').replace(/[^\d+]/g, ''); }
  function callWith(how, raw) { if (how === 'desk') deskDial(raw); else if (how === 'soft') softDial(raw); else appDial(raw); }

  /* The little menu beside the Call link. */
  function closeMenu() { var m = document.getElementById('amaCallPick'); if (m) m.remove(); document.removeEventListener('keydown', menuKey, true); }
  function menuKey(e) { var m = document.getElementById('amaCallPick'); if (!m) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); return; }
    var b = m.querySelector('[data-k="' + e.key + '"]'); if (b) { e.preventDefault(); e.stopPropagation(); b.click(); } }
  function menu(a, raw, shown) {
    closeMenu(); var p = get() || {}, last = p.last || (p.ip ? 'desk' : 'app');
    var opts = [['desk', 'Desk phone', p.ip ? 'Rings out on the Yealink at the desk' : 'Not set up on this computer yet'], ['soft', 'Softphone', 'MicroSIP or similar on this computer'], ['app', 'Phone app', 'This device\u2019s own calling app']];
    var m = document.createElement('div'); m.id = 'amaCallPick'; m.setAttribute('role', 'menu');
    m.style.cssText = 'position:fixed;z-index:10000;min-width:250px;max-width:300px;background:var(--card,#fff);color:var(--ink,#1b1b1b);border:1px solid rgba(0,0,0,.12);border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:8px;font-size:14px';
    m.innerHTML = '<div style="padding:4px 8px 8px;font-weight:700">Call ' + esc(shown) + '</div>' + opts.map(function (o, i) {
      return '<button type="button" role="menuitem" data-how="' + o[0] + '" data-k="' + (i + 1) + '" style="display:flex;gap:10px;align-items:center;width:100%;text-align:left;border:0;border-radius:8px;padding:8px;cursor:pointer;background:' + (o[0] === last ? 'rgba(29,107,58,.12)' : 'transparent') + ';color:inherit;font:inherit">' +
        '<span style="flex:none;width:22px;height:22px;border-radius:6px;background:rgba(0,0,0,.07);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700">' + (i + 1) + '</span>' +
        '<span><b style="display:block">' + o[1] + '</b><span style="font-size:12px;opacity:.7">' + o[2] + '</span></span></button>'; }).join('') +
      '<label style="display:flex;gap:6px;align-items:center;padding:8px 8px 2px;font-size:13px"><input type="checkbox" data-keep> Always use my choice on this computer</label>' +
      '<button type="button" data-set style="border:0;background:none;color:var(--brand,#1d6b3a);cursor:pointer;padding:4px 8px;font:inherit;font-size:13px">Phone settings\u2026</button>';
    document.body.appendChild(m);
    var r = a.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
    m.style.top = (r.bottom + h + 8 < window.innerHeight ? r.bottom + 4 : Math.max(8, r.top - h - 4)) + 'px';
    Array.prototype.forEach.call(m.querySelectorAll('[data-how]'), function (b) { b.onclick = function () {
      var how = b.dataset.how, q = get() || {}; q.last = how; if (m.querySelector('[data-keep]').checked) q.pick = how; else if (!q.pick) q.pick = 'ask';
      put(q); closeMenu(); if (how === 'desk' && !q.ip) { setup(); return; } callWith(how, raw); }; });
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
    if (p && p.pick && p.pick !== 'ask') { callWith(p.pick, raw); return; }
    var t = String(a.textContent || '').trim(); menu(a, raw, /\d/.test(t) ? t : raw);
  });

  function setup() {
    var old = document.getElementById('amaDesk'); if (old) old.remove();
    var p = get() || {}; p.pick = p.pick || 'ask';
    var o = document.createElement('div'); o.id = 'amaDesk';
    o.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:40px 12px';
    var sel = function (v, t) { return '<option value="' + v + '"' + (p.pick === v ? ' selected' : '') + '>' + t + '</option>'; };
    var inp = 'width:100%;padding:8px 10px;border:1px solid #bbb;border-radius:8px;font-size:15px;box-sizing:border-box';
    o.innerHTML = '<div role="dialog" aria-label="Calls from this computer" style="background:var(--card,#fff);color:var(--ink,#1b1b1b);max-width:580px;width:100%;border-radius:14px;padding:20px 22px;box-shadow:0 10px 40px rgba(0,0,0,.3);font-size:14px;line-height:1.45">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:18px">Calls from this computer</b><button type="button" data-x style="border:0;background:none;font-size:22px;cursor:pointer;color:inherit" aria-label="Close">&times;</button></div>' +
      '<p style="margin:6px 0 10px">How Call buttons in AMA OS work on this computer. Only this computer is changed.</p>' +
      '<label style="display:block;font-weight:600;margin:0 0 2px">When I press Call</label><select data-pick style="' + inp + '">' + sel('ask', 'Ask me each time') + sel('desk', 'Always the Yealink desk phone') + sel('soft', 'Always the softphone') + sel('app', 'Always the phone app') + '</select>' +
      '<h4 style="margin:16px 0 4px">Yealink desk phone</h4>' +
      '<details style="margin:0 0 8px"><summary style="cursor:pointer">Set up the phone first (once)</summary><ol style="margin:8px 0 0 18px;padding:0">' +
      '<li>On the phone press <b>OK</b> (or Menu, Status) to see its <b>IP address</b>, e.g. 192.168.1.50. Ask whoever runs the router to keep that address fixed for the phone.</li>' +
      '<li>On this computer open that address in a browser and sign in to the phone (admin).</li>' +
      '<li>Go to <b>Features, Remote Control</b> and put this computer\u2019s IP address (or <b>any</b>) in <b>Action URI Allow IP List</b>. Save.</li>' +
      '<li>The first time AMA OS dials, the phone asks <b>Allow remote control?</b> Press OK on the phone.</li></ol></details>' +
      '<label style="display:block;font-weight:600;margin:6px 0 2px">Phone IP address</label><input data-ip value="' + esc(p.ip || '') + '" placeholder="192.168.1.50" style="' + inp + '">' +
      '<label style="display:flex;gap:8px;align-items:center;margin:8px 0 0"><input type="checkbox" data-https' + (p.https ? ' checked' : '') + '> The phone\u2019s web page uses https</label>' +
      '<label style="display:flex;gap:8px;align-items:center;margin:4px 0 0"><input type="checkbox" data-pop' + (p.popup ? ' checked' : '') + '> Dial through a small window (use this if the phone doesn\u2019t dial otherwise)</label>' +
      '<h4 style="margin:16px 0 4px">Softphone</h4><p style="margin:0 0 6px">Install a softphone such as <b>MicroSIP</b> on this computer and sign it in with the same SIP account as the desk phone (from GHL\u2019s phone settings). Let it handle call links when Windows asks.</p>' +
      '<label style="display:block;font-weight:600;margin:6px 0 2px">Link type</label><select data-scheme style="' + inp + '"><option value="sip"' + (p.scheme !== 'callto' ? ' selected' : '') + '>sip: (MicroSIP, Zoiper)</option><option value="callto"' + (p.scheme === 'callto' ? ' selected' : '') + '>callto:</option></select>' +
      '<h4 style="margin:16px 0 4px">Both</h4><label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" data-intl' + (p.intl ? ' checked' : '') + '> Dial mobiles as +61 (only if 04\u2026 numbers don\u2019t connect)</label>' +
      '<label style="display:block;font-weight:600;margin:12px 0 2px">Test number (your own mobile)</label><input data-tn inputmode="tel" placeholder="04xx xxx xxx" style="' + inp + '">' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 0"><button type="button" data-t1 class="chip">Test desk phone</button><button type="button" data-t2 class="chip">Test desk phone in a small window</button><button type="button" data-t3 class="chip">Test softphone</button></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 0"><span style="flex:1"></span>' + (get() ? '<button type="button" data-off class="chip">Reset this computer</button>' : '') +
      '<button type="button" data-save class="chip" style="background:var(--brand,#1d6b3a);color:#fff">Save</button></div>' +
      '<p data-m style="margin:10px 0 0;min-height:1.2em"></p></div>';
    document.body.appendChild(o);
    var q = function (s) { return o.querySelector(s); }, m = q('[data-m]');
    var read = function () { var v = get() || {}; v.pick = q('[data-pick]').value; v.ip = q('[data-ip]').value.trim(); v.https = q('[data-https]').checked; v.popup = q('[data-pop]').checked; v.intl = q('[data-intl]').checked; v.scheme = q('[data-scheme]').value; delete v.mode; return v; };
    var tn = function (v) { var n = q('[data-tn]').value; if (!num(n, v)) { m.textContent = 'Type a number to test with.'; return ''; } return n; };
    var testDesk = function (pop) { var v = read(); v.popup = pop; if (!/^[\w.-]+(:\d+)?$/.test(host(v.ip))) { m.textContent = 'Type the phone\u2019s IP address first.'; return; }
      var n = tn(v); if (!n) return; m.textContent = 'Sent ' + num(n, v) + ' to the phone\u2026 Did it start dialling? (If it asks "Allow remote control?", press OK on the phone.)';
      deskDial(n, v, function (ok, err) { if (!ok) m.textContent = err; else if (pop) q('[data-pop]').checked = true; }); };
    q('[data-t1]').onclick = function () { testDesk(false); }; q('[data-t2]').onclick = function () { testDesk(true); };
    q('[data-t3]').onclick = function () { var v = read(), n = tn(v); if (!n) return; m.textContent = 'Opening the softphone with ' + num(n, v) + '\u2026 Did it start dialling?'; softDial(n, v); };
    q('[data-save]').onclick = function () { var v = read(); if (v.pick === 'desk' && !v.ip) { m.textContent = 'Type the phone\u2019s IP address, or choose another option.'; return; } put(v); o.remove(); toast('Saved. Call buttons on this computer: ' + { ask: 'you pick each time', desk: 'the desk phone', soft: 'the softphone', app: 'the phone app' }[v.pick] + '.'); };
    if (q('[data-off]')) q('[data-off]').onclick = function () { put(null); o.remove(); toast('Reset. Call buttons on this computer ask each time.'); };
    q('[data-x]').onclick = function () { o.remove(); }; o.onclick = function (e) { if (e.target === o) o.remove(); };
  }
  window.AMA_DESKPHONE = { setup: setup, call: callWith, get: get };
})();
