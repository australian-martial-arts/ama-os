/* 9 Dec 2026 (Tate): Dojo Quest, the AMA Member Hub game. A stick-figure fighter with endless levels in a world for each
   real belt. Kids play as much as they like; what opens new levels and worlds is real life (counted by amaos-member):
   each class opens the next levels, watching the grading video opens a bonus world, a practice video gives a golden key
   (golden uniform), a new belt opens a new world and its boss. Coins are unlimited (spent in the shop). Real AMA Stars
   from the game are capped by the server. Instructors are cartoon stick figures (no photos), unlocked by level.
   Mounted by /member: DojoQuest.mount(el, { game, kid, api, view, starsLevel }). No chat, no public scores. */
(function () {
  'use strict';
  const BELTS = [['White', '#f4f4f4'], ['Yellow', '#ffd21f'], ['Orange', '#ff8a1f'], ['Green', '#2fb35a'], ['Blue', '#2f7de1'], ['Purple', '#8e5cf7'], ['Brown', '#7a4a22'], ['Red', '#d8302a'], ['Black', '#151515']];
  const LEVELS = [['Rookie', 0], ['Fighter', 20], ['Warrior', 50], ['Champion', 100], ['Hero', 200], ['Legend', 400], ['Grand Master', 750]];
  const MOVEBELT = { kick: 0, jab: 1, power: 2, spin: 3, fly: 4, counter: 3, combo: 6 }; // a special move needs this real belt
  const MOVENAME = { kick: 'Front snap kick', jab: 'Lightning jab', power: 'Power punch', spin: 'Whirlwind kick', fly: 'Flying side kick', counter: 'Iron block counter', combo: 'Dragon combo' };
  const CHARS = [
    { id: 'you', name: 'My fighter', lvl: 0, gi: '#ffffff', band: '#e8433a', spd: 3, pow: 3, def: 3, sp: 'kick' },
    { id: 'lincoln', name: 'Mr Lincoln', lvl: 1, gi: '#2f7de1', band: '#ffffff', spd: 4, pow: 3, def: 3, sp: 'jab', bb: 1 },
    { id: 'gericho', name: 'Mr Gericho', lvl: 2, gi: '#1b1b1b', band: '#ff8a1f', spd: 2, pow: 5, def: 3, sp: 'power', bb: 1 },
    { id: 'georgia', name: 'Miss Georgia', lvl: 2, gi: '#ff5d8f', band: '#ffffff', spd: 5, pow: 2, def: 3, sp: 'spin', bb: 1 },
    { id: 'phu', name: 'Mr Phu', lvl: 3, gi: '#2fb35a', band: '#111111', spd: 3, pow: 3, def: 5, sp: 'counter', bb: 1 },
    { id: 'mark', name: 'Mr Mark', lvl: 4, gi: '#d8302a', band: '#ffc83d', spd: 4, pow: 4, def: 3, sp: 'fly', bb: 1 },
    { id: 'sarah', name: 'Miss Sarah', lvl: 4, gi: '#8e5cf7', band: '#ffffff', spd: 5, pow: 3, def: 4, sp: 'spin', bb: 1 },
    { id: 'hakan', name: 'Master Hakan', lvl: 5, gi: '#151515', band: '#ffc83d', spd: 4, pow: 5, def: 4, sp: 'combo', bb: 2 },
    { id: 'ridvan', name: 'Grand Master Ridvan', lvl: 6, gi: '#ffffff', band: '#ffc83d', spd: 5, pow: 5, def: 5, sp: 'fly', bb: 3, beard: 1 }];
  const NAMES = ['Kai', 'Mia', 'Leo', 'Ava', 'Noah', 'Isla', 'Zara', 'Eli', 'Ruby', 'Jack', 'Lily', 'Max', 'Sofia', 'Omar', 'Ivy', 'Finn', 'Nina', 'Theo'];
  const GICOL = ['#ffffff', '#2f7de1', '#d8302a', '#151515', '#2fb35a', '#ff5d8f', '#8e5cf7'];
  const VALUES = ['Respect', 'Focus', 'Courage', 'Kindness', 'Discipline', 'Never give up'];
  const QUIZ = [ // sample questions; belt curriculum questions can replace these
    { q: 'What do you do before you step on the mat?', a: ['Bow', 'Run', 'Shout'] }, { q: 'Your partner falls during sparring. What do you do?', a: ['Stop and help them up', 'Keep going', 'Laugh'] },
    { q: 'Where should your eyes be when you strike?', a: ['On your target', 'On the clock', 'On the floor'] }, { q: 'You keep missing a kick. Best plan?', a: ['Slow down and practise it', 'Give up', 'Blame your shoes'] },
    { q: 'Your instructor is talking. Respect looks like…', a: ['Eyes on them, listening', 'Practising kicks', 'Chatting'] }, { q: 'At the end of sparring you…', a: ['Bow and say thank you', 'Walk off', 'Ask who won'] },
    { q: 'In a front stance, most of your weight is…', a: ['On the front leg', 'On the back leg', 'On your toes'] }, { q: 'Courage means…', a: ['Trying even when it is hard', 'Never feeling scared', 'Being the loudest'] },
    { q: 'Focus means…', a: ['Full attention on the task', 'Going as fast as you can', 'Doing two things at once'] }, { q: 'A friend is new to class. You…', a: ['Say hi and help them', 'Ignore them', 'Show off'] }];
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = (seed) => { let x = seed % 2147483647; if (x <= 0) x += 2147483646; return () => (x = x * 16807 % 2147483647) / 2147483647; };
  const lock = (t) => '<span class="dq-lock">&#128274; ' + esc(t) + '</span>';
  const ymd = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date());

  const CSS = '<style>' +
    '.dq{--p:#1f1f48;--p2:#2a2a5c;--ln:#3b3b78;--ink:#f4f1ff;--sub:#b9b5dd;--gold:#ffc83d;--red:#e8433a;--green:#3ccf7a;--blue:#4aa3ff;background:#141432;color:var(--ink);border-radius:18px;padding:14px;font:16px/1.45 Nunito,system-ui,sans-serif}' +
    '.dq *{box-sizing:border-box;min-width:0}:where(.dq) button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}.dq [hidden]{display:none!important}' +
    '.dq h2{font:28px/1.05 "Lilita One",system-ui,sans-serif;margin:0 0 4px;font-weight:400}.dq h3{font:20px/1.1 "Lilita One",system-ui,sans-serif;margin:0 0 6px;font-weight:400}.dq .sub{color:var(--sub);margin:0 0 10px;font-size:15px}' +
    '.dq-top{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}.dq-chip{display:inline-flex;gap:6px;align-items:center;background:var(--p);border:1px solid var(--ln);border-radius:999px;padding:5px 11px;font-weight:800;white-space:nowrap;font-size:15px}' +
    '.dq-belt{display:inline-block;width:24px;height:8px;border-radius:3px;box-shadow:inset 0 0 0 1px #0006}.dq-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}.dq-tab{padding:9px 14px;border-radius:12px;background:var(--p);border:1px solid var(--ln);font-weight:800;min-height:44px}.dq-tab.on{background:var(--gold);color:#2a1d00;border-color:var(--gold)}' +
    '.dq-btn{background:var(--red);color:#fff!important;border-radius:12px;padding:10px 16px;font-weight:800;min-height:44px}.dq-btn.alt{background:var(--p2);border:1px solid var(--ln)}.dq-btn.gold{background:var(--gold);color:#2a1d00!important}.dq-btn:disabled{opacity:.45;cursor:default}' +
    '.dq-lock{display:inline-flex;gap:4px;align-items:center;font-size:12px;font-weight:800;color:var(--sub);background:#111130;border-radius:999px;padding:2px 8px;white-space:nowrap}' +
    '.dq-worlds{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin-bottom:10px}.dq-world{flex:none;padding:8px 12px;border-radius:12px;background:var(--p);border:2px solid var(--ln);font-weight:800;display:flex;gap:6px;align-items:center;min-height:44px}.dq-world.on{border-color:var(--gold)}' +
    '.dq-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:12px}.dq-card{background:var(--p2);border:1px solid var(--ln);border-radius:14px;padding:12px;text-align:left}.dq-card b{display:block;font:18px/1.1 "Lilita One",system-ui,sans-serif;font-weight:400;margin-bottom:4px}.dq-card.hot{border-color:var(--gold);box-shadow:0 0 0 3px #ffc83d33}.dq-card .s{color:var(--sub);font-size:14px}' +
    '.dq-levels{display:grid;grid-template-columns:repeat(auto-fill,minmax(54px,1fr));gap:8px;background:linear-gradient(#22225a,#191940 70%,#5b3a1f 70%,#7a4e29);border-radius:14px;padding:12px}' +
    '.dq-lv{aspect-ratio:1;border-radius:50%;background:var(--blue);border:3px solid #bfe0ff;font:17px/1 "Lilita One",system-ui,sans-serif;display:grid;place-items:center;box-shadow:0 4px 0 #0b0b22;position:relative}.dq-lv.done{background:var(--green);border-color:#c9ffe0}.dq-lv.lk{background:#2a2a5c;border-color:#3b3b78;color:#77739f}.dq-lv.q{background:#8e5cf7;border-color:#dccbff}.dq-lv.b{background:var(--red);border-color:#ffd0cc}' +
    '.dq-lv i{position:absolute;bottom:-7px;left:50%;transform:translateX(-50%);font-style:normal;font-size:10px;color:var(--gold);white-space:nowrap;letter-spacing:-1px}' +
    '.dq-pg{display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:10px;flex-wrap:wrap}' +
    '.dq-arena{position:relative;border-radius:14px;overflow:hidden;background:#0d0d24}.dq-arena canvas{display:block;width:100%;aspect-ratio:2/1}' +
    '.dq-hud{position:absolute;inset:8px 10px auto;display:flex;gap:10px;pointer-events:none}.dq-hp{flex:1}.dq-hp .n{font:15px/1 "Lilita One",system-ui,sans-serif;margin-bottom:3px;text-shadow:0 1px 2px #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dq-hp .bar{height:12px;background:#000a;border-radius:6px;overflow:hidden;border:2px solid #fff3}.dq-hp .bar i{display:block;height:100%;background:linear-gradient(var(--green),#1f9a55)}.dq-hp.r{text-align:right}.dq-hp.r .bar i{margin-left:auto;background:linear-gradient(#ff7a6e,var(--red))}' +
    '.dq-meter{height:5px;margin-top:3px;background:#0008;border-radius:3px;overflow:hidden}.dq-meter i{display:block;height:100%;background:var(--gold)}.dq-clock{font:22px/1 "Lilita One",system-ui,sans-serif;min-width:36px;text-align:center;text-shadow:0 2px 3px #000}' +
    '.dq-pad{display:flex;justify-content:space-between;gap:10px;margin-top:10px;flex-wrap:wrap;user-select:none;-webkit-user-select:none}.dq-pad .g{display:flex;gap:8px;flex:1 1 200px}.dq-pad .g:last-child{justify-content:flex-end}.dq-k{flex:1;max-width:76px;height:62px;padding:0;border-radius:16px;background:var(--p2);border:2px solid var(--ln);font-weight:800;font-size:12px;display:grid;place-items:center;touch-action:none;box-shadow:0 4px 0 #0b0b22}.dq-k.dn{transform:translateY(3px);box-shadow:0 1px 0 #0b0b22}.dq-k.p{background:#2e5bd6}.dq-k.kk{background:#c7362f}.dq-k.s{background:var(--gold);color:#2a1d00}.dq-k.s.off{opacity:.4}' +
    '.dq-pad2{display:flex;gap:12px;margin-top:10px;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:none}' +
    '.dq-joy{flex:1 1 0;position:relative;min-height:150px;border-radius:18px;background:#ffffff08;border:2px dashed #ffffff1c;touch-action:none;overflow:hidden}.dq-joy span{position:absolute;inset:auto 0 8px;text-align:center;font-size:11px;font-weight:700;color:var(--sub);pointer-events:none}' +
    '.dq-joy .base{position:absolute;width:110px;height:110px;margin:-55px 0 0 -55px;left:50%;top:46%;border-radius:50%;background:radial-gradient(#ffffff14,#ffffff06);border:2px solid #ffffff30;pointer-events:none;transition:opacity .15s}.dq-joy .knob{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:linear-gradient(#fff,#cfd3ff);box-shadow:0 4px 10px #0008}' +
    '.dq-joy .base i.ar{position:absolute;top:50%;margin-top:-8px;font-style:normal;font-size:13px;color:#ffffff60}.dq-joy .base i.l{left:6px}.dq-joy .base i.r{right:6px}.dq-joy .base i.u{left:50%;top:6px;margin:0 0 0 -6px}' +
    '.dq-acts{flex:0 0 auto;display:grid;grid-template-columns:repeat(3,64px);grid-template-rows:repeat(3,58px);gap:6px;align-content:center}.dq-a{border-radius:50%;font-weight:800;font-size:12px;color:#fff!important;display:grid;place-items:center;touch-action:none;box-shadow:0 4px 0 #0008,inset 0 -3px 0 #0003;transition:transform .05s}.dq-a.dn{transform:scale(.9);box-shadow:0 1px 0 #0008}' +
    '.dq-a.p{grid-area:2/2/4/4;background:radial-gradient(circle at 35% 30%,#6f93ff,#2e5bd6);font-size:17px;width:100%;height:100%}.dq-a.kk{grid-area:1/2/2/4;border-radius:999px;background:linear-gradient(#ff6a60,#c7362f);font-size:15px}.dq-a.bl{grid-area:2/1/3/2;background:#3d3d82}.dq-a.d{grid-area:3/1/4/2;background:#2a7a5a}.dq-a.s{grid-area:1/1/2/2;background:var(--gold);color:#2a1d00!important}.dq-a.s.off{opacity:.35}.dq-a.s:not(.off){animation:dqGlow 1s infinite alternate}@keyframes dqGlow{to{box-shadow:0 0 18px var(--gold),0 4px 0 #0008}}' +
    '.dq-fs{position:absolute;right:8px;top:44px;z-index:3;width:38px;height:38px;border-radius:10px;background:#0009!important;color:#fff!important;font-size:18px;display:grid;place-items:center;pointer-events:auto}' +
    '.dq-full{position:fixed!important;inset:0;z-index:9999;background:#05050f;display:flex;flex-direction:column;justify-content:center;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);overscroll-behavior:none}.dq-full>.sub{display:none}.dq-full .dq-arena{border-radius:0;width:min(100vw,200dvh);margin:0 auto}.dq-full .dq-pad2{padding:0 10px 10px}' +
    '@media (orientation:landscape){.dq-full .dq-arena{width:min(100vw,200dvh)}.dq-full .dq-pad2{position:absolute;inset:auto 0 0 0;margin:0;padding:0 max(14px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));pointer-events:none}.dq-full .dq-pad2>*{pointer-events:auto}.dq-full .dq-pad2{justify-content:space-between;align-items:flex-end}.dq-full .dq-joy{flex:0 0 38%;min-height:62dvh;background:none;border:0}.dq-full .dq-joy span{display:none}.dq-full .dq-acts{opacity:.6;grid-template-columns:repeat(3,54px);grid-template-rows:repeat(3,50px);gap:5px}.dq-full .dq-a.p{font-size:15px}}' +
    '@media (hover:hover) and (pointer:fine){.dq-joy span:after{content:" (or use the keys)"}}' +
    '.dq-over{position:absolute;inset:0;display:grid;place-items:center;background:#0b0b22d9;text-align:center;padding:14px}.dq-over h2{font-size:clamp(30px,6vw,52px)}' +
    '.dq-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}.dq-fc{background:var(--p2);border:2px solid var(--ln);border-radius:14px;padding:10px;text-align:left}.dq-fc.sel{border-color:var(--gold)}.dq-fc.lk{opacity:.6}.dq-fc svg{width:100%;height:110px;display:block;background:radial-gradient(circle at 50% 80%,#34347a,#1b1b44);border-radius:10px}.dq-fc b{display:block;font:17px/1.1 "Lilita One",system-ui,sans-serif;font-weight:400;margin:7px 0 4px}' +
    '.dq-st{display:grid;grid-template-columns:58px minmax(0,1fr);gap:2px 8px;align-items:center;font-size:12px;color:var(--sub)}.dq-st i{display:block;height:6px;border-radius:3px;background:var(--blue)}' +
    '.dq-sw{display:inline-block;width:18px;height:18px;border-radius:50%;vertical-align:middle;box-shadow:inset 0 0 0 2px #0005}' +
    '.dq-look{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}.dq-look span{width:40px;font-size:13px;color:var(--sub)}.dq-look .dq-sw{width:32px;height:32px}.dq-look .dq-sw.on{box-shadow:0 0 0 3px var(--gold)}' +
    '.dq-quiz{max-width:600px;margin:0 auto;text-align:center}.dq-quiz .q{font:22px/1.2 "Lilita One",system-ui,sans-serif;margin:14px 0}.dq-ans{display:grid;gap:10px}.dq-ans button{background:var(--p2);border:2px solid var(--ln);border-radius:12px;padding:13px;font-weight:800;min-height:50px}.dq-ans button.ok{background:#1d6b42;border-color:var(--green)}.dq-ans button.no{background:#6b1d24;border-color:var(--red)}' +
    '.dq-studio{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:14px}.dq-canvas{background:#0e0e2a;border-radius:14px;display:grid;place-items:center;padding:10px}.dq-canvas svg{width:100%;max-width:420px;aspect-ratio:1}' +
    '.dq-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0 12px}.dq-opt{padding:7px 11px;border-radius:10px;background:var(--p);border:2px solid var(--ln);font-weight:700;font-size:14px;min-height:40px}.dq-opt.on{border-color:var(--gold);background:#3a3260}.dq-opt:disabled{opacity:.45}.dq-c{width:38px;height:38px;border-radius:50%;border:3px solid transparent;box-shadow:inset 0 0 0 2px #0004}.dq-c.on{border-color:#fff}.dq-c:disabled{opacity:.3}' +
    '.dq label.l{display:block;font-weight:800;font-size:14px;color:var(--sub);margin-top:6px}.dq input[type=text]{background:var(--p);border:2px solid var(--ln);border-radius:10px;padding:8px 11px;font-size:16px;width:220px;max-width:100%;color:var(--ink)}' +
    '.dq-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px;margin-top:10px}.dq-gal div{background:#0e0e2a;border-radius:10px;padding:4px;text-align:center;font-size:12px;color:var(--sub)}.dq-gal svg{width:100%;aspect-ratio:1;display:block}' +
    '.dq-toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:var(--gold);color:#2a1d00;font-weight:800;padding:11px 16px;border-radius:12px;z-index:99;max-width:90vw;text-align:center}' +
    '@media(max-width:760px){.dq-studio{grid-template-columns:minmax(0,1fr)}}@media(max-width:480px){.dq-k{height:56px}.dq{padding:10px}}' +
    '</style>';

  /* ---------- stick figures ---------- */
  function limb(a, b, bend) { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [mx - dy / l * bend, my + dx / l * bend]; }
  function pose(kind, p) {
    const s = Math.sin(Math.min(1, p) * Math.PI), P = { hip: [0, -62], sh: [0, -102], head: [0, -118], lf: [-15, 0], rf: [15, 0], lh: [12, -96], rh: [20, -90], lift: 0 };
    if (kind === 'walk') { P.lf = [-15 + Math.sin(p * 12) * 8, 0]; P.rf = [15 - Math.sin(p * 12) * 8, 0]; }
    if (kind === 'punch' || kind === 'jab') P.rh = [20 + 38 * s, -100];
    if (kind === 'power') { P.rh = [20 + 46 * s, -98]; P.sh = [8 * s, -100]; }
    if (kind === 'kick') { P.rf = [15 + 48 * s, -60 * s]; P.lh = [0, -92]; }
    if (kind === 'block' || kind === 'counter') { P.lh = [16, -116]; P.rh = [22, -108]; if (kind === 'counter' && p > .5) P.rh = [60, -100]; }
    if (kind === 'spin') { const a = p * Math.PI * 2; P.rf = [Math.cos(a) * 58, -62 + Math.sin(a) * 30 - 20 * s]; P.lh = [-20, -104]; P.rh = [24, -104]; }
    if (kind === 'fly') { P.lift = 46 * s; P.rf = [15 + 58 * s, -66]; P.lf = [-10, -30 * s]; P.lh = [-18, -100]; P.rh = [10, -106]; }
    if (kind === 'combo') { const k = Math.floor(p * 3) % 3, q = (p * 3) % 1, t = Math.sin(q * Math.PI); if (k === 1) P.rf = [15 + 50 * t, -62 * t]; else P.rh = [20 + 40 * t, -100 + (k === 2 ? -10 : 0)]; }
    if (kind === 'hit') { P.sh = [-12, -98]; P.head = [-16, -113]; P.lh = [-4, -84]; }
    if (kind === 'down') { P.hip = [-30, -10]; P.sh = [-70, -10]; P.head = [-86, -12]; P.lf = [10, 0]; P.rf = [20, -4]; P.lh = [-60, 0]; P.rh = [-40, -2]; }
    if (kind === 'bow') { P.sh = [16, -92]; P.head = [26, -104]; P.lh = [8, -66]; P.rh = [12, -66]; }
    if (kind === 'cheer') { P.lh = [-26, -150]; P.rh = [26, -150]; }
    if (kind === 'jump') { P.lift = 40 * s; P.lf = [-18, -22]; P.rf = [18, -22]; P.lh = [-28, -140]; P.rh = [28, -140]; }
    if (kind === 'salute') { P.rh = [6, -118]; P.lh = [-14, -70]; }
    return P;
  }
  /* 9 Dec 2026 (Tate: "stick men look naked"): fighters in a proper uniform: a V-neck top with sleeves and lapel trim, uniform pants, the
     belt wrapped with a knot and two tails, hands and feet, hair, a headband with flying tails, a face, and a dark outline. One painter for
     the fights (canvas) and the Fighters cards and Design studio (drawn to an image). */
  const SKINS = ['#f6d2b5', '#e9b98f', '#d39a6a', '#a8704a', '#7a4d32', '#4f3121'], HAIRS = ['#1d140e', '#4a2c18', '#8a5a2b', '#d9b26a', '#b5421f', '#e8e8e8'];
  const hashN = (t) => { let h = 7; for (const ch of String(t || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  const looks = (c) => { const h = hashN(c.name), inst = c.id && c.id !== 'you'; return { skin: c.skin || (inst ? SKINS[1] : SKINS[h % SKINS.length]), hair: c.hair || (c.beard ? '#d8d8d8' : inst ? HAIRS[0] : HAIRS[(h >> 3) % 5]), long: c.long != null ? c.long : !inst && (h >> 6) % 3 === 0 }; }; // instructors: one look until Tate says how each should look
  function shade(hex, a) { const n = parseInt(String(hex).slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(a < 0 ? v * (1 + a) : v + (255 - v) * a)));
    return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join(''); }
  function paintFig(g, c, P, m, sc, f, belt, o) {
    o = o || {}; const L = looks(c), OUT = '#0b0b1e', gi = c.gi || '#ffffff', dark = parseInt(gi.slice(1, 3), 16) < 60;
    const giB = shade(gi, dark ? .12 : -.16), trim = c.bb ? (dark ? '#d9d9d9' : '#151515') : shade(gi, dark ? .25 : -.32), skin = o.shadow ? '#3c3656' : L.skin, skinD = shade(skin, -.2), bc = BELTS[belt][1];
    const curve = (a, b, bd) => { const A = m(a), B = m(b), K = limb(A, B, bd * sc * f); return [A, K, B]; };
    const stroke = (pts, w, col, cut) => { const [A, K, B] = pts; let E = B; if (cut) { E = [K[0] + (B[0] - K[0]) * cut, K[1] + (B[1] - K[1]) * cut]; }
      g.lineWidth = w; g.strokeStyle = col; g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo(K[0], K[1], E[0], E[1]); g.stroke(); };
    const dot = (pt, r, col) => { g.fillStyle = OUT; g.beginPath(); g.arc(pt[0], pt[1], r + 1.6 * sc, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(pt[0], pt[1], r, 0, 7); g.fill(); };
    const foot = (B, col) => { g.fillStyle = OUT; g.beginPath(); g.ellipse(B[0] + 3 * sc * f, B[1] - 1 * sc, 8.6 * sc, 4.6 * sc, 0, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.ellipse(B[0] + 3 * sc * f, B[1] - 1 * sc, 7 * sc, 3.2 * sc, 0, 0, 7); g.fill(); };
    g.lineCap = 'round'; g.lineJoin = 'round';
    const lf = curve(P.hip, P.lf, 8), rf = curve(P.hip, P.rf, -8), la = curve(P.sh, P.lh, 10), ra = curve(P.sh, P.rh, -10);
    // back arm and back leg (a shade darker), then the front leg
    stroke(la, 11 * sc, OUT, .82); stroke(la, 8.4 * sc, giB, .82); dot(la[2], 4.6 * sc, skinD);
    stroke(lf, 14 * sc, OUT); stroke(lf, 11 * sc, giB); foot(lf[2], skinD);
    stroke(rf, 14 * sc, OUT); stroke(rf, 11 * sc, gi); foot(rf[2], skin);
    // the top: a jacket from shoulders to just below the belt, with V-neck trim
    const hip = m(P.hip), sh = m(P.sh), ux = sh[0] - hip[0], uy = sh[1] - hip[1], ul = Math.hypot(ux, uy) || 1, nx = -uy / ul, ny = ux / ul, dx = ux / ul, dy = uy / ul;
    const at = (b, along, side) => [b[0] + dx * along * sc + nx * side * sc, b[1] + dy * along * sc + ny * side * sc];
    const body = [at(sh, 2, 13), at(sh, 2, -13), at(hip, -12, -13), at(hip, -12, 13)];
    g.fillStyle = gi; g.strokeStyle = OUT; g.lineWidth = 3 * sc; g.beginPath(); body.forEach((q, k) => k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#00000014'; g.beginPath(); const hb = [at(sh, 2, -13 * f), at(sh, 2, -3 * f), at(hip, -12, -3 * f), at(hip, -12, -13 * f)]; hb.forEach((q, k) => k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.fill();
    const v1 = at(sh, 1, 7), v2 = at(sh, 1, -7), vb = at(sh, -20, 2 * f); g.strokeStyle = trim; g.lineWidth = 3.2 * sc; g.beginPath(); g.moveTo(v1[0], v1[1]); g.lineTo(vb[0], vb[1]); g.lineTo(v2[0], v2[1]); g.stroke();
    g.fillStyle = skin; g.beginPath(); g.moveTo(v1[0], v1[1]); g.lineTo(vb[0] + (v1[0] - vb[0]) * .35, vb[1] + (v1[1] - vb[1]) * .35); g.lineTo(v2[0], v2[1]); g.fill();
    // the belt: wrapped round, a knot at the front, two tails that swing a little
    const b1 = at(hip, -2, 13.5), b2 = at(hip, -2, -13.5); g.strokeStyle = OUT; g.lineWidth = 8.4 * sc; g.lineCap = 'butt'; g.beginPath(); g.moveTo(b1[0], b1[1]); g.lineTo(b2[0], b2[1]); g.stroke();
    g.strokeStyle = bc; g.lineWidth = 6 * sc; g.beginPath(); g.moveTo(b1[0], b1[1]); g.lineTo(b2[0], b2[1]); g.stroke(); g.lineCap = 'round';
    if (c.bb > 1) { g.strokeStyle = '#ffc83d'; g.lineWidth = 1.6 * sc; for (let k = 0; k < c.bb - 1; k++) { const q = at(hip, -2, -9 * f + k * 3.4 * f); g.beginPath(); g.moveTo(q[0] - nx * 0 + dx * 3 * sc, q[1] + dy * 3 * sc); g.lineTo(q[0] - dx * 3 * sc, q[1] - dy * 3 * sc); g.stroke(); } }
    const kn = at(hip, -2, 4 * f), sw = Math.sin((o.t || 0) * 9 + (P.hip[0] || 0)) * 2 * sc;
    [[3, 13], [7, 11]].forEach(([s1, len]) => { const e = [kn[0] + (s1 * f) * sc + sw, kn[1] + len * sc]; g.strokeStyle = OUT; g.lineWidth = 5 * sc; g.beginPath(); g.moveTo(kn[0], kn[1]); g.lineTo(e[0], e[1]); g.stroke(); g.strokeStyle = bc; g.lineWidth = 3 * sc; g.beginPath(); g.moveTo(kn[0], kn[1]); g.lineTo(e[0], e[1]); g.stroke(); });
    dot(kn, 3.2 * sc, bc);
    // front arm over the top
    stroke(ra, 11 * sc, OUT, .82); stroke(ra, 8.4 * sc, gi, .82); g.strokeStyle = trim; g.lineWidth = 1.4 * sc; dot(ra[2], 4.8 * sc, skin);
    // head: neck, face, hair, headband with tails, eye, brow, mouth
    const hd = m(P.head), hx = hd[0], hy = hd[1], R = 12.5 * sc;
    g.fillStyle = skinD; g.fillRect(hx - 3.5 * sc, hy + R * .6, 7 * sc, 6 * sc);
    dot([hx, hy], R, skin);
    if (!o.shadow) { g.save(); g.beginPath(); g.arc(hx, hy, R, 0, 7); g.clip(); g.fillStyle = L.hair; g.beginPath(); g.ellipse(hx - 3 * sc * f, hy - 7 * sc, R * 1.25, R * .75, -.15 * f, 0, 7); g.fill(); g.restore();
      g.fillStyle = L.hair; g.beginPath(); g.ellipse(hx - R * .62 * f, hy - R * .1, R * .42, R * .9, 0, 0, 7); g.fill();
      if (L.long) { g.beginPath(); g.ellipse(hx - R * 1.05 * f, hy + R * .2, R * .38, R * .62, .5 * f, 0, 7); g.fill(); } }
    g.strokeStyle = OUT; g.lineWidth = 6.6 * sc; g.beginPath(); g.moveTo(hx - R, hy - 4 * sc); g.lineTo(hx + R, hy - 4 * sc); g.stroke();
    g.strokeStyle = c.band; g.lineWidth = 4.2 * sc; g.beginPath(); g.moveTo(hx - R, hy - 4 * sc); g.lineTo(hx + R, hy - 4 * sc); g.stroke();
    const tw = Math.sin((o.t || 0) * 12) * 2 * sc; g.lineWidth = 3 * sc; g.beginPath(); g.moveTo(hx - R * f, hy - 4 * sc); g.lineTo(hx - (R + 11 * sc) * f, hy - 1 * sc + tw); g.moveTo(hx - R * f, hy - 4 * sc); g.lineTo(hx - (R + 9 * sc) * f, hy + 5 * sc - tw); g.stroke();
    if (c.beard) { g.fillStyle = '#d8d8d8'; g.beginPath(); g.moveTo(hx + 1 * f * sc, hy + 5 * sc); g.quadraticCurveTo(hx + 7 * f * sc, hy + 22 * sc, hx + 11 * f * sc, hy + 5 * sc); g.fill(); }
    const ex = hx + 6 * sc * f, ey = hy + 1 * sc;
    if (o.shadow || o.boss) { g.fillStyle = o.boss ? '#ff5a4e' : '#9fd2ff'; g.shadowColor = g.fillStyle; g.shadowBlur = 8; g.beginPath(); g.ellipse(ex, ey, 2.6 * sc, 1.6 * sc, 0, 0, 7); g.fill(); g.shadowBlur = 0; }
    else { g.fillStyle = '#141432'; g.beginPath(); g.ellipse(ex, ey, 1.8 * sc, 2.4 * sc, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + .6 * sc, ey - .8 * sc, .7 * sc, 0, 7); g.fill(); }
    g.strokeStyle = o.shadow ? '#00000000' : shade(L.hair, -.2); g.lineWidth = 1.6 * sc; g.beginPath(); g.moveTo(ex - 3 * sc * f, ey - 4.5 * sc + (o.hurt ? -1 : 1) * sc); g.lineTo(ex + 2.5 * sc * f, ey - 4 * sc - (o.hurt ? 0 : 1) * sc); g.stroke();
    if (!o.shadow) { g.strokeStyle = '#7a3a2a'; g.lineWidth = 1.4 * sc; g.beginPath(); if (o.hurt) g.arc(hx + 7 * sc * f, hy + 6.5 * sc, 1.8 * sc, 0, 7); else { g.moveTo(hx + 4.5 * sc * f, hy + 6.5 * sc); g.lineTo(hx + 8.5 * sc * f, hy + 6 * sc); } g.stroke(); }
  }
  /** The same fighter as an image, for the Fighters cards and the Design studio (SVG). */
  function figSVG(c, kind, p, x, y, sc, belt) {
    const P = pose(kind, p || 0), Z = 4, bw = 180 * sc, bh = 170 * sc, ox = x - bw / 2, oy = y - bh + 12 * sc;
    const cv = document.createElement('canvas'); cv.width = Math.ceil(bw * Z); cv.height = Math.ceil(bh * Z); const g = cv.getContext('2d'); g.scale(Z, Z);
    const m = (pt) => [bw / 2 + pt[0] * sc, bh - 12 * sc + pt[1] * sc - P.lift * sc];
    paintFig(g, c, P, m, sc, 1, belt, { t: p || 0 });
    return '<image href="' + cv.toDataURL() + '" x="' + ox + '" y="' + oy + '" width="' + bw + '" height="' + bh + '"/>';
  }

  function mount(root, o) {
    let G = o.game, tab = 'play', world = G.belt, page = 0, fight = null, dType = 'uniform', dOpt = {};
    const kid = o.kid, KEY = 'amaDQ_' + kid.id, today = ymd();
    let L0 = {}; try { L0 = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    const local = Object.assign({ fighter: 'you', designs: [] }, L0), keep = () => { try { localStorage.setItem(KEY, JSON.stringify(local)); } catch (e) {} };
    const toast = (t) => { const d = document.createElement('div'); d.className = 'dq-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2800); };
    const done = () => Object.keys(G.best).filter((k) => k.startsWith('level:')).length;
    const gameLvl = () => { let i = 0; LEVELS.forEach((l, k) => { if (done() >= l[1]) i = k; }); return i; };
    const lvl = () => Math.max(gameLvl(), o.starsLevel || 0);
    const owns = (id) => G.owned.includes(id) || (G.shop[id] && ((G.shop[id].needs === 'practice' && G.keys > 0) || (G.shop[id].needs === 'streak' && G.streak)));
    const wearOf = (k) => { const id = G.wear && G.wear[k]; return id && G.shop[id] ? G.shop[id].v : null; };
    function charOf(id) {
      const c = CHARS.find((x) => x.id === id) || CHARS[0]; if (c.id !== 'you') return c;
      const mv = wearOf('move') || 'kick';
      return { ...c, name: (kid.name || '').split(' ')[0] || 'My fighter', gi: wearOf('gi') || c.gi, band: wearOf('band') || c.band, sp: mv, skin: local.skin || SKINS[1], hair: local.hair || HAIRS[0], long: !!local.long };
    }
    const beltFor = (c) => c.id === 'you' ? G.belt : 8;
    const api = (act, b) => o.api(act, Object.assign({ member: kid.id }, b || {}));
    root.innerHTML = CSS + '<div class="dq"><div class="dq-top" id="dqTop"></div><div class="dq-tabs">' + [['play', 'Play'], ['fighters', 'Fighters'], ['shop', 'Shop'], ['studio', 'Design studio']].map((t) => '<button class="dq-tab" data-t="' + t[0] + '">' + t[1] + '</button>').join('') + '</div><div id="dqStage"></div></div>';
    const $ = (id) => root.querySelector('#' + id), stage = $('dqStage');
    root.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => go(b.dataset.t); });
    function top() {
      $('dqTop').innerHTML = '<span class="dq-chip"><span class="dq-belt" style="background:' + BELTS[G.belt][1] + '"></span>' + BELTS[G.belt][0] + ' belt</span><span class="dq-chip">Level ' + (lvl() + 1) + ' ' + LEVELS[lvl()][0] + '</span>' +
        '<span class="dq-chip" style="color:var(--gold)">&#9679; ' + G.coins + ' coins</span><span class="dq-chip">' + done() + ' levels done</span>' + (o.view ? '<span class="dq-chip" style="color:#ff9a92">Staff preview: not saved</span>' : '');
    }
    function go(t) { stop(); if (stage.classList.contains('dq-full')) full(false); tab = t; root.querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === t)); ({ play, fighters, shop, studio })[t](); top(); }
    function after(r) { if (r && r.coins !== undefined) G.coins = r.coins; if (r && r.stars) { toast('+' + r.stars + ' AMA Star' + (r.stars === 1 ? '' : 's') + '!'); if (o.onStars) o.onStars(); } top(); }

    /* ---------- levels: endless, made from the world and the level number ---------- */
    function levelOf(w, n, kind) {
      const r = rnd(w * 100003 + n * 7919 + (kind === 'bonus' ? 55 : kind === 'daily' ? 991 : 0));
      const boss = kind === 'boss', big = kind === 'level' && n % 25 === 0, quiz = kind === 'level' && n % 7 === 0 && !big, target = kind === 'level' && n % 10 === 0 && !big;
      const d = Math.min(.94, (kind === 'bonus' ? .2 : .1) + w * .07 + Math.min(n, 400) * .0022 + (boss ? .25 : big ? .12 : 0));
      const name = boss ? 'The ' + BELTS[w][0] + ' Belt Boss' : big ? 'Champion ' + NAMES[Math.floor(r() * NAMES.length)] : target ? 'Target practice' : kind === 'bonus' ? 'Shadow ' + NAMES[Math.floor(r() * NAMES.length)] : NAMES[Math.floor(r() * NAMES.length)];
      return { w, n, kind, quiz, d, name, dummy: target, boss, big, hp: boss ? 160 : big ? 130 : target ? 70 : 100, gi: boss ? '#2a0b16' : kind === 'bonus' ? '#151515' : GICOL[Math.floor(r() * GICOL.length)], belt: boss ? Math.min(8, w + 1) : w,
        coins: Math.min(60, 5 + Math.floor(n / 4) + w * 2 + (big ? 15 : 0) + (boss ? 30 : 0)), seed: r };
    }
    function play() {
      const open = G.worlds[world] || 0, wNums = Object.keys(G.worlds).map(Number).sort((a, b) => a - b), per = 40, maxPage = Math.floor((open + 5) / per);
      if (page > maxPage) page = maxPage;
      const from = page * per + 1, to = Math.min(from + per - 1, open + 5), bossOpen = world === G.belt && !G.bossDone.includes(world), bonusOpen = G.bonus.includes(world), dailyOpen = G.daily !== today;
      stage.innerHTML = '<div class="dq-worlds">' + wNums.map((w) => '<button class="dq-world' + (w === world ? ' on' : '') + '" data-w="' + w + '"><span class="dq-belt" style="background:' + BELTS[w][1] + '"></span>' + BELTS[w][0] + ' world <span class="dq-lock" style="color:#fff">' + G.worlds[w] + '</span></button>').join('') +
        (G.belt < 8 ? '<span class="dq-world" style="opacity:.55"><span class="dq-belt" style="background:' + BELTS[G.belt + 1][1] + '"></span>' + BELTS[G.belt + 1][0] + ' world ' + lock('grade to open') + '</span>' : '') + '</div>' +
        '<div class="dq-cards">' +
        '<button class="dq-card' + (dailyOpen ? ' hot' : '') + '" data-sp="daily"><b>Daily challenge</b><span class="s">' + (dailyOpen ? 'A new fight every day. +40 bonus coins.' : 'Done today. A new one tomorrow!') + '</span></button>' +
        (world === G.belt ? '<button class="dq-card' + (bossOpen ? ' hot' : '') + '" data-sp="boss"><b>' + BELTS[world][0] + ' belt boss</b><span class="s">' + (bossOpen ? 'Beat the boss your belt opened. Real AMA Stars!' : 'Beaten! Grade to your next belt for a new boss.') + '</span></button>' : '') +
        '<button class="dq-card' + (bonusOpen ? ' hot' : '') + '" data-sp="bonus"><b>' + BELTS[world][0] + ' bonus world</b><span class="s">' + (bonusOpen ? '20 shadow fighters to beat.' : 'Watch your ' + BELTS[world][0].toLowerCase() + ' belt grading video in the Member Hub to open it.') + '</span></button>' +
        '<button class="dq-card hot" data-sp="rush"><b>Dojo Rush</b><span class="s">Endless waves from both sides. How far can you go?' + (local.rush && local.rush.score ? ' Best: ' + local.rush.score + ', wave ' + local.rush.wave + '.' : '') + '</span></button>' +
        '<div class="dq-card"><b>Open more levels</b><span class="s">Every class opens ' + G.rules.perClass + ' more. ' + G.classesHere + ' class' + (G.classesHere === 1 ? '' : 'es') + ' at this belt so far. A practice video gives you a golden key' + (G.keys ? ' (you have ' + G.keys + ')' : '') + '.</span></div></div>' +
        '<h3>' + BELTS[world][0] + ' world: levels ' + from + ' to ' + to + '</h3><div class="dq-levels">' +
        Array.from({ length: to - from + 1 }, (_, i) => { const n = from + i, L = levelOf(world, n, 'level'), b = G.best['level:' + world + ':' + n], lk = n > open;
          return '<button class="dq-lv' + (lk ? ' lk' : b ? ' done' : L.quiz ? ' q' : L.big ? ' b' : '') + '" data-lv="' + n + '" aria-label="Level ' + n + '">' + (lk ? '&#128274;' : n) + (b ? '<i>' + '&#9733;'.repeat(b) + '</i>' : '') + '</button>'; }).join('') + '</div>' +
        '<div class="dq-pg"><button class="dq-btn alt" id="dqPrev"' + (page ? '' : ' disabled') + '>Back</button><span class="sub" style="margin:0">' + open + ' levels open. Come to class to open more.</span><button class="dq-btn alt" id="dqNext"' + (page < maxPage ? '' : ' disabled') + '>Next</button></div>';
      stage.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => { world = +b.dataset.w; page = 0; play(); }; });
      $('dqPrev').onclick = () => { page--; play(); }; $('dqNext').onclick = () => { page++; play(); };
      stage.querySelectorAll('[data-lv]').forEach((b) => { b.onclick = () => { const n = +b.dataset.lv; if (n > open) return toast('Come to your next class to open ' + G.rules.perClass + ' more levels!'); const L = levelOf(world, n, 'level'); if (L.quiz) quiz(L); else startFight(L); }; });
      stage.querySelectorAll('[data-sp]').forEach((b) => { b.onclick = () => { const k = b.dataset.sp;
        if (k === 'daily') { if (!dailyOpen) return toast('You did today’s challenge. Come back tomorrow!'); const n = +today.replace(/-/g, '') % 997; startFight(levelOf(G.belt, 30 + n % 60, 'daily')); }
        if (k === 'boss') { if (!bossOpen) return toast('Grade to your next belt in real life to open a new boss.'); startFight(levelOf(world, 50, 'boss')); }
        if (k === 'rush') { startRush(); return; }
        if (k === 'bonus') { if (!bonusOpen) return toast('Watch your grading video in the Member Hub to open this world.'); bonusPick(); } }; });
    }
    function bonusPick() {
      stage.innerHTML = '<h3>' + BELTS[world][0] + ' bonus world</h3><div class="dq-levels">' + Array.from({ length: 20 }, (_, i) => { const n = i + 1, b = G.best['bonus:' + world + ':' + n]; return '<button class="dq-lv b' + (b ? ' done' : '') + '" data-bn="' + n + '">' + n + (b ? '<i>' + '&#9733;'.repeat(b) + '</i>' : '') + '</button>'; }).join('') + '</div><div class="dq-pg"><button class="dq-btn alt" id="dqBack">Back to the map</button></div>';
      $('dqBack').onclick = play; stage.querySelectorAll('[data-bn]').forEach((b) => { b.onclick = () => startFight(levelOf(world, +b.dataset.bn, 'bonus')); });
    }
    async function save(L, win, score) {
      const r = await api('gamesave', { world: L.w, level: L.n, kind: L.kind, win, coins: win ? L.coins : 2, score }).catch(() => null);
      if (r && r.ok && !r.preview) { if (win) G.best[L.kind + ':' + L.w + ':' + L.n] = Math.max(G.best[L.kind + ':' + L.w + ':' + L.n] || 0, score); if (win && L.kind === 'boss') G.bossDone.push(L.w); if (win && L.kind === 'daily') G.daily = today; after(r); return r; }
      if (r && r.preview) { if (win) G.best[L.kind + ':' + L.w + ':' + L.n] = score; return r; }
      toast(r && r.error ? r.error : 'Not saved: no internet just now.'); return r;
    }

    /* ---------- quiz levels ---------- */
    function quiz(L) {
      const r = L.seed, qs = [0, 1, 2].map(() => QUIZ[Math.floor(r() * QUIZ.length)]); let i = 0, right = 0;
      const draw = () => {
        if (i >= 3) { const win = right >= 2; stage.innerHTML = '<div class="dq-quiz"><h2>' + (win ? 'Level complete!' : 'Nearly!') + '</h2><p class="q">' + right + ' of 3 right</p><p class="sub">' + (win ? '+' + L.coins + ' coins' : 'Get 2 right to finish. Ask your instructor in class!') + '</p><button class="dq-btn gold" id="dqBack">Back to the map</button></div>'; $('dqBack').onclick = play; save(L, win, right); return; }
        const q = qs[i], order = q.a.map((x, k) => [x, k, r()]).sort((a, b) => a[2] - b[2]);
        stage.innerHTML = '<div class="dq-quiz"><h2>Level ' + L.n + ': dojo quiz</h2><p class="sub">' + (i + 1) + ' of 3 · value of the month: ' + VALUES[new Date().getMonth() % VALUES.length] + '</p><p class="q">' + esc(q.q) + '</p><div class="dq-ans">' + order.map((x) => '<button data-a="' + x[1] + '">' + esc(x[0]) + '</button>').join('') + '</div></div>';
        stage.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { const ok = b.dataset.a === '0'; if (ok) right++; b.classList.add(ok ? 'ok' : 'no'); if (!ok) stage.querySelector('[data-a="0"]').classList.add('ok'); stage.querySelectorAll('[data-a]').forEach((x) => { x.disabled = true; }); i++; setTimeout(draw, 850); }; });
      };
      draw();
    }

    /* ---------- the fight ---------- */
    const W = 800, H = 400, FLOOR = 340; let BG = null;
    /* 9 Dec 2026 (Tate: background boring, "make it seem real but still fun"): a real-looking dojo (wood walls, ceiling beams, competition
       mats in perspective, a hanging scroll, a weapon rack) with a big window whose view changes with each belt world (morning blossom,
       harbour noon, sunset, bamboo, rainy city night, twilight mountains, autumn, festival lanterns, snowy night), light through the window,
       and a little movement drawn each frame (petals, birds, leaves, rain, stars, fireflies, snow, dust in the light). */
    const WX = 250, WY = 44, WW = 300, WH = 176;
    const SCN = [
      { sky: ['#9fd6ff', '#fff0d2'], sun: [480, 80, '#fff6c8'], hills: ['#a9d3b8', '#7fb596'], tree: 'blossom', fx: 'petals', day: 1 },
      { sky: ['#3f9dff', '#bfe4ff'], sun: [300, 70, '#fff7b0'], hills: ['#6fb06f', '#4f8f55'], sea: 1, fx: 'birds', day: 1 },
      { sky: ['#ff7a45', '#ffd583'], sun: [400, 190, '#fff1b8'], hills: ['#8a4637', '#5e2e2a'], fx: 'birds', day: 1, warm: 1 },
      { sky: ['#8fdcc2', '#eafff4'], sun: [500, 72, '#fffbe0'], hills: ['#5aa572', '#3c7f52'], tree: 'bamboo', fx: 'leaves', day: 1 },
      { sky: ['#141d3a', '#33466f'], city: 1, fx: 'rain' },
      { sky: ['#2c1f5c', '#d58bb7'], moon: [470, 78], mtn: ['#4a3577', '#2a1d4d'], fx: 'stars' },
      { sky: ['#f0a868', '#fde2bd'], sun: [330, 96, '#fff0c8'], hills: ['#a8672f', '#7b4a22'], tree: 'autumn', fx: 'leaves', day: 1, warm: 1 },
      { sky: ['#2a0f2e', '#7a2340'], lanterns: 1, mtn: ['#3a1530', '#22091d'], fx: 'fireflies' },
      { sky: ['#04050e', '#1b2448'], moon: [330, 70], mtn: ['#1a2040', '#0c1024'], snowcap: 1, fx: 'snow' },
    ];
    let BGW = 0, FXP = null, FXT = 0;
    function drawBG(w) {
      BGW = w; FXP = null; const S = SCN[w] || SCN[0];
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), bc = BELTS[w][1], R = rnd(w * 977 + 13);
      // the view through the window
      g.save(); g.beginPath(); g.rect(WX, WY, WW, WH); g.clip();
      let gr = g.createLinearGradient(0, WY, 0, WY + WH); gr.addColorStop(0, S.sky[0]); gr.addColorStop(1, S.sky[1]); g.fillStyle = gr; g.fillRect(WX, WY, WW, WH);
      if (!S.day) for (let k = 0; k < 60; k++) { g.fillStyle = 'rgba(255,255,255,' + (.3 + R() * .7) + ')'; g.fillRect(WX + R() * WW, WY + R() * WH * .6, 1.4, 1.4); }
      if (S.sun) { const [x, y, col] = S.sun, sg = g.createRadialGradient(x, y, 4, x, y, 70); sg.addColorStop(0, col); sg.addColorStop(.25, col + 'cc'); sg.addColorStop(1, col + '00'); g.fillStyle = sg; g.fillRect(WX, WY, WW, WH); g.fillStyle = col; g.beginPath(); g.arc(x, y, 18, 0, 7); g.fill(); }
      if (S.moon) { const [x, y] = S.moon, mg = g.createRadialGradient(x, y, 6, x, y, 60); mg.addColorStop(0, '#fff8e0aa'); mg.addColorStop(1, '#fff8e000'); g.fillStyle = mg; g.fillRect(WX, WY, WW, WH); g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); g.fillStyle = '#00000018'; g.beginPath(); g.arc(x - 5, y - 3, 4, 0, 7); g.arc(x + 6, y + 5, 3, 0, 7); g.fill(); }
      const ridge = (base, amp, col, seed, step) => { const r = rnd(seed); g.fillStyle = col; g.beginPath(); g.moveTo(WX, WY + WH); let y = base; for (let x = WX; x <= WX + WW + step; x += step) { y = base - r() * amp; g.lineTo(x, WY + y); } g.lineTo(WX + WW, WY + WH); g.fill(); };
      if (S.mtn) { const r = rnd(w + 5); g.fillStyle = S.mtn[0]; g.beginPath(); g.moveTo(WX, WY + WH); for (let x = WX; x <= WX + WW + 60; x += 60) { g.lineTo(x + 30, WY + 60 + r() * 40); g.lineTo(x + 60, WY + 120 + r() * 20); } g.lineTo(WX + WW, WY + WH); g.fill();
        if (S.snowcap) { const r2 = rnd(w + 5); g.fillStyle = '#e8eefc'; for (let x = WX; x <= WX + WW + 60; x += 60) { const py = WY + 60 + r2() * 40; r2(); g.beginPath(); g.moveTo(x + 30, py); g.lineTo(x + 18, py + 16); g.lineTo(x + 42, py + 16); g.fill(); } }
        ridge(150, 18, S.mtn[1], w + 9, 24); }
      if (S.hills) { ridge(120, 30, S.hills[0], w + 3, 30); ridge(150, 20, S.hills[1], w + 4, 22); }
      if (S.sea) { gr = g.createLinearGradient(0, WY + 128, 0, WY + WH); gr.addColorStop(0, '#2f86d6'); gr.addColorStop(1, '#1d5fa3'); g.fillStyle = gr; g.fillRect(WX, WY + 128, WW, WH); g.fillStyle = '#ffffff55'; for (let k = 0; k < 14; k++) g.fillRect(WX + R() * WW, WY + 134 + R() * 36, 14 + R() * 18, 1.5);
        g.fillStyle = '#fff'; [[330, 136], [420, 142]].forEach(([x, y]) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 10, y - 22); g.lineTo(x + 10, y); g.fill(); g.fillRect(x - 4, y, 20, 3); }); }
      if (S.city) { for (let k = 0; k < 16; k++) { const bw = 14 + R() * 22, bh = 40 + R() * 100, bx = WX + k * 20 - 6, by = WY + WH - bh; g.fillStyle = k % 2 ? '#0e1430' : '#141c40'; g.fillRect(bx, by, bw, bh); for (let yy = by + 6; yy < WY + WH - 4; yy += 9) for (let xx = bx + 3; xx < bx + bw - 3; xx += 6) if (R() < .35) { g.fillStyle = R() < .7 ? '#ffd27a' : '#9fd2ff'; g.fillRect(xx, yy, 3, 4); } } }
      if (S.lanterns) { g.strokeStyle = '#00000088'; g.lineWidth = 1; for (let row = 0; row < 2; row++) { const y0 = WY + 40 + row * 46; g.beginPath(); g.moveTo(WX, y0); g.quadraticCurveTo(WX + WW / 2, y0 + 24, WX + WW, y0); g.stroke();
        for (let k = 1; k < 8; k++) { const t = k / 8, x = WX + WW * t, y = y0 + 24 * 4 * t * (1 - t) * .5 + 8; const lg = g.createRadialGradient(x, y, 2, x, y, 18); lg.addColorStop(0, '#ffb36baa'); lg.addColorStop(1, '#ff6a3a00'); g.fillStyle = lg; g.fillRect(x - 18, y - 18, 36, 36); g.fillStyle = k % 2 ? '#ff5a3c' : '#ffb03a'; g.beginPath(); g.ellipse(x, y, 6, 8, 0, 0, 7); g.fill(); } } }
      if (S.tree === 'blossom' || S.tree === 'autumn') { const cols = S.tree === 'blossom' ? ['#ffc6dc', '#ffb0cc', '#ffe0ec'] : ['#e8742a', '#d2491f', '#f2b03a']; g.strokeStyle = '#5a3a2a'; g.lineWidth = 7; g.beginPath(); g.moveTo(WX + 40, WY + WH); g.quadraticCurveTo(WX + 60, WY + 90, WX + 110, WY + 50); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(WX + 62, WY + 100); g.lineTo(WX + 20, WY + 60); g.stroke();
        for (let k = 0; k < 90; k++) { g.fillStyle = cols[k % 3]; g.globalAlpha = .85; g.beginPath(); g.arc(WX + 10 + R() * 130, WY + 20 + R() * 80, 6 + R() * 8, 0, 7); g.fill(); } g.globalAlpha = 1; }
      if (S.tree === 'bamboo') for (let k = 0; k < 9; k++) { const x = WX + 12 + k * 34 + R() * 10, dark = k % 2; g.fillStyle = dark ? '#3e8a4a' : '#5fb064'; g.fillRect(x, WY, 7, WH); g.fillStyle = '#2d6b38'; for (let y = WY + 10 + R() * 20; y < WY + WH; y += 34) g.fillRect(x - 1, y, 9, 2);
        g.fillStyle = dark ? '#4e9c52' : '#79c46e'; for (let l = 0; l < 4; l++) { const ly = WY + 20 + R() * 120; g.beginPath(); g.ellipse(x + 14, ly, 12, 3, -.4, 0, 7); g.fill(); } }
      if (S.warm) { g.fillStyle = '#ff9a3a22'; g.fillRect(WX, WY, WW, WH); }
      g.restore();
      // back wall: warm wood planks
      const wall = new Path2D(); wall.rect(0, 0, W, 262); wall.rect(WX, WY, WW, WH); g.save(); g.clip(wall, 'evenodd');
      gr = g.createLinearGradient(0, 0, 0, 262); gr.addColorStop(0, S.day ? '#6b4426' : '#3d2818'); gr.addColorStop(1, S.day ? '#9a6a3e' : '#5a3c24'); g.fillStyle = gr; g.fillRect(0, 0, W, 262);
      for (let x = 0; x < W; x += 34) { g.fillStyle = (x / 34) % 2 ? '#00000014' : '#ffffff08'; g.fillRect(x, 0, 34, 262); g.fillStyle = '#00000030'; g.fillRect(x, 0, 1.5, 262);
        g.strokeStyle = '#00000012'; g.lineWidth = 1; for (let k = 0; k < 3; k++) { const gx = x + 6 + R() * 22; g.beginPath(); g.moveTo(gx, 0); g.bezierCurveTo(gx + 6, 80, gx - 6, 170, gx + 3, 262); g.stroke(); } }
      g.restore();
      // ceiling beams and a top shadow
      g.fillStyle = '#2b1a0f'; g.fillRect(0, 0, W, 16); g.fillStyle = '#3a2414'; for (let x = 20; x < W; x += 130) g.fillRect(x, 0, 22, 26);
      gr = g.createLinearGradient(0, 16, 0, 70); gr.addColorStop(0, '#00000055'); gr.addColorStop(1, '#00000000'); g.fillStyle = gr; g.fillRect(0, 16, W, 54);
      // window frame (shoji lattice)
      g.strokeStyle = '#2b1a0f'; g.lineWidth = 9; g.strokeRect(WX - 4, WY - 4, WW + 8, WH + 8); g.lineWidth = 3; g.strokeStyle = '#3a2414';
      g.beginPath(); for (let k = 1; k < 4; k++) { g.moveTo(WX + WW * k / 4, WY); g.lineTo(WX + WW * k / 4, WY + WH); } g.moveTo(WX, WY + WH * .42); g.lineTo(WX + WW, WY + WH * .42); g.stroke();
      g.fillStyle = '#2b1a0f'; g.fillRect(WX - 14, WY + WH + 4, WW + 28, 8);
      // hanging scroll (left) with the AMA name and this world's belt
      g.fillStyle = '#00000040'; g.fillRect(84, 38, 104, 186); g.fillStyle = '#f4ead2'; g.fillRect(80, 34, 104, 186); g.fillStyle = '#c9a76a'; g.fillRect(80, 34, 104, 6); g.fillRect(80, 214, 104, 6);
      g.fillStyle = '#5a3a1f'; g.fillRect(74, 30, 116, 6); g.fillRect(74, 218, 116, 6); g.fillStyle = '#e8433a'; g.font = '30px "Lilita One", sans-serif'; g.textAlign = 'center'; g.fillText('AMA', 132, 92);
      g.fillStyle = bc; g.fillRect(96, 116, 72, 12); g.fillStyle = '#00000030'; g.fillRect(96, 124, 72, 4); g.fillStyle = '#3a2a1a'; g.font = '13px Nunito, sans-serif'; g.fillText(BELTS[w][0] + ' world', 132, 160); g.font = '11px Nunito, sans-serif'; g.fillText('Respect \u00b7 Focus', 132, 182); g.fillText('Courage', 132, 198);
      // weapon rack (right): bo staffs and a pair of sticks
      g.fillStyle = '#3a2414'; g.fillRect(612, 60, 120, 10); g.fillRect(612, 196, 120, 10); g.fillStyle = '#00000030'; g.fillRect(612, 206, 120, 4);
      [['#c48a52', 630], ['#a8723f', 652], ['#d19a5f', 674], ['#8d5b2f', 696]].forEach(([col, x]) => { g.fillStyle = col; g.fillRect(x, 44, 7, 170); g.fillStyle = '#00000025'; g.fillRect(x + 5, 44, 2, 170); });
      g.fillStyle = '#e8433a'; g.fillRect(712, 90, 5, 90); g.fillRect(722, 90, 5, 90);
      if (wearOf('dojo') === 'trophy') { g.fillStyle = '#ffc83d'; g.fillStyle = '#3a2414'; g.fillRect(560, 236, 46, 6); g.fillStyle = '#ffc83d'; [[564, 22], [578, 32], [592, 22]].forEach(([x, hh]) => { g.fillRect(x + 2, 236 - hh, 6, hh); g.beginPath(); g.arc(x + 5, 236 - hh, 6, 0, Math.PI); g.fill(); }); }
      // baseboard and the floor: wood at the edges, blue/red competition mats in the middle, in perspective
      g.fillStyle = '#2b1a0f'; g.fillRect(0, 254, W, 10);
      const T = 262, VX = 400, VY = 40, at = (x, y) => VX + (x - VX) * (y - VY) / (H - VY);
      gr = g.createLinearGradient(0, T, 0, H); gr.addColorStop(0, '#8a5a32'); gr.addColorStop(1, '#5a3618'); g.fillStyle = gr; g.fillRect(0, T, W, H - T);
      g.strokeStyle = '#00000028'; g.lineWidth = 1.5; for (let x = -800; x < 1600; x += 60) { g.beginPath(); g.moveTo(at(x, T), T); g.lineTo(x, H); g.stroke(); }
      const mL = -40, mR = 840, rows = [T + 6, 290, 326, 372, H + 40];
      for (let r = 0; r < rows.length - 1; r++) { const y0 = rows[r], y1 = rows[r + 1]; for (let k = 0; k < 8; k++) { const x0 = mL + (mR - mL) * k / 8, x1 = mL + (mR - mL) * (k + 1) / 8;
        g.fillStyle = (r === 0 || k === 0 || k === 7) ? '#c8352f' : ((k + r) % 2 ? '#2f63c9' : '#2a58b6'); g.beginPath(); g.moveTo(at(x0, y0), y0); g.lineTo(at(x1, y0), y0); g.lineTo(at(x1, y1), y1); g.lineTo(at(x0, y1), y1); g.fill();
        g.strokeStyle = '#00000030'; g.lineWidth = 1; g.stroke(); } }
      // light from the window across the floor (day) or a cool glow (night)
      g.save(); g.globalCompositeOperation = 'lighter'; const lc = S.day ? (S.warm ? '255,170,90' : '255,236,190') : '150,180,255';
      gr = g.createLinearGradient(0, WY, 0, H); gr.addColorStop(0, 'rgba(' + lc + ',.16)'); gr.addColorStop(1, 'rgba(' + lc + ',0)'); g.fillStyle = gr;
      g.beginPath(); g.moveTo(WX + 10, WY + WH); g.lineTo(WX + WW - 10, WY + WH); g.lineTo(WX + WW + 120, H); g.lineTo(WX - 60, H); g.fill();
      gr = g.createRadialGradient(VX, 330, 10, VX, 330, 230); gr.addColorStop(0, 'rgba(' + lc + ',.18)'); gr.addColorStop(1, 'rgba(' + lc + ',0)'); g.fillStyle = gr; g.fillRect(0, T, W, H - T); g.restore();
      // paper lanterns (shop item) hanging from the beams, glowing
      if (wearOf('dojo') === 'lantern') [70, 730].forEach((x) => { g.strokeStyle = '#2b1a0f'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 16); g.lineTo(x, 44); g.stroke(); const lg = g.createRadialGradient(x, 62, 4, x, 62, 50); lg.addColorStop(0, '#ffb36b88'); lg.addColorStop(1, '#ff6a3a00'); g.fillStyle = lg; g.fillRect(x - 50, 12, 100, 100); g.fillStyle = '#e8433a'; g.beginPath(); g.ellipse(x, 64, 16, 21, 0, 0, 7); g.fill(); g.fillStyle = '#2b1a0f'; g.fillRect(x - 8, 42, 16, 4); g.fillRect(x - 8, 84, 16, 4); });
      // soft vignette
      gr = g.createRadialGradient(VX, 200, 200, VX, 200, 520); gr.addColorStop(0, '#00000000'); gr.addColorStop(1, S.day ? '#00000055' : '#00000088'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      BG = c;
    }
    /** Drawn each frame over the background: what is moving outside the window, and dust in the light. Cheap (under 60 dots). */
    function bgFx(g) {
      const nowT = performance.now(), dt = Math.min(.05, FXT ? (nowT - FXT) / 1000 : .016); FXT = nowT;
      const S = SCN[BGW] || SCN[0], fx = S.fx;
      if (!FXP) { const r = rnd(BGW * 31 + 7); FXP = Array.from({ length: fx === 'rain' ? 50 : fx === 'stars' ? 26 : 22 }, () => ({ x: WX + r() * WW, y: WY + r() * WH, v: .5 + r(), p: r() * 6.28 }));
        FXP.dust = Array.from({ length: 16 }, () => ({ x: WX - 40 + r() * (WW + 120), y: WY + WH + r() * 150, v: .2 + r() * .5, p: r() * 6.28 })); }
      const t = performance.now() / 1000; g.save(); g.beginPath(); g.rect(WX, WY, WW, WH); g.clip();
      for (const d of FXP) {
        if (fx === 'rain') { d.y += 420 * d.v * dt; d.x -= 60 * dt; if (d.y > WY + WH) { d.y = WY - 10; d.x = WX + Math.random() * (WW + 40); } g.strokeStyle = '#a9c8ff88'; g.lineWidth = 1; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - 3, d.y + 10); g.stroke(); }
        else if (fx === 'snow') { d.y += 22 * d.v * dt; d.x += Math.sin(t + d.p) * 10 * dt; if (d.y > WY + WH) d.y = WY - 4; g.fillStyle = '#ffffffcc'; g.beginPath(); g.arc(d.x, d.y, 1.2 + d.v, 0, 7); g.fill(); }
        else if (fx === 'petals' || fx === 'leaves') { d.y += 26 * d.v * dt; d.x += (18 + Math.sin(t * 1.5 + d.p) * 22) * dt; if (d.y > WY + WH || d.x > WX + WW + 6) { d.y = WY - 6; d.x = WX - 10 + Math.random() * WW * .7; }
          g.fillStyle = fx === 'petals' ? '#ffc6dc' : (BGW === 3 ? '#79c46e' : '#e8742a'); g.beginPath(); g.ellipse(d.x, d.y, 3, 1.8, t * 2 + d.p, 0, 7); g.fill(); }
        else if (fx === 'stars') { g.fillStyle = 'rgba(255,255,255,' + (.35 + .65 * Math.abs(Math.sin(t * 1.3 + d.p))) + ')'; g.fillRect(d.x, d.y * .6 + WY * .4, 1.6, 1.6); }
        else if (fx === 'fireflies') { const x = d.x + Math.sin(t * .7 + d.p) * 10, y = WY + WH * .55 + (d.y - WY) * .4 + Math.cos(t * .9 + d.p) * 8; g.fillStyle = 'rgba(255,220,120,' + (.3 + .7 * Math.abs(Math.sin(t * 2 + d.p))) + ')'; g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); }
        else if (fx === 'birds' && d.v > 1.2) { const x = WX + ((d.x - WX + t * 22 * d.v) % (WW + 40)) - 20, y = WY + 30 + (d.y - WY) * .3, f = Math.sin(t * 8 + d.p) * 3; g.strokeStyle = '#2a2a3a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 5, y - f); g.lineTo(x, y); g.lineTo(x + 5, y - f); g.stroke(); }
      }
      g.restore();
      if (S.day) for (const d of FXP.dust) { d.y -= 6 * d.v * dt; d.x += Math.sin(t * .6 + d.p) * 4 * dt; if (d.y < WY + WH) d.y = WY + WH + 150; g.fillStyle = 'rgba(255,240,200,' + (.25 + .3 * Math.sin(t + d.p)) + ')'; g.fillRect(d.x, d.y, 1.5, 1.5); }
    }
    const MOVES = { punch: { dur: .2, reach: 64, dmg: 10, at: .45 }, kick: { dur: .3, reach: 78, dmg: 15, at: .5 }, jab: { dur: .15, reach: 62, dmg: 8, at: .4 } }; // 9 Dec 2026: quicker and harder hitting (fights were too slow)
    const SPM = { kick: { dur: .42, reach: 90, dmg: 24 }, jab: { dur: .5, reach: 70, dmg: 10, multi: 3 }, power: { dur: .45, reach: 76, dmg: 30 }, spin: { dur: .55, reach: 92, dmg: 27 }, counter: { dur: .5, reach: 76, dmg: 24 }, fly: { dur: .6, reach: 120, dmg: 32 }, combo: { dur: .7, reach: 86, dmg: 12, multi: 3 } };
    const mkF = (c, x, f, belt, cpu) => ({ c, x, y: 0, vy: 0, f, belt, hp: 100, max: 100, act: 'idle', t: 0, dur: 0, cd: 0, meter: 0, cpu, blocking: false, wt: 0, dash: 0, combo: 0, lastHit: -9, best: 0, taken: 0 });
    /* 9 Dec 2026 (Tate: better phone controls): a thumb joystick (drag left/right to move, flick up to jump, flick fast sideways to dash),
       big arcade buttons on the right that work at the same time as the joystick, a buzz on each press where the phone allows it, and a
       full-screen button (landscape on phones, controls over the fight). */
    const padHtml = (block) => '<div class="dq-pad2"><div class="dq-joy" id="dqJoy"><div class="base" id="dqBase"><i class="ar l">&#9664;</i><i class="ar r">&#9654;</i><i class="ar u">&#9650;</i><i class="knob" id="dqKnob"></i></div><span>Drag to move. Flick up to jump, flick fast to dash.</span></div>' +
      '<div class="dq-acts"><button class="dq-a s off" id="dqSp" data-k="special">Special</button><button class="dq-a kk" data-k="kick">Kick</button>' + (block ? '<button class="dq-a bl" data-k="block">Block</button>' : '') + '<button class="dq-a d" data-k="dash">Dash</button><button class="dq-a p" data-k="punch">Punch</button></div></div>';
    const fsBtn = '<button class="dq-fs" id="dqFs" aria-label="Full screen">&#x26F6;</button>';
    const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (x) {} };
    function wirePad(S, press) {
      stage.querySelectorAll('.dq-a').forEach((b) => { const k = b.dataset.k;
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('dn'); buzz(8); press(k, true); try { b.setPointerCapture(e.pointerId); } catch (x) {} });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => b.addEventListener(ev, () => { b.classList.remove('dn'); S.keys[k] = false; }));
        b.addEventListener('contextmenu', (e) => e.preventDefault()); });
      const joy = $('dqJoy'), base = $('dqBase'), knob = $('dqKnob'); let J = null;
      const dir = (d) => { const was = S.keys.left ? -1 : S.keys.right ? 1 : 0; if (d === was) return;
        S.keys.left = false; S.keys.right = false; if (d) { S.tap.left = S.tap.right = 0; press(d < 0 ? 'left' : 'right', true); } };
      joy.addEventListener('pointerdown', (e) => { e.preventDefault(); if (J) return; const r = joy.getBoundingClientRect();
        J = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), up: false, dashed: false };
        base.style.left = (e.clientX - r.left) + 'px'; base.style.top = (e.clientY - r.top) + 'px'; try { joy.setPointerCapture(e.pointerId); } catch (x) {} });
      joy.addEventListener('pointermove', (e) => { if (!J || e.pointerId !== J.id) return;
        const dx = e.clientX - J.x, dy = e.clientY - J.y, d = Math.hypot(dx, dy), m = Math.min(d, 42), kx = d ? dx / d * m : 0, ky = d ? dy / d * m : 0;
        knob.style.transform = 'translate(' + kx + 'px,' + ky + 'px)';
        const held = S.keys.left ? -1 : S.keys.right ? 1 : 0; dir(Math.abs(dx) > (held ? 10 : 16) ? Math.sign(dx) : 0);
        if (!J.dashed && Math.abs(dx) > 52 && performance.now() - J.t < 170) { J.dashed = true; buzz(12); press('dash', true); } // a fast flick sideways
        if (dy < -38 && !J.up) { J.up = true; buzz(8); press('jump', true); S.keys.jump = false; }
        if (dy > -18) J.up = false; });
      const end = (e) => { if (!J || e.pointerId !== J.id) return; J = null; dir(0); knob.style.transform = ''; base.style.left = ''; base.style.top = ''; };
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => joy.addEventListener(ev, end));
      const fs = $('dqFs'); if (fs) fs.onclick = () => full(!stage.classList.contains('dq-full'));
      if (matchMedia('(pointer:coarse)').matches && innerWidth > innerHeight && innerHeight < 520) full(true); // a phone already sideways: straight to full screen
    }
    function full(on) {
      stage.classList.toggle('dq-full', on); document.documentElement.style.overflow = on ? 'hidden' : '';
      try { if (on && stage.requestFullscreen && !document.fullscreenElement) stage.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
        if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (x) {}
      if (fight && fight.cv) { const w = fight.cv.clientWidth; if (w) { const dpr = Math.min(2, window.devicePixelRatio || 1); fight.cv.width = Math.round(w * dpr); fight.cv.height = Math.round(w / 2 * dpr); } }
    }
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && stage.classList.contains('dq-full') && !matchMedia('(pointer:coarse)').matches) full(false); });
    function startFight(L) {
      const me = charOf(local.fighter), spOk = MOVEBELT[me.sp] <= G.belt, oc = { name: L.name, gi: L.gi, band: L.boss ? '#e8433a' : '#888', spd: L.dummy ? 0 : 2 + L.d * 3, pow: 2 + L.d * 3, def: 2 + L.d * 3, sp: 'kick' };
      drawBG(L.w);
      stage.innerHTML = '<div class="dq-arena"><canvas width="800" height="400"></canvas><div class="dq-hud"><div class="dq-hp"><div class="n">' + esc(me.name) + '</div><div class="bar"><i id="dqH1" style="width:100%"></i></div><div class="dq-meter"><i id="dqM" style="width:0"></i></div></div><div class="dq-clock" id="dqClock">45</div><div class="dq-hp r"><div class="n">' + esc(L.name) + '</div><div class="bar"><i id="dqH2" style="width:100%"></i></div></div></div>' + fsBtn + '<div class="dq-over" id="dqOver" hidden></div></div>' +
        padHtml(true) +
        '<p class="sub" style="margin:8px 0 0">' + (L.kind === 'level' ? 'Level ' + L.n : L.kind === 'daily' ? 'Daily challenge' : L.kind === 'boss' ? 'Boss level' : 'Bonus level ' + L.n) + '. Flick the joystick (or dash) to zip in. Hit fast for combos and grab the glowing orbs. Tap the square for full screen. Keys: arrows, A punch, S kick, D block, F special, Shift dash. Special: ' + esc(MOVENAME[spOk ? me.sp : 'kick']) + (spOk ? '' : ' (' + esc(MOVENAME[me.sp]) + ' needs a ' + BELTS[MOVEBELT[me.sp]][0] + ' belt)') + '.</p>';
      const cv = stage.querySelector('canvas'), g = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
      const size = () => { const w = cv.clientWidth || 800; cv.width = Math.round(w * dpr); cv.height = Math.round(w / 2 * dpr); };
      size(); const ro = new ResizeObserver(size); ro.observe(cv);
      const F = { L, keys: {}, a: mkF({ ...me, sp: spOk ? me.sp : 'kick' }, 220, 1, beltFor(me), false), b: mkF(oc, 580, -1, L.belt, true), time: 45, sparks: [], fx: [], orbs: [], orbT: 5, hs: 0, intro: 1.1, slow: 0, clock: 0, tap: {}, shake: 0, end: null, t0: performance.now(), last: performance.now(), ro, g, cv };
      F.b.hp = F.b.max = L.hp; fight = F;
      const press = (k, on) => { if (on && (k === 'left' || k === 'right')) { const n = performance.now(); if (n - (F.tap[k] || 0) < 260) dash(F.a, k === 'right' ? 1 : -1, F); F.tap[k] = n; }
        if (on && k === 'dash') { dash(F.a, F.keys.left ? -1 : F.keys.right ? 1 : F.a.f, F); return; }
        F.keys[k] = on; if (on && ['punch', 'kick', 'special', 'jump'].includes(k)) act(F.a, k, F); };
      wirePad(F, press);
      const KM = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', a: 'punch', s: 'kick', d: 'block', f: 'special', A: 'punch', S: 'kick', D: 'block', F: 'special', Shift: 'dash' };
      F.kd = (e) => { const m = KM[e.key]; if (!m || e.target.tagName === 'INPUT') return; e.preventDefault(); if (!e.repeat) press(m, true); else F.keys[m] = true; };
      F.ku = (e) => { const m = KM[e.key]; if (m) F.keys[m] = false; };
      addEventListener('keydown', F.kd); addEventListener('keyup', F.ku);
      F.raf = requestAnimationFrame(loop);
    }
    function dash(p, dir, F) { if (F.end || F.intro > 0 || p.dash > 0 || p.act === 'down' || p.act === 'hit') return; p.dash = .16; p.dd = dir; p.dur = 0; p.act = 'walk'; beep(520, .04); }
    function act(p, k, F) {
      if (F.end || F.intro > 0 || p.act === 'down' || (p.dur && p.t < p.dur) || p.cd > 0) return;
      if (k === 'jump') { if (p.y === 0) p.vy = 9; return; }
      if (k === 'special') { if (p.meter < 100) return; p.meter = 0; const mv = SPM[p.c.sp] || SPM.kick; p.act = p.c.sp; p.t = 0; p.dur = mv.dur; p.hits = 0; p.mv = { ...mv, sp: 1 }; return; }
      const mv = MOVES[k === 'punch' && p.c.spd >= 4 ? 'jab' : k]; p.act = k; p.t = 0; p.dur = mv.dur * (1.15 - p.c.spd * .05); p.hits = 0; p.mv = mv;
    }
    function loop(now) { const F = fight; if (!F) return; let dt = Math.min(.05, (now - F.last) / 1000); F.last = now;
      if (F.hs > 0) { F.hs -= dt; dt = 0; } // hit-stop: a tiny freeze on each hit
      if (F.slow > 0) { F.slow -= dt; dt *= .3; } // K.O. in slow motion
      F.fx = F.fx.filter((x) => (x.t -= Math.max(dt, .016)) > 0);
      if (F.intro > 0) F.intro -= dt; else if (!F.end) step(F, dt); else if (F.slow > 0) { for (const p of [F.a, F.b]) { if (p.y > 0 || p.vy > 0) { p.y += p.vy; p.vy -= 28 * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } } } }
      render(F); F.raf = requestAnimationFrame(loop); }
    function step(F, dt) {
      F.time -= dt; const A = F.a, B = F.b, L = F.L;
      for (const p of [A, B]) { const q = p === A ? B : A; p.cd = Math.max(0, p.cd - dt); if (p.act !== 'down') p.f = q.x > p.x ? 1 : -1;
        if (p.y > 0 || p.vy > 0) { p.y += p.vy; p.vy -= 28 * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
        if (p.dur) { p.t += dt; const mv = p.mv, fr = p.t / p.dur, multi = mv.multi || 1;
          for (let h = p.hits; h < multi; h++) { const at = mv.sp ? (h + .5) / multi : mv.at; if (fr >= at) { p.hits = h + 1; strike(p, q, mv, F); } else break; }
          if (p.t >= p.dur) { p.dur = 0; p.act = 'idle'; p.cd = .08; } }
        if (p.act === 'hit' && (p.ht -= dt) <= 0) p.act = 'idle'; }
      F.clock += dt;
      for (const p of [A, B]) if (p.dash > 0) { p.dash -= dt; p.x += p.dd * 900 * dt; F.fx.push({ ghost: 1, x: p.x, y: p.y, f: p.f, c: p.c, t: .12 }); if (p.dash <= 0) p.act = 'idle'; }
      A.blocking = !!F.keys.block && !A.dur;
      if (!A.dur && !A.blocking && A.act !== 'hit') { const mv = (F.keys.right ? 1 : 0) - (F.keys.left ? 1 : 0); A.x += mv * (2.6 + A.c.spd * .7) * 60 * dt; A.act = mv ? 'walk' : 'idle'; if (mv) A.wt += dt; }
      const dist = Math.abs(A.x - B.x);
      if (!L.dummy && !B.dur && B.act !== 'hit') {
        B.blocking = !!A.dur && dist < 110 && (B.blocking || Math.random() < L.d * .12);
        if (!B.blocking && B.dash <= 0) { if (dist > 220 && Math.random() < dt * (.4 + L.d)) dash(B, B.f, F);
          else if (dist > 90 && dist < 170 && B.y === 0 && Math.random() < dt * L.d * .8) { B.vy = 9; act(B, 'kick', F); } // jump-kick in
          else if (dist > 70) { B.x += B.f * (2 + L.d * 3) * 60 * dt; B.act = 'walk'; B.wt += dt; }
          else { B.act = 'idle'; if (Math.random() < dt * (.6 + L.d * 2.4)) act(B, B.meter >= 100 ? 'special' : Math.random() < .5 ? 'punch' : 'kick', F); else if (Math.random() < dt * .6) B.x -= B.f * 30; } }
      }
      for (const p of [A, B]) p.x = Math.max(60, Math.min(W - 60, p.x));
      if (Math.abs(A.x - B.x) < 44) { const push = (44 - Math.abs(A.x - B.x)) / 2, sg = A.x < B.x ? -1 : 1; A.x += sg * push; B.x -= sg * push; }
      // power-up orbs: grab them for health or a full special
      if ((F.orbT -= dt) <= 0) { F.orbT = 6 + Math.random() * 4; F.orbs.push({ x: 120 + Math.random() * (W - 240), y: -20, k: Math.random() < .5 ? 'hp' : 'sp', t: 7 }); }
      F.orbs = F.orbs.filter((o) => { o.y = Math.min(FLOOR - 30, o.y + 260 * dt); o.t -= dt; if (Math.abs(o.x - A.x) < 40 && A.y < 90 && o.y > FLOOR - 140) { if (o.k === 'hp') A.hp = Math.min(A.max, A.hp + 18); else A.meter = 100; F.fx.push({ x: o.x, y: FLOOR - 150, t: .9, txt: o.k === 'hp' ? '+HEALTH' : 'SPECIAL READY', c: o.k === 'hp' ? '#5ee08a' : '#ffc83d', big: 1 }); beep(990, .08); return false; } return o.t > 0; });
      F.sparks = F.sparks.filter((s) => (s.t -= dt) > 0); F.shake = Math.max(0, F.shake - dt * 30);
      $('dqH1').style.width = Math.max(0, A.hp / A.max * 100) + '%'; $('dqH2').style.width = Math.max(0, B.hp / B.max * 100) + '%'; $('dqM').style.width = A.meter + '%'; $('dqSp').classList.toggle('off', A.meter < 100); $('dqClock').textContent = Math.max(0, Math.ceil(F.time));
      if (A.hp <= 0 || B.hp <= 0 || F.time <= 0) finish(F, B.hp <= 0 || (F.time <= 0 && A.hp / A.max > B.hp / B.max));
    }
    function strike(p, q, mv, F) {
      if (Math.abs(p.x - q.x) > mv.reach + 10 || q.act === 'down' || Math.abs(p.y - q.y) > 60) return;
      let dmg = mv.dmg * (.7 + p.c.pow * .12) * (1.15 - q.c.def * .07);
      const now = F.clock; p.combo = now - p.lastHit < .9 ? p.combo + 1 : 1; p.lastHit = now; p.best = Math.max(p.best, p.combo); dmg *= 1 + Math.min(p.combo - 1, 6) * .12;
      if (q.blocking && !(mv.sp && p.act === 'counter')) { dmg *= .2; p.combo = 0; F.sparks.push({ x: q.x - q.f * 20, y: FLOOR - 100, t: .2, c: '#9fd2ff' }); }
      else { q.act = 'hit'; q.ht = .22; q.dur = 0; q.x += p.f * (mv.sp ? 26 : 12); F.shake = mv.sp ? 8 : 3; F.sparks.push({ x: q.x - q.f * 14, y: FLOOR - 90 - Math.random() * 30, t: .25, c: mv.sp ? '#ffc83d' : '#fff' }); }
      q.hp -= dmg; q.taken += dmg; p.meter = Math.min(100, p.meter + (mv.sp ? 0 : 22)); q.meter = Math.min(100, q.meter + 6); beep(mv.sp ? 180 : 320 + Math.min(p.combo, 6) * 40, .06);
      if (!q.blocking) { F.hs = mv.sp ? .12 : .05; F.fx.push({ x: q.x, y: FLOOR - 150 - Math.random() * 20, t: .7, txt: String(Math.round(dmg)), c: mv.sp ? '#ffc83d' : '#fff' });
        if (p.combo >= 3) F.fx.push({ x: p.cpu ? W - 150 : 150, y: 120, t: .8, txt: p.combo + ' HIT COMBO!', c: p.cpu ? '#ff9a92' : '#ffc83d', big: 1, key: p.cpu ? 'cb' : 'ca' }); }
    }
    function drawFig(g, p, F) {
      const kind = p.act === 'walk' ? 'walk' : p.blocking ? 'block' : p.act, prog = kind === 'walk' ? p.wt : p.dur ? p.t / p.dur : 0, P = pose(kind, prog), sc = 1.15;
      const m = (pt) => [p.x + pt[0] * sc * p.f, FLOOR + pt[1] * sc - (P.lift + p.y) * sc], seg = (a, b, bd) => { const A = m(a), B = m(b), K = limb(A, B, bd * sc * p.f); g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo(K[0], K[1], B[0], B[1]); g.stroke(); };
      g.fillStyle = '#0005'; g.beginPath(); g.ellipse(p.x, FLOOR + 4, 34, 7, 0, 0, 7); g.fill();
      if (p.cpu && F.L.dummy) { g.fillStyle = '#c49a6c'; g.fillRect(p.x - 16, FLOOR - 120, 32, 120); g.fillStyle = '#8a6440'; g.fillRect(p.x - 22, FLOOR - 8, 44, 8); g.fillStyle = '#e8433a'; g.beginPath(); g.arc(p.x, FLOOR - 92, 10, 0, 7); g.fill(); return; }
      const boss = p.cpu && (F.L.boss || p.boss);
      paintFig(g, p.c, P, m, sc, p.f, p.belt, { boss, shadow: !!p.c.shadow, hurt: p.act === 'hit' || p.act === 'down', t: F.clock || 0 });
    }
    function render(F) {
      const g = F.g, k = F.cv.width / W; g.setTransform(k, 0, 0, k, (Math.random() - .5) * F.shake * k, 0); g.drawImage(BG, 0, 0); bgFx(g);
      for (const x of F.fx) if (x.ghost) { g.globalAlpha = x.t * 3; drawFig(g, { ...(x.c === F.a.c ? F.a : F.b), x: x.x, act: 'walk', dur: 0, blocking: false }, F); g.globalAlpha = 1; }
      drawFig(g, F.b, F); drawFig(g, F.a, F);
      for (const o of F.orbs) { const gl = 10 + Math.sin(F.clock * 8) * 4; g.fillStyle = o.k === 'hp' ? '#5ee08a' : '#ffc83d'; g.shadowColor = g.fillStyle; g.shadowBlur = gl; g.beginPath(); g.arc(o.x, o.y, 13, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#0008'; g.font = '900 14px system-ui'; g.textAlign = 'center'; g.fillText(o.k === 'hp' ? '+' : '\u2605', o.x, o.y + 5); }
      for (const s of F.sparks) { g.fillStyle = s.c; g.globalAlpha = Math.min(1, s.t * 4); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 8 : 20; g.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); } g.fill(); g.globalAlpha = 1; }
      const seen = {}; g.textAlign = 'center';
      for (let i = F.fx.length - 1; i >= 0; i--) { const x = F.fx[i]; if (x.ghost || !x.txt) continue; if (x.key) { if (seen[x.key]) continue; seen[x.key] = 1; }
        g.globalAlpha = Math.min(1, x.t * 3); g.font = (x.big ? '900 30px ' : '900 22px ') + '"Lilita One",system-ui,sans-serif'; g.lineWidth = 5; g.strokeStyle = '#000a'; const yy = x.y - (x.big ? 0 : (0.7 - x.t) * 60);
        g.strokeText(x.txt, x.x, yy); g.fillStyle = x.c; g.fillText(x.txt, x.x, yy); g.globalAlpha = 1; }
      const banner = (t, c) => { g.font = '900 64px "Lilita One",system-ui,sans-serif'; g.lineWidth = 8; g.strokeStyle = '#000b'; g.strokeText(t, W / 2, 190); g.fillStyle = c; g.fillText(t, W / 2, 190); };
      if (F.intro > 0) banner(F.intro > .45 ? 'READY...' : 'FIGHT!', F.intro > .45 ? '#fff' : '#ffc83d');
      if (F.end && F.end.text) banner(F.end.text, F.end.win ? '#ffc83d' : '#ff9a92');
      if (F.end && F.end.perfect) { g.font = '900 30px "Lilita One",system-ui,sans-serif'; g.fillStyle = '#5ee08a'; g.strokeText('PERFECT!', W / 2, 240); g.fillText('PERFECT!', W / 2, 240); }
    }
    async function finish(F, win) {
      const ko = F.a.hp <= 0 || F.b.hp <= 0; F.end = { win, text: ko ? 'K.O.!' : 'TIME!', perfect: win && F.a.taken === 0 }; F.slow = ko ? .9 : 0; if (!win) F.a.act = 'down'; else { F.b.act = 'down'; F.a.act = 'cheer'; F.a.dur = 0; }
      const L = F.L, score = win ? (F.a.hp / F.a.max > .66 ? 3 : F.a.hp / F.a.max > .33 ? 2 : 1) : 0;
      if (win) { beep(660, .12); setTimeout(() => beep(880, .18), 130); }
      const r = await save(L, win, score);
      setTimeout(() => { const ov = $('dqOver'); if (!ov) return; ov.hidden = false;
        const nxt = L.kind === 'level' && win && L.n < (G.worlds[L.w] || 0);
        ov.innerHTML = '<div><h2>' + (win ? 'You win!' : 'Good try!') + '</h2><p style="font-weight:800;margin:6px 0 4px">' + (win ? '&#9733;'.repeat(score) + ' &nbsp;+' + (L.coins + (L.kind === 'daily' ? 40 : 0)) + ' coins' : '+2 coins. Practise in class and come back stronger!') + '</p>' + (win && F.a.best >= 3 ? '<p style="margin:0">Best combo: ' + F.a.best + ' hits' + (F.end.perfect ? ' &middot; Perfect!' : '') + '</p>' : '') + (r && r.stars ? '<p style="color:var(--gold);font-weight:800">+' + r.stars + ' AMA Star' + (r.stars === 1 ? '' : 's') + '!</p>' : '') +
          '<p style="margin-top:14px">' + (nxt ? '<button class="dq-btn gold" id="dqNx">Next level</button> ' : '') + '<button class="dq-btn alt" id="dqAgain">Play again</button> <button class="dq-btn alt" id="dqMap">Map</button></p></div>';
        $('dqMap').onclick = () => go('play'); $('dqAgain').onclick = () => { stop(); startFight(L); };
        if (nxt) $('dqNx').onclick = () => { stop(); const N = levelOf(L.w, L.n + 1, 'level'); if (N.quiz) quiz(N); else startFight(N); };
      }, F.slow > 0 ? 1100 : 450);
    }
    /* ---------- 9 Dec 2026: Dojo Rush, an endless crowd brawl (our own mode): waves of shadow fighters from both sides,
       combos, enemies sent flying into each other, slow motion on the last one of a wave. Best score kept on this device only. ---------- */
    const RUSH_GI = ['#2b2b3a', '#3a2440', '#1f3346', '#40302a', '#263a2a'];
    function startRush() {
      const me = charOf(local.fighter), spOk = MOVEBELT[me.sp] <= G.belt, best = local.rush || { score: 0, wave: 0 };
      drawBG(G.belt);
      stage.innerHTML = '<div class="dq-arena"><canvas width="800" height="400"></canvas><div class="dq-hud"><div class="dq-hp"><div class="n">' + esc(me.name) + '</div><div class="bar"><i id="dqH1" style="width:100%"></i></div><div class="dq-meter"><i id="dqM" style="width:0"></i></div></div><div class="dq-clock" id="dqClock">0</div><div class="dq-hp r"><div class="n" id="dqWv">Wave 1</div><div class="bar"><i id="dqH2" style="width:100%;background:#9fd2ff"></i></div></div></div>' + fsBtn + '<div class="dq-over" id="dqOver" hidden></div></div>' +
        padHtml(false) +
        '<p class="sub" style="margin:8px 0 0">Dojo Rush: fighters come from both sides. Turn and hit whoever is closest, keep your combo going and send them flying into each other. Dash to dodge. Keys: arrows, A punch, S kick, F special, Shift dash.' + (best.score ? ' Your best: ' + best.score + ' (wave ' + best.wave + ').' : '') + '</p>';
      const cv = stage.querySelector('canvas'), g = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
      const size = () => { const w = cv.clientWidth || 800; cv.width = Math.round(w * dpr); cv.height = Math.round(w / 2 * dpr); };
      size(); const ro = new ResizeObserver(size); ro.observe(cv);
      const R = { rush: 1, L: { dummy: false, boss: false }, keys: {}, a: mkF({ ...me, sp: spOk ? me.sp : 'kick' }, W / 2, 1, beltFor(me), false), en: [], wave: 0, left: 0, spawnT: 0, brk: 0, score: 0, ko: 0, chain: 0,
        sparks: [], fx: [], orbs: [], hs: 0, intro: 1.1, slow: 0, clock: 0, tap: {}, shake: 0, end: null, last: performance.now(), ro, g, cv, best };
      fight = R; rushWave(R);
      const press = (k, on) => { if (on && (k === 'left' || k === 'right')) { const n = performance.now(); if (n - (R.tap[k] || 0) < 260) dash(R.a, k === 'right' ? 1 : -1, R); R.tap[k] = n; }
        if (on && k === 'dash') { dash(R.a, R.keys.left ? -1 : R.keys.right ? 1 : R.a.f, R); return; }
        R.keys[k] = on; if (on && (k === 'left' || k === 'right') && !R.a.dur) R.a.f = k === 'right' ? 1 : -1;
        if (on && ['punch', 'kick', 'special', 'jump'].includes(k)) { if (k !== 'jump') { const n = rushNear(R, R.a); if (n && !R.keys.left && !R.keys.right) R.a.f = n.x > R.a.x ? 1 : -1; } act(R.a, k, R); } };
      wirePad(R, press);
      const KM = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', a: 'punch', s: 'kick', f: 'special', A: 'punch', S: 'kick', F: 'special', Shift: 'dash' };
      R.kd = (e) => { const m = KM[e.key]; if (!m || e.target.tagName === 'INPUT') return; e.preventDefault(); if (!e.repeat) press(m, true); else R.keys[m] = true; };
      R.ku = (e) => { const m = KM[e.key]; if (m) R.keys[m] = false; };
      addEventListener('keydown', R.kd); addEventListener('keyup', R.ku);
      R.raf = requestAnimationFrame(rushLoop);
    }
    function rushWave(R) { R.wave++; R.left = 4 + R.wave * 2 + (R.wave % 5 === 0 ? 1 : 0); R.total = R.left; R.spawnT = .3; R.bossDue = R.wave % 5 === 0;
      R.fx.push({ x: W / 2, y: 150, t: 1.2, txt: R.bossDue ? 'WAVE ' + R.wave + ': BIG BOSS!' : 'WAVE ' + R.wave, c: R.bossDue ? '#ff9a92' : '#9fd2ff', big: 1, key: 'wv' }); }
    function rushSpawn(R) {
      const w = R.wave, side = Math.random() < .5 ? -1 : 1, boss = R.bossDue && R.left === 1;
      const c = { name: boss ? 'Boss' : 'Shadow', shadow: 1, gi: boss ? '#5a1020' : RUSH_GI[(Math.random() * RUSH_GI.length) | 0], band: boss ? '#e8433a' : '#666', spd: 2, pow: 2 + w * .25, def: 2, sp: 'kick' };
      const e = mkF(c, side < 0 ? -30 : W + 30, -side, Math.min(7, (w / 2) | 0), true);
      e.hp = e.max = boss ? 120 + w * 12 : 18 + w * 3; e.boss = boss; e.spd = (boss ? 1.4 : 1.7 + Math.random() * .6) + w * .08; e.atk = 1 + Math.random(); e.vx = 0; e.rot = 0; e.fly = 0; e.gone = 0; e.dmgv = (boss ? 12 : 5) + w * .5;
      R.en.push(e); R.left--;
    }
    const rushNear = (R, p) => { let b = null, d = 1e9; for (const e of R.en) { if (e.fly || e.act === 'down') continue; const x = Math.abs(e.x - p.x); if (x < d) { d = x; b = e; } } return b; };
    function rushLoop(now) { const R = fight; if (!R || !R.rush) return; let dt = Math.min(.05, (now - R.last) / 1000); R.last = now;
      if (R.hs > 0) { R.hs -= dt; dt = 0; }
      if (R.slow > 0) { R.slow -= dt; dt *= .25; }
      R.fx = R.fx.filter((x) => (x.t -= Math.max(dt, .016)) > 0);
      if (R.intro > 0) R.intro -= dt; else if (!R.end) rushStep(R, dt); else rushPhysics(R, dt);
      rushRender(R); R.raf = requestAnimationFrame(rushLoop); }
    function rushLaunch(R, e, dir, pow) { e.fly = 1; e.vx = dir * (420 + pow * 9); e.vy = 7 + pow * .08; e.y = Math.max(e.y, 1); e.dur = 0; e.act = 'hit'; e.spin = dir * (8 + Math.random() * 6); }
    function rushPhysics(R, dt) { // flying fighters: arcs, spins, knock others over, then land
      for (const e of R.en) {
        if (e.fly) { e.x += e.vx * dt; e.y += e.vy; e.vy -= 26 * dt; e.rot += e.spin * dt;
          if (Math.abs(e.vx) > 250) for (const o of R.en) { if (o === e || o.fly || o.act === 'down' || Math.abs(o.x - e.x) > 34 || e.y > 120) continue;
            o.hp -= 14; R.chain++; R.score += 50 * R.chain; rushLaunch(R, o, Math.sign(e.vx), 30); e.vx *= .8; R.shake = 6; beep(220, .06);
            R.fx.push({ x: o.x, y: FLOOR - 170, t: .9, txt: R.chain > 1 ? 'CHAIN x' + R.chain + '!' : 'CHAIN!', c: '#ff7ad9', big: 1, key: 'ch' }); }
          if (e.y <= 0) { e.y = 0; e.fly = 0; e.rot = 0; R.shake = Math.max(R.shake, 4); e.act = 'down'; e.ht = e.hp <= 0 ? 1.1 : .55; if (e.hp > 0) e.x = Math.max(30, Math.min(W - 30, e.x)); } }
        else if (e.act === 'down') { e.ht -= dt; if (e.ht <= 0) { if (e.hp <= 0) e.gone = 1; else { e.act = 'idle'; e.atk = .6; } } }
      }
      const was = R.en.length; R.en = R.en.filter((e) => !e.gone && !(e.hp <= 0 && (e.x < -80 || e.x > W + 80)));
      if (R.en.length < was) R.chain = R.en.some((e) => e.fly) ? R.chain : 0;
    }
    function rushStep(R, dt) {
      const A = R.a; R.clock += dt; A.cd = Math.max(0, A.cd - dt);
      if (A.y > 0 || A.vy > 0) { A.y += A.vy; A.vy -= 28 * dt; if (A.y <= 0) { A.y = 0; A.vy = 0; } }
      if (A.dur) { A.t += dt; const mv = A.mv, fr = A.t / A.dur, multi = mv.multi || 1;
        for (let h = A.hits; h < multi; h++) { const at = mv.sp ? (h + .5) / multi : mv.at; if (fr >= at) { A.hits = h + 1; rushStrike(R, A, mv); } else break; }
        if (A.t >= A.dur) { A.dur = 0; A.act = 'idle'; A.cd = .05; } }
      if (A.act === 'hit' && (A.ht -= dt) <= 0) A.act = 'idle';
      if (A.dash > 0) { A.dash -= dt; A.x += A.dd * 900 * dt; R.fx.push({ ghost: 1, x: A.x, y: A.y, f: A.f, c: A.c, t: .12 }); if (A.dash <= 0) A.act = 'idle'; }
      if (!A.dur && A.act !== 'hit' && A.dash <= 0) { const mv = (R.keys.right ? 1 : 0) - (R.keys.left ? 1 : 0); A.x += mv * (3 + A.c.spd * .7) * 60 * dt; A.act = mv ? 'walk' : 'idle'; if (mv) { A.wt += dt; A.f = mv; } }
      A.x = Math.max(40, Math.min(W - 40, A.x));
      if (R.clock - A.lastHit > 1.4 && A.combo) A.combo = 0;
      // waves: up to 3 + wave/3 on screen, a short breather and some health between waves
      const live = R.en.filter((e) => e.hp > 0).length;
      if (R.left > 0 && (R.spawnT -= dt) <= 0 && live < Math.min(7, 3 + ((R.wave / 3) | 0))) { rushSpawn(R); R.spawnT = Math.max(.35, 1.1 - R.wave * .05); }
      if (R.left === 0 && !R.en.length) { if (!R.brk) { R.brk = 1.6; A.hp = Math.min(A.max, A.hp + 20); R.score += 200 * R.wave; R.fx.push({ x: W / 2, y: 150, t: 1.4, txt: 'WAVE CLEAR! +' + 200 * R.wave, c: '#ffc83d', big: 1, key: 'wv' }); beep(660, .1); setTimeout(() => beep(880, .15), 120); }
        else if ((R.brk -= dt) <= 0) { R.brk = 0; rushWave(R); } }
      let attackers = R.en.filter((e) => e.dur).length;
      for (const e of R.en) {
        if (e.fly || e.act === 'down' || e.hp <= 0) continue;
        if (e.act === 'hit') { if ((e.ht -= dt) <= 0) e.act = 'idle'; continue; }
        const d = A.x - e.x; e.f = d > 0 ? 1 : -1; e.atk -= dt;
        if (e.dur) { e.t += dt; if (!e.hits && e.t / e.dur >= e.mv.at) { e.hits = 1;
            if (Math.abs(A.x - e.x) < e.mv.reach + 8 && A.dash <= 0 && A.act !== 'down' && Math.abs(A.y - e.y) < 60) { A.hp -= e.dmgv; A.taken += e.dmgv; A.act = 'hit'; A.ht = .2; A.dur = 0; A.combo = 0; A.x += e.f * 16; R.shake = 5; R.hs = .04; beep(140, .08);
              R.sparks.push({ x: A.x - e.f * 10, y: FLOOR - 95, t: .25, c: '#ff9a92' }); } }
          if (e.t >= e.dur) { e.dur = 0; e.act = 'idle'; e.atk = Math.max(.5, 1.5 - R.wave * .06) + Math.random() * .6; } continue; }
        if (Math.abs(d) > 60) { e.x += e.f * e.spd * 60 * dt; e.act = 'walk'; e.wt += dt; }
        else { e.act = 'idle'; if (e.atk <= 0 && attackers < 2 + ((R.wave / 4) | 0)) { e.act = Math.random() < .6 || e.boss ? 'punch' : 'kick'; e.t = 0; e.hits = 0; e.mv = e.act === 'kick' ? { dur: .5, reach: 74, at: .6 } : { dur: .42, reach: 64, at: .6 }; e.dur = e.mv.dur; attackers++; } }
      }
      for (let i = 0; i < R.en.length; i++) for (let j = i + 1; j < R.en.length; j++) { const p = R.en[i], q = R.en[j]; if (p.fly || q.fly || p.act === 'down' || q.act === 'down') continue; const dd = q.x - p.x; if (Math.abs(dd) < 30) { const s = dd >= 0 ? 1 : -1, push = (30 - Math.abs(dd)) / 2; p.x -= s * push; q.x += s * push; } }
      rushPhysics(R, dt);
      R.orbs = R.orbs.filter((o) => { o.y = Math.min(FLOOR - 30, o.y + 260 * dt); o.t -= dt; if (Math.abs(o.x - A.x) < 40 && A.y < 90 && o.y > FLOOR - 140) { A.hp = Math.min(A.max, A.hp + 15); R.fx.push({ x: o.x, y: FLOOR - 150, t: .9, txt: '+HEALTH', c: '#5ee08a', big: 1 }); beep(990, .08); return false; } return o.t > 0; });
      R.sparks = R.sparks.filter((s) => (s.t -= dt) > 0); R.shake = Math.max(0, R.shake - dt * 30);
      $('dqH1').style.width = Math.max(0, A.hp / A.max * 100) + '%'; $('dqM').style.width = A.meter + '%'; $('dqSp').classList.toggle('off', A.meter < 100); $('dqClock').textContent = R.score;
      $('dqWv').textContent = 'Wave ' + R.wave; $('dqH2').style.width = Math.max(0, (R.left + R.en.filter((e) => e.hp > 0).length) / R.total * 100) + '%';
      if (A.hp <= 0) rushOver(R);
    }
    function rushStrike(R, p, mv) {
      let hit = 0;
      for (const e of R.en) {
        if (e.fly || e.act === 'down' || e.hp <= 0) continue;
        const d = (e.x - p.x) * p.f; if (d < -24 || d > mv.reach + 12 || Math.abs(p.y - e.y) > 70) continue;
        hit++; p.combo = R.clock - p.lastHit < 1.2 ? p.combo + 1 : 1; p.lastHit = R.clock; p.best = Math.max(p.best, p.combo);
        const dmg = mv.dmg * (.8 + p.c.pow * .12) * (1 + Math.min(p.combo, 20) * .05) * (e.boss ? .7 : 1); e.hp -= dmg; R.score += Math.round(10 * (1 + p.combo * .25));
        R.sparks.push({ x: e.x - e.f * 12, y: FLOOR - 90 - Math.random() * 30, t: .25, c: mv.sp ? '#ffc83d' : '#fff' });
        R.fx.push({ x: e.x, y: FLOOR - 150 - Math.random() * 20, t: .6, txt: String(Math.round(dmg)), c: mv.sp ? '#ffc83d' : '#fff' });
        const fin = e.hp <= 0 || (mv.sp && !e.boss) || (p.act === 'kick' && p.combo % 5 === 0 && !e.boss);
        if (fin) { rushLaunch(R, e, p.f, mv.dmg + (e.hp <= 0 ? 10 : 0)); R.chain = 0;
          if (e.hp <= 0) { R.ko++; R.score += e.boss ? 1000 : 100; if (Math.random() < .12) R.orbs.push({ x: e.x, y: FLOOR - 120, t: 6 });
            if (R.left === 0 && !R.en.some((o) => o !== e && o.hp > 0)) { R.slow = 1.1; R.fx.push({ x: W / 2, y: 110, t: 1.6, txt: 'FINISH!', c: '#ffc83d', big: 1, key: 'fin' }); } } }
        else { e.act = 'hit'; e.ht = .25; e.dur = 0; e.x += p.f * (mv.sp ? 30 : 14); }
        if (!mv.multi && !mv.sp && hit >= 3) break;
      }
      if (hit) { p.meter = Math.min(100, p.meter + (mv.sp ? 0 : 14 * hit)); R.hs = mv.sp ? .1 : .04; R.shake = mv.sp ? 8 : 3; beep(mv.sp ? 180 : 300 + Math.min(p.combo, 10) * 30, .05);
        if (p.combo >= 3) R.fx.push({ x: 150, y: 120, t: .9, txt: p.combo + ' HITS!', c: p.combo >= 20 ? '#ff7ad9' : p.combo >= 10 ? '#ff9a3d' : '#ffc83d', big: 1, key: 'ca' }); }
    }
    function rushRender(R) {
      const g = R.g, k = R.cv.width / W; g.setTransform(k, 0, 0, k, (Math.random() - .5) * R.shake * k, 0); g.drawImage(BG, 0, 0); bgFx(g);
      if (R.slow > 0) { g.fillStyle = 'rgba(20,10,40,.25)'; g.fillRect(0, 0, W, H); }
      for (const x of R.fx) if (x.ghost) { g.globalAlpha = x.t * 3; drawFig(g, { ...R.a, x: x.x, act: 'walk', dur: 0, blocking: false }, R); g.globalAlpha = 1; }
      const order = R.en.slice().sort((a, b) => (a.fly ? 1 : 0) - (b.fly ? 1 : 0));
      for (const e of order) { R.L.boss = !!e.boss; const fade = e.act === 'down' && e.hp <= 0 ? Math.min(1, e.ht * 2) : 1; g.globalAlpha = fade;
        if (e.fly) { const cy = FLOOR - e.y * 1.15 - 60; g.save(); g.translate(e.x, cy); g.rotate(e.rot); g.translate(-e.x, -cy); drawFig(g, e, R); g.restore(); } else drawFig(g, e, R);
        g.globalAlpha = 1;
        if (e.boss && e.hp > 0) { g.fillStyle = '#0008'; g.fillRect(e.x - 40, FLOOR - 200, 80, 7); g.fillStyle = '#ff5a4e'; g.fillRect(e.x - 40, FLOOR - 200, 80 * Math.max(0, e.hp / e.max), 7); } }
      R.L.boss = false; drawFig(g, R.a, R);
      for (const o of R.orbs) { g.fillStyle = '#5ee08a'; g.shadowColor = g.fillStyle; g.shadowBlur = 12; g.beginPath(); g.arc(o.x, o.y, 13, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#0008'; g.font = '900 14px system-ui'; g.textAlign = 'center'; g.fillText('+', o.x, o.y + 5); }
      for (const s of R.sparks) { g.fillStyle = s.c; g.globalAlpha = Math.min(1, s.t * 4); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 8 : 20; g.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); } g.fill(); g.globalAlpha = 1; }
      const seen = {}; g.textAlign = 'center';
      for (let i = R.fx.length - 1; i >= 0; i--) { const x = R.fx[i]; if (x.ghost || !x.txt) continue; if (x.key) { if (seen[x.key]) continue; seen[x.key] = 1; }
        g.globalAlpha = Math.min(1, x.t * 3); g.font = (x.big ? '900 30px ' : '900 22px ') + '"Lilita One",system-ui,sans-serif'; g.lineWidth = 5; g.strokeStyle = '#000a'; const yy = x.y - (x.big ? 0 : (0.6 - x.t) * 60);
        g.strokeText(x.txt, x.x, yy); g.fillStyle = x.c; g.fillText(x.txt, x.x, yy); g.globalAlpha = 1; }
      const banner = (t, c) => { g.font = '900 64px "Lilita One",system-ui,sans-serif'; g.lineWidth = 8; g.strokeStyle = '#000b'; g.strokeText(t, W / 2, 190); g.fillStyle = c; g.fillText(t, W / 2, 190); };
      if (R.intro > 0) banner(R.intro > .45 ? 'READY...' : 'RUSH!', R.intro > .45 ? '#fff' : '#ffc83d');
      if (R.end) banner('K.O.', '#ff9a92');
    }
    function rushOver(R) {
      R.end = 1; R.a.act = 'down'; R.slow = .9; beep(200, .3);
      const nb = R.score > (R.best.score || 0); if (nb) { local.rush = { score: R.score, wave: R.wave }; keep(); }
      setTimeout(() => { const ov = $('dqOver'); if (!ov || fight !== R) return; ov.hidden = false;
        ov.innerHTML = '<div><h2>' + (nb ? 'New best!' : 'Great rush!') + '</h2><p style="font-weight:800;margin:6px 0 4px">Score ' + R.score + ' &middot; Wave ' + R.wave + '</p><p style="margin:0">' + R.ko + ' knocked out &middot; best combo ' + R.a.best + ' hits</p>' +
          (!nb && R.best.score ? '<p style="margin:4px 0 0;opacity:.8">Your best: ' + R.best.score + ' (wave ' + R.best.wave + ')</p>' : '') +
          '<p style="margin-top:14px"><button class="dq-btn gold" id="dqAgain">Rush again</button> <button class="dq-btn alt" id="dqMap">Map</button></p></div>';
        $('dqMap').onclick = () => go('play'); $('dqAgain').onclick = () => { stop(); startRush(); }; }, 1200);
    }
    function stop() { if (!fight) return; cancelAnimationFrame(fight.raf); fight.ro.disconnect(); removeEventListener('keydown', fight.kd); removeEventListener('keyup', fight.ku); fight = null; }
    let AC = null;
    function beep(f, d) { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const os = AC.createOscillator(), g = AC.createGain(); os.type = 'square'; os.frequency.value = f; g.gain.setValueAtTime(.04, AC.currentTime); g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + d); os.connect(g); g.connect(AC.destination); os.start(); os.stop(AC.currentTime + d); } catch (e) {} }

    /* ---------- fighters ---------- */
    function fighters() {
      const lv = lvl(), stat = (l, v) => '<span>' + l + '</span><i style="width:' + v * 20 + '%"></i>';
      stage.innerHTML = '<h2>Fighters</h2><p class="sub">Your instructors unlock as you level up (finish levels' + (o.starsLevel != null ? ' or earn AMA Stars' : '') + '). Each has their own strengths. A special move works once your real belt is ready.</p><div class="dq-grid">' +
        CHARS.map((c0) => { const c = charOf(c0.id), lk = lv < c.lvl, spLk = MOVEBELT[c.sp] > G.belt;
          return '<button class="dq-fc' + (local.fighter === c.id ? ' sel' : '') + (lk ? ' lk' : '') + '" data-c="' + c.id + '"><svg viewBox="0 0 200 110">' + figSVG(c, c.id === 'you' ? 'kick' : ['punch', 'kick', 'block', 'fly', 'spin', 'power', 'combo'][c.lvl], .5, 100, 108, .8, beltFor(c)) + '</svg><b>' + esc(c.name) + '</b><div class="dq-st">' + stat('Speed', c.spd) + stat('Power', c.pow) + stat('Defence', c.def) + '</div>' +
            '<div style="font-size:13px;margin-top:6px">Special: <b style="display:inline;font:inherit;font-weight:800">' + esc(MOVENAME[c.sp]) + '</b> ' + (spLk ? lock(BELTS[MOVEBELT[c.sp]][0] + ' belt') : '') + '</div><div style="margin-top:6px">' + (lk ? lock('Unlocks at ' + LEVELS[c.lvl][0]) : local.fighter === c.id ? '<span class="dq-lock" style="color:var(--gold)">Fighting as</span>' : '') + '</div></button>'; }).join('') + '</div>' +
        '<div class="dq-card" style="margin-top:12px"><b>Make your fighter look like you</b><div class="dq-look"><span>Skin</span>' + SKINS.map((c) => '<button class="dq-sw' + ((local.skin || SKINS[1]) === c ? ' on' : '') + '" data-skin="' + c + '" style="background:' + c + '" aria-label="Skin"></button>').join('') +
          '</div><div class="dq-look"><span>Hair</span>' + HAIRS.map((c) => '<button class="dq-sw' + ((local.hair || HAIRS[0]) === c ? ' on' : '') + '" data-hair="' + c + '" style="background:' + c + '" aria-label="Hair"></button>').join('') +
          '<button class="dq-btn alt" data-long="1" style="min-height:32px;padding:4px 10px;margin-left:6px">' + (local.long ? 'Long hair' : 'Short hair') + '</button></div></div>' +
        '<p class="sub" style="margin-top:12px">Your own fighter wears your real belt (' + BELTS[G.belt][0] + '). Change its uniform, headband and special move in the Shop.</p>';
      stage.querySelectorAll('[data-skin],[data-hair],[data-long]').forEach((b) => { b.onclick = () => { if (b.dataset.skin) local.skin = b.dataset.skin; if (b.dataset.hair) local.hair = b.dataset.hair; if (b.dataset.long) local.long = !local.long; keep(); fighters(); }; });
      stage.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { const c = CHARS.find((x) => x.id === b.dataset.c); if (lv < c.lvl) return toast(c.name + ' unlocks at ' + LEVELS[c.lvl][0] + ' (' + LEVELS[c.lvl][1] + ' levels).'); local.fighter = c.id; keep(); fighters(); }; });
    }

    /* ---------- shop: coins only; some things are opened by real life ---------- */
    function shop() {
      const groups = [['gi', 'Uniforms'], ['band', 'Headbands'], ['move', 'Special moves for your fighter'], ['dojo', 'Dojo decorations']];
      stage.innerHTML = '<h2>Shop</h2><p class="sub">Spend your coins. Coins come from playing. The golden uniform comes from sending a practice video in the Member Hub.</p>' +
        groups.map(([k, t]) => '<h3 style="margin-top:12px">' + t + '</h3><div class="dq-cards">' + Object.entries(G.shop).filter(([, it]) => it.kind === k).map(([id, it]) => { const has = owns(id), on = G.wear && G.wear[k] === id, mvLk = k === 'move' && MOVEBELT[it.v] > G.belt;
          return '<div class="dq-card' + (on ? ' hot' : '') + '"><b>' + (k === 'gi' || k === 'band' ? '<span class="dq-sw" style="background:' + it.v + '"></span> ' : '') + esc(it.t) + '</b><span class="s">' + (it.needs ? (it.needs === 'practice' ? 'Send a practice video to unlock' : 'Train 4 weeks in a row to unlock') : it.c + ' coins') + (mvLk ? ' · works at ' + BELTS[MOVEBELT[it.v]][0] + ' belt' : '') + '</span><div style="margin-top:8px">' +
            (on ? '<span class="dq-lock" style="color:var(--gold)">Wearing</span>' : has ? '<button class="dq-btn alt" data-wear="' + id + '">Use</button>' : it.needs ? lock('Real life') : '<button class="dq-btn gold" data-buy="' + id + '"' + (G.coins < it.c ? ' disabled' : '') + '>Buy</button>') + '</div></div>'; }).join('') + '</div>').join('');
      stage.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = async () => { b.disabled = true; const r = await api('shop', { item: b.dataset.buy }).catch(() => null); if (r && r.ok && !r.preview) { G.owned.push(b.dataset.buy); after(r); toast('Bought!'); } else toast(r && (r.note || r.error) || 'No internet just now.'); shop(); }; });
      stage.querySelectorAll('[data-wear]').forEach((b) => { b.onclick = async () => { const id = b.dataset.wear, r = await api('wear', { item: id }).catch(() => null); if (r && r.ok) { G.wear = Object.assign({}, G.wear, { [G.shop[id].kind]: id }); } else toast(r && r.error || 'No internet just now.'); shop(); }; });
    }

    /* ---------- design studio: open to every child; the belt opens extra pieces ---------- */
    const COLS = [['Red', '#e8433a'], ['Blue', '#2f7de1'], ['Green', '#2fb35a'], ['Gold', '#ffc83d'], ['Purple', '#8e5cf7'], ['Black', '#1b1b1b']];
    function emblem(k, x, y, r, c) {
      if (k === 'bolt') return '<path d="M' + (x + r * .2) + ' ' + (y - r) + 'L' + (x - r * .6) + ' ' + (y + r * .1) + 'H' + x + 'L' + (x - r * .2) + ' ' + (y + r) + 'L' + (x + r * .6) + ' ' + (y - r * .1) + 'H' + x + 'Z" fill="' + c + '" stroke="#0006" stroke-width="2"/>';
      if (k === 'dragon') return '<path d="M' + (x - r) + ' ' + (y + r * .4) + 'Q' + (x - r * .2) + ' ' + (y - r * 1.2) + ' ' + (x + r * .5) + ' ' + (y - r * .2) + 'L' + (x + r) + ' ' + (y - r * .5) + 'L' + (x + r * .7) + ' ' + y + 'Q' + x + ' ' + (y + r * .2) + ' ' + (x - r * .3) + ' ' + (y + r * .8) + 'Z" fill="' + c + '" stroke="#0006" stroke-width="2"/>';
      const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; pts.push((x + Math.cos(a) * rr).toFixed(1) + ',' + (y + Math.sin(a) * rr).toFixed(1)); }
      return '<polygon points="' + pts.join(' ') + '" fill="' + c + '" stroke="#0006" stroke-width="2"/>';
    }
    const D = {
      uniform: { n: 'Uniform', o: [['gi', 'Uniform', [['White', '#ffffff'], ['Black', '#1b1b1b'], ['Blue', '#2f7de1', 2], ['Red', '#d8302a', 3]]], ['trim', 'Trim', [['None', 'none'], ['Red', '#e8433a'], ['Gold', '#ffc83d', 3], ['Silver', '#cfd6e6', 5]]], ['patch', 'Patch', [['Star', 'star'], ['Lightning', 'bolt'], ['Dragon', 'dragon', 4]]]],
        d: (x) => '<rect width="300" height="300" fill="#22224e"/><path d="M90 70 L130 55 L150 80 L170 55 L210 70 L250 140 L220 155 L205 125 L205 255 L95 255 L95 125 L80 155 L50 140 Z" fill="' + x.gi + '" stroke="#0006" stroke-width="3"/>' + (x.trim !== 'none' ? '<path d="M130 55 L150 80 L170 55 M150 80 L118 190" stroke="' + x.trim + '" stroke-width="7" fill="none"/>' : '') + '<rect x="93" y="175" width="114" height="18" fill="' + BELTS[G.belt][1] + '" stroke="#0006" stroke-width="2"/><path d="M150 193 l-10 40 M154 193 l12 38" stroke="' + BELTS[G.belt][1] + '" stroke-width="9"/>' + emblem(x.patch, 210, 105, 22, x.trim !== 'none' ? x.trim : '#e8433a') },
      rack: { n: 'Belt display', o: [['wood', 'Wood', [['Oak', '#b8763e'], ['Dark', '#5a3418'], ['White', '#e9e4da'], ['Black', '#222', 3]]], ['frame', 'Frame', [['Plain', 'plain'], ['Gold edge', 'gold', 2]]]],
        d: (x) => '<rect width="300" height="300" fill="#2a2a5c"/><rect x="40" y="30" width="220" height="240" rx="8" fill="' + x.wood + '" stroke="' + (x.frame === 'gold' ? '#ffc83d' : '#0005') + '" stroke-width="' + (x.frame === 'gold' ? 8 : 3) + '"/>' + BELTS.map((b, i) => { const y = 46 + i * 24, h = i <= G.belt; return '<rect x="66" y="' + y + '" width="168" height="12" rx="3" fill="' + (h ? b[1] : 'none') + '" stroke="' + (h ? '#0006' : '#fff5') + '" stroke-dasharray="' + (h ? '' : '4 4') + '"/>'; }).join('') + '<text x="150" y="292" fill="#fff" font-size="14" text-anchor="middle" font-family="Nunito">' + (G.belt + 1) + ' of ' + BELTS.length + ' belts</text>' },
      banner: { n: 'Team banner', o: [['shape', 'Shape', [['Flag', 'flag'], ['Pennant', 'pennant'], ['Shield', 'shield', 2]]], ['c1', 'Main colour', COLS], ['c2', 'Second colour', COLS], ['em', 'Emblem', [['Star', 'star'], ['Lightning', 'bolt'], ['Dragon', 'dragon', 4]]], ['team', 'Team name', 'text']],
        d: (x) => { const sh = x.shape === 'pennant' ? 'M40 50H260L150 270Z' : x.shape === 'shield' ? 'M60 40H240V150Q240 230 150 270Q60 230 60 150Z' : 'M40 50H260V230H40Z'; return '<rect width="300" height="300" fill="#22224e"/><path d="' + sh + '" fill="' + x.c1 + '" stroke="' + x.c2 + '" stroke-width="10"/>' + emblem(x.em, 150, 130, 40, x.c2) + '<text x="150" y="' + (x.shape === 'pennant' ? 78 : 210) + '" text-anchor="middle" font-family="Lilita One" font-size="22" fill="#fff" stroke="#0007" stroke-width="3" paint-order="stroke">' + esc(x.team || 'Team') + '</text>'; } },
      routine: { n: 'Celebration routine', o: [1, 2, 3, 4].map((n) => ['p' + n, 'Move ' + n, [['Bow', 'bow'], ['Punch', 'punch'], ['Cheer', 'cheer'], ['Salute', 'salute'], ['Kick', 'kick', 1], ['Jump', 'jump', 2], ['Spin kick', 'spin', 3], ['Flying kick', 'fly', 4]]]),
        d: (x) => '<rect width="300" height="300" fill="#22224e"/><rect y="230" width="300" height="70" fill="#7a4a22"/>' + [x.p1, x.p2, x.p3, x.p4].map((p, i) => figSVG(charOf(local.fighter), p, .5, 45 + i * 70, 226, .62, beltFor(charOf(local.fighter))) + '<text x="' + (45 + i * 70) + '" y="262" text-anchor="middle" fill="#fff" font-family="Nunito" font-size="12">' + (i + 1) + '</text>').join('') } };
    function studio() {
      const T = D[dType]; T.o.forEach(([k, , ch]) => { if (dOpt[k] === undefined) dOpt[k] = ch === 'text' ? 'Dragons' : ch[k === 'c2' ? 3 : 0][1]; });
      stage.innerHTML = '<h2>Design studio</h2><p class="sub">Open to everyone. Your belt opens extra pieces. Designs are kept on this phone or tablet.</p><div class="dq-row">' + Object.entries(D).map(([k, d]) => '<button class="dq-opt' + (k === dType ? ' on' : '') + '" data-dt="' + k + '">' + d.n + '</button>').join('') + '</div>' +
        '<div class="dq-studio"><div class="dq-canvas"><svg viewBox="0 0 300 300" id="dqSvg">' + T.d(dOpt) + '</svg></div><div class="dq-card">' +
        T.o.map(([k, l, ch]) => '<label class="l">' + l + '</label>' + (ch === 'text' ? '<input type="text" id="dqTxt" maxlength="14" value="' + esc(dOpt[k]) + '">' : '<div class="dq-row">' + ch.map((c) => { const lk = (c[2] || 0) > G.belt, col = /^#/.test(c[1]);
          return '<button class="' + (col ? 'dq-c' : 'dq-opt') + (dOpt[k] === c[1] ? ' on' : '') + '" data-o="' + k + '" data-v="' + esc(c[1]) + '"' + (lk ? ' disabled title="' + BELTS[c[2]][0] + ' belt"' : '') + (col ? ' style="background:' + c[1] + '" aria-label="' + esc(c[0]) + '">' : '>' + esc(c[0]) + (lk ? ' ' + lock(BELTS[c[2]][0]) : '')) + '</button>'; }).join('') + '</div>')).join('') +
        '<button class="dq-btn gold" id="dqSave" style="margin-top:8px">Save design</button></div></div>' +
        (local.designs.length ? '<h3 style="margin-top:14px">My designs</h3><div class="dq-gal">' + local.designs.slice().reverse().map((x) => D[x.t] ? '<div><svg viewBox="0 0 300 300">' + D[x.t].d(x.o) + '</svg>' + D[x.t].n + '</div>' : '').join('') + '</div>' : '');
      stage.querySelectorAll('[data-dt]').forEach((b) => { b.onclick = () => { dType = b.dataset.dt; dOpt = {}; studio(); }; });
      stage.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { dOpt[b.dataset.o] = b.dataset.v; studio(); }; });
      const tx = $('dqTxt'); if (tx) tx.oninput = () => { dOpt.team = tx.value.replace(/[^A-Za-z0-9 '-]/g, '').slice(0, 14); $('dqSvg').innerHTML = T.d(dOpt); };
      $('dqSave').onclick = () => { local.designs.push({ t: dType, o: { ...dOpt } }); if (local.designs.length > 24) local.designs.shift(); keep(); toast('Saved to My designs!'); studio(); };
    }
    go('play');
    return { stop };
  }
  window.DojoQuest = { mount };
})();
