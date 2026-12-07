
/* AMA - Part 7. Record the family-level facts, 12 August 2026.

   The enrolment tracker has four columns that nothing was filling, because
   GoHighLevel had no field to put them in:

       Family size        how many members enrolled together
       Family weekly      the family's total weekly payment, discount applied
       Family due today   the true amount EFC collects on the day
       Promotion          which promotion was applied, or "None"

   Those four contact fields now exist and are on the recommendation intake
   form. This writes them at the same moment Part 6 writes each child's
   membership - when the staff member clicks Agree - so one enrolment produces
   one consistent set of numbers.

   state.weekly and state.upfront are the page's own figures. state.upfront has
   already been corrected by Part 5 to include the first week, so the sheet
   records the same number the family was shown and the same number EFC takes. */
(function(){
  function q(k){ return document.querySelector('[data-q="' + k + '"]'); }

  /* setNative is defined by the base page. Fall back to a local version so this
     block still works if it is ever pasted on its own. */
  function put(el, val){
    if (!el) return;
    if (typeof setNative === 'function') { setNative(el, val); return; }
    var d = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
    if (d && d.set) { d.set.call(el, val); } else { el.value = val; }
    el.dispatchEvent(new Event('input',  { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function money(n){ return (typeof n === 'number') ? n.toFixed(2) : ''; }

  document.addEventListener('click', function(e){
    if (!e.target || e.target.id !== 'agree') return;
    try {
      if (!state || !state.codes) return;

      var n = 0;
      for (var i = 0; i < 4; i++){ if (state.codes[i]) n++; }

      var sel   = document.getElementById('promoSel');
      var promo = (sel && sel.value) ? sel.value : 'None';

      put(q('family_size'),      String(n));
      put(q('family_weekly'),    money(state.weekly));
      put(q('family_due_today'), money(state.upfront));
      put(q('promotion'),        promo);
    } catch(err){}
  }, true);
})();
