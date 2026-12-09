/* 9 Dec 2026 (Mark): animated scenes for Staff Onboarding judgement calls. A tiny scene player draws a dojo in SVG with flat,
   friendly characters (instructors in black, students in white with coloured belts), plays the situation with movement, speech
   bubbles and captions, pauses for "What would you do?", then plays what good looks like once the right answer is picked.
   Scenes are keyed by the judgement call's question text. Characters are simple and stylised on purpose. */
(function () {
  var NS = 'http://www.w3.org/2000/svg';
  var BELT = { white: '#f4f4f4', yellow: '#f5c400', orange: '#f08a00', green: '#2e9e44', blue: '#2563c9', purple: '#7b3fb5', red: '#d33', black: '#111' };
  function el(tag, a, parent) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); if (parent) parent.appendChild(e); return e; }
  function person(svg, p) {
    var g = el('g', { 'class': 'sc-p' }, svg); g.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)'; g, kid = p.kind === 'kid', s = kid ? 0.78 : 1;
    var wig = el('g', {}, g), body = el('g', { transform: 'scale(' + s + ')' }, wig);
    var uni = p.kind === 'kid' ? '#fbfbfb' : p.kind === 'parent' ? (p.shirt || '#6b8fb5') : '#1d1d1f', skin = p.skin || '#f1c9a5', hair = p.hair || '#3b2a20';
    el('ellipse', { cx: 0, cy: 92, rx: 26, ry: 6, fill: 'rgba(0,0,0,.12)' }, body);
    el('rect', { x: -15, y: 58, width: 12, height: 34, rx: 6, fill: uni, stroke: '#cfcfcf', 'stroke-width': kid ? 1 : 0 }, body);
    el('rect', { x: 3, y: 58, width: 12, height: 34, rx: 6, fill: uni, stroke: '#cfcfcf', 'stroke-width': kid ? 1 : 0 }, body);
    el('rect', { x: -20, y: 22, width: 40, height: 42, rx: 12, fill: uni, stroke: '#cfcfcf', 'stroke-width': kid ? 1 : 0 }, body);
    if (p.kind !== 'parent') el('rect', { x: -20, y: 48, width: 40, height: 7, fill: BELT[p.belt || (kid ? 'white' : 'black')] || '#111' }, body);
    if (p.kind === 'lead' || p.kind === 'you') { el('circle', { cx: -9, cy: 34, r: 5, fill: '#f2c200' }, body); }
    var arm = el('g', { 'class': 'sc-arm' }, body); el('rect', { x: 16, y: 26, width: 9, height: 30, rx: 5, fill: uni, stroke: '#cfcfcf', 'stroke-width': kid ? 1 : 0 }, arm);
    el('rect', { x: -25, y: 26, width: 9, height: 30, rx: 5, fill: uni, stroke: '#cfcfcf', 'stroke-width': kid ? 1 : 0 }, body);
    el('circle', { cx: 0, cy: 6, r: 17, fill: skin }, body);
    el('path', { d: 'M-17 3 Q-16 -14 0 -13 Q16 -14 17 3 Q10 -4 0 -4 Q-10 -4 -17 3Z', fill: hair }, body);
    var face = el('g', { 'class': 'sc-face' }, body);
    el('circle', { cx: -6, cy: 6, r: 2, fill: '#222' }, face); el('circle', { cx: 6, cy: 6, r: 2, fill: '#222' }, face);
    var mouth = el('path', { d: 'M-5 13 Q0 17 5 13', stroke: '#222', 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round' }, face);
    if (p.label) { var t = el('text', { x: 0, y: 112, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 800, fill: '#fff' }, g); t.textContent = p.label; }
    return { g: g, wig: wig, x: p.x, y: p.y, mouth: mouth, arm: arm, kid: kid };
  }
  function draw(box, sc) {
    box.innerHTML = '';
    var svg = el('svg', { viewBox: '0 0 640 300', width: '100%', role: 'img', 'aria-label': sc.alt || 'Animated scenario' });
    box.appendChild(svg);
    var d = el('defs', {}, svg), gr = el('linearGradient', { id: 'scWall', x1: 0, y1: 0, x2: 0, y2: 1 }, d); el('stop', { offset: 0, 'stop-color': '#eef3f8' }, gr); el('stop', { offset: 1, 'stop-color': '#dfe8f1' }, gr);
    el('rect', { x: 0, y: 0, width: 640, height: 300, fill: 'url(#scWall)' }, svg);
    el('rect', { x: 20, y: 20, width: 600, height: 90, rx: 8, fill: '#cfe0ef', stroke: '#b5cbe0' }, svg); // mirror wall
    for (var i = 0; i < 6; i++) el('line', { x1: 20 + i * 100, y1: 20, x2: 20 + i * 100, y2: 110, stroke: '#b5cbe0' }, svg);
    var b = el('text', { x: 320, y: 70, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 800, fill: '#8aa6c1', 'letter-spacing': 3 }, svg); b.textContent = 'AMA';
    el('rect', { x: 0, y: 190, width: 640, height: 110, fill: '#1f6b3a' }, svg); // mats
    for (var j = 0; j < 8; j++) el('rect', { x: j * 80, y: 190, width: 80, height: 110, fill: j % 2 ? '#1f6b3a' : '#24783f' }, svg);
    var actors = {}; (sc.actors || []).forEach(function (a) { actors[a.id] = person(svg, a); });
    var layer = el('g', {}, svg);
    return { svg: svg, actors: actors, layer: layer };
  }
  function bubble(st, id, text, ms) {
    var a = st.actors[id]; if (!a) return;
    var g = el('g', { 'class': 'sc-bub' }, st.layer), w = Math.min(260, 16 + text.length * 7.2), x = Math.max(8, Math.min(632 - w, a.x - w / 2)), y = a.y - (a.kid ? 56 : 70);
    el('rect', { x: x, y: y, width: w, height: 34, rx: 12, fill: '#fff', stroke: '#222', 'stroke-width': 1.5 }, g);
    el('path', { d: 'M' + (a.x - 6) + ' ' + (y + 34) + ' L' + a.x + ' ' + (y + 44) + ' L' + (a.x + 6) + ' ' + (y + 34) + 'Z', fill: '#fff', stroke: '#222', 'stroke-width': 1.5 }, g);
    var t = el('text', { x: x + w / 2, y: y + 22, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 600, fill: '#222' }, g); t.textContent = text;
    setTimeout(function () { g.style.opacity = 0; setTimeout(function () { g.remove(); }, 300); }, ms || 2200);
  }
  function emote(st, id, ch, ms) { var a = st.actors[id]; if (!a) return; var t = el('text', { x: a.x + 18, y: a.y - (a.kid ? 22 : 30), 'font-size': 24, 'class': 'sc-emo' }, st.layer); t.textContent = ch; setTimeout(function () { t.remove(); }, ms || 1800); }
  function move(st, id, x, y, ms) { var a = st.actors[id]; if (!a) return; a.g.style.transition = 'transform ' + (ms || 900) + 'ms ease-in-out'; a.x = x; a.y = y == null ? a.y : y; a.g.style.transform = 'translate(' + a.x + 'px,' + a.y + 'px)'; }
  function mood(st, id, m) { var a = st.actors[id]; if (!a) return; a.mouth.setAttribute('d', m === 'happy' ? 'M-6 12 Q0 19 6 12' : m === 'sad' ? 'M-5 16 Q0 11 5 16' : m === 'o' ? 'M-2 14 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0' : 'M-5 13 L5 13'); }
  function wiggle(st, id, on) { var a = st.actors[id]; if (!a) return; a.wig.classList.toggle('sc-wig', !!on); }
  function punch(st, id) { var a = st.actors[id]; if (!a) return; a.arm.classList.remove('sc-pun'); void a.arm.getBBox(); a.arm.classList.add('sc-pun'); }
  function play(st, steps, cap, voice, done) {
    var timers = [], end = 0;
    steps.forEach(function (s) {
      end = Math.max(end, s.t + (s.ms || 0));
      timers.push(setTimeout(function () {
        if (s.a === 'say') bubble(st, s.id, s.text, s.ms);
        if (s.a === 'emote') emote(st, s.id, s.text, s.ms);
        if (s.a === 'move') move(st, s.id, s.x, s.y, s.ms);
        if (s.a === 'mood') mood(st, s.id, s.m);
        if (s.a === 'wiggle') wiggle(st, s.id, s.on);
        if (s.a === 'punch') punch(st, s.id);
        if (s.a === 'cap') { cap.textContent = s.text; cap.style.opacity = 1; if (voice()) { try { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(s.text); u.lang = 'en-AU'; speechSynthesis.speak(u); } catch (e) {} } }
      }, s.t));
    });
    timers.push(setTimeout(function () { if (done) done(); }, end + 900));
    return function () { timers.forEach(clearTimeout); };
  }
  var css = document.createElement('style');
  css.textContent = '.sc-box{position:relative;border-radius:16px;overflow:hidden;background:#eef3f8;margin:0 0 12px;border:1px solid var(--line)}' +
    '.sc-box svg{display:block}.sc-p{transition:transform .9s ease-in-out}.sc-bub{transition:opacity .3s;animation:scIn .25s both}.sc-emo{animation:scFloat 1.8s both}' +
    '.sc-wig{animation:scWig .5s infinite;transform-box:fill-box;transform-origin:bottom}.sc-pun{animation:scPun .35s}.sc-arm{transform-box:fill-box;transform-origin:top}' +
    '.sc-cap{position:absolute;left:0;right:0;bottom:0;padding:10px 14px;background:linear-gradient(transparent,rgba(0,0,0,.72));color:#fff;font:600 14px/1.35 inherit;transition:opacity .3s;min-height:20px}' +
    '.sc-ctl{position:absolute;top:8px;right:8px;display:flex;gap:6px}.sc-ctl button{border:0;border-radius:999px;background:rgba(255,255,255,.9);padding:6px 10px;font:700 12px/1 inherit;cursor:pointer}' +
    '.sc-tag{position:absolute;top:8px;left:8px;background:#111;color:#fff;border-radius:999px;padding:5px 10px;font:700 11px/1 inherit;letter-spacing:.06em;text-transform:uppercase}' +
    '@keyframes scIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@keyframes scFloat{0%{opacity:0;transform:translateY(6px)}20%{opacity:1}100%{opacity:0;transform:translateY(-18px)}}' +
    '@keyframes scWig{0%,100%{transform:rotate(0)}25%{transform:rotate(-4deg)}75%{transform:rotate(4deg)}}@keyframes scPun{50%{transform:rotate(-80deg)}}' +
    '@media (prefers-reduced-motion:reduce){.sc-p,.sc-bub,.sc-emo,.sc-wig,.sc-pun{animation:none!important;transition:none!important}}';
  document.head.appendChild(css);

  /* ---------- more styles: floor plan, whiteboard sketch, conversation, comic strip ---------- */
  var fl = document.createElement('link'); fl.rel = 'stylesheet'; fl.href = 'https://fonts.googleapis.com/css2?family=Bangers&family=Patrick+Hand&display=swap'; document.head.appendChild(fl);
  var css2 = document.createElement('style');
  css2.textContent = '.sc-plan .dot{transition:transform 1s ease-in-out,opacity .4s}.sc-plan .ring{transition:opacity .3s}.sc-plan .zone{transition:all 1s ease-in-out}' +
    '.sc-sk path,.sc-sk circle,.sc-sk line{fill:none;stroke:#1d2733;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.sc-sk .red{stroke:#d33}.sc-sk .grn{stroke:#1b7a3d}' +
    '.sc-sk text{font-family:"Patrick Hand",cursive;fill:#1d2733;stroke:none;font-size:21px}.sc-sk text.red{fill:#d33}.sc-sk text.grn{fill:#1b7a3d}.sc-sk .fade{animation:scIn .5s both}' +
    '.sc-chat{background:#e9eef3;padding:16px 16px 44px;min-height:250px;display:flex;flex-direction:column;gap:8px}.sc-chat .who{font:700 12px/1 system-ui;color:#567;text-align:center;margin:0 0 4px}' +
    '.sc-chat .m{max-width:72%;padding:10px 13px;border-radius:16px;font:500 14px/1.35 system-ui;animation:scIn .35s both}.sc-chat .in{background:#fff;border-bottom-left-radius:4px;align-self:flex-start}' +
    '.sc-chat .out{background:#1b7a3d;color:#fff;border-bottom-right-radius:4px;align-self:flex-end}.sc-chat .bad{background:#fde8e8;color:#8a1f1f;border:1.5px dashed #d33;text-decoration:line-through;text-decoration-color:rgba(211,51,51,.6)}.sc-chat .note{align-self:center;background:transparent;color:#678;font-size:12px;font-style:italic}' +
    '.sc-chat .typing{align-self:flex-start;background:#fff;border-radius:16px;padding:10px 14px;font-size:18px;letter-spacing:2px;animation:scIn .3s both}' +
    '.sc-comic{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:8px 8px 60px;background:#fff}.sc-comic .pn{border:4px solid #111;border-radius:6px;position:relative;overflow:hidden;min-height:236px;transition:opacity .5s,transform .5s}' +
    '.sc-comic .pn.hide{opacity:0;transform:scale(.92)}.sc-comic .pn svg{position:absolute;left:0;right:0;bottom:0;width:100%;height:150px}' +
    '.sc-comic .bb{position:absolute;left:8px;right:8px;top:30px;background:#fff;border:3px solid #111;border-radius:14px;padding:6px 8px;font:400 16px/1.15 "Bangers",system-ui;letter-spacing:.04em;z-index:2}' +
    '.sc-comic .nn{position:absolute;top:6px;left:6px;background:#111;color:#fff;font:400 14px/1 "Bangers",system-ui;padding:4px 7px;border-radius:4px;letter-spacing:.05em;z-index:2}' +
    '.sc-comic .q{display:flex;align-items:center;justify-content:center;font:400 54px/1 "Bangers",system-ui;color:#111}';
  document.head.appendChild(css2);
  var DOT = { white: '#fff', yellow: '#f5c400', orange: '#f08a00', green: '#2e9e44', blue: '#2563c9', red: '#d33', lead: '#111', you: '#111', parent: '#b5536b' };

  function drawPlan(box, sc) {
    box.innerHTML = ''; var svg = el('svg', { viewBox: '0 0 640 300', width: '100%', 'class': 'sc-plan', role: 'img', 'aria-label': sc.alt || 'Floor plan' }); box.appendChild(svg);
    el('rect', { x: 0, y: 0, width: 640, height: 300, fill: '#0f5a2f' }, svg);
    for (var j = 0; j < 9; j++) el('rect', { x: 30 + j * 64, y: 40, width: 64, height: 220, fill: j % 2 ? '#1f6b3a' : '#24783f' }, svg);
    var lab = el('text', { x: 150, y: 28, fill: '#cfe8d6', 'font-size': 11, 'font-weight': 800, 'letter-spacing': 2 }, svg); lab.textContent = sc.top || 'MIRROR WALL';
    var lab2 = el('text', { x: 34, y: 284, fill: '#cfe8d6', 'font-size': 11, 'font-weight': 800, 'letter-spacing': 2 }, svg); lab2.textContent = sc.bottom || 'PARENTS · DOOR';
    var zone = el('ellipse', { 'class': 'zone', cx: -200, cy: 150, rx: 110, ry: 80, fill: 'rgba(255,214,0,.18)', stroke: '#ffd600', 'stroke-width': 2, 'stroke-dasharray': '7 6' }, svg);
    var marks = el('g', {}, svg), dots = {};
    (sc.dots || []).forEach(function (d) {
      var g = el('g', { 'class': 'dot' }, svg); g.style.transform = 'translate(' + d.x + 'px,' + d.y + 'px)';
      var ring = el('circle', { 'class': 'ring', r: 21, fill: 'none', stroke: '#ff4d4d', 'stroke-width': 4, opacity: 0 }, g);
      el('circle', { r: 15, fill: DOT[d.c] || '#fff', stroke: '#fff', 'stroke-width': 3 }, g);
      var tx = el('text', { y: 5, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 800, fill: d.c === 'lead' || d.c === 'you' ? '#ffd600' : '#111' }, g); tx.textContent = d.t || '';
      dots[d.id] = { g: g, ring: ring, x: d.x, y: d.y };
    });
    return { dots: dots, zone: zone, marks: marks };
  }
  function playPlan(st, steps, cap, voice, done) {
    return run(steps, cap, voice, done, function (s) {
      var d = st.dots[s.id];
      if (s.a === 'move' && d) { d.x = s.x; d.y = s.y; d.g.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px)'; }
      if (s.a === 'flag' && d) d.ring.setAttribute('opacity', s.on ? 1 : 0);
      if (s.a === 'zone') { st.zone.setAttribute('cx', s.x); st.zone.setAttribute('cy', s.y); if (s.rx) st.zone.setAttribute('rx', s.rx); if (s.ry) st.zone.setAttribute('ry', s.ry); }
      if (s.a === 'arrow') { var p = el('path', { d: s.d, stroke: s.c || '#ffd600', 'stroke-width': 4, fill: 'none', 'stroke-dasharray': '9 7', opacity: 0 }, st.marks); p.style.transition = 'opacity .4s'; setTimeout(function () { p.setAttribute('opacity', 1); }, 30); }
      if (s.a === 'tag') { var g = el('g', {}, st.marks), w = 16 + s.text.length * 6.6; el('rect', { x: s.x - w / 2, y: s.y - 14, width: w, height: 24, rx: 12, fill: s.c || '#fff' }, g); var tx = el('text', { x: s.x, y: s.y + 3, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: s.c ? '#fff' : '#111' }, g); tx.textContent = s.text; g.style.animation = 'scIn .3s both'; if (s.ms) setTimeout(function () { g.remove(); }, s.ms); }
    });
  }
  function drawSketch(box, sc) {
    box.innerHTML = ''; var svg = el('svg', { viewBox: '0 0 640 300', width: '100%', 'class': 'sc-sk', role: 'img', 'aria-label': sc.alt || 'Whiteboard sketch' }); box.appendChild(svg);
    el('rect', { x: 0, y: 0, width: 640, height: 300, fill: '#fdfdfb', style: 'stroke:none' }, svg);
    return { svg: svg };
  }
  function fig(svg, f, cls) { // a stick figure that draws itself
    var s = f.kid ? 0.72 : 1, g = el('g', { transform: 'translate(' + f.x + ',' + (f.y || 230) + ') scale(' + s + ')' }, svg), parts = [];
    parts.push(el('circle', { cx: 0, cy: -112, r: 17, 'class': cls || '' }, g));
    parts.push(el('path', { d: 'M0 -95 L0 -40 M0 -80 L' + (f.reach ? '28 -88' : '-22 -58') + ' M0 -80 L22 -58 M0 -40 L-16 0 M0 -40 L16 0', 'class': cls || '' }, g));
    if (f.label) { var t = el('text', { x: 0, y: 26, 'text-anchor': 'middle', 'class': 'fade' }, g); t.textContent = f.label; }
    parts.forEach(function (p) { try { var L = p.getTotalLength ? p.getTotalLength() : 200; p.style.strokeDasharray = L; p.style.strokeDashoffset = L; p.style.transition = 'stroke-dashoffset .9s ease'; setTimeout(function () { p.style.strokeDashoffset = 0; }, 40); } catch (e) {} });
    return g;
  }
  function playSketch(st, steps, cap, voice, done) {
    return run(steps, cap, voice, done, function (s) {
      if (s.a === 'fig') fig(st.svg, s, s.cls);
      if (s.a === 'write') { var t = el('text', { x: s.x, y: s.y, 'class': 'fade ' + (s.cls || ''), 'text-anchor': s.anchor || 'start' }, st.svg); t.textContent = s.text; if (s.size) t.style.fontSize = s.size + 'px'; }
      if (s.a === 'line') { var p = el('path', { d: s.d, 'class': s.cls || '' }, st.svg); var L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; p.style.transition = 'stroke-dashoffset .8s ease'; setTimeout(function () { p.style.strokeDashoffset = 0; }, 30); }
      if (s.a === 'wipe') { st.svg.querySelectorAll('.wipe').forEach(function (x) { x.remove(); }); }
    });
  }
  function drawChat(box, sc) { box.innerHTML = '<div class="sc-chat"><div class="who">' + (sc.who || 'Parent · after class') + '</div></div>'; return { list: box.querySelector('.sc-chat') }; }
  function playChat(st, steps, cap, voice, done) {
    return run(steps, cap, voice, done, function (s) {
      if (s.a === 'typing') { var ty = document.createElement('div'); ty.className = 'typing'; ty.textContent = '•••'; st.list.appendChild(ty); setTimeout(function () { ty.remove(); }, s.ms || 900); }
      if (s.a === 'msg') { var m = document.createElement('div'); m.className = 'm ' + (s.from === 'you' ? 'out' : s.from === 'bad' ? 'out bad' : s.from === 'note' ? 'note' : 'in'); m.textContent = s.text; st.list.appendChild(m); }
    });
  }
  function drawComic(box, sc) {
    box.innerHTML = '<div class="sc-comic"></div>'; var c = box.querySelector('.sc-comic'), P = [];
    sc.panels.forEach(function (p, i) {
      var d = document.createElement('div'); d.className = 'pn' + (i === 2 ? ' hide' : ''); d.style.background = ['radial-gradient(#7fb6ff 18%,transparent 19%) 0 0/10px 10px,#dcebff', 'radial-gradient(#ffb36b 18%,transparent 19%) 0 0/10px 10px,#ffe8d2', 'radial-gradient(#7ddc95 18%,transparent 19%) 0 0/10px 10px,#e1f7e6'][i];
      d.innerHTML = '<span class="nn">' + (i + 1) + '</span>' + (p.say ? '<div class="bb">' + p.say + '</div>' : '');
      var svg = el('svg', { viewBox: '-110 -20 220 130' }); d.appendChild(svg);
      (p.people || []).forEach(function (q) { person(svg, q); });
      if (p.big) { var t = el('text', { x: 0, y: 70, 'text-anchor': 'middle', 'font-size': 58 }, svg); t.textContent = p.big; }
      c.appendChild(d); P.push(d);
    });
    if (sc.panels.length < 3) { var d = document.createElement('div'); d.className = 'pn q'; d.textContent = '?'; c.appendChild(d); P.push(d); }
    return { panels: P, c: c };
  }
  function playComic(st, steps, cap, voice, done) { return run(steps, cap, voice, done, function (s) { if (s.a === 'show') { st.panels.forEach(function (p, i) { if (i === s.i) p.classList.remove('hide'); }); } }); }
  function run(steps, cap, voice, done, fn) {
    var timers = [], end = 0;
    steps.forEach(function (s) {
      end = Math.max(end, s.t + (s.ms || 0));
      timers.push(setTimeout(function () {
        if (s.a === 'cap') { cap.textContent = s.text; if (voice()) { try { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(s.text); u.lang = 'en-AU'; speechSynthesis.speak(u); } catch (e) {} } }
        else fn(s);
      }, s.t));
    });
    timers.push(setTimeout(function () { if (done) done(); }, end + 900));
    return function () { timers.forEach(clearTimeout); };
  }

  /* ---------- the scenes (20 judgement calls) ---------- */
  var line = function (n, x0, gap, y, belts) { var a = []; for (var i = 0; i < n; i++) a.push({ id: 'k' + i, kind: 'kid', x: x0 + i * gap, y: y, belt: belts[i % belts.length], skin: ['#f1c9a5', '#c68e64', '#e7b58b', '#8d5a3b'][i % 4], hair: ['#3b2a20', '#111', '#a0522d', '#d9b36b'][i % 4] }); return a; };
  var KIDS = line(5, 150, 85, 175, ['white', 'yellow', 'orange', 'yellow', 'white']);
  var CLASS_DOTS = function () { return [{ id: 'L', x: 80, y: 150, c: 'lead', t: 'L' }, { id: 'a', x: 200, y: 90, c: 'white', t: '' }, { id: 'b', x: 200, y: 150, c: 'yellow', t: '' }, { id: 'c', x: 200, y: 210, c: 'white', t: '' }, { id: 'd', x: 300, y: 90, c: 'orange', t: '' }, { id: 'e', x: 300, y: 150, c: 'white', t: '' }, { id: 'f', x: 300, y: 210, c: 'yellow', t: '' }, { id: 'g', x: 400, y: 90, c: 'white', t: '' }, { id: 'h', x: 400, y: 150, c: 'yellow', t: '' }, { id: 'i', x: 400, y: 210, c: 'green', t: '' }, { id: 'Y', x: 570, y: 245, c: 'you', t: 'Y' }]; };
  var SCENES = {
    /* Module 2: floor plan */
    'Students become distracted during drills.': { style: 'plan', alt: 'Floor plan: two students at the back stop working', dots: CLASS_DOTS(),
      setup: [{ t: 0, a: 'cap', text: 'Floor plan view. L is the lead, Y is you. The class is in a punching drill.' }, { t: 300, a: 'zone', x: 560, y: 230, rx: 90, ry: 60 },
        { t: 2200, a: 'flag', id: 'g', on: 1 }, { t: 2200, a: 'flag', id: 'h', on: 1 }, { t: 2300, a: 'move', id: 'g', x: 418, y: 108 }, { t: 2300, a: 'tag', x: 410, y: 60, text: 'chatting', c: '#d33' },
        { t: 3600, a: 'cap', text: 'Two students at the back stop working and start chatting. You are in the corner. What would you do?' }],
      good: [{ t: 0, a: 'cap', text: 'Move closer, calmly, while the drill keeps going.' }, { t: 200, a: 'arrow', d: 'M570 245 C 540 200, 500 160, 470 140' }, { t: 600, a: 'move', id: 'Y', x: 470, y: 140 }, { t: 600, a: 'zone', x: 420, y: 150, rx: 120, ry: 95 },
        { t: 1800, a: 'tag', x: 470, y: 66, text: '"Eyes on the lead, guard up!"', ms: 2400 }, { t: 2600, a: 'move', id: 'g', x: 400, y: 90 }, { t: 2600, a: 'flag', id: 'g', on: 0 }, { t: 2600, a: 'flag', id: 'h', on: 0 },
        { t: 3000, a: 'cap', text: 'You can now see the whole back row, and focus is back without stopping the class.' }] },
    'You disagree with the lead instructor’s drill choice.': null,
    'One student is falling behind.': { style: 'plan', alt: 'Floor plan: one student struggling in the middle row', dots: CLASS_DOTS(),
      setup: [{ t: 0, a: 'cap', text: 'The class is learning a new kick combination.' }, { t: 1200, a: 'flag', id: 'e', on: 1 }, { t: 1300, a: 'tag', x: 300, y: 115, text: 'keeps getting it wrong', c: '#d33', ms: 3000 },
        { t: 3200, a: 'cap', text: 'One student keeps losing the order and is getting frustrated. What would you do?' }],
      good: [{ t: 0, a: 'cap', text: 'Step in beside them for a few seconds. The class keeps going.' }, { t: 200, a: 'move', id: 'Y', x: 335, y: 150 }, { t: 1400, a: 'tag', x: 330, y: 115, text: '"Front first, then turn."', ms: 2000 },
        { t: 2400, a: 'flag', id: 'e', on: 0 }, { t: 2900, a: 'move', id: 'Y', x: 570, y: 245 }, { t: 3300, a: 'cap', text: 'Brief support without stopping the flow, then back to your spot.' }] },
    'The class energy is escalating.': { style: 'plan', alt: 'Floor plan: students spreading out and rushing during a game', dots: CLASS_DOTS(),
      setup: [{ t: 0, a: 'cap', text: 'A fast game at the end of class.' }, { t: 600, a: 'move', id: 'a', x: 240, y: 70 }, { t: 600, a: 'move', id: 'd', x: 350, y: 120 }, { t: 900, a: 'move', id: 'i', x: 470, y: 190 }, { t: 1100, a: 'move', id: 'c', x: 250, y: 235 },
        { t: 1300, a: 'flag', id: 'd', on: 1 }, { t: 1300, a: 'flag', id: 'i', on: 1 }, { t: 1400, a: 'tag', x: 330, y: 45, text: 'louder, faster, careless', c: '#d33' }, { t: 3000, a: 'cap', text: 'The energy keeps climbing and students are running into each other. What would you do?' }],
      good: [{ t: 0, a: 'cap', text: 'Back the lead: reduce intensity and add structure.' }, { t: 200, a: 'tag', x: 90, y: 115, text: '"Freeze! Lines!"', c: '#111' },
        { t: 900, a: 'move', id: 'a', x: 200, y: 90 }, { t: 900, a: 'move', id: 'd', x: 300, y: 90 }, { t: 900, a: 'move', id: 'i', x: 400, y: 210 }, { t: 900, a: 'move', id: 'c', x: 200, y: 210 }, { t: 1000, a: 'flag', id: 'd', on: 0 }, { t: 1000, a: 'flag', id: 'i', on: 0 },
        { t: 1400, a: 'move', id: 'Y', x: 470, y: 150 }, { t: 1400, a: 'zone', x: 400, y: 150, rx: 150, ry: 100 }, { t: 2400, a: 'cap', text: 'Back in lines, everyone in view. When energy rises, increase structure.' }] },

    /* Module 3: whiteboard sketch (abstract on purpose) */
    'A child asks to speak to you privately.': { style: 'sketch', alt: 'Sketch: a child asks an instructor for a private chat',
      setup: [{ t: 0, a: 'cap', text: 'After class, a student comes up to you.' }, { t: 200, a: 'fig', x: 380, adult: 1, label: 'You' }, { t: 900, a: 'fig', x: 300, kid: 1 },
        { t: 1900, a: 'write', x: 160, y: 70, text: '"Can I tell you something?' }, { t: 2300, a: 'write', x: 190, y: 98, text: 'Just us, somewhere private?"' }, { t: 3400, a: 'cap', text: 'What would you do?' }],
      good: [{ t: 0, a: 'fig', x: 380, adult: 1, label: 'You' }, { t: 0, a: 'fig', x: 300, kid: 1 }, { t: 200, a: 'cap', text: 'Stay where you can be seen, and bring in another staff member.' },
        { t: 700, a: 'fig', x: 560, adult: 1, label: 'Staff', cls: 'grn' }, { t: 1700, a: 'line', d: 'M535 110 C 500 85, 450 85, 415 105', cls: 'grn' },
        { t: 2200, a: 'write', x: 40, y: 60, text: '✓ stay visible', cls: 'grn' }, { t: 2600, a: 'write', x: 40, y: 92, text: '✓ involve another adult', cls: 'grn' }, { t: 3000, a: 'write', x: 40, y: 124, text: '✓ escalate if needed', cls: 'grn' },
        { t: 3400, a: 'cap', text: 'Listen in the open, involve another adult, and escalate anything that worries you. Never promise to keep a secret.' }] },
    'A student becomes upset and wants comfort.': { style: 'sketch', alt: 'Sketch: an upset student and an instructor offering calm words',
      setup: [{ t: 0, a: 'cap', text: 'During class, a student becomes upset.' }, { t: 200, a: 'fig', x: 260, kid: 1 }, { t: 900, a: 'write', x: 230, y: 120, text: '):', size: 30 }, { t: 1200, a: 'fig', x: 400, adult: 1, label: 'You' },
        { t: 2300, a: 'write', x: 150, y: 80, text: 'They want a hug and comfort.' }, { t: 3200, a: 'cap', text: 'What would you do?' }],
      good: [{ t: 0, a: 'fig', x: 260, kid: 1 }, { t: 0, a: 'fig', x: 400, adult: 1, label: 'You' }, { t: 300, a: 'cap', text: 'Offer calm, kind words, keep your boundaries, and stay in view of others.' },
        { t: 900, a: 'write', x: 300, y: 80, text: '"It’s okay. Let’s take a breath."', cls: 'grn' }, { t: 1900, a: 'line', d: 'M30 250 L610 250', cls: 'grn' }, { t: 2100, a: 'write', x: 40, y: 285, text: 'in the open, with others around', cls: 'grn' },
        { t: 3000, a: 'cap', text: 'Calm verbal support, boundaries kept, observable by others.' }] },
    'You see another staff member correcting a student physically.': { style: 'sketch', alt: 'Sketch: a staff member using physical correction while you watch',
      setup: [{ t: 0, a: 'cap', text: 'You notice another staff member physically correcting a student’s behaviour.' }, { t: 300, a: 'fig', x: 250, adult: 1, reach: 1, label: 'Staff member' }, { t: 900, a: 'fig', x: 330, kid: 1 },
        { t: 1500, a: 'fig', x: 520, adult: 1, label: 'You' }, { t: 2400, a: 'write', x: 260, y: 60, text: '!', size: 40, cls: 'red' }, { t: 3200, a: 'cap', text: 'What would you do?' }],
      good: [{ t: 0, a: 'fig', x: 250, adult: 1, label: 'Staff member' }, { t: 0, a: 'fig', x: 330, kid: 1 }, { t: 0, a: 'fig', x: 520, adult: 1, label: 'You' },
        { t: 300, a: 'cap', text: 'Make sure the student is safe, then escalate it to management.' }, { t: 900, a: 'write', x: 40, y: 60, text: '1. make sure the student is safe', cls: 'grn' }, { t: 1700, a: 'write', x: 40, y: 92, text: '2. tell management straight away', cls: 'grn' },
        { t: 2500, a: 'write', x: 40, y: 124, text: '✗ don’t confront them in front of the class', cls: 'red' }, { t: 3300, a: 'cap', text: 'Safety first, then escalate. Leadership decides next steps.' }] },
    'A student doesn’t want to line up near another student.': { style: 'sketch', alt: 'Sketch: a student stepping away from another student in line',
      setup: [{ t: 0, a: 'cap', text: 'Line-up. One student keeps stepping away from another.' }, { t: 200, a: 'fig', x: 220, kid: 1 }, { t: 600, a: 'fig', x: 300, kid: 1 }, { t: 1000, a: 'fig', x: 420, kid: 1 },
        { t: 1600, a: 'line', d: 'M330 150 L380 150 M370 140 L382 150 L370 160', cls: 'red' }, { t: 2200, a: 'write', x: 250, y: 80, text: '"I don’t want to stand next to them."' }, { t: 3200, a: 'cap', text: 'What would you do?' }],
      good: [{ t: 0, a: 'fig', x: 220, kid: 1 }, { t: 0, a: 'fig', x: 300, kid: 1 }, { t: 0, a: 'fig', x: 500, kid: 1 }, { t: 300, a: 'cap', text: 'Separate them calmly, keep watching, and escalate any concern.' },
        { t: 1000, a: 'write', x: 40, y: 60, text: '✓ quietly give them a new spot', cls: 'grn' }, { t: 1800, a: 'write', x: 40, y: 92, text: '✓ observe', cls: 'grn' }, { t: 2500, a: 'write', x: 40, y: 124, text: '✓ tell management if anything worries you', cls: 'grn' },
        { t: 3300, a: 'cap', text: 'Act on it calmly and escalate. When unsure: pause, protect, escalate.' }] },

    /* Module 4: flat characters */
    'The class is overcrowded.': { style: 'flat', alt: 'A crowded class bumping into each other',
      actors: [{ id: 'lead', kind: 'lead', x: 60, y: 120, label: 'Lead' }, { id: 'you', kind: 'you', x: 600, y: 140, label: 'You' }].concat(line(8, 130, 60, 175, ['white', 'yellow', 'orange', 'white', 'yellow', 'green', 'white', 'orange'])),
      setup: [{ t: 0, a: 'cap', text: 'A packed class doing a moving drill at full speed.' }, { t: 600, a: 'wiggle', id: 'k2', on: 1 }, { t: 700, a: 'wiggle', id: 'k3', on: 1 }, { t: 1300, a: 'emote', id: 'k3', text: '💥' }, { t: 1400, a: 'mood', id: 'k3', m: 'sad' },
        { t: 1800, a: 'say', id: 'k2', text: 'Ow! He kicked me!', ms: 1600 }, { t: 3200, a: 'cap', text: 'Students keep bumping into each other. What would you do?' }],
      good: [{ t: 0, a: 'cap', text: 'Reduce intensity, adjust spacing, and escalate to the lead.' }, { t: 300, a: 'wiggle', id: 'k2', on: 0 }, { t: 300, a: 'wiggle', id: 'k3', on: 0 }, { t: 500, a: 'say', id: 'you', text: 'Slow motion, arm’s length apart!', ms: 2000 },
        { t: 1500, a: 'move', id: 'k6', x: 540, y: 215 }, { t: 1500, a: 'move', id: 'k7', x: 600, y: 215 }, { t: 2600, a: 'say', id: 'lead', text: 'Thanks, half the class to the back.', ms: 2000 }, { t: 3600, a: 'cap', text: 'More bodies means more collisions. Adjust and escalate.' }] },
    'A student slips but says they’re fine.': { style: 'flat', alt: 'A student slips and says they are fine',
      actors: [{ id: 'lead', kind: 'lead', x: 70, y: 120, label: 'Lead' }, { id: 'you', kind: 'you', x: 560, y: 140, label: 'You' }].concat(KIDS),
      setup: [{ t: 0, a: 'cap', text: 'During a drill, a student slips on the mat.' }, { t: 700, a: 'move', id: 'k2', x: 330, y: 200, ms: 400 }, { t: 900, a: 'emote', id: 'k2', text: '💫' }, { t: 1100, a: 'mood', id: 'k2', m: 'sad' },
        { t: 1900, a: 'say', id: 'k2', text: 'I’m fine! I’m fine!', ms: 1800 }, { t: 3200, a: 'cap', text: 'They want to jump straight back in. What would you do?' }],
      good: [{ t: 0, a: 'move', id: 'k2', x: 330, y: 200, ms: 1 }, { t: 100, a: 'cap', text: 'Pause, observe, and tell the lead instructor.' }, { t: 300, a: 'move', id: 'you', x: 400, y: 150 }, { t: 1300, a: 'say', id: 'you', text: 'Sit with me for a sec. Where does it hurt?', ms: 2200 },
        { t: 2000, a: 'say', id: 'lead', text: 'Thanks, I’ll check them.', ms: 1800 }, { t: 3400, a: 'cap', text: 'Students often play it down. Don’t rely on "I’m fine".' }] },
    'A student becomes upset mid-drill.': { style: 'flat', alt: 'A student becomes upset during a drill',
      actors: [{ id: 'lead', kind: 'lead', x: 70, y: 120, label: 'Lead' }, { id: 'you', kind: 'you', x: 590, y: 140, label: 'You' }].concat(KIDS),
      setup: [{ t: 0, a: 'cap', text: 'A partner drill. One student gets frustrated.' }, { t: 600, a: 'mood', id: 'k3', m: 'sad' }, { t: 900, a: 'emote', id: 'k3', text: '😤' }, { t: 1300, a: 'wiggle', id: 'k3', on: 1 },
        { t: 1800, a: 'say', id: 'k3', text: 'This is stupid!', ms: 1600 }, { t: 2200, a: 'punch', id: 'k3' }, { t: 3200, a: 'cap', text: 'They’re getting reckless. What would you do?' }],
      good: [{ t: 0, a: 'cap', text: 'Reduce the load, separate them safely, and escalate if needed.' }, { t: 300, a: 'wiggle', id: 'k3', on: 0 }, { t: 400, a: 'move', id: 'you', x: 470, y: 150 }, { t: 1400, a: 'say', id: 'you', text: 'Let’s take a quick water break.', ms: 2000 },
        { t: 2300, a: 'move', id: 'k3', x: 560, y: 200 }, { t: 2300, a: 'move', id: 'you', x: 610, y: 150 }, { t: 3200, a: 'cap', text: 'An upset student can move recklessly. Lower the load and keep everyone safe.' }] },
    'A piece of equipment becomes unsafe.': { style: 'flat', alt: 'A torn pad being used in a drill',
      actors: [{ id: 'lead', kind: 'lead', x: 70, y: 120, label: 'Lead' }, { id: 'you', kind: 'you', x: 590, y: 140, label: 'You' }].concat(KIDS),
      setup: [{ t: 0, a: 'cap', text: 'Pad drill. You notice a kick shield with its handle torn off.' }, { t: 600, a: 'punch', id: 'k1' }, { t: 900, a: 'emote', id: 'k1', text: '🛡️' }, { t: 1500, a: 'emote', id: 'k1', text: '⚠️' },
        { t: 2200, a: 'say', id: 'k0', text: 'It keeps slipping!', ms: 1600 }, { t: 3200, a: 'cap', text: 'What would you do?' }],
      good: [{ t: 0, a: 'cap', text: 'Stop the activity using it, then fix it or escalate straight away.' }, { t: 300, a: 'move', id: 'you', x: 260, y: 150 }, { t: 1300, a: 'say', id: 'you', text: 'Pause, swap pads please.', ms: 1800 },
        { t: 2200, a: 'emote', id: 'you', text: '✅' }, { t: 2600, a: 'say', id: 'lead', text: 'Good catch. Bin it after class.', ms: 1800 }, { t: 3400, a: 'cap', text: 'Stop, then fix or escalate.' }] },

    /* Module 5: conversation */
    'A parent asks why their child was corrected.': { style: 'chat', who: 'Parent · at the door after class',
      setup: [{ t: 0, a: 'cap', text: 'After class, a parent comes over.' }, { t: 300, a: 'typing' }, { t: 1300, a: 'msg', from: 'parent', text: 'Why did the instructor pull Mia up in front of everyone?' }, { t: 2400, a: 'typing' }, { t: 3300, a: 'msg', from: 'parent', text: 'She was really embarrassed.' }, { t: 4000, a: 'cap', text: 'What would you say?' }],
      good: [{ t: 0, a: 'msg', from: 'parent', text: 'Why did the instructor pull Mia up in front of everyone?' }, { t: 0, a: 'msg', from: 'parent', text: 'She was really embarrassed.' }, { t: 600, a: 'msg', from: 'you', text: 'Thanks for telling me. I understand it upset her.' }, { t: 1700, a: 'msg', from: 'you', text: 'I’ll pass this on to the head instructor so they can talk it through with you.' },
        { t: 2700, a: 'msg', from: 'note', text: 'Acknowledged · neutral · escalated' }, { t: 2900, a: 'cap', text: 'Acknowledge it, keep it neutral, and escalate.' }] },
    'A parent compares their child to another student.': { style: 'chat', who: 'Parent · in the viewing area',
      setup: [{ t: 0, a: 'typing' }, { t: 900, a: 'msg', from: 'parent', text: 'Why is Jack already on green and my son is still yellow?' }, { t: 2000, a: 'typing' }, { t: 2900, a: 'msg', from: 'parent', text: 'Is Jack better than him?' }, { t: 3600, a: 'cap', text: 'What would you say?' }],
      good: [{ t: 0, a: 'msg', from: 'parent', text: 'Why is Jack already on green and my son is still yellow?' }, { t: 600, a: 'msg', from: 'you', text: 'Every student moves at their own pace, so I won’t compare them.' }, { t: 1700, a: 'msg', from: 'you', text: 'He’s working really hard. Would you like the head instructor to go through his progress with you?' },
        { t: 2700, a: 'msg', from: 'note', text: 'No comparison · redirected' }, { t: 2900, a: 'cap', text: 'Never discuss other students. Redirect the conversation.' }] },
    'A parent asks your opinion on fees or policies.': { style: 'chat', who: 'Parent · after class',
      setup: [{ t: 0, a: 'typing' }, { t: 900, a: 'msg', from: 'parent', text: 'Are the fees going up next year?' }, { t: 2000, a: 'typing' }, { t: 2900, a: 'msg', from: 'parent', text: 'What do you honestly think of the prices?' }, { t: 3600, a: 'cap', text: 'What would you say?' }],
      good: [{ t: 0, a: 'msg', from: 'parent', text: 'Are the fees going up next year?' }, { t: 600, a: 'msg', from: 'you', text: 'Great question. That’s one for the office.' }, { t: 1600, a: 'msg', from: 'you', text: 'I’ll pass it on and they’ll get back to you.' },
        { t: 2600, a: 'msg', from: 'note', text: 'Referred to management' }, { t: 2800, a: 'cap', text: 'Fees and policies are for management.' }] },
    'A parent is emotional after class.': { style: 'chat', who: 'Parent · after class',
      setup: [{ t: 0, a: 'typing' }, { t: 800, a: 'msg', from: 'parent', text: 'This is the third time he’s come out crying!!' }, { t: 1900, a: 'typing' }, { t: 2700, a: 'msg', from: 'parent', text: 'Nobody here seems to care!' }, { t: 3500, a: 'cap', text: 'The parent is upset and raising their voice. What would you say?' }],
      good: [{ t: 0, a: 'msg', from: 'parent', text: 'This is the third time he’s come out crying!!' }, { t: 700, a: 'msg', from: 'you', text: 'I can hear how upsetting this is. Thank you for telling me.' }, { t: 1800, a: 'msg', from: 'you', text: 'I’m getting the head instructor now so we can sort this out properly.' },
        { t: 2800, a: 'msg', from: 'note', text: 'Listened · stayed calm · escalated' }, { t: 3000, a: 'cap', text: 'Listen calmly, don’t match their emotion, and escalate.' }] },

    /* Module 6: comic strip */
    'A staff member disagrees with instructions mid-class.': { style: 'comic',
      panels: [{ say: 'LEAD: "ROUND KICKS, TEN EACH SIDE!"', people: [{ kind: 'lead', x: -40, y: 0 }, { kind: 'you', x: 40, y: 0 }] }, { say: 'YOU: "THAT DRILL’S POINTLESS..."', people: [{ kind: 'lead', x: -40, y: 0 }, { kind: 'you', x: 40, y: 0 }] },
        { say: 'FOLLOW IT NOW. TALK PRIVATELY AFTER CLASS.', people: [{ kind: 'lead', x: -40, y: 0 }, { kind: 'you', x: 40, y: 0 }] }],
      setup: [{ t: 0, a: 'cap', text: 'You don’t agree with the drill the lead has chosen.' }, { t: 2600, a: 'cap', text: 'What would you do?' }], good: [{ t: 0, a: 'show', i: 2 }, { t: 300, a: 'cap', text: 'Follow direction now, discuss it privately later. Never in front of students.' }] },
    'You’re frustrated after a difficult class.': { style: 'comic',
      panels: [{ say: 'THAT CLASS WAS CHAOS.', big: '😩', people: [] }, { say: 'NEXT CLASS LINES UP IN 2 MINUTES...', people: line(3, -70, 70, 0, ['white', 'yellow', 'orange']).map(function (k) { return Object.assign(k, { y: 10 }); }) },
        { say: 'DEEP BREATH. FRESH START.', big: '😌', people: [] }],
      setup: [{ t: 0, a: 'cap', text: 'A tough class just finished and you’re frustrated.' }, { t: 2600, a: 'cap', text: 'What would you do?' }], good: [{ t: 0, a: 'show', i: 2 }, { t: 300, a: 'cap', text: 'Reset before the next group. Every class deserves a fresh start.' }] },
    'A parent asks your opinion on another instructor.': { style: 'comic',
      panels: [{ say: 'PARENT: "WHAT DO YOU THINK OF MR J?"', people: [{ kind: 'parent', x: -40, y: 0, shirt: '#6b8fb5' }, { kind: 'you', x: 40, y: 0 }] }, { say: '"HE’S A BIT STRICT, ISN’T HE?"', people: [{ kind: 'parent', x: -40, y: 0, shirt: '#6b8fb5' }, { kind: 'you', x: 40, y: 0 }] },
        { say: 'STAY NEUTRAL. PASS IT ON.', people: [{ kind: 'parent', x: -40, y: 0, shirt: '#6b8fb5' }, { kind: 'you', x: 40, y: 0 }] }],
      setup: [{ t: 0, a: 'cap', text: 'A parent wants your opinion on another instructor.' }, { t: 2600, a: 'cap', text: 'What would you do?' }], good: [{ t: 0, a: 'show', i: 2 }, { t: 300, a: 'cap', text: 'Keep it neutral and escalate. Never discuss other staff.' }] },
    'You see a colleague cutting corners.': { style: 'comic',
      panels: [{ say: 'NO MAT CHECK AGAIN...', people: [{ kind: 'you', x: 0, y: 0 }] }, { say: 'CALL THEM OUT IN FRONT OF EVERYONE?', big: '🤔', people: [] },
        { say: 'RAISE IT PROPERLY, NOT PUBLICLY.', people: [{ kind: 'lead', x: -40, y: 0 }, { kind: 'you', x: 40, y: 0 }] }],
      setup: [{ t: 0, a: 'cap', text: 'You notice a colleague keeps skipping the safety checks.' }, { t: 2600, a: 'cap', text: 'What would you do?' }], good: [{ t: 0, a: 'show', i: 2 }, { t: 300, a: 'cap', text: 'Raise it with the right person, privately. Professionally, not emotionally.' }] }
  };
  // the drill-choice disagreement: shown as a comic (not a floor plan question)
  SCENES['You disagree with the lead instructor’s drill choice.'] = { style: 'comic',
    panels: [{ say: 'LEAD: "PARTNER PAD DRILL!"', people: [{ kind: 'lead', x: -40, y: 0 }, { kind: 'you', x: 40, y: 0 }] }, { say: 'YOU THINK A GAME WOULD WORK BETTER...', big: '🤔', people: [] },
      { say: 'SUPPORT THE CLASS NOW. CHAT AFTER.', people: [{ kind: 'lead', x: -40, y: 0 }, { kind: 'you', x: 40, y: 0 }] }],
    setup: [{ t: 0, a: 'cap', text: 'You’d run a different drill from the one the lead picked.' }, { t: 2600, a: 'cap', text: 'What would you do?' }], good: [{ t: 0, a: 'show', i: 2 }, { t: 300, a: 'cap', text: 'Support the class now, and discuss it privately later.' }] };

  /* ---------- 9 Dec 2026 (Mark): a short animated opener for every lesson without a judgement-call scene, in its module's style ---------- */
  var CAST = function (you) { return [{ id: 'lead', kind: 'lead', x: 70, y: 120, label: 'Lead' }, { id: 'you', kind: 'you', x: you || 590, y: 140, label: 'You' }].concat(KIDS); };
  var ALL = function (a, extra, t) { return ['k0', 'k1', 'k2', 'k3', 'k4'].map(function (k, i) { return Object.assign({ t: t + i * 120, a: a, id: k }, extra); }); };
  var P2 = function (a, b) { return [{ kind: a || 'lead', x: -40, y: 0, shirt: '#6b8fb5' }, { kind: b || 'you', x: 40, y: 0 }]; };
  var INTRO = {
    /* Module 1: flat characters */
    'What AMA is (and what it is not)': { style: 'flat', actors: CAST(),
      setup: [{ t: 0, a: 'cap', text: 'Welcome to the Australian Martial Arts Academy.' }, { t: 600, a: 'say', id: 'lead', text: 'Welcome to AMA!', ms: 2000 }].concat(ALL('mood', { m: 'happy' }, 1400)).concat([
        { t: 2600, a: 'punch', id: 'k1' }, { t: 2700, a: 'punch', id: 'k3' }, { t: 3600, a: 'cap', text: 'A professional training environment, built on structure, safety and personal development.' }, { t: 4300, a: 'emote', id: 'k2', text: '⭐' },
        { t: 5600, a: 'say', id: 'lead', text: 'Line up, feet together!', ms: 2000 }, { t: 7600, a: 'cap', text: 'Not a casual club. Standards are never optional here.' }, { t: 8200, a: 'emote', id: 'you', text: '✅' },
        { t: 10400, a: 'cap', text: 'You are part of a professional organisation, not just a class.' }]) },
    'Our purpose and responsibility': { style: 'flat', actors: CAST(),
      setup: [{ t: 0, a: 'cap', text: 'We teach martial arts, but that is only part of the job.' }, { t: 900, a: 'punch', id: 'k2' }, { t: 1500, a: 'say', id: 'you', text: 'Great effort!', ms: 1800 }, { t: 1800, a: 'mood', id: 'k2', m: 'happy' }, { t: 2100, a: 'emote', id: 'k2', text: '😊' },
        { t: 3800, a: 'cap', text: 'Safety, wellbeing and positive role modelling matter just as much.' }, { t: 4500, a: 'say', id: 'lead', text: 'Hands up if you tried your best!', ms: 2200 }].concat(ALL('punch', {}, 5300)).concat(ALL('mood', { m: 'happy' }, 5300)).concat([
        { t: 7400, a: 'cap', text: 'Every interaction shapes how students feel and how parents see AMA.' }, { t: 8000, a: 'emote', id: 'k4', text: '💛' },
        { t: 10600, a: 'cap', text: 'Your actions influence more than just the lesson.' }]) },
    'Culture, values and expectations': { style: 'flat', actors: CAST(),
      setup: [{ t: 0, a: 'cap', text: 'Culture is not written on a wall. It is shown through behaviour.' }, { t: 800, a: 'say', id: 'lead', text: 'Bow to your partner.', ms: 1800 }, { t: 1800, a: 'emote', id: 'k1', text: '🙇' }, { t: 1900, a: 'emote', id: 'k2', text: '🙇' },
        { t: 3800, a: 'cap', text: 'Respect · Safety · Consistency · Accountability · Growth' }, { t: 4400, a: 'say', id: 'you', text: 'Great respect, you two!', ms: 2000 }, { t: 4700, a: 'mood', id: 'k1', m: 'happy' }, { t: 4800, a: 'mood', id: 'k2', m: 'happy' }, { t: 5400, a: 'emote', id: 'you', text: '✅' },
        { t: 7400, a: 'cap', text: 'Culture is shaped by what we tolerate, and by what we praise.' }, { t: 10200, a: 'cap', text: 'Culture is built by behaviour, not words.' }] },
    'Being part of a team': { style: 'flat', actors: CAST(),
      setup: [{ t: 0, a: 'cap', text: 'AMA works as a team, not as individuals.' }, { t: 800, a: 'say', id: 'lead', text: 'Can you grab the shields?', ms: 2000 }, { t: 2800, a: 'say', id: 'you', text: 'On it!', ms: 1400 }, { t: 3200, a: 'move', id: 'you', x: 545 }, { t: 4200, a: 'emote', id: 'you', text: '🛡️' },
        { t: 5600, a: 'cap', text: 'Support the lead. Communicate clearly. Follow the systems.' }, { t: 6200, a: 'say', id: 'lead', text: 'Thanks, team!', ms: 1800 }, { t: 6300, a: 'mood', id: 'lead', m: 'happy' }, { t: 6400, a: 'mood', id: 'you', m: 'happy' },
        { t: 8800, a: 'cap', text: 'Team alignment comes before personal preference.' }] },
    'A professional mindset from day one': { style: 'flat', actors: CAST(),
      setup: [{ t: 0, a: 'cap', text: 'Day one. Nobody expects you to know everything.' }, { t: 800, a: 'emote', id: 'you', text: '🤔' }, { t: 1800, a: 'say', id: 'you', text: 'Can I ask a quick question?', ms: 2000 }, { t: 3600, a: 'say', id: 'lead', text: 'Always. Good question.', ms: 1800 },
        { t: 4400, a: 'emote', id: 'you', text: '💡' }, { t: 4500, a: 'mood', id: 'you', m: 'happy' }, { t: 5800, a: 'cap', text: 'Listen. Observe. Learn. Apply the guidance you get.' }, { t: 6400, a: 'emote', id: 'you', text: '👀' },
        { t: 8800, a: 'cap', text: 'Learn first. Lead later.' }] },
    'How this onboarding works': { style: 'flat', actors: [{ id: 'lead', kind: 'lead', x: 110, y: 130, label: 'Lead' }, { id: 'you', kind: 'you', x: 380, y: 130, label: 'You' }],
      setup: [{ t: 0, a: 'cap', text: 'Seven short modules, done in order.' }, { t: 600, a: 'emote', id: 'you', text: '📘' }, { t: 1800, a: 'emote', id: 'you', text: '📗' }, { t: 3000, a: 'emote', id: 'you', text: '📙' },
        { t: 3800, a: 'cap', text: 'Quick checks confirm you understand. They are not there to catch you out.' }, { t: 4400, a: 'emote', id: 'you', text: '✅' }, { t: 5600, a: 'emote', id: 'you', text: '✅' },
        { t: 7000, a: 'cap', text: 'At the end you are floor ready, under supervision. It is renewed every year.' }, { t: 7600, a: 'say', id: 'lead', text: 'Welcome to the team!', ms: 2000 }, { t: 8400, a: 'emote', id: 'you', text: '🏅' }, { t: 8500, a: 'mood', id: 'you', m: 'happy' },
        { t: 10400, a: 'cap', text: 'Onboarding is preparation, not permission to rush.' }] },

    /* Module 2: floor plan */
    'How AMA classes are structured': { style: 'plan', alt: 'Floor plan: the five stages of an AMA class', dots: CLASS_DOTS(),
      setup: [{ t: 0, a: 'cap', text: 'Every AMA class follows the same flow.' }, { t: 700, a: 'tag', x: 210, y: 278, text: '1 Line-up', c: '#111' }, { t: 800, a: 'zone', x: 300, y: 150, rx: 150, ry: 100 },
        { t: 2200, a: 'tag', x: 300, y: 278, text: '2 Warm-up', c: '#111' }, { t: 2300, a: 'move', id: 'a', x: 215, y: 80 }, { t: 2300, a: 'move', id: 'e', x: 315, y: 140 }, { t: 2300, a: 'move', id: 'i', x: 415, y: 200 }, { t: 2900, a: 'move', id: 'a', x: 200, y: 90 }, { t: 2900, a: 'move', id: 'e', x: 300, y: 150 }, { t: 2900, a: 'move', id: 'i', x: 400, y: 210 },
        { t: 3800, a: 'tag', x: 390, y: 278, text: '3 Skills', c: '#111' }, { t: 3900, a: 'zone', x: 110, y: 150, rx: 70, ry: 70 }, { t: 4000, a: 'cap', text: 'Line-up and focus, warm-up, skill development...' },
        { t: 5400, a: 'tag', x: 470, y: 278, text: '4 Drills', c: '#111' }, { t: 5500, a: 'zone', x: 300, y: 150, rx: 150, ry: 100 }, { t: 5500, a: 'move', id: 'b', x: 240, y: 150 }, { t: 5500, a: 'move', id: 'h', x: 360, y: 150 }, { t: 5600, a: 'cap', text: '...drills, then cool-down and wrap-up.' },
        { t: 7000, a: 'tag', x: 560, y: 278, text: '5 Wrap-up', c: '#111' }, { t: 7100, a: 'move', id: 'b', x: 200, y: 150 }, { t: 7100, a: 'move', id: 'h', x: 400, y: 150 },
        { t: 8400, a: 'cap', text: 'The structure keeps students safe and focused. Support it. Don’t improvise over it.' }] },
    'Roles on the floor': { style: 'plan', alt: 'Floor plan: the lead instructor and the assistant', dots: CLASS_DOTS(),
      setup: [{ t: 0, a: 'cap', text: 'Two roles on the floor.' }, { t: 500, a: 'zone', x: 80, y: 150, rx: 55, ry: 55 }, { t: 900, a: 'tag', x: 80, y: 105, text: 'Lead instructor', c: '#111' },
        { t: 1500, a: 'cap', text: 'The lead sets the direction, gives the main instructions and makes the final calls.' }, { t: 4600, a: 'zone', x: 570, y: 245, rx: 55, ry: 45 }, { t: 5000, a: 'tag', x: 560, y: 200, text: 'You: support', c: '#1b7a3d' },
        { t: 5200, a: 'cap', text: 'You reinforce instructions, support individual students and keep order.' }, { t: 7800, a: 'arrow', d: 'M550 230 C 420 285, 180 270, 100 175' },
        { t: 8200, a: 'cap', text: 'Support the lead instructor. Don’t compete with them.' }] },
    'Positioning, movement and awareness': { style: 'plan', alt: 'Floor plan: poor and good positions for an assistant', dots: CLASS_DOTS(),
      setup: [{ t: 0, a: 'cap', text: 'Where you stand matters.' }, { t: 600, a: 'move', id: 'Y', x: 110, y: 195 }, { t: 1600, a: 'flag', id: 'Y', on: 1 }, { t: 1600, a: 'zone', x: 140, y: 175, rx: 60, ry: 50 }, { t: 1800, a: 'tag', x: 150, y: 245, text: 'clustered with the lead', c: '#d33', ms: 3600 },
        { t: 2200, a: 'cap', text: 'Clustered with the lead, you only see the front row, and the back of the room is a blind spot.' }, { t: 5600, a: 'flag', id: 'Y', on: 0 }, { t: 5700, a: 'arrow', d: 'M130 205 C 260 280, 440 260, 505 160', c: '#7ddc95' },
        { t: 6200, a: 'move', id: 'Y', x: 510, y: 150 }, { t: 6400, a: 'zone', x: 380, y: 150, rx: 175, ry: 110 }, { t: 7000, a: 'tag', x: 520, y: 105, text: 'sees the whole room', c: '#1b7a3d' },
        { t: 7300, a: 'cap', text: 'From the side you see every student, and the sight lines to the lead stay clear.' }, { t: 10200, a: 'cap', text: 'See the whole room, not just one student.' }] },
    'Assisting safely during class': { style: 'plan', alt: 'Floor plan: an assistant gives quick help without stopping the class', dots: CLASS_DOTS(),
      setup: [{ t: 0, a: 'cap', text: 'The drill is running. One student has dropped their guard.' }, { t: 900, a: 'flag', id: 'e', on: 1 }, { t: 1000, a: 'tag', x: 300, y: 115, text: 'guard down', c: '#d33', ms: 2400 },
        { t: 3000, a: 'arrow', d: 'M560 235 C 500 200, 420 170, 345 155' }, { t: 3300, a: 'move', id: 'Y', x: 340, y: 150 }, { t: 3600, a: 'cap', text: 'Quiet, brief help. One line, then step away.' }, { t: 4400, a: 'tag', x: 340, y: 112, text: '"Hands up, nice!"', ms: 2000 }, { t: 5200, a: 'flag', id: 'e', on: 0 },
        { t: 6400, a: 'move', id: 'Y', x: 570, y: 245 }, { t: 6800, a: 'cap', text: 'No stopping the class, no calling out mistakes in front of everyone.' }, { t: 9600, a: 'cap', text: 'Help quietly. Keep the class flowing.' }] },
    'Behaviour, focus and class control': { style: 'plan', alt: 'Floor plan: an assistant redirects a wandering student early', dots: CLASS_DOTS(),
      setup: [{ t: 0, a: 'cap', text: 'Behaviour problems start small.' }, { t: 800, a: 'move', id: 'c', x: 235, y: 245 }, { t: 1000, a: 'flag', id: 'c', on: 1 }, { t: 1100, a: 'tag', x: 250, y: 205, text: 'wandering off', c: '#d33', ms: 2400 },
        { t: 2800, a: 'cap', text: 'Deal with it early, with calm and neutral words.' }, { t: 3200, a: 'move', id: 'Y', x: 290, y: 255 }, { t: 4300, a: 'tag', x: 420, y: 272, text: '"Back to your spot, thanks."', ms: 2200 },
        { t: 5200, a: 'move', id: 'c', x: 200, y: 210 }, { t: 5200, a: 'flag', id: 'c', on: 0 }, { t: 6400, a: 'move', id: 'Y', x: 570, y: 245 }, { t: 6600, a: 'cap', text: 'Redirect, don’t confront. Back the lead’s decisions.' },
        { t: 9400, a: 'cap', text: 'Early redirection prevents escalation.' }] },

    /* Module 3: whiteboard sketch */
    'Our responsibility to children': { style: 'sketch', alt: 'Sketch: staff around a child',
      setup: [{ t: 0, a: 'cap', text: 'Child safety is a shared, active responsibility.' }, { t: 200, a: 'fig', x: 320, kid: 1 }, { t: 900, a: 'fig', x: 190, adult: 1, label: 'Staff' }, { t: 1300, a: 'fig', x: 450, adult: 1, label: 'Staff' },
        { t: 2400, a: 'write', x: 320, y: 46, text: 'Children rely on adults to:', anchor: 'middle' }, { t: 3400, a: 'write', x: 320, y: 78, text: 'recognise risk · set boundaries · step in early', anchor: 'middle', cls: 'grn' },
        { t: 4600, a: 'cap', text: 'That trust applies to every staff member, whatever their role, experience or seniority.' }, { t: 6400, a: 'line', d: 'M212 140 Q 260 115 300 158', cls: 'grn' }, { t: 6700, a: 'line', d: 'M428 140 Q 380 115 340 158', cls: 'grn' },
        { t: 8600, a: 'cap', text: 'If something feels off, escalate early. Silence creates risk.' }] },
    'Appropriate and inappropriate behaviour': { style: 'sketch', alt: 'Sketch: appropriate and inappropriate behaviour side by side',
      setup: [{ t: 0, a: 'cap', text: 'Professional behaviour is not judged by intention.' }, { t: 300, a: 'line', d: 'M320 40 L320 145' },
        { t: 800, a: 'write', x: 50, y: 64, text: '✓ calm and respectful', cls: 'grn' }, { t: 1500, a: 'write', x: 360, y: 64, text: '✗ yelling or sarcasm', cls: 'red' },
        { t: 2200, a: 'write', x: 50, y: 98, text: '✓ observable by others', cls: 'grn' }, { t: 2900, a: 'write', x: 360, y: 98, text: '✗ out of sight', cls: 'red' },
        { t: 3600, a: 'write', x: 50, y: 132, text: '✓ the same for everyone', cls: 'grn' }, { t: 4300, a: 'write', x: 360, y: 132, text: '✗ favourites', cls: 'red' },
        { t: 5000, a: 'cap', text: 'What feels casual to an adult can feel confusing or unsafe to a child.' }, { t: 7000, a: 'write', x: 320, y: 196, text: 'Could you explain it to a parent?', anchor: 'middle', size: 25 },
        { t: 7400, a: 'cap', text: 'The simple test: would you be comfortable explaining it to a parent, management or another staff member?' }, { t: 10600, a: 'cap', text: 'Professional always beats familiar.' }] },
    'Physical contact and boundaries': { style: 'sketch', alt: 'Sketch: the four rules for physical contact',
      setup: [{ t: 0, a: 'cap', text: 'Physical contact with a child must always be...' }, { t: 900, a: 'write', x: 170, y: 66, text: 'Appropriate', anchor: 'middle', size: 30, cls: 'grn' }, { t: 1900, a: 'write', x: 470, y: 66, text: 'Necessary', anchor: 'middle', size: 30, cls: 'grn' },
        { t: 2900, a: 'write', x: 170, y: 124, text: 'Instructional', anchor: 'middle', size: 30, cls: 'grn' }, { t: 3900, a: 'write', x: 470, y: 124, text: 'Observable', anchor: 'middle', size: 30, cls: 'grn' },
        { t: 5000, a: 'cap', text: 'Correct verbally first. Demonstrate instead of adjusting bodies. Keep it brief.' }, { t: 7400, a: 'line', d: 'M120 160 L520 160', cls: 'red' },
        { t: 7800, a: 'write', x: 320, y: 204, text: 'If it can’t be seen, it shouldn’t happen.', anchor: 'middle', size: 26, cls: 'red' }, { t: 8200, a: 'cap', text: 'Visibility protects the child, the staff member and the academy.' }] },
    'Supervision and visibility': { style: 'sketch', alt: 'Sketch: an instructor watching the whole group',
      setup: [{ t: 0, a: 'cap', text: 'Supervision is active, not passive.' }, { t: 200, a: 'fig', x: 110, kid: 1 }, { t: 500, a: 'fig', x: 200, kid: 1 }, { t: 800, a: 'fig', x: 290, kid: 1 }, { t: 1100, a: 'fig', x: 380, kid: 1 },
        { t: 1600, a: 'fig', x: 540, adult: 1, label: 'You' }, { t: 2800, a: 'line', d: 'M515 118 Q 330 70 95 130', cls: 'grn' }, { t: 3000, a: 'cap', text: 'Watch the whole group, not just one student.' },
        { t: 5400, a: 'cap', text: 'Stand where you can see clearly. Never turn your back on an active group.' }, { t: 7600, a: 'write', x: 320, y: 46, text: 'See it early. Act calmly.', anchor: 'middle', size: 28, cls: 'grn' },
        { t: 8000, a: 'cap', text: 'Stepping in early prevents injuries, upset and escalation.' }] },
    'Reporting, escalation and speaking up': { style: 'sketch', alt: 'Sketch: passing a concern to management',
      setup: [{ t: 0, a: 'cap', text: 'You are not expected to investigate concerns. You are expected to escalate them.' }, { t: 300, a: 'fig', x: 150, adult: 1, label: 'You' }, { t: 1300, a: 'fig', x: 490, adult: 1, label: 'Management' },
        { t: 2600, a: 'write', x: 320, y: 46, text: '"Something didn’t feel right..."', anchor: 'middle' }, { t: 3600, a: 'line', d: 'M195 160 L445 160 M431 148 L447 160 L431 172', cls: 'grn' },
        { t: 4200, a: 'cap', text: 'Boundary issues, unsafe interactions, anything that makes you uncomfortable or unsure.' }, { t: 7000, a: 'write', x: 320, y: 84, text: 'Escalation is not accusation. It is protection.', anchor: 'middle', size: 22, cls: 'grn' },
        { t: 7400, a: 'cap', text: 'Never promise to keep a secret, and never wait to see what happens.' }, { t: 10200, a: 'cap', text: 'Escalate early. Let leadership decide the next steps.' }] },

    /* Module 4: flat characters */
    'Creating a safe training environment': { style: 'flat', actors: [{ id: 'you', kind: 'you', x: 320, y: 130, label: 'You' }],
      setup: [{ t: 0, a: 'cap', text: 'Before the first student steps on the mat...' }, { t: 600, a: 'move', id: 'you', x: 150 }, { t: 1600, a: 'emote', id: 'you', text: '🔍' }, { t: 2200, a: 'say', id: 'you', text: 'Mats dry, no gaps.', ms: 1800 },
        { t: 3600, a: 'move', id: 'you', x: 470 }, { t: 4600, a: 'emote', id: 'you', text: '⚠️' }, { t: 4800, a: 'say', id: 'you', text: 'Bag in the walkway. Moved.', ms: 1900 }, { t: 6200, a: 'emote', id: 'you', text: '✅' }, { t: 6300, a: 'mood', id: 'you', m: 'happy' },
        { t: 7000, a: 'cap', text: 'Scan the mats, space, equipment, students and room. Every shift, all class long.' }, { t: 9800, a: 'cap', text: 'If you notice a hazard, fix it or escalate it immediately.' }] },
    'Injury prevention and awareness': { style: 'flat', actors: CAST(),
      setup: [{ t: 0, a: 'cap', text: 'End of class. The students are getting tired.' }, { t: 600, a: 'wiggle', id: 'k1', on: 1 }, { t: 700, a: 'wiggle', id: 'k3', on: 1 }, { t: 1200, a: 'emote', id: 'k1', text: '😮‍💨' }, { t: 1500, a: 'mood', id: 'k1', m: 'sad' },
        { t: 2200, a: 'cap', text: 'Tired kids rarely say so. Their technique gets messy and reckless.' }, { t: 3200, a: 'punch', id: 'k3' }, { t: 4300, a: 'say', id: 'you', text: 'Slow and controlled, everyone!', ms: 2000 },
        { t: 5100, a: 'wiggle', id: 'k1', on: 0 }, { t: 5100, a: 'wiggle', id: 'k3', on: 0 }, { t: 5400, a: 'mood', id: 'k1', m: 'happy' }, { t: 6400, a: 'cap', text: 'Scale the intensity down. Control beats speed, every time.' },
        { t: 9000, a: 'cap', text: 'AMA never pushes a student through pain.' }] },
    'Responding to injuries and incidents': { style: 'flat', actors: CAST(),
      setup: [{ t: 0, a: 'cap', text: 'A student gets hurt during a drill.' }, { t: 700, a: 'move', id: 'k2', x: 330, y: 200, ms: 400 }, { t: 900, a: 'emote', id: 'k2', text: '🤕' }, { t: 1100, a: 'mood', id: 'k2', m: 'sad' },
        { t: 2200, a: 'say', id: 'lead', text: 'Everyone, pause!', ms: 1600 }, { t: 2400, a: 'cap', text: 'Pause the activity and make space.' }, { t: 3800, a: 'move', id: 'you', x: 448, y: 150 },
        { t: 4800, a: 'say', id: 'you', text: 'I’m here. Where does it hurt?', ms: 2000 }, { t: 5000, a: 'cap', text: 'Check in calmly. Don’t diagnose, and don’t rush them back in.' },
        { t: 7200, a: 'say', id: 'lead', text: 'Thanks, I’ve got it from here.', ms: 2000 }, { t: 7400, a: 'cap', text: 'Tell the lead straight away, then follow procedure.' }, { t: 10000, a: 'cap', text: 'Slow down. Protect. Escalate.' }] },
    'Emergency situations': { style: 'flat', actors: CAST(),
      setup: [{ t: 0, a: 'cap', text: 'Emergencies are rare. When they happen, calm staff keep everyone safe.' }, { t: 700, a: 'emote', id: 'lead', text: '🚨' }, { t: 900, a: 'wiggle', id: 'k0', on: 1 }, { t: 1000, a: 'wiggle', id: 'k4', on: 1 }, { t: 1000, a: 'mood', id: 'k4', m: 'o' },
        { t: 2200, a: 'say', id: 'lead', text: 'Everyone to me, calmly.', ms: 2000 }, { t: 3000, a: 'wiggle', id: 'k0', on: 0 }, { t: 3000, a: 'wiggle', id: 'k4', on: 0 }, { t: 3200, a: 'move', id: 'k4', x: 400 }, { t: 3200, a: 'move', id: 'k3', x: 330 }, { t: 3300, a: 'move', id: 'k2', x: 270 },
        { t: 4600, a: 'say', id: 'you', text: 'Walking feet, follow me.', ms: 1800 }, { t: 4800, a: 'move', id: 'you', x: 480 }, { t: 5000, a: 'mood', id: 'k4', m: 'happy' },
        { t: 6400, a: 'cap', text: 'Follow senior staff, keep every group supervised, and never give conflicting instructions.' }, { t: 9600, a: 'cap', text: 'Kids mirror staff energy. Calm leadership prevents chaos.' }] },
    'Reporting and documentation': { style: 'flat', actors: CAST(),
      setup: [{ t: 0, a: 'cap', text: 'A small slip on the back mat. Nobody is badly hurt.' }, { t: 600, a: 'move', id: 'k3', x: 400, y: 200, ms: 400 }, { t: 800, a: 'emote', id: 'k3', text: '💫' }, { t: 1000, a: 'mood', id: 'k3', m: 'sad' },
        { t: 2400, a: 'mood', id: 'k3', m: 'happy' }, { t: 2600, a: 'say', id: 'k3', text: 'I’m okay now.', ms: 1600 }, { t: 3800, a: 'emote', id: 'you', text: '📝' },
        { t: 4000, a: 'cap', text: 'Write it down anyway: what happened, when, who was there, what was done.' }, { t: 5200, a: 'say', id: 'you', text: 'Slipped in drill. Stopped training.', ms: 2400 },
        { t: 7600, a: 'cap', text: 'Small incidents reveal patterns, like one slippery mat.' }, { t: 9800, a: 'cap', text: 'Write what happened, not what you think happened.' }] },
    'Common injuries and what to do': { style: 'flat', actors: CAST(),
      setup: [{ t: 0, a: 'cap', text: 'Knocks, bumps, nosebleeds, sprains, a winded student...' }, { t: 600, a: 'emote', id: 'k1', text: '🤕' }, { t: 700, a: 'mood', id: 'k1', m: 'sad' }, { t: 1400, a: 'emote', id: 'k3', text: '😮‍💨' },
        { t: 2600, a: 'cap', text: 'Recognise it, then respond calmly and protect the student.' }, { t: 3000, a: 'move', id: 'you', x: 450, y: 150 }, { t: 4000, a: 'say', id: 'you', text: 'Sit with me, I’ve got you.', ms: 2000 },
        { t: 6000, a: 'cap', text: 'Escalate to the lead every time. No diagnosing.' }, { t: 6400, a: 'say', id: 'lead', text: 'Thanks, I’ll take a look.', ms: 2000 }, { t: 9000, a: 'cap', text: 'When unsure: stop, protect, escalate.' }] },

    /* Module 5: conversation */
    'Why communication matters at AMA': { style: 'chat', who: 'Parent · at pick-up',
      setup: [{ t: 0, a: 'cap', text: 'One sentence can shape what a parent expects.' }, { t: 300, a: 'typing' }, { t: 1200, a: 'msg', from: 'parent', text: 'Is she ready for her next belt yet?' }, { t: 2300, a: 'msg', from: 'bad', text: 'Definitely! She’ll get it next week.' },
        { t: 3100, a: 'msg', from: 'note', text: '✗ a well-meaning promise just became an expectation' }, { t: 3400, a: 'cap', text: 'Many complaints begin with a careless comment or a well-meaning promise.' },
        { t: 6000, a: 'msg', from: 'you', text: 'She’s working really hard. The head instructor can go through her progress with you.' }, { t: 7100, a: 'msg', from: 'note', text: '✓ clear · calm · within your role' }, { t: 7400, a: 'cap', text: 'Speak clearly, calmly and with purpose.' }] },
    'Communication on the floor': { style: 'chat', who: 'On the floor · during a drill',
      setup: [{ t: 0, a: 'cap', text: 'On the floor, your words should back up the lead.' }, { t: 300, a: 'msg', from: 'parent', text: 'LEAD: Ten front kicks, guard up!' }, { t: 1500, a: 'msg', from: 'bad', text: 'Actually, do side kicks instead!' },
        { t: 2300, a: 'msg', from: 'note', text: '✗ conflicting instruction' }, { t: 3600, a: 'msg', from: 'you', text: 'Guard up, nice and tall!' }, { t: 4400, a: 'msg', from: 'note', text: '✓ same message as the lead' },
        { t: 4800, a: 'cap', text: 'Calm voice, simple words, the same instruction the lead gave.' }, { t: 7600, a: 'cap', text: 'Children respond to tone more than words. Say less. Say it clearly.' }] },
    'Speaking with parents': { style: 'chat', who: 'Parent · after class',
      setup: [{ t: 0, a: 'cap', text: 'Parents are partners who trust us with their children.' }, { t: 300, a: 'typing' }, { t: 1200, a: 'msg', from: 'parent', text: 'When will he get his next belt?' }, { t: 2200, a: 'typing' },
        { t: 3000, a: 'msg', from: 'you', text: 'That’s a great question. Let me pass that on to the head instructor.' }, { t: 4000, a: 'msg', from: 'note', text: '✓ polite · brief · no promises' },
        { t: 4400, a: 'cap', text: 'Polite, brief and factual. No opinions, guarantees or talk about other students.' }, { t: 7600, a: 'cap', text: 'When you’re unsure, that’s your safe default. Answer within your role.' }] },
    'Handling questions, concerns and complaints': { style: 'chat', who: 'Parent · in the viewing area',
      setup: [{ t: 0, a: 'typing' }, { t: 800, a: 'msg', from: 'parent', text: 'Class looked really chaotic today.' }, { t: 1900, a: 'msg', from: 'parent', text: 'Is anyone actually watching the kids?' },
        { t: 2800, a: 'cap', text: 'Listen without interrupting, and don’t get defensive.' }, { t: 4200, a: 'msg', from: 'you', text: 'I understand your concern. Thank you for letting us know.' }, { t: 5400, a: 'msg', from: 'you', text: 'I’ll pass this on to the right person.' },
        { t: 6300, a: 'msg', from: 'note', text: '✓ listened · acknowledged · escalated' }, { t: 6600, a: 'cap', text: 'Acknowledge it without agreeing or arguing, then escalate.' }, { t: 9400, a: 'cap', text: 'Listen first. Escalate calmly.' }] },
    'What not to say or do': { style: 'chat', who: 'Parent · at the door',
      setup: [{ t: 0, a: 'typing' }, { t: 800, a: 'msg', from: 'parent', text: 'Will he pass his grading?' }, { t: 1700, a: 'msg', from: 'bad', text: 'Easy, he’s a lock!' }, { t: 2400, a: 'msg', from: 'note', text: '✗ a promise' },
        { t: 3200, a: 'msg', from: 'bad', text: 'Between us, the other instructor is too strict.' }, { t: 3900, a: 'msg', from: 'note', text: '✗ an opinion on staff' }, { t: 4300, a: 'cap', text: 'Parents remember what was promised, who said it and when.' },
        { t: 6200, a: 'msg', from: 'you', text: 'The head instructor decides gradings. I’ll ask them to chat with you.' }, { t: 7200, a: 'msg', from: 'note', text: '✓ no expectation created' }, { t: 7500, a: 'cap', text: 'If it creates an expectation, don’t say it.' }] },

    /* Module 6: comic strip */
    'Professional conduct at AMA': { style: 'comic',
      panels: [{ say: 'A PARENT IS LOUD. KIDS ARE WATCHING.', people: P2('parent', 'you') }, { say: 'STAY CALM. SPEAK RESPECTFULLY.', big: '😌', people: [] }, { say: 'YOU JUST SET THE STANDARD.', people: P2('lead', 'you') }],
      setup: [{ t: 0, a: 'cap', text: 'Professionalism shows most when things aren’t going smoothly.' }, { t: 3400, a: 'show', i: 1 }, { t: 3600, a: 'cap', text: 'Calm responses and respectful language, even when you’re frustrated.' },
        { t: 7000, a: 'show', i: 2 }, { t: 7200, a: 'cap', text: 'How you behave sets the standard for everyone around you.' }] },
    'Reliability, punctuality and preparedness': { style: 'comic',
      panels: [{ say: 'CLASS STARTS AT 4:00.', big: '🕓', people: [] }, { say: 'YOU: IN UNIFORM BY 3:45.', people: [{ kind: 'you', x: 0, y: 0 }] }, { say: 'SOMETHING CAME UP? TELL US EARLY.', big: '📱', people: [] }],
      setup: [{ t: 0, a: 'cap', text: 'Being reliable starts before class.' }, { t: 3200, a: 'show', i: 1 }, { t: 3400, a: 'cap', text: 'On time, in uniform, mentally present, and knowing your role for the shift.' },
        { t: 7000, a: 'show', i: 2 }, { t: 7200, a: 'cap', text: 'If something comes up, let us know early. Reliability is respect for the team.' }] },
    'Boundaries and representing AMA': { style: 'comic',
      panels: [{ say: 'PARENT: "YOU’RE FAMILY NOW!"', people: P2('parent', 'you') }, { say: 'WARM, AND STILL PROFESSIONAL.', people: P2('parent', 'you') }, { say: 'ON DUTY, YOU REPRESENT AMA.', big: '🥋', people: [] }],
      setup: [{ t: 0, a: 'cap', text: 'Friendly is good. Overfamiliar blurs the line.' }, { t: 3200, a: 'show', i: 1 }, { t: 3400, a: 'cap', text: 'Keep professional distance with students and parents, not friendship.' },
        { t: 7000, a: 'show', i: 2 }, { t: 7200, a: 'cap', text: 'Your words, actions and boundaries all represent AMA.' }] },
    'Following policies and procedures': { style: 'comic',
      panels: [{ say: '"THIS WORKED AT MY OLD SCHOOL..."', people: [{ kind: 'you', x: 0, y: 0 }] }, { say: 'AMA PROCEDURE: AS WRITTEN. ASK IF UNSURE.', big: '📋', people: [] }, { say: 'SYSTEMS PROTECT PEOPLE.', people: P2('lead', 'you') }],
      setup: [{ t: 0, a: 'cap', text: 'Policies don’t bend to personal preference, or "just this once".' }, { t: 3200, a: 'show', i: 1 }, { t: 3400, a: 'cap', text: 'Follow them as written, apply them consistently, and ask if you’re unsure.' },
        { t: 7000, a: 'show', i: 2 }, { t: 7200, a: 'cap', text: 'They exist for safety, consistency, fairness and legal protection.' }] },
    'Feedback, accountability and improvement': { style: 'comic',
      panels: [{ say: 'LEAD: "WATCH YOUR SPACING."', people: P2('lead', 'you') }, { say: 'LISTEN. ASK. APPLY.', big: '👂', people: [] }, { say: 'NEXT CLASS: NAILED IT.', people: P2('lead', 'you') }],
      setup: [{ t: 0, a: 'cap', text: 'Feedback is a normal part of working at AMA.' }, { t: 3200, a: 'show', i: 1 }, { t: 3400, a: 'cap', text: 'Listen without getting defensive, ask questions, then apply it.' },
        { t: 7000, a: 'show', i: 2 }, { t: 7200, a: 'cap', text: 'Feedback is information, not judgement.' }] },

    /* Module 7: comic strip */
    'What "floor ready" means': { style: 'comic',
      panels: [{ say: 'ONBOARDING: COMPLETE!', big: '🏅', people: [] }, { say: 'FLOOR READY: ASSIST, SUPERVISED.', people: P2('lead', 'you') }, { say: 'NOT TEACHING OR LEADING ALONE. YET.', people: [{ kind: 'you', x: 0, y: 0 }] }],
      setup: [{ t: 0, a: 'cap', text: 'You’re nearly there.' }, { t: 3000, a: 'show', i: 1 }, { t: 3200, a: 'cap', text: 'Floor ready means you assist safely and professionally, under supervision.' },
        { t: 7000, a: 'show', i: 2 }, { t: 7200, a: 'cap', text: 'Readiness is about reliability, not authority.' }] },
    'What you’re approved to do': { style: 'comic',
      panels: [{ say: 'ASSIST THE LEAD.', people: P2('lead', 'you') }, { say: 'SUPPORT STUDENTS IN DRILLS.', people: [{ kind: 'you', x: -40, y: 0 }, { kind: 'kid', x: 40, y: 18, belt: 'yellow' }] }, { say: 'KEEP EVERYONE SAFE.', big: '👀', people: [] }],
      setup: [{ t: 0, a: 'cap', text: 'Once floor ready, you can assist lead instructors...' }, { t: 3200, a: 'show', i: 1 }, { t: 3400, a: 'cap', text: '...support students, reinforce instructions and help with transitions...' },
        { t: 7000, a: 'show', i: 2 }, { t: 7200, a: 'cap', text: '...and keep up safety and awareness. Do it well.' }] },
    'What you’re not approved to do (yet)': { style: 'comic',
      panels: [{ say: '✗ TEACHING ON YOUR OWN', people: [{ kind: 'you', x: 0, y: 0 }] }, { say: '✗ PROMISING BELTS OR RESULTS', people: P2('parent', 'you') }, { say: 'THOSE NEED EXPERIENCE FIRST.', people: P2('lead', 'you') }],
      setup: [{ t: 0, a: 'cap', text: 'Some things are not part of your role yet.' }, { t: 3200, a: 'show', i: 1 }, { t: 3400, a: 'cap', text: 'No solo teaching, solo discipline, parent complaints alone, curriculum changes or promises.' },
        { t: 7400, a: 'show', i: 2 }, { t: 7600, a: 'cap', text: 'Boundaries protect everyone, including you.' }] },
    'Supervision, feedback and progression': { style: 'comic',
      panels: [{ say: 'SUPERVISED ON THE FLOOR.', people: P2('lead', 'you') }, { say: 'FEEDBACK. APPLY IT. REPEAT.', big: '🔁', people: [] }, { say: 'PROGRESSION IS EARNED.', big: '📈', people: [] }],
      setup: [{ t: 0, a: 'cap', text: 'Floor ready isn’t permanent or automatic.' }, { t: 3200, a: 'show', i: 1 }, { t: 3400, a: 'cap', text: 'Expect ongoing supervision and regular feedback.' },
        { t: 7000, a: 'show', i: 2 }, { t: 7200, a: 'cap', text: 'Progress comes from performance, attitude and reliability, not time served.' }] },
    'What happens next': { style: 'comic',
      panels: [{ say: 'MORE SUPERVISED FLOOR WORK.', people: [{ kind: 'you', x: -40, y: 0 }, { kind: 'kid', x: 40, y: 18, belt: 'orange' }] }, { say: 'TRAINING AND MENTORING.', big: '🥋', people: [] }, { say: 'DO YOUR ROLE REALLY WELL.', people: P2('lead', 'you') }],
      setup: [{ t: 0, a: 'cap', text: 'What comes after onboarding?' }, { t: 3200, a: 'show', i: 1 }, { t: 3400, a: 'cap', text: 'More training, mentoring and, for some, the Instructor Pathway. Everyone moves at their own pace.' },
        { t: 7400, a: 'show', i: 2 }, { t: 7600, a: 'cap', text: 'Do the role you have exceptionally well.' }] }
  };

  var NAMES = { flat: 'Scenario', plan: 'Floor plan', sketch: 'Scenario', chat: 'Conversation', comic: 'Comic' };
  window.AMA_ONB_SCENES = {
    has: function (q) { return !!SCENES[norm(q)]; },
    hasIntro: function (t) { return !!INTRO[norm(t)]; },
    mount: function (box, q, opt) {
      var intro = !!(opt && opt.intro), sc = (intro ? INTRO : SCENES)[norm(q)]; if (!sc) return null; var style = sc.style || 'flat';
      var wrap = document.createElement('div'); wrap.className = 'sc-box'; box.appendChild(wrap);
      var stage = document.createElement('div'); wrap.appendChild(stage);
      var tag = document.createElement('div'); tag.className = 'sc-tag'; tag.textContent = intro ? '▶ Watch' : NAMES[style]; wrap.appendChild(tag);
      var cap = document.createElement('div'); cap.className = 'sc-cap'; wrap.appendChild(cap);
      var ctl = document.createElement('div'); ctl.className = 'sc-ctl'; ctl.innerHTML = '<button data-v>🔇 Voice</button><button data-r>↺ Replay</button>'; wrap.appendChild(ctl);
      if (style === 'plan') { cap.style.position = 'static'; cap.style.background = '#0f5a2f'; cap.style.minHeight = '40px'; }
      if (style === 'chat' || style === 'comic') { ctl.style.top = 'auto'; ctl.style.bottom = '8px'; tag.style.display = 'none'; cap.style.background = 'rgba(0,0,0,.78)'; cap.style.paddingRight = '170px'; }
      var voiceOn = false, stop = null;
      var vb = ctl.querySelector('[data-v]'); vb.onclick = function () { voiceOn = !voiceOn; vb.textContent = voiceOn ? '🔊 Voice' : '🔇 Voice'; if (!voiceOn) try { speechSynthesis.cancel(); } catch (e) {} };
      var voice = function () { return voiceOn; };
      var go = function (which) {
        if (stop) stop(); cap.textContent = '';
        var steps = which === 'good' ? sc.good : sc.setup;
        if (style === 'flat') { var st = draw(stage, sc); if (which === 'good') steps = sc.setup.filter(function (s) { return s.a === 'move' || s.a === 'mood'; }).map(function (s) { return Object.assign({}, s, { t: 0, ms: 1 }); }).concat(sc.good.map(function (s) { return Object.assign({}, s, { t: s.t + 150 }); })); stop = play(st, steps, cap, voice); }
        if (style === 'plan') { var sp = drawPlan(stage, sc); if (which === 'good') steps = sc.setup.filter(function (s) { return s.a === 'move' || s.a === 'flag' || s.a === 'zone'; }).map(function (s) { return Object.assign({}, s, { t: 0 }); }).concat(sc.good.map(function (s) { return Object.assign({}, s, { t: s.t + 1100 }); })); stop = playPlan(sp, steps, cap, voice); }
        if (style === 'sketch') { stop = playSketch(drawSketch(stage, sc), steps, cap, voice); }
        if (style === 'chat') { stop = playChat(drawChat(stage, sc), steps, cap, voice); }
        if (style === 'comic') { var sm = drawComic(stage, sc); if (which === 'good') sm.panels.forEach(function (p, i) { if (i < 2) p.classList.remove('hide'); }); if (intro) sm.panels.forEach(function (p, i) { if (i) p.classList.add('hide'); }); stop = playComic(sm, steps, cap, voice); }
      };
      ctl.querySelector('[data-r]').onclick = function () { go(api.state); };
      var api = { state: 'setup', play: function () { api.state = 'setup'; go('setup'); }, good: function () { api.state = 'good'; tag.textContent = 'What good looks like'; tag.style.background = '#1b7a3d'; go('good'); } };
      var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); api.play(); } }, { threshold: 0.4 }) : null;
      if (io) io.observe(wrap); else api.play();
      return api;
    }
  };
  function norm(q) { return String(q || '').replace(/'/g, '’'); }
})();
