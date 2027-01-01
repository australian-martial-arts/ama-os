/* 29 Dec 2026 (Tate): with a special rate the family gets their own EFC payment link at these figures (joining form, switch
   join_efc_links), so the yellow note no longer says "no payment link, the office gets a task".
   2 Jan 2027 (Tate: "Fix all and deploy"): the links are on for every new family, so this is for all staff, and the referral,
   adjustment and "no payment link" messages no longer tell anyone to bill a new family by hand. Existing families keep the office
   messages. If join_efc_links is ever switched off again, take this back out. */
(function () {
  var existing = function () { var ex = document.getElementById('exist'); return !!(ex && ex.value === 'Yes'); };
  // new families: the referral, adjustment and "no payment link" messages (the page writes them up to 900ms after working out the figures)
  function tidy() {
    try {
      if (existing() || typeof state === 'undefined' || !state) return;
      var us = document.getElementById('upsub'); if (us && /by hand|manually/.test(us.textContent)) us.innerHTML = us.innerHTML.replace(/\s*(The office sets this payment up by hand|Bill this one manually)\./g, '');
      var box = document.getElementById('manual'); if (box && !state.special && (/by hand/.test(box.textContent) || !box.textContent.trim())) { box.innerHTML = ''; box.classList.add('hide'); }
    } catch (err) {}
  }
  document.addEventListener('click', function (e) { if (e.target && e.target.id === 'calc') [90, 270, 950].forEach(function (n) { setTimeout(tidy, n); }); }, false);
  document.addEventListener('click', function (e) {
    if (!e.target || e.target.id !== 'calc') return;
    setTimeout(function () {
      try {
        if (typeof state === 'undefined' || !state || !state.special) return;
        if (existing()) return; // existing family: the office message stays
        var box = document.getElementById('manual'); if (!box) return;
        var list = state.specialLines ? state.specialLines.map(function (x) { return String(x).replace(/</g, '&lt;'); }) : (state.specialTiers || [state.specialTier]).map(function (c) { var t = TIERS[c] || {}; return String(t.name || '').replace(/</g, '&lt;') + ' $' + Number(t.rate || 0).toFixed(2) + '/week'; });
        box.innerHTML = '<strong>Special rate' + (list.length > 1 ? 's' : '') + ': ' + list.join(', ') + '.</strong> ' +
          'The joining form goes out as normal. When the family submits it, they get their own payment link at these figures, ' +
          'by text and email as usual. Nothing for the office to set up.';
        box.classList.remove('hide');
      } catch (err) {}
    }, 80);
  }, false);
  // The office note: the special-rate code adds "MANUAL BILLING - do not use the standard EFC package." when Agree & send is pressed,
  // just before the page builds its summary. Registered after that code (once the page's blocks have run), in the same capture phase,
  // so the corrected note is what's saved.
  (window.__amaOsReady || Promise.resolve()).then(function () { setTimeout(function () {
    document.addEventListener('click', function (e) {
      try {
        if (!e.target || e.target.id !== 'agree') return;
        if (typeof state === 'undefined' || !state || !state.special || existing()) return;
        var n = document.getElementById('notes'); if (!n) return;
        n.value = n.value.replace('MANUAL BILLING - do not use the standard EFC package.', 'Payment: the family gets their own EFC link at these rates when they submit the joining form (AMA OS). Nothing to set up by hand.');
      } catch (err) {}
    }, true);
  }, 1500); }).catch(function () {});
})();
