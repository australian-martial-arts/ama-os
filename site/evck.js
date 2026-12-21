/* 18 Dec 2026 (Tate: "for the checkin screen make it so events can sign into there and there is a dashboard for people that are there"):
   Event check-in. Today's holiday camp and Parents' Night Out: who's here, who isn't yet, who has gone home and who picked them up,
   medical and allergy notes at the top, and the parent's number to call. Kids sign themselves in on the check-in tablet by typing their
   name (like a class); staff can sign in, sign out and undo here. Reads the hub's Camp bookings and PNO bookings; nothing is sent. */
(function () {
  var S = { el: null, d: null, open: '', mode: '', t: 0, msg: '', busy: 0, f: {}, q: {} };
  var esc = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var A = function (b) { b.act = 'evck'; return window.AMAOS_API ? window.AMAOS_API(b) : Promise.resolve({ ok: false, error: 'Sign in again.' }); };
  var t12 = function (v) { var m = /^(\d{1,2}):(\d{2})/.exec(String(v || '')); if (!m) return v || ''; var h = +m[1]; return ((h % 12) || 12) + (m[2] === '00' ? '' : ':' + m[2]) + (h < 12 ? 'am' : 'pm'); };
  var ph = function (m) { return String(m || '').replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3'); };
  var med = function (p) { return [p.allergies && 'Allergies: ' + p.allergies, p.medical && 'Medical: ' + p.medical, p.medication && 'Medication: ' + p.medication].filter(Boolean).join(' · '); };
  var $q = function (s) { return S.el ? S.el.querySelector(s) : null; };

  function css() {
    if (document.getElementById('evCss')) return;
    var st = document.createElement('style'); st.id = 'evCss';
    /* 21 Dec 2026 (Tate: "redo the event check in for camp"): quieter, faster screen for the door */
    st.textContent = [
      '.ev2{max-width:1040px}.ev2 .ev-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px}',
      '.ev2 .ev-top h2{margin:0}.ev2 .ev-top p{margin:2px 0 0;color:var(--ink-3);font-size:13px}.ev2 .ev-tbtn{display:flex;gap:8px;flex-wrap:wrap}',
      '.ev2 .ev-card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px;margin:0 0 16px}',
      '.ev2 .ev-hd{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 16px}.ev2 .ev-hd h3{margin:0;font-size:20px;font-weight:600}.ev2 .ev-hd .ev-sub{margin:0;color:var(--ink-3);font-size:13px}.ev2 .ev-hd .sp{flex:1}',
      '.ev2 .ev-sub{color:var(--ink-3);font-size:13px;margin:0 0 12px}',
      '.ev2 .ev-prog{display:flex;height:10px;border-radius:5px;overflow:hidden;background:var(--panel-2,#eef1ef);margin:0 0 8px}.ev2 .ev-prog i{display:block;height:100%}.ev2 .ev-prog .h{background:var(--green)}.ev2 .ev-prog .g{background:var(--ink-3);opacity:.45}',
      '.ev2 .ev-nums{display:flex;gap:16px;flex-wrap:wrap;font-size:13px;color:var(--ink-2);margin:0 0 16px;font-variant-numeric:tabular-nums}.ev2 .ev-nums b{font-size:15px;color:var(--ink);font-weight:600;margin-right:3px}.ev2 .ev-nums .hn b{color:var(--green)}.ev2 .ev-nums .np b{color:var(--err,#b42318)}',
      '.ev2 .ev-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 8px}.ev2 .ev-seg{display:inline-flex;background:var(--panel-2,#eef1ef);border-radius:10px;padding:3px;gap:2px;flex-wrap:wrap}',
      '.ev2 .ev-seg button{font:inherit;font-size:13px;border:0;background:none;color:var(--ink-2);padding:6px 10px;border-radius:8px;cursor:pointer}.ev2 .ev-seg button[aria-pressed="true"]{background:var(--panel);color:var(--ink);font-weight:600;box-shadow:0 0 0 1px var(--line)}',
      '.ev2 .ev-seg small{color:var(--ink-3);margin-left:4px;font-variant-numeric:tabular-nums}.ev2 .ev-q{flex:1;min-width:160px;max-width:280px;font:inherit;font-size:14px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--ink)}',
      '.ev2 .ev-med{border:1px solid var(--bad-line,#f1b5ab);background:var(--bad-bg,#fff1ee);border-radius:12px;padding:12px 16px;margin:0 0 12px;font-size:13.5px}.ev2 .ev-med h4{margin:0 0 4px;font-size:13px;font-weight:600;color:var(--err,#b42318)}.ev2 .ev-med div{padding:2px 0}',
      '.ev2 .ev-h{font-size:12px;font-weight:600;color:var(--ink-3);margin:16px 0 4px}',
      '.ev2 .ev-p{border-top:1px solid var(--line)}.ev2 .ev-r{display:flex;gap:12px;align-items:center;padding:10px 4px;cursor:pointer;border-radius:8px}.ev2 .ev-r:hover{background:var(--panel-2,#f4f6f5)}',
      '.ev2 .ev-av{flex:none;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;background:var(--panel-2,#eef1ef);color:var(--ink-2)}',
      '.ev2 .ev-av.here{background:var(--green);color:#fff}.ev2 .ev-av.gone{background:none;border:1px dashed var(--line-2,var(--line));color:var(--ink-3)}',
      '.ev2 .ev-who{flex:1;min-width:0}.ev2 .ev-who b{font-weight:600}.ev2 .ev-who small{color:var(--ink-3);font-size:12.5px;margin-left:6px}.ev2 .ev-who .s2{font-size:12.5px;color:var(--ink-3);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ev2 .tg{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:500;border-radius:6px;padding:1px 6px;margin-left:6px;vertical-align:1px;border:1px solid var(--line);color:var(--ink-2)}',
      '.ev2 .tg:before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.8}.ev2 .tg.bad{color:var(--err,#b42318);border-color:var(--bad-line,#f1b5ab)}.ev2 .tg.warn{color:var(--gold-ink,#8a5a00)}.ev2 .tg.ok{color:var(--green)}',
      '.ev2 .ev-act{display:flex;gap:6px;flex:none}',
      '.ev2 .ev-x{padding:4px 4px 16px 52px}.ev2 .ev-dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px 20px;font-size:13.5px;margin:0 0 12px}.ev2 .ev-dl div span{display:block;font-size:12px;color:var(--ink-3)}.ev2 .ev-dl a{color:var(--green);font-weight:500;text-decoration:none}',
      '.ev2 .ev-dl .bad{color:var(--err,#b42318)}.ev2 .ev-btns{display:flex;gap:8px;flex-wrap:wrap;align-items:center}',
      '.ev2 .ev-box{margin:8px 0 0;padding:12px 16px;border:1px solid var(--line);border-radius:12px;background:var(--bg)}.ev2 .ev-box h4{margin:0 0 8px;font-size:14px;font-weight:600}',
      '.ev2 .ev-fg input:not([type=checkbox]),.ev2 .ev-fg select,.ev2 .ev-fg textarea{font:inherit;font-size:14px;width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--ink);box-sizing:border-box}',
      '.ev2 .ev-fg{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:0 0 12px}.ev2 .ev-fg label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--ink-2)}.ev2 .ev-fg .w{grid-column:1/-1}',
      '.ev2 .ev-err{color:var(--err,#b42318);font-size:13px;margin:0 0 8px}',
      '.ev2 .btn{padding:8px 14px;font-size:14px;border-radius:10px;cursor:pointer;width:auto}.ev2 .btn.ghost{background:none;border:1px solid var(--line);color:var(--ink-2);font-weight:500}.ev2 .btn.sm{padding:6px 10px;font-size:13px}',
      '.ev2 .ev-set .ev-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.ev2 .ev-f{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--ink-2)}.ev2 .ev-f input{font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--ink);max-width:180px}',
      '.ev2 .ev-sw{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-top:1px solid var(--line);cursor:pointer}.ev2 .ev-sw input{margin-top:3px;width:18px;height:18px;accent-color:var(--green)}.ev2 .ev-sw b{display:block;font-size:14px;font-weight:600}.ev2 .ev-sw small{display:block;color:var(--ink-3);font-size:12.5px}',
      '.ev2 .ev-empty{color:var(--ink-3);font-size:14px;padding:16px 4px}',
      '@media(max-width:700px){.ev2 .ev-card{padding:16px}.ev2 .ev-x{padding-left:4px}.ev2 .ev-r{flex-wrap:wrap}.ev2 .ev-act{width:100%;justify-content:flex-end}.ev2 .ev-q{max-width:none}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  var initials = function (n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); };
  var unpaid = function (e, p) { return e.kind === 'camp' && p.paid && !/^paid$/i.test(p.paid); };
  var man = function () { return !!(S.d && S.d.canManage); };
  var findP = function (k) { var r = null; ((S.d && S.d.events) || []).forEach(function (e) { (e.people || []).forEach(function (x) { if (e.key + '|' + x.key === k) r = { e: e, p: x }; }); }); return r; };
  var CF = [['Child', 'Child\u2019s name'], ['Age', 'Age'], ['Parent first', 'Parent first name'], ['Parent last', 'Parent last name'], ['Mobile', 'Parent mobile'], ['Email', 'Email'],
    ['Pickup people', 'Who can pick up'], ['Emergency contact', 'Emergency contact'], ['Allergies', 'Allergies'], ['Medical', 'Medical'], ['Medication', 'Medication'], ['Member', 'AMA member'], ['Photo OK', 'Photos OK'], ['Notes', 'Notes']];
  function fields(v, add) {
    return '<div class="ev-fg">' + CF.map(function (f) { var k = f[0], val = v[k] == null ? '' : v[k];
      if (k === 'Member' || k === 'Photo OK') return '<label>' + f[1] + '<select data-f="' + k + '">' + (k === 'Member' ? ['', 'Yes', 'No', 'Not sure'] : ['', 'Yes', 'No']).map(function (o) { return '<option' + (o === val ? ' selected' : '') + ' value="' + o + '">' + (o || '\u2013') + '</option>'; }).join('') + '</select></label>';
      if (k === 'Notes') return add ? '' : '<label class="w">' + f[1] + '<textarea data-f="Notes" rows="2">' + esc(val) + '</textarea></label>';
      return '<label>' + f[1] + (/^(Child|Parent first|Mobile)$/.test(k) ? ' *' : '') + '<input data-f="' + k + '" value="' + esc(val) + '"' + (k === 'Mobile' ? ' inputmode="tel" placeholder="04"' : k === 'Age' ? ' inputmode="numeric"' : '') + ' autocomplete="off"></label>'; }).join('') + '</div>';
  }
  var grab = function (box) { var o = {}; Array.prototype.forEach.call(box.querySelectorAll('[data-f]'), function (i) { o[i.dataset.f] = i.value.trim(); }); return o; };
  var PAYS = ['Cash', 'Card', 'Bank transfer', 'Square link'];

  function addCard() {
    var v = S.addV || {};
    return '<div class="ev-card" id="evAddC"><div class="ev-hd"><h3>Add a child to today\u2019s camp</h3><span class="sp"></span><button class="btn ghost sm" id="evAddX">Close</button></div>' +
      '<p class="ev-sub">It goes into the hub\u2019s camp bookings within a few minutes. Nothing is texted or emailed to the family.</p>' + fields(v, true) +
      '<div class="ev-fg"><label>Paid<select id="evAddPay"><option value="">Not paid yet</option>' + PAYS.map(function (x) { return '<option' + (S.addPay === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
      '<label>Amount ($)<input id="evAddTot" inputmode="numeric" value="' + esc(S.addTot == null ? 80 : S.addTot) + '"></label>' +
      '<label style="flex-direction:row;align-items:center;gap:8px;padding-top:18px"><input type="checkbox" id="evAddIn" style="width:18px;height:18px;accent-color:var(--green)"' + (S.addIn === false ? '' : ' checked') + '> Sign them in now</label></div>' +
      (S.addErr ? '<p class="ev-err">' + esc(S.addErr) + '</p>' : '') + '<div class="ev-btns"><button class="btn" id="evAddGo">Add to camp</button></div></div>';
  }

  function row(e, p) {
    var k = e.key + '|' + p.key, m = med(p), open = S.open === k, np = unpaid(e, p);
    var s2 = p.state === 'here' ? 'In ' + p.in + (p.stay === true ? ' \u00b7 staying for class' : p.stay === false ? ' \u00b7 going home after' : '') : p.state === 'gone' ? 'Home ' + p.out + (p.picked ? ' with ' + p.picked : '') : (p.parent || '') + (p.mobile ? ' \u00b7 ' + ph(p.mobile) : '');
    var btn = p.state === 'here' ? '<button class="btn sm" data-out="' + esc(k) + '">Sign out</button>' : p.state === 'gone' ? '' : '<button class="btn sm" data-in="' + esc(k) + '">Sign in</button>';
    var h = '<div class="ev-p"><div class="ev-r" data-row="' + esc(k) + '"><div class="ev-av ' + p.state + '">' + (p.state === 'here' ? '\u2713' : esc(initials(p.name))) + '</div><div class="ev-who"><b>' + esc(p.name) + '</b>' + (p.age ? '<small>' + esc(p.age) + '</small>' : '') +
      (m ? '<span class="tg bad">Medical</span>' : '') + (np ? '<span class="tg bad">Not paid</span>' : '') + (p.stay === true && p.state !== 'gone' ? '<span class="tg ok">Class after</span>' : '') + (/^no$/i.test(p.photoOk) ? '<span class="tg">No photos</span>' : '') + (p.door ? '<span class="tg warn">Added today</span>' : '') +
      '<div class="s2">' + esc(s2) + '</div></div><div class="ev-act">' + btn + '</div></div>';
    if (open) h += detail(e, p, k);
    return h + '</div>';
  }

  function detail(e, p, k) {
    var m = med(p), np = unpaid(e, p), cm = e.kind === 'camp';
    var h = '<div class="ev-x"><div class="ev-dl">' +
      '<div><span>Parent</span>' + esc(p.parent || '\u2013') + (p.mobile ? ' \u00b7 <a href="tel:' + esc(p.mobile) + '">' + esc(ph(p.mobile)) + '</a>' : '') + '</div>' +
      '<div><span>Who can pick up</span>' + esc(p.pickup || 'Not on the booking') + '</div>' +
      (p.emergency ? '<div><span>Emergency contact</span>' + esc(p.emergency) + '</div>' : '') +
      (m ? '<div><span>Medical and allergies</span><b class="bad">' + esc(m) + '</b></div>' : '') +
      (p.notes ? '<div><span>Notes</span>' + esc(p.notes) + '</div>' : '') +
      (p.days && p.days.length > 1 ? '<div><span>Camp days</span>' + esc(p.days.map(function (x) { return new Date(x + 'T12:00:00Z').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); }).join(', ')) + '</div>' : '') +
      '<div><span>Payment</span>' + (np ? '<b class="bad">' + esc(p.paid) + '</b>' : esc(p.paid || '\u2013')) + (p.total ? ' \u00b7 $' + esc(p.total) : '') + '</div>' +
      (p.state !== 'due' ? '<div><span>Today</span>In ' + esc(p.in) + (p.inBy ? ' (' + esc(p.inBy) + ')' : '') + (p.state === 'gone' ? ', out ' + esc(p.out) + ' with ' + esc(p.picked) + (p.outBy ? ' (' + esc(p.outBy) + ')' : '') : '') + '</div>' : '') +
      '</div>';
    if (S.mode === 'out') h += outBox(p);
    else if (S.mode === 'pay') h += '<div class="ev-box"><h4>How did they pay?</h4><div class="ev-btns">' + PAYS.map(function (x) { return '<button class="btn sm" data-pay="' + x + '">' + x + '</button>'; }).join('') + '<button class="btn ghost sm" data-mode="">Cancel</button></div>' +
      '<p class="ev-sub" style="margin:8px 0 0">Marks the whole booking paid' + (p.booking ? ' (' + esc(p.booking) + ')' : '') + '. Nothing is sent to the family.</p></div>';
    else if (S.mode === 'edit') h += '<div class="ev-box" id="evEd"><h4>Edit details</h4>' + fields({ Child: p.name, Age: p.age, 'Parent first': p.parentFirst, 'Parent last': p.parentLast, Mobile: p.mobile, Email: p.email, 'Pickup people': p.pickup, 'Emergency contact': p.emergency,
      Allergies: p.allergies, Medical: p.medical, Medication: p.medication, Member: p.member, 'Photo OK': p.photoOk, Notes: p.notes }) + (S.edErr ? '<p class="ev-err">' + esc(S.edErr) + '</p>' : '') +
      '<div class="ev-btns"><button class="btn" id="evEdGo">Save</button><button class="btn ghost" data-mode="">Cancel</button><span class="ev-sub" style="margin:0">Parent details change for every child on the booking.</span></div></div>';
    else {
      var b = [];
      if (p.state === 'here' && cm) b.push(p.stay === true ? '<button class="btn ghost sm" data-stay="0">Not staying for class</button>' : '<button class="btn ghost sm" data-stay="1">Staying for class after</button>');
      if (np && man()) b.push('<button class="btn sm" data-mode="pay">Mark paid</button>');
      if (cm && man()) b.push('<button class="btn ghost sm" data-mode="edit">Edit details</button>');
      if (p.state === 'here') b.push('<button class="btn ghost sm" data-unin="' + esc(k) + '">Undo sign-in</button>');
      if (p.state === 'gone') b.push('<button class="btn ghost sm" data-unout="' + esc(k) + '">Undo sign-out</button>');
      if (b.length) h += '<div class="ev-btns">' + b.join('') + '</div>';
    }
    return h + '</div>';
  }

  function outBox(p) {
    var who = String(p.pickup || '').split(/,|;|\band\b/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 6);
    return '<div class="ev-box"><h4>Who picked ' + esc(p.name.split(' ')[0]) + ' up?</h4><div class="ev-btns" style="margin:0 0 8px">' + who.map(function (w) { return '<button class="btn sm" data-pick="' + esc(w) + '">' + esc(w) + '</button>'; }).join('') +
      (p.stay === true ? '<button class="btn sm" data-pick="Stayed on for class">Stayed on for class</button>' : '') + '</div>' +
      (who.length ? '' : '<p class="ev-err">No pick-up people on the booking: check with the parent.</p>') +
      '<div class="ev-btns"><input id="evWho" placeholder="Someone else: their name" autocomplete="off" style="max-width:260px;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--ink)"><button class="btn sm" id="evWhoGo">Sign out</button>' + (S.d && S.d.rules && !S.d.rules.needPickup ? '<button class="btn ghost sm" id="evNoName">Without a name</button>' : '') + '<button class="btn ghost sm" data-mode="">Cancel</button></div></div>';
  }

  var FL = [['all', 'All'], ['due', 'To come'], ['here', 'Here'], ['gone', 'Gone home'], ['unpaid', 'Not paid'], ['stay', 'Class after']];
  function eventCard(e, d) {
    var ppl = e.people, cnt = { all: ppl.length, due: e.due, here: e.here, gone: e.gone, unpaid: ppl.filter(function (p) { return unpaid(e, p); }).length, stay: ppl.filter(function (p) { return p.stay === true && p.state !== 'gone'; }).length };
    var f = S.f[e.key] || 'all', q = String(S.q[e.key] || '').toLowerCase().trim();
    var list = ppl.filter(function (p) { return (f === 'all' || (f === 'unpaid' ? unpaid(e, p) : f === 'stay' ? p.stay === true && p.state !== 'gone' : p.state === f)) && (!q || (p.name + ' ' + p.parent).toLowerCase().indexOf(q) > -1); });
    var meds = ppl.filter(function (p) { return med(p) && p.state !== 'gone'; }), pc = function (n) { return e.booked ? (100 * n / e.booked).toFixed(2) + '%' : '0'; };
    var h = '<div class="ev-card"><div class="ev-hd"><div><h3>' + esc(e.title) + '</h3><p class="ev-sub" style="margin:2px 0 0">' + esc(e.school) + ' \u00b7 ' + esc(t12(e.start)) + '\u2013' + esc(t12(e.end)) + '</p></div><span class="sp"></span>' +
      (e.kind === 'camp' && man() ? '<button class="btn sm" data-add="1">Add a child</button>' : '') +
      (d.rules && d.rules.selfOut ? '<button class="btn ghost sm" data-evqr="' + esc(e.key) + '" data-evs="' + esc(e.school) + '" data-evt="' + esc(e.title) + '">Sign-out QR code</button>' : '') + '</div>' +
      '<div class="ev-prog" role="img" aria-label="' + e.here + ' here, ' + e.gone + ' gone home, ' + e.due + ' to come"><i class="h" style="width:' + pc(e.here) + '"></i><i class="g" style="width:' + pc(e.gone) + '"></i></div>' +
      '<div class="ev-nums"><span class="hn"><b>' + e.here + '</b>here</span><span><b>' + e.due + '</b>to come</span><span><b>' + e.gone + '</b>gone home</span><span><b>' + e.booked + '</b>booked</span>' +
      (cnt.unpaid ? '<span class="np"><b>' + cnt.unpaid + '</b>not paid</span>' : '') + (cnt.stay ? '<span><b>' + cnt.stay + '</b>staying for class</span>' : '') + '</div>' +
      (meds.length ? '<div class="ev-med"><h4>Medical and allergies</h4>' + meds.map(function (p) { return '<div><b>' + esc(p.name) + '</b>: ' + esc(med(p)) + '</div>'; }).join('') + '</div>' : '') +
      '<div class="ev-tools"><div class="ev-seg">' + FL.filter(function (x) { return x[0] === 'all' || cnt[x[0]] || f === x[0]; }).map(function (x) { return '<button data-flt="' + x[0] + '" data-fev="' + esc(e.key) + '" aria-pressed="' + (f === x[0]) + '">' + x[1] + '<small>' + cnt[x[0]] + '</small></button>'; }).join('') + '</div>' +
      '<input class="ev-q" data-q="' + esc(e.key) + '" placeholder="Find a child" value="' + esc(S.q[e.key] || '') + '" autocomplete="off"></div>';
    if (!list.length) h += '<p class="ev-empty">' + (q ? 'No one by that name.' : 'No one here.') + '</p>';
    else if (f === 'all' && !q) [['Here now', 'here'], ['To come', 'due'], ['Gone home', 'gone']].forEach(function (g) { var l = list.filter(function (p) { return p.state === g[1]; }); if (l.length) h += '<div class="ev-h">' + g[0] + ' \u00b7 ' + l.length + '</div>' + l.map(function (p) { return row(e, p); }).join(''); });
    else h += list.map(function (p) { return row(e, p); }).join('');
    return h + '</div>';
  }

  function draw() {
    if (!S.el) return; var d = S.d, fq = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.q, pos = fq ? document.activeElement.selectionStart : 0;
    var today = new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Australia/Sydney' });
    var hasCamp = d && (d.events || []).some(function (e) { return e.kind === 'camp'; });
    var h = '<div class="ev2"><div class="ev-top"><div>' + (S.embed ? '<p>' + esc(today) + ' \u00b7 kids sign in on the check-in tablet by typing their name, or with \u201cHere for holiday camp?\u201d</p>' : '<h2>Event check-in</h2><p>' + esc(today) + ' \u00b7 kids sign in on the check-in tablet by typing their name</p>') + '</div><div class="ev-tbtn">' +
      (d && man() && !hasCamp ? '<button class="btn sm" data-add="1">Add a child to camp</button>' : '') + (d && d.canEdit ? '<button class="btn ghost sm" id="evSet" aria-pressed="' + !!S.set + '">Settings</button>' : '') + '<button class="btn ghost sm" id="evRef">Refresh</button></div></div>';
    if (S.msg) h += '<p class="msg err">' + esc(S.msg) + '</p>';
    if (S.set && d && d.rules) h += setCard(d.rules);
    if (S.add) h += addCard();
    if (!d) h += '<p class="note">Loading\u2026</p>';
    else if (!(d.events || []).length) h += '<div class="ev-card"><p style="margin:0">No holiday camp or Parents\u2019 Night Out today.</p></div>';
    else d.events.forEach(function (e) { h += eventCard(e, d); });
    S.el.innerHTML = h + '</div>';
    wire();
    if (fq) { var qi = S.el.querySelector('[data-q="' + fq.replace(/"/g, '') + '"]'); if (qi) { qi.focus(); try { qi.setSelectionRange(pos, pos); } catch (x) {} } }
  }

  function wire() {
    var each = function (sel, fn) { Array.prototype.forEach.call(S.el.querySelectorAll(sel), fn); };
    $q('#evRef').onclick = function () { S.open = ''; S.mode = ''; load(); };
    each('[data-evqr]', function (b) { b.onclick = function () { qrPage(b.dataset.evqr, b.dataset.evs, b.dataset.evt); }; });
    if ($q('#evSet')) $q('#evSet').onclick = function () { S.set = !S.set; S.setMsg = ''; draw(); };
    if ($q('#evSave')) $q('#evSave').onclick = saveSet;
    if ($q('#evSetX')) $q('#evSetX').onclick = function () { S.set = false; draw(); };
    each('[data-add]', function (b) { b.onclick = function () { S.add = true; S.addErr = ''; draw(); var c = $q('#evAddC'); if (c) { c.scrollIntoView({ block: 'start', behavior: 'smooth' }); var i = c.querySelector('[data-f="Child"]'); if (i) i.focus(); } }; });
    if ($q('#evAddX')) $q('#evAddX').onclick = function () { S.add = false; S.addV = null; draw(); };
    if ($q('#evAddGo')) $q('#evAddGo').onclick = addGo;
    each('[data-flt]', function (b) { b.onclick = function () { S.f[b.dataset.fev] = b.dataset.flt; S.open = ''; draw(); }; });
    each('[data-q]', function (i) { i.oninput = function () { S.q[i.dataset.q] = i.value; draw(); }; });
    each('[data-row]', function (r) { r.onclick = function (ev) { if (ev.target.closest('button,a,input')) return; var k = r.dataset.row; S.open = S.open === k && !S.mode ? '' : k; S.mode = ''; S.edErr = ''; draw(); }; });
    each('[data-in]', function (b) { b.onclick = function () { act('in', b.dataset.in); }; });
    each('[data-out]', function (b) { b.onclick = function () { S.open = b.dataset.out; S.mode = 'out'; draw(); var w = $q('#evWho'); if (w) w.scrollIntoView({ block: 'center' }); }; });
    each('[data-mode]', function (b) { b.onclick = function () { S.mode = b.dataset.mode; S.edErr = ''; if (!S.mode && S.open && !findP(S.open)) S.open = ''; draw(); }; });
    each('[data-unin]', function (b) { b.onclick = function () { if (confirm('Take this sign-in out? (Use this if they were signed in by mistake.)')) act('unin', b.dataset.unin); }; });
    each('[data-unout]', function (b) { b.onclick = function () { act('unout', b.dataset.unout); }; });
    each('[data-stay]', function (b) { b.onclick = function () { act('stay', S.open, { stay: b.dataset.stay === '1' }, true); }; });
    each('[data-pick]', function (b) { b.onclick = function () { act('out', S.open, { picked: b.dataset.pick }); }; });
    each('[data-pay]', function (b) { b.onclick = function () { var x = findP(S.open); if (!x) return; b.disabled = true; A({ op: 'paid', person: x.p.key, pay: b.dataset.pay }).then(function (r) { done(r, r && r.ok ? 'Marked paid (' + b.dataset.pay + ').' : ''); }, offline); }; });
    if ($q('#evEdGo')) $q('#evEdGo').onclick = function () { var x = findP(S.open); if (!x) return; var b = $q('#evEdGo'); b.disabled = true;
      A({ op: 'edit', person: x.p.key, set: grab($q('#evEd')) }).then(function (r) { if (r && r.ok) done(r, r.changed && r.changed.length ? 'Saved: ' + r.changed.join(', ') + '.' : 'Nothing changed.'); else { S.edErr = (r && r.error) || 'Not saved.'; draw(); } }, offline); };
    if ($q('#evNoName')) $q('#evNoName').onclick = function () { act('out', S.open, { picked: '' }); };
    if ($q('#evWhoGo')) { $q('#evWhoGo').onclick = function () { var v = $q('#evWho').value.trim(); if (!v) { $q('#evWho').focus(); return; } // 18 Dec 2026 (Mark): someone not on the pick-up list needs a check first
      var x = findP(S.open), P = x && x.p, list = String((P && P.pickup) || '') + ' ' + String((P && P.parent) || ''), on = v.toLowerCase().split(/\s+/).some(function (w) { return w.length > 2 && list.toLowerCase().indexOf(w) > -1; });
      if (!on && (!S.d || !S.d.rules || S.d.rules.pickupCheck) && !window.confirm(v + ' is not on the pick-up list' + (P && P.pickup ? ' (' + P.pickup + ')' : '') + '. Call the parent to check before letting them go. Sign out to ' + v + '?')) return; act('out', S.open, { picked: v }); };
      $q('#evWho').onkeydown = function (e) { if (e.key === 'Enter') $q('#evWhoGo').click(); }; }
  }
  function toast(t) { if (!t) return; var o = document.getElementById('evToast'); if (o) o.remove(); var x = document.createElement('div'); x.id = 'evToast'; x.textContent = t; x.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--ink,#10241b);color:var(--panel,#fff);padding:10px 16px;border-radius:10px;font-size:14px;z-index:9999';
    document.body.appendChild(x); setTimeout(function () { x.remove(); }, 2600); }
  function done(r, t) { if (r && r.ok) { S.mode = ''; S.msg = ''; toast(t); load(); } else { S.msg = (r && r.error) || 'That didn\u2019t work.'; draw(); } }
  function offline() { S.msg = 'No internet just now.'; draw(); }
  function addGo() {
    var c = $q('#evAddC'), v = grab(c), b = $q('#evAddGo'); S.addV = v; S.addPay = $q('#evAddPay').value; S.addTot = $q('#evAddTot').value; S.addIn = $q('#evAddIn').checked;
    if (!v.Child) { S.addErr = 'Type the child\u2019s name.'; draw(); return; } if (!v['Parent first']) { S.addErr = 'Type the parent\u2019s first name.'; draw(); return; }
    b.disabled = true; b.textContent = 'Adding\u2026';
    var send = function (again) { A(Object.assign({ op: 'add', pay: S.addPay, total: S.addTot, signIn: S.addIn, again: !!again }, v)).then(function (r) {
      if (r && r.dup && !again) { if (confirm(r.error + ' Add them again anyway?')) return send(true); b.disabled = false; b.textContent = 'Add to camp'; return; }
      if (r && r.ok) { S.add = false; S.addV = null; S.addPay = ''; S.addTot = null; S.addErr = ''; toast(v.Child + ' added to camp' + (S.addIn ? ' and signed in.' : '.')); load(); }
      else { S.addErr = (r && r.error) || 'Not added.'; draw(); } }, function () { S.addErr = 'No internet just now.'; draw(); }); };
    send(false);
  }

  /* 19 Dec 2026 (Tate: "add settings to the page so we can edit this, like can sign into other things"): the event check-in rules.
     Shown to Mark, Tate, management and whoever can set up check-in tablets. Saved for every tablet at once. */
  var hm12 = function (v) { return t12(v); };
  function setCard(r) {
    var tg = function (k, t, sub) { return '<label class="ev-sw"><input type="checkbox" data-r="' + k + '"' + (r[k] ? ' checked' : '') + '><span><b>' + t + '</b><small>' + sub + '</small></span></label>'; };
    var num = function (k, t) { return '<label class="ev-f"><span>' + t + '</span><input type="number" min="0" max="480" step="5" data-r="' + k + '" value="' + esc(r[k]) + '"></label>'; };
    var tm = function (k, t) { return '<label class="ev-f"><span>' + t + '</span><input type="time" step="300" data-r="' + k + '" value="' + esc(r[k]) + '"></label>'; };
    var camp = hm12(r.campStart) + '–' + hm12(r.campEnd), from = function (st) { var m = /^(\d+):(\d+)/.exec(st); if (!m) return ''; var x = +m[1] * 60 + +m[2] - r.opensBefore; x = (x + 1440) % 1440; return hm12(String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0')); };
    return '<div class="ev-card ev-set"><h3>Settings</h3><p class="ev-sub">For every check-in tablet. Right now kids can sign in to holiday camp from ' + esc(from(r.campStart)) + ' (camp runs ' + esc(camp) + ').</p>' +
      '<div class="ev-h">When kids can sign in on the tablet</div><div class="ev-grid">' + num('opensBefore', 'Opens, minutes before it starts') + num('closesAfter', 'Closes, minutes after it ends') + '</div>' +
      '<div class="ev-h">Times</div><div class="ev-grid">' + tm('campStart', 'Holiday camp starts') + tm('campEnd', 'Holiday camp ends') + tm('pnoStart', 'Parents\u2019 Night Out starts (if the event has no time)') + tm('pnoEnd', 'Parents\u2019 Night Out ends (if the event has no time)') + '</div>' +
      '<div class="ev-h">Signing in</div>' +
      tg('camp', 'Holiday camp kids can sign in on the tablet', 'Off: only staff sign them in.') +
      tg('pno', 'Parents\u2019 Night Out kids can sign in on the tablet', 'Off: only staff sign them in.') +
      tg('selfIn', 'Kids sign themselves in', 'Off: the tablet tells them to see a staff member, and staff sign them in with the PIN or here.') +
      tg('alsoClasses', 'They can also sign in to their normal classes', 'A member booked into camp or PNO still sees their own classes when they type their name. Off: only the event shows that day.') +
      tg('onlyEvent', 'Camp only: hide normal classes on the tablet', 'While camp (or a Parents\u2019 Night Out) is open for sign-in at a school, members who type their name only get the camp (to join it at the door), not their normal classes. Promo kids don\u2019t show.') +
      tg('askStay', 'Ask camp kids if they\u2019re staying for classes', 'After signing in to camp, the tablet asks \u201cAre you staying for classes after camp today?\u201d. The answer shows here.') +
      tg('anySchool', 'Sign in at any school\u2019s tablet', 'Off: only on the tablets at the school the event is at.') +
      '<div class="ev-h">Going home</div>' +
      tg('needPickup', 'Ask who picked them up', 'Off: staff can sign a child out without a name.') +
      tg('pickupCheck', 'Check the name against the pick-up list', 'Someone not on the booking\u2019s pick-up list needs a second tap, after calling the parent.') +
      tg('selfOut', 'Parents sign their child out on the tablet', 'They type who is picking up and sign. With the pick-up list check on, anyone not on the booking is sent to a staff member.') +
      tg('review', 'Ask for a Google review after signing out', 'Shows a Google review card with a QR code to scan with their phone. Needs the school\u2019s review link below.') +
      tg('refer', 'Refer a friend for families who have reviewed', 'On the phone sign-out page: a parent whose name matches a Google reviewer sees \u201cRefer a friend\u201d instead of the review ask. Names come from Google\u2019s review emails to info@.') +
      '<div class="ev-grid">' + ['Marrickville', 'Sydenham'].map(function (x) { return '<label class="ev-f"><span>Google review link, ' + x + '</span><input type="url" placeholder="https://g.page/r/\u2026/review" data-r="review' + x + '" value="' + esc(r['review' + x] || '') + '"></label>'; }).join('') + '</div>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:14px"><button class="btn" id="evSave">Save</button><button class="btn ghost" id="evSetX">Close</button><span class="ev-sub" style="margin:0" id="evSetM">' + esc(S.setMsg || '') + '</span></div></div>';
  }
  /* 19 Dec 2026 (Tate: "they can sign out on their phone, like a QR code to sign out, for events"): a printable sign-out QR code for one
     event (today's camp day or one PNO); parents scan it at the door and sign their child out on their own phone (site/event/out/). */
  function qrPage(ev, school, title) {
    var url = location.origin + '/event/out/?ev=' + encodeURIComponent(ev) + '&s=' + encodeURIComponent(school);
    var go = function () { var q = window.qrcode(0, 'M'); q.addData(url); q.make(); var w = window.open('', '_blank'); if (!w) { alert('Allow pop-ups to print the QR code.'); return; }
      w.document.write('<!doctype html><title>Sign-out QR code</title><style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;text-align:center;padding:40px 20px;color:#10241b}h1{font-size:44px;margin:0 0 6px}p{font-size:22px;color:#444;margin:0 0 24px}svg{width:min(70vw,420px);height:auto}small{display:block;margin-top:18px;color:#777;font-size:14px}@media print{button{display:none}}</style>' +
        '<h1>Picking up? Sign out here</h1><p>' + esc(title) + ', AMA ' + esc(school) + '</p>' + q.createSvgTag({ cellSize: 8, margin: 2 }) + '<p style="margin-top:20px">Scan with your phone camera, find your child, type who is picking up and sign.</p><small>' + esc(url) + '</small><button onclick="print()" style="margin-top:20px;font-size:18px;padding:10px 22px">Print</button>');
      w.document.close(); };
    if (window.qrcode) go(); else { var sc = document.createElement('script'); sc.src = '/party/qrcode.js'; sc.onload = go; document.head.appendChild(sc); }
  }
  function saveSet() {
    var r = {}; Array.prototype.forEach.call(S.el.querySelectorAll('[data-r]'), function (i) { r[i.dataset.r] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? +i.value : i.value; });
    var b = $q('#evSave'); b.disabled = true; $q('#evSetM').textContent = 'Saving\u2026';
    A({ op: 'rules', rules: r }).then(function (x) { if (x && x.ok) { S.d.rules = x.rules; S.setMsg = 'Saved. The tablets use it within a minute.'; draw(); load(); } else { b.disabled = false; $q('#evSetM').textContent = (x && x.error) || 'Not saved.'; } },
      function () { b.disabled = false; $q('#evSetM').textContent = 'No internet just now.'; });
  }
  function act(op, k, extra, keep) {
    if (S.busy || !k) return; S.busy = 1; var i = k.indexOf('|');
    A(Object.assign({ op: op, ev: k.slice(0, i), person: k.slice(i + 1) }, extra || {})).then(function (r) { S.busy = 0; S.msg = r && r.ok ? '' : (r && r.error) || 'That didn\u2019t work.'; if (!keep) S.open = ''; S.mode = ''; load(); },
      function () { S.busy = 0; S.msg = 'No internet just now.'; draw(); });
  }
  function load() {
    return A({}).then(function (r) { if (r && r.ok) { S.d = r; if (S.msg === 'No internet just now.') S.msg = ''; } else S.msg = (r && r.error) || 'That didn\u2019t load.'; if (!S.mode && !S.add && !(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.q)) draw(); },
      function () { S.msg = 'No internet just now.'; if (!S.mode && !S.add) draw(); });
  }
  function tick() { clearTimeout(S.t); S.t = setTimeout(function () { if ((window.AMA_VIEW !== 'evck' && window.AMA_VIEW !== 'camp') || !S.el || !document.body.contains(S.el)) return; if (document.visibilityState === 'visible' && !S.busy) load(); tick(); }, 30000); }

  window.AMA_EVCK = { open: function (el, o) { css(); var same = S.el === el; S.el = el; S.embed = !!(o && o.embed); if (!same) { S.open = ''; S.mode = ''; } draw(); load(); tick(); } };
})();
