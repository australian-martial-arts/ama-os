
/* AMA - Auburn venue pricing.
   Auburn runs FIVE memberships. Four share their names with the other schools;
   "Gold +" (4 sessions a week) exists only at Auburn. Weekly rates are lower than
   the other venues; uniform and joining fees are identical, so the Rego Week
   promotion keeps working the same way.

     1 Per Week    $29/wk   uniform $130   joining $75
     Kickstarter   $49/wk   uniform $130   joining $75
     Gold          $59/wk   uniform  $65   joining $75
     Gold +        $69/wk   uniform  $65   joining $75      (Auburn only)
     Unlimited    $109/wk   uniform    -   joining   -

   25% off from the third member onwards, same rule as every other venue.
   Auburn has no EFC packages yet, so every Auburn recommendation still routes to
   the office as a manual billing task. That is handled by LINK_READY, not here. */
(function(){
  var AUBURN = { W:29, K:49, G:59, P:69, U:109 };
  var STD    = { W:35, K:59, G:65,        U:120 };
  var P_UNIFORM = 65, P_JOINING = 75;

  /* Add the Auburn-only tier. Object key order puts it last, so the option is
     moved into place under Gold further down. */
  if (!TIERS.P) TIERS.P = { name:"Gold +", rate:AUBURN.P, uniform:P_UNIFORM, joining:P_JOINING };

  function isAuburn(){
    var l = document.getElementById("loc");
    return !!l && l.value === "Auburn";
  }
  function promoOn(){
    var s = document.getElementById("promoSel");
    return !!(s && s.value);
  }

  function applyVenue(){
    var au = isAuburn();
    var src = au ? AUBURN : STD;
    ["W","K","G","U"].forEach(function(c){
      if (TIERS[c] && typeof src[c] === "number") TIERS[c].rate = src[c];
    });
    TIERS.P.rate = AUBURN.P;
    /* the promo block zeroes uniforms for W/K/G/U only, so keep Gold + in step */
    TIERS.P.uniform = promoOn() ? 0 : P_UNIFORM;
    syncOptions(au);
  }

  /* Gold + only exists at Auburn, so show it there and hide it everywhere else.
     Also refreshes every option's price label for the current venue. */
  function syncOptions(au){
    var sels = document.querySelectorAll("select.mem");
    for (var i = 0; i < sels.length; i++){
      var s = sels[i];
      var gold = null, plus = null;
      for (var j = 0; j < s.options.length; j++){
        var o = s.options[j];
        if (o.value === "G") gold = o;
        if (o.value === "P") plus = o;
        if (o.value && TIERS[o.value]){
          o.textContent = TIERS[o.value].name + " — $" + TIERS[o.value].rate + "/wk";
        }
      }
      if (plus){
        plus.hidden = !au;
        plus.disabled = !au;
        if (!au && s.value === "P") s.value = "";
        /* put Gold + directly after Gold rather than at the bottom of the list */
        if (gold && plus.previousElementSibling !== gold){
          gold.parentNode.insertBefore(plus, gold.nextSibling);
        }
      }
    }
  }

  /* Rebuild the member rows so the dropdowns redraw, keeping anything already typed. */
  function refresh(){
    var keep = [];
    document.querySelectorAll(".stu").forEach(function(d){
      keep.push({
        nm:  (d.querySelector(".snm")  || {}).value || "",
        age: (d.querySelector(".sage") || {}).value || "",
        mem: (d.querySelector(".mem")  || {}).value || ""
      });
    });
    applyVenue();
    if (typeof buildStudents === "function") buildStudents();
    applyVenue();
    var rows = document.querySelectorAll(".stu"), au = isAuburn();
    for (var i = 0; i < rows.length && i < keep.length; i++){
      var d = rows[i], k = keep[i];
      if (d.querySelector(".snm"))  d.querySelector(".snm").value  = k.nm;
      if (d.querySelector(".sage")) d.querySelector(".sage").value = k.age;
      var m = d.querySelector(".mem");
      if (m && k.mem && !(k.mem === "P" && !au)) m.value = k.mem;
    }
  }

  var loc = document.getElementById("loc");
  if (loc) loc.addEventListener("change", refresh);

  var cnt = document.getElementById("cnt");
  if (cnt) cnt.addEventListener("change", function(){ setTimeout(applyVenue, 0); });

  document.addEventListener("change", function(e){
    if (e.target && e.target.id === "promoSel") applyVenue();
  }, true);

  document.addEventListener("click", function(e){
    if (e.target && e.target.id === "calc") applyVenue();
  }, true);

  applyVenue();
})();
