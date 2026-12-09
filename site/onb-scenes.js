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

  /* ---------- the scenes ---------- */
  var line = function (n, x0, gap, y, belts) { var a = []; for (var i = 0; i < n; i++) a.push({ id: 'k' + i, kind: 'kid', x: x0 + i * gap, y: y, belt: belts[i % belts.length], skin: ['#f1c9a5', '#c68e64', '#e7b58b', '#8d5a3b'][i % 4], hair: ['#3b2a20', '#111', '#a0522d', '#d9b36b'][i % 4] }); return a; };
  var KIDS = line(5, 150, 85, 175, ['white', 'yellow', 'orange', 'yellow', 'white']);
  var SCENES = {
    'Students become distracted during drills.': {
      alt: 'A class doing a punching drill while two students start chatting',
      actors: [{ id: 'lead', kind: 'lead', x: 70, y: 120, label: 'Lead' }, { id: 'you', kind: 'you', x: 590, y: 140, label: 'You' }].concat(KIDS),
      setup: [
        { t: 0, a: 'cap', text: 'Punching drill. The lead is counting the class through it.' },
        { t: 300, a: 'say', id: 'lead', text: 'Jab! Cross! Kihap!', ms: 1800 }, { t: 500, a: 'punch', id: 'k0' }, { t: 500, a: 'punch', id: 'k2' }, { t: 500, a: 'punch', id: 'k4' },
        { t: 2200, a: 'cap', text: 'Two students at the end of the line stop and start chatting.' },
        { t: 2400, a: 'wiggle', id: 'k3', on: 1 }, { t: 2400, a: 'mood', id: 'k3', m: 'happy' }, { t: 2600, a: 'say', id: 'k3', text: 'Did you see my new shoes?', ms: 2000 }, { t: 2800, a: 'mood', id: 'k4', m: 'happy' },
        { t: 3600, a: 'emote', id: 'k2', text: '👀' }, { t: 4200, a: 'cap', text: 'You are the assistant. What would you do?' }],
      good: [
        { t: 0, a: 'cap', text: 'You move closer, calmly, without stopping the class.' }, { t: 200, a: 'move', id: 'you', x: 520, ms: 1100 },
        { t: 1400, a: 'say', id: 'you', text: 'Eyes on the lead, guard up!', ms: 1800 }, { t: 1700, a: 'wiggle', id: 'k3', on: 0 }, { t: 1800, a: 'mood', id: 'k3', m: 'flat' }, { t: 1800, a: 'mood', id: 'k4', m: 'flat' },
        { t: 2600, a: 'say', id: 'lead', text: 'Jab! Cross! Kihap!', ms: 1600 }, { t: 2800, a: 'punch', id: 'k3' }, { t: 2800, a: 'punch', id: 'k4' }, { t: 2800, a: 'punch', id: 'k1' },
        { t: 3200, a: 'emote', id: 'you', text: '👍' }, { t: 3400, a: 'cap', text: 'Focus is back and the drill never stopped. Move closer, redirect quietly, reinforce focus.' }]
    },
    'One student is falling behind.': {
      alt: 'A student struggling with a combination while the class carries on',
      actors: [{ id: 'lead', kind: 'lead', x: 70, y: 120, label: 'Lead' }, { id: 'you', kind: 'you', x: 590, y: 140, label: 'You' }].concat(KIDS),
      setup: [
        { t: 0, a: 'cap', text: 'The class is learning a new kick combination.' }, { t: 300, a: 'say', id: 'lead', text: 'Front kick, then turning kick!', ms: 1900 },
        { t: 2100, a: 'cap', text: 'One student keeps getting the order wrong and looks frustrated.' }, { t: 2300, a: 'mood', id: 'k1', m: 'sad' }, { t: 2500, a: 'emote', id: 'k1', text: '😣' },
        { t: 3600, a: 'cap', text: 'What would you do?' }],
      good: [
        { t: 0, a: 'cap', text: 'You step in beside them for a few seconds while the class keeps going.' }, { t: 200, a: 'move', id: 'you', x: 260, y: 150, ms: 1300 },
        { t: 1600, a: 'say', id: 'you', text: 'Front first, then turn. Watch me.', ms: 1900 }, { t: 2200, a: 'punch', id: 'you' },
        { t: 3000, a: 'mood', id: 'k1', m: 'happy' }, { t: 3100, a: 'emote', id: 'k1', text: '⭐' }, { t: 3300, a: 'move', id: 'you', x: 590, y: 140, ms: 1300 },
        { t: 3600, a: 'cap', text: 'Brief support, no stopping the flow. They rejoin the class straight away.' }]
    },
    'The class energy is escalating.': {
      alt: 'Students getting overexcited and loud during a game',
      actors: [{ id: 'lead', kind: 'lead', x: 70, y: 120, label: 'Lead' }, { id: 'you', kind: 'you', x: 590, y: 140, label: 'You' }].concat(KIDS),
      setup: [
        { t: 0, a: 'cap', text: 'A fast game near the end of class.' }, { t: 400, a: 'wiggle', id: 'k0', on: 1 }, { t: 500, a: 'wiggle', id: 'k2', on: 1 }, { t: 600, a: 'wiggle', id: 'k4', on: 1 },
        { t: 900, a: 'say', id: 'k2', text: 'Faster! Faster!', ms: 1500 }, { t: 1600, a: 'emote', id: 'k0', text: '💥' }, { t: 1900, a: 'say', id: 'k4', text: 'WOOOO!', ms: 1300 },
        { t: 2400, a: 'cap', text: 'The energy keeps climbing and students are getting careless.' }, { t: 3600, a: 'cap', text: 'What would you do?' }],
      good: [
        { t: 0, a: 'cap', text: 'Support the lead to bring intensity down and add structure.' }, { t: 300, a: 'say', id: 'lead', text: 'Freeze! Horse stance!', ms: 1800 },
        { t: 900, a: 'wiggle', id: 'k0', on: 0 }, { t: 900, a: 'wiggle', id: 'k2', on: 0 }, { t: 900, a: 'wiggle', id: 'k4', on: 0 }, { t: 1100, a: 'move', id: 'you', x: 500, ms: 1000 },
        { t: 2200, a: 'say', id: 'you', text: 'Strong and still. Nice!', ms: 1700 }, { t: 2600, a: 'mood', id: 'k2', m: 'happy' },
        { t: 3000, a: 'cap', text: 'When energy rises, reduce intensity and increase structure.' }]
    },
    'A parent asks your opinion on fees or policies.': {
      alt: 'A parent asking an assistant about fees after class',
      actors: [{ id: 'parent', kind: 'parent', x: 230, y: 160, label: 'Parent', shirt: '#b5536b', hair: '#6b3a1e' }, { id: 'you', kind: 'you', x: 420, y: 150, label: 'You' }, { id: 'k0', kind: 'kid', x: 170, y: 185, belt: 'yellow' }],
      setup: [
        { t: 0, a: 'cap', text: 'After class, a parent catches you at the door.' }, { t: 400, a: 'say', id: 'parent', text: 'Are the fees going up next year?', ms: 2200 },
        { t: 2600, a: 'say', id: 'parent', text: 'What do you honestly think?', ms: 1800 }, { t: 3400, a: 'mood', id: 'you', m: 'o' }, { t: 3600, a: 'cap', text: 'What would you do?' }],
      good: [
        { t: 0, a: 'mood', id: 'you', m: 'happy' }, { t: 200, a: 'say', id: 'you', text: 'Great question. I’ll pass it to the office.', ms: 2600 },
        { t: 3000, a: 'mood', id: 'parent', m: 'happy' }, { t: 3100, a: 'emote', id: 'parent', text: '🙂' },
        { t: 3300, a: 'cap', text: 'Fees and policies are for management. Refer it on: calm, clear, professional.' }]
    }
  };
  window.AMA_ONB_SCENES = {
    has: function (q) { return !!SCENES[q]; },
    mount: function (box, q) {
      var sc = SCENES[q]; if (!sc) return null;
      var wrap = document.createElement('div'); wrap.className = 'sc-box'; box.appendChild(wrap);
      var stage = document.createElement('div'); wrap.appendChild(stage);
      var tag = document.createElement('div'); tag.className = 'sc-tag'; tag.textContent = 'Scenario'; wrap.appendChild(tag);
      var cap = document.createElement('div'); cap.className = 'sc-cap'; wrap.appendChild(cap);
      var ctl = document.createElement('div'); ctl.className = 'sc-ctl'; ctl.innerHTML = '<button data-v>🔇 Voice</button><button data-r>↺ Replay</button>'; wrap.appendChild(ctl);
      var voiceOn = false, stop = null, st = null;
      var vb = ctl.querySelector('[data-v]'); vb.onclick = function () { voiceOn = !voiceOn; vb.textContent = voiceOn ? '🔊 Voice' : '🔇 Voice'; if (!voiceOn) try { speechSynthesis.cancel(); } catch (e) {} };
      var run = function (which) { if (stop) stop(); st = draw(stage, sc); cap.textContent = ''; stop = play(st, which === 'good' ? sc.setup.filter(function (s) { return s.a !== 'cap' && s.a !== 'say' && s.a !== 'emote'; }).map(function (s) { return { t: 0, a: s.a, id: s.id, x: s.x, y: s.y, m: s.m, on: s.on }; }).concat(sc.good.map(function (s) { return Object.assign({}, s, { t: s.t + 200 }); })) : sc.setup, cap, function () { return voiceOn; }); };
      ctl.querySelector('[data-r]').onclick = function () { run(api.state); };
      var api = { state: 'setup', play: function () { api.state = 'setup'; run('setup'); }, good: function () { api.state = 'good'; tag.textContent = 'What good looks like'; tag.style.background = '#1b7a3d'; run('good'); } };
      var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); api.play(); } }, { threshold: 0.5 }) : null;
      if (io) io.observe(wrap); else api.play();
      return api;
    }
  };
})();
