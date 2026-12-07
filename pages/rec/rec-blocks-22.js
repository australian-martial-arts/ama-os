
/* AMA - Part 9.  "Referral $50 off", and the school promo gives the uniform only.
   Added 8 September 2026.  Additive - it changes none of the code above it.
   Delete this whole block to remove both changes.

   WHAT IT DOES

   1. Adds "Referral $50 off" to the Promotion running dropdown.

   2. When that offer is chosen, "Was this student referred by a current AMA
      member?" is forced to Yes, which makes the existing rule take over and
      the referrer's name becomes compulsory before Agree & send will fire.

   3. Corrects Due today:
        Referral $50 off  ->  uniform and joining fee as normal, minus $50,
                              plus the first week.  Weekly rate untouched.
        School Promo      ->  free uniform, joining fee as normal,
                              PLUS the first week.  No free week.
      Both of these were previously getting a free first week, because the
      earlier code treats every entry in the dropdown as a full promotion.

   4. Both offers submit an empty EFC link, so the page's own rule
        needs_manual_billing = link ? 'No' : 'Yes'
      sends them to the office to be billed by hand.

   5. Retires the duplicate "Rego Week" entry, leaving Registration Week.
*/
(function(){

var REFERRAL = "Referral $50 off";
var SCHOOL   = "School Promo Offer Free Uniform";
var DISCOUNT = 50;

/* uniform prices with no promotion running (P is Auburn's Gold +) */
var FULL_UNIFORM = { W:130, K:130, G:65, U:0, P:65 };

function promoValue(){
var s = document.getElementById("promoSel");
return s ? s.value : "";
}
function isReferral(){ return promoValue() === REFERRAL; }
function isSchool(){ return promoValue() === SCHOOL; }

/* ---------- 1. the dropdown option, and the label above it ---------- */

var n = 0;
var t = setInterval(function(){
var s = document.getElementById("promoSel");
if (s){
var have = false;
for (var i = 0; i < s.options.length; i++){ if (s.options[i].value === REFERRAL) have = true; }
if (!have){
var o = document.createElement("option");
o.value = REFERRAL;
o.text = REFERRAL;
s.appendChild(o);
}

/* one Registration Week only.  "Rego Week" was a second, hand-typed
   entry for the same offer, so it is retired.  If the Registration Week
   entry is ever missing (the PROMO custom value in GHL is empty), the
   old one is renamed instead of removed, so the offer never disappears. */
var hasReg = false;
for (var j = 0; j < s.options.length; j++){
if (s.options[j].value === "Registration Week") hasReg = true;
}
for (var k = s.options.length - 1; k >= 0; k--){
if (s.options[k].value === "Rego Week"){
if (hasReg){
if (s.value === "Rego Week") s.value = "Registration Week";
s.remove(k);
} else {
s.options[k].value = "Registration Week";
s.options[k].text = "Registration Week";
hasReg = true;
}
}
}

/* the old label promised a free week on every offer, which is no longer true */
var box = s.parentNode;
var span = box ? box.querySelector("label span") : null;
if (span) span.textContent = "(terms vary by offer - read Due today)";
clearInterval(t);
}
if (++n > 150){ clearInterval(t); }
}, 200);

/* ---------- 2. the referrer's name becomes compulsory ---------- */

function forceReferredBy(){
var yn = document.getElementById("refYN");
if (!yn) return;
if (isReferral() && yn.value !== "Yes"){
yn.value = "Yes";
var ev;
try { ev = new Event("change", { bubbles: true }); }
catch(err){ ev = document.createEvent("HTMLEvents"); ev.initEvent("change", true, false); }
yn.dispatchEvent(ev);
}
}

/* choosing the offer opens the name field straight away */
document.addEventListener("change", function(e){
if (!e.target) return;
if (e.target.id === "promoSel") setTimeout(forceReferredBy, 0);
if (e.target.id === "refYN") setTimeout(forceReferredBy, 0);
}, false);

/* and it cannot be left as No at the moment of sending.  This runs on
   document in the capture phase, so it lands before the existing check
   on the Agree button, which then demands the name. */
document.addEventListener("click", function(e){
if (e.target && e.target.id === "agree") forceReferredBy();
}, true);

/* ---------- 3. the uniform is NOT free on the referral offer ---------- */

function restoreUniforms(){
try {
for (var c in FULL_UNIFORM){
if (TIERS[c]) TIERS[c].uniform = FULL_UNIFORM[c];
}
} catch(err){}
}

/* registered last, so it runs after the two blocks that zero the uniforms
   and before the page works out the total */
document.addEventListener("click", function(e){
if (e.target && e.target.id === "calc" && isReferral()) restoreUniforms();
}, true);

document.addEventListener("change", function(e){
if (e.target && e.target.id === "promoSel" && isReferral()) restoreUniforms();
}, false);

/* ---------- 4. Due today ---------- */

document.addEventListener("click", function(e){
if (!e.target || e.target.id !== "calc") return;
setTimeout(function(){
try {
if (!isReferral() && !isSchool()) return;
if (!state || typeof state.upfront !== "number") return;

/* the earlier block leaves these behind: fees = uniform + joining,
   week = the first week's payment it decided to charge */
var fees = (typeof state.feesToday === "number") ? state.feesToday : state.upfront;
var week = (typeof state.weekly === "number") ? state.weekly : 0;

var off = isReferral() ? DISCOUNT : 0;
if (off > fees) off = fees;

var total = fees - off + week;
if (total < 0) total = 0;

state.feesToday = fees - off;
state.firstWeekToday = week;
state.upfront = total;

var tot = document.getElementById("uptot");
if (tot) tot.textContent = total === 0 ? "Nothing" : money(total);

var sub = document.getElementById("upsub");
if (!sub) return;

if (isReferral() && off === 0){
sub.innerHTML = "<strong>Referral offer.</strong> There is no uniform or joining fee on this " +
"membership, so the " + money(DISCOUNT) + " has nothing to come off. " +
"Due today is the first week " + money(week) +
". Weekly payments continue by direct debit. Bill this one manually.";
} else if (isReferral()){
sub.innerHTML = "<strong>Referral " + money(off) + " off.</strong> Uniform and joining fee " +
money(fees) + " less " + money(off) + " = " + money(fees - off) +
", plus the first week " + money(week) +
". Weekly payments continue by direct debit. Bill this one manually." +
(off < DISCOUNT ? " Only " + money(off) + " could be taken off - there is not " +
money(DISCOUNT) + " of uniform and joining fee on this membership." : "");
} else {
sub.innerHTML = "<strong>School Promo: free uniform.</strong> Joining fee " + money(fees) +
", plus the first week " + money(week) +
". The first week is not free on this offer. " +
"Weekly payments continue by direct debit. Bill this one manually.";
}
} catch(err){}
}, 40);
}, false);

/* ---------- 5. both offers go to manual billing ---------- */

var base = window.efcPromoLink;
window.efcPromoLink = function(loc, key){
if (isReferral() || isSchool()) return "";
return base ? base.apply(this, arguments) : "";
};

})();
