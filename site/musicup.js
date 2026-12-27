/* 27 Dec 2026 (Tate: "i need a better way to upload and faster, takes too long and if it reloads or moves it ends it"): music uploads for AMA OS.
   Runs apart from the Music screen, so moving around AMA OS doesn't stop it. The picked songs are copied into this browser (IndexedDB) first, so a
   reload or a closed tab carries on when AMA OS is next open here. Five songs go at once, songs already in the playlist (same name and size) are
   skipped, and a song that fails is tried again. One tab uploads at a time. */
(function () {
  'use strict';
  var AT_ONCE = 5, TRIES = 5, MAX = 52428800, AUDIO = /\.(mp3|m4a|aac|ogg|oga|wav|flac|opus)$/i, LISTF = /\.m3u8?$/i;
  var S = { api: null, items: [], files: {}, active: 0, running: false, urls: null, saving: 0, risky: false, t0: 0, sent0: 0, hide: false, wait: '' }, $ = function (i) { return document.getElementById(i); };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var sleep = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  var mb = function (n) { return n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : Math.max(1, Math.round(n / 1048576)) + ' MB'; };
  // the same key the server makes from a file name (_shared/music.ts keyOf), to match songs to the playlist files they're in
  function keyOf(name) { var m = String(name).match(/\.([A-Za-z0-9]{2,5})$/), b = String(name).replace(/\.[A-Za-z0-9]{2,5}$/, '').normalize('NFKD').replace(/[^A-Za-z0-9]/g, '').toLowerCase().slice(0, 120); return b ? b + (m ? '.' + m[1].toLowerCase() : '') : ''; }

  // ---------- kept in this browser ----------
  var dbp = null;
  function db() { return dbp || (dbp = new Promise(function (ok, no) { var r = indexedDB.open('amaos-music-up', 1); r.onupgradeneeded = function () { r.result.createObjectStore('q', { keyPath: 'id' }); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { dbp = null; no(r.error); }; })); }
  function tx(mode, f) { return db().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction('q', mode), q = f(t.objectStore('q')); t.oncomplete = function () { ok(q && q.result); }; t.onerror = t.onabort = function () { no(t.error); }; }); }); }
  var forget = function (it) { delete S.files[it.id]; it.gone = true; return tx('readwrite', function (s) { return s.delete(it.id); }).catch(function () {}); };
  async function keep(L) { S.saving++; try { for (var i = 0; i < L.length; i++) { var it = L[i]; if (it.gone) continue; await tx('readwrite', function (s) { return s.put({ id: it.id, n: it.n, list: it.list, name: it.name, size: it.size, type: it.type, blob: S.files[it.id] }); }); if (it.gone) await forget(it); } } catch (e) { S.risky = true; } S.saving--; draw(); }
  async function restore() { var L; try { L = await tx('readonly', function (s) { return s.getAll(); }); } catch (e) { return; }
    var have = {}; S.items.forEach(function (x) { have[x.id] = 1; }); L.sort(function (a, b) { return a.n - b.n; }).forEach(function (x) { if (have[x.id]) return; S.files[x.id] = x.blob; S.items.push({ id: x.id, n: x.n, list: x.list, name: x.name, size: x.size, type: x.type, st: 'wait', tries: 0, up: 0 }); }); }

  // ---------- sending ----------
  var waiting = function () { return S.items.filter(function (x) { return x.st === 'wait'; }); };
  // the same song going to two playlists: the first is sent, the others wait for it and are copied inside AMA OS
  var held = function (it) { if (LISTF.test(it.name)) return false; var k = keyOf(it.name); return S.items.some(function (x) { return x !== it && x.n < it.n && (x.st === 'wait' || x.st === 'up') && x.size === it.size && x.list !== it.list && keyOf(x.name) === k; }); };
  function kick() { if (S.running) { pump(); return; } S.running = true; S.t0 = 0; draw();
    var go = async function () { await restore(); if (waiting().length) await new Promise(function (ok) { S.idle = ok; pump(); }); };
    (navigator.locks ? navigator.locks.request('amaos-music-up', go) : go()).catch(function () {}).then(function () { S.running = false; S.idle = null; if (waiting().length) kick(); else done(); }); }
  function pump() { if (!S.idle) return; if (!S.t0) { S.t0 = Date.now(); S.sent0 = sent(); } var it;
    while (S.active < AT_ONCE && (it = waiting().filter(function (x) { return !(x.after > Date.now()) && !held(x); })[0])) { it.st = 'up'; S.active++; one(it).then(function () { S.active--; pump(); }); }
    if (!S.active) { if (waiting().length) setTimeout(pump, 1000); else { var f = S.idle; S.idle = null; f(); } } draw(); }
  // links for the next songs, a batch at a time (asking song by song was half the wait)
  async function link(it) { while (!it.url && !it.skip && !it.no) { if (S.urls) { await S.urls; continue; }
      S.urls = (async function () { var B = [it].concat(waiting().filter(function (x) { return x !== it && x.list === it.list && !x.url && !held(x); })).slice(0, 20), r = null;
        try { r = await S.api('amaos-conn', { act: 'musups', list: it.list, files: B.map(function (x) { return { name: x.name, size: x.size }; }) }); } catch (e) {}
        if (!r || !r.ok) { if (r && r.signedOut) { S.wait = 'Paused: sign in to AMA OS again to carry on.'; } throw new Error((r && r.error) || 'No answer from AMA OS'); }
        S.wait = ''; B.forEach(function (x, i) { var u = (r.files || [])[i] || {}; if (u.skip) x.skip = true; else if (u.url) x.url = u.url; else x.no = u.error || 'Refused'; }); })();
      try { await S.urls; } finally { S.urls = null; } } }
  function put(it) { return new Promise(function (ok, no) { var x = new XMLHttpRequest(), last = Date.now(), t = setInterval(function () { if (Date.now() - last > 60000) x.abort(); }, 5000), end = function (e) { clearInterval(t); it.xhr = null; if (e) no(e); else ok(); };
    it.xhr = x; x.open('PUT', it.url); x.setRequestHeader('Content-Type', LISTF.test(it.name) ? 'text/plain' : it.type || 'audio/mpeg'); x.setRequestHeader('cache-control', 'max-age=31536000'); x.setRequestHeader('x-upsert', 'true');
    x.upload.onprogress = function (e) { last = Date.now(); it.up = Math.min(it.size, e.loaded); draw(); }; x.onload = function () { end(x.status < 300 ? null : new Error('Error ' + x.status)); }; x.onerror = function () { end(new Error('No internet')); }; x.onabort = function () { end(new Error('It got stuck')); }; x.send(S.files[it.id]); }); }
  async function one(it) { try { await link(it); if (it.gone) return; if (it.no) { it.st = 'bad'; it.err = it.no; it.up = 0; await forget(it); return; }
      if (it.skip) it.st = 'skip'; else { await put(it); it.st = 'done'; } if (LISTF.test(it.name)) { var fr = await S.api('amaos-conn', { act: 'musfill', list: it.list }); if (!fr || !fr.ok) throw new Error((fr && fr.error) || 'No answer from AMA OS'); tell(); } it.up = it.size; await forget(it); }
    catch (e) { if (it.gone) return; it.url = ''; it.up = 0; var off = !navigator.onLine || S.wait; if (!off) it.tries++; it.err = e && e.message; it.after = Date.now() + (off ? 10000 : [2000, 5000, 15000, 30000][it.tries - 1] || 30000); it.st = it.tries >= TRIES ? 'bad' : 'wait'; } } // a failed song stays in the browser, for Try again or the next reload
  window.addEventListener('online', function () { waiting().forEach(function (x) { x.after = 0; }); pump(); });
  function tell() { try { window.dispatchEvent(new Event('amaos-music')); } catch (e) {} }
  function done() { tell(); draw(); }
  function stop() { S.items.forEach(function (x) { if (x.st === 'wait' || x.st === 'up' || x.st === 'bad') { x.st = 'off'; var h = x.xhr; forget(x); if (h) h.abort(); } }); S.items = []; pump(); tell(); draw(); }
  window.addEventListener('beforeunload', function (e) { if (S.items.some(function (x) { return x.st === 'wait' || x.st === 'up'; }) && (S.saving || S.risky)) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- picking: any mix of songs, folders and playlist files ----------
  async function plan(files) { var F = Array.prototype.filter.call(files, function (f) { return f.name[0] !== '.'; }), P = F.filter(function (f) { return LISTF.test(f.name); }), A = F.filter(function (f) { return AUDIO.test(f.name); }), big = A.filter(function (f) { return f.size > MAX; }); A = A.filter(function (f) { return f.size <= MAX && f.size > 0; });
    var out = { lists: [], big: big.map(function (f) { return f.name; }), loose: [] }, used = {}, by = {}; A.forEach(function (f) { by[keyOf(f.name)] = f; });
    for (var i = 0; i < P.length; i++) { var t = await P[i].text(), m = t.match(/#EXTPLAYLIST:(.+)/), keys = [], seen = {}; t.split(/\r?\n/).forEach(function (l) { l = l.trim(); if (!l || l[0] === '#') return; var k = keyOf(l.split(/[\\/]/).pop()); if (k && !seen[k]) { seen[k] = 1; keys.push(k); } });
      var songs = keys.filter(function (k) { return by[k]; }).map(function (k) { used[k] = 1; return by[k]; }); out.lists.push({ name: (m ? m[1] : P[i].name.replace(LISTF, '')).trim(), file: P[i], songs: songs, missing: keys.filter(function (k) { return !by[k]; }) }); }
    var rest = Object.keys(by).filter(function (k) { return !used[k]; }).map(function (k) { return by[k]; });
    if (out.lists.length === 1) { out.lists[0].songs = out.lists[0].songs.concat(rest); out.lists[0].extra = rest.length; } else if (out.lists.length) out.loose = rest.map(function (f) { return f.name; }); else if (rest.length) { var d = String(rest[0].webkitRelativePath || rest[0]._dir || '').split('/'); out.lists.push({ name: d.length > 1 ? d[d.length - 2] : '', file: null, songs: rest, missing: [] }); }
    return out; }
  // files dropped on the page, folders opened up
  async function dropped(dt) { var E = Array.prototype.map.call(dt.items || [], function (i) { return i.webkitGetAsEntry && i.webkitGetAsEntry(); }).filter(Boolean), out = []; if (!E.length) return Array.prototype.slice.call(dt.files);
    var walk = async function (e, dir) { if (e.isFile) { var f = await new Promise(function (ok, no) { e.file(ok, no); }); try { f._dir = dir; } catch (x) {} out.push(f); return; } var r = e.createReader(), L; do { L = await new Promise(function (ok, no) { r.readEntries(ok, no); }); for (var i = 0; i < L.length; i++) await walk(L[i], dir + e.name + '/'); } while (L.length); };
    for (var i = 0; i < E.length; i++) await walk(E[i], ''); return out; }
  function add(lists) { if (!S.running) S.items = S.items.filter(function (x) { return x.st === 'bad'; }); var now = Date.now(), n = 0, N = [];
    lists.forEach(function (l) { (l.file ? [l.file] : []).concat(l.songs).forEach(function (f) { var it = { id: now + '-' + (n++) + '-' + Math.random().toString(36).slice(2, 7), n: now + n / 1e4, list: l.name, name: f.name, size: f.size, type: f.type, st: 'wait', tries: 0, up: 0 }; S.files[it.id] = f; S.items.push(it); N.push(it); }); });
    S.hide = false; try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {} keep(N); kick(); }

  // ---------- the progress box, on every AMA OS screen ----------
  function sent() { return S.items.reduce(function (a, x) { return a + (x.st === 'skip' ? 0 : x.up); }, 0); }
  var dt = 0; function draw() { if (!dt) dt = setTimeout(function () { dt = 0; paint(); }, 200); }
  function paint() { var L = S.items.filter(function (x) { return x.st !== 'off'; }), songs = L.filter(function (x) { return !LISTF.test(x.name); }), box = $('muUp'); if (!L.length || S.hide) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.id = 'muUp'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Music upload'); box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:9400;width:min(340px,calc(100vw - 32px));background:var(--panel,#fff);color:var(--ink,#15241b);border:1px solid var(--line-2,#d3dcd6);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.18);padding:12px 14px;font-size:14px'; document.body.appendChild(box);
      box.innerHTML = '<b data-t style="display:block;font-size:15px"></b><div style="height:6px;border-radius:3px;background:var(--line,#e1e7e3);margin:8px 0;overflow:hidden"><i data-b style="display:block;height:100%;background:#22a050;transition:width .3s"></i></div><div data-s style="color:var(--ink-2,#4d5f54);font-variant-numeric:tabular-nums"></div><details data-d hidden style="margin-top:6px"><summary style="cursor:pointer;color:var(--err,#c0392b)"></summary><p style="margin:4px 0;max-height:120px;overflow:auto;font-size:13px"></p></details><div style="display:flex;gap:6px;justify-content:flex-end;margin-top:8px"><button type="button" class="chip" data-r style="margin:0">Try again</button><button type="button" class="chip" data-x style="margin:0"></button></div>';
      box.querySelector('[data-r]').onclick = function () { S.items.forEach(function (x) { if (x.st === 'bad' && !x.no) { x.st = 'wait'; x.tries = 0; x.after = 0; } }); kick(); };
      box.querySelector('[data-x]').onclick = function () { var on = S.items.some(function (x) { return x.st === 'wait' || x.st === 'up'; }); if (on) { if (confirm('Stop uploading? Songs already in stay in.')) stop(); return; } S.items.filter(function (x) { return x.st === 'bad'; }).forEach(forget); S.items = []; S.hide = true; paint(); }; }
    var q = function (a) { return box.querySelector('[data-' + a + ']'); }, busy = L.some(function (x) { return x.st === 'wait' || x.st === 'up'; }), ok = songs.filter(function (x) { return x.st === 'done'; }).length, sk = songs.filter(function (x) { return x.st === 'skip'; }).length, bad = L.filter(function (x) { return x.st === 'bad'; });
    var tot = L.reduce(function (a, x) { return a + x.size; }, 0), up = L.reduce(function (a, x) { return a + (x.st === 'bad' ? x.size : x.up); }, 0), sec = (Date.now() - S.t0) / 1000, rate = S.t0 && sec > 8 ? (sent() - S.sent0) / sec : 0, left = rate > 1000 ? (tot - up) / rate : 0;
    q('t').textContent = busy ? 'Uploading music' : bad.length ? bad.length + (bad.length === 1 ? ' song' : ' songs') + ' didn\u2019t upload' : 'Music uploaded'; q('b').style.width = (tot ? up * 100 / tot : 0) + '%';
    q('s').textContent = busy ? (S.wait || (!navigator.onLine ? 'No internet. It carries on when you\u2019re back.' : (ok + sk) + ' of ' + songs.length + ' songs, ' + mb(up) + ' of ' + mb(tot) + (left ? ', ' + (left < 60 ? 'under a minute' : 'about ' + Math.ceil(left / 60) + ' min') + ' left' : '') + '.')) + (S.saving || S.risky ? ' Keep this tab open' + (S.saving ? ' for a moment.' : '.') : ' You can move around or reload.') : ok + (ok === 1 ? ' song' : ' songs') + ' added' + (sk ? ', ' + sk + ' already in AMA OS' : '') + '.';
    q('d').hidden = !bad.length; q('d').querySelector('summary').textContent = 'Which ones'; q('d').querySelector('p').innerHTML = bad.map(function (x) { return esc(x.name + ' (' + (x.err || 'failed') + ')'); }).join('<br>'); q('r').hidden = busy || !bad.some(function (x) { return !x.no; }); q('x').textContent = busy ? 'Stop' : 'Close'; }
  window.AMA_MUUP = { start: function (api) { if (S.api) return; S.api = api; if (!window.indexedDB) { S.risky = true; return; } tx('readonly', function (s) { return s.count(); }).then(function (n) { if (n) kick(); }).catch(function () {}); }, plan: plan, keyOf: keyOf, dropped: dropped, add: add, mb: mb };
})();
