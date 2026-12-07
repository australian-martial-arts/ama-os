
/* School Promo Offer Free Uniform — added 7 September 2026.

   Additive only. It changes none of the 1,271 lines above it.
   Delete this whole block to remove the offer.

   What it does:
     1. Adds "School Promo Offer Free Uniform" to the promotions dropdown.
     2. When that option is chosen, returns an empty EFC link. The page's
        own existing rule then takes over:
              needs_manual_billing = link ? 'No' : 'Yes'
        so efc_link submits blank and needs_manual_billing submits "Yes",
        and the office bills it by hand with the free uniform applied.

   Written this way on purpose: the standard promo link carries a joining
   fee that includes a uniform, so sending it for this offer would charge
   the family the wrong amount.
*/
(function(){
var LABEL = "School Promo Offer Free Uniform";

/* the dropdown is built by script after load, so wait for it */
var n = 0;
var t = setInterval(function(){
var s = document.getElementById("promoSel");
if (s){
var have = false;
for (var i = 0; i < s.options.length; i++){ if (s.options[i].value === LABEL) have = true; }
if (!have){
var o = document.createElement("option");
o.value = LABEL;
o.text = LABEL;
s.appendChild(o);
}
clearInterval(t);
}
if (++n > 150){ clearInterval(t); }
}, 200);

/* no link for this offer -> the page routes it to manual billing */
var base = window.efcPromoLink;
window.efcPromoLink = function(loc, key){
var s2 = document.getElementById("promoSel");
if (s2 && s2.value === LABEL){ return ""; }
return base ? base.apply(this, arguments) : "";
};
})();
