// 19 Dec 2026 (Tate: "these are the invitations to use"): AMA's Canva party invitations (Marrickville; the address is printed on them).
// Each design is the picture with the blanks filled in by the page: the birthday child, date, time and RSVP, and (on printed ones) a QR
// code to the online invitation, where guests RSVP and sign the waiver. Positions are % of the picture (x left edge, y middle line,
// w widest, f font size as % of the picture's width); "a" is the alignment. Shared by the invitation page, the print page and AMA OS.
(function () {
  var D = [
    { id: 'm01', w: 1400, h: 1400, name: 'Yellow wave', c: '#111', f: [['nth', 48.5, 29.5, 56, 6, 'c'], ['time', 20.5, 50.4, 31, 2.8], ['date', 60.5, 50.4, 33, 2.8], ['rsvpTo', 26.2, 61, 60, 2.6], ['rsvpBy', 26.8, 66, 50, 2.6]], qr: [50, 67.5, 12.5] },
    { id: 'm02', w: 1400, h: 1400, name: 'Kick up some fun', c: '#111', f: [['nthb', 40, 43.2, 56, 3.6, 'c'], ['time', 10.6, 52.6, 40, 2.8], ['date', 10.6, 56.8, 40, 2.8], ['rsvpTo', 16.2, 70.4, 38, 2.6], ['rsvpBy', 16.6, 75.4, 38, 2.6]], qr: [31, 79, 14.5] },
    { id: 'm03', w: 1400, h: 1400, name: 'Jump kick punch block', c: '#111', f: [['nthb', 50, 45.6, 56, 4.2, 'c'], ['time', 42.4, 56.1, 14, 2.6], ['date', 66.2, 56.1, 22, 2.6], ['rsvpTo', 28, 70.1, 42, 2.6], ['rsvpBy', 28.6, 75.1, 40, 2.6]], qr: [73, 66.5, 12.5] },
    { id: 'm04', w: 1400, h: 1400, name: 'Come kick it', c: '#111', f: [['nthb', 3, 63.4, 58, 3.6], ['time', 10.8, 71.7, 46, 2.8], ['date', 10.8, 75.8, 46, 2.8], ['rsvpTo', 16.2, 86.2, 52, 2.6], ['rsvpBy', 16.6, 91.2, 50, 2.6]], qr: [64, 59.5, 15] },
    { id: 'm05', w: 994, h: 1400, name: 'Martial arts party (chalkboard)', c: '#fff', f: [['child', 60.8, 67.2, 52, 6.4, 'r'], ['time', 30.6, 81.6, 55, 3.6], ['date', 30.6, 84.6, 55, 3.6], ['rsvpTo', 35.8, 93.6, 50, 3.4], ['rsvpBy', 36, 96.6, 50, 3.4]], qr: [73, 65, 19], fc: '#ff4f9a' },
    { id: 'm06', w: 1002, h: 1400, name: 'K-pop (it\u2019s a birthday party)', c: '#1b1035', f: [['nthb', 35, 65.3, 54, 4.6], ['when', 35, 73, 54, 4.2], ['rsvp', 35, 93.6, 54, 4]], qr: [2.5, 75.5, 13] },
    { id: 'm07', w: 1400, h: 968, name: 'Shell we party dude', c: '#111', f: [['nthb', 32.6, 39.6, 40, 2.6], ['date', 34.6, 45.6, 38, 2.6], ['time', 34.6, 51.6, 38, 2.6], ['rsvp', 35.6, 63.1, 37, 2.4]], qr: [44, 71.5, 12] },
    { id: 'm08', w: 1000, h: 1400, name: 'Birthday party (brush, red)', c: '#111', f: [['nthb', 32.4, 43.3, 43, 3.6], ['date', 34, 49.3, 41, 3.6], ['time', 34, 55.3, 41, 3.6], ['rsvp', 34, 72.4, 41, 3.4]], qr: [40, 77.5, 17] },
    { id: 'm09', w: 1000, h: 1400, name: 'Taekwondo birthday party', c: '#111', f: [['nth', 55, 29.2, 44, 5.6, 'c'], ['date', 41, 50.4, 45, 3.6], ['time', 41, 57, 45, 3.6], ['rsvp', 41, 75.4, 25, 3]], qr: [42, 33.5, 16] },
    { id: 'm10', w: 1000, h: 1400, name: 'Turtles birthday party', c: '#111', f: [['nthb', 31.5, 47.4, 44, 3.6], ['date', 33.2, 54, 42, 3.6], ['time', 33.2, 60.4, 42, 3.6], ['rsvp', 40.6, 79.4, 31, 3.2]], qr: [40, 82, 15] },
    { id: 'm11', w: 1000, h: 1400, name: 'K-pop birthday party', c: '#1b1035', f: [['nthb', 29.6, 50.3, 47, 3.6], ['date', 31, 56.4, 45, 3.6], ['time', 31, 62.8, 45, 3.6], ['rsvp', 31, 80.4, 45, 3.4]], qr: [40.5, 82.5, 13] },
    { id: 'm12', w: 990, h: 1400, name: 'K-pop Demon Hunters', c: '#1b1035', f: [['nth', 51.5, 38.4, 46, 5, 'c'], ['date', 41.6, 47.5, 34, 3.6], ['time', 41.6, 56, 34, 3.6], ['rsvp', 41.6, 78.5, 26, 3]], qr: [67, 72.5, 13] },
    { id: 'm13', w: 1400, h: 1000, name: 'K-pop disco & taekwondo', c: '#fff', f: [['date', 39.8, 54.5, 30, 2.8], ['time', 39.8, 62.4, 30, 2.8], ['rsvp', 39.8, 84.6, 18.5, 2.4]], qr: [59, 78.5, 10.5] },
    { id: 'm14', w: 1000, h: 1400, name: 'Turtle-y birthday party', c: '#111', f: [['date', 41.2, 43.4, 38, 3.6], ['time', 41.2, 51.8, 38, 3.6], ['rsvp', 41.2, 75.4, 26, 3]], qr: [42, 78.5, 13] },
    { id: 'm15', w: 990, h: 1400, name: 'Turtle-y awesome', c: '#111', f: [['date', 39.8, 46.4, 44, 3.6], ['time', 39.8, 53.8, 44, 3.6], ['rsvp', 39.8, 75.4, 38, 3.2]], qr: [39, 78, 13] },
    { id: 'm16', w: 1400, h: 1000, name: 'Turtle taekwondo', c: '#111', f: [['date', 44.4, 55.9, 29, 2.8], ['time', 44.4, 65.4, 29, 2.8], ['rsvp', 44.4, 88.4, 19.5, 2.4]], qr: [66.5, 76.5, 10] },
    { id: 'm17', w: 990, h: 1400, name: 'Martial arts birthday party (pink)', c: '#3b1030', f: [['nthb', 22.6, 53.4, 34, 3.2], ['date', 22.6, 58.4, 34, 3.2], ['time', 22.6, 63.4, 34, 3.2], ['rsvp', 22.6, 73.4, 34, 3]], qr: [24, 89, 13] }
  ];
  var BY = {}; D.forEach(function (d) { BY[d.id] = d; });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ord(n) { var k = +n, t = k % 100; return n + (t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][k % 10] || 'th'); }
  function short(day) { return String(day || '').replace(/^(\w{3})\w*/, '$1').replace(/ (\w{3})\w*$/, ' $1'); } // "Saturday 16 January" -> "Sat 16 Jan"
  // p: the party as amaos-party gives it (child, turning, day, time, rsvpBy, host). print: the paper version (RSVP by the QR code).
  function texts(p, print) {
    var nth = (p.child || '') + '\u2019s' + (p.turning ? ' ' + ord(p.turning) : ''), by = p.rsvpBy ? 'by ' + short(p.rsvpBy) : '';
    return { child: p.child || '', nth: nth, nthb: nth + ' birthday', date: p.day || '', time: p.time || '', when: [short(p.day), p.time].filter(Boolean).join(', '),
      rsvpTo: (p.host || '') + (print ? ' \u2013 scan the QR code' : ' \u2013 tap Yes below'), rsvpBy: p.rsvpBy || '',
      rsvp: print ? (by ? 'Scan QR ' + by : 'Scan the QR code') : (by ? by.charAt(0).toUpperCase() + by.slice(1) + ' (tap below)' : 'Tap below') };
  }
  var css = false;
  function addCss() {
    if (css) return; css = true;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Oswald:wght@500;600&display=swap'; document.head.appendChild(l);
    var st = document.createElement('style');
    st.textContent = '.pdz{position:relative;container-type:inline-size;line-height:0;overflow:hidden}.pdz>img{display:block;width:100%;height:auto}' +
      '.pdz .fx{position:absolute;line-height:1.05;white-space:nowrap;font-family:Oswald,"Arial Narrow",Arial,sans-serif;font-weight:600;transform:translateY(-50%);overflow:visible}' +
      '.pdz .qr{position:absolute;background:#fff;border-radius:6%;padding:1.1%;box-sizing:border-box;line-height:0;box-shadow:0 0 0 .3cqw rgba(0,0,0,.08)}.pdz .qr svg{width:100%;height:auto;display:block}' +
      '.pdz .qr i{display:block;font:600 1em/1.1 Oswald,Arial,sans-serif;color:#111;text-align:center;margin-top:.5cqw;font-style:normal;white-space:nowrap}';
    document.head.appendChild(st);
  }
  // Draw design d into el. o: {print, qr (svg markup for the invitation's QR code, print only)}
  function render(el, id, p, o) {
    o = o || {}; var d = BY[id]; if (!d) return false; addCss();
    var t = texts(p, o.print), h = '<div class="pdz" data-d="' + d.id + '"><img src="/party/designs/' + d.id + '.jpg" width="' + d.w + '" height="' + d.h + '" alt="' + esc(p.child) + '\u2019s birthday party invitation">';
    d.f.forEach(function (f) {
      var v = t[f[0]]; if (!v) return; var a = f[5] || 'l', col = (f[0] === 'child' && d.fc) || d.c;
      var pos = a === 'c' ? 'left:' + (f[1] - f[3] / 2) + '%;width:' + f[3] + '%;text-align:center' : a === 'r' ? 'right:' + (100 - f[1]) + '%;width:' + f[3] + '%;text-align:right' : 'left:' + f[1] + '%;width:' + f[3] + '%';
      h += '<div class="fx" data-k="' + f[0] + '" data-f="' + f[4] + '" style="' + pos + ';top:' + f[2] + '%;font-size:' + f[4] + 'cqw;color:' + col + '">' + esc(v) + '</div>';
    });
    if (o.print && o.qr) h += '<div class="qr" style="left:' + d.qr[0] + '%;top:' + d.qr[1] + '%;width:' + d.qr[2] + '%;font-size:' + (d.qr[2] * .105) + 'cqw">' + o.qr + '<i>RSVP + waiver</i></div>';
    el.innerHTML = h + '</div>';
    fit(el);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fit(el); });
    return true;
  }
  // Shrink any filled-in line that is wider than its blank.
  function fit(el) {
    Array.prototype.forEach.call(el.querySelectorAll('.pdz .fx'), function (x) {
      var f = parseFloat(x.getAttribute('data-f')); x.style.fontSize = f + 'cqw'; var w = x.clientWidth, s = x.scrollWidth;
      if (w && s > w + 1) x.style.fontSize = (f * w / s * .98) + 'cqw';
    });
  }
  window.AMA_DESIGNS = { list: D, by: BY, render: render, fit: fit, texts: texts, school: 'Marrickville' };
})();
