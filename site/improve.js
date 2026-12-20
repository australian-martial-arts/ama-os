/* 20 Dec 2026 (Tate, from Mark: "put a report a problem button ... ideally with evidence if we have it. So it's not telling on someone,
   but legitimate training and room for improvement ... we are always looking to improve as a team ... create a culture of continual
   development not attacks"). Two tabs:
   - Report a problem: what happened, where, what would make it better, and evidence (photos, screenshots, a link) if there is any.
   - All reports: what's happening with each one and the reply; anyone with access sets the status and replies.
   20 Dec 2026 (Tate): only managers, Tate and Bianca have it (IMP_WHO), and they all see every report. On their My Day too. Nothing goes to families. Reports are closed, never deleted. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'improve' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var TZ = 'Australia/Sydney', S = { el: null, tab: 'new', list: null, lead: false, areas: [], schools: [], status: {}, files: [], area: '', show: 'open', openId: 0 };
  function call(b) { return Promise.resolve(API(b)).then(function (r) { if (!r || r.ok === false) throw new Error((r && r.error) || 'Something went wrong.'); return r; }); }
  function toast(t, bad) { var d = document.createElement('div'); d.className = 'imp-toast' + (bad ? ' bad' : ''); d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 4000); }
  function today() { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); }
  function day(v) { if (!v) return ''; return new Date(String(v).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function when(v) { return v ? new Date(v).toLocaleString('en-AU', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''; }

  var CSS = '#tabImp .imp{max-width:880px}#tabImp .imp *{box-sizing:border-box}' +
    '#tabImp .imp-intro{background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--green);border-radius:12px;padding:14px 16px;margin:0 0 16px;line-height:1.5}#tabImp .imp-intro b{display:block;font-size:16px;margin-bottom:4px}#tabImp .imp-intro p{margin:4px 0;color:var(--ink-2);font-size:14px}' +
    '#tabImp .imp-seg{display:inline-flex;background:var(--panel-2);border:1px solid var(--line);border-radius:10px;padding:3px;margin:0 0 16px}#tabImp .imp-seg button{border:0;background:none;border-radius:8px;height:32px;padding:0 14px;font:inherit;font-size:14px;color:var(--ink-2);cursor:pointer}#tabImp .imp-seg button[aria-pressed=true]{background:var(--panel);color:var(--ink);font-weight:600;box-shadow:0 1px 2px rgba(16,40,24,.12)}' +
    '#tabImp .imp-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px;margin:0 0 12px}#tabImp .imp-l{display:block;font-weight:600;margin:16px 0 6px}#tabImp .imp-card > .imp-l:first-child,#tabImp .imp-row .imp-l{margin-top:0}#tabImp .imp-l small{font-weight:400;color:var(--ink-3)}' +
    '#tabImp .imp-in{width:100%;font:inherit;font-size:16px;padding:10px 12px;border:1px solid var(--line-2);border-radius:10px;background:var(--panel);color:var(--ink)}#tabImp textarea.imp-in{min-height:110px;resize:vertical;line-height:1.45}' +
    '#tabImp .imp-row{display:grid;grid-template-columns:1fr 1fr;gap:12px}#tabImp .imp-chips{display:flex;flex-wrap:wrap;gap:8px}#tabImp .imp-chips button{border:1px solid var(--line-2);background:var(--panel);border-radius:8px;padding:8px 12px;font:inherit;font-size:14px;cursor:pointer;color:var(--ink)}#tabImp .imp-chips button[aria-pressed=true]{border-color:var(--green);background:#e6f3ea;color:var(--green-2);font-weight:600}' +
    'html[data-theme=dark] #tabImp .imp-chips button[aria-pressed=true]{background:#183424;color:#7fd6a2}#tabImp .imp-hint{font-size:13px;color:var(--ink-3);margin:6px 0 0;line-height:1.45}' +
    '#tabImp .imp-ev{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}#tabImp .imp-ev span{position:relative;display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:8px;padding:4px 28px 4px 4px;font-size:13px;max-width:220px;background:var(--panel-2)}#tabImp .imp-ev img{width:44px;height:44px;object-fit:cover;border-radius:6px}#tabImp .imp-ev em{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#tabImp .imp-ev button{position:absolute;right:4px;top:50%;transform:translateY(-50%);border:0;background:none;font-size:18px;cursor:pointer;color:var(--ink-3)}' +
    '#tabImp .imp-add{display:inline-flex;align-items:center;gap:8px;border:1px dashed var(--line-2);border-radius:10px;padding:10px 14px;cursor:pointer;color:var(--ink-2);font-size:14px}#tabImp .imp-add input{display:none}' +
    '#tabImp .imp-foot{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:20px;padding-top:16px;border-top:1px solid var(--line)}#tabImp .imp-go{background:var(--green);color:#fff;border:0;border-radius:10px;padding:11px 20px;font:inherit;font-weight:600;cursor:pointer}#tabImp .imp-go:disabled{opacity:.6}#tabImp .imp-foot small{color:var(--ink-3);font-size:13px;flex:1;min-width:200px}' +
    '#tabImp .imp-it{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:0 0 12px}#tabImp .imp-ih{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px;color:var(--ink-3)}#tabImp .imp-ih b{color:var(--ink);font-size:14px;font-weight:600}#tabImp .imp-ih .sp{flex:1}' +
    '#tabImp .imp-st{font-size:12px;font-weight:500;border-radius:6px;padding:2px 8px;background:var(--panel-2);border:1px solid var(--line);color:var(--ink-2);white-space:nowrap}#tabImp .imp-st.new{background:var(--warn-bg);border-color:var(--warn-line);color:var(--gold-ink)}#tabImp .imp-st.fixed,#tabImp .imp-st.training{background:#e6f3ea;border-color:transparent;color:var(--green-2)}' +
    '#tabImp .imp-w{margin:8px 0 0;white-space:pre-wrap;line-height:1.5}#tabImp .imp-b{margin:6px 0 0;color:var(--ink-2);font-size:14px;white-space:pre-wrap}#tabImp .imp-b b{color:var(--ink);font-weight:600}' +
    '#tabImp .imp-rep{margin:10px 0 0;padding:10px 12px;border-left:3px solid var(--green);background:var(--panel-2);border-radius:0 8px 8px 0;font-size:14px;white-space:pre-wrap}#tabImp .imp-rep small{display:block;color:var(--ink-3);font-size:12px;margin-bottom:2px}' +
    '#tabImp .imp-lead{display:grid;grid-template-columns:200px 1fr auto;gap:8px;align-items:start;margin:12px 0 0;padding-top:12px;border-top:1px solid var(--line)}#tabImp .imp-lead textarea{min-height:44px}#tabImp .imp-lead select{font:inherit;font-size:14px;padding:8px;border:1px solid var(--line-2);border-radius:8px;background:var(--panel);color:var(--ink)}' +
    '#tabImp .imp-sm{border:1px solid var(--line-2);background:var(--panel);border-radius:8px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer;color:var(--ink)}#tabImp .imp-empty{color:var(--ink-3);text-align:center;padding:32px 0}' +
    '.imp-toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#14241b;color:#fff;padding:10px 16px;border-radius:10px;z-index:400;font-size:14px}.imp-toast.bad{background:#a5301f}' +
    '.imp-lb{position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:300;display:grid;place-items:center;padding:16px;cursor:zoom-out}.imp-lb img{max-width:100%;max-height:90vh;border-radius:8px}' +
    '@media(max-width:640px){#tabImp .imp-row{grid-template-columns:1fr}#tabImp .imp-lead{grid-template-columns:1fr}}';
  function css() { if (document.getElementById('impCss')) return; var st = document.createElement('style'); st.id = 'impCss'; st.textContent = CSS; document.head.appendChild(st); }

  function open(el) { css(); S.el = el; var m = /[?&]i=(\d+)/.exec(location.hash); if (m) { S.tab = 'list'; S.openId = +m[1]; } draw(); load(); }
  function load() { return call({ op: 'list' }).then(function (r) { S.list = r.list; S.lead = r.lead; S.areas = r.areas; S.schools = r.schools; S.status = r.status; if (S.tab === 'list' || !S.el.querySelector('#impWhat')) draw(); else seg(); }).catch(function (e) { toast(e.message, true); }); }
  function seg() { var t = S.el.querySelector('.imp-seg'); if (!t) return; var n = (S.list || []).filter(function (x) { return x.status === 'new'; }).length;
    t.innerHTML = [['new', 'Report a problem'], ['list', (S.lead ? 'All reports' : 'My reports') + (S.lead && n ? ' (' + n + ' new)' : '')]].map(function (x) { return '<button type="button" data-t="' + x[0] + '" aria-pressed="' + (S.tab === x[0]) + '">' + x[1] + '</button>'; }).join('');
    t.querySelectorAll('[data-t]').forEach(function (b) { b.onclick = function () { S.tab = b.dataset.t; draw(); }; }); }
  function draw() {
    S.el.innerHTML = '<div class="imp"><h2 class="sec">Report a problem</h2><div class="imp-seg" role="group" aria-label="View"></div><div class="imp-body"></div></div>'; seg();
    var b = S.el.querySelector('.imp-body'); if (S.tab === 'list') list(b); else form(b);
  }

  function form(b) {
    var areas = S.areas.length ? S.areas : [['classes', 'Classes and the mat'], ['desk', 'Front desk and phones'], ['bookings', 'Bookings, trials and admin'], ['families', 'Looking after families'], ['systems', 'AMA OS, the hub and other systems'], ['place', 'Cleaning, equipment and the building'], ['other', 'Something else']];
    var schools = S.schools.length ? S.schools : ['Auburn', 'Concord', 'Marrickville', 'Sydenham', 'Sylvania', 'All schools'];
    b.innerHTML = '<div class="imp-intro"><b>We are always looking to improve as a team</b><p>If something went wrong or could be done better, tell us here so we can fix it or plan some training. It is about learning, not blame.</p><p>Say what happened, not who to blame. Managers, Tate and Bianca read every report and reply here. Nobody else sees it.</p></div>' +
      '<div class="imp-card"><span class="imp-l">What is it about</span><div class="imp-chips" id="impArea">' + areas.map(function (a) { return '<button type="button" data-a="' + a[0] + '" aria-pressed="' + (S.area === a[0]) + '">' + esc(a[1]) + '</button>'; }).join('') + '</div>' +
      '<div class="imp-row" style="margin-top:16px"><label><span class="imp-l">Where</span><select class="imp-in" id="impSch"><option value="">Pick a school</option>' + schools.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select></label>' +
      '<label><span class="imp-l">When</span><input class="imp-in" type="date" id="impDay" value="' + today() + '" max="' + today() + '"></label></div>' +
      '<label><span class="imp-l">What happened</span><textarea class="imp-in" id="impWhat" maxlength="6000" placeholder="For example: the 4pm Dragons class started 10 minutes late because the mats weren\u2019t out"></textarea></label>' +
      '<p class="imp-hint">Stick to what you saw or heard, in order.</p>' +
      '<label><span class="imp-l">What would make it better <small>(optional)</small></span><textarea class="imp-in" id="impBetter" maxlength="4000" placeholder="A checklist, some training, a change to how we do it\u2026"></textarea></label>' +
      '<span class="imp-l">Evidence <small>(optional, if you have it)</small></span><label class="imp-add">+ Add photos or screenshots<input type="file" id="impFile" accept="image/*,application/pdf" multiple></label><div class="imp-ev" id="impEv"></div>' +
      '<label><span class="imp-l">Link <small>(optional: a call, text thread or page)</small></span><input class="imp-in" id="impLink" type="url" placeholder="https://"></label>' +
      '<div class="imp-foot"><button type="button" class="imp-go" id="impSend">Send</button><small>Managers, Tate and Bianca get an alert in AMA OS. Nothing goes to families.</small></div></div>';
    b.querySelectorAll('[data-a]').forEach(function (x) { x.onclick = function () { S.area = x.dataset.a; b.querySelectorAll('[data-a]').forEach(function (y) { y.setAttribute('aria-pressed', String(y === x)); }); }; });
    drawEv();
    b.querySelector('#impFile').onchange = function () { var fs = Array.prototype.slice.call(this.files || []); this.value = '';
      fs.forEach(function (f) { if (S.files.length >= 8) { toast('Up to 8 files.', true); return; } if (f.size > 8 * 1024 * 1024) { toast(f.name + ' is over 8 MB.', true); return; }
        var rd = new FileReader(); rd.onload = function () { S.files.push({ name: f.name, mime: f.type || 'image/jpeg', data: String(rd.result) }); drawEv(); }; rd.readAsDataURL(f); }); };
    b.querySelector('#impSend').onclick = function () { var go = this, what = b.querySelector('#impWhat').value.trim();
      if (!what) { toast('Say what happened.', true); b.querySelector('#impWhat').focus(); return; }
      go.disabled = true; go.textContent = 'Sending\u2026';
      call({ op: 'add', area: S.area || 'other', school: b.querySelector('#impSch').value, day: b.querySelector('#impDay').value, what: what, better: b.querySelector('#impBetter').value.trim(), link: b.querySelector('#impLink').value.trim(), files: S.files })
        .then(function () { S.files = []; S.area = ''; toast('Thanks. Sent.'); S.tab = 'list'; load().then(draw); })
        .catch(function (e) { go.disabled = false; go.textContent = 'Send'; toast(e.message, true); }); };
  }
  function drawEv() { var ev = S.el.querySelector('#impEv'); if (!ev) return;
    ev.innerHTML = S.files.map(function (f, i) { return '<span>' + (/^image\//.test(f.mime) ? '<img src="' + esc(f.data) + '" alt="">' : '') + '<em>' + esc(f.name) + '</em><button type="button" data-rm="' + i + '" aria-label="Remove">\u00d7</button></span>'; }).join('');
    ev.querySelectorAll('[data-rm]').forEach(function (x) { x.onclick = function () { S.files.splice(+x.dataset.rm, 1); drawEv(); }; }); }

  function list(b) {
    if (!S.list) { b.innerHTML = '<p class="note">Loading\u2026</p>'; return; }
    var A = {}; S.areas.forEach(function (a) { A[a[0]] = a[1]; });
    var L = S.list.filter(function (x) { return !S.lead || S.show === 'all' || x.status !== 'closed' && x.status !== 'fixed'; });
    var h = S.lead ? '<p style="margin:0 0 12px"><label style="font-size:14px;color:var(--ink-2)"><input type="checkbox" id="impAll"' + (S.show === 'all' ? ' checked' : '') + '> Show fixed and closed ones too</label></p>' : '';
    h += L.length ? L.map(function (x) {
      return '<div class="imp-it" id="imp-' + x.id + '"><div class="imp-ih"><b>' + esc(A[x.area] || 'Something else') + '</b>' + (x.school ? '<span>' + esc(x.school) + '</span>' : '') + (x.happened_on ? '<span>' + esc(day(x.happened_on)) + '</span>' : '') +
        (S.lead ? '<span>from ' + esc(String(x.by_name || '').split(' ')[0]) + '</span>' : '') + '<span class="sp"></span><span class="imp-st ' + esc(x.status) + '">' + esc(S.status[x.status] || x.status) + '</span></div>' +
        '<p class="imp-w">' + esc(x.what) + '</p>' + (x.better ? '<p class="imp-b"><b>Would make it better:</b> ' + esc(x.better) + '</p>' : '') +
        (x.files || x.link ? '<p class="imp-b">' + (x.files ? '<button type="button" class="imp-sm" data-ev="' + x.id + '">See evidence (' + x.files + ')</button> ' : '') + (x.link ? '<a href="' + esc(x.link) + '" target="_blank" rel="noopener">Open the link</a>' : '') + '</p><div class="imp-ev" data-evbox="' + x.id + '"></div>' : '') +
        (x.reply ? '<div class="imp-rep"><small>' + esc(String(x.reply_by || '').split(' ')[0]) + ', ' + esc(when(x.reply_at)) + '</small>' + esc(x.reply) + '</div>' : '') +
        (S.lead ? '<div class="imp-lead"><select data-st="' + x.id + '">' + Object.keys(S.status).map(function (k) { return '<option value="' + k + '"' + (k === x.status ? ' selected' : '') + '>' + esc(S.status[k]) + '</option>'; }).join('') + '</select>' +
          '<textarea class="imp-in" data-rp="' + x.id + '" placeholder="Reply to ' + esc(String(x.by_name || '').split(' ')[0]) + ': what we\u2019re doing about it">' + esc(x.reply || '') + '</textarea><button type="button" class="imp-sm" data-save="' + x.id + '">Save</button></div>' : '') + '</div>'; }).join('')
      : '<p class="imp-empty">' + (S.lead ? 'Nothing open.' : 'You haven\u2019t reported anything yet.') + '</p>';
    b.innerHTML = h;
    var all = b.querySelector('#impAll'); if (all) all.onchange = function () { S.show = this.checked ? 'all' : 'open'; list(b); };
    b.querySelectorAll('[data-ev]').forEach(function (x) { x.onclick = function () { var box = b.querySelector('[data-evbox="' + x.dataset.ev + '"]'); x.disabled = true;
      call({ op: 'files', id: +x.dataset.ev }).then(function (r) { box.innerHTML = r.files.map(function (f) { return '<span style="padding-right:8px;cursor:pointer" data-f="' + esc(f.id) + '"><em>' + esc(f.name) + '</em></span>'; }).join('');
        box.querySelectorAll('[data-f]').forEach(function (s) { s.onclick = function () { call({ op: 'file', id: s.dataset.f }).then(function (f) { var u = 'data:' + f.mime + ';base64,' + f.data;
          if (/^image\//.test(f.mime)) { var lb = document.createElement('div'); lb.className = 'imp-lb'; lb.innerHTML = '<img alt="" src="' + u + '">'; lb.onclick = function () { lb.remove(); }; document.body.appendChild(lb); }
          else { var a = document.createElement('a'); a.href = u; a.download = f.name; a.click(); } }).catch(function (e) { toast(e.message, true); }); }; }); }).catch(function (e) { x.disabled = false; toast(e.message, true); }); }; });
    b.querySelectorAll('[data-save]').forEach(function (x) { x.onclick = function () { var id = +x.dataset.save; x.disabled = true;
      call({ op: 'set', id: id, status: b.querySelector('[data-st="' + id + '"]').value, reply: b.querySelector('[data-rp="' + id + '"]').value.trim() })
        .then(function () { toast('Saved.'); return load(); }).catch(function (e) { x.disabled = false; toast(e.message, true); }); }; });
    if (S.openId) { var t = b.querySelector('#imp-' + S.openId); S.openId = 0; if (t) { t.scrollIntoView({ block: 'center' }); t.style.borderColor = 'var(--green)'; } }
  }
  window.AMA_IMPROVE = { open: open };
})();
