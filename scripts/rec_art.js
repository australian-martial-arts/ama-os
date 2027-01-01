/* 29 Dec 2026 (Tate: "add a martial art choice"): each family member picks their martial art next to their membership, so AMA OS
   can enrol them on the right EFC program and class group once the family has paid (_shared/efcenrol.ts). Sent with the joining
   link details as a=T,K,... (T Taekwondo, F Kung Fu, X Kickboxing, B BJJ). Mark's and Tate's logins first (ON_FOR). */
(function () {
  var ON_FOR = ['mark', 'tate'];
  var ARTS = [['T', 'Taekwondo'], ['F', 'Kung Fu'], ['X', 'Kickboxing'], ['B', 'BJJ']];
  function who() { try { return String((JSON.parse(localStorage.getItem('amaHubSession') || 'null') || {}).name || '').trim().split(/\s+/)[0].toLowerCase(); } catch (e) { return ''; } }
  function on() { return ON_FOR.indexOf(who()) >= 0 || ON_FOR.indexOf('*') >= 0; }
  function add() {
    if (!on()) return;
    [].forEach.call(document.querySelectorAll('#students .stu'), function (stu) {
      if (stu.querySelector('.art')) return;
      var mem = stu.querySelector('.mem'); if (!mem) return;
      var wrap = document.createElement('div'); wrap.style.marginTop = '10px';
      wrap.innerHTML = '<label style="font-weight:500">Martial art</label><select class="art">' + ARTS.map(function (a) { return '<option value="' + a[0] + '">' + a[1] + '</option>'; }).join('') + '</select>';
      mem.parentNode.parentNode.insertBefore(wrap, mem.parentNode.nextSibling);
    });
  }
  window.amaArts = function () { return [].map.call(document.querySelectorAll('#students .stu'), function (stu) { var a = stu.querySelector('.art'); return a ? a.value : ''; }); };
  /* 2 Jan 2027 (Tate): how often the family pays. Fortnightly goes with the joining link as fq=2: their EFC link takes two weeks at a time. */
  function every() {
    var st = document.getElementById('students'); if (!on() || !st || document.getElementById('amaEvery')) return;
    var w = document.createElement('div'); w.style.margin = '12px 0';
    w.innerHTML = '<label for="amaEvery" style="font-weight:500">Payments come out</label><select id="amaEvery"><option value="">Every week</option><option value="2">Every fortnight</option></select><label for="amaFrom" style="font-weight:500;margin-top:10px">Paid from</label><select id="amaFrom"><option value="">Bank account (direct debit)</option><option value="c">Credit card</option></select><div style="font-size:12.5px;margin-top:6px">Prices here stay weekly. Fortnightly takes two weeks at a time.</div>';
    st.parentNode.insertBefore(w, st.nextSibling);
  }
  window.amaEveryVal = function () { var e = document.getElementById('amaEvery'); return e ? e.value : ''; };
  window.amaFromVal = function () { var e = document.getElementById('amaFrom'); return e ? e.value : ''; };
  every();
  var box = document.getElementById('students');
  if (box) new MutationObserver(add).observe(box, { childList: true });
  add();
})();
