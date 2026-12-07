
/* AMA - Part 6. Record each child's membership and their own weekly rate.

   GoHighLevel stored a family's memberships as one string - "Ava - Gold,
   Leo - Kickstarter" - so nothing could say which child took which membership.
   That is why the enrolment sheet could not put one child per row.

   This writes, for each member in the order they were entered:
       Student n package       e.g. "Gold"
       Student n weekly rate   e.g. "48.75"

   The weekly rate is what that child is ACTUALLY charged, with the 25% family
   discount already applied, not the headline tier price. The joining form asks
   for student names in the same order, so student 1 on the joining form is
   always member 1 here. */
(function(){
  function q(k){ return document.querySelector('[data-q="' + k + '"]'); }

  document.addEventListener('click', function(e){
    if (!e.target || e.target.id !== 'agree') return;
    try {
      if (!state || !state.codes) return;

      /* recompute the charged rates so the discount is included */
      var parts = [];
      try { parts = priceOf(state.codes); } catch(err){ parts = []; }

      for (var i = 0; i < 4; i++){
        var code = state.codes[i];
        var pkgField  = q('student_' + (i + 1) + '_package');
        var rateField = q('student_' + (i + 1) + '_weekly_rate');

        var pkgName = (code && TIERS[code]) ? TIERS[code].name : '';
        var rate    = (code && parts[i] && typeof parts[i].charged === 'number')
                        ? parts[i].charged.toFixed(2) : '';

        if (pkgField)  setNative(pkgField,  pkgName);
        if (rateField) setNative(rateField, rate);
      }
    } catch(err){}
  }, true);
})();
