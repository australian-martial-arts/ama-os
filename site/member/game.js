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
  const MOVEBELT = { kick: 0, jab: 1, power: 2, spin: 3, fly: 4, counter: 3, combo: 6, blast: 1, volley: 2, wave: 3, flash: 4, meteor: 5, aura: 6, orb: 7 }; // a special move needs this real belt
  const MOVENAME = { kick: 'Front snap kick', jab: 'Lightning jab', power: 'Power punch', spin: 'Whirlwind kick', fly: 'Flying side kick', counter: 'Iron block counter', combo: 'Dragon combo', blast: 'Energy blast', volley: 'Energy volley', wave: 'Spirit wave', flash: 'Flash step', meteor: 'Meteor smash', aura: 'Golden aura', orb: 'Sky orb' };
  /* 9 Dec 2026 (Tate: "interested for 5 minutes, then it's the same over and over"): opponents fight in different styles, and levels
     have twists (tag team, speed round, giant, lights out, coin storm, board break). */
  const STYLES = {
    rusher: { t: 'Rusher', tip: 'Comes at you fast. Block, then hit back.', c: '#ff7a45' },
    blocker: { t: 'Blocker', tip: 'Guards a lot. Three hits on a guard breaks it.', c: '#7fb8ff' },
    jumper: { t: 'Jumper', tip: 'Loves jump kicks. Step back and punish the landing.', c: '#b48cff' },
    tank: { t: 'Tank', tip: 'Big and slow, and punches don’t stop it. Use kicks and keep moving.', c: '#d8b27a' },
    speedy: { t: 'Speedy', tip: 'Very quick but low on health. Land a combo.', c: '#5ee0d0' },
    counter: { t: 'Counter master', tip: 'Waits for you to swing, then hits back. Break the guard.', c: '#ffc83d' } };
  const STK = Object.keys(STYLES);
  const TWISTS = {
    tag: { t: 'Tag team', d: 'Beat two fighters in a row.' }, speed: { t: 'Speed round', d: '20 seconds. Go go go!' },
    giant: { t: 'Giant!', d: 'A giant fighter. Hit and move.' }, dark: { t: 'Lights out', d: 'The dojo lights keep going out.' },
    coins: { t: 'Coin storm', d: 'Grab the falling coins for extra coins.' }, boards: { t: 'Board break', d: 'Strike when the marker is in the gold zone.' } };
  const TWL = Object.keys(TWISTS);
  const CHARS = [
    { id: 'you', name: 'My fighter', lvl: 0, gi: '#ffffff', band: '#e8433a', spd: 3, pow: 3, def: 3, sp: 'kick' },
    { id: 'gericho', name: 'Mister Gericho', title: '3rd Dan Black Belt', lvl: 1, gi: '#1b1b1b', band: '#ff8a1f', spd: 2, pow: 5, def: 3, sp: 'power', bb: 1 },
    { id: 'lincoln', name: 'Mister Lincoln', title: '5th Dan Black Belt', lvl: 2, gi: '#2f7de1', band: '#ffffff', spd: 4, pow: 3, def: 3, sp: 'jab', bb: 1 },
    { id: 'georgia', name: 'Miss Georgia', title: '5th Dan Black Belt', lvl: 2, gi: '#ff5d8f', band: '#ffffff', spd: 5, pow: 2, def: 3, sp: 'spin', bb: 1 },
    { id: 'phu', name: 'Mister Phu', title: 'Kung Fu Master', lvl: 3, gi: '#2fb35a', band: '#111111', spd: 3, pow: 3, def: 5, sp: 'counter', bb: 1 },
    { id: 'busra', name: 'Miss Busra', title: '4th Dan · Little Dragons Director', lvl: 3, gi: '#14b8a6', band: '#ffffff', spd: 5, pow: 3, def: 3, sp: 'spin', bb: 1 },
    { id: 'mark', name: 'Mister Mark', title: '5th Dan Black Belt', lvl: 4, gi: '#d8302a', band: '#ffc83d', spd: 4, pow: 4, def: 3, sp: 'fly', bb: 1 },
    { id: 'sarah', name: 'Miss Sarah', title: '4th Dan · 2x International Champion', lvl: 4, gi: '#8e5cf7', band: '#ffffff', spd: 5, pow: 3, def: 4, sp: 'spin', bb: 1 },
    { id: 'hakan', name: 'Master Hakan', title: '7th Dan · Multiple World Champion', lvl: 5, gi: '#151515', band: '#ffc83d', spd: 4, pow: 5, def: 4, sp: 'combo', bb: 2 },
    { id: 'ridvan', name: 'Grandmaster Ridvan', title: '9th Dan · AMA Founder', lvl: 6, gi: '#ffffff', band: '#ffc83d', spd: 5, pow: 5, def: 5, sp: 'fly', bb: 3, beard: 1 }];
  const NAMES = ['Kai', 'Mia', 'Leo', 'Ava', 'Noah', 'Isla', 'Zara', 'Eli', 'Ruby', 'Jack', 'Lily', 'Max', 'Sofia', 'Omar', 'Ivy', 'Finn', 'Nina', 'Theo'];
  const GICOL = ['#ffffff', '#2f7de1', '#d8302a', '#151515', '#2fb35a', '#ff5d8f', '#8e5cf7'];
  const VALUES = ['Community', 'Excellence', 'Growth', 'Leadership', 'Positivity']; // AMA's five values (australianmartialarts.com.au)
  // 9 Dec 2026: what each belt means, from AMA's Belts & Grading page ("the colours follow nature, from a seed under the snow, growing towards
  // the sun, to the universe beyond"). [short for the dojo scroll, line for the world map]
  const MEANING = [['The seed|beneath the snow', 'The seed lying beneath the snow. A beginner, ready to learn.'], ['First rays|of sunlight', 'The first rays of sunlight on the seed.'], ['The growing|warm sun', 'The growing warmth of the sun. Body and mind begin to open.'],
    ['The seedling|breaks through', 'The seedling breaks through the earth. Techniques become stronger.'], ['The open|sky', 'The open sky. Students rise higher as their knowledge grows.'], ['The sky|at dawn', 'The changing sky of dawn. Getting ready to be advanced.'],
    ['The ripening|seed', 'The ripening seed. The hard work starts to pay off.'], ['The heat|of the sun', 'The heat of the sun. Greater skill brings greater responsibility.'], ['The universe|beyond the sun', 'The universe beyond the sun. Not the end, but the start of a deeper journey.']];
  const QUIZ = [ // sample questions; belt curriculum questions can replace these
    { q: 'What do you do before you step on the mat?', a: ['Bow', 'Run', 'Shout'] }, { q: 'Your partner falls during sparring. What do you do?', a: ['Stop and help them up', 'Keep going', 'Laugh'] },
    { q: 'Where should your eyes be when you strike?', a: ['On your target', 'On the clock', 'On the floor'] }, { q: 'You keep missing a kick. Best plan?', a: ['Slow down and practise it', 'Give up', 'Blame your shoes'] },
    { q: 'Your instructor is talking. Respect looks like…', a: ['Eyes on them, listening', 'Practising kicks', 'Chatting'] }, { q: 'At the end of sparring you…', a: ['Bow and say thank you', 'Walk off', 'Ask who won'] },
    { q: 'In a front stance, most of your weight is…', a: ['On the front leg', 'On the back leg', 'On your toes'] }, { q: 'Courage means…', a: ['Trying even when it is hard', 'Never feeling scared', 'Being the loudest'] },
    { q: 'Focus means…', a: ['Full attention on the task', 'Going as fast as you can', 'Doing two things at once'] }, { q: 'A friend is new to class. You…', a: ['Say hi and help them', 'Ignore them', 'Show off'] },
    // 9 Dec 2026: from AMA's website
    { q: 'What does the white belt stand for?', a: ['A seed beneath the snow', 'A cloud in the sky', 'A snowman'] }, { q: 'Which belt is like the open sky?', a: ['Blue', 'Brown', 'White'] },
    { q: 'Red belts learn greater responsibility, so they learn…', a: ['Caution and control', 'To go faster', 'To shout louder'] }, { q: 'The black belt is…', a: ['The start of a deeper journey', 'The end of training', 'Just a colour'] },
    { q: 'What comes just before black belt?', a: ['Cho Dan Bo', 'White', 'Yellow'] }, { q: 'Which belt is the seedling breaking through the earth?', a: ['Green', 'Purple', 'Black'] },
    { q: 'What year did AMA start?', a: ['1982', '2020', '1882'] }, { q: 'Which suburb was the very first AMA school in?', a: ['Marrickville', 'Melbourne', 'Bondi'] },
    { q: 'Who started AMA?', a: ['Grandmaster Ridvan', 'A superhero', 'Santa'] }, { q: 'Which of these is an AMA value?', a: ['Positivity', 'Laziness', 'Showing off'] },
    { q: 'Community means…', a: ['We look after each other', 'Everyone for themselves', 'Training alone'] }, { q: 'Leadership looks like…', a: ['Helping a newer student', 'Bossing people around', 'Being first in line'] },
    { q: 'Growth means…', a: ['Getting a bit better every class', 'Never making mistakes', 'Being the tallest'] }, { q: 'Little Dragons earn a stripe for…', a: ['Every class they finish', 'Every snack', 'Every birthday'] },
    { q: 'How often are gradings held?', a: ['Four times a year', 'Every day', 'Once in your life'] }, { q: 'Excellence means…', a: ['Doing your very best', 'Beating everyone', 'Never trying hard things'] }];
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
    '.dq-path{position:relative;background:linear-gradient(#22225a,#191940);border-radius:14px;overflow:hidden}.dq-path svg.ln{position:absolute;inset:0;width:100%;height:100%}' +
    '.dq-node{position:absolute;width:54px;transform:translate(-50%,-50%)}.dq-lv.cur{background:var(--gold);border-color:#fff3c4;color:#3a2a00;animation:dqPulse 1.3s infinite}' +
    '@keyframes dqPulse{0%,100%{box-shadow:0 4px 0 #0b0b22,0 0 0 0 #ffc83daa}50%{box-shadow:0 4px 0 #0b0b22,0 0 0 14px #ffc83d00}}' +
    '.dq-lv.pop{animation:dqPop .8s}@keyframes dqPop{0%{transform:translate(-50%,-50%) scale(.3)}55%{transform:translate(-50%,-50%) scale(1.3)}100%{transform:translate(-50%,-50%) scale(1)}}' +
    '.dq-lv.bk{background:#c46a1f;border-color:#ffd2a6}.dq-lv .ck{position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;background:#fff;color:#1d7a43;font:900 13px/20px system-ui}' +
    '.dq-tw{position:absolute;top:calc(100% + 9px);left:50%;transform:translateX(-50%);font:800 10px/1.3 system-ui;color:#dfe2ff;white-space:nowrap;background:#0b0b22cc;border-radius:6px;padding:1px 6px}' +
    '.dq-me{position:absolute;bottom:calc(100% - 6px);left:50%;transform:translateX(-50%);width:46px;height:52px;pointer-events:none}' +
    '.dq-pop{position:fixed;inset:0;background:#0b0b22d0;display:grid;place-items:center;z-index:60;padding:14px}.dq-pop>div{background:var(--p);border:1px solid var(--ln);border-radius:18px;padding:18px;max-width:360px;width:100%;text-align:center}' +
    '.dq-tag{background:var(--p2);border:2px solid var(--ln);border-radius:12px;padding:8px 10px;margin:0 0 8px;font-size:14px;text-align:left}.dq-tag b{display:block;font:17px/1.1 "Lilita One",system-ui,sans-serif;font-weight:400}' +
    '.dq-rs{display:grid;gap:10px}.dq-rsc{display:grid;grid-template-columns:48px 1fr;column-gap:12px;text-align:left;background:var(--p2);border:2px solid var(--ln);border-radius:14px;padding:12px}.dq-rsc .k{grid-row:span 4;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:var(--blue);font:22px "Lilita One",system-ui,sans-serif}' +
    '.dq-rsc b{font:18px/1.1 "Lilita One",system-ui,sans-serif;font-weight:400}.dq-rsc .s{color:var(--sub);font-size:14px}.dq-rsc.done .k{background:var(--green)}.dq-rsc.cur{border-color:var(--gold);box-shadow:0 0 0 3px #ffc83d33}.dq-rsc.cur .k{background:var(--gold);color:#3a2a00}.dq-rsc.lk{opacity:.5}' +
    '.dq-brd{position:relative;background:linear-gradient(#2b1d12,#4a3220);border-radius:14px;padding:14px;text-align:center;overflow:hidden}.dq-brdtop{display:flex;justify-content:space-between;align-items:center;font-weight:800;gap:8px}.dq-brdtop b{font:22px "Lilita One",system-ui,sans-serif;font-weight:400}' +
    '.dq-brdmid{display:flex;justify-content:center;align-items:flex-end;gap:6px;height:190px;margin:8px 0}.dq-brdme{width:150px;height:170px}.dq-stack{display:flex;flex-direction:column-reverse;gap:4px;margin-bottom:8px}' +
    '.dq-stack .bd{display:block;width:120px;height:16px;border-radius:3px;background:linear-gradient(#e2b47a,#b9834a);box-shadow:inset 0 -3px 0 #8a5a2b}.dq-stack .bd.brk{animation:dqBrk .5s forwards}' +
    '@keyframes dqBrk{0%{transform:none}30%{transform:scaleX(1.05) rotate(-3deg)}100%{transform:translateY(40px) rotate(18deg);opacity:0}}.dq-stack .bd.nx{box-shadow:inset 0 -3px 0 #8a5a2b,0 0 0 3px var(--gold)}' +
    '.dq-mbar{position:relative;height:34px;border-radius:17px;background:#1a110a;border:2px solid #6b4a2c;margin:6px auto 12px;max-width:520px;overflow:hidden}.dq-mbar .zone{position:absolute;top:0;bottom:0;background:#ffc83d88;border-left:2px solid var(--gold);border-right:2px solid var(--gold)}' +
    '.dq-mbar .zone::after{content:"";position:absolute;left:38%;right:38%;top:0;bottom:0;background:#fff6}.dq-mbar .mk{position:absolute;top:-2px;bottom:-2px;width:6px;margin-left:-3px;background:#fff;border-radius:3px;box-shadow:0 0 8px #fff}' +
    '.dq-strike{font:24px "Lilita One",system-ui,sans-serif!important;padding:14px 40px!important;min-height:60px}.dq-brd.shk{animation:dqShk .3s}@keyframes dqShk{25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}' +
    '.dq-pf{position:absolute;left:50%;top:40%;transform:translateX(-50%);font:30px "Lilita One",system-ui,sans-serif;color:var(--gold);text-shadow:0 3px 0 #000;animation:dqUp .8s forwards;pointer-events:none}@keyframes dqUp{to{transform:translate(-50%,-50px);opacity:0}}' +
    '.dq-arena{position:relative;border-radius:14px;overflow:hidden;background:#0d0d24}.dq-arena canvas{display:block;width:100%;aspect-ratio:2/1}' +
    '.dq-hud{position:absolute;inset:8px 10px auto;display:flex;gap:10px;pointer-events:none}.dq-hp{flex:1}.dq-hp .n{font:15px/1 "Lilita One",system-ui,sans-serif;margin-bottom:3px;text-shadow:0 1px 2px #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dq-hp .bar{height:12px;background:#000a;border-radius:6px;overflow:hidden;border:2px solid #fff3}.dq-hp .bar i{display:block;height:100%;background:linear-gradient(var(--green),#1f9a55)}.dq-hp.r{text-align:right}.dq-hp.r .bar i{margin-left:auto;background:linear-gradient(#ff7a6e,var(--red))}' +
    '.dq-meter{height:5px;margin-top:3px;background:#0008;border-radius:3px;overflow:hidden}.dq-meter i{display:block;height:100%;background:var(--gold)}.dq-clock{font:22px/1 "Lilita One",system-ui,sans-serif;min-width:36px;text-align:center;text-shadow:0 2px 3px #000}' +
    '.dq-pad{display:flex;justify-content:space-between;gap:10px;margin-top:10px;flex-wrap:wrap;user-select:none;-webkit-user-select:none}.dq-pad .g{display:flex;gap:8px;flex:1 1 200px}.dq-pad .g:last-child{justify-content:flex-end}.dq-k{flex:1;max-width:76px;height:62px;padding:0;border-radius:16px;background:var(--p2);border:2px solid var(--ln);font-weight:800;font-size:12px;display:grid;place-items:center;touch-action:none;box-shadow:0 4px 0 #0b0b22}.dq-k.dn{transform:translateY(3px);box-shadow:0 1px 0 #0b0b22}.dq-k.p{background:#2e5bd6}.dq-k.kk{background:#c7362f}.dq-k.s{background:var(--gold);color:#2a1d00}.dq-k.s.off{opacity:.4}' +
    '.dq-pad2{overscroll-behavior:contain;display:flex;gap:12px;margin-top:10px;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:none}' +
    '.dq-joy{flex:1 1 0;position:relative;min-height:150px;border-radius:18px;background:#ffffff08;border:2px dashed #ffffff1c;touch-action:none;overflow:hidden}.dq-joy span{position:absolute;inset:auto 0 8px;text-align:center;font-size:11px;font-weight:700;color:var(--sub);pointer-events:none}' +
    '.dq-joy .base{position:absolute;width:110px;height:110px;margin:-55px 0 0 -55px;left:50%;top:46%;border-radius:50%;background:radial-gradient(#ffffff14,#ffffff06);border:2px solid #ffffff30;pointer-events:none;transition:opacity .15s}.dq-joy .knob{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:linear-gradient(#fff,#cfd3ff);box-shadow:0 4px 10px #0008}' +
    '.dq-joy .base i.ar{position:absolute;top:50%;margin-top:-8px;font-style:normal;font-size:13px;color:#ffffff60}.dq-joy .base i.l{left:6px}.dq-joy .base i.r{right:6px}.dq-joy .base i.u{left:50%;top:6px;margin:0 0 0 -6px}' +
    '.dq-acts{flex:0 0 auto;display:grid;grid-template-columns:repeat(3,64px);grid-template-rows:repeat(3,58px);gap:6px;align-content:center}.dq-a{border-radius:50%;font-weight:800;font-size:12px;color:#fff!important;display:grid;place-items:center;touch-action:none;box-shadow:0 4px 0 #0008,inset 0 -3px 0 #0003;transition:transform .05s}.dq-a.dn{transform:scale(.9);box-shadow:0 1px 0 #0008}' +
    '.dq-a.p{grid-area:2/2/4/4;background:radial-gradient(circle at 35% 30%,#6f93ff,#2e5bd6);font-size:17px;width:100%;height:100%}.dq-a.kk{grid-area:1/2/2/4;border-radius:999px;background:linear-gradient(#ff6a60,#c7362f);font-size:15px}.dq-a.bl{grid-area:2/1/3/2;background:#3d3d82}.dq-a.d{grid-area:3/1/4/2;background:#2a7a5a}.dq-a.s{grid-area:1/1/2/2;background:var(--gold);color:#2a1d00!important}.dq-a.s.off{opacity:.35}.dq-a.s:not(.off){animation:dqGlow 1s infinite alternate}@keyframes dqGlow{to{box-shadow:0 0 18px var(--gold),0 4px 0 #0008}}' +
    '.dq-quit{position:absolute;left:8px;top:44px;z-index:3;width:38px;height:38px;border-radius:10px;background:#0009!important;color:#fff!important;display:grid;place-items:center;pointer-events:auto;border:0;padding:0;cursor:pointer}.dq-brd{position:relative}.dq-brd .dq-quit{top:auto;bottom:8px}.dq-arena:has(.dq-over:not([hidden])) .dq-quit,.dq-brd:has(.dq-over:not([hidden])) .dq-quit{display:none}.dq-pz h2{margin:0 0 6px}.dq-pz p{margin:0 0 14px;opacity:.85}' +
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
    '.dq-dtabs{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;margin:8px 0 14px}.dq-dt{background:var(--p);border:2px solid var(--ln)!important;border-radius:14px;padding:6px;display:flex;flex-direction:column;align-items:center;gap:4px;font-weight:800;font-size:12px}.dq-dt svg{width:100%;aspect-ratio:1;border-radius:9px;display:block}.dq-dt.on{border-color:var(--gold)!important;box-shadow:0 0 0 2px var(--gold)}' +
    '.dq-acts2{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:10px}.dq-canvas{flex-direction:column}.dq-opts{max-height:620px;overflow:auto}.dq-opts input[type=text]{width:100%;font:inherit;font-size:16px;padding:10px 12px;border-radius:10px;border:2px solid var(--ln);background:var(--p);color:var(--ink);margin:6px 0 12px}' +
    '.dq-gal div{position:relative;cursor:pointer}.dq-del{position:absolute;top:2px;right:2px;width:24px;height:24px;border-radius:50%;background:#000a!important;color:#fff!important;font-size:16px;line-height:1}' +
    '.dq-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px;margin-top:10px}.dq-gal div{background:#0e0e2a;border-radius:10px;padding:4px;text-align:center;font-size:12px;color:var(--sub)}.dq-gal svg{width:100%;aspect-ratio:1;display:block}' +
    /* 9 Dec 2026 (Tate: "make the game feel like a full app"): inside the Member Hub the game takes the whole screen, with its own top bar and tab bar */
    '.dq.app{border-radius:0;min-height:100dvh;padding:0 12px calc(84px + env(safe-area-inset-bottom));background:radial-gradient(120% 60% at 50% 0,#2a2366 0,#141432 55%,#0d0d26 100%)}' +
    '.dq-bar{position:sticky;top:0;z-index:40;display:flex;align-items:center;gap:10px;margin:0 -12px 10px;padding:max(10px,env(safe-area-inset-top)) 12px 10px;background:#141432e8;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border-bottom:1px solid #ffffff14}' +
    '.dq-x{width:42px;height:42px;border-radius:12px;background:var(--p);border:1px solid var(--ln);display:grid;place-items:center;flex:none}.dq-x svg{display:block}' +
    '.dq-ttl{flex:1;font:24px/1 "Lilita One",system-ui,sans-serif;letter-spacing:.02em;background:linear-gradient(#fff3b0,#ffc83d 60%,#f59e0b);-webkit-background-clip:text;background-clip:text;color:transparent;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.dq-ttl small{display:block;font:800 12px/1.2 Nunito,system-ui,sans-serif;color:var(--sub);-webkit-text-fill-color:var(--sub);letter-spacing:0;margin-top:3px}' +
    '.dq-kids{display:flex;gap:6px;flex:none}.dq-kid{padding:6px 11px;border-radius:999px;background:var(--p);border:1px solid var(--ln);font-weight:800;font-size:14px;min-height:36px}.dq-kid.on{background:var(--gold);color:#2a1d00;border-color:var(--gold)}' +
    '.dq.app .dq-tabs{position:fixed;left:0;right:0;bottom:0;z-index:45;margin:0;gap:4px;flex-wrap:nowrap;justify-content:center;padding:6px 8px calc(6px + env(safe-area-inset-bottom));background:#101030f2;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border-top:1px solid #ffffff1a}' +
    '.dq.app .dq-tab{flex:1;max-width:150px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 2px;font-size:12px;min-height:54px;background:none;border:0;color:var(--sub);border-radius:14px}' +
    '.dq.app .dq-tab i{font-style:normal;font-size:22px;line-height:1;filter:grayscale(.4)}.dq.app .dq-tab.on{background:#ffc83d22;color:var(--gold)}.dq.app .dq-tab.on i{filter:none;transform:scale(1.12)}' +
    '.dq.app.fighting .dq-tabs{display:none}.dq.app.fighting{padding-bottom:calc(16px + env(safe-area-inset-bottom))}' +
    '.dq.app #dqStage{animation:dqIn .22s ease-out}@keyframes dqIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}' +
    '@media (min-width:760px){.dq.app{padding-left:24px;padding-right:24px}.dq.app .dq-bar{margin:0 -24px 12px;padding-left:24px;padding-right:24px}}' +
    '.dq-how{margin:8px 0 0;color:var(--sub);font-size:14px}.dq-how summary{cursor:pointer;font-weight:800;color:var(--sub);list-style:none;display:inline-flex;gap:6px;align-items:center;padding:4px 0}.dq-how summary::before{content:"?";display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;border:1.5px solid var(--ln);font-size:12px}.dq-how summary::-webkit-details-marker{display:none}.dq-how p{margin:4px 0 0}' +
    '.dq-toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:var(--gold);color:#2a1d00;font-weight:800;padding:11px 16px;border-radius:12px;z-index:99;max-width:90vw;text-align:center}' +
    /* 10 Dec 2026 (Tate: "it feels clunky, make it feel modern like other games"): game-style menus. A slim top bar (level with a
       progress bar, coins), a lobby with your fighter and one big Play button, game modes as swipeable tiles, chunky pressable
       buttons, level cards that pop in, and the fighters and shop as tile grids with a detail card. */
    '.dq-btn{border-radius:14px;font:17px/1 "Lilita One",system-ui,sans-serif;letter-spacing:.02em;box-shadow:0 4px 0 #0008,inset 0 -3px 0 #0002;transition:transform .08s,box-shadow .08s}.dq-btn:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #0008}' +
    '.dq-btn.gold{background:linear-gradient(#ffe684,#ffc83d 55%,#f5a623);box-shadow:0 4px 0 #a35f00,inset 0 -3px 0 #0001}.dq-btn.gold:active:not(:disabled){box-shadow:0 1px 0 #a35f00}.dq-btn.alt{background:linear-gradient(#3a3a7a,#2a2a5c);border:0}.dq-btn.big{display:block;width:100%;padding:14px;font-size:22px;min-height:56px}' +
    '.dq-hud2{display:flex;align-items:center;gap:8px;margin:0 0 12px}.dq-lvb{flex:1;display:flex;align-items:center;gap:9px;background:#0b0b2499;border:1px solid #ffffff14;border-radius:999px;padding:4px 14px 4px 4px}' +
    '.dq-lvb .n{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font:19px/1 "Lilita One",system-ui,sans-serif;background:radial-gradient(circle at 35% 30%,#a08cff,#4b36c9);box-shadow:inset 0 -3px 0 #0003,0 0 0 2px #ffffff2a}' +
    '.dq-lvb .t{flex:1;font-weight:800;font-size:13px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dq-lvb .t small{color:var(--sub);font-weight:700;margin-left:4px}.dq-xp{height:8px;background:#ffffff16;border-radius:4px;overflow:hidden;margin-top:5px}.dq-xp i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,#7c5cff,#d08cff)}' +
    '.dq-coin{flex:none;display:inline-flex;align-items:center;gap:7px;background:#0b0b2499;border:1px solid #ffffff14;border-radius:999px;padding:4px 14px 4px 4px;font:19px/1 "Lilita One",system-ui,sans-serif;color:var(--gold)}' +
    '.dq-ci{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff4b8,#ffc83d 50%,#d48a00);box-shadow:inset 0 -2px 0 #0003;color:#8a5600;font:15px/1 "Lilita One",system-ui,sans-serif;flex:none}.dq-ci.s{width:18px;height:18px;font-size:10px}' +
    '.dq-prev{flex:none;font:800 11px/1 Nunito,system-ui,sans-serif;color:#ff9a92;background:#0b0b2499;border-radius:999px;padding:6px 9px}' +
    '.dq-lobby{position:relative;overflow:hidden;text-align:center;border-radius:24px;padding:12px 14px 12px;margin:0 0 14px;border:1px solid #ffffff1c;background:radial-gradient(70% 45% at 50% 78%,color-mix(in srgb,var(--wc) 45%,transparent),transparent 70%),radial-gradient(#ffffff12 1px,transparent 1.6px) 0 0/20px 20px,linear-gradient(#2e2777,#17173f)}' +
    '.dq-wname{display:inline-flex;gap:8px;align-items:center;font:16px/1 "Lilita One",system-ui,sans-serif;background:#0007;border-radius:999px;padding:7px 14px}.dq-wname small{font:700 12px Nunito,system-ui,sans-serif;color:var(--sub)}' +
    '.dq-hero{position:relative;height:136px;margin:0 0 4px}.dq-hero svg{position:relative;height:100%;width:auto;animation:dqBob 2.6s ease-in-out infinite}.dq-plat{position:absolute;left:50%;bottom:4px;width:170px;height:30px;margin-left:-85px;border-radius:50%;background:radial-gradient(closest-side,#ffffff38,#ffffff00)}@keyframes dqBob{50%{transform:translateY(-6px)}}' +
    '.dq-playbtn{display:block;width:100%;max-width:320px;margin:0 auto;padding:13px 14px 11px;border-radius:20px;color:#3a2400!important;font:32px/1 "Lilita One",system-ui,sans-serif!important;letter-spacing:.04em;background:linear-gradient(#fff28c,#ffc83d 55%,#f59e0b)!important;box-shadow:0 6px 0 #a35f00,0 12px 26px #0009;text-shadow:0 1px 0 #fff9;transition:transform .08s,box-shadow .08s;animation:dqBreath 2.4s ease-in-out infinite}' +
    '.dq-playbtn small{display:block;font:800 13px/1.2 Nunito,system-ui,sans-serif;letter-spacing:0;margin-top:4px;text-shadow:none;opacity:.85}.dq-playbtn:active{transform:translateY(4px);box-shadow:0 2px 0 #a35f00;animation:none}.dq-playbtn.wait{background:linear-gradient(#cfd2ff,#9aa0e8)!important;box-shadow:0 6px 0 #4b4f99;color:#1d1f4d!important;animation:none}@keyframes dqBreath{50%{transform:scale(1.025)}}' +
    '.dq-subrow{display:flex;justify-content:center;gap:8px;margin-top:10px;font-weight:800;font-size:13px;color:var(--sub)}' +
    '.dq-modes{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -12px 12px;padding:2px 12px 10px;scrollbar-width:none}.dq-modes::-webkit-scrollbar{display:none}' +
    '.dq-mode{flex:0 0 146px;scroll-snap-align:start;position:relative;height:164px;border-radius:20px;padding:12px;text-align:left;display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden;color:#fff!important;box-shadow:0 5px 0 #0007,inset 0 1px 0 #ffffff40;transition:transform .1s}.dq-mode:active{transform:scale(.96)}' +
    '.dq-mode .art{position:absolute;top:8px;right:8px;font-size:50px;line-height:1;filter:drop-shadow(0 5px 6px #0007)}.dq-mode b{font:21px/1.02 "Lilita One",system-ui,sans-serif;font-weight:400;text-shadow:0 2px 0 #0005}.dq-mode .s{font-size:12px;font-weight:800;line-height:1.25;margin-top:4px;opacity:.92}' +
    '.dq-mode .bdg{position:absolute;top:10px;left:10px;font:900 11px/1 Nunito,system-ui,sans-serif;background:#fff;color:#1a1a3a;border-radius:999px;padding:4px 8px}.dq-mode .bdg.hot{background:#fff;color:#d62839;animation:dqWig 2.2s infinite}.dq-mode.off{filter:saturate(.3) brightness(.7)}' +
    '.m-daily{background:linear-gradient(150deg,#ffb347,#ff5f3a 60%,#d62839)}.m-boss{background:linear-gradient(150deg,#ff5e8a,#a3238f 60%,#5b1478)}.m-bonus{background:linear-gradient(150deg,#5d5d8f,#26264d 60%,#111128)}.m-rush{background:linear-gradient(150deg,#45d4ff,#3a7bff 55%,#3b2fd0)}' +
    '@keyframes dqWig{0%,88%,100%{transform:none}92%{transform:rotate(-7deg) scale(1.08)}96%{transform:rotate(7deg) scale(1.08)}}' +
    '.dq-world{border:0!important;background:#ffffff10!important;border-radius:999px!important;padding:8px 14px!important}.dq-world.on{background:linear-gradient(#ffe684,#ffc83d)!important;color:#3a2400}.dq-world.on .dq-lock{background:#3a240022;color:#3a2400!important}' +
    '.dq-sec{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:2px 0 10px}.dq-sec h3{margin:0}.dq-sec .sub{margin:2px 0 0;font-size:12px;font-style:italic}' +
    '.dq-rnd{flex:none;width:42px;height:42px;border-radius:50%;background:linear-gradient(#3a3a7a,#2a2a5c)!important;box-shadow:0 3px 0 #0008;font:24px/1 "Lilita One",system-ui,sans-serif;display:grid;place-items:center}.dq-rnd:disabled{opacity:.3}.dq-rnd:active:not(:disabled){transform:translateY(2px);box-shadow:0 1px 0 #0008}' +
    '.dq-path{border-radius:22px;border:1px solid #ffffff14;background:radial-gradient(#ffffff10 1px,transparent 1.6px) 0 0/22px 22px,linear-gradient(#27226a,#15153c)}' +
    '.dq-lv{box-shadow:0 5px 0 #08081c,inset 0 -4px 0 #0002;background:linear-gradient(#6cb8ff,#3a8af0)}.dq-lv.done{background:linear-gradient(#5fe39a,#2bb466)}.dq-lv.lk{background:#25255a;box-shadow:0 4px 0 #08081c}.dq-lv.q{background:linear-gradient(#b08cff,#7d4ef0)}.dq-lv.b{background:linear-gradient(#ff7a70,#e0352c)}.dq-lv.bk{background:linear-gradient(#e89a4f,#c4661c)}.dq-lv.cur{background:linear-gradient(#fff08a,#ffc83d)}' +
    '.dq-info{display:flex;gap:10px;align-items:center;background:#ffffff0c;border:1px solid #ffffff14;border-radius:18px;padding:10px 14px;font-size:13px;color:var(--sub);margin:12px 0 4px}.dq-info b{color:var(--ink)}.dq-info .k{font-size:28px;flex:none}' +
    /* 10 Dec 2026 (Tate): golden keys: doors on the map, chests, bridge, a special for one fight, a second chance in Dojo Rush */
    '.dq-info .dq-btn{flex:none;margin-left:auto;padding:8px 14px;font-size:14px}.dq-kn{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:#3a2400;color:#ffd75a;font:800 13px/1 system-ui;margin-left:6px}' +
    '.dq-rib{position:relative;z-index:3}.dq-door{position:absolute;transform:translate(-50%,-50%);width:34px;height:42px;border-radius:17px 17px 5px 5px;border:0;padding:0;background:linear-gradient(#ffe684,#d99a14);box-shadow:0 4px 0 #6b4300,0 0 18px #ffc83d88;display:grid;place-items:center;font-size:18px;z-index:2;color:#3a2400}' +
    '.dq-door:before{content:"";position:absolute;inset:5px 6px 3px;border-radius:12px 12px 3px 3px;border:2px solid #8a5a0055}.dq-door.open{animation:dqDoor 1.6s ease-in-out infinite;background:linear-gradient(#fff3b0,#ffc83d)}.dq-door.won{background:linear-gradient(#ffe684,#b9860f);opacity:.9}' +
    '.dq-door.won:after{content:"\\2713";position:absolute;right:-6px;top:-6px;width:20px;height:20px;border-radius:50%;background:#2bb466;color:#fff;font:900 12px/20px system-ui}' +
    '@keyframes dqDoor{50%{box-shadow:0 4px 0 #6b4300,0 0 30px #ffe684}}' +
    '.dq-ku{display:flex;gap:12px;align-items:center;text-align:left;background:#ffffff0d;border:1px solid #ffffff17;border-radius:16px;padding:10px 12px;margin:8px 0}.dq-ku .e{font-size:28px;flex:none;width:36px;text-align:center}.dq-ku div{flex:1;font-size:13px;color:var(--sub)}.dq-ku b{display:block;color:var(--ink);font-size:15px}.dq-ku .dq-btn{flex:none;padding:8px 12px;font-size:13px}' +
    '.dq-mvc{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.dq-mvc button{padding:6px 10px!important;border-radius:999px!important;font-size:12px!important;background:#ffffff14!important}' +
    '.dq-chest{position:relative;width:150px;height:120px;margin:18px auto 6px}.dq-chest .bs,.dq-chest .ld{position:absolute;left:0;right:0;background:linear-gradient(#a8662a,#6e3d14);border:4px solid #ffc83d;box-shadow:inset 0 0 0 6px #0002}' +
    '.dq-chest .bs{bottom:0;height:68px;border-radius:6px 6px 14px 14px}.dq-chest .ld{bottom:64px;height:46px;border-radius:40px 40px 6px 6px;transform-origin:50% 100%;transition:transform .45s cubic-bezier(.3,1.6,.5,1)}' +
    '.dq-chest .bs:after{content:"";position:absolute;left:50%;top:-6px;width:22px;height:26px;margin-left:-11px;border-radius:4px;background:#ffc83d}.dq-chest.shk{animation:dqShk .12s linear 6}.dq-chest.op .ld{transform:translateY(-26px) rotate(-24deg)}' +
    '.dq-chest .rays{position:absolute;left:50%;top:40%;width:260px;height:260px;margin:-130px 0 0 -130px;border-radius:50%;background:repeating-conic-gradient(#ffe68466 0 12deg,transparent 12deg 30deg);opacity:0;transform:scale(.3);transition:.6s}.dq-chest.op .rays{opacity:1;transform:scale(1);animation:dqSpin 6s linear infinite}' +
    '.dq-dm{display:block;width:100%;aspect-ratio:16/10;cursor:pointer}.dq-dm.big{aspect-ratio:16/10;border-radius:16px;background:#0d0d24;margin:4px 0 0}.dq-it .pv .dq-play{position:absolute;right:6px;bottom:6px;width:26px;height:26px;border-radius:50%;background:#0008;display:grid;place-items:center;font-size:11px;pointer-events:none}' +
    '.dq-spw{display:inline-flex;align-items:center;gap:4px;margin-left:8px;padding:4px 10px!important;border-radius:999px!important;font-size:12px!important;background:#ffffff18!important}' +
    /* 10 Dec 2026 (Tate: key things crammed when playing): on phones the end-of-fight card grows down over the controls instead of squeezing into the arena */
    '@media(max-width:760px) and (orientation:portrait){.dq-arena{overflow:visible}.dq-arena>.dq-over{bottom:auto;min-height:100%;z-index:6;border-radius:14px;padding:18px 14px 20px;background:#0b0b22f2}}' +
    '.dq-over p:last-child{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}.dq-over p:last-child .dq-btn{margin:0}' +
    /* 10 Dec 2026 (Tate: "keys could be better, you only use the middle"): golden keys as a full page */
    '.dq-kh{position:relative;overflow:hidden;border-radius:24px;padding:20px 20px 18px 116px;min-height:120px;background:linear-gradient(135deg,#ffe684,#f0a81c 60%,#c9780a);color:#3a2400;box-shadow:0 5px 0 #7a4a00,inset 0 1px 0 #fff8}' +
    '.dq-kh .big{position:absolute;left:14px;top:50%;transform:translateY(-50%) rotate(-18deg);font-size:84px;filter:drop-shadow(0 4px 0 #8a5a0066)}.dq-kh .n{font:52px/1 "Lilita One",system-ui,sans-serif}.dq-kh .n small{font-size:22px;margin-left:6px}.dq-kh p{margin:6px 0 0;font-size:14px;font-weight:600;max-width:520px}' +
    '.dq-kh:after{content:"";position:absolute;right:-40px;top:-60px;width:200px;height:200px;border-radius:50%;background:#fff3;}' +
    '.dq-kg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:14px 0}@media(min-width:620px){.dq-kg{grid-template-columns:repeat(4,minmax(0,1fr))}}' +
    '.dq-kc{display:flex;flex-direction:column;border-radius:22px;overflow:hidden;background:linear-gradient(#34347a,#232356);box-shadow:0 4px 0 #0007,inset 0 1px 0 #ffffff26;text-align:left}' +
    '.dq-kc .art{height:104px;display:grid;place-items:center;font-size:58px;background:var(--kg);text-shadow:0 4px 0 #0003}.dq-kc .bd{padding:10px 12px 12px;display:flex;flex-direction:column;flex:1}.dq-kc b{font:20px/1.1 "Lilita One",system-ui,sans-serif}.dq-kc .s{font-size:13px;color:var(--sub);margin:4px 0 10px;flex:1}.dq-kc .dq-btn{width:100%;padding:10px 8px}' +
    '.dq-kc .art .c{font:800 12px/1 system-ui;position:absolute}.dq-kc .art{position:relative}.dq-kc .art i{position:absolute;right:10px;top:10px;font:800 12px/1 system-ui;font-style:normal;padding:5px 8px;border-radius:999px;background:#0006;color:#fff}' +
    '.dq-ksp{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding:2px 2px 10px;margin:0 -2px}.dq-ksp::-webkit-scrollbar{display:none}.dq-ksp button{flex:0 0 172px;scroll-snap-align:start;border-radius:20px;padding:6px 6px 10px!important;background:linear-gradient(#34347a,#232356)!important;box-shadow:0 4px 0 #0007;text-align:left;color:#fff}' +
    '.dq-ksp canvas{border-radius:14px;background:radial-gradient(circle at 50% 80%,#4a4aa0,#1b1b44)}.dq-ksp b{display:block;margin:8px 4px 0;font-size:14px}.dq-ksp span{display:block;margin:2px 4px 0;font-size:12px;color:var(--sub)}' +
    '.dq-kv{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}@media(min-width:620px){.dq-kv{grid-template-columns:repeat(8,minmax(0,1fr))}}.dq-kv div{border-radius:16px;background:#ffffff0c;border:1px solid #ffffff14;text-align:center;padding:4px 2px 8px;font-size:11px;color:var(--sub)}.dq-kv div.lk svg{filter:brightness(0) opacity(.35)}.dq-kv svg{width:100%;height:76px}' +
    '.dq-kt{display:flex;align-items:baseline;justify-content:space-between;margin:18px 2px 8px}.dq-kt h3{margin:0}.dq-kt span{font-size:13px;color:var(--sub)}' +
    /* full screen while playing: no help text; in portrait the fight sits at the top and the controls fill the rest of the screen */
    '.dq-full .dq-how{display:none}' +
    '@media (orientation:portrait){.dq-full{justify-content:flex-start!important;padding:max(0px,env(safe-area-inset-top)) 0 0!important}.dq-full .dq-arena{width:100vw!important}' +
    '.dq-full .dq-arena canvas{aspect-ratio:auto;height:calc(100dvh - 286px - env(safe-area-inset-top) - env(safe-area-inset-bottom));min-height:220px}' +
    '.dq-full .dq-pad2{flex:1;margin:0;padding:14px 16px max(14px,env(safe-area-inset-bottom))!important;gap:10px;align-items:stretch;background:linear-gradient(#1b1b40,#0a0a1c);border-top:1px solid #ffffff1c;box-shadow:0 -14px 30px #000a}' +
    '.dq-full .dq-joy{min-height:0;border:0;background:radial-gradient(ellipse at 50% 56%,#ffffff10,transparent 68%)}.dq-full .dq-joy .base{top:52%;width:128px;height:128px;margin:-64px 0 0 -64px}.dq-full .dq-joy span{opacity:.6}' +
    '.dq-full .dq-acts{grid-template-columns:repeat(3,68px);grid-template-rows:repeat(3,68px);gap:8px;align-self:center}.dq-full .dq-a{font-size:14px}.dq-full .dq-a.p{font-size:20px}}' +
    /* 10 Dec 2026 (Tate: spamming a button zoomed the page): no double-tap zoom, text selection or tap flash anywhere in the game */
    '.dq,.dq-full{touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}.dq button{touch-action:manipulation}.dq input,.dq textarea{-webkit-user-select:text;user-select:text}' +
    '@keyframes dqShk{25%{transform:rotate(-4deg)}75%{transform:rotate(4deg)}}@keyframes dqSpin{to{transform:rotate(360deg)}}' +
    '.dq-prz{animation:dqZoom .4s cubic-bezier(.2,1.5,.4,1)}.dq-prz svg{width:140px;height:150px}.dq-trial{display:inline-block;margin:6px 0 0;padding:5px 12px;border-radius:999px;background:#ffc83d22;color:var(--gold);font-weight:800;font-size:12px}' +
    '.dq-pop{-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);animation:dqFade .15s}.dq-pop>div{position:relative;background:linear-gradient(#302b7c,#1d1d50);border:2px solid #ffffff24;border-radius:26px;box-shadow:0 24px 60px #000b;animation:dqZoom .28s cubic-bezier(.2,1.5,.4,1)}' +
    '.dq-pop>div.rb{padding-top:0;margin-top:22px}.dq-rib{display:table;margin:-20px auto 6px;padding:9px 28px;border-radius:14px;font:26px/1 "Lilita One",system-ui,sans-serif;background:linear-gradient(#ff7166,#d1342a);box-shadow:0 4px 0 #7a1a14;text-shadow:0 2px 0 #0004}.dq-rib.gold{background:linear-gradient(#ffe684,#f5a623);color:#3a2400;box-shadow:0 4px 0 #a35f00;text-shadow:none}' +
    '.dq-xc{position:absolute;top:10px;right:10px;width:34px;height:34px;border-radius:50%;background:#0006!important;font:18px/1 system-ui;display:grid;place-items:center}' +
    '.dq-vs{display:flex;align-items:flex-end;justify-content:center;height:128px;margin:2px 0 4px}.dq-vs svg{width:118px;height:128px}.dq-vs span{font:30px/1 "Lilita One",system-ui,sans-serif;color:var(--gold);text-shadow:0 3px 0 #0007;align-self:center;margin:0 -10px}' +
    '.dq-s3{font-size:36px;letter-spacing:6px;color:var(--gold);line-height:1;text-shadow:0 3px 0 #0006;margin:4px 0}.dq-s3 i{font-style:normal;color:#ffffff22;text-shadow:none}' +
    '.dq-rew{display:inline-flex;gap:8px;align-items:center;background:#0005;border-radius:999px;padding:5px 14px 5px 5px;font:18px/1 "Lilita One",system-ui,sans-serif;color:var(--gold);margin:8px 0 14px}' +
    '@keyframes dqZoom{from{transform:scale(.6);opacity:0}}@keyframes dqFade{from{opacity:0}}' +
    '.dq-rsc{background:linear-gradient(#34347a,#232356)!important;border:0!important;border-radius:20px!important;box-shadow:0 4px 0 #0007,inset 0 1px 0 #ffffff26;transition:transform .1s}.dq-rsc:active{transform:scale(.97)}.dq-rsc.cur{box-shadow:0 0 0 3px var(--gold),0 4px 0 #0007!important}.dq-rsc .k{box-shadow:inset 0 -3px 0 #0003}.dq-rsc.done .k{background:linear-gradient(#5fe39a,#2bb466)!important}.dq-rsc.cur .k{background:linear-gradient(#fff08a,#ffc83d)!important}' +
    '.dq-myf{display:flex;gap:12px;align-items:center;border-radius:22px;padding:12px;margin:0 0 16px;border:1px solid #ffffff1c;background:radial-gradient(60% 70% at 20% 80%,#ffc83d33,transparent 70%),linear-gradient(#2e2777,#1a1a46)}.dq-myf svg{flex:none;width:118px;height:128px}.dq-myf b{display:block;font:24px/1.05 "Lilita One",system-ui,sans-serif;font-weight:400}.dq-myf .s{color:var(--sub);font-size:13px;margin:2px 0 8px}.dq-myf .dq-btn{min-height:40px;padding:8px 14px;font-size:15px;margin:0 6px 6px 0}' +
    '.dq-fg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}@media(min-width:620px){.dq-fg{grid-template-columns:repeat(5,minmax(0,1fr))}}' +
    '.dq-ft{position:relative;border-radius:18px;padding:6px 6px 8px;text-align:center;background:linear-gradient(#34347a,#232356);box-shadow:0 4px 0 #0007,inset 0 1px 0 #ffffff26;transition:transform .1s}.dq-ft:active{transform:scale(.95)}.dq-ft svg{display:block;width:100%;aspect-ratio:1;border-radius:13px;background:radial-gradient(circle at 50% 85%,#4a4aa0,#1b1b44)}' +
    '.dq-ft b{display:block;font:14px/1.1 "Lilita One",system-ui,sans-serif;font-weight:400;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dq-ft.sel{background:linear-gradient(#ffe684,#f5a623);color:#3a2400;box-shadow:0 4px 0 #a35f00}' +
    '.dq-ft.lk svg{filter:brightness(.25) saturate(0)}.dq-ft .lkb{position:absolute;left:6px;right:6px;top:30%;font:800 11px/1.2 Nunito,system-ui,sans-serif;color:#fff}.dq-ft .lkb i{display:block;font-style:normal;font-size:22px;margin-bottom:2px}.dq-ft .ok{position:absolute;top:2px;right:2px;width:24px;height:24px;border-radius:50%;background:#2bb466;color:#fff;font:900 14px/24px system-ui;box-shadow:0 2px 0 #0005}' +
    '.dq-big{display:block;margin:0 auto;width:170px;height:184px}.dq-sts{display:grid;grid-template-columns:70px 1fr;gap:7px 10px;align-items:center;text-align:left;font-weight:800;font-size:13px;margin:10px 0}.dq-sts .sb{display:flex;gap:3px}.dq-sts .sb i{flex:1;height:10px;border-radius:3px;background:#ffffff18}.dq-sts .sb i.on{background:linear-gradient(#7ad0ff,#3a8af0)}.dq-sts .pw i.on{background:linear-gradient(#ff8a7a,#e0352c)}.dq-sts .df i.on{background:linear-gradient(#7af0ae,#2bb466)}' +
    '.dq-cats{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 0 12px;padding-bottom:2px}.dq-cats::-webkit-scrollbar{display:none}.dq-cat{flex:none;padding:9px 14px;border-radius:999px;background:#ffffff10;font-weight:800;font-size:14px;min-height:40px}.dq-cat.on{background:linear-gradient(#ffe684,#ffc83d);color:#3a2400}' +
    '.dq-sg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}@media(min-width:620px){.dq-sg{grid-template-columns:repeat(4,minmax(0,1fr))}}' +
    '.dq-it{position:relative;display:flex;flex-direction:column;border-radius:20px;padding:8px;background:linear-gradient(#34347a,#232356);box-shadow:0 4px 0 #0007,inset 0 1px 0 #ffffff26}.dq-it.on{box-shadow:0 0 0 3px var(--gold),0 4px 0 #0007}.dq-it .pv{position:relative;height:118px;border-radius:14px;display:grid;place-items:center;background:radial-gradient(circle at 50% 80%,#4a4aa0,#1b1b44);overflow:hidden}' +
    '.dq-it .pv svg{width:100%;height:100%}.dq-it .pv .e{font-size:58px;filter:drop-shadow(0 6px 6px #0007)}.dq-it b{font:16px/1.1 "Lilita One",system-ui,sans-serif;font-weight:400;margin:8px 2px 2px}.dq-it .s{font-size:12px;color:var(--sub);font-weight:700;margin:0 2px 8px;min-height:15px}.dq-it .dq-btn{margin-top:auto;min-height:40px;padding:8px;font-size:16px;display:flex;align-items:center;justify-content:center;gap:6px}' +
    '.dq-it .tg{position:absolute;top:14px;left:14px;font:900 10px/1 Nunito,system-ui,sans-serif;background:#2bb466;color:#fff;border-radius:999px;padding:4px 7px;z-index:1}.dq-it .tg.r{background:#8e5cf7}' +
    '.dq.app .dq-tab i svg{display:block;width:26px;height:26px}.dq.app .dq-tab.on{background:none}.dq.app .dq-tab.on i{transform:translateY(-2px) scale(1.12)}.dq.app .dq-tab i{transition:transform .15s;filter:none}.dq.app .dq-tab.on i svg{filter:drop-shadow(0 3px 6px #ffc83d66)}' +
    '.dq.app .dq-tab{position:relative}.dq.app .dq-tab.on::after{content:"";position:absolute;top:-6px;left:30%;right:30%;height:3px;border-radius:0 0 3px 3px;background:var(--gold)}' +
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
    if (kind === 'spin') { const a = p * Math.PI * 4; P.rf = [Math.cos(a) * 58, -62 + Math.sin(a) * 30 - 20 * s]; P.lh = [-20, -104]; P.rh = [24, -104]; }
    if (kind === 'fly') { P.lift = 46 * s; P.rf = [15 + 58 * s, -66]; P.lf = [-10, -30 * s]; P.lh = [-18, -100]; P.rh = [10, -106]; }
    if (kind === 'combo') { const k = Math.floor(p * 3) % 3, q = (p * 3) % 1, t = Math.sin(q * Math.PI); if (k === 1) P.rf = [15 + 50 * t, -62 * t]; else P.rh = [20 + 40 * t, -100 + (k === 2 ? -10 : 0)]; }
    // 10 Dec 2026 (Tate: "more special moves, inspired by Dragon Ball Z"): energy moves
    if (kind === 'blast') { P.rh = [20 + 44 * s, -98]; P.lh = [8 + 30 * s, -94]; P.lf = [-22, 0]; }
    if (kind === 'volley') { const k = Math.floor(p * 6) % 2, tt = Math.sin(((p * 6) % 1) * Math.PI); if (k) { P.rh = [20 + 42 * tt, -100]; P.lh = [10, -92]; } else { P.lh = [14 + 42 * tt, -96]; P.rh = [14, -90]; } P.lf = [-22, 0]; }
    if (kind === 'wave') { if (p < .45) { P.lh = [-16, -80]; P.rh = [-10, -84]; P.sh = [-6, -100]; P.head = [-6, -116]; } else { P.lh = [52, -98]; P.rh = [56, -94]; P.sh = [6, -101]; } P.lf = [-26, 0]; P.rf = [22, 0]; }
    if (kind === 'flash') { if (p < .3) { P.hip = [0, -54]; P.sh = [4, -92]; P.head = [6, -108]; P.lf = [-22, 0]; P.rf = [22, 0]; } else { const q = Math.sin(Math.min(1, (p - .3) / .4) * Math.PI); P.rh = [20 + 46 * q, -100]; P.rf = [15 + 30 * q, -30 * q]; } }
    if (kind === 'meteor') { if (p < .45) { P.lf = [-12, -32]; P.rf = [14, -36]; P.lh = [-22, -124]; P.rh = [22, -126]; } else { P.rf = [42, -22]; P.lf = [-8, -40]; P.lh = [-26, -112]; P.rh = [34, -118]; } }
    if (kind === 'aura') { P.lh = [-30, -78]; P.rh = [30, -78]; P.lf = [-24, 0]; P.rf = [24, 0]; P.head = [0, -119]; }
    if (kind === 'orb') { if (p < .6) { P.lh = [-16, -162]; P.rh = [16, -162]; } else { P.lh = [40, -124]; P.rh = [48, -118]; P.sh = [8, -101]; } P.lf = [-22, 0]; }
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
    const P = pose(kind, p || 0), Z = 4, bw = 180 * sc, bh = 200 * sc, ox = x - bw / 2, oy = y - bh + 12 * sc;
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
    // 9 Dec 2026 (Tate): say why a bought special isn't the one used (it needs a higher real belt), 
    const spNote = (me, ok) => { if (!ok) toast(MOVENAME[me.sp] + ' works at ' + BELTS[MOVEBELT[me.sp]][0] + ' belt. Your special is the ' + MOVENAME.kick.toLowerCase() + ' for now.'); };
    const toast = (t) => { const d = document.createElement('div'); d.className = 'dq-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2800); };
    const done = () => Object.keys(G.best).filter((k) => k.startsWith('level:')).length;
    const gameLvl = () => { let i = 0; LEVELS.forEach((l, k) => { if (done() >= l[1]) i = k; }); return i; };
    const lvl = () => Math.max(gameLvl(), o.starsLevel || 0);
    const owns = (id) => G.owned.includes(id) || (G.shop[id] && !G.shop[id].c && !G.shop[id].needs) || (G.shop[id] && ((G.shop[id].needs === 'practice' && (G.keysEver || 0) > 0) || (G.shop[id].needs === 'streak' && G.streak)));
    const wearOf = (k) => { const id = G.wear && G.wear[k]; return id && G.shop[id] ? G.shop[id].v : null; };
    function charOf(id) {
      const c = CHARS.find((x) => x.id === id) || CHARS[0]; if (c.id !== 'you') return c;
      const mv = wearOf('move') || 'kick';
      return { ...c, name: (kid.name || '').split(' ')[0] || 'My fighter', gi: wearOf('gi') || c.gi, band: wearOf('band') || c.band, sp: mv, skin: local.skin || SKINS[1], hair: local.hair || HAIRS[0], long: !!local.long };
    }
    const beltFor = (c) => c.id === 'you' ? G.belt : 8;
    const api = (act, b) => o.api(act, Object.assign({ member: kid.id }, b || {}));
    const APP = !!o.app, KIDS = o.kids || [];
    const bar = APP ? '<div class="dq-bar"><button class="dq-x" id="dqExit" aria-label="Back to the Member Hub"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 4 6.5 10l6 6"/></svg></button>' +
      '<div class="dq-ttl">Dojo Quest<small>' + esc((kid.name || '').split(' ')[0]) + '\u2019s game</small></div>' +
      (KIDS.length > 1 ? '<div class="dq-kids">' + KIDS.map((k) => '<button class="dq-kid' + (k.id === kid.id ? ' on' : '') + '" data-dqkid="' + esc(k.id) + '">' + esc(String(k.name || '').split(' ')[0]) + '</button>').join('') + '</div>' : '') + '</div>' : '';
    const ico = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
    const TABI = { play: ico('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'), fighters: ico('<circle cx="12" cy="7" r="3.4"/><path d="M5 21v-1.5A5.5 5.5 0 0 1 10.5 14h3a5.5 5.5 0 0 1 5.5 5.5V21"/><path d="M8 17.5h8"/>'),
      shop: ico('<path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>'), studio: ico('<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.6-.9 1.2-1.8-.5-1-.1-2.2 1.2-2.2H17a4 4 0 0 0 4-4c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10.5" cy="7" r="1.2" fill="currentColor"/><circle cx="15" cy="7.5" r="1.2" fill="currentColor"/>') };
    root.innerHTML = CSS + '<div class="dq' + (APP ? ' app' : '') + '">' + bar + '<div class="dq-top" id="dqTop"></div><div class="dq-tabs">' + [['play', 'Play'], ['fighters', 'Fighters'], ['shop', 'Shop'], ['studio', APP ? 'Studio' : 'Design studio']].map((t) => '<button class="dq-tab" data-t="' + t[0] + '">' + (APP ? '<i>' + TABI[t[0]] + '</i>' : '') + t[1] + '</button>').join('') + '</div><div id="dqStage"></div></div>';
    const dqEl = root.querySelector('.dq'), fighting = (on) => dqEl.classList.toggle('fighting', !!on);
    if (APP) { root.querySelector('#dqExit').onclick = () => { stop(); if (o.onExit) o.onExit(); };
      root.querySelectorAll('[data-dqkid]').forEach((b) => { b.onclick = () => { if (b.dataset.dqkid !== kid.id && o.onKid) { stop(); o.onKid(b.dataset.dqkid); } }; }); }
    const $ = (id) => root.querySelector('#' + id), stage = $('dqStage');
    root.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => go(b.dataset.t); });
    // a tiny buzz on taps in the menus (phones that support it), never during a fight
    root.addEventListener('pointerdown', (e) => { if (!fight && navigator.vibrate && e.target.closest && e.target.closest('button:not(:disabled)')) { try { navigator.vibrate(6); } catch (x) {} } }, { passive: true });
    function top() {
      const li = lvl(), nx = LEVELS[li + 1], d0 = done(), pc = nx ? Math.min(100, Math.round((d0 - LEVELS[li][1]) / Math.max(1, nx[1] - LEVELS[li][1]) * 100)) : 100;
      $('dqTop').className = 'dq-hud2';
      $('dqTop').innerHTML = '<div class="dq-lvb"><span class="n">' + (li + 1) + '</span><div class="t">' + LEVELS[li][0] + '<small>' + (nx ? d0 + ' / ' + nx[1] + ' levels' : d0 + ' levels') + '</small><div class="dq-xp"><i style="width:' + pc + '%"></i></div></div></div>' +
        (o.view ? '<span class="dq-prev">Preview</span>' : '') + '<span class="dq-coin"><span class="dq-ci">C</span>' + G.coins + '</span>';
    }
    function go(t) { if (t === 'play' && fight) { autoPage = true; scrollMe = true; } stop(); if (stage.classList.contains('dq-full')) full(false); tab = t; root.querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === t)); ({ play, fighters, shop, studio })[t](); top(); if (APP && t !== 'play') scrollTo(0, 0); }
    function after(r) { if (r && r.coins !== undefined) G.coins = r.coins; if (r && r.stars) { toast('+' + r.stars + ' AMA Star' + (r.stars === 1 ? '' : 's') + '!'); if (o.onStars) o.onStars(); } top(); }

    /* ---------- levels: endless, made from the world and the level number ---------- */
    function levelOf(w, n, kind) {
      const r = rnd(w * 100003 + n * 7919 + (kind === 'bonus' ? 55 : kind === 'daily' ? 991 : kind === 'door' ? 4242 : 0));
      if (kind === 'door') { const sty = ['counter', 'rusher', 'blocker', 'speedy', 'tank'][(n / 10 + w) % 5]; // a golden door's guardian: a champion-strength fight
        return { w, n, kind, quiz: false, d: Math.min(.94, .25 + w * .07 + Math.min(n, 400) * .0022), name: 'Golden Guardian ' + NAMES[Math.floor(r() * NAMES.length)], dummy: false, boss: false, big: true, twist: '', style: sty,
          hp: Math.round(135 * (sty === 'tank' ? 1.3 : sty === 'speedy' ? .8 : 1)), gi: '#8a6410', belt: Math.min(8, w + 1), coins: 60, seed: r }; }
      const boss = kind === 'boss', big = kind === 'level' && n % 25 === 0, quiz = kind === 'level' && n % 7 === 0 && !big, target = kind === 'level' && n % 10 === 0 && !big;
      const d = Math.min(.94, (kind === 'bonus' ? .2 : .1) + w * .07 + Math.min(n, 400) * .0022 + (boss ? .25 : big ? .12 : 0));
      // 9 Dec 2026: a twist every third level (bonus and daily levels always have one), and a fighting style for (nearly) every opponent
      const twist = kind === 'level' && !quiz && !target && !big && n > 3 && n % 3 === 0 ? TWL[(Math.floor(n / 3) + w) % TWL.length] : kind === 'bonus' ? TWL[(n + w) % TWL.length] : kind === 'daily' ? TWL[Math.floor(r() * TWL.length)] : '';
      const style = target || twist === 'boards' || (kind === 'level' && w === 0 && n <= 2) ? '' : boss ? ['rusher', 'counter', 'blocker', 'tank'][w % 4] : STK[(n * 5 + w * 3 + Math.floor(r() * 2)) % STK.length];
      const name = boss ? 'The ' + BELTS[w][0] + ' Belt Boss' : big ? 'Champion ' + NAMES[Math.floor(r() * NAMES.length)] : target ? 'Target practice' : twist === 'boards' ? 'Board break' : kind === 'bonus' ? 'Shadow ' + NAMES[Math.floor(r() * NAMES.length)] : NAMES[Math.floor(r() * NAMES.length)];
      const hp = Math.round((boss ? 160 : big ? 130 : target ? 70 : 100) * (style === 'tank' ? 1.4 : style === 'speedy' ? .75 : 1) * (twist === 'giant' ? 1.6 : twist === 'tag' ? .8 : 1));
      return { w, n, kind, quiz, d, name, dummy: target, boss, big, twist, style, hp, gi: boss ? '#2a0b16' : kind === 'bonus' ? '#151515' : GICOL[Math.floor(r() * GICOL.length)], belt: boss ? Math.min(8, w + 1) : w,
        coins: Math.min(60, 5 + Math.floor(n / 4) + w * 2 + (big ? 15 : 0) + (boss ? 30 : 0) + (twist ? 4 : 0)), seed: r };
    }
    function play() {
      const open = G.worlds[world] || 0, wNums = Object.keys(G.worlds).map(Number).sort((a, b) => a - b), per = 20, maxPage = Math.floor((open + 4) / per);
      let cur = 1; while (cur <= open && G.best['level:' + world + ':' + cur]) cur++; // the next level to beat
      if (autoPage) { page = Math.floor((Math.min(cur, open) - 1) / per); autoPage = false; } if (page > maxPage) page = maxPage; if (page < 0) page = 0;
      const from = page * per + 1, to = Math.min(from + per - 1, open + 5), bossOpen = world === G.belt && !G.bossDone.includes(world), bonusOpen = G.bonus.includes(world), dailyOpen = G.daily !== today;
      const me = charOf(local.fighter), wc = BELTS[world][1], canPlay = cur <= open, inWorld = Object.keys(G.best).filter((k) => k.startsWith('level:' + world + ':')).length;
      const mode = (k, cls, art, ttl, s, bdg, hot, off) => '<button class="dq-mode ' + cls + (off ? ' off' : '') + '" data-sp="' + k + '">' + (bdg ? '<span class="bdg' + (hot ? ' hot' : '') + '">' + bdg + '</span>' : '') + '<span class="art">' + art + '</span><b>' + ttl + '</b><span class="s">' + s + '</span></button>';
      const rsT = local.rs && local.rs.st ? local.rs.st + ' stage' + (local.rs.st === 1 ? '' : 's') + ' cleared' : 'Waves of fighters. How far can you go?';
      stage.innerHTML = '<div class="dq-lobby" style="--wc:' + wc + '"><span class="dq-wname"><span class="dq-belt" style="background:' + wc + '"></span>' + BELTS[world][0] + ' World</span>' +
        '<div class="dq-hero"><div class="dq-plat"></div><svg viewBox="20 30 160 180">' + figSVG(me, 'idle', 0, 100, 205, 1, beltFor(me)) + '</svg></div>' +
        '<button class="dq-playbtn' + (canPlay ? '' : ' wait') + '" id="dqGo">' + (canPlay ? 'PLAY' : 'NEXT CLASS') + '<small>' + (canPlay ? 'Level ' + cur + (levelOf(world, cur, 'level').quiz ? ' · Quiz' : '') : 'Come to class to open ' + G.rules.perClass + ' more levels' + (G.keys ? ', or use a golden key' : '')) + '</small></button>' +
        (trialSp ? '<span class="dq-trial">&#128273; ' + esc(MOVENAME[trialSp]) + ' ready for your next fight</span>' : '') + '<div class="dq-subrow"><span>' + esc(me.name) + '</span><span>&middot;</span><span>' + inWorld + ' of ' + open + ' levels done</span></div></div>' +
        '<div class="dq-modes">' + mode('daily', 'm-daily', '&#127919;', 'Daily challenge', dailyOpen ? 'A new fight every day. +40 coins' : 'Done! A new one tomorrow', dailyOpen ? 'NEW' : 'DONE', dailyOpen, !dailyOpen) +
          mode('rush', 'm-rush', '&#127754;', 'Dojo Rush', rsT + (local.rush && local.rush.score ? ' · best ' + local.rush.score : ''), 'WAVES', false, false) +
          (world === G.belt ? mode('boss', 'm-boss', '&#128121;', BELTS[world][0] + ' belt boss', bossOpen ? 'Beat it for real AMA Stars' : 'Beaten! Grade up for a new boss', bossOpen ? 'BOSS' : 'BEATEN', bossOpen, !bossOpen) : '') +
          mode('bonus', 'm-bonus', '&#129399;', 'Shadow world', bonusOpen ? '20 shadow fighters to beat' : 'Watch your grading video to open', bonusOpen ? '20 FIGHTS' : 'LOCKED', false, !bonusOpen) + '</div>' +
        '<div class="dq-worlds">' + wNums.map((w) => '<button class="dq-world' + (w === world ? ' on' : '') + '" data-w="' + w + '"><span class="dq-belt" style="background:' + BELTS[w][1] + '"></span>' + BELTS[w][0] + ' <span class="dq-lock" style="color:#fff">' + G.worlds[w] + '</span></button>').join('') +
        (G.belt < 8 ? '<span class="dq-world" style="opacity:.5"><span class="dq-belt" style="background:' + BELTS[G.belt + 1][1] + '"></span>' + BELTS[G.belt + 1][0] + ' &#128274;</span>' : '') + '</div>' +
        '<div class="dq-sec"><button class="dq-rnd" id="dqPrev"' + (page ? '' : ' disabled') + ' aria-label="Earlier levels">&lsaquo;</button><div style="text-align:center"><h3>Levels ' + from + ' to ' + to + '</h3><p class="sub">' + BELTS[world][0] + ' belt: ' + esc(MEANING[world][1]) + '</p></div>' +
        '<button class="dq-rnd" id="dqNext"' + (page < maxPage ? '' : ' disabled') + ' aria-label="More levels">&rsaquo;</button></div>' + pathHtml(from, to, open, cur) +
        '<div class="dq-info"><span class="k">&#128273;</span><div><b>' + open + ' levels open.</b> Every class opens ' + G.rules.perClass + ' more (' + G.classesHere + ' class' + (G.classesHere === 1 ? '' : 'es') + ' at this belt). When an instructor checks your practice video you get a golden key.</div><button class="dq-btn gold" id="dqKeys">&#128273; Keys<span class="dq-kn">' + (G.keys || 0) + '</span></button></div>';
      $('dqKeys').onclick = keySheet;
      $('dqGo').onclick = () => { if (!canPlay && G.keys) return keySheet(); if (!canPlay) return toast('Come to your next class to open ' + G.rules.perClass + ' more levels!'); lvPop(cur); };
      stage.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => { world = +b.dataset.w; page = 0; play(); }; });
      $('dqPrev').onclick = () => { page--; play(); }; $('dqNext').onclick = () => { page++; play(); };
      stage.querySelectorAll('[data-door]').forEach((b) => { b.onclick = () => doorPop(+b.dataset.door); });
      stage.querySelectorAll('[data-lv]').forEach((b) => { b.onclick = () => { const n = +b.dataset.lv; if (n > open) return toast('Come to your next class to open ' + G.rules.perClass + ' more levels!'); lvPop(n); }; });
      const pj = stage.querySelector('.dq-lv.pop'); if (pj && scrollMe) setTimeout(() => pj.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60); scrollMe = false; justWon = '';
      stage.querySelectorAll('[data-sp]').forEach((b) => { b.onclick = () => { const k = b.dataset.sp;
        if (k === 'daily') { if (!dailyOpen) return toast('You did today’s challenge. Come back tomorrow!'); const n = +today.replace(/-/g, '') % 997; startFight(levelOf(G.belt, 30 + n % 60, 'daily')); }
        if (k === 'boss') { if (!bossOpen) return toast('Grade to your next belt in real life to open a new boss.'); startFight(levelOf(world, 50, 'boss')); }
        if (k === 'rush') { rushMenu(); return; }
        if (k === 'bonus') { if (!bonusOpen) return toast('Watch your grading video in the Member Hub to open this world.'); bonusPick(); } }; });
    }
    // 9 Dec 2026 (Tate: "once you do a level you can see it"): the levels as a winding path. Beaten levels are green with a tick and
    // their stars, the next one glows with your fighter on it, twists are named under the level, and a level just beaten pops.
    let autoPage = true, scrollMe = true, justWon = '';
    function pathHtml(from, to, open, cur) {
      const cols = 5, rowH = 104, cnt = to - from + 1, rows = Math.ceil(cnt / cols), H = rows * rowH + 24, pts = [];
      for (let i = 0; i < cnt; i++) { const row = (i / cols) | 0, c = i % cols, col = row % 2 ? cols - 1 - c : c; pts.push([10 + col * 20, 56 + row * rowH]); }
      let ln = '';
      for (let i = 0; i < cnt - 1; i++) { const dn = G.best['level:' + world + ':' + (from + i)] && G.best['level:' + world + ':' + (from + i + 1)];
        ln += '<line x1="' + pts[i][0] + '" y1="' + pts[i][1] + '" x2="' + pts[i + 1][0] + '" y2="' + pts[i + 1][1] + '" stroke="' + (dn ? '#ffc83d' : from + i + 1 <= open ? '#5a5ab0' : '#2f2f66') + '" stroke-width="' + (dn ? 7 : 6) + '" stroke-linecap="round"' + (from + i + 1 > open ? ' stroke-dasharray="2 12"' : '') + ' vector-effect="non-scaling-stroke"/>'; }
      const me = charOf(local.fighter), meSvg = '<svg class="dq-me" viewBox="20 40 160 170">' + figSVG(me, 'idle', 0, 100, 205, 1, beltFor(me)) + '</svg>';
      return '<div class="dq-path" style="height:' + H + 'px"><svg class="ln" viewBox="0 0 100 ' + H + '" preserveAspectRatio="none">' + ln + '</svg>' +
        pts.map((pt, i) => { const n = from + i, L = levelOf(world, n, 'level'), key = 'level:' + world + ':' + n, b = G.best[key], lk = n > open;
          const cls = lk ? ' lk' : b ? ' done' : n === cur ? ' cur' : L.quiz ? ' q' : L.big ? ' b' : L.twist === 'boards' ? ' bk' : '';
          const tag = lk || L.dummy ? '' : L.quiz ? 'Quiz' : L.dummy ? 'Targets' : L.big ? 'Champion' : L.twist ? TWISTS[L.twist].t : '';
          return '<button class="dq-lv dq-node' + cls + (key === justWon ? ' pop' : '') + '" style="left:' + pt[0] + '%;top:' + pt[1] + 'px" data-lv="' + n + '" aria-label="Level ' + n + (b ? ', beaten' : '') + '">' + (lk ? '&#128274;' : n) +
            (b ? '<span class="ck">&#10003;</span><i>' + '&#9733;'.repeat(b) + '</i>' : '') + (tag ? '<span class="dq-tw">' + esc(tag) + '</span>' : '') + (n === cur && !lk ? meSvg : '') + '</button>' + doorHtml(n, pt, lk); }).join('') + '</div>';
    }
    // 10 Dec 2026 (Tate): a golden door beside every 10th level. A golden key opens it: a guardian fight for +50 coins, and a treasure
    // chest the first time you beat it.
    const doorKey = (n) => world + ':' + n, doorOpen = (n) => (G.doors || []).includes(doorKey(n));
    function doorHtml(n, pt, lk) {
      if (n % 10 || lk) return ''; const won = G.best['door:' + world + ':' + n], op = doorOpen(n);
      return '<button class="dq-door' + (won ? ' won' : op ? ' open' : '') + '" style="left:' + pt[0] + '%;top:' + (pt[1] + 56) + 'px" data-door="' + n + '" aria-label="Golden door ' + n / 10 + '">' + (op ? '&#10024;' : '&#128273;') + '</button>';
    }
    function doorPop(n) {
      const op = doorOpen(n), won = G.best['door:' + world + ':' + n], L = levelOf(world, n, 'door'), me = charOf(local.fighter);
      sheet('<span class="dq-rib gold">Golden door</span><button class="dq-xc" data-x="1" aria-label="Close">&#10005;</button>' +
        '<div class="dq-vs"><svg viewBox="10 20 180 190">' + figSVG(me, 'idle', 0, 100, 205, 1, beltFor(me)) + '</svg><span>VS</span><svg viewBox="10 20 180 190" style="transform:scaleX(-1)">' + figSVG({ gi: L.gi, band: '#ffc83d' }, 'idle', .3, 100, 205, 1, L.belt) + '</svg></div>' +
        '<p style="margin:2px 0 4px;font:19px/1.15 \'Lilita One\',system-ui,sans-serif">' + esc(L.name) + '</p>' +
        '<p class="sub" style="margin:0 0 12px">' + (won ? 'You beat this guardian. Play again for coins.' : 'A tough guardian guards this door. Beat it for +50 coins and a treasure chest the first time.') + '</p>' +
        (op ? '<button class="dq-btn gold big" data-go="1">Fight!</button>' : G.keys ? '<button class="dq-btn gold big" data-open="1">&#128273; Open it</button><p class="sub" style="margin:8px 0 0;font-size:13px">Uses 1 golden key. You have ' + G.keys + '.</p>' : '<button class="dq-btn alt big" disabled>&#128273; You need a golden key</button><p class="sub" style="margin:10px 0 0;font-size:13px">Send a practice video in the Member Hub. When your instructor checks it, you get a key.</p>'),
        async (b, d) => {
          if (b.dataset.go) { d.remove(); startFight(L); }
          if (b.dataset.open) { b.disabled = true; const r = await useKey('door', { world, level: n }); if (!r) { b.disabled = false; return; } G.doors = (G.doors || []).concat(doorKey(n)); d.remove(); play(); toast('The golden door is open!'); doorPop(n); }
        });
    }
    async function useKey(use, extra) {
      const r = await api('keyuse', Object.assign({ use }, extra || {})).catch(() => null);
      if (r && r.ok && r.preview) { toast('Staff preview: no key is used.'); return r; }
      if (r && r.ok) { G.keys = r.keys; if (r.worlds) G.worlds = r.worlds; if (r.prize && r.prize.item && !G.owned.includes(r.prize.item)) G.owned.push(r.prize.item); after(r); return r; }
      toast(r && r.error || 'No internet just now.'); return null;
    }
    let trialSp = null;
    function keySheet() { // the golden keys page (full width)
      stop(); const n = G.keys || 0, open = G.worlds[G.belt] || 0, doorsHere = Math.floor(open / 10), doorsOpen = (G.doors || []).filter((d) => d.startsWith(G.belt + ':')).length;
      const lockedSp = Object.keys(MOVEBELT).filter((m) => MOVEBELT[m] > G.belt && MOVENAME[m]).sort((a, b) => MOVEBELT[a] - MOVEBELT[b]);
      const vault = Object.entries(G.shop).filter(([, it]) => it.needs === 'vault'), found = vault.filter(([id]) => G.owned.includes(id)).length, you = charOf('you');
      const kc = (k, art, grad, ttl, txt, btn, badge) => '<div class="dq-kc"><div class="art" style="--kg:' + grad + '">' + art + (badge ? '<i>' + badge + '</i>' : '') + '</div><div class="bd"><b>' + ttl + '</b><span class="s">' + txt + '</span>' + btn + '</div></div>';
      const kb = (k, t) => '<button class="dq-btn ' + (n ? 'gold' : 'alt') + '" data-k="' + k + '"' + (n ? '' : ' disabled') + '>' + t + '</button>';
      stage.innerHTML = '<div class="dq-sec" style="justify-content:flex-start;gap:12px"><button class="dq-rnd" id="dqKb" aria-label="Back">&lsaquo;</button><h2 style="margin:0">Golden keys</h2></div>' +
        '<div class="dq-kh"><span class="big">&#128273;</span><div class="n">' + n + '<small>key' + (n === 1 ? '' : 's') + '</small></div><p>Send a practice video in the Member Hub. When your instructor checks it, you get a golden key (one a week).</p></div>' +
        '<div class="dq-kg">' +
          kc('chest', '&#127873;', 'linear-gradient(135deg,#a8662a,#5a2f0e)', 'Treasure chest', 'A rare uniform or headband you can’t buy, or a pile of coins.', kb('chest', 'Open &middot; 1 key'), found + '/' + vault.length + ' found') +
          kc('bridge', '&#127753;', 'linear-gradient(135deg,#3aa0ff,#1a4fa8)', 'Bridge', '5 more levels in your ' + BELTS[G.belt][0].toLowerCase() + ' belt world, right now.', kb('bridge', '+5 levels &middot; 1 key'), open + ' open') +
          kc('door', '&#128682;', 'linear-gradient(135deg,#ffe684,#c98a0e)', 'Golden doors', 'A door under every 10th level. Beat its guardian for a chest.', '<button class="dq-btn alt" data-k="map">Find them on the map</button>', doorsOpen + '/' + doorsHere + ' open') +
          kc('rush', '&#127754;', 'linear-gradient(135deg,#2bd1c4,#14608a)', 'Dojo Rush', 'Knocked out? Use a key to keep going from the same wave.', '<button class="dq-btn alt" data-k="rush">Play Dojo Rush</button>') +
        '</div>' +
        '<div class="dq-kt"><h3>Try a special for one fight</h3><span>Tap to watch</span></div>' +
        (lockedSp.length ? '<div class="dq-ksp">' + lockedSp.map((m) => '<button data-tr="' + m + '"><canvas class="dq-dm" data-dm="' + m + '"></canvas><b>' + esc(MOVENAME[m]) + '</b><span>From ' + BELTS[MOVEBELT[m]][0].toLowerCase() + ' belt</span></button>').join('') + '</div>'
          : '<p class="sub">Your belt has every special already!</p>') +
        '<div class="dq-kt"><h3>Chest finds</h3><span>' + found + ' of ' + vault.length + '</span></div><div class="dq-kv">' +
          vault.map(([id, it]) => { const c = Object.assign({}, you, it.kind === 'gi' ? { gi: it.v } : { band: it.v }), has = G.owned.includes(id);
            return '<div class="' + (has ? '' : 'lk') + '"><svg viewBox="10 20 180 190">' + figSVG(c, 'idle', 0, 100, 205, 1, G.belt) + '</svg>' + (has ? esc(it.t) : '?') + '</div>'; }).join('') + '</div>';
      $('dqKb').onclick = () => go('play');
      stage.querySelectorAll('[data-dm]').forEach((cv) => demo(cv, cv.dataset.dm));
      stage.querySelectorAll('[data-tr]').forEach((b) => { b.onclick = () => spSheet(b.dataset.tr); });
      stage.querySelectorAll('[data-k]').forEach((b) => { b.onclick = async () => { const k = b.dataset.k;
        if (k === 'map') { world = G.belt; autoPage = true; return go('play'); }
        if (k === 'rush') { go('play'); return rushMenu(); }
        b.disabled = true; const r = await useKey(k); if (!r) { b.disabled = false; return; }
        if (k === 'chest') { keySheet(); chestShow(r.prize || { kind: 'coins', coins: 0 }, !!r.preview); }
        if (k === 'bridge') { world = G.belt; if (!r.preview) { autoPage = true; toast('Bridge built: 5 more levels open!'); } go('play'); } }; });
      if (APP) scrollTo(0, 0);
    }
    function chestShow(p, preview) {
      const you = charOf('you'), c = Object.assign({}, you, p.kind === 'gi' ? { gi: p.v } : p.kind === 'band' ? { band: p.v } : {});
      const prize = p.item ? '<div class="dq-prz"><svg viewBox="10 20 180 190">' + figSVG(c, 'cheer', .5, 100, 205, 1, G.belt) + '</svg><p style="margin:0;font:22px/1.1 \'Lilita One\',system-ui,sans-serif;color:var(--gold)">' + esc(p.t) + '</p><p class="sub" style="margin:4px 0 12px">Only found in golden chests!</p><button class="dq-btn gold big" data-wr="' + p.item + '">Wear it</button></div>'
        : '<div class="dq-prz"><p style="margin:10px 0 0;font:34px/1.1 \'Lilita One\',system-ui,sans-serif;color:var(--gold)"><span class="dq-ci">C</span> +' + (p.coins || 0) + '</p><p class="sub" style="margin:4px 0 12px">' + (preview ? 'Staff preview: nothing was saved.' : 'Coins for the shop!') + '</p><button class="dq-btn gold big" data-x="1">Great!</button></div>';
      const d = sheet('<span class="dq-rib gold">Treasure chest</span><div class="dq-chest shk" id="dqCh"><div class="rays"></div><div class="bs"></div><div class="ld"></div></div><div id="dqPz" style="min-height:40px"><p class="sub">Opening…</p></div>',
        (b, d) => { if (b.dataset.wr) { d.remove(); toast('Looking sharp!'); wearIt(b.dataset.wr, () => { if (tab === 'fighters') fighters(); else if (tab === 'shop') shop(); }); } });
      beep(520, .08); setTimeout(() => { const ch = d.querySelector('#dqCh'); if (!ch) return; ch.classList.remove('shk'); ch.classList.add('op'); beep(780, .1); setTimeout(() => beep(1040, .2), 120); buzz(30); d.querySelector('#dqPz').innerHTML = prize; }, 820);
    }
    function lvPop(n) {
      const L = levelOf(world, n, 'level'), b = G.best['level:' + world + ':' + n], st = STYLES[L.style], tw = TWISTS[L.twist], d = document.createElement('div');
      d.className = 'dq-pop';
      const me = charOf(local.fighter), opp = { gi: L.gi, band: L.boss ? '#e8433a' : '#888' }, vs = L.quiz || L.dummy || L.twist === 'boards' ? '' :
        '<div class="dq-vs"><svg viewBox="10 20 180 190">' + figSVG(me, 'idle', 0, 100, 205, 1, beltFor(me)) + '</svg><span>VS</span><svg viewBox="10 20 180 190" style="transform:scaleX(-1)">' + figSVG(opp, 'idle', .3, 100, 205, 1, L.belt) + '</svg></div>';
      d.innerHTML = '<div class="rb"><span class="dq-rib' + (b ? ' gold' : '') + '">Level ' + n + '</span><button class="dq-xc" id="dqPc" aria-label="Close">&#10005;</button>' + vs +
        '<p style="margin:2px 0 0;font:19px/1.15 \'Lilita One\',system-ui,sans-serif">' + (L.quiz ? 'Dojo quiz: 3 questions' : L.dummy ? 'Target practice' : L.twist === 'boards' ? 'Break 6 boards' : (L.big ? 'Champion ' : '') + esc(L.name)) + '</p>' +
        '<div class="dq-s3">' + '&#9733;'.repeat(b || 0) + '<i>' + '&#9733;'.repeat(3 - (b || 0)) + '</i></div>' +
        (tw ? '<div class="dq-tag" style="border-color:var(--gold)"><b style="color:var(--gold)">' + tw.t + '</b>' + tw.d + '</div>' : '') +
        (st ? '<div class="dq-tag" style="border-color:' + st.c + '"><b style="color:' + st.c + '">' + st.t + '</b>' + st.tip + '</div>' : '') +
        '<span class="dq-rew"><span class="dq-ci">C</span>+' + L.coins + '</span><button class="dq-btn gold big" id="dqPp">' + (b ? (b < 3 ? 'Play for ' + (3 - b) + ' more star' + (b === 2 ? '' : 's') : 'Play again') : 'Fight!') + '</button></div>';
      root.querySelector('.dq').appendChild(d);
      d.onclick = (e) => { if (e.target === d) d.remove(); }; d.querySelector('#dqPc').onclick = () => d.remove();
      d.querySelector('#dqPp').onclick = () => { d.remove(); if (L.quiz) quiz(L); else startFight(L); };
    }
    // 9 Dec 2026: Board break: tap STRIKE when the marker is in the gold zone. 6 boards, each zone smaller and the marker faster; 3 misses and you're out.
    function boards(L) {
      stop(); const me = charOf(local.fighter), N = 6, r = L.seed, B = { i: 0, miss: 0, perf: 0, pos: 0, dir: 1, spd: 55 + L.w * 7 + Math.min(L.n, 200) * .15, busy: 0, done: 0 };
      const zone = () => { const w = Math.max(8, 24 - B.i * 2.6 - L.w * .8); return { w, x: 6 + r() * (88 - w) }; }; let Z = zone();
      const fig = (k, p) => '<svg class="dq-brdme" viewBox="0 0 200 210">' + figSVG(me, k, p, 100, 205, 1, beltFor(me)) + '</svg>';
      stage.innerHTML = '<div class="dq-brd" id="dqBrd"><div class="dq-brdtop"><b>Level ' + L.n + ': Board break</b><span id="dqBl">Board 1 of ' + N + '</span><span id="dqLv" style="color:#ff6b6b;letter-spacing:2px">&#10084;&#10084;&#10084;</span></div>' +
        '<div class="dq-brdmid"><span id="dqBme">' + fig('idle', 0) + '</span><div class="dq-stack" id="dqStk">' + Array.from({ length: N }, (_, k) => '<i class="bd' + (k ? '' : ' nx') + '"></i>').join('') + '</div></div>' +
        '<div class="dq-mbar"><i class="zone" id="dqZ"></i><i class="mk" id="dqMk"></i></div><button class="dq-btn gold dq-strike" id="dqStrike">STRIKE!</button>' + quitBtn + '<div class="dq-over" id="dqOver" hidden></div></div>' +
        '<p class="sub" style="margin:8px 0 0">Tap STRIKE (or press space) when the white marker is in the gold zone. The middle of the zone is a perfect strike for bonus coins. 3 misses and you’re out.</p>';
      const el = (id) => $(id), place = () => { el('dqZ').style.left = Z.x + '%'; el('dqZ').style.width = Z.w + '%'; }; place();
      const F = { raf: 0, ro: { disconnect() {} }, kd: null, ku: () => {}, last: performance.now() }; fight = F; fighting(true); autoFull();
      const end = async (win) => { B.done = 1; F.done = 1; const score = win ? (B.miss === 0 ? 3 : B.miss === 1 ? 2 : 1) : 0, bonus = win ? B.perf * 2 : 0;
        if (win) { beep(660, .12); setTimeout(() => beep(880, .18), 130); }
        const res = await save(L, win, score, bonus); if (fight !== F) return; const ov = el('dqOver'); ov.hidden = false;
        const nxt = L.kind === 'level' && win && L.n < (G.worlds[L.w] || 0);
        ov.innerHTML = '<div><h2>' + (win ? 'Boards broken!' : 'So close!') + '</h2><p style="font-weight:800;margin:6px 0 4px">' + (win ? '&#9733;'.repeat(score) + ' &nbsp;+' + Math.min(60, L.coins + bonus) + ' coins' : B.i + ' of ' + N + ' boards. +2 coins') + '</p><p style="margin:0">' + B.perf + ' perfect strike' + (B.perf === 1 ? '' : 's') + '</p>' + (res && res.stars ? '<p style="color:var(--gold);font-weight:800">+' + res.stars + ' AMA Star' + (res.stars === 1 ? '' : 's') + '!</p>' : '') +
          '<p style="margin-top:14px">' + (nxt ? '<button class="dq-btn gold" id="dqNx">Next level</button> ' : '') + '<button class="dq-btn alt" id="dqAgain">Play again</button> <button class="dq-btn alt" id="dqMap">Map</button></p></div>';
        el('dqMap').onclick = () => go('play'); el('dqAgain').onclick = () => boards(L);
        if (nxt) el('dqNx').onclick = () => { stop(); const Nx = levelOf(L.w, L.n + 1, 'level'); if (Nx.quiz) quiz(Nx); else startFight(Nx); }; };
      const hit = () => {
        if (B.busy || B.done) return; const p = B.pos, inZ = p >= Z.x && p <= Z.x + Z.w, mid = Math.abs(p - (Z.x + Z.w / 2)) <= Z.w * .14;
        if (inZ) { const bd = el('dqStk').children[B.i]; bd.classList.remove('nx'); bd.classList.add('brk'); el('dqBme').innerHTML = fig(B.i % 2 ? 'punch' : 'kick', .5); buzz(15);
          beep(mid ? 980 : 700, .08); if (mid) { B.perf++; const pf = document.createElement('div'); pf.className = 'dq-pf'; pf.textContent = 'PERFECT!'; el('dqBrd').appendChild(pf); setTimeout(() => pf.remove(), 800); }
          B.i++; B.busy = 1; setTimeout(() => { B.busy = 0; if (B.done || fight !== F) return; el('dqBme').innerHTML = fig('idle', 0);
            if (B.i >= N) return end(true); const nb = el('dqStk').children[B.i]; if (nb) nb.classList.add('nx'); Z = zone(); B.spd *= 1.13; place(); el('dqBl').textContent = 'Board ' + (B.i + 1) + ' of ' + N; }, 420); }
        else { B.miss++; beep(140, .15); buzz(40); const b = el('dqBrd'); b.classList.remove('shk'); void b.offsetWidth; b.classList.add('shk');
          el('dqLv').innerHTML = '&#10084;'.repeat(3 - B.miss) + '<span style="opacity:.25">' + '&#10084;'.repeat(B.miss) + '</span>'; if (B.miss >= 3) end(false); }
      };
      el('dqStrike').onclick = hit;
      F.kd = (e) => { if ((e.key === ' ' || e.key === 'Enter') && e.target.tagName !== 'INPUT') { e.preventDefault(); if (!e.repeat) hit(); } }; addEventListener('keydown', F.kd);
      const loop = (now) => { if (fight !== F) return; if (F.pause) { F.last = now; F.raf = requestAnimationFrame(loop); return; } const dt = Math.min(.05, (now - F.last) / 1000); F.last = now;
        if (!B.busy && !B.done) { B.pos += B.dir * B.spd * dt; if (B.pos >= 100) { B.pos = 100; B.dir = -1; } if (B.pos <= 0) { B.pos = 0; B.dir = 1; } el('dqMk').style.left = B.pos + '%'; }
        F.raf = requestAnimationFrame(loop); };
      F.raf = requestAnimationFrame(loop);
    }
    function bonusPick() {
      stage.innerHTML = '<h3>' + BELTS[world][0] + ' bonus world</h3><div class="dq-levels">' + Array.from({ length: 20 }, (_, i) => { const n = i + 1, b = G.best['bonus:' + world + ':' + n]; return '<button class="dq-lv b' + (b ? ' done' : '') + '" data-bn="' + n + '">' + n + (b ? '<i>' + '&#9733;'.repeat(b) + '</i>' : '') + '</button>'; }).join('') + '</div><div class="dq-pg"><button class="dq-btn alt" id="dqBack">Back to the map</button></div>';
      $('dqBack').onclick = play; stage.querySelectorAll('[data-bn]').forEach((b) => { b.onclick = () => startFight(levelOf(world, +b.dataset.bn, 'bonus')); });
    }
    async function save(L, win, score, bonus) {
      const r = await api('gamesave', { world: L.w, level: L.n, kind: L.kind, win, coins: win ? Math.min(60, L.coins + (bonus || 0)) : 2, score }).catch(() => null);
      if (r && r.ok && !r.preview) { if (win && !G.best[L.kind + ':' + L.w + ':' + L.n]) justWon = L.kind + ':' + L.w + ':' + L.n; if (win) G.best[L.kind + ':' + L.w + ':' + L.n] = Math.max(G.best[L.kind + ':' + L.w + ':' + L.n] || 0, score); if (win && L.kind === 'boss') G.bossDone.push(L.w); if (win && L.kind === 'daily') G.daily = today; after(r);
        if (r.prize) { if (r.prize.item) G.owned.push(r.prize.item); const pz = r.prize; setTimeout(() => chestShow(pz), 1900); } return r; }
      if (r && r.preview) { if (win) { if (!G.best[L.kind + ':' + L.w + ':' + L.n]) justWon = L.kind + ':' + L.w + ':' + L.n; G.best[L.kind + ':' + L.w + ':' + L.n] = Math.max(G.best[L.kind + ':' + L.w + ':' + L.n] || 0, score); } return r; }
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
      { sky: ['#c9dcf2', '#f4f7fb'], sun: [470, 86, '#fffaf0'], hills: ['#f4f8ff', '#e2eaf6'], snowy: 1, sprout: 1, fx: 'snow', day: 1 }, // white: the seed beneath the snow
      { sky: ['#ffb36b', '#ffe9b0'], sun: [400, 206, '#fff3b0'], rays: 1, hills: ['#7fae6a', '#5d8f52'], fx: 'birds', day: 1, warm: 1 }, // yellow: the first rays of sunlight
      { sky: ['#ff7a45', '#ffd583'], sun: [400, 190, '#fff1b8'], hills: ['#8a4637', '#5e2e2a'], fx: 'birds', day: 1, warm: 1 },
      { sky: ['#8fdcc2', '#eafff4'], sun: [500, 72, '#fffbe0'], hills: ['#5aa572', '#3c7f52'], tree: 'bamboo', fx: 'leaves', day: 1 },
      { sky: ['#2f8ff0', '#bfe4ff'], sun: [500, 64, '#fff7b0'], clouds: 1, hills: ['#6fb06f', '#4f8f55'], sea: 1, fx: 'birds', day: 1 }, // blue: the open sky
      { sky: ['#2c1f5c', '#d58bb7'], moon: [470, 78], mtn: ['#4a3577', '#2a1d4d'], fx: 'stars' },
      { sky: ['#f0a868', '#fde2bd'], sun: [330, 96, '#fff0c8'], hills: ['#a8672f', '#7b4a22'], tree: 'autumn', fx: 'leaves', day: 1, warm: 1 },
      { sky: ['#7a1020', '#ff7a3a'], sun: [400, 150, '#ffd27a'], bigsun: 1, lanterns: 1, mtn: ['#5a1424', '#33091a'], fx: 'fireflies', warm: 1 }, // red: the heat of the sun
      { sky: ['#02030a', '#121a3c'], space: 1, fx: 'stars' }, // black: the universe beyond the sun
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
      if (S.snowy) { g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(WX + 80, WY + 150, 50, 14, 0, 0, 7); g.ellipse(WX + 230, WY + 160, 70, 16, 0, 0, 7); g.fill(); g.fillStyle = '#5a7a4a'; for (let k = 0; k < 6; k++) { const tx = WX + 20 + k * 52 + R() * 10, ty = WY + 112 + R() * 10; g.beginPath(); g.moveTo(tx, ty - 26); g.lineTo(tx - 11, ty); g.lineTo(tx + 11, ty); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(tx, ty - 26); g.lineTo(tx - 5, ty - 14); g.lineTo(tx + 5, ty - 14); g.fill(); g.fillStyle = '#5a7a4a'; } }
      if (S.sprout) { const sx = WX + 150, sy = WY + 158; g.fillStyle = '#8a5a2b'; g.beginPath(); g.ellipse(sx, sy + 4, 7, 4, 0, 0, 7); g.fill(); g.strokeStyle = '#3c8f4a'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx, sy + 2); g.lineTo(sx, sy - 6); g.stroke(); g.fillStyle = '#4fae5a'; g.beginPath(); g.ellipse(sx - 4, sy - 7, 4, 2, -.5, 0, 7); g.ellipse(sx + 4, sy - 7, 4, 2, .5, 0, 7); g.fill(); }
      if (S.rays) { g.save(); g.globalCompositeOperation = 'lighter'; for (let k = 0; k < 9; k++) { const a = Math.PI + k * Math.PI / 8; g.fillStyle = 'rgba(255,230,150,.12)'; g.beginPath(); g.moveTo(400, WY + 206); g.lineTo(400 + Math.cos(a - .05) * 300, WY + 206 + Math.sin(a - .05) * 300); g.lineTo(400 + Math.cos(a + .05) * 300, WY + 206 + Math.sin(a + .05) * 300); g.fill(); } g.restore(); }
      if (S.clouds) { g.fillStyle = '#ffffffdd'; [[300, 80, 1], [420, 60, .8], [510, 104, .7]].forEach(([cx, cy, k]) => { g.beginPath(); g.ellipse(cx, cy, 30 * k, 11 * k, 0, 0, 7); g.ellipse(cx - 16 * k, cy + 3 * k, 18 * k, 9 * k, 0, 0, 7); g.ellipse(cx + 14 * k, cy - 5 * k, 18 * k, 12 * k, 0, 0, 7); g.fill(); }); }
      if (S.bigsun) { const sg = g.createRadialGradient(400, WY + 150, 20, 400, WY + 150, 140); sg.addColorStop(0, '#fff2b0'); sg.addColorStop(.3, '#ffb347aa'); sg.addColorStop(1, '#ff6a3a00'); g.fillStyle = sg; g.fillRect(WX, WY, WW, WH); g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(400, WY + 150, 40, 0, 7); g.fill(); ridge(150, 14, '#3a0c18', w + 11, 20); }
      if (S.space) { g.save(); g.globalCompositeOperation = 'lighter'; const gb = g.createLinearGradient(WX, WY + WH, WX + WW, WY); gb.addColorStop(0, 'rgba(120,90,200,0)'); gb.addColorStop(.5, 'rgba(160,130,255,.28)'); gb.addColorStop(1, 'rgba(120,90,200,0)'); g.fillStyle = gb; g.beginPath(); g.moveTo(WX, WY + WH * .9); g.lineTo(WX + WW, WY + WH * .1); g.lineTo(WX + WW, WY + WH * .45); g.lineTo(WX, WY + WH); g.fill();
        for (let k = 0; k < 140; k++) { g.fillStyle = 'rgba(255,255,255,' + (.2 + R() * .8) + ')'; const t = R(); g.fillRect(WX + t * WW + (R() - .5) * 60, WY + WH * (1 - t * .9) - R() * 40, 1.2, 1.2); } g.restore();
        const px = WX + 70, py = WY + 60, pg = g.createRadialGradient(px - 8, py - 8, 4, px, py, 26); pg.addColorStop(0, '#ffd27a'); pg.addColorStop(1, '#c2603a'); g.fillStyle = pg; g.beginPath(); g.arc(px, py, 24, 0, 7); g.fill(); g.strokeStyle = '#ffe9b0aa'; g.lineWidth = 3; g.beginPath(); g.ellipse(px, py, 40, 9, -.35, 0, 7); g.stroke();
        g.fillStyle = '#9fd2ff'; g.beginPath(); g.arc(WX + 245, WY + 130, 10, 0, 7); g.fill(); g.fillStyle = '#2fb35a'; g.beginPath(); g.ellipse(WX + 242, WY + 127, 4, 3, .4, 0, 7); g.fill(); }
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
      g.fillStyle = bc; g.fillRect(96, 116, 72, 12); g.fillStyle = '#00000030'; g.fillRect(96, 124, 72, 4); g.fillStyle = '#3a2a1a'; g.font = '13px Nunito, sans-serif'; g.fillText(BELTS[w][0] + ' world', 132, 160); g.font = 'italic 11px Nunito, sans-serif'; MEANING[w][0].split('|').forEach((t, k) => g.fillText(t, 132, 184 + k * 15));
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
        else if (fx === 'stars' && S.space && d.v > 1.35) { const ph = ((t * .25 + d.p) % 3); if (ph < .5) { const sx = d.x + ph * 160, sy = WY + 20 + (d.y - WY) * .3 + ph * 60; g.strokeStyle = 'rgba(255,255,255,' + (1 - ph * 2) + ')'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - 18, sy - 7); g.stroke(); } }
        else if (fx === 'stars') { g.fillStyle = 'rgba(255,255,255,' + (.35 + .65 * Math.abs(Math.sin(t * 1.3 + d.p))) + ')'; g.fillRect(d.x, d.y * .6 + WY * .4, 1.6, 1.6); }
        else if (fx === 'fireflies') { const x = d.x + Math.sin(t * .7 + d.p) * 10, y = WY + WH * .55 + (d.y - WY) * .4 + Math.cos(t * .9 + d.p) * 8; g.fillStyle = 'rgba(255,220,120,' + (.3 + .7 * Math.abs(Math.sin(t * 2 + d.p))) + ')'; g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); }
        else if (fx === 'birds' && d.v > 1.2) { const x = WX + ((d.x - WX + t * 22 * d.v) % (WW + 40)) - 20, y = WY + 30 + (d.y - WY) * .3, f = Math.sin(t * 8 + d.p) * 3; g.strokeStyle = '#2a2a3a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 5, y - f); g.lineTo(x, y); g.lineTo(x + 5, y - f); g.stroke(); }
      }
      g.restore();
      if (S.day) for (const d of FXP.dust) { d.y -= 6 * d.v * dt; d.x += Math.sin(t * .6 + d.p) * 4 * dt; if (d.y < WY + WH) d.y = WY + WH + 150; g.fillStyle = 'rgba(255,240,200,' + (.25 + .3 * Math.sin(t + d.p)) + ')'; g.fillRect(d.x, d.y, 1.5, 1.5); }
    }
    const MOVES = { punch: { dur: .2, reach: 64, dmg: 10, at: .45 }, kick: { dur: .3, reach: 78, dmg: 15, at: .5 }, jab: { dur: .15, reach: 62, dmg: 8, at: .4 } }; // 9 Dec 2026: quicker and harder hitting (fights were too slow)
    /* 9 Dec 2026 (Tate: make every special feel special): each special has its own movement (go: [speed, from, to] as parts of
       the move), a hit window (win), hits (multi), a colour, a big call-out and its own effect (spFx). While a special runs the
       fighter can't be hurt. around: hits both sides. charge: stands still, powering up, for that part of the move. */
    const SPM = {
      kick: { dur: .55, reach: 70, dmg: 26, go: [460, 0, .42], win: [.22, .6], c: '#ffc83d' },
      jab: { dur: .62, reach: 74, dmg: 8, multi: 5, go: [220, 0, .9], win: [.08, .95], c: '#9fdcff' },
      power: { dur: .85, reach: 92, dmg: 36, go: [820, .45, .62], win: [.5, .78], charge: .45, c: '#ff8a1f' },
      spin: { dur: .8, reach: 74, dmg: 20, multi: 3, go: [430, 0, 1], win: [.05, 1], around: 1, c: '#b9f3ff' },
      counter: { dur: .75, reach: 130, dmg: 28, win: [.5, .72], around: 1, shield: .5, c: '#7fb8ff' },
      fly: { dur: .78, reach: 46, dmg: 32, go: [640, 0, .85], vy: 6, win: [.12, 1], end: 1, c: '#ffc83d' },
      combo: { dur: .95, reach: 68, dmg: 12, multi: 4, go: [540, 0, .9], win: [.05, 1], c: '#ff5a2a' },
      // 10 Dec 2026: energy moves. tp: teleports behind the opponent at that part of the move. aura: seconds of golden power (hits harder).
      blast: { dur: .7, reach: 460, dmg: 30, win: [.42, .66], c: '#7fe7ff' },
      volley: { dur: 1, reach: 380, dmg: 6, multi: 6, win: [.1, .95], c: '#ffd23d' },
      wave: { dur: 1.25, reach: 720, dmg: 8, multi: 6, win: [.48, .95], charge: .45, c: '#5fd0ff' },
      flash: { dur: .8, reach: 96, dmg: 38, win: [.42, .78], tp: .3, around: 1, c: '#e9e4ff' },
      meteor: { dur: .95, reach: 96, dmg: 44, vy: 11, go: [380, .45, .95], win: [.62, 1], around: 1, end: 1, c: '#ff7a1f' },
      aura: { dur: .9, reach: 120, dmg: 22, win: [.78, 1], around: 1, charge: .7, aura: 8, c: '#ffd23d' },
      orb: { dur: 1.4, reach: 900, dmg: 55, win: [.82, .96], around: 1, charge: .6, c: '#8fe9ff' } };
    const mkF = (c, x, f, belt, cpu) => ({ c, x, y: 0, vy: 0, f, belt, hp: 100, max: 100, act: 'idle', t: 0, dur: 0, cd: 0, meter: 0, cpu, blocking: false, wt: 0, dash: 0, combo: 0, lastHit: -9, best: 0, taken: 0 });
    /* 9 Dec 2026 (Tate: better phone controls): a thumb joystick (drag left/right to move, flick up to jump, flick fast sideways to dash),
       big arcade buttons on the right that work at the same time as the joystick, a buzz on each press where the phone allows it, and a
       full-screen button (landscape on phones, controls over the fight). */
    const howTo = (t, keys) => '<details class="dq-how"><summary>How to play</summary><p>' + esc(t) + (matchMedia('(pointer:fine)').matches ? ' Keys: arrows to move, ' + esc(keys) + '.' : '') + ' The square button makes it full screen.</p></details>';
    const padHtml = (block) => '<div class="dq-pad2"><div class="dq-joy" id="dqJoy"><div class="base" id="dqBase"><i class="ar l">&#9664;</i><i class="ar r">&#9654;</i><i class="ar u">&#9650;</i><i class="knob" id="dqKnob"></i></div><span>Drag to move, flick up to jump</span></div>' +
      '<div class="dq-acts"><button class="dq-a s off" id="dqSp" data-k="special">Special</button><button class="dq-a kk" data-k="kick">Kick</button>' + (block ? '<button class="dq-a bl" data-k="block">Block</button>' : '') + '<button class="dq-a d" data-k="dash">Dash</button><button class="dq-a p" data-k="punch">Punch</button></div></div>';
    const quitBtn = '<button class="dq-quit" id="dqQuit" aria-label="Pause or leave"><svg width="18" height="18" viewBox="0 0 18 18" fill="#fff"><rect x="4" y="3" width="3.5" height="12" rx="1"/><rect x="10.5" y="3" width="3.5" height="12" rx="1"/></svg></button>';
    const fsBtn = quitBtn + '<button class="dq-fs" id="dqFs" aria-label="Full screen">&#x26F6;</button>';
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
      if (fight && fight.cv) { const w = fight.cv.clientWidth; if (w) { const dpr = Math.min(2, window.devicePixelRatio || 1); fight.cv.width = Math.round(w * dpr); fight.cv.height = Math.round((fight.cv.clientHeight || w / 2) * dpr); } }
    }
    // 10 Dec 2026 (Tate: "what happens if i want to exit"): a pause button on every fight: keep playing or leave (no coins, nothing saved)
    function pauseFight(on) {
      const F = fight, ov = $('dqOver'); if (!F || !ov || F.end || F.done) return;
      if (on) { if (F.pause) return; F.pause = 1; F.wasHidden = ov.hidden;
        ov.innerHTML = '<div class="dq-pz"><h2>Paused</h2><p>Leave now and this fight won’t count.</p><p><button class="dq-btn gold" id="dqResume">Keep playing</button> <button class="dq-btn alt" id="dqLeave">Leave fight</button></p></div>';
        ov.hidden = false; $('dqResume').onclick = () => pauseFight(false);
        $('dqLeave').onclick = () => { const rush = !!F.rush; stop(); if (rush && typeof rushMenu === 'function') rushMenu(); else go('play'); };
        try { if (F.kd) removeEventListener('keydown', F.kd); } catch (x) {} }
      else { if (!F.pause) return; F.pause = 0; ov.hidden = true; ov.innerHTML = ''; try { if (F.kd) addEventListener('keydown', F.kd); } catch (x) {} }
    }
    stage.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#dqQuit')) { e.preventDefault(); pauseFight(true); } });
    if (window.__dqPk) removeEventListener('keydown', window.__dqPk); // one handler, even when the game is opened again
    window.__dqPk = (e) => { if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && !e.repeat && fight && root.isConnected && e.target.tagName !== 'INPUT') { if (fight.pause) pauseFight(false); else pauseFight(true); } };
    addEventListener('keydown', window.__dqPk);
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && stage.classList.contains('dq-full') && !matchMedia('(pointer:coarse)').matches) full(false); });
    function startFight(L) {
      if (L.twist === 'boards') return boards(L);
      const giant = L.twist === 'giant', sty = L.style, tagLine = [STYLES[sty] && STYLES[sty].t, TWISTS[L.twist] && TWISTS[L.twist].t].filter(Boolean).join(' \u00b7 ');
      const trial = trialSp; trialSp = null; const me0 = charOf(local.fighter), me = trial ? Object.assign({}, me0, { sp: trial }) : me0, spOk = !!trial || MOVEBELT[me.sp] <= G.belt, oc = { name: L.name, gi: L.gi, band: L.boss ? '#e8433a' : '#888', spd: L.dummy ? 0 : (2 + L.d * 3) * (sty === 'speedy' ? 1.5 : sty === 'tank' ? .65 : 1) * (giant ? .7 : 1), pow: (2 + L.d * 3) * (sty === 'tank' || giant ? 1.3 : 1), def: 2 + L.d * 3, sp: 'kick', style: sty, armor: sty === 'tank' || giant };
      drawBG(L.w);
      stage.innerHTML = '<div class="dq-arena"><canvas width="800" height="400"></canvas><div class="dq-hud"><div class="dq-hp"><div class="n">' + esc(me.name) + '</div><div class="bar"><i id="dqH1" style="width:100%"></i></div><div class="dq-meter"><i id="dqM" style="width:0"></i></div></div><div class="dq-clock" id="dqClock">' + (L.twist === 'speed' ? 20 : 45) + '</div><div class="dq-hp r"><div class="n" id="dqN2">' + esc(L.name) + '</div><div class="bar"><i id="dqH2" style="width:100%"></i></div></div></div>' + fsBtn + '<div class="dq-over" id="dqOver" hidden></div></div>' +
        padHtml(true) +
        // 9 Dec 2026 (Tate: "do you need all this text"): one short line about this fight; the controls are behind How to play
        '<p class="sub" style="margin:8px 0 0"><b>' + (L.kind === 'level' ? 'Level ' + L.n : L.kind === 'daily' ? 'Daily challenge' : L.kind === 'boss' ? 'Boss level' : L.kind === 'door' ? 'Golden door' : 'Bonus level ' + L.n) + (tagLine ? ': ' + esc(tagLine) : '') + '</b>' + (STYLES[sty] ? ' \u00b7 ' + esc(STYLES[sty].tip) : TWISTS[L.twist] ? ' \u00b7 ' + esc(TWISTS[L.twist].d) : '') + '</p>' +
        howTo('Flick the joystick or tap Dash to zip in. Hit fast for combos and grab the glowing orbs. Your special: ' + MOVENAME[spOk ? me.sp : 'kick'] + (spOk ? '' : ' (the ' + MOVENAME[me.sp] + ' needs a ' + BELTS[MOVEBELT[me.sp]][0] + ' belt)') + '.', 'A punch, S kick, D block, F special, Shift dash');
      const cv = stage.querySelector('canvas'), g = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
      const size = () => { const w = cv.clientWidth || 800; cv.width = Math.round(w * dpr); cv.height = Math.round((cv.clientHeight || w / 2) * dpr); };
      size(); const ro = new ResizeObserver(size); ro.observe(cv);
      if (trial) toast('Golden key: ' + MOVENAME[trial] + ' for this fight!'); else spNote(me, spOk);
      const F = { L, keys: {}, a: mkF({ ...me, sp: spOk ? me.sp : 'kick' }, 220, 1, beltFor(me), false), b: mkF(oc, 580, -1, L.belt, true), time: L.twist === 'speed' ? 20 : 45, sparks: [], fx: [], orbs: [], orbT: L.twist === 'coins' ? 1 : 5, hs: 0, intro: tagLine ? 1.7 : 1.1, sub: tagLine, tag: L.twist === 'tag' ? 1 : 0, bonus: 0, slow: 0, clock: 0, tap: {}, shake: 0, end: null, t0: performance.now(), last: performance.now(), ro, g, cv };
      F.b.hp = F.b.max = L.hp; F.b.scale = giant ? 1.5 : sty === 'tank' ? 1.2 : L.boss ? 1.1 : 1; fight = F; fighting(true); autoFull();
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
      if (k === 'special') { if (p.meter < 100) return; p.meter = 0; const mv = SPM[p.c.sp] || SPM.kick; p.act = p.c.sp; p.t = 0; p.dur = mv.dur; p.hits = 0; p.mv = { ...mv, sp: 1 }; p.spId = Math.random(); p.spT = -9; p.dash = 0; if (mv.vy) p.vy = Math.max(p.vy, mv.vy); if (mv.aura) p.aura = mv.aura;
        (F.rings = F.rings || []).push({ x: p.x, y: FLOOR - 80, r: 20, v: 260, t: .35, c: mv.c }); if (!p.cpu) F.fx.push({ x: W / 2, y: 112, t: 1.1, txt: MOVENAME[p.act].toUpperCase() + '!', c: mv.c, big: 1, key: 'sp' }); beep(520, .06); return; }
      const mv = MOVES[k === 'punch' && p.c.spd >= 4 ? 'jab' : k]; p.act = k; p.t = 0; p.dur = mv.dur * (1.15 - p.c.spd * .05); p.hits = 0; p.mv = mv;
    }
    function loop(now) { const F = fight; if (!F) return; if (F.pause) { F.last = now; F.raf = requestAnimationFrame(loop); return; } let dt = Math.min(.05, (now - F.last) / 1000); F.last = now;
      if (F.hs > 0) { F.hs -= dt; dt = 0; } // hit-stop: a tiny freeze on each hit
      if (F.slow > 0) { F.slow -= dt; dt *= .3; } // K.O. in slow motion
      F.fx = F.fx.filter((x) => (x.t -= Math.max(dt, .016)) > 0);
      if (F.intro > 0) F.intro -= dt; else if (!F.end) step(F, dt); else if (F.slow > 0) { for (const p of [F.a, F.b]) { if (p.y > 0 || p.vy > 0) { p.y += p.vy; p.vy -= 28 * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } } } }
      render(F); F.raf = requestAnimationFrame(loop); }
    const spGap = (p) => p.dur * (p.mv.win[1] - p.mv.win[0]) / (p.mv.multi || 1) * .7;
    function spMove(p, S, dt, q) { const mv = p.mv, fr = p.t / p.dur;
      if (mv.go && fr >= mv.go[1] && fr <= mv.go[2] && !(q && (q.x - p.x) * p.f < 52 && (q.x - p.x) * p.f > -10)) { p.x += p.f * mv.go[0] * dt; p.x = Math.max(40, Math.min(W - 40, p.x));
        if (((S.clock * 60) | 0) % 2 === 0) S.fx.push({ ghost: 1, x: p.x, y: p.y, f: p.f, c: p.c, t: .18, act: p.act, col: mv.c }); }
      if (mv.tp && fr >= mv.tp && p.tpId !== p.spId) { p.tpId = p.spId; (S.rings = S.rings || []).push({ x: p.x, y: FLOOR - 80, r: 10, v: 420, t: .3, c: mv.c });
        if (q) { const side = q.x > p.x ? 1 : -1; p.x = Math.max(40, Math.min(W - 40, q.x + side * 70)); p.f = -side; } else p.x = Math.max(40, Math.min(W - 40, p.x + p.f * 230));
        (S.rings = S.rings || []).push({ x: p.x, y: FLOOR - 80, r: 10, v: 420, t: .3, c: mv.c }); S.shake = 6; }
      if (mv.charge && fr < mv.charge) S.shake = Math.max(S.shake, 1.5);
      if (mv.charge && fr >= mv.charge && !p.spBoom) { p.spBoom = p.spId; (S.rings = S.rings || []).push({ x: p.x + p.f * 60, y: FLOOR - 90, r: 10, v: 520, t: .4, c: mv.c }); S.shake = 9; }
      if (mv.shield && fr >= mv.shield && p.spBoom !== p.spId) { p.spBoom = p.spId; (S.rings = S.rings || []).push({ x: p.x, y: FLOOR - 80, r: 20, v: 600, t: .45, c: mv.c }); S.shake = 8; }
      return fr; }
    /* the look of each special, drawn over the fighters */
    function spFx(g, p, S, noRings) {
      const rg = noRings ? [] : S.rings || []; for (let i = rg.length - 1; i >= 0; i--) { const r = rg[i]; r.t -= 1 / 60; r.r += r.v / 60; if (r.t <= 0) { rg.splice(i, 1); continue; }
        g.globalAlpha = Math.min(1, r.t * 3); g.strokeStyle = r.c; g.lineWidth = 6; g.shadowColor = r.c; g.shadowBlur = 16; g.beginPath(); g.ellipse(r.x, r.y, r.r, r.r * .55, 0, 0, 7); g.stroke(); g.shadowBlur = 0; g.globalAlpha = 1; }
      const t = S.clock || 0;
      if (p && p.aura > 0) { const cy0 = FLOOR - (70 + p.y) * 1.15, fl = Math.min(1, p.aura); g.save(); g.globalCompositeOperation = 'lighter'; // the golden aura: flickering flames around the fighter
        for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, ph = (t * 3 + i * .37) % 1, rx = 40 + 6 * Math.sin(t * 9 + i), x = p.x + Math.cos(a) * rx, y = cy0 + 20 + Math.sin(a) * 70 - ph * 60;
          g.globalAlpha = .28 * fl * (1 - ph); g.fillStyle = i % 3 ? '#ffd23d' : '#fff6b0'; g.beginPath(); g.ellipse(x, y, 9, 20, 0, 0, 7); g.fill(); }
        g.globalAlpha = .12 * fl; g.fillStyle = '#ffd23d'; g.beginPath(); g.ellipse(p.x, cy0, 48, 92, 0, 0, 7); g.fill(); g.restore(); }
      if (!p || !p.dur || !p.mv || !p.mv.sp) return;
      const mv = p.mv, fr = p.t / p.dur, c = mv.c, sc = 1.15, cy = FLOOR - (70 + p.y) * sc, k = p.act, opp = S.b && S.a ? (p === S.a ? S.b : S.a) : null, far = opp ? Math.max(40, Math.abs(opp.x - p.x) - 10) : 0, hand = (dx, dy) => [p.x + dx * sc * p.f, FLOOR + dy * sc - p.y * sc];
      const ball = (x, y, r, col) => { g.globalAlpha = .35; g.fillStyle = col; g.beginPath(); g.arc(x, y, r * 1.9, 0, 7); g.fill(); g.globalAlpha = 1; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, '#fff'); gr.addColorStop(.45, '#fff'); gr.addColorStop(1, col); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      g.save(); g.shadowColor = c; g.shadowBlur = 18;
      if (k === 'power' && fr < mv.charge) { const a = fr / mv.charge; g.globalAlpha = .35 + .3 * Math.sin(t * 40); g.fillStyle = c; g.beginPath(); g.ellipse(p.x, cy, 38 + 34 * a, 70 + 30 * a, 0, 0, 7); g.fill();
        g.globalAlpha = .9; for (let i = 0; i < 8; i++) { const an = t * 6 + i * .8, rr = 70 - 50 * ((t * 2 + i / 8) % 1); g.fillRect(p.x + Math.cos(an) * rr, cy + Math.sin(an) * rr * 1.3, 4, 4); } }
      if (k === 'jab') { g.strokeStyle = '#e8f7ff'; g.lineWidth = 3; for (let n = 0; n < 2; n++) { let x = p.x + p.f * 62, y = FLOOR - 115 * sc + (n ? 8 : -6); g.beginPath(); g.moveTo(x, y);
          for (let i = 0; i < 5; i++) { x += p.f * 14; y += (Math.random() - .5) * 22; g.lineTo(x, y); } g.stroke(); } }
      if (k === 'spin') { g.strokeStyle = c; g.lineWidth = 5; g.globalAlpha = .75; for (let i = 0; i < 3; i++) { const a0 = t * 14 + i * 2.1; g.beginPath(); g.ellipse(p.x, cy - 10 + i * 18, 58 - i * 6, 18, 0, a0, a0 + 2.2); g.stroke(); } }
      if (k === 'counter' && fr < mv.shield) { g.globalAlpha = .55 + .2 * Math.sin(t * 30); g.strokeStyle = c; g.fillStyle = 'rgba(127,184,255,.18)'; g.lineWidth = 5; g.beginPath();
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; g.lineTo(p.x + p.f * 34 + Math.cos(a) * 30, cy - 20 + Math.sin(a) * 62); } g.closePath(); g.fill(); g.stroke(); }
      if (k === 'combo') { for (let i = 0; i < 10; i++) { const b = Math.random(); g.globalAlpha = .7 * (1 - b); g.fillStyle = b < .4 ? '#ffd23d' : b < .7 ? '#ff7a1f' : '#e8433a'; g.beginPath(); g.arc(p.x - p.f * (10 + b * 90), cy + (Math.random() - .5) * 70, 6 + 10 * (1 - b), 0, 7); g.fill(); } }
      if (k === 'fly' || k === 'kick') { const n = k === 'fly' ? 1 : (fr > .3 && fr < .6 ? 1 : 0); if (n) { g.globalAlpha = .8; g.strokeStyle = c; g.lineWidth = 4; for (let i = 0; i < 4; i++) { const yy = cy - 30 + i * 16; g.beginPath(); g.moveTo(p.x - p.f * (30 + i * 6), yy); g.lineTo(p.x - p.f * (110 + i * 20), yy); g.stroke(); } } }
      if (k === 'blast') { const h = hand(64, -98); if (fr < .3) ball(h[0], h[1], 8 + 20 * fr, c); else if (fr < .7) { const x = h[0] + p.f * Math.min((fr - .3) / .36 * mv.reach, far ? far - 50 : 1e9); ball(Math.max(10, Math.min(W - 10, x)), h[1], 16, c); g.globalAlpha = .5; g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); g.moveTo(x - p.f * 70, h[1]); g.lineTo(x, h[1]); g.stroke(); } }
      if (k === 'volley') for (let i = 0; i < 6; i++) { const st = .1 + i * .14, a = (fr - st) / .3; if (a > 0 && a < 1) { const h = hand(60, i % 2 ? -100 : -94); ball(h[0] + p.f * a * mv.reach, h[1] + Math.sin(i * 2.3) * 14 * a, 9, c); } }
      if (k === 'wave') { const h = hand(56, -96);
        if (fr < mv.charge) { const hb = hand(-12, -82), r = 6 + 22 * (fr / mv.charge); ball(hb[0], hb[1], r + Math.sin(t * 50) * 2, c); g.globalAlpha = .8; g.strokeStyle = '#fff'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { const an = Math.random() * 7; g.beginPath(); g.moveTo(hb[0], hb[1]); g.lineTo(hb[0] + Math.cos(an) * r * 2, hb[1] + Math.sin(an) * r * 2); g.stroke(); } }
        else if (fr < .97) { const end = Math.max(0, Math.min(W, h[0] + p.f * mv.reach * Math.min(1, (fr - mv.charge) / .12))), th = 26 + Math.sin(t * 60) * 4, fade = fr > .85 ? (1 - fr) / .12 : 1;
          g.globalAlpha = .4 * fade; g.fillStyle = c; g.fillRect(Math.min(h[0], end), h[1] - th * 1.1, Math.abs(end - h[0]), th * 2.2);
          g.globalAlpha = fade; const gr = g.createLinearGradient(0, h[1] - th, 0, h[1] + th); gr.addColorStop(0, c); gr.addColorStop(.5, '#fff'); gr.addColorStop(1, c); g.fillStyle = gr; g.fillRect(Math.min(h[0], end), h[1] - th * .6, Math.abs(end - h[0]), th * 1.2);
          ball(h[0], h[1], 24, c); ball(end, h[1], 30 + Math.sin(t * 40) * 4, c); } }
      if (k === 'flash' && fr < .42) { g.globalAlpha = .7 * (1 - Math.abs(fr - mv.tp) * 4); g.strokeStyle = c; g.lineWidth = 3; for (let i = 0; i < 8; i++) { const an = i / 8 * 7; g.beginPath(); g.moveTo(p.x, cy); g.lineTo(p.x + Math.cos(an) * 60, cy + Math.sin(an) * 90); g.stroke(); } }
      if (k === 'meteor' && fr > .45) { for (let i = 0; i < 12; i++) { const b = Math.random(); g.globalAlpha = .75 * (1 - b); g.fillStyle = b < .35 ? '#fff3a0' : b < .7 ? '#ff9a1f' : '#e8433a'; g.beginPath(); g.arc(p.x - p.f * b * 50, cy - 40 - b * 110, 8 + 14 * (1 - b), 0, 7); g.fill(); } }
      if (k === 'aura' && fr < mv.charge) { g.globalAlpha = .8; g.strokeStyle = '#fff6b0'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { const x = p.x + (Math.random() - .5) * 120, y = cy + (Math.random() - .5) * 160; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 30, y - 30); g.lineTo(x + (Math.random() - .5) * 30, y - 60); g.stroke(); } }
      if (k === 'orb') { const top = hand(0, -190);
        if (fr < mv.charge) { const a = fr / mv.charge; ball(top[0], top[1] - 40 * a, 10 + 56 * a, c); g.globalAlpha = .7; g.fillStyle = '#fff'; for (let i = 0; i < 10; i++) { const an = t * 4 + i * .63, rr = 160 - 140 * ((t * 1.5 + i / 10) % 1); g.fillRect(top[0] + Math.cos(an) * rr, top[1] - 40 * a + Math.sin(an) * rr * .6, 3, 3); } }
        else if (fr < .9) { const a = (fr - mv.charge) / .25, sx = top[0], sy = top[1] - 40, ex = Math.max(60, Math.min(W - 60, opp ? opp.x : p.x + p.f * 260)), ey = FLOOR - 60; ball(sx + (ex - sx) * a, sy + (ey - sy) * a, 66, c); }
        else { g.globalAlpha = (1 - fr) * 6; g.fillStyle = '#fff'; g.fillRect(0, 0, W, FLOOR + 40); } }
      g.restore(); g.globalAlpha = 1;
    }
    function step(F, dt) {
      F.time -= dt; const A = F.a, B = F.b, L = F.L;
      for (const p of [A, B]) { const q = p === A ? B : A; p.cd = Math.max(0, p.cd - dt); if (p.aura > 0) p.aura -= dt; if (p.act !== 'down' && !(p.dur && p.mv && p.mv.sp)) p.f = q.x > p.x ? 1 : -1;
        if (p.y > 0 || p.vy > 0) { p.y += p.vy; p.vy -= 28 * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
        if (p.dur && p.mv.sp) { p.t += dt; const mv = p.mv, fr = spMove(p, F, dt, q), d = (q.x - p.x) * p.f, multi = mv.multi || 1;
          if (fr >= mv.win[0] && fr <= mv.win[1] && p.hits < multi && F.clock - p.spT >= spGap(p) && (mv.around ? Math.abs(q.x - p.x) < mv.reach + 20 : d > -20 && d < mv.reach + 20)) {
            p.hits++; p.spT = F.clock; strike(p, q, { ...mv, reach: mv.reach + 40 }, F); if (mv.end) { p.x = q.x - p.f * 60; p.t = Math.max(p.t, p.dur * .85); } }
          if (p.t >= p.dur) { p.dur = 0; p.act = 'idle'; p.cd = .08; } }
        else if (p.dur) { p.t += dt; const mv = p.mv, fr = p.t / p.dur, multi = mv.multi || 1;
          for (let h = p.hits; h < multi; h++) { const at = mv.sp ? (h + .5) / multi : mv.at; if (fr >= at) { p.hits = h + 1; strike(p, q, mv, F); } else break; }
          if (p.t >= p.dur) { p.dur = 0; p.act = 'idle'; p.cd = .08; } }
        if (p.act === 'hit' && (p.ht -= dt) <= 0) p.act = 'idle'; }
      F.clock += dt;
      for (const p of [A, B]) if (p.dash > 0) { p.dash -= dt; p.x += p.dd * 900 * dt; F.fx.push({ ghost: 1, x: p.x, y: p.y, f: p.f, c: p.c, t: .12 }); if (p.dash <= 0) p.act = 'idle'; }
      A.blocking = !!F.keys.block && !A.dur && A.act !== 'hit';
      if (!A.dur && !A.blocking && A.act !== 'hit') { const mv = (F.keys.right ? 1 : 0) - (F.keys.left ? 1 : 0); A.x += mv * (2.6 + A.c.spd * .7) * 60 * dt; A.act = mv ? 'walk' : 'idle'; if (mv) A.wt += dt; }
      const dist = Math.abs(A.x - B.x);
      if (!L.dummy && !B.dur && B.act !== 'hit') { // 9 Dec 2026: each style fights its own way
        const S = B.c.style, agg = S === 'rusher' ? 1.7 : S === 'blocker' ? .7 : S === 'counter' ? .55 : S === 'tank' ? .85 : 1, bp = S === 'blocker' ? .5 + L.d * .3 : S === 'counter' ? .4 : L.d * .12;
        if (B.riposte > 0) { if ((B.riposte -= dt) <= 0) { B.blocking = false; B.cd = 0; act(B, Math.random() < .5 ? 'punch' : 'kick', F); F.fx.push({ x: B.x, y: FLOOR - 190, t: .7, txt: 'COUNTER!', c: '#ffc83d', big: 1, key: 'rp' }); } }
        else { B.blocking = !!A.dur && dist < 110 && (B.blocking || Math.random() < bp);
        if (!B.blocking && B.dash <= 0) { if (S === 'speedy' && dist < 80 && Math.random() < dt * 1.3) dash(B, -B.f, F); // hit and run
          else if (dist > 220 && Math.random() < dt * (.4 + L.d) * agg) dash(B, B.f, F);
          else if (dist > 90 && dist < (S === 'jumper' ? 240 : 170) && B.y === 0 && Math.random() < dt * (S === 'jumper' ? 1.4 + L.d : L.d * .8)) { B.vy = S === 'jumper' ? 10 : 9; act(B, 'kick', F); } // jump-kick in
          else if (dist > 70 * (B.scale || 1)) { B.x += B.f * B.c.spd * 60 * dt * (S === 'rusher' ? 1.3 : 1); B.act = 'walk'; B.wt += dt; }
          else { B.act = 'idle'; if (Math.random() < dt * (.6 + L.d * 2.4) * agg) act(B, B.meter >= 100 ? 'special' : Math.random() < (S === 'tank' ? .3 : .5) ? 'punch' : 'kick', F); else if (Math.random() < dt * .6) B.x -= B.f * 30; } } }
      }
      for (const p of [A, B]) p.x = Math.max(60, Math.min(W - 60, p.x));
      const gap = 44 + ((B.scale || 1) - 1) * 40; if (Math.abs(A.x - B.x) < gap) { const push = (gap - Math.abs(A.x - B.x)) / 2, sg = A.x < B.x ? -1 : 1; A.x += sg * push; B.x -= sg * push; }
      // power-up orbs: grab them for health or a full special
      if ((F.orbT -= dt) <= 0) { const cs = L.twist === 'coins'; F.orbT = cs ? .8 + Math.random() * .7 : 6 + Math.random() * 4; F.orbs.push({ x: 90 + Math.random() * (W - 180), y: -20, k: cs && Math.random() < .8 ? 'coin' : Math.random() < .5 ? 'hp' : 'sp', t: 7 }); }
      F.orbs = F.orbs.filter((o) => { o.y = Math.min(FLOOR - 30, o.y + 260 * dt); o.t -= dt; if (Math.abs(o.x - A.x) < 40 && A.y < 90 && o.y > FLOOR - 140) { if (o.k === 'coin') { F.bonus++; F.fx.push({ x: o.x, y: FLOOR - 150, t: .7, txt: '+1 COIN', c: '#ffd34d', big: 1, key: 'cn' }); beep(1320, .05); return false; }
          if (o.k === 'hp') A.hp = Math.min(A.max, A.hp + 18); else A.meter = 100; F.fx.push({ x: o.x, y: FLOOR - 150, t: .9, txt: o.k === 'hp' ? '+HEALTH' : 'SPECIAL READY', c: o.k === 'hp' ? '#5ee08a' : '#ffc83d', big: 1 }); beep(990, .08); return false; } return o.t > 0; });
      F.sparks = F.sparks.filter((s) => (s.t -= dt) > 0); F.shake = Math.max(0, F.shake - dt * 30);
      $('dqH1').style.width = Math.max(0, A.hp / A.max * 100) + '%'; $('dqH2').style.width = Math.max(0, B.hp / B.max * 100) + '%'; $('dqM').style.width = A.meter + '%'; $('dqSp').classList.toggle('off', A.meter < 100); $('dqClock').textContent = Math.max(0, Math.ceil(F.time));
      if (B.hp <= 0 && F.tag > 0 && A.hp > 0) { tagIn(F); return; }
      if (A.hp <= 0 || B.hp <= 0 || F.time <= 0) finish(F, B.hp <= 0 || (F.time <= 0 && A.hp / A.max > B.hp / B.max));
    }
    function tagIn(F) { // tag team: the next fighter jumps in
      F.tag--; const L = F.L, r = rnd(L.w * 31 + L.n * 7 + 5), st = STK[Math.floor(r() * STK.length)], nm = NAMES[Math.floor(r() * NAMES.length)];
      const nb = mkF({ ...F.b.c, name: nm, gi: GICOL[Math.floor(r() * GICOL.length)], style: st, armor: st === 'tank', spd: (2 + L.d * 3) * (st === 'speedy' ? 1.5 : st === 'tank' ? .65 : 1) }, W + 30, -1, L.belt, true);
      nb.hp = nb.max = L.hp; nb.scale = st === 'tank' ? 1.2 : 1; F.b = nb; F.a.hp = Math.min(F.a.max, F.a.hp + 15); F.time += 10; F.hs = .25;
      const n2 = $('dqN2'); if (n2) n2.textContent = nm;
      F.fx.push({ x: W / 2, y: 150, t: 1.5, txt: 'TAG IN: ' + nm.toUpperCase() + '!', c: '#ff7ad9', big: 1, key: 'tg' }, { x: W / 2, y: 190, t: 1.5, txt: STYLES[st].t, c: STYLES[st].c, key: 'tg2' }); beep(440, .1); setTimeout(() => beep(660, .12), 120);
    }
    function strike(p, q, mv, F) {
      if (q.dur && q.mv && q.mv.sp) { F.sparks.push({ x: q.x - q.f * 20, y: FLOOR - 100, t: .2, c: q.mv.c }); return; }
      if (Math.abs(p.x - q.x) > mv.reach * (p.scale || 1) + 10 + ((q.scale || 1) - 1) * 40 || q.act === 'down' || Math.abs(p.y - q.y) > (mv.sp ? 140 : 60)) return;
      let dmg = mv.dmg * (.7 + p.c.pow * .12) * (1.15 - q.c.def * .07) * (p.aura > 0 ? 1.5 : 1);
      const now = F.clock; p.combo = now - p.lastHit < .9 ? p.combo + 1 : 1; p.lastHit = now; p.best = Math.max(p.best, p.combo); dmg *= 1 + Math.min(p.combo - 1, 6) * .12;
      if (q.blocking && !(mv.sp && p.act === 'counter')) { dmg *= .2; p.combo = 0; F.sparks.push({ x: q.x - q.f * 20, y: FLOOR - 100, t: .2, c: '#9fd2ff' });
        q.gb = (now - (q.gbT || -9) < 2 ? q.gb || 0 : 0) + 1; q.gbT = now; // 9 Dec 2026: three hits on a guard break it
        if (q.gb >= 3) { q.gb = 0; q.blocking = false; q.act = 'hit'; q.ht = .75; q.dur = 0; q.riposte = 0; F.shake = 7; F.hs = .1; beep(150, .12); F.fx.push({ x: q.x, y: FLOOR - 195, t: 1, txt: 'GUARD BREAK!', c: '#ff7a45', big: 1, key: q.cpu ? 'gbb' : 'gba' }); }
        else if (q.cpu && q.c.style === 'counter') q.riposte = .14; }
      else if (q.c.armor && !mv.sp && p.act !== 'kick') { F.sparks.push({ x: q.x - q.f * 14, y: FLOOR - 100, t: .2, c: '#d8b27a' }); if (Math.random() < .3) F.fx.push({ x: q.x, y: FLOOR - 195, t: .6, txt: 'KICK IT!', c: '#d8b27a', key: 'ar' }); } // tanks and giants don't stop for punches
      else { q.act = 'hit'; q.ht = .22; q.dur = 0; q.x += p.f * (mv.sp ? 26 : 12) * (q.c.armor ? .4 : 1); F.shake = mv.sp ? 8 : 3; F.sparks.push({ x: q.x - q.f * 14, y: FLOOR - 90 - Math.random() * 30, t: .25, c: mv.sp ? '#ffc83d' : '#fff' }); }
      q.hp -= dmg; q.taken += dmg; p.meter = Math.min(100, p.meter + (mv.sp ? 0 : 22)); q.meter = Math.min(100, q.meter + 6); beep(mv.sp ? 180 : 320 + Math.min(p.combo, 6) * 40, .06);
      if (!q.blocking) { F.hs = mv.sp ? .12 : .05; F.fx.push({ x: q.x, y: FLOOR - 150 - Math.random() * 20, t: .7, txt: String(Math.round(dmg)), c: mv.sp ? '#ffc83d' : '#fff' });
        if (p.combo >= 3) F.fx.push({ x: p.cpu ? W - 150 : 150, y: 120, t: .8, txt: p.combo + ' HIT COMBO!', c: p.cpu ? '#ff9a92' : '#ffc83d', big: 1, key: p.cpu ? 'cb' : 'ca' }); }
    }
    function drawFig(g, p, F) {
      const kind = p.act === 'walk' ? 'walk' : p.blocking ? 'block' : p.act, prog = kind === 'walk' ? p.wt : p.dur ? p.t / p.dur : 0, P = pose(kind, prog), sc = 1.15 * (p.scale || 1);
      const m = (pt) => [p.x + pt[0] * sc * p.f, FLOOR + pt[1] * sc - (P.lift + p.y) * sc], seg = (a, b, bd) => { const A = m(a), B = m(b), K = limb(A, B, bd * sc * p.f); g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo(K[0], K[1], B[0], B[1]); g.stroke(); };
      g.fillStyle = '#0005'; g.beginPath(); g.ellipse(p.x, FLOOR + 4, 34 * (p.scale || 1), 7, 0, 0, 7); g.fill();
      if (p.cpu && F.L.dummy) { g.fillStyle = '#c49a6c'; g.fillRect(p.x - 16, FLOOR - 120, 32, 120); g.fillStyle = '#8a6440'; g.fillRect(p.x - 22, FLOOR - 8, 44, 8); g.fillStyle = '#e8433a'; g.beginPath(); g.arc(p.x, FLOOR - 92, 10, 0, 7); g.fill(); return; }
      const boss = p.cpu && (F.L.boss || p.boss);
      paintFig(g, p.aura > 0 ? { ...p.c, hair: '#ffe14d' } : p.c, P, m, sc, p.f, p.belt, { boss, shadow: !!p.c.shadow, hurt: p.act === 'hit' || p.act === 'down', t: F.clock || 0 });
    }
    /* 10 Dec 2026 (Tate: upright "could be better, think better"): in upright full screen the fight window is tall, so a camera zooms in
       on the fighters and follows them (the dojo is extended above and below). Text like READY / FIGHT / move names is drawn on top at
       a fixed size. Sideways and in the page the whole dojo shows, as before. */
    function camOf(S, ps) {
      const cv = S.cv, a = cv.width / Math.max(1, cv.height);
      if (a >= 1.9) { S.cam = null; return { x0: 0, y0: 0, vw: W, vh: H, k: cv.width / W }; }
      const xs = ps.filter(Boolean).map((p) => p.x), lo = Math.min(...xs), hi = Math.max(...xs), tw = Math.max(440, Math.min(620, hi - lo + 250)), tx = (lo + hi) / 2;
      if (!S.cam) S.cam = { w: tw, x: tx }; S.cam.w += (tw - S.cam.w) * .06; S.cam.x += (tx - S.cam.x) * .1;
      const vw = S.cam.w, vh = vw / a; return { x0: Math.max(0, Math.min(W - vw, S.cam.x - vw / 2)), y0: FLOOR - vh * .8, vw, vh, k: cv.width / vw };
    }
    function camWorld(g, S, C) {
      g.setTransform(C.k, 0, 0, C.k, (-C.x0 + (Math.random() - .5) * S.shake) * C.k, -C.y0 * C.k);
      if (C.y0 < 0) g.drawImage(BG, 0, 0, W, 2, 0, C.y0 - 2, W, 4 - C.y0);
      if (C.y0 + C.vh > H) g.drawImage(BG, 0, H - 2, W, 2, 0, H - 2, W, C.y0 + C.vh - H + 4);
      g.drawImage(BG, 0, 0); bgFx(g);
    }
    const toUI = (C, us, x, y) => [(x - C.x0) * C.k / us, (y - C.y0) * C.k / us];
    function render(F) {
      const g = F.g, C = camOf(F, [F.a, F.b]); camWorld(g, F, C);
      for (const x of F.fx) if (x.ghost) { g.globalAlpha = x.t * 3; drawFig(g, { ...(x.c === F.a.c ? F.a : F.b), x: x.x, ...(x.act ? { y: x.y, f: x.f, act: x.act, t: .5, dur: 1 } : { act: 'walk', dur: 0 }), blocking: false }, F); g.globalAlpha = 1; }
      drawFig(g, F.b, F); drawFig(g, F.a, F); spFx(g, F.a, F); spFx(g, F.b, F, 1);
      for (const o of F.orbs) { const gl = 10 + Math.sin(F.clock * 8) * 4; if (o.k === 'coin') { g.fillStyle = '#ffd34d'; g.shadowColor = '#ffd34d'; g.shadowBlur = gl; g.beginPath(); g.ellipse(o.x, o.y, 11 * Math.abs(Math.cos(F.clock * 5 + o.x)) + 2, 12, 0, 0, 7); g.fill(); g.shadowBlur = 0; g.strokeStyle = '#b8860b'; g.lineWidth = 2; g.stroke(); continue; }
        g.fillStyle = o.k === 'hp' ? '#5ee08a' : '#ffc83d'; g.shadowColor = g.fillStyle; g.shadowBlur = gl; g.beginPath(); g.arc(o.x, o.y, 13, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#0008'; g.font = '900 14px system-ui'; g.textAlign = 'center'; g.fillText(o.k === 'hp' ? '+' : '\u2605', o.x, o.y + 5); }
      if (F.L.twist === 'dark') darkness(g, [F.a, F.b], F.clock);
      for (const s of F.sparks) { g.fillStyle = s.c; g.globalAlpha = Math.min(1, s.t * 4); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 8 : 20; g.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); } g.fill(); g.globalAlpha = 1; }
      const us = g.canvas.width / W; g.setTransform(us, 0, 0, us, 0, 0); const seen = {}; g.textAlign = 'center';
      for (let i = F.fx.length - 1; i >= 0; i--) { const x = F.fx[i]; if (x.ghost || !x.txt) continue; if (x.key) { if (seen[x.key]) continue; seen[x.key] = 1; }
        g.globalAlpha = Math.min(1, x.t * 3); g.font = (x.big ? '900 30px ' : '900 22px ') + '"Lilita One",system-ui,sans-serif'; g.lineWidth = 5; g.strokeStyle = '#000a'; const yy = x.y - (x.big ? 0 : (0.7 - x.t) * 60);
        const q = x.big || x.key ? [x.x, yy] : toUI(C, us, x.x, yy); g.strokeText(x.txt, q[0], q[1]); g.fillStyle = x.c; g.fillText(x.txt, q[0], q[1]); g.globalAlpha = 1; }
      const banner = (t, c) => { g.font = '900 64px "Lilita One",system-ui,sans-serif'; g.lineWidth = 8; g.strokeStyle = '#000b'; g.strokeText(t, W / 2, 190); g.fillStyle = c; g.fillText(t, W / 2, 190); };
      if (F.intro > 0) { banner(F.intro > .45 ? 'READY...' : 'FIGHT!', F.intro > .45 ? '#fff' : '#ffc83d'); if (F.sub && F.intro > .45) { g.font = '900 30px "Lilita One",system-ui,sans-serif'; g.lineWidth = 6; g.strokeText(F.sub, W / 2, 240); g.fillStyle = '#ff9a3d'; g.fillText(F.sub, W / 2, 240); } }
      if (F.end && F.end.text) banner(F.end.text, F.end.win ? '#ffc83d' : '#ff9a92');
      if (F.end && F.end.perfect) { g.font = '900 30px "Lilita One",system-ui,sans-serif'; g.fillStyle = '#5ee08a'; g.strokeText('PERFECT!', W / 2, 240); g.fillText('PERFECT!', W / 2, 240); }
    }
    // 9 Dec 2026: lights out: the dojo goes dark around the fighters, the lights flicker and lightning flashes now and then
    function darkness(g, ps, t) {
      const fl = Math.sin(t * 1.7) * Math.sin(t * 5.3), flash = (t % 6.5) > 6.3, a = flash ? 0 : .8 + (fl > .85 ? -.35 : 0);
      if (a <= 0) return; g.save(); g.fillStyle = 'rgba(4,4,16,' + a + ')'; g.beginPath(); g.rect(-W, -H * 2, W * 3, H * 4);
      const xs = ps.filter((p) => p && p.hp > 0 || p === ps[0]).map((p) => p.x).sort((x, y) => x - y);
      if (xs.length > 1 && xs[xs.length - 1] - xs[0] < 230) { const m = (xs[0] + xs[xs.length - 1]) / 2, rx = (xs[xs.length - 1] - xs[0]) / 2 + 105; g.moveTo(m + rx, FLOOR - 80); g.ellipse(m, FLOOR - 80, rx, 125, 0, 0, Math.PI * 2, true); }
      else for (const x of xs) { g.moveTo(x + 105, FLOOR - 80); g.arc(x, FLOOR - 80, 105, 0, Math.PI * 2, true); }
      g.fill('evenodd'); g.restore();
    }
    async function finish(F, win) {
      const ko = F.a.hp <= 0 || F.b.hp <= 0; F.end = { win, text: ko ? 'K.O.!' : 'TIME!', perfect: win && F.a.taken === 0 }; F.slow = ko ? .9 : 0; if (!win) F.a.act = 'down'; else { F.b.act = 'down'; F.a.act = 'cheer'; F.a.dur = 0; }
      const L = F.L, score = win ? (F.a.hp / F.a.max > .66 ? 3 : F.a.hp / F.a.max > .33 ? 2 : 1) : 0;
      if (win) { beep(660, .12); setTimeout(() => beep(880, .18), 130); }
      const r = await save(L, win, score, F.bonus);
      setTimeout(() => { const ov = $('dqOver'); if (!ov) return; ov.hidden = false;
        const nxt = L.kind === 'level' && win && L.n < (G.worlds[L.w] || 0);
        ov.innerHTML = '<div><h2>' + (win ? 'You win!' : 'Good try!') + '</h2><p style="font-weight:800;margin:6px 0 4px">' + (win ? '&#9733;'.repeat(score) + ' &nbsp;+' + (Math.min(60, L.coins + (F.bonus || 0)) + (L.kind === 'daily' ? 40 : L.kind === 'door' ? 50 : 0)) + ' coins' : '+2 coins. Practise in class and come back stronger!') + '</p>' + (win && F.a.best >= 3 ? '<p style="margin:0">Best combo: ' + F.a.best + ' hits' + (F.end.perfect ? ' &middot; Perfect!' : '') + '</p>' : '') + (r && r.stars ? '<p style="color:var(--gold);font-weight:800">+' + r.stars + ' AMA Star' + (r.stars === 1 ? '' : 's') + '!</p>' : '') +
          '<p style="margin-top:14px">' + (nxt ? '<button class="dq-btn gold" id="dqNx">Next level</button> ' : '') + '<button class="dq-btn alt" id="dqAgain">Play again</button> <button class="dq-btn alt" id="dqMap">Map</button></p></div>';
        $('dqMap').onclick = () => go('play'); $('dqAgain').onclick = () => { stop(); startFight(L); };
        if (nxt) $('dqNx').onclick = () => { stop(); const N = levelOf(L.w, L.n + 1, 'level'); if (N.quiz) quiz(N); else startFight(N); };
      }, F.slow > 0 ? 1100 : 450);
    }
    /* ---------- 9 Dec 2026: Dojo Rush, an endless crowd brawl (our own mode): waves of shadow fighters from both sides,
       combos, enemies sent flying into each other, slow motion on the last one of a wave. Best score kept on this device only. ---------- */
    const RUSH_GI = ['#2b2b3a', '#3a2440', '#1f3346', '#40302a', '#263a2a'];
    /* 9 Dec 2026 (Tate: more interesting, and see what you've done): Rush is in stages of 5 waves, each with its own twist and boss
       (Big Brute's ground slams you jump over, the Shadow Ninja who appears behind you, the Twin Masters). Clear a stage and you can
       start from the next one. Knock-outs can drop power-ups: health, rage (double damage) and a shield. Kept on this device. */
    const RST = [
      { t: 'Shadow dojo', d: 'Learn the rush.', tw: '', boss: 'brute' },
      { t: 'Speed shadows', d: 'Quick shadows that leap in.', tw: 'fast', boss: 'ninja' },
      { t: 'Armoured guards', d: 'Armour comes off with a launch, then knock them out.', tw: 'armor', boss: 'twins' },
      { t: 'Lights out', d: 'Fight in the dark.', tw: 'dark', boss: 'brute' },
      { t: 'Giant hall', d: 'Big fighters who hit hard.', tw: 'giants', boss: 'ninja' },
      { t: 'Master gauntlet', d: 'Everything at once.', tw: 'all', boss: 'twins' } ];
    const BOSSN = { brute: 'Big Brute', ninja: 'Shadow Ninja', twins: 'Twin Masters' };
    const rStage = (k) => { const S = RST[(k - 1) % RST.length], lap = Math.floor((k - 1) / RST.length); return { ...S, t: S.t + (lap ? ' ' + ['II', 'III', 'IV', 'V', 'VI'][Math.min(lap - 1, 4)] : '') }; };
    const rTw = (k, x) => { const tw = rStage(k).tw; return tw === x || (tw === 'all' && x !== 'dark'); };
    function rushMenu() {
      stop(); const rs = local.rs || { st: 0, sc: {} }, n = Math.max(6, rs.st + 3);
      stage.innerHTML = '<div class="dq-sec" style="justify-content:flex-start"><button class="dq-rnd" id="dqBack2" aria-label="Back">&lsaquo;</button><h2 style="margin:0">Dojo Rush</h2></div><p class="sub">Every 5 waves is a stage with its own twist and a boss. Clear a stage and you can start from the next one.' + (local.rush && local.rush.score ? ' Best score: ' + local.rush.score + ' (wave ' + local.rush.wave + ').' : '') + '</p><div class="dq-rs">' +
        Array.from({ length: n }, (_, i) => { const k = i + 1, S = rStage(k), dn = k <= rs.st, can = k <= rs.st + 1;
          return '<button class="dq-rsc' + (dn ? ' done' : can ? ' cur' : ' lk') + '" data-rs="' + k + '"><span class="k">' + (dn ? '&#10003;' : can ? k : '&#128274;') + '</span><b>Stage ' + k + ': ' + esc(S.t) + '</b><span class="s">Waves ' + (k * 5 - 4) + ' to ' + k * 5 + ' &middot; Boss: ' + BOSSN[S.boss] + '</span><span class="s">' + esc(S.d) + '</span>' +
            (dn ? '<span class="s" style="color:var(--gold)">Cleared' + (rs.sc[k] ? ' &middot; best ' + rs.sc[k] : '') + '</span>' : can ? '<span class="s" style="color:var(--gold)">Start here</span>' : '') + '</button>'; }).join('') +
        '</div><div class="dq-pg"><button class="dq-btn alt" id="dqBack">Back to the map</button></div>';
      $('dqBack').onclick = () => go('play'); $('dqBack2').onclick = () => go('play');
      stage.querySelectorAll('[data-rs]').forEach((b) => { b.onclick = () => { const k = +b.dataset.rs; if (k > rs.st + 1) return toast('Clear stage ' + (k - 1) + ' first.'); startRush(k); }; });
    }
    function startRush(st0) {
      stop(); st0 = st0 || 1; const me = charOf(local.fighter), spOk = MOVEBELT[me.sp] <= G.belt, best = local.rush || { score: 0, wave: 0 };
      drawBG(G.belt);
      stage.innerHTML = '<div class="dq-arena"><canvas width="800" height="400"></canvas><div class="dq-hud"><div class="dq-hp"><div class="n">' + esc(me.name) + '</div><div class="bar"><i id="dqH1" style="width:100%"></i></div><div class="dq-meter"><i id="dqM" style="width:0"></i></div></div><div class="dq-clock" id="dqClock">0</div><div class="dq-hp r"><div class="n" id="dqWv">Wave 1</div><div class="bar"><i id="dqH2" style="width:100%;background:#9fd2ff"></i></div></div></div>' + fsBtn + '<div class="dq-over" id="dqOver" hidden></div></div>' +
        padHtml(false) +
        (best.score ? '<p class="sub" style="margin:8px 0 0">Your best: <b>' + best.score + '</b> (wave ' + best.wave + ')</p>' : '') +
        howTo('Fighters come from both sides. Hit whoever is closest, keep your combo going and knock them into each other. Dash to dodge.', 'A punch, S kick, F special, Shift dash');
      const cv = stage.querySelector('canvas'), g = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
      const size = () => { const w = cv.clientWidth || 800; cv.width = Math.round(w * dpr); cv.height = Math.round((cv.clientHeight || w / 2) * dpr); };
      size(); const ro = new ResizeObserver(size); ro.observe(cv);
      spNote(me, spOk);
      const R = { rush: 1, L: { dummy: false, boss: false }, keys: {}, a: mkF({ ...me, sp: spOk ? me.sp : 'kick' }, W / 2, 1, beltFor(me), false), en: [], wave: (st0 - 1) * 5, st0, cleared: 0, shock: [], left: 0, spawnT: 0, brk: 0, score: 0, ko: 0, chain: 0,
        sparks: [], fx: [], orbs: [], hs: 0, intro: 1.1, slow: 0, clock: 0, tap: {}, shake: 0, end: null, last: performance.now(), ro, g, cv, best };
      fight = R; fighting(true); autoFull(); rushWave(R);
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
    function rushWave(R) { R.wave++; R.stage = Math.ceil(R.wave / 5); const S = rStage(R.stage), bk = S.boss;
      R.left = 4 + R.wave * 2 + (R.wave % 5 === 0 ? (bk === 'twins' ? 2 : 1) : 0); R.total = R.left; R.spawnT = .3; R.bossDue = R.wave % 5 === 0;
      if (R.wave % 5 === 1) R.fx.push({ x: W / 2, y: 105, t: 2.2, txt: 'STAGE ' + R.stage + ': ' + S.t.toUpperCase(), c: '#ffc83d', big: 1, key: 'stg' }, { x: W / 2, y: 140, t: 2.2, txt: S.d, c: '#fff', key: 'stg2' });
      R.fx.push({ x: W / 2, y: 180, t: 1.4, txt: R.bossDue ? 'WAVE ' + R.wave + ': ' + BOSSN[bk].toUpperCase() + '!' : 'WAVE ' + R.wave, c: R.bossDue ? '#ff9a92' : '#9fd2ff', big: 1, key: 'wv' }); }
    function rushSpawn(R) {
      const w = R.wave, side = Math.random() < .5 ? -1 : 1, bk = rStage(R.stage).boss, boss = R.bossDue && R.left <= (bk === 'twins' ? 2 : 1);
      const c = { name: boss ? 'Boss' : 'Shadow', shadow: 1, gi: boss ? (bk === 'ninja' ? '#0c0c12' : bk === 'twins' ? '#3a1060' : '#5a1020') : RUSH_GI[(Math.random() * RUSH_GI.length) | 0], band: boss ? '#e8433a' : '#666', spd: 2, pow: 2 + w * .25, def: 2, sp: 'kick' };
      const e = mkF(c, side < 0 ? -30 : W + 30, -side, Math.min(7, (w / 2) | 0), true);
      e.hp = e.max = boss ? 120 + w * 12 : 18 + w * 3; e.boss = boss; e.spd = (boss ? 1.4 : 1.7 + Math.random() * .6) + w * .08; e.atk = 1 + Math.random(); e.vx = 0; e.rot = 0; e.fly = 0; e.gone = 0; e.dmgv = (boss ? 12 : 5) + w * .5;
      if (boss) { e.bk = bk; if (bk === 'brute') { e.scale = 1.6; e.hp = e.max = Math.round(e.hp * 1.3); e.spd *= .7; } if (bk === 'ninja') { e.spd *= 1.4; e.hp = e.max = Math.round(e.hp * .8); e.tp = 2.5; } if (bk === 'twins') { e.hp = e.max = Math.round(e.hp * .6); e.x = R.left === 2 ? -30 : W + 30; e.f = R.left === 2 ? 1 : -1; } }
      else { const k = R.stage;
        if (rTw(k, 'fast') && Math.random() < .6) { e.spd *= 1.5; e.jumpy = 1; }
        if (rTw(k, 'armor') && Math.random() < .35) { e.armor = 1; e.c = { ...c, gi: '#59606b', band: '#cfd6e0', shadow: 0 }; e.hp = e.max = Math.round(e.hp * 1.3); }
        if (rTw(k, 'giants') && Math.random() < .3) { e.scale = 1.4; e.hp = e.max = e.hp * 2; e.dmgv *= 1.5; e.spd *= .75; } }
      R.en.push(e); R.left--;
    }
    const rushNear = (R, p) => { let b = null, d = 1e9; for (const e of R.en) { if (e.fly || e.act === 'down') continue; const x = Math.abs(e.x - p.x); if (x < d) { d = x; b = e; } } return b; };
    function rushLoop(now) { const R = fight; if (!R || !R.rush) return; if (R.pause) { R.last = now; R.raf = requestAnimationFrame(rushLoop); return; } let dt = Math.min(.05, (now - R.last) / 1000); R.last = now;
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
      const A = R.a; R.clock += dt; A.cd = Math.max(0, A.cd - dt); if (A.aura > 0) A.aura -= dt;
      if (A.y > 0 || A.vy > 0) { A.y += A.vy; A.vy -= 28 * dt; if (A.y <= 0) { A.y = 0; A.vy = 0; } }
      if (A.dur && A.mv.sp) { A.t += dt; const fr = spMove(A, R, dt, null); if (fr >= A.mv.win[0] && fr <= A.mv.win[1]) rushStrike(R, A, A.mv); if (A.t >= A.dur) { A.dur = 0; A.act = 'idle'; A.cd = .05; } }
      else if (A.dur) { A.t += dt; const mv = A.mv, fr = A.t / A.dur, multi = mv.multi || 1;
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
      A.rage = Math.max(0, (A.rage || 0) - dt);
      if (R.left === 0 && !R.en.length) { if (!R.brk) { R.brk = 1.6; A.hp = Math.min(A.max, A.hp + 20); R.score += 200 * R.wave; R.fx.push({ x: W / 2, y: 150, t: 1.4, txt: 'WAVE CLEAR! +' + 200 * R.wave, c: '#ffc83d', big: 1, key: 'wv' }); beep(660, .1); setTimeout(() => beep(880, .15), 120);
          if (R.wave % 5 === 0) { const k = R.wave / 5, rs = local.rs || { st: 0, sc: {} }; rs.st = Math.max(rs.st, k); rs.sc[k] = Math.max(rs.sc[k] || 0, R.score); local.rs = rs; keep(); R.cleared++; R.brk = 2.6; A.hp = A.max; R.score += 1000 * k;
            R.fx.push({ x: W / 2, y: 110, t: 2.4, txt: 'STAGE ' + k + ' CLEAR!', c: '#5ee08a', big: 1, key: 'stg' }, { x: W / 2, y: 150, t: 2.4, txt: '+' + 1000 * k + '  Full health!', c: '#fff', key: 'wv' }); setTimeout(() => beep(1100, .2), 260); } }
        else if ((R.brk -= dt) <= 0) { R.brk = 0; rushWave(R); } }
      let attackers = R.en.filter((e) => e.dur).length;
      for (const e of R.en) {
        if (e.fly || e.act === 'down' || e.hp <= 0) continue;
        if (e.act === 'hit') { if ((e.ht -= dt) <= 0) e.act = 'idle'; continue; }
        const d = A.x - e.x; e.f = d > 0 ? 1 : -1; e.atk -= dt;
        if (e.y > 0 || e.vy > 0) { e.y += e.vy; e.vy -= 28 * dt; e.x += e.f * 330 * dt; if (e.y <= 0) { e.y = 0; e.vy = 0; } continue; } // leaping in
        if (e.jumpy && !e.dur && Math.abs(d) > 110 && Math.abs(d) < 240 && Math.random() < dt * .7) { e.vy = 8; e.y = 1; continue; }
        if (e.bk === 'ninja' && !e.dur && (e.tp -= dt) <= 0) { // the Shadow Ninja vanishes and appears behind you
          for (let i = 0; i < 3; i++) R.sparks.push({ x: e.x + (Math.random() - .5) * 40, y: FLOOR - 60 - Math.random() * 80, t: .35, c: '#6b5a8f' });
          e.x = Math.max(40, Math.min(W - 40, A.x - A.f * 75)); e.f = A.x > e.x ? 1 : -1; e.tp = 2.2 + Math.random() * 1.6; e.atk = .3;
          for (let i = 0; i < 3; i++) R.sparks.push({ x: e.x + (Math.random() - .5) * 40, y: FLOOR - 60 - Math.random() * 80, t: .35, c: '#6b5a8f' });
          R.fx.push({ x: e.x, y: FLOOR - 200, t: .7, txt: 'BEHIND YOU!', c: '#c9a6ff', big: 1, key: 'nj' }); beep(260, .06); continue; }
        if (e.dur) { e.t += dt; if (!e.hits && e.t / e.dur >= e.mv.at) { e.hits = 1;
            if (e.bk === 'brute' && Math.random() < .65) { R.shock.push({ x: e.x, d: -1, t: 1.8 }, { x: e.x, d: 1, t: 1.8 }); R.shake = 9; beep(90, .2); R.fx.push({ x: e.x, y: FLOOR - 230, t: .9, txt: 'JUMP!', c: '#ff9a3d', big: 1, key: 'jp' }); } // ground slam: jump over the shock waves
            if (Math.abs(A.x - e.x) < e.mv.reach * (e.scale || 1) + 8 && A.dash <= 0 && A.act !== 'down' && !(A.dur && A.mv && A.mv.sp) && Math.abs(A.y - e.y) < 60) rushHurt(R, e.dmgv, e.f); }
          if (e.t >= e.dur) { e.dur = 0; e.act = 'idle'; e.atk = Math.max(.5, 1.5 - R.wave * .06) + Math.random() * .6; } continue; }
        if (Math.abs(d) > 60 * (e.scale || 1)) { e.x += e.f * e.spd * 60 * dt; e.act = 'walk'; e.wt += dt; }
        else { e.act = 'idle'; if (e.atk <= 0 && attackers < 2 + ((R.wave / 4) | 0)) { e.act = Math.random() < .6 || e.boss ? 'punch' : 'kick'; e.t = 0; e.hits = 0; e.mv = e.act === 'kick' ? { dur: .5, reach: 74, at: .6 } : { dur: .42, reach: 64, at: .6 }; e.dur = e.mv.dur; attackers++; } }
      }
      for (let i = 0; i < R.en.length; i++) for (let j = i + 1; j < R.en.length; j++) { const p = R.en[i], q = R.en[j]; if (p.fly || q.fly || p.act === 'down' || q.act === 'down') continue; const dd = q.x - p.x; if (Math.abs(dd) < 30) { const s = dd >= 0 ? 1 : -1, push = (30 - Math.abs(dd)) / 2; p.x -= s * push; q.x += s * push; } }
      rushPhysics(R, dt);
      R.shock = R.shock.filter((s) => { s.x += s.d * 360 * dt; s.t -= dt; if (!s.hit && Math.abs(s.x - A.x) < 22 && A.y < 22 && A.dash <= 0 && !(A.dur && A.mv && A.mv.sp)) { s.hit = 1; rushHurt(R, 8 + R.wave * .4, s.d); } return s.t > 0 && s.x > -40 && s.x < W + 40; });
      R.orbs = R.orbs.filter((o) => { o.y = Math.min(FLOOR - 30, o.y + 260 * dt); o.t -= dt; if (Math.abs(o.x - A.x) < 40 && A.y < 90 && o.y > FLOOR - 140) {
          if (o.k === 'rage') { A.rage = 7; R.fx.push({ x: o.x, y: FLOOR - 150, t: 1.1, txt: 'RAGE MODE! x2', c: '#ff5a4e', big: 1 }); } else if (o.k === 'shield') { A.shield = 3; R.fx.push({ x: o.x, y: FLOOR - 150, t: 1.1, txt: 'SHIELD x3', c: '#7fb8ff', big: 1 }); }
          else { A.hp = Math.min(A.max, A.hp + 15); R.fx.push({ x: o.x, y: FLOOR - 150, t: .9, txt: '+HEALTH', c: '#5ee08a', big: 1 }); } beep(990, .08); return false; } return o.t > 0; });
      R.sparks = R.sparks.filter((s) => (s.t -= dt) > 0); R.shake = Math.max(0, R.shake - dt * 30);
      $('dqH1').style.width = Math.max(0, A.hp / A.max * 100) + '%'; $('dqM').style.width = A.meter + '%'; $('dqSp').classList.toggle('off', A.meter < 100); $('dqClock').textContent = R.score;
      $('dqWv').textContent = 'Wave ' + R.wave; $('dqH2').style.width = Math.max(0, (R.left + R.en.filter((e) => e.hp > 0).length) / R.total * 100) + '%';
      if (A.hp <= 0) rushOver(R);
    }
    function rushHurt(R, dmg, dir) { const A = R.a;
      if (A.shield > 0) { A.shield--; R.sparks.push({ x: A.x - dir * 10, y: FLOOR - 95, t: .3, c: '#7fb8ff' }); R.fx.push({ x: A.x, y: FLOOR - 190, t: .6, txt: A.shield ? 'BLOCKED! (' + A.shield + ')' : 'SHIELD GONE', c: '#7fb8ff', key: 'sh' }); beep(700, .05); return; }
      A.hp -= dmg; A.taken += dmg; A.act = 'hit'; A.ht = .2; A.dur = 0; A.combo = 0; A.x += dir * 16; R.shake = 5; R.hs = .04; beep(140, .08); R.sparks.push({ x: A.x - dir * 10, y: FLOOR - 95, t: .25, c: '#ff9a92' }); }
    function rushStrike(R, p, mv) {
      let hit = 0;
      for (const e of R.en) {
        if (e.fly || e.act === 'down' || e.hp <= 0) continue;
        if (mv.sp && e.fk === p.spId && (e.fkN >= (mv.multi || 1) || R.clock - e.fkT < spGap(p))) continue;
        const big = ((e.scale || 1) - 1) * 40, d = (e.x - p.x) * p.f; if ((mv.around ? Math.abs(e.x - p.x) > mv.reach + 12 + big : d < -24 || d > mv.reach + 12 + big) || Math.abs(p.y - e.y) > (mv.sp ? 140 : 70)) continue;
        if (mv.sp) { if (e.fk !== p.spId) { e.fk = p.spId; e.fkN = 0; } e.fkN++; e.fkT = R.clock; }
        const dir = mv.around ? (Math.sign(e.x - p.x) || p.f) : p.f;
        hit++; p.combo = R.clock - p.lastHit < 1.2 ? p.combo + 1 : 1; p.lastHit = R.clock; p.best = Math.max(p.best, p.combo);
        const dmg = mv.dmg * (.8 + p.c.pow * .12) * (1 + Math.min(p.combo, 20) * .05) * (e.boss ? .7 : 1) * (p.rage > 0 ? 2 : 1) * (p.aura > 0 ? 1.5 : 1) * (e.armor ? .6 : 1); e.hp -= dmg; R.score += Math.round(10 * (1 + p.combo * .25));
        R.sparks.push({ x: e.x - e.f * 12, y: FLOOR - 90 - Math.random() * 30, t: .25, c: mv.sp ? mv.c : '#fff' });
        R.fx.push({ x: e.x, y: FLOOR - 150 - Math.random() * 20, t: .6, txt: String(Math.round(dmg)), c: mv.sp ? '#ffc83d' : '#fff' });
        const fin = e.hp <= 0 || (mv.sp && !e.boss && e.fkN >= (mv.multi || 1)) || (p.act === 'kick' && p.combo % 5 === 0 && !e.boss);
        if (fin && e.armor && e.hp > 0) { e.armor = 0; e.c = { ...e.c, gi: RUSH_GI[(Math.random() * RUSH_GI.length) | 0], band: '#666', shadow: 1 }; e.act = 'hit'; e.ht = .45; e.dur = 0; e.x += dir * 34; R.shake = 6; beep(500, .08);
          for (let i = 0; i < 4; i++) R.sparks.push({ x: e.x + (Math.random() - .5) * 30, y: FLOOR - 70 - Math.random() * 70, t: .3, c: '#cfd6e0' }); R.fx.push({ x: e.x, y: FLOOR - 190, t: .8, txt: 'ARMOUR OFF!', c: '#cfd6e0', big: 1, key: 'arm' }); }
        else if (fin) { rushLaunch(R, e, dir, mv.dmg + (e.hp <= 0 ? 10 : 0)); R.chain = 0;
          if (e.hp <= 0) { R.ko++; R.score += e.boss ? 1000 : 100; if (Math.random() < (e.boss ? 1 : .14)) { const q = Math.random(); R.orbs.push({ x: e.x, y: FLOOR - 120, t: 6, k: q < .45 ? 'hp' : q < .75 ? 'rage' : 'shield' }); }
            if (R.left === 0 && !R.en.some((o) => o !== e && o.hp > 0)) { R.slow = 1.1; R.fx.push({ x: W / 2, y: 110, t: 1.6, txt: 'FINISH!', c: '#ffc83d', big: 1, key: 'fin' }); } } }
        else if ((e.scale || 1) > 1.3 && !mv.sp) { e.x += dir * 4; } // giants barely move for normal hits
        else { e.act = 'hit'; e.ht = .25; e.dur = 0; e.x += dir * (mv.sp ? 18 : 14); }
        if (!mv.multi && !mv.sp && hit >= 3) break;
      }
      if (hit) { p.meter = Math.min(100, p.meter + (mv.sp ? 0 : 14 * hit)); R.hs = mv.sp ? .1 : .04; R.shake = mv.sp ? 8 : 3; beep(mv.sp ? 180 : 300 + Math.min(p.combo, 10) * 30, .05);
        if (p.combo >= 3) R.fx.push({ x: 150, y: 120, t: .9, txt: p.combo + ' HITS!', c: p.combo >= 20 ? '#ff7ad9' : p.combo >= 10 ? '#ff9a3d' : '#ffc83d', big: 1, key: 'ca' }); }
    }
    function rushRender(R) {
      const g = R.g, C = camOf(R, [R.a].concat(R.en.filter((e) => e.hp > 0 && Math.abs(e.x - R.a.x) < 360))); camWorld(g, R, C);
      if (R.slow > 0) { g.fillStyle = 'rgba(20,10,40,.25)'; g.fillRect(0, 0, W, H); }
      for (const x of R.fx) if (x.ghost) { g.globalAlpha = x.t * 3; drawFig(g, { ...R.a, x: x.x, ...(x.act ? { y: x.y, f: x.f, act: x.act, t: .5, dur: 1 } : { act: 'walk', dur: 0 }), blocking: false }, R); g.globalAlpha = 1; }
      const order = R.en.slice().sort((a, b) => (a.fly ? 1 : 0) - (b.fly ? 1 : 0));
      for (const e of order) { R.L.boss = !!e.boss; const fade = e.act === 'down' && e.hp <= 0 ? Math.min(1, e.ht * 2) : 1; g.globalAlpha = fade;
        if (e.fly) { const cy = FLOOR - e.y * 1.15 - 60; g.save(); g.translate(e.x, cy); g.rotate(e.rot); g.translate(-e.x, -cy); drawFig(g, e, R); g.restore(); } else drawFig(g, e, R);
        g.globalAlpha = 1;
        if (e.boss && e.hp > 0) { g.fillStyle = '#0008'; g.fillRect(e.x - 40, FLOOR - 200, 80, 7); g.fillStyle = '#ff5a4e'; g.fillRect(e.x - 40, FLOOR - 200, 80 * Math.max(0, e.hp / e.max), 7); } }
      R.L.boss = false; const A = R.a;
      if (A.rage > 0) { g.fillStyle = 'rgba(255,70,50,' + (.25 + Math.sin(R.clock * 14) * .1) + ')'; g.beginPath(); g.ellipse(A.x, FLOOR - 70 - A.y * 1.15, 52, 92, 0, 0, 7); g.fill(); }
      drawFig(g, A, R); spFx(g, A, R);
      if (A.shield > 0) { g.strokeStyle = '#7fb8ffcc'; g.lineWidth = 4; g.beginPath(); g.ellipse(A.x, FLOOR - 75 - A.y * 1.15, 50, 90, 0, 0, 7); g.stroke(); }
      for (const s of R.shock) { g.fillStyle = 'rgba(255,150,60,' + Math.min(1, s.t) + ')'; g.beginPath(); g.ellipse(s.x, FLOOR, 22, 16, 0, Math.PI, 0); g.fill(); g.fillStyle = '#fff6'; g.beginPath(); g.ellipse(s.x, FLOOR, 10, 8, 0, Math.PI, 0); g.fill(); }
      for (const o of R.orbs) { const k = o.k || 'hp'; g.fillStyle = k === 'rage' ? '#ff5a4e' : k === 'shield' ? '#7fb8ff' : '#5ee08a'; g.shadowColor = g.fillStyle; g.shadowBlur = 12; g.beginPath(); g.arc(o.x, o.y, 14, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#000a'; g.font = '900 14px system-ui'; g.textAlign = 'center'; g.fillText(k === 'rage' ? 'x2' : k === 'shield' ? 'S' : '+', o.x, o.y + 5); }
      if (rStage(R.stage || 1).tw === 'dark') darkness(g, [A], R.clock);
      for (const s of R.sparks) { g.fillStyle = s.c; g.globalAlpha = Math.min(1, s.t * 4); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 8 : 20; g.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); } g.fill(); g.globalAlpha = 1; }
      const us = g.canvas.width / W; g.setTransform(us, 0, 0, us, 0, 0); const seen = {}; g.textAlign = 'center';
      for (let i = R.fx.length - 1; i >= 0; i--) { const x = R.fx[i]; if (x.ghost || !x.txt) continue; if (x.key) { if (seen[x.key]) continue; seen[x.key] = 1; }
        g.globalAlpha = Math.min(1, x.t * 3); g.font = (x.big ? '900 30px ' : '900 22px ') + '"Lilita One",system-ui,sans-serif'; g.lineWidth = 5; g.strokeStyle = '#000a'; const yy = x.y - (x.big ? 0 : (0.6 - x.t) * 60);
        const q = x.big || x.key ? [x.x, yy] : toUI(C, us, x.x, yy); g.strokeText(x.txt, q[0], q[1]); g.fillStyle = x.c; g.fillText(x.txt, q[0], q[1]); g.globalAlpha = 1; }
      const banner = (t, c) => { g.font = '900 64px "Lilita One",system-ui,sans-serif'; g.lineWidth = 8; g.strokeStyle = '#000b'; g.strokeText(t, W / 2, 190); g.fillStyle = c; g.fillText(t, W / 2, 190); };
      if (R.intro > 0) banner(R.intro > .45 ? 'READY...' : 'RUSH!', R.intro > .45 ? '#fff' : '#ffc83d');
      if (R.end) banner('K.O.', '#ff9a92');
    }
    function rushOver(R) {
      R.end = 1; R.a.act = 'down'; R.slow = .9; beep(200, .3);
      const nb = R.score > (R.best.score || 0); if (nb) { local.rush = { score: R.score, wave: R.wave }; keep(); }
      setTimeout(() => { const ov = $('dqOver'); if (!ov || fight !== R) return; ov.hidden = false;
        ov.innerHTML = '<div><h2>' + (nb ? 'New best!' : 'Great rush!') + '</h2><p style="font-weight:800;margin:6px 0 4px">Score ' + R.score + ' &middot; Wave ' + R.wave + ' &middot; Stage ' + R.stage + '</p><p style="margin:0">' + R.ko + ' knocked out &middot; best combo ' + R.a.best + ' hits' + (R.cleared ? ' &middot; ' + R.cleared + ' stage' + (R.cleared === 1 ? '' : 's') + ' cleared!' : '') + '</p>' +
          (!nb && R.best.score ? '<p style="margin:4px 0 0;opacity:.8">Your best: ' + R.best.score + ' (wave ' + R.best.wave + ')</p>' : '') +
          '<p style="margin-top:14px">' + (!R.revived && G.keys ? '<button class="dq-btn gold" id="dqRev">&#128273; Keep going</button> ' : '') + '<button class="dq-btn ' + (!R.revived && G.keys ? 'alt' : 'gold') + '" id="dqAgain">' + (!R.revived && G.keys ? 'Restart' : 'Try stage ' + R.stage + ' again') + '</button> <button class="dq-btn alt" id="dqStg">Stages</button> <button class="dq-btn alt" id="dqMap">Map</button></p></div>';
        $('dqMap').onclick = () => go('play'); $('dqStg').onclick = () => rushMenu(); $('dqAgain').onclick = () => startRush(R.stage);
        const rv = $('dqRev'); if (rv) rv.onclick = async () => { rv.disabled = true; const r = await useKey('revive'); if (!r || fight !== R) { rv.disabled = false; return; }
          const A = R.a; R.revived = 1; R.end = null; R.slow = 0; A.hp = A.max; A.act = 'idle'; A.dur = 0; A.y = 0; A.vy = 0; A.meter = 100;
          for (const e of R.en) { e.x = e.x < A.x ? Math.min(e.x, A.x - 320) : Math.max(e.x, A.x + 320); e.vx = 0; }
          R.fx.push({ x: A.x, y: FLOOR - 170, t: 1.4, txt: 'SECOND CHANCE!', c: '#ffc83d', big: 1 }); ov.hidden = true; ov.innerHTML = ''; beep(880, .15); }; }, 1200);
    }
    // 10 Dec 2026 (Tate: "when playing make it use full screen"): on phones and tablets every fight opens full screen, and it closes
    // again when you leave the fight (not between one fight and the next).
    function autoFull() { if (matchMedia('(pointer:coarse)').matches && !stage.classList.contains('dq-full')) full(true); }
    function stop() { if (stage.classList.contains('dq-full')) setTimeout(() => { if (!fight && stage.classList.contains('dq-full')) full(false); }, 0); fighting(false); if (!fight) return; cancelAnimationFrame(fight.raf); fight.ro.disconnect(); removeEventListener('keydown', fight.kd); removeEventListener('keyup', fight.ku); fight = null; }
    let AC = null;
    let quiet = 0;
    function beep(f, d) { if (quiet) return; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const os = AC.createOscillator(), g = AC.createGain(); os.type = 'square'; os.frequency.value = f; g.gain.setValueAtTime(.04, AC.currentTime); g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + d); os.connect(g); g.connect(AC.destination); os.start(); os.stop(AC.currentTime + d); } catch (e) {} }

    /* ---------- fighters ---------- */
    // 10 Dec 2026 (Tate): your own fighter on top (Customise opens the look card), the instructors as a tile grid, and a card with
    // each fighter's stats and special when tapped.
    const KINDOF = (c) => c.id === 'you' ? 'kick' : ['punch', 'kick', 'block', 'fly', 'spin', 'power', 'combo'][c.lvl];
    const tilePic = (c, k) => '<svg viewBox="0 -24 200 134">' + figSVG(c, k, .5, 100, 108 + pose(k, .5).lift * .8, .8, beltFor(c)) + '</svg>';
    const bigPic = (c, belt) => '<svg class="dq-big" viewBox="10 20 180 190">' + figSVG(c, 'idle', 0, 100, 205, 1, belt) + '</svg>';
    function sheet(html, onClick) { const d = document.createElement('div'); d.className = 'dq-pop'; d.innerHTML = '<div class="rb">' + html + '</div>'; root.querySelector('.dq').appendChild(d);
      d.onclick = (e) => { const b = e.target.closest('button'); if (e.target === d || (b && b.dataset.x)) { d.remove(); return; } if (b && onClick) onClick(b, d); }; return d; }
    function fighters() {
      const lv = lvl(), you = charOf('you'), sel = local.fighter, ins = CHARS.filter((c) => c.id !== 'you');
      stage.innerHTML = '<div class="dq-myf"><svg viewBox="10 20 180 190">' + figSVG(you, 'idle', 0, 100, 205, 1, G.belt) + '</svg><div><b>' + esc(you.name) + '</b><div class="s">' + BELTS[G.belt][0] + ' belt &middot; ' + esc(MOVENAME[MOVEBELT[you.sp] <= G.belt ? you.sp : 'kick']) + '</div>' +
          '<button class="dq-btn gold" id="dqLook">Customise</button>' + (sel !== 'you' ? '<button class="dq-btn alt" data-f="you">Fight as me</button>' : '<span class="dq-lock" style="color:var(--gold)">Fighting as you</span>') + '</div></div>' +
        '<div class="dq-sec"><h3>Instructors</h3><span class="sub" style="margin:0;font-size:13px;font-style:normal">' + ins.filter((c) => lv >= c.lvl).length + ' of ' + ins.length + ' unlocked</span></div><div class="dq-fg">' +
        ins.map((c0) => { const c = charOf(c0.id), lk = lv < c.lvl; return '<button class="dq-ft' + (sel === c.id ? ' sel' : '') + (lk ? ' lk' : '') + '" data-f="' + c.id + '">' + tilePic(c, KINDOF(c)) + (lk ? '<span class="lkb"><i>&#128274;</i>' + LEVELS[c.lvl][0] + '</span>' : '') + (sel === c.id ? '<span class="ok">&#10003;</span>' : '') +
          '<b>' + esc(c.name.replace(/^(Mister|Miss|Master|Grandmaster) /, '')) + '</b></button>'; }).join('') + '</div>' +
        '<p class="sub" style="margin-top:12px;font-size:13px">Instructors unlock as you level up (finish levels' + (o.starsLevel != null ? ' or earn AMA Stars' : '') + '). Your own fighter wears your real belt; change its uniform, headband and special in the Shop.</p>';
      $('dqLook').onclick = look;
      stage.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { if (b.dataset.f === 'you' && b.classList.contains('dq-btn')) { local.fighter = 'you'; keep(); return fighters(); } card(b.dataset.f); }; });
    }
    function card(id) {
      const c = charOf(id), lk = lvl() < c.lvl, spLk = MOVEBELT[c.sp] > G.belt, sel = local.fighter === id, bar = (cls, v) => '<div class="sb ' + cls + '">' + [1, 2, 3, 4, 5].map((i) => '<i' + (i <= Math.round(v) ? ' class="on"' : '') + '></i>').join('') + '</div>';
      sheet('<span class="dq-rib' + (lk ? '' : ' gold') + '">' + esc(c.name) + '</span><button class="dq-xc" data-x="1" aria-label="Close">&#10005;</button>' + (lk ? '<div style="filter:brightness(.25) saturate(0)">' + bigPic(c, beltFor(c)) + '</div>' : bigPic(c, beltFor(c))) +
        (c.title ? '<p style="margin:0;color:var(--gold);font-weight:800;font-size:13px">' + esc(c.title) + '</p>' : '') +
        '<div class="dq-sts"><span>Speed</span>' + bar('sp', c.spd) + '<span>Power</span>' + bar('pw', c.pow) + '<span>Defence</span>' + bar('df', c.def) + '</div>' +
        '<p style="margin:0 0 14px;font-size:14px">Special: <b>' + esc(MOVENAME[c.sp]) + '</b>' + (spLk ? ' ' + lock(BELTS[MOVEBELT[c.sp]][0] + ' belt') : '') + '<button class="dq-spw" data-spw="' + c.sp + '">&#9654; Watch</button></p>' +
        (lk ? '<button class="dq-btn alt big" disabled>&#128274; Unlocks at ' + LEVELS[c.lvl][0] + ' (' + LEVELS[c.lvl][1] + ' levels)</button>' : sel ? '<button class="dq-btn alt big" disabled>Fighting as ' + esc(c.name.split(' ').slice(-1)[0]) + '</button>' : '<button class="dq-btn gold big" data-pick="1">Fight as ' + esc(c.name.split(' ').slice(-1)[0]) + '</button>'),
        (b, d) => { if (b.dataset.spw) { spSheet(b.dataset.spw); return; } if (b.dataset.pick) { local.fighter = id; keep(); spNote(c, !spLk); d.remove(); fighters(); } });
    }
    function look() {
      const body = () => { const you = charOf('you'); return '<span class="dq-rib gold">Your fighter</span><button class="dq-xc" data-x="1" aria-label="Close">&#10005;</button>' + bigPic(you, G.belt) +
        '<div class="dq-look"><span>Skin</span>' + SKINS.map((c) => '<button class="dq-sw' + ((local.skin || SKINS[1]) === c ? ' on' : '') + '" data-skin="' + c + '" style="background:' + c + '" aria-label="Skin"></button>').join('') + '</div>' +
        '<div class="dq-look"><span>Hair</span>' + HAIRS.map((c) => '<button class="dq-sw' + ((local.hair || HAIRS[0]) === c ? ' on' : '') + '" data-hair="' + c + '" style="background:' + c + '" aria-label="Hair"></button>').join('') + '</div>' +
        '<div class="dq-look"><span>Style</span><button class="dq-opt' + (local.long ? '' : ' on') + '" data-long="0">Short hair</button><button class="dq-opt' + (local.long ? ' on' : '') + '" data-long="1">Long hair</button></div>' +
        '<p style="margin:16px 0 0"><button class="dq-btn gold big" data-x="1">Done</button></p>'; };
      const d = sheet(body(), (b, d) => { if (b.dataset.skin) local.skin = b.dataset.skin; else if (b.dataset.hair) local.hair = b.dataset.hair; else if (b.dataset.long) local.long = b.dataset.long === '1'; else return; keep(); d.firstChild.innerHTML = body(); });
      new MutationObserver((m, ob) => { if (!d.isConnected) { ob.disconnect(); if (tab === 'fighters') fighters(); } }).observe(root.querySelector('.dq'), { childList: true });
    }

    /* ---------- shop: coins only; some things are opened by real life ---------- */
    // 10 Dec 2026 (Tate): the shop as tabs and tiles. Each tile shows your own fighter wearing it (or doing the move), and the price
    // on the button.
    let shopCat = 'gi';
    // 10 Dec 2026 (Tate: "make the special people thing move and show you what each does"): each special plays on a loop on a
    // training partner: in the shop tiles, in a big card (tap a special), from a fighter's card and when choosing a key trial.
    const SPDESC = { kick: 'Zips forward with a fast snap kick.', jab: 'Five lightning-fast punches in a row.', power: 'Powers up, then lands one huge punch.', spin: 'Spins round and hits everyone near you.',
      fly: 'Leaps through the air feet first.', counter: 'Holds up a shield, then strikes back.', combo: 'A flurry of four fiery hits.', blast: 'Fires a ball of energy from your hands.',
      volley: 'Six quick energy balls, one after another.', wave: 'Charges up, then a huge beam across the dojo.', flash: 'Vanishes and appears right behind them.',
      meteor: 'Jumps high and crashes down like a meteor.', aura: 'Glows gold: every hit is stronger for a while.', orb: 'Raises a giant orb and throws it down.' };
    const demos = new Set(); let demoRaf = 0, demoN = 0;
    function demo(cv, sp, big) {
      const c = Object.assign({}, charOf('you'), { sp }), D = { L: { dummy: false }, a: mkF(c, 300, 1, G.belt, false), b: mkF({ name: 'Partner', gi: '#2b2b3a', band: '#9aa', spd: 0, pow: 0, def: 0, sp: 'kick' }, 520, -1, G.belt, true),
        clock: 0, rings: [], fx: [], sparks: [], shake: 0, wait: .4, big, cv, g: cv.getContext('2d') };
      demos.add(D);
      if (!demoRaf) { let last = performance.now(); const tick = (now) => { const dt = Math.min(.05, (now - last) / 1000); last = now; demoN++;
        for (const d of demos) { if (!d.cv.isConnected) { demos.delete(d); continue; } demoStep(d, dt); if (d.big || demoN % 2 === 0) demoDraw(d); }
        demoRaf = demos.size ? requestAnimationFrame(tick) : 0; }; demoRaf = requestAnimationFrame(tick); }
    }
    function demoStep(D, dt) {
      const A = D.a, B = D.b; D.clock += dt; D.shake = Math.max(0, D.shake - dt * 30);
      D.fx = D.fx.filter((x) => (x.t -= dt) > 0); D.sparks = D.sparks.filter((s) => (s.t -= dt) > 0);
      if (A.aura > 0) A.aura -= dt;
      if (A.y > 0 || A.vy > 0) { A.y += A.vy; A.vy -= 28 * dt; if (A.y <= 0) { A.y = 0; A.vy = 0; } }
      if (B.dur) { B.t += dt; if (B.t >= B.dur) { B.act = 'idle'; B.dur = 0; } } else B.x += (520 - B.x) * Math.min(1, dt * 2);
      if (!A.dur) { A.x += (300 - A.x) * Math.min(1, dt * 4); A.f = 1; D.wait -= dt;
        if (D.wait <= 0) { A.x = 300; A.meter = 100; A.cd = 0; quiet = 1; act(A, 'special', D); quiet = 0; D.fx = D.fx.filter((x) => !x.txt); } return; }
      A.t += dt; spMove(A, D, dt, B); const mv = A.mv, fr = A.t / A.dur;
      if (mv && fr >= mv.win[0] && fr <= mv.win[1] && D.clock - (A.dspT || -9) >= spGap(A)) { const dx = (B.x - A.x) * A.f;
        if (mv.around ? Math.abs(B.x - A.x) <= mv.reach + 40 : dx > -10 && dx <= mv.reach + 40) { A.dspT = D.clock; B.act = 'hit'; B.t = 0; B.dur = .3;
          B.x = Math.max(120, Math.min(700, B.x + (B.x > A.x ? 1 : -1) * (mv.multi ? 9 : 30))); D.sparks.push({ x: (A.x + B.x) / 2 + (B.x > A.x ? 30 : -30), y: FLOOR - 105, t: .25, c: mv.c }); D.shake = mv.multi ? 2 : 5; } }
      if (A.t >= A.dur) { A.act = 'idle'; A.dur = 0; A.t = 0; A.mv = null; D.wait = 1; }
    }
    function demoDraw(D) {
      const cv = D.cv, g = D.g, dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const X0 = D.big ? 110 : 150, vw = (D.big ? 700 : 670) - X0, vh = vw * cv.height / cv.width, k = cv.width / vw, Y0 = FLOOR + 26 - vh;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      g.setTransform(k, 0, 0, k, (-X0 + (Math.random() - .5) * D.shake) * k, -Y0 * k);
      if (D.big && BG) g.drawImage(BG, 0, 0); else { g.fillStyle = '#ffffff10'; g.beginPath(); g.ellipse(410, FLOOR + 6, 300, 16, 0, 0, 7); g.fill(); }
      for (const x of D.fx) if (x.ghost) { g.globalAlpha = Math.min(1, x.t * 3); drawFig(g, { ...D.a, x: x.x, y: x.y, f: x.f, act: x.act, t: .5, dur: 1, blocking: false }, D); g.globalAlpha = 1; }
      drawFig(g, D.b, D); drawFig(g, D.a, D); spFx(g, D.a, D);
      for (const s of D.sparks) { g.fillStyle = s.c; g.globalAlpha = Math.min(1, s.t * 4); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 8 : 20; g.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); } g.fill(); g.globalAlpha = 1; }
    }
    function spSheet(sp) {
      const lk = MOVEBELT[sp] > G.belt, n = G.keys || 0;
      const d = sheet('<span class="dq-rib gold">' + esc(MOVENAME[sp]) + '</span><button class="dq-xc" data-x="1" aria-label="Close">&#10005;</button><canvas class="dq-dm big"></canvas>' +
        '<p style="margin:12px 0 4px;font-size:16px;font-weight:700">' + esc(SPDESC[sp] || '') + '</p>' +
        '<p class="sub" style="margin:0 0 14px;font-size:13px">' + (lk ? 'Works from ' + BELTS[MOVEBELT[sp]][0].toLowerCase() + ' belt in real life.' + (n ? '' : ' A golden key lets you try it early.') : 'Your belt can use this special.') + '</p>' +
        (lk && n ? '<button class="dq-btn gold big" data-tr="1">&#128273; Try it for one fight</button><p class="sub" style="margin:8px 0 0;font-size:13px">Uses 1 golden key. You have ' + n + '.</p>' : '<button class="dq-btn gold big" data-x="1">Got it</button>'),
        async (b, d) => { if (!b.dataset.tr) return; b.disabled = true; const r = await useKey('trial', { move: sp }); if (!r) { b.disabled = false; return; } trialSp = sp; d.remove(); go('play'); toast(MOVENAME[sp] + ' is ready for your next fight!'); });
      if (BGW !== G.belt || !BG) drawBG(G.belt); demo(d.querySelector('canvas'), sp, true);
    }
    // 10 Dec 2026 (Tate: "make special is super slow"): wearing something (or making it your special) shows at once and saves in the
    // background; it goes back only if the save fails.
    function wearIt(id, redraw) {
      const was = G.wear; G.wear = Object.assign({}, G.wear, { [G.shop[id].kind]: id }); redraw();
      api('wear', { item: id }).then((r) => { if (!r || !r.ok) throw r; }).catch((r) => { G.wear = was; redraw(); toast(r && r.error || 'Not saved: no internet just now.'); });
    }
    function shop() {
      const groups = [['gi', 'Uniforms'], ['band', 'Headbands'], ['move', 'Specials'], ['dojo', 'Dojo']], k = shopCat, you = charOf('you');
      const DOJO = { lantern: '&#127982;', trophy: '&#127942;', dragon: '&#128009;' }, MVK = { kick: 'kick', jab: 'punch', power: 'power', spin: 'spin', fly: 'fly', counter: 'block', combo: 'combo', blast: 'blast', volley: 'volley', wave: 'wave', flash: 'flash', meteor: 'meteor', aura: 'aura', orb: 'orb' };
      const prev = (it) => { if (k === 'move') return '<canvas class="dq-dm" data-dm="' + it.v + '"></canvas><span class="dq-play">&#9654;</span>'; if (k === 'dojo') return '<span class="e">' + (DOJO[it.v] || '&#127873;') + '</span>';
        const c = Object.assign({}, you, k === 'gi' ? { gi: it.v } : k === 'band' ? { band: it.v } : {}), kd = k === 'move' ? MVK[it.v] || 'kick' : 'idle';
        const glow = k === 'move' && SPM[it.v] ? '<circle cx="100" cy="40" r="70" fill="' + SPM[it.v].c + '" opacity=".22"/>' : '';
        return '<svg viewBox="0 -24 200 134">' + glow + figSVG(k === 'move' && it.v === 'aura' ? { ...c, hair: '#ffe14d' } : c, kd, kd === 'wave' ? .7 : kd === 'orb' ? .3 : .5, 100, 108 + pose(kd, .5).lift * .8, .8, G.belt) + '</svg>'; };
      stage.innerHTML = '<div class="dq-cats">' + groups.map(([g, ttl]) => '<button class="dq-cat' + (g === k ? ' on' : '') + '" data-cat="' + g + '">' + ttl + '</button>').join('') + '</div><div class="dq-sg">' +
        Object.entries(G.shop).filter(([, it]) => it.kind === k).map(([id, it]) => { const has = owns(id), on = (G.wear && G.wear[k] === id) || (id === 'mv_kick' && !(G.wear && G.wear.move)), mvLk = k === 'move' && MOVEBELT[it.v] > G.belt;
          const sub = it.needs === 'vault' ? (has ? 'Chest find' : 'Golden chests only') : it.needs ? (it.needs === 'practice' ? 'Instructor-checked video' : 'Train 4 weeks in a row') : mvLk ? 'Works at ' + BELTS[MOVEBELT[it.v]][0] + ' belt' : has ? 'Yours' : '';
          const btn = on ? '<button class="dq-btn alt" disabled>' + (k === 'move' ? (mvLk ? 'From ' + BELTS[MOVEBELT[it.v]][0] : 'Your special') : 'Wearing') + '</button>'
            : has ? '<button class="dq-btn alt" data-wear="' + id + '">' + (k === 'move' ? 'Make special' : 'Use') + '</button>'
            : it.needs === 'vault' ? '<button class="dq-btn alt" data-keys="1">&#128273; Chest</button>'
            : it.needs ? '<button class="dq-btn alt" disabled>&#128274; Real life</button>'
            : '<button class="dq-btn gold" data-buy="' + id + '"' + (G.coins < it.c ? ' disabled' : '') + '><span class="dq-ci s">C</span>' + it.c + '</button>';
          return '<div class="dq-it' + (on ? ' on' : '') + '">' + (on ? '<span class="tg">' + (k === 'move' ? 'SPECIAL' : 'WEARING') + '</span>' : it.needs === 'vault' && !has ? '<span class="tg r">RARE</span>' : it.needs && !has ? '<span class="tg r">REAL LIFE</span>' : '') + '<div class="pv">' + prev(it) + '</div><b>' + esc(it.t) + '</b><span class="s">' + sub + '</span>' + btn + '</div>'; }).join('') + '</div>' +
        '<p class="sub" style="margin-top:12px;font-size:13px">Win coins by playing. The golden uniform comes when an instructor checks your practice video. Rare pieces come only from golden chests.</p>';
      stage.querySelectorAll('[data-keys]').forEach((b) => { b.onclick = keySheet; });
      stage.querySelectorAll('[data-dm]').forEach((cv) => { demo(cv, cv.dataset.dm); cv.onclick = () => spSheet(cv.dataset.dm); });
      stage.querySelectorAll('[data-cat]').forEach((b) => { b.onclick = () => { shopCat = b.dataset.cat; shop(); }; });
      stage.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = async () => { const it0 = G.shop[b.dataset.buy]; if (it0 && it0.kind === 'move' && MOVEBELT[it0.v] > G.belt && !confirm(it0.t + ' only works once you reach ' + BELTS[MOVEBELT[it0.v]][0] + ' belt in real life. Until then your special is the front snap kick. Buy it now anyway?')) return; b.disabled = true; const r = await api('shop', { item: b.dataset.buy }).catch(() => null); if (r && r.ok && !r.preview) { G.owned.push(b.dataset.buy); after(r); toast('Bought!'); } else toast(r && (r.note || r.error) || 'No internet just now.'); shop(); }; });
      stage.querySelectorAll('[data-wear]').forEach((b) => { b.onclick = () => wearIt(b.dataset.wear, () => { if (tab === 'shop') shop(); }); });
    }

    /* ---------- design studio: open to every child; the belt opens extra pieces ----------
       9 Dec 2026 (Tate: "make it way better, add the AMA logo"): six pieces (uniform front and back with your name, team banner with
       patterns, sticker badge, fighter poster with your own fighter in a belt world, belt display with a name plate, celebration routine),
       the AMA logo as a patch or emblem, Surprise me, Save picture (download or share), and saved designs open again to change. */
    const LOGO_URL = 'https://assets.cdn.filesafe.space/mJHWOMMUzCTf7U6UVESA/media/6abcae596c64b8e488a7587f.png';
    let LOGO_DATA = null; // the logo as data, for saving pictures (a picture can't carry a link to another site)
    const logoData = () => LOGO_DATA ? Promise.resolve(LOGO_DATA) : fetch(LOGO_URL, { mode: 'cors' }).then((r) => r.ok ? r.blob() : null).then((b) => b && new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(LOGO_DATA = fr.result); fr.readAsDataURL(b); })).catch(() => null);
    const COLS = [['Red', '#e8433a'], ['Blue', '#2f7de1'], ['Green', '#2fb35a'], ['Gold', '#ffc83d'], ['Purple', '#8e5cf7'], ['Black', '#1b1b1b'], ['White', '#f4f4f4'], ['Pink', '#ff5d8f', 1], ['Orange', '#ff8a1f', 2], ['Teal', '#14b8a6', 3]];
    const EMB = [['AMA logo', 'logo'], ['Community', 'community'], ['Excellence', 'excellence'], ['Growth', 'growth'], ['Leadership', 'leadership'], ['Positivity', 'positivity'], ['Star', 'star'], ['Lightning', 'bolt'], ['Flame', 'flame', 1], ['Tiger', 'tiger', 2], ['Fist', 'fist', 3], ['Dragon', 'dragon', 4], ['Mountain', 'mountain', 5]];
    const first = () => ((kid.name || '').split(' ')[0] || 'Champion').slice(0, 12);
    const clean = (t) => String(t || '').replace(/[^A-Za-z0-9 '!.-]/g, '').slice(0, 16);
    function emblem(k, x, y, r, c, logoHref) {
      const o = ' stroke="#0007" stroke-width="' + Math.max(1.5, r / 14) + '" stroke-linejoin="round"';
      if (k === 'logo' && logoHref === 'data:,') return '<circle cx="' + x + '" cy="' + y + '" r="' + r * 1.02 + '" fill="#fff"' + o + '/><text x="' + x + '" y="' + (y + r * .2) + '" text-anchor="middle" font-family="Arial Black,sans-serif" font-weight="900" font-size="' + r * .62 + '" fill="#e8433a">AMA</text>'; // a saved picture when the logo can't be fetched
      if (k === 'logo') return '<circle cx="' + x + '" cy="' + y + '" r="' + r * 1.02 + '" fill="#fff"' + o + '/><image href="' + (logoHref || LOGO_URL) + '" x="' + (x - r * .86) + '" y="' + (y - r * .86) + '" width="' + r * 1.72 + '" height="' + r * 1.72 + '" preserveAspectRatio="xMidYMid meet"/>';
      // AMA's five values, drawn like the icons on AMA's website
      if (k === 'community') return [[-.48, .12, .26], [.48, .12, .26], [0, -.05, .34]].map(([dx, dy, rr]) => '<circle cx="' + (x + dx * r) + '" cy="' + (y + (dy - .38) * r) + '" r="' + rr * r * .62 + '" fill="' + c + '"' + o + '/><path d="M' + (x + (dx - rr * 1.25) * r) + ' ' + (y + (dy + .62) * r) + 'Q' + (x + dx * r) + ' ' + (y + (dy - .18) * r) + ' ' + (x + (dx + rr * 1.25) * r) + ' ' + (y + (dy + .62) * r) + 'Z" fill="' + c + '"' + o + '/>').join('');
      if (k === 'excellence') return emblem('star', x, y + r * .08, r * .78, c) + [[-.72, -.62, .2], [.7, -.5, .16], [.62, .7, .14]].map(([dx, dy, rr]) => '<path d="M' + (x + dx * r) + ' ' + (y + (dy - rr) * r) + 'Q' + (x + dx * r) + ' ' + (y + dy * r) + ' ' + (x + (dx + rr) * r) + ' ' + (y + dy * r) + 'Q' + (x + dx * r) + ' ' + (y + dy * r) + ' ' + (x + dx * r) + ' ' + (y + (dy + rr) * r) + 'Q' + (x + dx * r) + ' ' + (y + dy * r) + ' ' + (x + (dx - rr) * r) + ' ' + (y + dy * r) + 'Q' + (x + dx * r) + ' ' + (y + dy * r) + ' ' + (x + dx * r) + ' ' + (y + (dy - rr) * r) + 'Z" fill="' + c + '"/>').join('');
      if (k === 'growth') return [0, 1, 2, 3].map((n) => { const hh = (.35 + n * .3) * r; return '<rect x="' + (x + (-.85 + n * .45) * r) + '" y="' + (y + .9 * r - hh) + '" width="' + r * .32 + '" height="' + hh + '" rx="' + r * .05 + '" fill="' + c + '"' + o + '/>'; }).join('') + '<path d="M' + (x - .9 * r) + ' ' + (y - .05 * r) + 'Q' + (x - .1 * r) + ' ' + (y - .2 * r) + ' ' + (x + .75 * r) + ' ' + (y - .8 * r) + '" fill="none" stroke="' + c + '" stroke-width="' + r * .12 + '" stroke-linecap="round"/><path d="M' + (x + .45 * r) + ' ' + (y - .88 * r) + 'L' + (x + .9 * r) + ' ' + (y - .92 * r) + 'L' + (x + .72 * r) + ' ' + (y - .5 * r) + 'Z" fill="' + c + '"/>';
      if (k === 'leadership') return '<path d="M' + (x - .9 * r) + ' ' + (y + .9 * r) + 'H' + (x - .3 * r) + 'V' + (y + .55 * r) + 'H' + (x + .2 * r) + 'V' + (y + .2 * r) + 'H' + (x + .9 * r) + 'V' + (y + .9 * r) + 'Z" fill="' + c + '"' + o + '/><circle cx="' + (x - .12 * r) + '" cy="' + (y - .52 * r) + '" r="' + r * .16 + '" fill="' + c + '"/><path d="M' + (x - .12 * r) + ' ' + (y - .32 * r) + 'L' + (x - .2 * r) + ' ' + (y + .05 * r) + 'L' + (x - .42 * r) + ' ' + (y + .52 * r) + 'M' + (x - .2 * r) + ' ' + (y + .05 * r) + 'L' + (x + .12 * r) + ' ' + (y + .18 * r) + 'M' + (x - .14 * r) + ' ' + (y - .22 * r) + 'L' + (x + .3 * r) + ' ' + (y - .5 * r) + '" stroke="' + c + '" stroke-width="' + r * .14 + '" stroke-linecap="round" fill="none"/><path d="M' + (x + .3 * r) + ' ' + (y - .2 * r) + 'V' + (y - r) + '" stroke="' + c + '" stroke-width="' + r * .06 + '"/><path d="M' + (x + .3 * r) + ' ' + (y - r) + 'Q' + (x + .55 * r) + ' ' + (y - 1.05 * r) + ' ' + (x + .78 * r) + ' ' + (y - .88 * r) + 'Q' + (x + .55 * r) + ' ' + (y - .72 * r) + ' ' + (x + .3 * r) + ' ' + (y - .7 * r) + 'Z" fill="' + c + '"/>';
      if (k === 'positivity') return '<path d="M' + (x - .55 * r) + ' ' + (y - .05 * r) + 'H' + (x - .15 * r) + 'Q' + (x + .05 * r) + ' ' + (y - .35 * r) + ' ' + (x + .02 * r) + ' ' + (y - .75 * r) + 'Q' + (x + .3 * r) + ' ' + (y - .8 * r) + ' ' + (x + .3 * r) + ' ' + (y - .4 * r) + 'L' + (x + .25 * r) + ' ' + (y - .12 * r) + 'H' + (x + .7 * r) + 'Q' + (x + .9 * r) + ' ' + (y - .1 * r) + ' ' + (x + .82 * r) + ' ' + (y + .12 * r) + 'Q' + (x + .9 * r) + ' ' + (y + .28 * r) + ' ' + (x + .76 * r) + ' ' + (y + .38 * r) + 'Q' + (x + .84 * r) + ' ' + (y + .55 * r) + ' ' + (x + .66 * r) + ' ' + (y + .62 * r) + 'Q' + (x + .72 * r) + ' ' + (y + .82 * r) + ' ' + (x + .5 * r) + ' ' + (y + .82 * r) + 'H' + (x - .15 * r) + 'Z" fill="' + c + '"' + o + '/><rect x="' + (x - .85 * r) + '" y="' + (y - .1 * r) + '" width="' + r * .32 + '" height="' + r * .98 + '" rx="' + r * .06 + '" fill="' + c + '"' + o + '/>' + [-.5, 0, .5].map((a) => '<path d="M' + (x + Math.sin(a) * .85 * r + .1 * r) + ' ' + (y - Math.cos(a) * .85 * r - .1 * r) + 'L' + (x + Math.sin(a) * 1.05 * r + .1 * r) + ' ' + (y - Math.cos(a) * 1.05 * r - .1 * r) + '" stroke="' + c + '" stroke-width="' + r * .08 + '" stroke-linecap="round"/>').join('');
      if (k === 'bolt') return '<path d="M' + (x + r * .25) + ' ' + (y - r) + 'L' + (x - r * .6) + ' ' + (y + r * .12) + 'H' + (x - r * .02) + 'L' + (x - r * .25) + ' ' + (y + r) + 'L' + (x + r * .62) + ' ' + (y - r * .14) + 'H' + (x + r * .04) + 'Z" fill="' + c + '"' + o + '/>';
      if (k === 'flame') return '<path d="M' + x + ' ' + (y + r) + 'C' + (x - r * .9) + ' ' + (y + r) + ' ' + (x - r * .9) + ' ' + y + ' ' + (x - r * .35) + ' ' + (y - r * .45) + 'C' + (x - r * .3) + ' ' + (y - r * .05) + ' ' + (x - r * .1) + ' ' + (y + r * .05) + ' ' + x + ' ' + (y - r) + 'C' + (x + r * .5) + ' ' + (y - r * .5) + ' ' + (x + r * .95) + ' ' + y + ' ' + (x + r * .6) + ' ' + (y + r * .6) + 'C' + (x + r * .45) + ' ' + (y + r * .9) + ' ' + (x + r * .2) + ' ' + (y + r) + ' ' + x + ' ' + (y + r) + 'Z" fill="' + c + '"' + o + '/><path d="M' + x + ' ' + (y + r * .85) + 'C' + (x - r * .4) + ' ' + (y + r * .8) + ' ' + (x - r * .35) + ' ' + (y + r * .3) + ' ' + x + ' ' + (y - r * .05) + 'C' + (x + r * .35) + ' ' + (y + r * .3) + ' ' + (x + r * .4) + ' ' + (y + r * .8) + ' ' + x + ' ' + (y + r * .85) + 'Z" fill="#ffe08a"/>';
      if (k === 'tiger') return '<path d="M' + (x - r * .8) + ' ' + (y - r * .55) + 'L' + (x - r * .55) + ' ' + (y - r) + 'L' + (x - r * .25) + ' ' + (y - r * .7) + 'Z M' + (x + r * .8) + ' ' + (y - r * .55) + 'L' + (x + r * .55) + ' ' + (y - r) + 'L' + (x + r * .25) + ' ' + (y - r * .7) + 'Z" fill="' + c + '"' + o + '/><ellipse cx="' + x + '" cy="' + (y + r * .05) + '" rx="' + r * .88 + '" ry="' + r * .8 + '" fill="' + c + '"' + o + '/>' +
        '<path d="M' + x + ' ' + (y - r * .75) + 'v' + r * .3 + 'M' + (x - r * .3) + ' ' + (y - r * .7) + 'l' + r * .08 + ' ' + r * .28 + 'M' + (x + r * .3) + ' ' + (y - r * .7) + 'l-' + r * .08 + ' ' + r * .28 + 'M' + (x - r * .88) + ' ' + y + 'h' + r * .3 + 'M' + (x + r * .88) + ' ' + y + 'h-' + r * .3 + 'M' + (x - r * .85) + ' ' + (y + r * .25) + 'h' + r * .25 + 'M' + (x + r * .85) + ' ' + (y + r * .25) + 'h-' + r * .25 + '" stroke="#1b1b1b" stroke-width="' + r * .09 + '" stroke-linecap="round"/>' +
        '<ellipse cx="' + (x - r * .33) + '" cy="' + (y - r * .1) + '" rx="' + r * .12 + '" ry="' + r * .14 + '" fill="#1b1b1b"/><ellipse cx="' + (x + r * .33) + '" cy="' + (y - r * .1) + '" rx="' + r * .12 + '" ry="' + r * .14 + '" fill="#1b1b1b"/><ellipse cx="' + x + '" cy="' + (y + r * .38) + '" rx="' + r * .42 + '" ry="' + r * .3 + '" fill="#fff"/><path d="M' + (x - r * .12) + ' ' + (y + r * .2) + 'h' + r * .24 + 'l-' + r * .12 + ' ' + r * .14 + 'Z" fill="#1b1b1b"/>';
      if (k === 'fist') return '<rect x="' + (x - r * .7) + '" y="' + (y - r * .55) + '" width="' + r * 1.4 + '" height="' + r * 1.1 + '" rx="' + r * .3 + '" fill="' + c + '"' + o + '/>' + [0, 1, 2, 3].map((n) => '<path d="M' + (x - r * .7 + r * .35 * (n + .5)) + ' ' + (y - r * .55) + 'v' + r * .35 + '" stroke="#0006" stroke-width="' + r * .06 + '"/>').join('') + '<path d="M' + (x - r * .7) + ' ' + (y + r * .05) + 'q' + r * .45 + ' ' + r * .25 + ' ' + r * .7 + ' ' + 0 + '" stroke="#0006" stroke-width="' + r * .07 + '" fill="none"/><rect x="' + (x - r * .5) + '" y="' + (y + r * .5) + '" width="' + r + '" height="' + r * .45 + '" rx="' + r * .1 + '" fill="' + c + '"' + o + '/>';
      if (k === 'dragon') return '<path d="M' + (x - r) + ' ' + (y + r * .55) + 'Q' + (x - r * .5) + ' ' + (y - r * 1.1) + ' ' + (x + r * .35) + ' ' + (y - r * .55) + 'L' + (x + r * .55) + ' ' + (y - r) + 'L' + (x + r * .62) + ' ' + (y - r * .45) + 'L' + (x + r) + ' ' + (y - r * .25) + 'L' + (x + r * .7) + ' ' + (y + r * .05) + 'Q' + (x + r * .1) + ' ' + (y - r * .05) + ' ' + (x - r * .2) + ' ' + (y + r * .3) + 'Q' + (x + r * .3) + ' ' + (y + r * .5) + ' ' + (x + r * .1) + ' ' + (y + r * .95) + 'Q' + (x - r * .5) + ' ' + (y + r * .6) + ' ' + (x - r) + ' ' + (y + r * .55) + 'Z" fill="' + c + '"' + o + '/><circle cx="' + (x + r * .5) + '" cy="' + (y - r * .42) + '" r="' + r * .08 + '" fill="#fff"/><path d="M' + (x - r * .55) + ' ' + (y - r * .1) + 'l-' + r * .2 + '-' + r * .25 + 'M' + (x - r * .2) + ' ' + (y - r * .4) + 'l-' + r * .1 + '-' + r * .3 + 'M' + (x + r * .1) + ' ' + (y - r * .55) + 'l' + 0 + '-' + r * .28 + '" stroke="' + c + '" stroke-width="' + r * .12 + '" stroke-linecap="round"/>';
      if (k === 'mountain') return '<path d="M' + (x - r) + ' ' + (y + r * .7) + 'L' + (x - r * .2) + ' ' + (y - r * .8) + 'L' + (x + r * .25) + ' ' + (y - r * .05) + 'L' + (x + r * .45) + ' ' + (y - r * .35) + 'L' + (x + r) + ' ' + (y + r * .7) + 'Z" fill="' + c + '"' + o + '/><path d="M' + (x - r * .2) + ' ' + (y - r * .8) + 'L' + (x - r * .45) + ' ' + (y - r * .33) + 'L' + (x - r * .25) + ' ' + (y - r * .4) + 'L' + (x - r * .1) + ' ' + (y - r * .3) + 'L' + (x + .02 * r) + ' ' + (y - r * .45) + 'Z" fill="#fff"/><circle cx="' + (x + r * .6) + '" cy="' + (y - r * .6) + '" r="' + r * .18 + '" fill="#ffd21f"/>';
      const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; pts.push((x + Math.cos(a) * rr).toFixed(1) + ',' + (y + Math.sin(a) * rr).toFixed(1)); }
      return '<polygon points="' + pts.join(' ') + '" fill="' + c + '"' + o + '/>';
    }
    const beltSVG = (x, y, w, col, h) => { h = h || 14; return '<rect x="' + (x - w / 2) + '" y="' + (y - h / 2) + '" width="' + w + '" height="' + h + '" rx="2" fill="' + col + '" stroke="#0007" stroke-width="2"/><path d="M' + (x - 2) + ' ' + (y + h / 2 - 2) + 'l-' + h * .5 + ' ' + h * 2.3 + 'M' + (x + 2) + ' ' + (y + h / 2 - 2) + 'l' + h * .6 + ' ' + h * 2.1 + '" stroke="#0007" stroke-width="' + (h * .8 + 2) + '" stroke-linecap="round"/><path d="M' + (x - 2) + ' ' + (y + h / 2 - 2) + 'l-' + h * .5 + ' ' + h * 2.3 + 'M' + (x + 2) + ' ' + (y + h / 2 - 2) + 'l' + h * .6 + ' ' + h * 2.1 + '" stroke="' + col + '" stroke-width="' + h * .8 + '" stroke-linecap="round"/><rect x="' + (x - h * .55) + '" y="' + (y - h * .65) + '" width="' + h * 1.1 + '" height="' + h * 1.3 + '" rx="3" fill="' + col + '" stroke="#0007" stroke-width="2"/>'; };
    const darker = (c) => shade(c, parseInt(c.slice(1, 3), 16) < 60 ? .3 : -.25);
    function dobok(x, back, L) { // one uniform, front or back, in a 300x300 space
      const gi = x.gi, tr = x.trim === 'none' ? darker(gi) : x.trim, bc = BELTS[G.belt][1], O = ' stroke="#0b0b1e" stroke-width="3.5" stroke-linejoin="round"';
      let h = '<path d="M150 300 L110 300 L106 196 L194 196 L190 300 Z" fill="' + gi + '"' + O + '/><path d="M150 202 L150 296" stroke="#0003" stroke-width="3"/>'; // pants
      h = '<path d="M106 196 L100 292 L144 292 L150 214 L156 292 L200 292 L194 196 Z" fill="' + gi + '"' + O + '/><path d="M106 196 L100 292 L144 292 L150 214 L156 292 L200 292 L194 196 Z" fill="#0000000c"/>';
      h += '<path d="M150 40 L112 50 L62 70 L36 150 L64 162 L84 112 L92 202 L208 202 L216 112 L236 162 L264 150 L238 70 L188 50 Z" fill="' + gi + '"' + O + '/>'; // top with sleeves
      h += '<path d="M150 40 L112 50 L62 70 L36 150 L64 162 L84 112 L92 202 L150 202 Z" fill="#00000010"/>';
      if (+x.stripes) for (let k = 0; k < +x.stripes; k++) { const yy = 132 + k * 9; h += '<path d="M' + (40 + k * 2.6) + ' ' + (yy - 4) + ' L' + (65 + k * 2.6) + ' ' + (yy + 7) + 'M' + (260 - k * 2.6) + ' ' + (yy - 4) + ' L' + (235 - k * 2.6) + ' ' + (yy + 7) + '" stroke="' + tr + '" stroke-width="5"/>'; }
      if (!back) { h += '<path d="M118 48 L150 118 L182 48" fill="none" stroke="' + tr + '" stroke-width="11" stroke-linejoin="round"/><path d="M126 46 L150 98 L174 46 Z" fill="#00000018"/>';
        h += emblem(x.patch, 196, 92, 17, x.trim !== 'none' ? x.trim : '#e8433a', L);
        h += '<text x="104" y="96" font-family="Lilita One,Arial Black,sans-serif" font-size="13" fill="' + tr + '" text-anchor="middle">AMA</text>'; }
      else { h += '<path d="M118 48 Q150 60 182 48" fill="none" stroke="' + tr + '" stroke-width="9"/>';
        h += '<text x="150" y="88" font-family="Lilita One,Arial Black,sans-serif" font-size="' + (clean(x.name).length > 9 ? 19 : 25) + '" fill="' + tr + '" text-anchor="middle" letter-spacing="1">' + esc(clean(x.name).toUpperCase()) + '</text>' + emblem(x.patch, 150, 140, 32, x.trim !== 'none' ? x.trim : '#e8433a', L); }
      h += beltSVG(150, 197, 122, bc, 13);
      return h;
    }
    const pattern = (k, c2, sh) => k === 'stripes' ? [0, 1, 2, 3, 4, 5].map((n) => '<rect x="0" y="' + (40 + n * 42) + '" width="300" height="16" fill="' + c2 + '" opacity=".55"/>').join('') : k === 'diagonal' ? '<path d="M0 300 L300 0 L300 90 L90 300 Z" fill="' + c2 + '" opacity=".55"/>' : k === 'chevron' ? '<path d="M30 120 L150 200 L270 120 L270 160 L150 240 L30 160 Z" fill="' + c2 + '" opacity=".55"/>' : k === 'rays' ? Array.from({ length: 12 }, (_, n) => { const a = n * Math.PI / 6, b = a + Math.PI / 14; return '<path d="M150 135 L' + (150 + Math.cos(a) * 300) + ' ' + (135 + Math.sin(a) * 300) + ' L' + (150 + Math.cos(b) * 300) + ' ' + (135 + Math.sin(b) * 300) + ' Z" fill="' + c2 + '" opacity=".35"/>'; }).join('') : '';
    const POSES = [['Bow', 'bow'], ['Punch', 'punch'], ['Cheer', 'cheer'], ['Salute', 'salute'], ['Kick', 'kick', 1], ['Jump', 'jump', 2], ['Spin kick', 'spin', 3], ['Flying kick', 'fly', 4]];
    const bgURL = {}; const worldPic = (w) => { if (!bgURL[w]) { const keep0 = BG, kw = BGW; drawBG(w); bgURL[w] = BG.toDataURL('image/jpeg', .82); BG = keep0; BGW = kw; FXP = null; } return bgURL[w]; };
    const D = {
      uniform: { n: 'My uniform', o: [['gi', 'Uniform', [['White', '#ffffff'], ['Black', '#1b1b1b'], ['Blue', '#2f7de1', 2], ['Red', '#d8302a', 3]]], ['trim', 'Trim', [['None', 'none'], ['Black', '#151515'], ['Red', '#e8433a'], ['Gold', '#ffc83d', 3], ['Silver', '#cfd6e6', 5]]], ['patch', 'Patch', EMB], ['stripes', 'Sleeve stripes', [['None', '0'], ['One', '1'], ['Two', '2', 2], ['Three', '3', 4]]], ['name', 'Name on the back', 'text']],
        def: () => ({ gi: '#ffffff', trim: '#151515', patch: 'logo', stripes: '0', name: first() }),
        d: (x, L) => '<defs><radialGradient id="dqSp1" cx="50%" cy="40%" r="70%"><stop offset="0" stop-color="#3a3a86"/><stop offset="1" stop-color="#16163a"/></radialGradient></defs><rect width="300" height="300" fill="url(#dqSp1)"/>' +
          '<g transform="translate(-2 30) scale(.52)">' + dobok(x, false, L) + '</g><g transform="translate(146 30) scale(.52)">' + dobok(x, true, L) + '</g>' +
          '<text x="76" y="200" text-anchor="middle" font-family="Nunito,Arial,sans-serif" font-size="11" fill="#b9b5dd">Front</text><text x="224" y="200" text-anchor="middle" font-family="Nunito,Arial,sans-serif" font-size="11" fill="#b9b5dd">Back</text>' +
          '<text x="150" y="262" text-anchor="middle" font-family="Lilita One,Arial Black,sans-serif" font-size="22" fill="#fff">' + esc(clean(x.name) || 'My') + '’s uniform</text><text x="150" y="282" text-anchor="middle" font-family="Nunito,Arial,sans-serif" font-size="12" fill="#ffc83d">' + BELTS[G.belt][0] + ' belt</text>' },
      banner: { n: 'Team banner', o: [['shape', 'Shape', [['Flag', 'flag'], ['Pennant', 'pennant'], ['Round', 'round', 1], ['Shield', 'shield', 2]]], ['pat', 'Pattern', [['Plain', 'plain'], ['Stripes', 'stripes'], ['Diagonal', 'diagonal'], ['Chevron', 'chevron', 1], ['Rays', 'rays', 3]]], ['c1', 'Main colour', COLS], ['c2', 'Second colour', COLS], ['em', 'Emblem', EMB], ['team', 'Team name', 'text']],
        def: () => ({ shape: 'flag', pat: 'plain', c1: '#e8433a', c2: '#ffc83d', em: 'logo', team: 'Dragons' }),
        d: (x, L) => { const sh = x.shape === 'pennant' ? 'M40 50H260L150 280Z' : x.shape === 'shield' ? 'M60 40H240V150Q240 232 150 274Q60 232 60 150Z' : x.shape === 'round' ? 'M150 30A120 120 0 1 1 149.9 30Z' : 'M40 50H260V236H40Z', pen = x.shape === 'pennant';
          return '<defs><clipPath id="dqClip"><path d="' + sh + '"/></clipPath></defs><rect width="300" height="300" fill="#1a1a40"/>' + (x.shape === 'flag' ? '<rect x="30" y="34" width="8" height="262" rx="3" fill="#c9a76a"/><circle cx="34" cy="32" r="7" fill="#ffc83d"/>' : '') +
            '<path d="' + sh + '" fill="' + x.c1 + '"/><g clip-path="url(#dqClip)">' + pattern(x.pat, x.c2) + '</g><path d="' + sh + '" fill="none" stroke="' + x.c2 + '" stroke-width="10"/><path d="' + sh + '" fill="none" stroke="#0006" stroke-width="2"/>' +
            emblem(x.em, 150, pen ? 120 : 128, pen ? 34 : 44, x.c2, L) + '<text x="150" y="' + (pen ? 196 : 222) + '" text-anchor="middle" font-family="Lilita One,Arial Black,sans-serif" font-size="' + (pen ? 18 : 26) + '" fill="#fff" stroke="#0008" stroke-width="4" paint-order="stroke">' + esc(clean(x.team) || 'Team') + '</text>'; } },
      badge: { n: 'Sticker badge', o: [['ring', 'Ring colour', COLS], ['mid', 'Middle colour', COLS], ['icon', 'Middle', [...EMB, ['My belt', 'belt']]], ['edge', 'Edge', [['Smooth', 'smooth'], ['Burst', 'burst', 1], ['Scallop', 'scallop', 2]]], ['words', 'Words round the edge', [['My name', 'name'], ['Never give up', 'Never give up'], ['Focus', 'Focus and courage'], ['AMA champion', 'AMA champion'], ['Respect', 'Respect always'], ['Community', 'Community'], ['Excellence', 'Excellence'], ['Growth', 'Growth'], ['Leadership', 'Leadership'], ['Positivity', 'Positivity']]]],
        def: () => ({ ring: '#1b1b1b', mid: '#ffc83d', icon: 'logo', edge: 'burst', words: 'name' }),
        d: (x, L) => { const words = x.words === 'name' ? first() + ' · AMA' : x.words, edge = x.edge === 'burst' ? (() => { const pts = []; for (let k = 0; k < 40; k++) { const a = k * Math.PI / 20, r = k % 2 ? 128 : 140; pts.push((150 + Math.cos(a) * r).toFixed(1) + ',' + (150 + Math.sin(a) * r).toFixed(1)); } return '<polygon points="' + pts.join(' ') + '" fill="' + x.ring + '" stroke="#0007" stroke-width="3"/>'; })()
            : x.edge === 'scallop' ? Array.from({ length: 18 }, (_, k) => { const a = k * Math.PI / 9; return '<circle cx="' + (150 + Math.cos(a) * 124) + '" cy="' + (150 + Math.sin(a) * 124) + '" r="20" fill="' + x.ring + '"/>'; }).join('') + '<circle cx="150" cy="150" r="126" fill="' + x.ring + '"/>' : '<circle cx="150" cy="150" r="138" fill="' + x.ring + '" stroke="#0007" stroke-width="3"/>';
          const ic = x.icon === 'belt' ? beltSVG(150, 140, 120, BELTS[G.belt][1], 18) : emblem(x.icon, 150, 150, 58, x.ring === x.mid ? '#fff' : x.ring, L);
          return '<rect width="300" height="300" fill="#1a1a40"/>' + edge + '<circle cx="150" cy="150" r="104" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/><circle cx="150" cy="150" r="82" fill="' + x.mid + '" stroke="#fff" stroke-width="5"/>' + ic +
            '<defs><path id="dqArc" d="M58 150 A92 92 0 1 1 242 150"/><path id="dqArc2" d="M62 158 A88 88 0 0 0 238 158"/></defs><text font-family="Lilita One,Arial Black,sans-serif" font-size="22" fill="#fff" letter-spacing="2"><textPath href="#dqArc" startOffset="50%" text-anchor="middle">' + esc(words.toUpperCase()) + '</textPath></text>' +
            '<text font-family="Lilita One,Arial Black,sans-serif" font-size="15" fill="#ffc83d" letter-spacing="3"><textPath href="#dqArc2" startOffset="50%" text-anchor="middle">' + BELTS[G.belt][0].toUpperCase() + ' BELT</textPath></text>'; } },
      poster: { n: 'Fighter poster', o: [['w', 'Dojo', BELTS.map((b, k) => [b[0] + ' world', String(k), k])], ['pose', 'Pose', POSES], ['title', 'Big words', [['My name', 'name'], ['Never give up', 'Never give up!'], ['Kiai!', 'Kiai!'], ['Focus', 'Full focus'], ['Courage', 'Courage'], ['Champion', 'Champion'], ['Excellence', 'Excellence'], ['Leadership', 'Leadership'], ['Positivity', 'Positivity']]], ['frame', 'Frame', [['None', 'none'], ['Gold', 'gold'], ['Comic', 'comic', 2]]]],
        def: () => ({ w: String(G.belt), pose: 'kick', title: 'name', frame: 'gold' }),
        d: (x) => { const w = Math.min(+x.w || 0, G.belt), t = x.title === 'name' ? first() : x.title, me = charOf(local.fighter);
          return '<defs><clipPath id="dqPc"><rect x="0" y="0" width="300" height="300"/></clipPath></defs><g clip-path="url(#dqPc)"><image href="' + worldPic(w) + '" x="-150" y="20" width="600" height="300" preserveAspectRatio="none"/><rect width="300" height="300" fill="#0000" /></g>' +
            '<rect width="300" height="70" fill="url(#dqPg)"/><defs><linearGradient id="dqPg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000a"/><stop offset="1" stop-color="#0000"/></linearGradient></defs>' +
            figSVG(me, x.pose, .55, 150, 286, 1.6, beltFor(me)) +
            '<text x="150" y="56" text-anchor="middle" font-family="Lilita One,Arial Black,sans-serif" font-size="' + (t.length > 11 ? 30 : 40) + '" fill="#ffc83d" stroke="#0b0b1e" stroke-width="7" paint-order="stroke">' + esc(t.toUpperCase()) + '</text>' +
            (x.frame === 'gold' ? '<rect x="5" y="5" width="290" height="290" rx="8" fill="none" stroke="#ffc83d" stroke-width="10"/><rect x="12" y="12" width="276" height="276" rx="5" fill="none" stroke="#fff6" stroke-width="2"/>' : x.frame === 'comic' ? '<rect x="4" y="4" width="292" height="292" fill="none" stroke="#0b0b1e" stroke-width="8"/><path d="M226 92 l18 -24 l6 20 l22 -10 l-12 20 l22 8 l-24 6 l6 22 l-20 -14 l-12 18 z" fill="#fff" stroke="#0b0b1e" stroke-width="3"/><text x="252" y="104" text-anchor="middle" font-family="Lilita One,Arial Black,sans-serif" font-size="13" fill="#e8433a">POW!</text>' : '') +
            '<text x="150" y="292" text-anchor="middle" font-family="Nunito,Arial,sans-serif" font-size="10" fill="#fff" opacity=".8">AMA · since 1982 · ' + BELTS[G.belt][0] + ' belt</text>'; } },
      rack: { n: 'Belt display', o: [['wood', 'Wood', [['Oak', '#b8763e'], ['Dark', '#5a3418'], ['White', '#e9e4da'], ['Black', '#222', 3]]], ['frame', 'Frame', [['Plain', 'plain'], ['Gold edge', 'gold', 2]]], ['top', 'Top', [['AMA logo', 'logo'], ['Star', 'star'], ['Dragon', 'dragon', 4]]]],
        def: () => ({ wood: '#5a3418', frame: 'gold', top: 'logo' }),
        d: (x, L) => { const light = x.wood === '#e9e4da', ink = light ? '#3a2a1a' : '#fff';
          return '<rect width="300" height="300" fill="#2a2a5c"/><rect x="34" y="18" width="232" height="264" rx="10" fill="' + x.wood + '" stroke="' + (x.frame === 'gold' ? '#ffc83d' : '#0005') + '" stroke-width="' + (x.frame === 'gold' ? 8 : 3) + '"/>' +
            Array.from({ length: 8 }, (_, k) => '<path d="M' + (44 + k * 30) + ' 24 q6 120 -4 252" stroke="#0000001a" fill="none"/>').join('') + emblem(x.top, 150, 52, 22, '#ffc83d', L) +
            BELTS.map((b, k) => { const y = 86 + k * 19, h = k <= G.belt; return h ? '<rect x="75" y="' + (y - 4.5) + '" width="150" height="9" rx="2" fill="' + b[1] + '" stroke="#0007" stroke-width="1.5"/><rect x="' + (k % 2 ? 176 : 112) + '" y="' + (y - 6) + '" width="12" height="12" rx="2" fill="' + b[1] + '" stroke="#0007" stroke-width="1.5"/>' + (k === G.belt ? emblem('star', 240, y, 7, '#ffc83d') : '') : '<rect x="75" y="' + (y - 4.5) + '" width="150" height="9" rx="3" fill="none" stroke="' + (light ? '#0003' : '#fff5') + '" stroke-dasharray="4 4"/>'; }).join('') +
            '<rect x="90" y="252" width="120" height="22" rx="4" fill="#ffc83d" stroke="#0006"/><text x="150" y="268" text-anchor="middle" font-family="Lilita One,Arial Black,sans-serif" font-size="13" fill="#3a2a00">' + esc(first().toUpperCase()) + ' · ' + (G.belt + 1) + ' of ' + BELTS.length + '</text>'; } },
      routine: { n: 'Celebration routine', o: [1, 2, 3, 4].map((n) => ['p' + n, 'Move ' + n, POSES]),
        def: () => ({ p1: 'bow', p2: 'punch', p3: 'cheer', p4: 'salute' }),
        d: (x) => '<defs><linearGradient id="dqRg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2a6a"/><stop offset="1" stop-color="#16163a"/></linearGradient></defs><rect width="300" height="300" fill="url(#dqRg)"/><path d="M0 232 H300 V300 H0 Z" fill="#2f63c9"/><path d="M0 232 H300" stroke="#c8352f" stroke-width="8"/>' +
          '<text x="150" y="44" text-anchor="middle" font-family="Lilita One,Arial Black,sans-serif" font-size="22" fill="#ffc83d">My celebration</text>' +
          [x.p1, x.p2, x.p3, x.p4].map((p, i) => figSVG(charOf(local.fighter), p, .5, 42 + i * 72, 232, .78, beltFor(charOf(local.fighter))) + '<circle cx="' + (42 + i * 72) + '" cy="262" r="11" fill="#ffc83d"/><text x="' + (42 + i * 72) + '" y="267" text-anchor="middle" fill="#2a1d00" font-family="Lilita One,Arial Black,sans-serif" font-size="14">' + (i + 1) + '</text>').join('') } };
    const optsOf = (t, o) => ({ ...D[t].def(), ...(o || {}) });
    let UID = 0; const draw = (t, x, L) => { const n = ++UID; return D[t].d(x, L).replace(/(id="|#)(dq(?:Sp1|Clip|Arc2|Arc|Pc|Pg|Rg))/g, '$1$2_' + n); };
    function studio() {
      const T = D[dType]; dOpt = optsOf(dType, dOpt);
      const ok = (c) => (c[2] || 0) <= G.belt;
      stage.innerHTML = '<h2>Design studio</h2><p class="sub">Make your own AMA gear. Your belt opens extra pieces. Designs are kept on this phone or tablet.</p><div class="dq-dtabs">' + Object.entries(D).map(([k, d]) => '<button class="dq-dt' + (k === dType ? ' on' : '') + '" data-dt="' + k + '"><svg viewBox="0 0 300 300">' + d.d(d.def()) + '</svg><span>' + d.n + '</span></button>').join('') + '</div>' +
        '<div class="dq-studio"><div class="dq-canvas"><svg viewBox="0 0 300 300" id="dqSvg" xmlns="http://www.w3.org/2000/svg">' + draw(dType, dOpt) + '</svg><div class="dq-acts2"><button class="dq-btn alt" id="dqRnd">Surprise me</button><button class="dq-btn alt" id="dqPic">Save picture</button><button class="dq-btn gold" id="dqSave">Save design</button></div></div><div class="dq-card dq-opts">' +
        T.o.map(([k, l, ch]) => '<label class="l">' + l + '</label>' + (ch === 'text' ? '<input type="text" id="dqTxt" data-k="' + k + '" maxlength="16" value="' + esc(dOpt[k]) + '">' : '<div class="dq-row">' + ch.map((c) => { const lk = !ok(c), col = /^#/.test(c[1]), em = EMB.some((e) => e[1] === c[1]) && c[1] !== 'logo';
          return '<button class="' + (col ? 'dq-c' : 'dq-opt') + (String(dOpt[k]) === String(c[1]) ? ' on' : '') + '" data-o="' + k + '" data-v="' + esc(c[1]) + '"' + (lk ? ' disabled title="' + BELTS[c[2]][0] + ' belt"' : '') + (col ? ' style="background:' + c[1] + '" aria-label="' + esc(c[0]) + '">' : '>' + (em ? '<svg viewBox="0 0 40 40" width="20" height="20" style="vertical-align:-5px;margin-right:4px">' + emblem(c[1], 20, 20, 16, '#ffc83d') + '</svg>' : c[1] === 'logo' ? '<svg viewBox="0 0 40 40" width="20" height="20" style="vertical-align:-5px;margin-right:4px">' + emblem('logo', 20, 20, 17, '') + '</svg>' : '') + esc(c[0]) + (lk ? ' ' + lock(BELTS[c[2]][0]) : '')) + '</button>'; }).join('') + '</div>')).join('') + '</div></div>' +
        (local.designs.length ? '<h3 style="margin-top:16px">My designs <span class="sub" style="font:13px Nunito,sans-serif">Tap one to change it</span></h3><div class="dq-gal">' + local.designs.map((x, n) => D[x.t] ? '<div data-gi="' + n + '"><svg viewBox="0 0 300 300">' + draw(x.t, optsOf(x.t, x.o)) + '</svg>' + D[x.t].n + '<button class="dq-del" data-del="' + n + '" aria-label="Remove">&times;</button></div>' : '').reverse().join('') + '</div>' : '');
      const redraw = () => { $('dqSvg').innerHTML = draw(dType, dOpt); };
      stage.querySelectorAll('[data-dt]').forEach((b) => { b.onclick = () => { dType = b.dataset.dt; dOpt = {}; studio(); }; });
      stage.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { dOpt[b.dataset.o] = b.dataset.v; stage.querySelectorAll('[data-o="' + b.dataset.o + '"]').forEach((x) => x.classList.toggle('on', x === b)); redraw(); }; });
      const tx = $('dqTxt'); if (tx) tx.oninput = () => { dOpt[tx.dataset.k] = clean(tx.value); redraw(); };
      $('dqRnd').onclick = () => { T.o.forEach(([k, , ch]) => { if (ch === 'text') return; const L = ch.filter(ok); dOpt[k] = L[Math.floor(Math.random() * L.length)][1]; }); if (dOpt.c1 && dOpt.c1 === dOpt.c2) dOpt.c2 = dOpt.c1 === '#ffc83d' ? '#1b1b1b' : '#ffc83d'; if (dOpt.ring && dOpt.ring === dOpt.mid) dOpt.mid = '#f4f4f4'; beep(660, .05); studio(); };
      $('dqSave').onclick = () => { local.designs.push({ t: dType, o: { ...dOpt } }); if (local.designs.length > 24) local.designs.shift(); keep(); toast('Saved to My designs!'); studio(); };
      $('dqPic').onclick = () => savePic(dType, dOpt);
      stage.querySelectorAll('[data-gi]').forEach((d) => { d.onclick = (e) => { if (e.target.closest('[data-del]')) return; const x = local.designs[+d.dataset.gi]; dType = x.t; dOpt = { ...x.o }; studio(); stage.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
      stage.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { local.designs.splice(+b.dataset.del, 1); keep(); studio(); }; });
    }
    async function savePic(t, x) { const T = D[t]; // the design as a picture: shared on a phone (save to photos), downloaded elsewhere
      const L = await logoData(), svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 300 300" width="1080" height="1080">' + draw(t, x, L || 'data:,') + '</svg>';
      const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 1080; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 1080, 1080);
        c.toBlob(async (b) => { if (!b) return toast('Couldn’t make the picture.'); const name = 'AMA ' + T.n + '.png', f = new File([b], name, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'My AMA ' + T.n }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
          const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Picture saved!'); }, 'image/png'); };
      img.onerror = () => toast('Couldn’t make the picture.'); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    go('play');
    return { stop };
  }
  window.DojoQuest = { mount };
})();
