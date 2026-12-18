/* 18 Dec 2026 (Tate: "set up the call button to call the phone and connect it to the voip"; the desk phones are Yealink SIP-T54W).
   On a computer set up for it, every Call link in AMA OS dials on the desk phone next to it (Yealink Action URI over the office network)
   instead of the computer's own phone app. Set up per computer (Ctrl+K, "Desk phone for this computer"); kept in this browser only. */
(function () {
  var K = 'amaDeskPhone';
  function get() { try { var p = JSON.parse(localStorage.getItem(K) || 'null'); return p && (p.ip || p.mode === 'soft') ? p : null; } catch (e) { return null; } }
  function put(p) { if (p) localStorage.setItem(K, JSON.stringify(p)); else localStorage.removeItem(K); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(raw, p) {
    var n = String(raw || '').replace(/[^\d+]/g, '');
    if (/^\+61/.test(n)) n = '0' + n.slice(3); else if (/^61\d{9}$/.test(n)) n = '0' + n.slice(2);
    n = n.replace(/\+/g, '');
    if (p && p.intl && /^0\d{9}$/.test(n)) n = '+61' + n.slice(1);
    return n;
  }
  function url(p, n) { return (p.https ? 'https://' : 'http://') + p.ip.replace(/^https?:\/\//, '').replace(/\/.*$/, '') + '/servlet?key=number=' + encodeURIComponent(n); }
  function toast(t) { if (window.AMAOS_TOAST) window.AMAOS_TOAST(t, null, 7000); }
  function popup(u) { var w = window.open(u, 'amaDeskDial', 'width=420,height=280'); if (w) setTimeout(function () { try { w.close(); } catch (e) {} }, 8000); return !!w; }
  /* Send the number to the phone. Returns false when this computer has no desk phone (the link then works as before). */
  function dial(raw, p0, cb) {
    var p = p0 || get(); if (!p) return false; var n = num(raw, p); if (!n) return false;
    if (p.mode === 'soft') { // a softphone on this computer (e.g. MicroSIP) signed in to the same VoIP account
      window.location.href = (p.scheme || 'sip') + ':' + n; if (cb) cb(true, ''); else toast('Calling ' + n + ' on the softphone.'); return true; }
    var u = url(p, n);
    if (p.popup) { var ok = popup(u); if (cb) cb(ok, ok ? '' : 'The browser blocked the small window. Allow pop-ups for AMA OS.'); }
    else {
      var opt = { mode: 'no-cors', cache: 'no-store', credentials: 'include' }; opt.targetAddressSpace = 'local';
      fetch(u, opt).then(function () { if (cb) cb(true, ''); }, function () {
        if (!p0) { p.popup = true; put(p); toast('The browser wouldn\u2019t reach the desk phone directly. Press Call again: it will use a small window from now on.'); }
        if (cb) cb(false, 'The browser wouldn\u2019t reach the phone directly. Try "Test in a small window".');
      });
    }
    if (!cb) toast('Calling ' + n + ' on the desk phone. Pick up the handset, or it goes to speaker.');
    return true;
  }
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var a = e.target && e.target.closest && e.target.closest('a[href^="tel:"]'); if (!a || !get()) return;
    if (dial(String(a.getAttribute('href') || '').slice(4))) e.preventDefault();
  });

  function setup() {
    var old = document.getElementById('amaDesk'); if (old) old.remove();
    var p = get() || { mode: 'desk', ip: '', https: false, popup: false, intl: false, scheme: 'sip' };
    var o = document.createElement('div'); o.id = 'amaDesk';
    o.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:40px 12px';
    o.innerHTML = '<div role="dialog" aria-label="Calls from this computer" style="background:var(--card,#fff);color:var(--ink,#1b1b1b);max-width:560px;width:100%;border-radius:14px;padding:20px 22px;box-shadow:0 10px 40px rgba(0,0,0,.3);font-size:14px;line-height:1.45">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:18px">Calls from this computer</b><button type="button" data-x style="border:0;background:none;font-size:22px;cursor:pointer" aria-label="Close">&times;</button></div>' +
      '<p style="margin:6px 0 10px">Call buttons in AMA OS will dial out on the VoIP line from this computer. Only this computer is changed.</p>' +
      '<div style="display:flex;gap:16px;margin:0 0 10px"><label style="display:flex;gap:6px;align-items:center;font-weight:600"><input type="radio" name="amaDeskMode" value="desk"' + (p.mode !== 'soft' ? ' checked' : '') + '> Yealink desk phone</label>' +
      '<label style="display:flex;gap:6px;align-items:center;font-weight:600"><input type="radio" name="amaDeskMode" value="soft"' + (p.mode === 'soft' ? ' checked' : '') + '> Softphone on this computer</label></div>' +
      '<div data-soft' + (p.mode === 'soft' ? '' : ' hidden') + '><p style="margin:0 0 8px">Install a softphone such as <b>MicroSIP</b> on this computer and sign it in with the same SIP account as the desk phone (from GHL\u2019s phone settings). Let it handle call links when Windows asks.</p>' +
      '<label style="display:block;font-weight:600;margin:6px 0 2px">Link type</label><select data-scheme style="padding:7px 8px;border:1px solid #bbb;border-radius:8px"><option value="sip"' + (p.scheme !== 'tel' && p.scheme !== 'callto' ? ' selected' : '') + '>sip: (MicroSIP, Zoiper)</option><option value="tel"' + (p.scheme === 'tel' ? ' selected' : '') + '>tel:</option><option value="callto"' + (p.scheme === 'callto' ? ' selected' : '') + '>callto:</option></select></div>' +
      '<div data-desk' + (p.mode === 'soft' ? ' hidden' : '') + '>' +
      '<details style="margin:0 0 12px"><summary style="cursor:pointer;font-weight:600">Set up the phone first (once)</summary><ol style="margin:8px 0 0 18px;padding:0">' +
      '<li>On the phone press <b>OK</b> (or Menu, Status) to see its <b>IP address</b>, e.g. 192.168.1.50. Ask whoever runs the router to keep that address fixed for the phone.</li>' +
      '<li>On this computer open that address in a browser and sign in to the phone (admin).</li>' +
      '<li>Go to <b>Features, Remote Control</b> and put this computer\u2019s IP address (or <b>any</b>) in <b>Action URI Allow IP List</b>. Save.</li>' +
      '<li>The first time AMA OS dials, the phone asks <b>Allow remote control?</b> Press OK on the phone.</li></ol></details>' +
      '<label style="display:block;font-weight:600;margin:6px 0 2px">Phone IP address</label><input data-ip value="' + esc(p.ip) + '" placeholder="192.168.1.50" style="width:100%;padding:8px 10px;border:1px solid #bbb;border-radius:8px;font-size:15px">' +
      '<label style="display:flex;gap:8px;align-items:center;margin:8px 0 0"><input type="checkbox" data-https' + (p.https ? ' checked' : '') + '> The phone\u2019s web page uses https</label>' +
      '<label style="display:flex;gap:8px;align-items:center;margin:4px 0 0"><input type="checkbox" data-pop' + (p.popup ? ' checked' : '') + '> Dial through a small window (use this if the phone doesn\u2019t dial otherwise)</label>' +
      '</div><label style="display:flex;gap:8px;align-items:center;margin:4px 0 0"><input type="checkbox" data-intl' + (p.intl ? ' checked' : '') + '> Dial mobiles as +61 (only if 04\u2026 numbers don\u2019t connect)</label>' +
      '<label style="display:block;font-weight:600;margin:12px 0 2px">Test number (your own mobile)</label><input data-tn inputmode="tel" placeholder="04xx xxx xxx" style="width:100%;padding:8px 10px;border:1px solid #bbb;border-radius:8px;font-size:15px">' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 0"><button type="button" data-t1 class="chip">Test call</button><button type="button" data-t2 class="chip"' + (p.mode === 'soft' ? ' hidden' : '') + '>Test in a small window</button><span style="flex:1"></span>' +
      (get() ? '<button type="button" data-off class="chip">Turn off on this computer</button>' : '') + '<button type="button" data-save class="chip" style="background:var(--brand,#1d6b3a);color:#fff">Save</button></div>' +
      '<p data-m style="margin:10px 0 0;min-height:1.2em"></p></div>';
    document.body.appendChild(o);
    var q = function (s) { return o.querySelector(s); }, m = q('[data-m]');
    var mode = function () { var c = o.querySelector('input[name=amaDeskMode]:checked'); return c ? c.value : 'desk'; };
    Array.prototype.forEach.call(o.querySelectorAll('input[name=amaDeskMode]'), function (r) { r.onchange = function () { var sft = mode() === 'soft'; q('[data-soft]').hidden = !sft; q('[data-desk]').hidden = sft; q('[data-t2]').hidden = sft; }; });
    var read = function () { return { mode: mode(), scheme: q('[data-scheme]').value, ip: q('[data-ip]').value.trim(), https: q('[data-https]').checked, popup: q('[data-pop]').checked, intl: q('[data-intl]').checked }; };
    var test = function (pop) { var v = read(); v.popup = pop; if (v.mode !== 'soft' && !/^[\w.-]+(:\d+)?$/.test(v.ip.replace(/^https?:\/\//, '').replace(/\/.*$/, ''))) { m.textContent = 'Type the phone\u2019s IP address first.'; return; }
      var n = q('[data-tn]').value; if (!num(n, v)) { m.textContent = 'Type a number to test with.'; return; }
      m.textContent = (v.mode === 'soft' ? 'Opening the softphone with ' + num(n, v) + '\u2026 Did it start dialling?' : 'Sent ' + num(n, v) + ' to the phone\u2026 Did it start dialling? (If it asks "Allow remote control?", press OK on the phone.)');
      dial(n, v, function (ok, err) { if (!ok) m.textContent = err; else if (pop) q('[data-pop]').checked = true; }); };
    q('[data-t1]').onclick = function () { test(false); }; q('[data-t2]').onclick = function () { test(true); };
    q('[data-save]').onclick = function () { var v = read(); if (v.mode !== 'soft' && !v.ip) { m.textContent = 'Type the phone\u2019s IP address.'; return; } put(v); o.remove(); toast(v.mode === 'soft' ? 'Saved. Call buttons on this computer now open the softphone.' : 'Saved. Call buttons on this computer now dial on the desk phone.'); };
    if (q('[data-off]')) q('[data-off]').onclick = function () { put(null); o.remove(); toast('Turned off. Call buttons on this computer work as before.'); };
    q('[data-x]').onclick = function () { o.remove(); }; o.onclick = function (e) { if (e.target === o) o.remove(); };
    setTimeout(function () { q('[data-ip]').focus(); }, 30);
  }
  window.AMA_DESKPHONE = { setup: setup, dial: dial, get: get };
})();
