// The trial page (site/trial/) and the class pass page (site/class-pass/, <html data-page="pass">) are this one file, so they stay the same.
(async () => {
  const $ = id => document.getElementById(id), root = $('root'), q = new URLSearchParams(location.search), C = window.AMAOS_CONFIG;
  const PASS = document.documentElement.dataset.page === 'pass', PAID = PASS ? q.get('paid') || '' : '', BACK = PASS && q.has('back'); // the class pass: two classes and a t-shirt, paid through Stripe
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = async b => { const r = await fetch(C.supabaseUrl + '/functions/v1/amaos-trial', { method: 'POST', headers: { 'content-type': 'application/json', apikey: C.supabaseAnonKey }, body: JSON.stringify(b), signal: AbortSignal.timeout(/book$/.test(b.act) ? 60000 : 30000) }); return r.json(); };
  const TZ = 'Australia/Sydney', fmt = (iso, o) => new Intl.DateTimeFormat('en-AU', { timeZone: TZ, ...o }).format(new Date(iso)), noon = d => d + 'T12:00:00+11:00';
  const time = iso => fmt(iso, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s/g, '').toLowerCase();
  const day = d => fmt(noon(d), { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''), dayS = d => fmt(noon(d), { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  const dOf = iso => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso)), at = iso => `${dayS(dOf(iso))} at ${time(iso)}`, both = x => at(x.slot) + (x.slot2 ? ' and ' + at(x.slot2) : ''), money = c => '$' + (c / 100).toFixed(2);
  const ic = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`, LEFT = ic('M15 5l-7 7 7 7'), RIGHT = ic('M9 5l7 7-7 7'), TICK = ic('M5 12.5l4.5 4.5L19 7.5');
  const down = `<div class="card end"><h1>Online booking isn't available right now</h1><p class="lead">Please call us on <a href="tel:+61295691943">02 9569 1943</a> and we'll book you in.</p><button class="ghost" onclick="location.reload()">Try again</button></div>`;

  const FC = PAID ? '' : q.get('f') || ''; // a bring-a-friend link: opens on the same school, class and time
  let I, F; try { [I, F] = await Promise.all([api({ act: PASS ? 'passinfo' : 'info' }), FC ? api({ act: 'friend', code: FC }).catch(() => null) : null]); } catch { /* shown below */ }
  if (!PAID && (!I || !I.ok || !I.schools.length)) { root.innerHTML = down; return; }

  // what each class is: photo, a line about it, and whether it's one of the main (age group) classes
  const KIND = [[/^mini dragons/i, 'mini', 'A fun class for toddlers, with a parent beside them', 1], [/^little dragons/i, 'little', 'Confidence, focus and getting ready for school', 2], [/^dragons/i, 'dragons', 'High-energy classes that build confidence and focus', 3],
    [/^ninjas/i, 'ninjas', 'Setting goals, getting fit and learning self-defence', 4], [/^teens/i, 'teens', 'Get fit, have fun and learn self-defence', 5], [/^adults/i, 'adults', 'Get fit and learn self-defence', 6], [/^family/i, 'family', 'Parents and children train together', 7],
    [/bjj/i, 'bjj', 'Brazilian Jiu-Jitsu: grappling and self-defence'], [/kick/i, 'kickboxing', 'A full-body workout with practical combinations'], [/kung fu/i, 'kungfu', 'YiQuan Kung Fu: resilience, confidence and discipline'], [/tricking/i, 'girl', 'Martial arts kicks with flips and twists'],
    [/women/i, 'women', 'A women-only class, for women 18 and over'], [/recovery/i, 'women', 'Low impact: tai chi, toning and self-defence at your own pace'], [/neuro/i, 'little', '']];
  const kind = c => { const k = KIND.find(x => x[0].test(c.name)) || [0, 'welcome', '']; return { img: k[1], about: k[2], main: k[3] || 0 }; };
  const nice = n => n.replace(/\s*\((?=[^)]*\d)[^)]*\)/g, '').trim();
  const who = c => { const m = /\(([^)]*\d[^)]*)\)/.exec(c.name); return m ? m[1].replace(/^(\d+)\+.*$/, '$1 and over').replace(/(\d)-(\d)/, '$1 to $2').toLowerCase() : c.adult ? '18 and over' : /kids|teens/i.test(c.name) ? c.ages[0] + ' to ' + c.ages[c.ages.length - 1] + ' years' : ''; };
  const img = n => `/trial/img/${n}.webp`;
  const MAIN = [['Mini Dragons', /^mini dragons/i], ['Little Dragons', /^little dragons/i], ['Dragons', /^dragons/i], ['Ninjas', /^ninjas/i], ['Teens', /^teens/i], ['Adults', /^adults/i]];

  const KEY = PASS ? 'ama-pass' : 'ama-trial', kid = () => ({ first: '', last: '', d: '', m: '', y: '', g: '', medical: '', size: '' }), blank = () => ({ step: 1, school: '', cls: '', day: '', slot: '', slot2: '', later: false, groups: [], kids: [kid()], me: true, v: {}, ok: false, was: {}, last: '', spare: [] }); // was: the time picked in each class; last: the last class's name; spare: students taken off, in case they come back
  let T = blank(); try { T = Object.assign(T, JSON.parse(sessionStorage.getItem(KEY) || '{}')); } catch { /* start fresh */ }
  // the people are shared by the trial and class pass pages, so nobody types them twice. Kept in this browser tab only, never on the device after it's closed
  const PEOPLE = 'ama-people', named = l => l.filter(k => k.first || k.last || k.d || k.y || k.medical);
  try { const p = JSON.parse(sessionStorage.getItem(PEOPLE) || '{}'); T.v = { ...T.v, ...p.v }; if (p.kids && p.kids.length && !T.groups.length && !named(T.kids).length) { T.kids = p.kids.slice(0, 3); T.spare = p.kids.slice(3); } } catch { /* start fresh */ }
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(T)); sessionStorage.setItem(PEOPLE, JSON.stringify({ v: T.v, kids: named([...T.groups.flatMap(g => g.me ? g.kids.slice(1) : g.kids), ...T.kids]) })); } catch { /* private window */ } };
  const clear = () => { T.day = T.slot = T.slot2 = month = ''; T.later = false; };
  // change class: the people stay, and so does the day where the new class runs. Going back to a class brings its time back
  const keep = () => { if (T.cls && T.slot) T.was[T.cls] = { day: T.day, slot: T.slot, slot2: T.slot2, later: T.later }; };
  const pick = (id, old = cls()) => { if (T.cls === id) return; const d = T.slot ? dOf(T.slot) : T.day; keep(); T.cls = id; clear(); T.last = nice(cls().name); const w = T.was[id];
    if (w && new Date(w.slot) > new Date()) Object.assign(T, w); else T.day = d;
    if (cls().adult && !(old && old.adult) && T.kids[0].first.trim()) T.me = false; fixDay(); }; // a student already typed in stays on the form
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2));
  const school = () => I.schools.find(x => x.name === T.school), cls = () => school()?.classes.find(c => c.id === T.cls);
  const utm = (() => { try { const now = ['utm_source', 'utm_medium', 'utm_campaign'].map(k => q.get(k)).filter(Boolean).join(' / ') || (q.get('gclid') ? 'google ads' : q.get('fbclid') ? 'facebook' : ''); if (now) sessionStorage.setItem(KEY + '-utm', now); return now || sessionStorage.getItem(KEY + '-utm') || ''; } catch { return ''; } })();
  const times = {}; // class id: { days } once loaded, or { error }
  const load = async id => { times[id] = null; let r; try { r = await api({ act: 'times', calendarId: id }); } catch { /* below */ } times[id] = r && r.ok ? { at: Date.now(), days: Object.fromEntries(r.days.map(d => [d.d, d.slots])) } : { error: (r && r.error) || "We couldn't load the times. Please check your internet and try again." }; if (T.step === 3 && T.cls === id) { fixDay(); draw(); } };
  const fixDay = () => { const t = times[T.cls]; if (!t || !t.days) return; const has = x => (t.days[dOf(x)] || []).includes(x); if (T.day && !t.days[T.day]) T.day = ''; if (T.slot2 && !has(T.slot2)) T.slot2 = ''; if (T.slot && !has(T.slot)) { T.slot = T.slot2; T.slot2 = ''; }
    const n = near(); if (n && !T.day && !T.slot) { const gap = d => Math.abs(new Date(noon(d)) - new Date(noon(dOf(n.slot)))); T.day = Object.keys(t.days).sort((a, b) => gap(a) - gap(b) || a.localeCompare(b))[0] || ''; } };
  // the class a brother, sister or friend already has: the calendar starts on that day
  const near = () => { const g = T.groups[T.groups.length - 1]; return g ? { slot: g.slot, text: `${names(g.kids.map(k => k.first || 'You'))}: ${nice(g.name)}, ${at(g.slot)}` } : T.f && T.f.slot ? { slot: T.f.slot, text: `${T.f.first}'s class: ${at(T.f.slot)}` } : null; };
  const sizes = c => c.sizes || I.sizes; // the shirt sizes for this class
  const GO = () => PASS ? 'Go to payment' : 'Book the free trial';
  const total = () => T.groups.reduce((n, g) => n + g.kids.length, 0) + T.kids.length;
  const can = n => n === 1 || (!!school() && (n === 2 || (!!cls() && (n === 3 || (!!T.slot && (!PASS || !!T.slot2 || T.later))))));
  let month = '', gone = '';
  const names = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0];
  // every age, so a brother or sister outside this class's ages is shown the classes that suit them
  // only a date of birth is asked for; the age on the day of the class is worked out from it, the same way as the server (webtrialck.ts)
  const dob = k => { const y = String(k.y || '').trim(), z = x => String(x || '').trim().padStart(2, '0'), d = `${y}-${z(k.m)}-${z(k.d)}`, t = /^(19[2-9]\d|20\d\d)-\d\d-\d\d$/.test(d) ? new Date(d + 'T00:00:00Z') : null; return t && !isNaN(t) && t.toISOString().slice(0, 10) === d && t < new Date() ? d : ''; };
  const ageOf = k => { const b = dob(k); if (!b) return ''; const [Y, M, D] = dOf(T.slot || new Date()).split('-').map(Number), [y, m, d] = b.split('-').map(Number), n = (Y - y) * 12 + M - m - (D < d ? 1 : 0); return n < 18 ? 'under 18 months' : n < 24 ? '18 to 23 months' : n >= 216 ? '18 or over' : String(Math.floor(n / 12)); };
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dobF = (i, l = 'Date of birth') => { const k = T.kids[i], n = (id, w, x, max, ph) => `<label class="f">${w}<input id="${id}${i}" data-k="${x}" data-i="${i}" inputmode="numeric" maxlength="${max}" placeholder="${ph}" value="${esc(k[x] || '')}" autocomplete="off"></label>`;
    return `<fieldset class="dob"><legend>${l}</legend><div class="dmy">${n('dd', 'Day', 'd', 2, 'DD')}<label class="f">Month<select id="dm${i}" data-k="m" data-i="${i}"><option value="">Month</option>${MON.map((x, j) => `<option value="${j + 1}" ${+k.m === j + 1 ? 'selected' : ''}>${x}</option>`).join('')}</select></label>${n('dy', 'Year', 'y', 4, 'YYYY')}</div></fieldset>`; };
  const GEN = ['Female', 'Male', 'Another gender'], women = c => /women/i.test(c.name), okG = (c, k) => !women(c) || k.g === 'Female', // the women's class is only ever shown to someone who has put female
    genF = (i, need, hint) => `<label class="f">Gender${need ? '' : ' <em>(optional)</em>'}<select id="kg${i}" data-k="g" data-i="${i}"><option value="">Choose…</option>${GEN.map(x => `<option ${T.kids[i].g === x ? 'selected' : ''}>${x}</option>`).join('')}</select>${hint || ''}</label>`,
    suits = (c, a) => c.adult ? a === '18 or over' : c.ages.includes(a);
  const sorted = l => [...l].sort((a, b) => (kind(a).main || 9) - (kind(b).main || 9) || a.name.localeCompare(b.name));
  const nearTip = () => { const n = near(); return n ? `<p class="tip nr">${esc(n.text)}</p>` : ''; };

  // back from Stripe: the server asks Stripe itself whether it was paid, and books the classes
  if (PAID) { root.innerHTML = '<p class="load" role="status">Checking your payment and booking your classes…</p>'; let r;
    for (let i = 0; i < 12; i++) { try { r = await api({ act: 'passdone', id: PAID }); } catch { r = null; } if (r && (!r.ok || !/^(pending|booking)$/.test(r.status))) break; await new Promise(z => setTimeout(z, 3000)); }
    if (r && r.ok && /^(booked|problem)$/.test(r.status)) { T.v.first = r.first; done(r.groups, r); return; }
    const no = r && r.status === 'expired';
    root.innerHTML = `<div class="card end"><h1 tabindex="-1">${no ? "The payment wasn't finished" : "We're still checking your payment"}</h1><p class="lead">${no ? 'No payment was taken and nothing was booked.' : esc((r && !r.ok && r.error) || "Please don't pay again. Once it goes through, we'll book your classes and text you the details. Any questions, call us on 02 9569 1943.")}</p>${no ? '<a class="ghost" href="/class-pass/">Start again</a>' : '<button class="ghost" onclick="location.reload()">Check again</button>'}</div>`;
    root.querySelector('h1').focus({ preventScroll: true }); return; }

  const back = n => `<button type="button" class="back" data-back="${n}">${LEFT}Back</button>`;
  const rowsOf = (l, brief) => `<div class="rows">${l.map(c => { const k = kind(c), w = who(c); return `<button type="button" class="row ph" data-cls="${esc(c.id)}" aria-pressed="${T.cls === c.id}"><img src="${img(k.img)}" width="92" height="72" alt="" loading="lazy"><span><b>${esc(nice(c.name))}</b><small>${esc(w)}${brief && w ? '' : (w && k.about ? '<br>' : '') + esc(k.about)}</small></span>${RIGHT}</button>`; }).join('')}</div>`;
  const V = {
    1: () => `${PASS ? `<h1 tabindex="-1">Two classes and a free AMA t-shirt</h1><p class="lead">New to AMA? It's ${money(I.cents)} a person. Which school suits you best?</p>` : '<h1 tabindex="-1">Book a free trial class</h1><p class="lead">Which school suits you best?</p>'}
      <div class="rows">${I.schools.map(x => `<button type="button" class="row" data-school="${esc(x.name)}" aria-pressed="${T.school === x.name}"><span><b>${esc(x.name)}</b><small>${esc(x.address)}</small></span>${RIGHT}</button>`).join('')}</div>${!PASS && I.pass ? '<p class="tip">Want more than one class? <a class="lk" href="/class-pass/">Get two classes and a free AMA t-shirt</a></p>' : ''}`,
    2: () => `${back(1)}<h1 tabindex="-1">Choose a class</h1><p class="lead">${T.groups.length ? 'For the next student, at ' : 'At '}AMA ${esc(T.school)}. Beginners are welcome.</p>${T.groups.length || T.f ? `<div class="ag">${dobF(0, 'Their date of birth')}${genF(0)}</div>` : school().classes.some(women) ? `<div class="ag">${genF(0, 0, '<span class="hint">So we can show the classes that suit.</span>')}</div>` : ''}<div id="cl">${classes()}</div>`,
    3: () => { const t = times[T.cls], c = cls(); let in3;
      if (!t) in3 = '<p class="load" role="status">Finding free times…</p>';
      else if (t.error) in3 = `<p class="note" role="alert">${esc(t.error)}</p><button type="button" class="ghost" data-again="1">Try again</button>`;
      else if (!Object.keys(t.days).length) in3 = `<p class="note">There are no free trial times for this class in the next six weeks. Choose another class, or call us on <a href="tel:+61295691943">02 9569 1943</a>.</p>`;
      else in3 = `<div class="when"><div id="cal">${cal()}</div><div class="slots" id="slots" aria-live="polite">${slots()}</div></div>`;
      if (PASS) { const got = [T.slot, T.slot2].filter(Boolean), full = got.length === 2, ready = t && t.days && Object.keys(t.days).length;
        return `${back(2)}<h1 tabindex="-1">${full ? 'Your two classes' : got.length ? 'Choose the second class' : 'Choose the first class'}</h1><p class="lead">${esc(nice(c.name))} at AMA ${esc(T.school)}</p>${gone ? `<p class="note" role="alert">${esc(gone)}</p>` : ''}${nearTip()}
        ${got.map((x, i) => `<div class="grp"><span><b>${i ? 'Second' : 'First'} class</b><small>${at(x)}</small></span><button type="button" class="lk" data-unpick="${i}" aria-label="Change the ${i ? 'second' : 'first'} class">Change</button></div>`).join('')}
        ${full ? '<button type="button" class="big" data-on="1">Continue</button>' : in3 + (got.length && ready ? '<button type="button" class="ghost" data-later="1">Choose the second class later</button>' : '')}`; }
      return `${back(2)}<h1 tabindex="-1">Choose a day and time</h1><p class="lead">${esc(nice(c.name))} at AMA ${esc(T.school)}</p>${gone ? `<p class="note" role="alert">${esc(gone)}</p>` : ''}${nearTip()}${in3}`; },
    4: details };
  const addM = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  function cal() {
    const by = times[T.cls].days, all = Object.keys(by).sort(), first = all[0].slice(0, 7), last = all[all.length - 1].slice(0, 7);
    if (!month || month < first || month > last) month = (T.day || all[0]).slice(0, 7);
    const y = +month.slice(0, 4), m = +month.slice(5), lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return `<div class="mon"><button type="button" id="mP" data-m="-1" aria-label="Month before" ${month <= first ? 'disabled' : ''}>${LEFT}</button><h2 aria-live="polite">${fmt(noon(month + '-15'), { month: 'long', year: 'numeric' })}</h2><button type="button" id="mN" data-m="1" aria-label="Next month" ${month >= last ? 'disabled' : ''}>${RIGHT}</button></div>
      <div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span class="hd" aria-hidden="true">${d}</span>`).join('')}${Array.from({ length: n }, (_, i) => { const d = month + '-' + String(i + 1).padStart(2, '0'), at = i ? '' : `style="grid-column-start:${lead + 1}"`; return by[d] ? `<button type="button" class="dy" id="d-${d}" data-day="${d}" ${at} aria-pressed="${T.day === d}" aria-label="${day(d)}">${i + 1}</button>` : `<span class="dy" ${at}>${i + 1}</span>`; }).join('')}</div>`;
  }
  function slots() {
    const l = T.day && times[T.cls].days[T.day]; if (!l) return '<h2>Times</h2><p class="tip" style="margin:0">Tap a green day to see its times.</p>';
    return `<h2>${dayS(T.day)}</h2><div class="tms pop">${l.map(x => `<button type="button" class="tm" data-slot="${esc(x)}" aria-pressed="${T.slot === x}" ${PASS && T.slot === x ? 'disabled' : ''}>${time(x)}</button>`).join('')}</div>`;
  }
  const opts = (l, v, none) => [['', none], ...l.map(x => [x, x])].map(([a, b]) => `<option value="${esc(a)}" ${v === a ? 'selected' : ''}>${esc(b)}</option>`).join('');
  const noClass = a => `<p class="note">AMA ${esc(T.school)} doesn't have a trial class for ${/^\d+$/.test(a) ? esc(a) + ' year olds' : 'this age'}. Try another school, or call us on <a href="tel:+61295691943">02 9569 1943</a>.</p>`;
  // under a child's age: nothing when it suits this class, or else the classes that do
  function suggest(i) { const c = cls(), k = T.kids[i], a = ageOf(k); if (!a || suits(c, a)) return '';
    const l = sorted(school().classes.filter(x => okG(x, k) && suits(x, a))); if (!l.length) return noClass(a);
    return `<div class="sg" data-for="${i}"><p>${esc(nice(c.name))} is for ${esc(who(c) || c.ages[0] + ' and over')}. Choose a class for ${esc(k.first.trim() || 'this student')}:</p>${rowsOf(l.slice(0, 3), 1)}${l.length > 3 ? `<details><summary>More classes for this age</summary>${rowsOf(l.slice(3), 1)}</details>` : ''}</div>`; }
  function classes() { const age = T.groups.length || T.f ? ageOf(T.kids[0]) : '', l = school().classes.filter(c => okG(c, T.kids[0]) && (!age || suits(c, age))), main = l.filter(c => kind(c).main).sort((a, b) => kind(a).main - kind(b).main), more = l.filter(c => !kind(c).main).sort((a, b) => a.name.localeCompare(b.name)), none = MAIN.filter(m => !l.some(c => m[1].test(c.name)) && m[0] !== 'Mini Dragons').map(m => m[0]);
      return `${l.length ? '' : noClass(age)}${rowsOf(main)}
      ${none.length && !age ? `<p class="tip">${esc(T.school)} doesn't run ${esc(none.join(' or '))} classes. <button type="button" class="lk" data-back="1">Choose another school</button></p>` : ''}
      ${more.length ? `<h2 class="h3">Other styles</h2>${rowsOf(more)}` : ''}`; }
  function details() {
    const c = cls(), v = T.v, n = T.kids.length, mine = c.adult && T.me && !T.groups.some(g => g.me), left = 4 - T.groups.reduce((a, g) => a + g.kids.length, 0);
    const f = (id, l, type, attr) => `<label class="f">${l}<input id="${id}" name="${id}" type="${type}" value="${esc(v[id] || '')}" ${attr}></label>`;
    const size = i => PASS ? `<label class="f">T-shirt size<select id="kz${i}" data-k="size" data-i="${i}">${opts(sizes(c), T.kids[i].size, 'Choose…')}</select></label>` : '';
    const kids = T.kids.map((k, i) => i === 0 && mine ? genF(0, women(c)) + size(0) : `<div class="kid">${n > 1 ? `<h3>Student ${i + 1}</h3>` : ''}<div class="two"><label class="f">Student's first name<input id="kf${i}" data-k="first" data-i="${i}" maxlength="40" value="${esc(k.first)}" autocomplete="off"></label><label class="f">Student's last name<input id="kl${i}" data-k="last" data-i="${i}" maxlength="40" value="${esc(k.last)}" autocomplete="off"></label></div>
      ${c.adult && !(k.d || k.m || k.y) ? '' : `${dobF(i)}<div id="sg${i}" aria-live="polite">${suggest(i)}</div>`}
      ${genF(i, women(c))}
      ${size(i)}
      <label class="f">Anything the instructor should know? <em>(optional)</em><input id="km${i}" data-k="medical" data-i="${i}" maxlength="100" value="${esc(k.medical)}" placeholder="Allergies, injuries, a bit shy" autocomplete="off"></label></div>`).join('');
    return `${back(3)}<h1 tabindex="-1">Your details</h1><p class="lead">${esc(nice(c.name))} at AMA ${esc(T.school)}, ${both(T)}. <button type="button" class="lk" data-back="2">Change class</button></p>${T.f && T.f.slot && T.f.slot === T.slot && T.f.cls === T.cls ? `<div class="grp inv"><span><b>${esc(T.f.first)} invited you</b><small>${PASS ? 'You have the same classes and times.' : 'You have the same class and time.'} Just add your details.</small></span><button type="button" class="lk" data-back="3">Change</button></div>` : ''}${BACK ? '<p class="note" role="status">No payment was taken. Your booking is still here if you want to finish it.</p>' : ''}
    <form id="f" novalidate>
      ${T.groups.map((g, i) => `<div class="grp"><span><b>${esc(g.kids.map(k => k.first).join(' and ') || 'You')}</b><small>${esc(nice(g.name))} at AMA ${esc(g.school)}, ${both(g)}</small></span><button type="button" class="lk" data-edit="${i}">Change</button><button type="button" class="lk" data-drop="${i}">Remove</button></div>`).join('')}
      <div class="two">${f('first', 'Your first name', 'text', 'autocomplete="given-name" maxlength="40"')}${f('last', 'Your last name', 'text', 'autocomplete="family-name" maxlength="40"')}</div>
      <div class="two">${f('mobile', 'Mobile', 'tel', 'autocomplete="tel" inputmode="tel" placeholder="04xx xxx xxx"')}${f('email', 'Email', 'email', 'autocomplete="email" inputmode="email"')}</div>
      ${left > 1 ? `<fieldset><legend>${c.adult ? (PASS ? 'How many people are coming to these classes?' : 'How many people are trialling this class?') : T.groups.length ? `How many people are in ${esc(nice(c.name))}?` : 'How many people are coming?'}</legend>${c.adult || T.groups.length ? '' : '<p class="hint">Brothers and sisters can be different ages. We\'ll show you a class for each of them.</p>'}<div class="many">${Array.from({ length: Math.min(3, left) }, (_, i) => i + 1).map(x => `<label><input type="radio" name="count" value="${x}" ${n === x ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div></fieldset>` : ''}
      ${c.adult && !T.groups.some(g => g.me) ? `<label class="ck"><input type="checkbox" id="me" ${T.me ? 'checked' : ''}><span>I'm the one training</span></label>` : ''}
      ${kids}
      ${left > n ? '<button type="button" class="ghost" data-more="1">Add someone of a different age</button>' : ''}
      ${I.why.length ? `<label class="f">What would you most like from training? <em>(optional)</em><select id="why" name="why">${opts(I.why, v.why || '', 'Choose…')}</select></label>` : ''}
      <label class="f">How did you hear about us? <em>(optional)</em><select id="heard" name="heard">${opts(['Google', 'Facebook', 'Instagram', 'Friend or family', 'A current AMA member', 'Walked or drove past', 'School or preschool', 'Birthday party', 'Other'], v.heard || '', 'Choose…')}</select></label>
      <label class="hp" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label>
      <div><label class="ck"><input type="checkbox" id="consent" ${T.ok ? 'checked' : ''}><span>I'm 18 or over, I'm the parent or guardian of any children I'm booking for, and I agree to the <a href="https://www.australianmartialarts.com.au/privacy/" target="_blank" rel="noopener">privacy policy</a>.</span></label></div>
      ${PASS ? `<p class="tot"><span>${total() > 1 ? total() + ' people x ' + money(I.cents) : 'Two classes and a t-shirt'}</span><b>${money(total() * I.cents)}</b></p>` : ''}
      <button class="big">${GO()}</button><p id="msg" class="msg" role="alert"></p>
    </form>`;
  }

  const FAQ = PASS ? [['What do we get?', `Two classes and an AMA t-shirt for each person, for ${money(I.cents)} including GST. It's for people who are new to AMA.`], ['Do both classes need to be booked now?', "No. You can choose the first one now and we'll book the second with you later."], ['When do we get the t-shirt?', 'At the first class. Choose the size when you book.'],
    ['What should we wear and bring?', 'Comfortable clothes, like shorts or trackpants and a t-shirt, and a water bottle. Tie long hair back. Training is barefoot.'], ["What if we can't make a class?", "Reply to our text and we'll find another time."], ['How do I pay?', "By card, on Stripe's secure payment page. AMA never sees your card details."], ["We've never done martial arts. Is that OK?", 'Yes. Beginners are welcome.']] : [['Is the trial really free?', "Yes. It's one full class, and you don't have to sign up to anything."], ['What should we wear and bring?', 'Comfortable clothes, like shorts or trackpants and a t-shirt, and a water bottle. Tie long hair back. Training is barefoot.'],
    ['What happens on the day?', "Arrive 10 minutes early so we can say hello and show you around. Parents are welcome to watch. After class the instructor will tell you how it went and which class would suit best."], ['What happens after I book?', "We'll send you a text and an email with the details. If you can't make it, reply to the text and we'll find another time."], ["We've never done martial arts. Is that OK?", 'Yes. Most people who come to a trial are beginners.']];
  root.innerHTML = `${I.test ? '<p class="test"><b>Preview.</b> You can try the whole page. Nothing is booked and nothing is sent.</p>' : ''}
    <div class="bk" id="bk"><aside class="side"><div class="pic"><img id="pic" src="${img('welcome')}" alt=""></div><div class="card sum" id="sum"></div></aside>
    <section class="card"><ol class="steps" id="steps" aria-label="Steps"></ol><div id="view"></div></section>
    </div><div class="card faq" style="margin-top:16px"><h2>Common questions</h2>${FAQ.map(([a, b]) => `<details><summary>${a}</summary><p>${b}</p></details>`).join('')}</div>`;
  const view = $('view'), STEPS = ['School', 'Class', 'Day', 'Details'];
  const side = () => { const c = cls(), s = school(), src = img(c ? kind(c).img : 'welcome'); if ($('pic').getAttribute('src') !== src) $('pic').src = src;
    const row = (t, v, none) => `<div><dt>${t}</dt><dd ${v ? '' : 'class="no"'}>${v || none}</dd></div>`;
    $('sum').innerHTML = `<h2>${PASS ? 'Your class pass' : 'Your free trial'}</h2><dl>${row('Where', s && `AMA ${esc(s.name)}<small>${esc(s.address)}</small>`, 'Pick a school')}${row('Class', c && esc(nice(c.name)), 'Pick a class')}${PASS ? row('First', T.slot && at(T.slot), 'Pick a day and time') + row('Second', T.slot2 ? at(T.slot2) : T.later && 'Choose later', 'Pick a day and time') + row('Shirt', 'Free AMA t-shirt') + row('Price', money(I.cents) + ' a person') : row('When', T.slot && `${dayS(T.day)}, ${time(T.slot)}`, 'Pick a day and time')}</dl>`; };
  const draw = focus => { const n = T.step; if (n > 1) $('bk').dataset.s = n; else delete $('bk').dataset.s;
    $('steps').innerHTML = STEPS.map((x, i) => `<li><button type="button" class="${i + 1 < n ? 'ok' : ''}" data-step="${i + 1}" ${i + 1 === n ? 'aria-current="step"' : ''} ${i + 1 !== n && !can(i + 1) ? 'disabled' : ''}>${x}</button></li>`).join('');
    view.innerHTML = V[n](); side(); save();
    if (focus) { view.querySelector('h1').focus({ preventScroll: true }); if ($('bk').getBoundingClientRect().top < 0) $('bk').scrollIntoView(); } };
  const enter = () => { if (T.step === 3 && (!times[T.cls] || times[T.cls].error || Date.now() - times[T.cls].at > 120000) && times[T.cls] !== null) load(T.cls); };
  // each step is a page to the phone's back button
  const go = n => { T.step = n; if (n !== 3) gone = ''; history.pushState({ n }, ''); enter(); draw(true); view.classList.remove('pop'); void view.offsetWidth; view.classList.add('pop'); };
  addEventListener('popstate', e => { if (!$('view')) return; const n = (e.state && e.state.n) || 1; T.step = can(n) ? n : 1; enter(); draw(true); });

  // links can choose the school and class; a class kept from an earlier visit may have closed
  const key = x => x.toLowerCase().replace(/[^a-z]/g, ''), wantS = I.schools.find(x => key(x.name) === key(q.get('school') || '')), wantC = key(q.get('class') || '');
  const byLink = () => wantC && school()?.classes.find(c => key(nice(c.name)) === wantC || key(nice(c.name)).startsWith(wantC));
  if (!school()) T.school = T.cls = ''; if (!cls()) { T.cls = ''; clear(); }
  if (!T.school && wantS) { T.school = wantS.name; T.step = 2; const c = byLink(); if (c) { T.cls = c.id; T.step = 3; } }
  if (T.slot && new Date(T.slot) < new Date()) clear();
  if (F && F.ok && F.kind === (PASS ? 'pass' : 'trial') && (T.f || {}).code !== FC) { // the first time this link is opened: a fresh booking, already filled in
    const s = I.schools.find(x => x.classes.some(c => c.id === F.calendarId)); const { v, kids, groups, spare } = T; T = Object.assign(blank(), { v, kids, groups, spare }); T.f = { code: FC, first: F.first, slot: '' };
    if (s) { T.school = s.name; T.cls = F.calendarId; T.last = nice(cls().name); if (named(T.kids).length) T.me = false; await load(T.cls); const t = times[T.cls], all = t.days ? Object.values(t.days).flat() : null, find = x => x && (all ? all.find(y => +new Date(y) === +new Date(x)) || '' : +new Date(x) > Date.now() ? x : '');
      T.slot = find(F.slot); T.slot2 = PASS ? find(F.slot2) : ''; if (!T.slot && T.slot2) { T.slot = T.slot2; T.slot2 = ''; }
      if (T.slot) { T.f.slot = T.slot; T.f.cls = T.cls; T.day = dOf(T.slot); T.later = PASS && !T.slot2; T.step = 4; } else { T.step = 3; gone = `${F.first}'s class is full or has already been. Choose another time below.`; } } }
  T.groups = T.groups.filter(g => new Date(g.slot) > new Date());
  while (!can(T.step)) T.step--; history.replaceState({ n: T.step }, ''); enter(); draw();

  $('steps').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b && +b.dataset.step !== T.step) go(+b.dataset.step); });
  view.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.back) go(+d.back);
    else if (d.school) { if (T.school !== d.school) { const old = cls(); keep(); T.school = d.school; const same = school().classes.find(c => nice(c.name) === T.last); if (same) pick(same.id, old); else { T.cls = ''; clear(); const c = byLink(); if (c) { pick(c.id, old); go(3); return; } } } go(2); }
    else if (d.cls && b.closest('[data-for]')) move(+b.closest('[data-for]').dataset.for, d.cls);
    else if (d.cls) { pick(d.cls); go(3); }
    else if (d.again) { load(T.cls); draw(true); }
    else if (d.m) { month = addM(month, +d.m); $('cal').innerHTML = cal(); const x = $(b.id); (x.disabled ? $(b.id === 'mP' ? 'mN' : 'mP') : x).focus(); }
    else if (d.day) { if (!PASS && T.day !== d.day) T.slot = ''; T.day = d.day; $('cal').innerHTML = cal(); $('slots').innerHTML = slots(); $('d-' + d.day).focus({ preventScroll: true }); side(); save(); const r = $('slots').getBoundingClientRect(); if (r.bottom > innerHeight) $('slots').scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
    else if (d.slot && PASS) { gone = ''; if (!T.slot) { T.slot = d.slot; T.later = false; T.day = ''; draw(true); } else { [T.slot, T.slot2] = [T.slot, d.slot].sort((a, b) => new Date(a) - new Date(b)); T.later = false; go(4); } }
    else if (d.slot) { T.slot = d.slot; go(4); }
    else if (d.later) { T.later = true; go(4); }
    else if (d.on) go(4);
    else if (d.unpick) { if (d.unpick === '0') T.slot = T.slot2; T.slot2 = T.day = ''; T.later = false; draw(true); }
    else if (d.drop) { T.groups.splice(+d.drop, 1); draw(true); }
    else if (d.more) { if (!check(false)) return; T.groups.push(here()); T.kids = [kid()]; T.me = false; T.cls = T.last = ''; T.was = {}; clear(); go(2); }
    else if (d.edit) { if (named(T.kids).length || (cls().adult && T.me && !T.groups.some(g => g.me))) { if (!check(false)) return; T.groups.push(here()); } // swap: the student being changed comes back to the form
      const g = T.groups.splice(+d.edit, 1)[0]; T.school = g.school; T.cls = g.cls; T.last = nice(g.name); T.was = {}; T.day = g.day; T.slot = g.slot; T.slot2 = g.slot2; T.later = PASS && !g.slot2; month = ''; T.me = g.me; T.kids = g.kids.map((k, i) => i === 0 && g.me ? { ...k, first: '', last: '' } : k); go(4); } });
  // one child goes to another class; anyone else keeps this one, class and time
  function move(i, id) { const k = T.kids[i], rest = T.kids.filter((_, n) => n !== i); if (rest.length) { if (!check(false, i)) return; T.kids = rest; T.groups.push(here()); T.was = {}; clear(); }
    T.kids = [k]; pick(id); T.me = false; gone = ''; go(3); }
  const here = () => { const c = cls(), me = c.adult && T.me && !T.groups.some(g => g.me); return { school: T.school, cls: c.id, name: c.name, day: T.day, slot: T.slot, slot2: T.slot2, me, kids: T.kids.map((k, i) => i === 0 && me ? { ...kid(), first: T.v.first, last: T.v.last, g: k.g, size: k.size } : { ...k }) }; };
  view.addEventListener('input', e => { const x = e.target, d = x.dataset;
    if (d.k) { T.kids[d.i][d.k] = x.value; if (/^[dmyg]$/.test(d.k)) { if ($('sg' + d.i)) $('sg' + d.i).innerHTML = suggest(+d.i); else if ($('cl')) $('cl').innerHTML = classes(); } }
    else if (x.name === 'count') { while (T.kids.length < +x.value) T.kids.push(T.spare.shift() || kid()); T.spare = [...T.kids.splice(+x.value), ...T.spare]; const y = scrollY; draw(); scrollTo(0, y); view.querySelector('[name=count]:checked').focus({ preventScroll: true }); }
    else if (x.id === 'consent') T.ok = x.checked;
    else if (x.id === 'me') { T.me = x.checked; const y = scrollY; draw(); scrollTo(0, y); $('me').focus({ preventScroll: true }); }
    else if (x.name && x.name !== 'website') T.v[x.name] = x.value;
    const bx = x.closest('.dob') || x.closest('label'), er = bx?.querySelector('.er'); if (er) { er.remove(); bx.querySelectorAll('[aria-invalid]').forEach(z => z.removeAttribute('aria-invalid')); } save(); });

  // the same rules as the server (webtrialck.ts)
  const NAME = /^[\p{L}\p{M}][\p{L}\p{M}'’ -]*$/u, MOB = x => /^(0{0,2}61)?0?4\d{8}$/.test(x.replace(/\D/g, ''));
  function check(all, skip) { view.querySelectorAll('.er').forEach(x => x.remove()); view.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
    const bad = [], c = cls(), v = T.v, me = c.adult && T.me && !T.groups.some(g => g.me), no = (id, w) => bad.push([$(id), w]), nm = (id, x, w) => { x = (x || '').trim(); if (!x) no(id, w); else if (!NAME.test(x)) no(id, 'Please use letters only.'); };
    if (all || me) { nm('first', v.first, 'Please add your first name.'); nm('last', v.last, 'Please add your last name.'); }
    if (all) { if (!MOB(v.mobile || '')) no('mobile', 'Please add a mobile that starts with 04.'); if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test((v.email || '').trim())) no('email', 'Please add your email address.'); }
    T.kids.forEach((k, i) => { if (i === skip) return; if (!okG(c, k)) no('kg' + i, k.g ? `${esc(nice(c.name))} is for women. Please go back and choose another class.` : 'Please choose a gender. This class is for women.'); if (i === 0 && me) { if (PASS && !sizes(c).includes(k.size)) no('kz0', 'Please choose a t-shirt size.'); return; } nm('kf' + i, k.first, "Please add the student's first name."); nm('kl' + i, k.last, "Please add the student's last name."); if ((!c.adult || k.d || k.m || k.y) && !dob(k)) no((k.d ? k.m ? 'dy' : 'dm' : 'dd') + i, k.d && k.m && k.y ? 'Please check their date of birth.' : 'Please add their date of birth.'); else if (dob(k) && !suits(c, ageOf(k))) no('dd' + i, 'Please choose a class that suits this date of birth.'); if (PASS && !sizes(c).includes(k.size)) no('kz' + i, 'Please choose a t-shirt size.'); });
    if (all && !$('consent').checked) no('consent', 'Please tick this box to book.');
    bad.sort((a, b) => a[0].compareDocumentPosition(b[0]) & 4 ? -1 : 1);
    bad.forEach(([x, w], i) => { x.setAttribute('aria-invalid', 'true'); (x.closest('.dob') || x.closest('label')).insertAdjacentHTML('beforeend', `<span class="er" id="er${i}">${w}</span>`); x.setAttribute('aria-describedby', 'er' + i); });
    if (bad.length) { bad[0][0].focus({ preventScroll: true }); bad[0][0].closest('label').scrollIntoView({ block: 'center' }); } return !bad.length; }

  let sending = false;
  view.addEventListener('submit', async e => { e.preventDefault(); if (sending || !check(true)) return;
    const f = e.target, btn = f.querySelector('.big'), msg = $('msg'), v = T.v, groups = [...T.groups, here()];
    const body = { first: v.first, last: v.last, mobile: v.mobile, email: v.email, why: v.why || '', heard: v.heard || '', website: f.website.value, consent: true, utm, ...(T.f ? { friend: T.f.code } : {}), students: groups.flatMap(g => g.kids.map(k => ({ first: k.first, last: k.last, dob: dob(k), gender: k.g || '', medical: k.medical, calendarId: g.cls, slot: g.slot, ...(PASS ? { slot2: g.slot2 || '', size: k.size } : {}) }))) };
    const sig = JSON.stringify(body); if (T.sig !== sig) { T.sig = sig; T.key = newId(); save(); } body.key = T.key; // the same booking sent twice is only booked once
    sending = true; btn.disabled = true; btn.textContent = PASS ? 'Opening the payment page…' : 'Booking…'; msg.textContent = ''; let r;
    try { r = await api({ act: PASS ? 'passbook' : 'book', ...body }); } catch { r = { ok: false, error: "We couldn't reach our booking system. Please check your internet and try again. You won't be " + (PASS ? 'charged' : 'booked') + ' twice.' }; }
    if (PASS && r.ok && !r.test) { if (r.paid) { location.href = '/class-pass/?paid=' + encodeURIComponent(r.paid); return; } if (/^https:\/\/checkout\.stripe\.com\//.test(r.url || '')) { location.href = r.url; return; } r = { ok: false }; }
    sending = false; btn.disabled = false; btn.textContent = GO();
    if (r.ok) return done(groups, r);
    if (r.gone) { const gi = T.groups.findIndex(g => g.cls === r.calendarId); if (gi >= 0 && T.cls !== r.calendarId) { msg.textContent = `${nice(T.groups[gi].name)}: that time has just gone. Remove it above and add it again with a new time.`; return; }
      delete times[T.cls]; clear(); gone = r.error; go(3); return; }
    msg.textContent = r.error || 'Something went wrong. Please call us on 02 9569 1943.'; });
  function done(groups, r) { const miss = r.missed || [], v = T.v, all = groups.every(g => g.kids.every(k => miss.includes(k.first))); try { sessionStorage.removeItem(KEY); sessionStorage.setItem(PEOPLE, JSON.stringify({ v })); } catch { /* fine */ }
    root.innerHTML = `<div class="card end"><div class="tk">${TICK}</div><h1 tabindex="-1">${r.test ? 'Preview: nothing was booked' : `Thanks, ${esc(v.first)}. ${all ? 'Your payment went through' : "You're booked"}`}</h1><p class="lead">${r.test ? 'This is what families will see once the page is switched on.' : all ? "We'll call you soon." : "We'll send you a text and an email with the details soon."}</p>
      ${miss.length ? `<p class="note" role="alert">We couldn't save ${esc(names(miss))}'s spot. We'll call you to book it in.</p>` : ''}
      <dl>${groups.map(g => { const ok = g.kids.filter(k => !miss.includes(k.first)); return ok.length ? `<div><dt>Class</dt><dd>${esc(nice(g.name))}<small>${esc(names(ok.map(k => k.first)))}, AMA ${esc(g.school)}, ${day(dOf(g.slot))} at ${time(g.slot)}${g.slot2 ? `, and ${day(dOf(g.slot2))} at ${time(g.slot2)}` : PASS ? ". We'll book the second class with you later." : ''}</small></dd></div>` : ''; }).join('')}
      ${[...new Set(groups.map(g => g.school))].map(n => ((I && I.schools) || []).find(x => x.name === n)).filter(Boolean).map(s => `<div><dt>Where</dt><dd>AMA ${esc(s.name)}<small>${esc(s.address)}. ${esc(s.parking)}<br><a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Australian Martial Arts Academy ' + s.address + ' NSW')}">Get directions</a></small></dd></div>`).join('')}
      <div><dt>Bring</dt><dd>Comfortable clothes and a water bottle<small>Arrive 10 minutes early. Training is barefoot.</small></dd></div>${PASS ? "<div><dt>Shirt</dt><dd>Free AMA t-shirt<small>We'll give it to you at the first class.</small></dd></div>" : ''}</dl></div>${!all && (r.friends || []).length ? `<div class="card end fr"><h2>Bring a friend</h2><p class="lead">If you both join, you'll each get $50 off sign up. This link opens on the same class and time, so they only add their details.</p>${r.friends.map((x, i) => `<div class="rows">${r.friends.length > 1 ? `<h3>${esc(nice(x.cls))}</h3>` : ''}${navigator.share ? `<button type="button" class="big" data-share="${i}">Send the link</button>` : ''}<button type="button" class="${navigator.share ? 'ghost' : 'big'}" data-copy="${i}">Copy the link</button></div>`).join('')}<p class="msg" id="cp" role="status"></p></div>` : ''}`;
    root.querySelector('.fr')?.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; const x = r.friends[b.dataset.share ?? b.dataset.copy];
      if (b.dataset.share) { try { await navigator.share({ text: PASS ? "I'm doing two classes at AMA. Come with me:" : "I've booked a free trial class at AMA. Come with me:", url: x.url }); } catch { /* closed */ } return; }
      try { await navigator.clipboard.writeText(x.url); $('cp').textContent = 'Copied. Paste it in a message to your friend.'; } catch { $('cp').textContent = x.url; } });
    scrollTo(0, 0); root.querySelector('h1').focus({ preventScroll: true }); history.replaceState({ n: 1 }, '', PAID ? '/class-pass/' : undefined); }
})();
