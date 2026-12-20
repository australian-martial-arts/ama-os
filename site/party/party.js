/* 19 Dec 2026 (Tate): shared by the party pages: the invitation with its RSVP (party/invite/), the check-in tablet (party/?d=) and the
   printable cards (party/card/). AMA_PARTY.call talks to the amaos-party function (no sign-in); AMA_PARTY.form draws the parent's form:
   name, phone, email, each child, allergies, the waiver and a signature (signing is agreeing). */
(function () {
  var CFG = window.AMAOS_CONFIG || {}, URL_ = (CFG.supabaseUrl || '') + '/functions/v1/amaos-party';
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function call(b) {
    return fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json', apikey: CFG.supabaseAnonKey || '', Authorization: 'Bearer ' + (CFG.supabaseAnonKey || '') }, body: JSON.stringify(b) })
      .then(function (r) { return r.json(); }).catch(function () { return { ok: false, error: 'We couldn\u2019t reach AMA. Please check your connection and try again.' }; });
  }
  function phoneOk(v) { var d = String(v).replace(/[^\d+]/g, '').replace(/^\+?61/, '0'); return /^0[2-478]\d{8}$/.test(d); }
  function emailOk(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim()); }
  function names(k) { return k.length > 1 ? k.slice(0, -1).join(', ') + ' and ' + k[k.length - 1] : (k[0] || ''); }

  /* The form. o: { el, waiver: [paragraphs], pre: {parent, phone, email, kids}, button, emailRequired, notes (ask about allergies), onSubmit(rec) -> Promise<{ok, error}> } */
  function form(o) {
    var S = { parent: '', phone: '', email: '', kids: [''], notes: '', sig: '', tried: false, busy: false };
    if (o.pre) { S.parent = o.pre.parent || ''; S.phone = o.pre.phone || ''; S.email = o.pre.email || ''; if (o.pre.kids && o.pre.kids.length) S.kids = o.pre.kids.slice(); }
    var app = o.el;
    function problems() { var p = {};
      if (!S.parent.trim()) p.parent = 'Add your name.';
      if (!phoneOk(S.phone)) p.phone = 'Add a mobile or phone number, like 0412 345 678.';
      if ((o.emailRequired || S.email.trim()) && !emailOk(S.email)) p.email = 'Add an email address, like name@example.com.';
      S.kids.forEach(function (k, i) { if (!k.trim()) p['kid' + i] = 1; }); if (Object.keys(p).some(function (k) { return /^kid/.test(k); })) p.kids = S.kids.length > 1 ? 'Add each child\u2019s name (or take out the empty one).' : 'Add your child\u2019s name.';
      if (!S.sig) p.sig = 'Please sign to agree to the waiver.';
      return p; }
    function draw() {
      var P = S.tried ? problems() : {};
      var fld = function (key, label, type, ac, ph, req) { return '<label class="f" for="f_' + key + '">' + label + (req ? ' <i>*</i>' : ' <small>(optional)</small>') + '</label><input class="t' + (P[key] ? ' bad' : '') + '" id="f_' + key + '" data-k="' + key + '" type="' + type + '" autocomplete="' + ac + '" placeholder="' + ph + '" value="' + esc(S[key]) + '"' + (type === 'tel' ? ' inputmode="tel"' : '') + '><p class="err' + (P[key] ? ' on' : '') + '">' + esc(P[key] || '') + '</p>'; };
      app.innerHTML = '<div class="card"><h2>Parent</h2>' + fld('parent', 'Parent\u2019s name', 'text', 'name', 'Full name', 1) + fld('phone', 'Parent\u2019s phone', 'tel', 'tel', '0412 345 678', 1) + fld('email', 'Parent\u2019s email', 'email', 'email', 'name@example.com', o.emailRequired) + '</div>' +
        '<div class="card"><h2>' + (S.kids.length > 1 ? 'Children' : 'Child') + '</h2><p class="sub" style="margin-bottom:12px">Bringing more than one? Add each of them.</p>' +
        S.kids.map(function (k, i) { return '<div class="kid"><span class="num">' + (i + 1) + '</span><input class="t' + (P['kid' + i] ? ' bad' : '') + '" data-kid="' + i + '" type="text" autocomplete="off" autocapitalize="words" placeholder="' + (i ? 'Child\u2019s name' : 'Kid\u2019s name') + '" value="' + esc(k) + '" aria-label="Child ' + (i + 1) + ' name">' +
          (i ? '<button type="button" class="rm" data-rm="' + i + '" aria-label="Take out child ' + (i + 1) + '">\u00d7</button>' : '') + '</div>'; }).join('') +
        '<p class="err' + (P.kids ? ' on' : '') + '" id="kidErr" style="margin:-4px 0 10px">' + esc(P.kids || '') + '</p>' +
        (S.kids.length < 6 ? '<button type="button" class="add" id="add"><span style="font-size:20px;line-height:1">+</span> Add another child</button>' : '') +
        (o.notes ? '<label class="f" for="f_notes">Allergies or anything we should know <small>(optional)</small></label><input class="t" id="f_notes" data-k="notes" type="text" autocomplete="off" placeholder="e.g. nut allergy" value="' + esc(S.notes) + '">' : '') + '</div>' +
        '<div class="card"><h2>Waiver</h2><p class="sub" style="margin-bottom:12px">Please read, then sign below.</p><div class="waiver">' + (o.waiver || []).map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' +
        '<div class="sigw"><div class="sigh"><b>Parent\u2019s signature <i style="color:var(--red);font-style:normal">*</i></b><button type="button" id="sigClr">Clear</button></div>' +
        '<div class="sigpad' + (S.sig ? ' on' : '') + (P.sig ? ' bad' : '') + '" id="sigpad"><div class="ph"><span>Sign with your finger' + (matchMedia('(pointer:fine)').matches ? ' or mouse' : '') + '</span></div>' + (S.sig ? '' : '<div class="hint">Sign here</div>') + '<canvas id="sig" aria-label="Signature box"></canvas></div>' +
        '<p class="err' + (P.sig ? ' on' : '') + '" id="sigErr">' + esc(P.sig || '') + '</p></div></div>' +
        '<button type="button" class="go" id="go"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'Sending\u2026' : esc(o.button || 'Send')) + '</button><p class="err" id="goErr" style="text-align:center"></p>';
      wire();
    }
    function live() { var P = problems();
      ['parent', 'phone', 'email'].forEach(function (k) { var el = document.getElementById('f_' + k); el.classList.toggle('bad', !!P[k]); var e = el.nextElementSibling; e.classList.toggle('on', !!P[k]); e.textContent = P[k] || ''; });
      Array.prototype.forEach.call(app.querySelectorAll('[data-kid]'), function (el) { el.classList.toggle('bad', !!P['kid' + el.dataset.kid]); });
      var ke = document.getElementById('kidErr'); ke.classList.toggle('on', !!P.kids); ke.textContent = P.kids || '';
      var sp = document.getElementById('sigpad'); sp.classList.toggle('bad', !!P.sig); var se = document.getElementById('sigErr'); se.classList.toggle('on', !!P.sig); se.textContent = P.sig || ''; }
    function wire() {
      Array.prototype.forEach.call(app.querySelectorAll('[data-k]'), function (el) { el.oninput = function () { S[el.dataset.k] = el.value; if (S.tried) live(); }; });
      Array.prototype.forEach.call(app.querySelectorAll('[data-kid]'), function (el) { el.oninput = function () { S.kids[+el.dataset.kid] = el.value; if (S.tried) live(); }; });
      Array.prototype.forEach.call(app.querySelectorAll('[data-rm]'), function (b) { b.onclick = function () { S.kids.splice(+b.dataset.rm, 1); draw(); }; });
      var add = document.getElementById('add'); if (add) add.onclick = function () { S.kids.push(''); draw(); var ins = app.querySelectorAll('[data-kid]'); ins[ins.length - 1].focus(); };
      pad(); document.getElementById('go').onclick = submit;
    }
    function pad() {
      var box = document.getElementById('sigpad'), c = document.getElementById('sig'), x = c.getContext('2d'), dpr = Math.max(1, window.devicePixelRatio || 1), r = c.getBoundingClientRect();
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); x.scale(dpr, dpr); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#10241b'; x.lineWidth = 2.6;
      if (S.sig) { var im = new Image(); im.onload = function () { x.drawImage(im, 0, 0, r.width, r.height); }; im.src = S.sig; }
      var down = false, last = null, ink = 0, at = function (e) { var b = c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
      c.onpointerdown = function (e) { e.preventDefault(); down = true; last = at(e); try { c.setPointerCapture(e.pointerId); } catch (er) {} x.beginPath(); x.arc(last.x, last.y, 1.3, 0, 7); x.fillStyle = '#10241b'; x.fill(); var h = box.querySelector('.hint'); if (h) h.remove(); };
      c.onpointermove = function (e) { if (!down) return; e.preventDefault(); var p = at(e); x.beginPath(); x.moveTo(last.x, last.y); x.lineTo(p.x, p.y); x.stroke(); ink += Math.abs(p.x - last.x) + Math.abs(p.y - last.y); last = p; };
      c.onpointerup = c.onpointercancel = function () { if (!down) return; down = false; if (ink + (S.sig ? 999 : 0) > 40) { S.sig = c.toDataURL('image/png'); box.classList.add('on'); box.classList.remove('bad'); if (S.tried) live(); } };
      document.getElementById('sigClr').onclick = function () { S.sig = ''; ink = 0; x.clearRect(0, 0, c.width, c.height); box.classList.remove('on'); if (!box.querySelector('.hint')) { var h = document.createElement('div'); h.className = 'hint'; h.textContent = 'Sign here'; box.insertBefore(h, c); } if (S.tried) live(); };
    }
    function submit() {
      S.tried = true; var P = problems();
      if (Object.keys(P).length) { draw(); var f = app.querySelector('.bad'); if (f) { f.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (f.tagName === 'INPUT') f.focus({ preventScroll: true }); } return; }
      S.busy = true; draw();
      var rec = { parent: S.parent.trim(), phone: S.phone.trim(), email: S.email.trim(), kids: S.kids.map(function (k) { return k.trim(); }), notes: S.notes.trim(), signature: S.sig };
      Promise.resolve(o.onSubmit(rec)).then(function (r) { if (r && r.ok) return; S.busy = false; draw(); var e = document.getElementById('goErr'); e.textContent = (r && r.error) || 'That didn\u2019t go through. Please try again.'; e.classList.add('on'); });
    }
    draw();
  }
  window.AMA_PARTY = { call: call, form: form, esc: esc, names: names, phoneOk: phoneOk };
})();
