/* 23 Dec 2026 (Laurie's brief, via Tate): the picture and video half of Social posts (social.js is the screen).
   - Thumb: the Serious and Fun thumbnail templates, ported from Laurie's "AMA thumbnail maker" (22 Dec version). Fonts, colours and
     sizes are locked here. Always 1080 x 1920 (9:16).
   - video(): makes the Facebook and TikTok version on the staff member's own device: the thumbnail held at the start, cropped to the
     video's shape, and the sound moved by exactly the same amount. Also used without a thumbnail to turn a big or odd file into an MP4.
   - photo(): any photo as a JPEG under the size limit (this also drops the location a phone saves in its photos).
   Nothing leaves the device here; social.js does the uploading. Video work uses Mediabunny (vendor/, MPL-2.0), loaded only when needed. */
(function () {
  var W = 1080, H = 1920, YEL = '#FAEC1E', TITLE_MAX = 90;
  // Template settings in 1080 x 1920 units. x = side margin, y0 to y1 = area kept clear of every crop.
  var TPL = {
    serious: { top: 1190, full: 1680, a: 0.62, b: 0.86, x: 86, y0: 1228, y1: 1562, max: 138, min: 54, lh: 1.04, wt: 700, caps: true, smax: 100 },
    fun: { x: 115, y0: 0, y1: 420, safe: [375, 1545], max: 72, min: 40, lh: 1.18, wt: 400, it: 'italic ', bg: '#00563A', fg: YEL, smax: 200 }
  };
  // The fixed emoji set (Fun only), drawn from our own pictures so they look the same whatever phone made the thumbnail.
  var EMOJI = ["🥋", "🥊", "💪", "👊", "👏", "🙌", "👍", "🤝", "🙏", "🤩", "😀", "😂", "😅", "😎", "🥳", "😍", "🤗", "😮", "😴", "🤔", "😜", "❤", "💚", "💛", "🔥", "⭐", "🌟", "✨", "💯", "🏆", "🥇", "🥈", "🥉", "🎖", "🎉", "🎊", "🎈", "🎁", "🎄", "🎅", "🎃", "🐉", "🐯", "🦁", "🐼", "🥷", "🍕", "🍿", "🎬", "🎮", "🎶", "📸", "📅", "📣", "✅", "❗", "👀", "👇", "👉", "☀", "🌈", "🚀", "⏰", "🇦🇺"];
  var EMO_RE = /(?:[\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic}(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}]|\u200D\p{Extended_Pictographic}\uFE0F?)*)/gu;
  var bare = function (e) { return e.replace(/\uFE0F/g, ''); };
  function emoSrc(e) { return '/img/v1/emoji/' + Array.from(bare(e)).map(function (c) { return c.codePointAt(0).toString(16); }).join('-') + '.svg'; }
  var emoImg = {};
  function emoLoad(text) { // the pictures for the emojis in this text; resolves when they can be drawn
    return Promise.all((text.match(EMO_RE) || []).map(bare).filter(function (e) { return EMOJI.indexOf(e) > -1; }).map(function (e) {
      return emoImg[e] || (emoImg[e] = new Promise(function (ok, no) { var i = new Image(); i.onload = function () { i.done = true; ok(i); }; i.onerror = function () { delete emoImg[e]; no(new Error('An emoji picture didn\u2019t load. Check your connection.')); }; i.src = emoSrc(e); emoImg['i' + e] = i; })); }));
  }
  var fontsP = null;
  function fonts() { return fontsP || (fontsP = Promise.all([['700', 'normal', '700-normal'], ['400', 'italic', '400-italic']].map(function (f) {
    return new FontFace('AMA Poppins', 'url(/img/v1/fonts/poppins-latin-' + f[2] + '.woff2)', { weight: f[0], style: f[1] }).load().then(function (x) { document.fonts.add(x); }); }))
    .catch(function () { fontsP = null; throw new Error('The thumbnail font didn\u2019t load. Check your connection and try again.'); })); }

  // opening marks, the word, closing marks (with any full stop or comma beside them)
  function quotes(w) { var m = /^(["\u201C\u201D\u2018'\u00AB]*)(.*?)((?:["\u201C\u201D\u00BB]+|['\u2019]+)[.,!?]*)?$/u.exec(w); return [m[1], m[2], m[3] || '']; }
  function fresh() { return { tpl: 'serious', title: '', hi: [], size: 100, pos: 8, z: 1, fx: 0, fy: 0 }; } // fx, fy: -1 to 1 of the spare picture each side
  function cleanTitle(st) { // Serious has no emojis; Fun keeps the ones in the set
    return String(st.title || '').slice(0, TITLE_MAX).replace(EMO_RE, function (e) { return st.tpl === 'fun' && EMOJI.indexOf(bare(e)) > -1 ? bare(e) : ''; }); }
  function lines(st) { var i = 0, t = cleanTitle(st); if (TPL[st.tpl].caps) t = t.toUpperCase();
    return t.split('\n').map(function (l) { return l.trim().split(/\s+/).filter(Boolean).map(function (w) { return { w: w, i: i++ }; }); }).filter(function (l) { return l.length; }); }

  function layout(c, st) {
    var T = TPL[st.tpl], max = W - 2 * T.x, ls = lines(st), cur = 0;
    function font(n) { cur = n; c.font = (T.it || '') + T.wt + ' ' + n + 'px "AMA Poppins", Poppins, sans-serif'; }
    function parts(t) { var out = [], at = 0; t.replace(EMO_RE, function (e, k) { if (k > at) out.push([t.slice(at, k), 0]); out.push([e, 1]); at = k + e.length; return e; }); if (at < t.length) out.push([t.slice(at), 0]); return out; }
    function tw(t) { return parts(t).reduce(function (a, p) { return a + (p[1] ? cur * 1.08 : c.measureText(p[0]).width); }, 0); }
    function text(t, x, y) { parts(t).forEach(function (p) { if (p[1]) { var im = emoImg['i' + p[0]]; if (im && im.done) c.drawImage(im, x + cur * 0.04, y - cur * 0.85, cur, cur); x += cur * 1.08; } else { c.fillText(p[0], x, y); x += c.measureText(p[0]).width; } }); }
    function wid(l) { return tw(l.map(function (o) { return o.w; }).join(' ')); }
    function wrap(n) { font(n); var out = []; ls.forEach(function (l) { var k = []; l.forEach(function (o) { if (k.length && wid(k.concat([o])) > max) { out.push(k); k = []; } k.push(o); }); out.push(k); }); return out; }
    function fits(o, n, room) { return o.length * n * T.lh <= room && o.every(function (l) { return wid(l) <= max; }); }
    var room = T.y1 - T.y0, n, o, r = null;
    for (n = T.max; n >= T.min; n -= 2) { o = wrap(n); if (fits(o, n, room)) { r = { n: n, o: o, ok: true }; break; } }
    if (!r) r = { n: T.min, o: wrap(T.min), ok: false };
    var size = Math.max(50, Math.min(T.smax, st.size || 100));
    if (size !== 100 && r.ok) { var big = st.tpl === 'fun' ? 900 : room; for (n = r.n * size / 100; ; n -= 1) { o = wrap(n); if (n <= 30 || fits(o, n, big)) { r = { n: n, o: o, ok: true }; break; } } }
    font(r.n); return { T: T, n: r.n, o: r.o, ok: r.ok, wid: wid, tw: tw, text: text };
  }
  /** Draws the thumbnail. src: an image, video or canvas of sw x sh. Returns {ok:false} when the title is too long. */
  function draw(canvas, st, src, sw, sh) {
    var c = canvas.getContext('2d'); canvas.width = W; canvas.height = H;
    c.fillStyle = '#17211c'; c.fillRect(0, 0, W, H);
    var spareX = 0, spareY = 0;
    if (src && sw && sh) { var k = Math.max(W / sw, H / sh) * (st.z || 1), w = sw * k, h = sh * k; spareX = (w - W) / 2; spareY = (h - H) / 2;
      c.drawImage(src, -spareX + spareX * st.fx, -spareY - spareY * st.fy, w, h); }
    var L = layout(c, st), T = L.T, n = L.n, o = L.o; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    var step = n * T.lh, cap = n * 0.7, th = cap + (o.length - 1) * step, mid = (T.y0 + T.y1) / 2;
    if (st.tpl === 'fun') { var half = th / 2 + n * 0.25, a = T.safe[0], b = T.safe[1]; mid = b - half - (b - a - 2 * half) * st.pos / 100; }
    var y0 = mid - th / 2 + cap;
    function each(f) { o.forEach(function (l, i) { var x = (W - L.wid(l)) / 2; l.forEach(function (w) { f(w.w, x, y0 + i * step, st.hi.indexOf(w.i) > -1); x += L.tw(w.w + ' '); }); }); }
    if (st.tpl === 'serious') {
      var g = c.createLinearGradient(0, T.top, 0, T.full); g.addColorStop(0, 'rgba(0,59,40,' + T.a + ')'); g.addColorStop(1, 'rgba(0,59,40,' + T.b + ')'); c.fillStyle = g; c.fillRect(0, T.top, W, H - T.top);
      each(function (w, x, y, hi) { c.fillStyle = '#fff'; if (!hi) { c.fillText(w, x, y); return; } // quotation marks beside a yellow word stay white
        var q = quotes(w); c.fillText(q[0], x, y); c.fillStyle = YEL; c.fillText(q[1], x + c.measureText(q[0]).width, y); c.fillStyle = '#fff'; c.fillText(q[2], x + c.measureText(q[0] + q[1]).width, y); });
    } else {
      var px = n * 0.3; c.fillStyle = T.bg;
      o.forEach(function (l, i) { var w = L.wid(l), y = y0 + i * step; c.beginPath(); c.roundRect((W - w) / 2 - px, y - n * 0.91, w + 2 * px, n * 1.24, n * 0.24); c.fill(); });
      c.fillStyle = T.fg; each(function (w, x, y) { L.text(w, x, y); });
    }
    return { ok: L.ok, spareX: spareX, spareY: spareY, size: n };
  }
  /** The part of the 9:16 thumbnail that matches a video's shape: 4:5 takes 285 to 1635. A video wider than 4:5 gets the 4:5 part
      on Deep Green, because cutting further would cut the words. */
  function fitTo(canvas, thumb, w, h) {
    canvas.width = w; canvas.height = h; var c = canvas.getContext('2d'), r = w / h; c.fillStyle = '#003B28'; c.fillRect(0, 0, w, h);
    if (r < 0.5625) { var hh = w / 0.5625; c.drawImage(thumb, 0, (h - hh) / 2, w, hh); return; }
    var ch = Math.min(H, W / Math.min(r, 0.8)), y = (H - ch) / 2, dh = h, dw = Math.min(w, h * W / ch); c.drawImage(thumb, 0, y, W, ch, (w - dw) / 2, 0, dw, dh);
  }
  function jpeg(canvas, q) { return new Promise(function (ok, no) { canvas.toBlob(function (b) { b ? ok(b) : no(new Error('This device couldn\u2019t save the picture.')); }, 'image/jpeg', q || 0.92); }); }

  function loadImg(url) { return new Promise(function (ok, no) { var i = new Image(); i.crossOrigin = 'anonymous'; i.onload = function () { ok(i); }; i.onerror = function () { no(new Error('That photo can\u2019t be opened here. Try a JPG or PNG.')); }; i.src = url; }); }
  function photo(file, maxBytes) {
    var u = URL.createObjectURL(file);
    return loadImg(u).then(function (i) { var side = 2160, q = 0.92;
      function go() { var k = Math.min(1, side / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
        return jpeg(c, q).then(function (b) { if (b.size <= maxBytes || side < 800) return { blob: b, w: c.width, h: c.height }; if (q > 0.8) q -= 0.08; else side = Math.round(side * 0.8); return go(); }); }
      return go(); }).finally(function () { URL.revokeObjectURL(u); });
  }

  var mbP = null;
  function mb() { return mbP || (mbP = import('/vendor/mediabunny-1.66.8.min.mjs').catch(function () { mbP = null; throw new Error('The video tools didn\u2019t load. Check your connection and try again.'); })); }
  var SILENT = { 1: [0x00, 0xc8, 0x00, 0x80, 0x23, 0x80], 2: [0x21, 0x00, 0x49, 0x90, 0x02, 0x19, 0x00, 0x23, 0x80] }; // one empty AAC-LC frame
  /** opt: {thumb: canvas or null, hold: seconds, size: [w, h] or null, paint(ctx, frame, w, h) to draw each frame ourselves (socialedit.js), maxBytes, onProgress(0..1), stop: () => bool}. Resolves {blob, w, h, dur, hold}. */
  async function video(file, opt) {
    var M = await mb(); if (typeof VideoEncoder === 'undefined') throw new Error('This browser can\u2019t prepare videos. Use an up-to-date Chrome, Edge or Safari.');
    var input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS }), out = null;
    try {
      var vt = await input.getPrimaryVideoTrack(), at = await input.getPrimaryAudioTrack(); if (!vt) throw new Error('There\u2019s no video in that file.');
      if (!(await vt.canDecode())) throw new Error('This browser can\u2019t read this video. Open AMA OS in Safari on the iPhone or Mac it came from, or save the video as an MP4 (H.264) first.');
      var dw = await vt.getDisplayWidth(), dh = await vt.getDisplayHeight(), k = Math.min(1, 1080 / Math.min(dw, dh), 1920 / Math.max(dw, dh)), w = Math.round(dw * k / 2) * 2, h = Math.round(dh * k / 2) * 2;
      var fw = w, fh = h; if (opt.size) { w = opt.size[0]; h = opt.size[1]; }
      var dur = await vt.computeDuration(), v0 = await vt.getFirstTimestamp(), hold = opt.thumb ? opt.hold : 0;
      var copy = null, silent = null, aSink = null, a0 = 0, aDur = 0, aCfg = null;
      if (at) { var codec = await at.getCodec(); aSink = codec ? new M.EncodedPacketSink(at) : null;
        var p0 = aSink ? await aSink.getFirstPacket() : null;
        if (codec === 'aac' && p0) { copy = true; aCfg = await at.getDecoderConfig(); aDur = p0.duration; a0 = p0.timestamp;
          // The hold is rounded to whole sound frames, so the empty sound at the start and the picture are exactly the same length.
          if (hold && aDur > 0) hold = Math.max(1, Math.ceil((hold + a0) / aDur - 1e-6)) * aDur - a0;
          var ch = await at.getNumberOfChannels(); silent = /mp4a\.40\.2$/.test(aCfg.codec) && SILENT[ch] ? new Uint8Array(SILENT[ch]) : null; }
        else if (p0) { if (!(await M.canEncodeAudio('aac')) || !(await at.canDecode())) throw new Error('This browser can\u2019t convert the sound in this video. Save it as an MP4 first, or try Chrome or Safari on a computer.'); }
        else at = null; }
      var total = Math.max(1, dur - v0 + hold), rate = Math.min(8e6, Math.floor((opt.maxBytes * 0.92 * 8) / total) - 200000); if (rate < 700000) throw new Error('This video is too long to fit under ' + Math.round(opt.maxBytes / 1048576) + ' MB. Trim it first.');
      if (!(await M.canEncodeVideo('avc', { width: w, height: h, bitrate: rate }))) throw new Error('This browser can\u2019t save MP4 video. Use Chrome, Edge or Safari on a phone or computer.');
      out = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var cx = cv.getContext('2d', { alpha: false });
      var vs = new M.CanvasSource(cv, { codec: 'avc', bitrate: rate, keyFrameInterval: 2 }); out.addVideoTrack(vs);
      var as = null; if (at) { as = copy ? new M.EncodedAudioPacketSource('aac') : new M.AudioBufferSource({ codec: 'aac', bitrate: 160000 }); out.addAudioTrack(as); }
      await out.start();
      var stopped = function () { if (opt.stop && opt.stop()) { var e = new Error('Stopped.'); e.stopped = true; throw e; } };
      var doVideo = async function () {
        if (hold) { fitTo(cv, opt.thumb, w, h); var n = Math.max(1, Math.round(hold * 30)); for (var i = 0; i < n; i++) await vs.add(i * hold / n, hold / n); }
        var sink = new M.CanvasSink(vt, { width: fw, height: fh, fit: 'fill', poolSize: 2 });
        for await (var f of sink.canvases()) { stopped(); var t = f.timestamp; if (t < 0) continue; if (opt.paint) opt.paint(cx, f.canvas, w, h); else cx.drawImage(f.canvas, 0, 0, w, h); await vs.add(t + hold, f.duration); if (opt.onProgress) opt.onProgress(Math.min(0.99, (t - v0) / Math.max(0.1, dur - v0))); }
        vs.close(); };
      var doAudio = async function () { if (!as) return; var meta = copy ? { decoderConfig: aCfg } : null;
        if (copy) { if (hold && silent) for (var q = 0, m = Math.round((hold + a0) / aDur); q < m; q++) { await as.add(new M.EncodedPacket(silent, 'key', q * aDur, aDur), meta); }
          for await (var p of aSink.packets()) { stopped(); if (p.timestamp + hold < -1e-9) continue; await as.add(p.clone({ timestamp: Math.max(0, p.timestamp + hold) }), meta); } }
        else { var first = true, bs = new M.AudioBufferSink(at);
          for await (var b of bs.buffers()) { stopped(); if (first) { first = false; var lead = Math.round((hold + Math.max(0, b.timestamp)) * b.buffer.sampleRate); if (lead > 0) await as.add(new AudioBuffer({ length: lead, numberOfChannels: b.buffer.numberOfChannels, sampleRate: b.buffer.sampleRate })); } await as.add(b.buffer); } }
        as.close(); };
      await Promise.all([doVideo(), doAudio()]); await out.finalize(); if (opt.onProgress) opt.onProgress(1);
      return { blob: new Blob([out.target.buffer], { type: 'video/mp4' }), w: w, h: h, dur: total, hold: hold };
    } catch (e) { if (out && out.state !== 'finalized') try { await out.cancel(); } catch (x) {} throw e; }
    finally { try { input.dispose(); } catch (x) {} }
  }
  window.AMA_SOCM = { W: W, H: H, TITLE_MAX: TITLE_MAX, TPL: TPL, EMOJI: EMOJI, emoSrc: emoSrc, emoLoad: emoLoad, fonts: fonts, fresh: fresh, lines: lines, quotes: quotes, draw: draw, fitTo: fitTo, jpeg: jpeg, photo: photo, loadImg: loadImg, video: video };
})();
