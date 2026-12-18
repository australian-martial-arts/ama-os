/* 14 Dec 2026 (Mark: "Scripts should be built in for each action or call. It should pop up when they click on a task with what to say to
   prompt the conversation"): what to say, ready on the screen. Tapping a My Day task, or a family's phone number on a list (Trials,
   Close the sale, New members, Absent follow-up, Holds, Cancels, Referrals, Failed payments, Birthday parties, After-trial check), opens
   the script for that conversation first: the steps, the words to open with (the family's and the child's names filled in where AMA OS
   knows them), answers to common concerns, the text to send if they don't answer, and the checklist. Then Call or Open carries on.
   The words are the AMA Playbook's own scripts. Nothing is sent by this: staff call or copy the text themselves.
   Preview: Mark and Tate first. */
(function () {
  var OBJ = [
    ['Price', 'I understand. Can I ask, is it the total, or how it\'s paid? Let me walk you through what\'s included and the payment options, so you can see exactly what [child] gets.'],
    ['Need to think', 'Of course. What part would you like to think over? Is it the program, the time, or the investment?'],
    ['Talk to partner', 'Great idea. What do you think they\'ll ask? Let\'s book a time tomorrow so I can answer any questions together.'],
    ['Shy or too young', 'That\'s exactly who our classes are designed for. Did you notice how the other kids came out of their shell by the end?']
  ];
  var S = {
    enquiry: { t: 'New enquiry: speed to lead', pb: 'speed', when: 'Call within 5 minutes of the enquiry.',
      steps: ['Call the parent straight away. Use their child\'s name.', 'No answer: text within the same minute (below), then call again in 2 hours.', 'Book the trial on the call, with Book a trial, into a real class.', 'Log every call in GHL.', 'Not ready to book? Add a follow-up task for tomorrow, with the reason.'],
      say: ['Hi [parent], it\'s [your name] from Australian Martial Arts in [school]. You asked about classes for [child], so I wanted to call while it\'s fresh. Can I ask a couple of quick questions so we put [child] in the right class?',
        'What made you start looking at martial arts for [child] right now?', 'If [child] loved it, what would you want to see change in 3 months?', 'Our [class] class is perfect for their age. I\'ll put [child] in that one.',
        'After class we\'ll sit down for 10 minutes and map out the best program for [child].'],
      sms: 'Hi [parent], [your name] from AMA [school]. Thanks for asking about classes for [child]! I tried to call. When is a good time today? Or reply with a day that suits and I\'ll lock in the free trial.',
      obj: true, check: ['Called within 5 minutes', 'Text sent if no answer', 'Trial booked into a real class', 'Call logged in GHL'] },
    confirm: { t: 'Confirm the trial (24 hours before)', pb: 'confirm', when: 'The day before the trial.',
      steps: ['Call to confirm the class, the time and what to bring.', 'No answer: text (below).', 'Can\'t make it: rebook straight away with Rebook trial now.'],
      say: ['Hi [parent], it\'s [your name] from AMA [school]. Just a quick call to say we\'re looking forward to seeing [child] tomorrow at [class]. Wear comfy clothes, bring a water bottle, and come 10 minutes early so we can say hello.',
        'Is there anything we should know about [child] before class, so we make them feel at home?'],
      sms: 'Hi [parent], [your name] from AMA [school]. Looking forward to seeing [child] tomorrow at [class]! Comfy clothes and a water bottle. Please arrive 10 minutes early. Reply if you need to change the time.',
      check: ['Confirmation call done and logged', 'Text sent if no answer', 'Missed or moved trials rebooked'] },
    rebook: { t: 'Missed trial: rebook', pb: 'confirm', when: 'The same day they missed.',
      steps: ['Call kindly, no pressure.', 'Offer one specific new time.', 'Book it with Rebook trial now.'],
      say: ['Hi [parent], we missed [child] today! No stress at all, I know afternoons get crazy. I\'ve got a spot on [class]. Shall I pop [child] in?'],
      sms: 'Hi [parent], we missed [child] today at AMA! No stress at all. I\'ve got a spot on [class]. Shall I pop [child] in? Just reply yes.',
      check: ['Called the same day', 'New trial booked'] },
    follow: { t: 'After the trial: follow up', pb: 'enrol', when: 'Within 24 hours of the trial.',
      steps: ['Ask how [child] felt after class and what they liked best.', 'Re-state the parent\'s goal from the booking call.', 'Recommend one program. Fees are never discounted.', 'Ask for the decision, handle any concern, then ask again.', 'Log the call on the card.'],
      say: ['Hi [parent], it\'s [your name] from AMA [school]. I wanted to ask how [child] found the class. What did they like best?',
        'You said you wanted [child] to feel more confident. That\'s exactly what we build on. Our recommendation is the program twice a week.',
        'Shall we get [child] started this week? Would Tuesdays and Thursdays suit, or Saturdays?'],
      sms: 'Hi [parent], [your name] from AMA [school]. It was great having [child] in class! I\'ve sent the recommendation we talked about. Happy to answer any questions, just reply here or give me a call.',
      obj: true, check: ['Spoke to the parent', 'Recommendation sent', 'Decision asked for', 'Call logged'] },
    close: { t: 'Close the sale', pb: 'enrol', when: 'Days 2, 4, 7 and 14 after the recommendation.',
      steps: ['Reconnect with the goal and the win from class.', 'Ask what\'s stopping them from starting.', 'Answer that one concern, then ask for the decision again.', 'They say no: tap Not going ahead.', 'Log every call on the card.'],
      say: ['Hi [parent], it\'s [your name] from AMA [school]. I\'m just checking you got the recommendation for [child]. Do you have any questions I can answer?',
        'When [child] was in class, I loved how they [the win from class]. That\'s exactly what we build on.',
        'Shall we get [child] started this week? Would Tuesdays and Thursdays suit, or Saturdays?'],
      sms: 'Hi [parent], [your name] from AMA [school]. Just checking you got [child]\'s recommendation and joining link. Any questions at all, reply here and I\'ll call you.',
      obj: true, check: ['One concern found and answered', 'Decision asked for again', 'Call logged on the card', 'Not going ahead tapped when it\'s a no'] },
    newmem: { t: 'New member check-in', pb: 'first90', when: 'On the card\'s day (day 3, 10, 14 or 42).',
      steps: ['Ask how the first classes have gone.', 'Celebrate one thing [child] has done well.', 'Book the next class or the grading talk.', 'Tap the outcome on the card: Spoke to them, or No answer.', 'Worried about a family? Tap Raise a concern.'],
      say: ['Hi [parent], it\'s [your name] from AMA [school]. Just calling to see how [child] is finding their first classes. What have they liked so far?',
        'Lovely to hear. Our next step for [child] is their first stripe and grading. Can I tell you how that works?'],
      sms: 'Hi [parent], [your name] from AMA [school]. Just checking in on how [child] is going in their first weeks with us. Anything at all we can help with, reply here.',
      check: ['Outcome tapped on the card', 'Next class or grading talked about', 'Concern raised if worried'] },
    absent: { t: 'Absent follow-up', pb: 'absent', when: 'Day 12 (office), day 18 (office), day 21 (head instructor), day 35 (last try).',
      steps: ['Find the reason.', 'Solve it (a different class, a lighter class back, another school).', 'Book the return class on the call.', 'Record the reason and the return date on the card.'],
      say: ['Hi [parent], it\'s [your name] from AMA [school]. We\'ve missed [child] in class and just wanted to check everything is okay.',
        'Busy: Totally understand, life gets full. Is it the day or the time that is hard right now? Let\'s find one class a week that fits, so they keep their progress.',
        'Sick or injured: Sorry to hear that, I hope they\'re feeling better. When the doctor says it\'s fine, let\'s ease them back with a lighter class.',
        'Lost motivation: That\'s really common, and it usually passes quickly once they\'re back with their friends. Can we book one class this week and see how they go?',
        'Class times: Let\'s fix that. Which days and times work for you now? There are other classes at this school and at our other schools.'],
      sms: 'Hi [parent], [your name] from AMA [school]. We\'ve missed [child] in class! Is everything okay? Reply with a day that suits and I\'ll book them back in.',
      check: ['Reason found', 'Return class booked', 'Reason and return date recorded'] },
    hold: { t: 'Hold request', pb: 'hold', when: 'When a family asks for a hold, and a week before it ends.',
      steps: ['Talk with the parent first. Find the real reason and try to solve it.', 'Still want a hold: log it in Requests to log with the reason in their words and the dates.', 'Mark or Sarah approves it.', 'When the hold ends, restart billing in EFC and book the first class back.'],
      say: ['Of course we can help with that. Can I ask what\'s going on, so we can see if there\'s an easier way?',
        'Before return: Hi [parent], [child]\'s hold finishes next week and we can\'t wait to have them back! Shall I book them into [class]?'],
      sms: 'Hi [parent], [your name] from AMA [school]. [child]\'s hold finishes next week and we can\'t wait to have them back! Shall I book them into [class]?',
      check: ['Reason found and a solution tried', 'Logged in Requests to log', 'Return class booked'] },
    cancel: { t: 'Cancellation request', pb: 'cancel', when: 'As soon as a family asks to cancel.',
      steps: ['Stay calm and thank them for telling us. Listen fully. Never argue.', 'Reconnect them with why they joined and the progress made.', 'Offer a solution that fits the reason: a time change, a hold, a chat with the instructor.', 'Still leaving: log it in Requests to log. Our notice is 30 days.', 'Part as friends. They may come back.'],
      say: ['Of course, I understand. Before we process anything, can I ask what\'s changed? Sometimes there\'s an easier fix.',
        'When [child] started, you wanted them to feel more confident. They\'ve come such a long way. Would a different class time or a short hold help instead?'],
      check: ['Listened and found the reason', 'Offered a solution', 'Logged in Requests to log'] },
    failpay: { t: 'Failed payment', pb: 'failpay', when: 'From the Failed payments list, biggest first.',
      steps: ['Keep it light and helpful.', 'Expired or changed card: help them update it on the phone.', 'Insufficient funds: agree a date and note it.', 'Log the outcome on the card every time.', '3 tries with no reply: tap Needs Mark or Sarah.'],
      say: ['Hi [parent], it\'s [your name] from AMA. Nothing to worry about, just letting you know [child]\'s last payment didn\'t go through. Would you like to update the card now while I\'m on the phone, or shall I text you the steps?'],
      sms: 'Hi [parent], [your name] from AMA. Nothing to worry about: [child]\'s last payment didn\'t go through. Could you give us a quick call, or reply and I\'ll send the steps to update your details?',
      check: ['Outcome logged', 'Details updated or a pay date agreed'] },
    referral: { t: 'Referral thank-you', pb: 'referral', when: 'When a referred family joins.',
      steps: ['Make the thank-you call to the referring family.', 'They choose a reward.', 'The instructor presents it in class; mark it presented.'],
      say: ['Hi [parent], it\'s [your name] from AMA. We just wanted to say a huge thank you for referring a friend! As a thank-you, would you like a $50 VISA gift card, a Parents Night Out ticket, or $50 off your payments?',
        'Ask after a win: [child] smashed it today! Is there anyone in their class at school who\'d love to try it with them?'],
      check: ['Thank-you call made', 'Reward chosen', 'Presented in class'] },
    winback: { t: 'Win-back of a past member', pb: 'winback', when: 'Each month.',
      steps: ['Call first, then text.', 'Lead with what\'s new and invite them back for a class.', 'Book the class and tell the instructor.'],
      say: ['Hi [parent], it\'s [your name] from AMA. We were talking about [child] the other day and wondered how they\'re going! We\'ve got a new term starting and we\'d love to have them back for a class on us.'],
      sms: 'Hi [parent], [your name] from AMA. We were just talking about [child] and wondered how they\'re going! We\'d love to have them back for a class on us. Reply with a day that suits.',
      check: ['Called', 'Class booked', 'Instructor told'] },
    party: { t: 'Birthday party enquiry', pb: 'parties', when: 'Within the hour.',
      steps: ['Check the date, numbers and age.', 'Recommend a package and send the booking link.', 'One week out: confirm numbers, theme and allergies.'],
      say: ['Hi [parent], it\'s [your name] from AMA [school]. Thanks for asking about a birthday party! When is the big day, and how many friends are you thinking of inviting?',
        'Our parties are run by our instructors: games, martial arts, and every child goes home feeling like a ninja. I\'ll text you the booking link now so you can lock in the date.'],
      sms: 'Hi [parent], [your name] from AMA [school]. Thanks for your party enquiry! I tried to call. Reply with the date and numbers and I\'ll send the booking link to lock it in.',
      check: ['Date and numbers checked', 'Booking link sent', 'Allergies confirmed one week out'] },
    review: { t: 'Ask for a review', pb: 'reviews', when: 'Right after a grading or a big win.',
      steps: ['Ask while they\'re happiest.', 'Text the review link straight away.', 'Thank every reviewer.'],
      say: ['I\'m so glad you\'re loving it! Would you mind leaving us a quick Google review? It really helps other families find us. I\'ll text you the link now.'],
      check: ['Review link texted', 'Reviewer thanked'] }
  };
  // which script for which screen (a phone number tapped there) and which My Day task
  var VIEW = { follow2: 'follow', close2: 'close', newmem2: 'newmem', absent2: 'absent', holds2: 'hold', cancels2: 'cancel', referrals: 'referral', failpay: 'failpay', parties: 'party', checkday: 'rebook', requests: 'hold' };
  function forTask(it) { var t = [it.stage, it.area, it.who, it.why, it.verb].join(' ').toLowerCase();
    if (/enquir|reply/.test(t) && !/party/.test(t)) return 'enquiry'; if (/party/.test(t)) return 'party'; if (/24|tomorrow|confirm/.test(t)) return 'confirm'; if (/missed|no.?show|rebook/.test(t)) return 'rebook';
    if (/close|recommend/.test(t)) return 'close'; if (/follow/.test(t)) return 'follow'; if (/absent|miss/.test(t)) return 'absent'; if (/hold/.test(t)) return 'hold'; if (/cancel/.test(t)) return 'cancel';
    if (/win.?back|past member/.test(t)) return 'winback'; if (/referr/.test(t)) return 'referral'; if (/payment/.test(t)) return 'failpay'; if (/new member/.test(t)) return 'newmem'; if (/review/.test(t)) return 'review'; return ''; }
  function on() { return !!(window.AMAOS_ME && window.AMAOS_ME().name); } // 18 Dec 2026: everyone (Mark's OK, via Tate)
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function first(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function fill(t, f) { return esc(t).replace(/\[(parent|child|school|your name|class)\]/g, function (m, k) { var v = k === 'your name' ? f.me : f[k]; return v ? '<b>' + esc(v) + '</b>' : '<span class="sc-ph">[' + k + ']</span>'; }).replace(/\[([a-z ]+)\]/g, '<span class="sc-ph">[$1]</span>'); }
  function plain(t, f) { return String(t).replace(/\[(parent|child|school|your name|class)\]/g, function (m, k) { var v = k === 'your name' ? f.me : f[k]; return v || m; }); }
  /** Names from a card's text: "Leo Smith (Sarah)", "Parent: Sarah Smith", the first bold name. */
  function namesFrom(txt, bold) { var f = {}; var m = /([A-Z][a-z'-]+)[^()\n]{0,30}\(([A-Z][a-z'-]+)/.exec(txt || ''); if (m) { f.child = m[1]; f.parent = m[2]; }
    var p = /Parent:?\s*([A-Z][a-z'-]+)/.exec(txt || ''); if (p) f.parent = p[1];
    if (!f.child && bold && !/famil|item|request/i.test(bold)) { if (f.parent) f.child = first(bold); else f.parent = first(bold); }
    var sc = /(Marrickville|Sydenham|Concord|Auburn|Sylvania)/.exec(txt || ''); if (sc) f.school = sc[1]; return f; }

  var css = document.createElement('style');
  css.textContent = ['.sc-bg{position:fixed;inset:0;background:rgba(10,20,15,.35);z-index:9998}',
    '.sc-pan{position:fixed;right:0;top:0;bottom:0;width:min(520px,100vw);background:var(--bg,#fff);z-index:9999;box-shadow:-6px 0 24px rgba(0,0,0,.18);overflow:auto;padding:18px 18px 90px;font-size:15px;line-height:1.5}',
    '.sc-pan h3{margin:0 0 2px;font-size:19px}.sc-pan .sc-when{color:var(--ink-3,#667);font-size:13px;margin:0 0 12px}',
    '.sc-say{background:#FFF8D6;border:1px solid #F0DE8A;border-radius:12px;padding:10px 12px;margin:8px 0}.sc-say p{margin:0 0 8px}.sc-say p:last-child{margin:0}',
    '.sc-ph{background:#ffe4a8;border-radius:4px;padding:0 3px;font-weight:700}',
    '.sc-pan h4{margin:16px 0 6px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3,#667)}',
    '.sc-pan ol,.sc-pan ul{margin:0 0 0 20px;padding:0}.sc-pan li{margin:0 0 4px}',
    '.sc-obj summary{cursor:pointer;font-weight:700;margin:6px 0}.sc-sms{border:1px solid var(--line,#dde);border-radius:12px;padding:10px 12px}',
    '.sc-bar{position:fixed;right:0;bottom:0;width:min(520px,100vw);display:flex;gap:8px;padding:12px 18px;background:var(--bg,#fff);border-top:1px solid var(--line,#dde);z-index:10000;box-sizing:border-box}',
    '.sc-bar .btn{flex:1;text-align:center;text-decoration:none}'].join('\n');
  document.head.appendChild(css);

  var RPK = { enquiry: 'enquiry', confirm: 'confirm', follow: 'think', close: 'think', hold: 'hold', cancel: 'cancel', failpay: 'failpay', winback: 'winback', absent: 'absent' }; // 14 Dec 2026: the matching practice call
  /** Open the script. k: script key; f: {parent, child, school, class}; go: {label, href | fn} for the main button. */
  function open(k, f, go) {
    var x = S[k]; if (!x) return false; f = f || {}; f.me = first(window.AMAOS_ME ? window.AMAOS_ME().name : '');
    close();
    var bg = document.createElement('div'); bg.className = 'sc-bg'; var p = document.createElement('div'); p.className = 'sc-pan'; p.setAttribute('role', 'dialog');
    p.innerHTML = '<h3>' + esc(x.t) + '</h3><p class="sc-when">' + esc(x.when) + '</p>' +
      '<h4>What to say</h4><div class="sc-say">' + x.say.map(function (l) { return '<p>' + fill(l, f) + '</p>'; }).join('') + '</div>' +
      (x.obj ? '<h4>If they say...</h4>' + OBJ.map(function (o) { return '<details class="sc-obj"><summary>' + esc(o[0]) + '</summary><div class="sc-say"><p>' + fill(o[1], f) + '</p></div></details>'; }).join('') : '') +
      '<h4>Steps</h4><ol>' + x.steps.map(function (s) { return '<li>' + fill(s, f) + '</li>'; }).join('') + '</ol>' +
      // 14 Dec 2026 (Mark): a suggested text, editable, with a Send button when we have their mobile
      (x.sms ? '<h4>No answer? Text this</h4><textarea id="scSms" rows="5" style="width:100%;box-sizing:border-box;font:inherit;border:1px solid var(--line,#dde);border-radius:12px;padding:10px 12px">' + esc(plain(x.sms, f)) + '</textarea>' +
        '<p class="tsum" id="scHint" style="margin:4px 0 0"></p><p style="margin:6px 0 0">' + (f.mobile ? '<button type="button" class="btn" id="scSend" style="width:auto;padding:8px 16px">Send to ' + esc(f.parent || f.mobile) + '</button> ' : '') +
        '<button type="button" class="chip" id="scCopy">Copy</button> <span class="tsum" id="scMsg"></span></p>' : '') +
      '<h4>Before you finish</h4><ul>' + x.check.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' +
      '<p class="tsum" style="margin-top:14px">From the AMA Playbook.' + (RPK[k] && window.AMA_RP ? ' <a href="#" id="scRp">Practise this call first</a> (Claude plays the parent).' : '') + '</p>';
    var bar = document.createElement('div'); bar.className = 'sc-bar';
    bar.innerHTML = (go && go.href ? '<a class="btn" href="' + esc(go.href) + '" id="scGo">' + esc(go.label) + '</a>' : go ? '<button type="button" class="btn" id="scGo">' + esc(go.label) + '</button>' : '') + '<button type="button" class="chip" id="scX">Close</button>';
    document.body.appendChild(bg); document.body.appendChild(p); document.body.appendChild(bar);
    bg.onclick = close; bar.querySelector('#scX').onclick = close;
    var g = bar.querySelector('#scGo'); if (g && go.fn) g.onclick = function () { close(); go.fn(); }; else if (g) g.addEventListener('click', function () { setTimeout(close, 300); });
    var ta = p.querySelector('#scSms'), hint = p.querySelector('#scHint'), msg = p.querySelector('#scMsg'), sb = p.querySelector('#scSend');
    var check = function () { if (!ta) return; var t = ta.value, gaps = t.match(/\[[a-z ]+\]/g), emo = /\p{Extended_Pictographic}/u.test(t);
      hint.textContent = t.length + ' characters' + (t.length > 160 ? ' (' + Math.ceil(t.length / 153) + ' texts)' : '') + (gaps ? ' · fill in ' + gaps.join(', ') : '') + (emo ? ' · take out the emoji' : '');
      hint.style.color = gaps || emo ? 'var(--err,#b3261e)' : ''; if (sb) sb.disabled = !!(gaps || emo) || t.trim().length < 5; };
    if (ta) { ta.oninput = check; check(); }
    var cp = p.querySelector('#scCopy'); if (cp) cp.onclick = function () { var t = ta ? ta.value : ''; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { cp.textContent = 'Copied'; }).catch(function () { cp.textContent = 'Select and copy above'; }); };
    var rp = p.querySelector('#scRp'); if (rp) rp.onclick = function (e) { e.preventDefault(); close(); window.AMA_RP_NEXT = RPK[k]; if (window.AMAOS_GO) window.AMAOS_GO('onb'); };
    if (sb) sb.onclick = function () { if (!confirm('Send this text to ' + (f.parent || f.mobile) + ' (' + f.mobile + ')?')) return; sb.disabled = true; msg.textContent = 'Sending...';
      window.AMAOS_API('amaos-dash', { act: 'scriptsms', to: f.mobile, text: ta.value, kind: k }).then(function (j) { msg.textContent = j && j.ok ? 'Sent. It shows in their GHL conversation.' : (j && j.error) || 'Not sent.'; msg.style.color = j && j.ok ? 'var(--ok,#1a7f37)' : 'var(--err,#b3261e)'; if (!(j && j.ok)) sb.disabled = false; })
        .catch(function () { msg.textContent = 'Not sent.'; sb.disabled = false; }); };
    return true;
  }
  function close() { Array.prototype.forEach.call(document.querySelectorAll('.sc-bg,.sc-pan,.sc-bar'), function (e) { e.remove(); }); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  // a family's phone number tapped on a list: the script first, then Call
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href^="tel:"]'); if (!a || !on() || a.closest('.sc-pan,.sc-bar')) return;
    var k = VIEW[String(window.AMA_VIEW || '')]; if (!k || !S[k]) return;
    var card = a.closest('.box,.row,details,.cka-row,li') || a.parentNode, b = card && card.querySelector('b');
    var f = namesFrom(card ? card.innerText : '', b ? b.textContent : '');
    f.mobile = String(a.getAttribute('href') || '').replace(/^tel:/, '').replace(/\s/g, '');
    e.preventDefault(); open(k, f, { label: 'Call ' + (f.parent || a.textContent.trim()), href: a.getAttribute('href') });
  }, true);
  window.AMA_SCRIPTS = { open: open, close: close, forTask: forTask, namesFrom: namesFrom, on: on, list: S };
})();
