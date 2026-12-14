/* 15 Dec 2026 (Mark: "let nothing slip through the gap"). The watchdog, on My Day for Mark and Tate (preview):
   1. Waiting on us: every conversation whose last message came in from a family and hasn't been answered, read by Claude, with what
      it needs and a suggested reply you can change and send (nothing goes until you press Send).
   2. Wrong people in a sequence: existing families (members, holds, cancellations) or people who said no to marketing who filled in
      the enquiry form and so started GHL's not-booked texts, with what they wrote and a one-tap Stop. */
(function () {
  var V = { d: null, open: false, busy: false };
  var GHL = 'https://app.gohighlevel.com/v2/location/mJHWOMMUzCTf7U6UVESA/conversations/conversations/';
  var KIND = { question: 'Question', booking: 'Booking', cancel: 'Cancelling', hold: 'Hold', payment: 'Payment', complaint: 'Complaint', 'opt-out': 'Opt-out', 'not interested': 'Not interested', thanks: 'Thanks', grading: 'Grading', other: 'Other' };
  function boss() { var m = window.AMAOS_ME && window.AMAOS_ME(); return /^(mark|tate)\b/i.test(String((m && m.name) || '')); } // sending from AMA OS is still Mark and Tate only; others reply in GHL
  function on() { var m = window.AMAOS_ME && window.AMAOS_ME(); return !!(m && m.name); } // 15 Dec 2026 (Mark): everyone who answers families (the server decides)
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api(b) { return window.AMAOS_API('amaos-dash', Object.assign({ act: 'watch' }, b)); }
  function ago(t) { var m = Math.round((Date.now() - Number(t)) / 60000); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; }
  function draw(box) {
    var d = V.d; if (!d) { box.innerHTML = '<b>Waiting on us</b><p class="note" style="margin:6px 0 0">Checking…</p>'; return; }
    var W = d.waiting || [], X = (d.wrong || []).filter(function (x) { return !x.stopped; }), A = (d.wrong || []).filter(function (x) { return x.stopped && x.stopped.auto && Date.now() - x.stopped.at < 3 * 864e5; }), n = W.length + X.length;
    var h = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><b>Waiting on us' + (n ? ' (' + n + ')' : '') + '</b><span class="tsum">Checked by Claude ' + (d.at ? ago(d.at) : 'not yet') + ' · <a href="#" id="wdScan">check now</a> · <a href="#" id="wdTog">' + (V.open ? 'hide' : 'show') + '</a></span></div>';
    if (!n) h += '<p class="tsum" style="margin:6px 0 0">Nothing waiting. Every family message has an answer.</p>';
    if (V.open) {
      if (A.length) h += '<p class="tsum" style="margin:10px 0 4px"><b>Stopped by AMA OS</b> (existing families who used the enquiry form, so the not-booked texts were stopped): ' + A.map(function (x) { return esc(x.name) + ' (' + esc(x.family) + ')' + (x.message ? ': \u201c' + esc(x.message.slice(0, 120)) + '\u201d' : ''); }).join(' · ') + '. Read what they wrote and reply if needed.</p>';
      if (X.length) h += '<p class="tsum" style="margin:10px 0 4px"><b>In the wrong sequence</b>: families AMA already knows who are getting GHL’s "not booked" texts after using the enquiry form.</p>' + X.map(function (x) {
        return '<div class="box" style="margin:6px 0;border-left:5px solid #B3261E"><b>' + esc(x.name) + '</b> <span class="chip">' + esc(x.family || 'said no to marketing') + '</span><p class="tsum" style="margin:4px 0">' + esc(x.phone) + ' · enquired ' + esc(String(x.at).slice(0, 10)) + '</p>' + (x.message ? '<p style="margin:4px 0">“' + esc(x.message) + '”</p>' : '') +
          '<div class="chips"><button type="button" class="chip" data-wds="' + esc(x.cid) + '">Stop the not-booked texts</button></div></div>'; }).join('');
      h += W.map(function (x) {
        var tag = x.needs === 'action' ? '#C98A00' : '#0B6A35';
        return '<div class="box" style="margin:6px 0;border-left:5px solid ' + tag + '"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>' + esc(x.name) + '</b><span class="tsum">' + esc(x.type) + ' · ' + ago(x.at) + '</span></div>' +
          '<p class="tsum" style="margin:2px 0">' + (KIND[x.kind] ? '<span class="chip">' + KIND[x.kind] + '</span> ' : '') + (x.family ? '<span class="chip">' + esc(x.family) + '</span> ' : '') + esc(x.why || '') + '</p>' +
          '<p style="margin:4px 0">“' + esc(x.last) + '”</p>' + (x.action ? '<p class="tsum" style="margin:2px 0"><b>To do:</b> ' + esc(x.action) + '</p>' : '') +
          (x.reply && x.phone ? '<textarea class="wd-r" data-id="' + esc(x.id) + '" rows="3" style="width:100%;box-sizing:border-box;margin:6px 0">' + esc(x.reply) + '</textarea>' : '') +
          '<div class="chips">' + (x.reply && x.phone && boss() ? '<button type="button" class="chip" data-wdsend="' + esc(x.id) + '">Send this text</button>' : '') + '<a class="chip" href="' + GHL + esc(x.id) + '" target="_blank" rel="noopener">Open in GHL</a><button type="button" class="chip" data-wdd="' + esc(x.id) + '">Dealt with</button></div></div>';
      }).join('');
      if ((d.errors || []).length) h += '<p class="tsum">Couldn’t check everything: ' + esc(d.errors.join(' · ')) + '</p>';
    }
    box.innerHTML = h; bind(box);
  }
  function bind(box) {
    var q = function (s) { return box.querySelector(s); };
    q('#wdTog').onclick = function (e) { e.preventDefault(); V.open = !V.open; draw(box); };
    q('#wdScan').onclick = function (e) { e.preventDefault(); e.target.textContent = 'checking…'; api({ op: 'scan' }).then(function () { setTimeout(function () { api({ op: 'get' }).then(function (j) { if (j && j.ok) V.d = j; V.open = true; draw(box); }); }, 45000); }); };
    Array.prototype.forEach.call(box.querySelectorAll('[data-wdd]'), function (b) { b.onclick = function () { var id = b.getAttribute('data-wdd'); V.d.waiting = V.d.waiting.filter(function (x) { return x.id !== id; }); draw(box); api({ op: 'done', id: id }); }; });
    Array.prototype.forEach.call(box.querySelectorAll('[data-wds]'), function (b) { b.onclick = function () {
      if (!confirm('Stop GHL’s not-booked follow-up texts and emails for this person? Nothing is sent to them.')) return;
      b.disabled = true; b.textContent = 'Stopping…';
      api({ op: 'stop', cid: b.getAttribute('data-wds') }).then(function (j) { if (j && j.ok) { V.d.wrong.forEach(function (x) { if (x.cid === b.getAttribute('data-wds')) x.stopped = { at: Date.now() }; }); draw(box); } else { b.disabled = false; b.textContent = 'Stop the not-booked texts'; alert((j && j.error) || 'Not stopped.'); } });
    }; });
    Array.prototype.forEach.call(box.querySelectorAll('[data-wdsend]'), function (b) { b.onclick = function () {
      var id = b.getAttribute('data-wdsend'), x = V.d.waiting.filter(function (y) { return y.id === id; })[0], t = box.querySelector('.wd-r[data-id="' + id + '"]').value.trim();
      if (!x || !t) return; if (!confirm('Send this text to ' + x.name + '?\n\n' + t)) return;
      b.disabled = true; b.textContent = 'Sending…';
      window.AMAOS_API('amaos-dash', { act: 'scriptsms', to: x.phone, text: t, key: 'watchdog' }).then(function (j) {
        if (j && j.ok) { V.d.waiting = V.d.waiting.filter(function (y) { return y.id !== id; }); draw(box); api({ op: 'done', id: id }); } else { b.disabled = false; b.textContent = 'Send this text'; alert((j && j.error) || 'Not sent.'); }
      });
    }; });
  }
  window.AMA_WATCH = function (el) {
    if (!on()) return;
    var b = el.querySelector('#dayWatch'); if (!b) { b = document.createElement('div'); b.id = 'dayWatch'; b.className = 'box'; b.style.cssText = 'margin:12px 0;border-left:5px solid #0B6A35';
      var c = el.querySelector('#dayCoach'); if (c) c.insertAdjacentElement('beforebegin', b); else el.insertBefore(b, el.firstChild); }
    draw(b);
    api({ op: 'get' }).then(function (j) { if (!b.isConnected) return; if (j && j.ok) { V.d = j; draw(b); } else b.remove(); }, function () { b.remove(); });
  };
})();
