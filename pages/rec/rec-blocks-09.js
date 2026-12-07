
/* AMA - promotion switch. Set the "Promotion Name" custom value to turn it on
   (e.g. "Registration Week"); clear it to turn it off.
   Offer is always the same: free uniform + first week free. */
const PROMO = ("Registration Week" || "").trim();
const AMA_NL = String.fromCharCode(10);
if (PROMO) {
  ["W","K","G","U"].forEach(function(c){ if(TIERS[c]) TIERS[c].uniform = 0; });
  document.addEventListener("click", function(e){
    if (!e.target || e.target.id !== "calc") return;
    setTimeout(function(){
      try {
        if (!state || typeof state.upfront !== "number") return;
                var t = document.getElementById('uptot');
        if (t) t.textContent = state.upfront === 0 ? 'Nothing' : money(state.upfront);
        var s = document.getElementById('upsub');
        if (s) s.textContent = PROMO + ': free uniform, and your first week is free (payments start in 7 days). Joining fee only today.';
      } catch(err){}
    }, 0);
  }, false);
  var _amaSetNative = setNative;
  setNative = function(el, val){
    try {
      var k = el && el.getAttribute ? el.getAttribute('data-q') : null;
      if (k === 'recommendation_summary') val = val + AMA_NL + 'Promotion: ' + PROMO;
      if (k === 'joining_link_params') val = val + '&promo=' + encodeURIComponent(PROMO);
    } catch(err){}
    return _amaSetNative(el, val);
  };
}
