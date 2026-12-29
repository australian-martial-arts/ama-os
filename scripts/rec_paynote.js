/* 29 Dec 2026 (Tate): with a special rate the family now gets their own EFC payment link at these figures (joining form, switch
   join_efc_links), so the yellow note no longer says "no payment link, the office gets a task". Preview on Mark's and Tate's logins
   first (Mark's rule for anything staff will see); add names to ON_FOR once Mark says. Existing families keep the office message. */
(function () {
  var ON_FOR = ['mark', 'tate'];
  function who() { try { return String((JSON.parse(localStorage.getItem('amaHubSession') || 'null') || {}).name || '').trim().split(/\s+/)[0].toLowerCase(); } catch (e) { return ''; } }
  document.addEventListener('click', function (e) {
    if (!e.target || e.target.id !== 'calc') return;
    setTimeout(function () {
      try {
        if (ON_FOR.indexOf(who()) < 0 && ON_FOR.indexOf('*') < 0) return;
        if (typeof state === 'undefined' || !state || !state.special) return;
        var ex = document.getElementById('exist'); if (ex && ex.value === 'Yes') return; // existing family: the office message stays
        var box = document.getElementById('manual'); if (!box) return;
        var t = TIERS[state.specialTier] || {}, rate = Number(t.rate || 0);
        box.innerHTML = '<strong>Special rate: ' + String(t.name || '').replace(/</g, '&lt;') + ' at $' + rate.toFixed(2) + '/week.</strong> ' +
          'The joining form goes out as normal. When the family submits it, they get their own payment link at these figures, ' +
          'by text and email as usual. Nothing for the office to set up.' +
          '<div style="margin-top:6px;font-size:12px;opacity:.75">Preview for Mark and Tate. True for every family once the joining form\u2019s own EFC links are switched on (Testing \u203a Checks).</div>';
        box.classList.remove('hide');
      } catch (err) {}
    }, 80);
  }, false);
})();
