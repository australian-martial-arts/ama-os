
/* AMA - Part 5. Make "Due today" tell the truth.

   Checked against live EFC on 11 August 2026. On a normal membership EFC takes
   TWO payments on the day a family signs up:
       the uniform and joining fee, by debit or credit card
       the first week's payment, by bank account
   The pages were quoting only the first of those, so every family was told a
   figure lower than the one they were asked for at the payment step. Gold was
   quoted $140 and charged $205. Unlimited was quoted "Nothing" and charged $120.

   During a promotion EFC correctly takes the joining fee only and starts the
   weekly payments seven days later, so nothing is added in that case.

   If you change EFC so the first payment always starts in 7 days, set
   FIRST_WEEK_TAKEN_TODAY to false below and this reverts. Nothing else changes. */
(function(){
  var FIRST_WEEK_TAKEN_TODAY = true;

  /* One EFC package is misconfigured: single Unlimited on a promotion still
     takes a full week today instead of nothing. Every other promotion package
     is correct. Remove this list once that package is fixed in EFC. */
  var PROMO_STILL_CHARGES_FIRST_WEEK = ['U'];

  function promoName(){
    var s = document.getElementById('promoSel');
    return s ? s.value : '';
  }

  function firstWeekToday(){
    if (!FIRST_WEEK_TAKEN_TODAY) return 0;
    if (!state || typeof state.weekly !== 'number') return 0;
    if (promoName()){
      return (PROMO_STILL_CHARGES_FIRST_WEEK.indexOf(state.key) > -1) ? state.weekly : 0;
    }
    return state.weekly;
  }

  document.addEventListener('click', function(e){
    if (!e.target || e.target.id !== 'calc') return;
    setTimeout(function(){
      try {
        if (!state || typeof state.upfront !== 'number') return;

        var fees  = state.upfront;          /* uniform + joining, promo already applied */
        var week  = firstWeekToday();
        var total = fees + week;

        /* state.upfront is what travels to the joining page as the "Due today"
           figure, so it has to hold the true total. */
        state.upfront = total;
        state.feesToday = fees;
        state.firstWeekToday = week;

        var t = document.getElementById('uptot');
        if (t) t.textContent = total === 0 ? 'Nothing' : money(total);

        var s = document.getElementById('upsub');
        if (!s) return;

        if (promoName() && week === 0){
          s.textContent = promoName() + ': free uniform, and the first week is free. ' +
                          'Payments start in 7 days. Joining fee only today.';
        } else if (promoName() && week > 0){
          s.innerHTML = '<strong>' + promoName() + '</strong>, but this membership still ' +
                        'takes the first week today (' + money(week) + '). Free uniform applies.';
        } else if (fees === 0){
          s.textContent = 'The first week’s payment. No uniform or joining fee on this membership.';
        } else {
          s.textContent = 'Uniform and joining fee ' + money(fees) + ', plus the first week ' +
                          money(week) + '. Weekly payments continue by direct debit.';
        }
      } catch(err){}
    }, 10);
  }, false);
})();
