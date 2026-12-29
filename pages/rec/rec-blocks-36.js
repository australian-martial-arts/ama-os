/* Special rates (management only). 29 Dec 2026 (Tate: "should be easier to give discounts for each program"): one row per program,
   each with its own weekly price (a dollar amount, or a percentage off such as "20%"), joining fee and uniform. Blank means normal.
   No pop-ups: the tool re-runs Calculate on every change, so what's missing shows as a quiet line in the panel. */
/* Preview: the per-program panel shows on Mark's and Tate's logins first (Mark's rule for changes staff see); other managers keep the
   one-program panel until Mark OKs it, then add "*" to SP_NEW_FOR. */
var SP_NEW_FOR = ["mark", "tate"];
var SP_NEW = (function () { try { var f = String((JSON.parse(localStorage.getItem("amaHubSession") || "null") || {}).name || "").trim().split(/\s+/)[0].toLowerCase(); return SP_NEW_FOR.indexOf(f) >= 0 || SP_NEW_FOR.indexOf("*") >= 0; } catch (e) { return false; } })();
if (!SP_NEW) !function(){var e="";try{var t=JSON.parse(localStorage.getItem("amaHubSession")||"null");t&&t.name&&(!t.exp||t.exp>Date.now())&&(e=String(t.name).trim())}catch(e){}if(!(["mark","sarah","busra"].indexOf(e.toLowerCase().split(" ")[0])<0&&!function(){try{return!!(JSON.parse(localStorage.getItem("amaHubSession")||"null")||{}).mgmt}catch(e){return!1}}())){var a={},i=null,n=document.createElement("style");n.textContent="#spBox{border:2px dashed #ffd200;border-radius:12px;padding:12px 14px;margin:14px 0;background:rgba(255,210,0,.06)}#spBox h4{margin:0 0 6px;font-size:15px}#spBox .sp-row{display:flex;gap:10px;flex-wrap:wrap;margin-top:8px}#spBox label{display:flex;flex-direction:column;font-size:12px;gap:3px;flex:1;min-width:120px}#spBox input,#spBox select{padding:8px;border-radius:8px;border:1px solid #bbb;font:inherit;font-size:14px}#spBox .sp-note{font-size:12px;opacity:.8;margin-top:8px}#spBox .sp-on{display:flex;flex-direction:row;align-items:center;gap:8px;font-size:14px;font-weight:700}#spFields.hide{display:none}#spMsg{font-size:13px;color:#8a4b12;margin-top:8px;font-weight:600}#spMsg:empty{display:none}",document.head.appendChild(n),document.addEventListener("click",(function(e){if(e.target&&"calc"===e.target.id&&(s(),m())){var t=p("spTier").value,n=c("spRate");var spM=null===n||n<=0?"Enter the special weekly rate to apply it.":String(p("spWhy").value||"").trim()?"":"Add the reason (office only) to apply it.";if(window.__spMsg&&window.__spMsg(spM),spM)return e.stopImmediatePropagation(),void e.preventDefault();l(t),i=t,TIERS[t].name=String(p("spName").value||"").trim()||a[t].name+" Special Rate",TIERS[t].rate=n;var r=c("spJoin"),o=c("spUni");TIERS[t].joining=null===r?a[t].joining:r,TIERS[t].uniform=null===o?a[t].uniform:o,setTimeout((function(){try{state.linkReady=!1,state.special=!0,state.specialTier=t;var e=p("manual");e&&(e.innerHTML="<strong>Special rate: "+TIERS[t].name+" at $"+n.toFixed(2)+"/week.</strong> The joining form goes out as normal with these figures. There is no payment link: the office gets a task to set billing up by hand.",e.classList.remove("hide"))}catch(e){}}),0)}}),!0),document.addEventListener("click",(function(t){if(t.target&&"agree"===t.target.id&&m()&&state&&state.special)try{state.linkReady=!1;var i=document.querySelector('[data-q="efc_link"]');i&&setNative(i,"");var n=state.specialTier||p("spTier").value,r=p("notes"),o="SPECIAL RATE approved by "+e+": "+TIERS[n].name+" $"+Number(TIERS[n].rate).toFixed(2)+"/week (normal "+a[n].name+" $"+a[n].rate+"/week), joining $"+TIERS[n].joining+", uniform $"+TIERS[n].uniform+". Reason: "+String(p("spWhy").value||"").trim()+". MANUAL BILLING - do not use the standard EFC package.";r&&r.value.indexOf("SPECIAL RATE approved")<0&&(r.value=(r.value?r.value.trim()+"\n":"")+o)}catch(e){}}),!0);var r=0,o=setInterval((function(){(d()||++r>40)&&clearInterval(o)}),250)}function l(e){!a[e]&&TIERS[e]&&(a[e]={name:TIERS[e].name,rate:TIERS[e].rate,uniform:TIERS[e].uniform,joining:TIERS[e].joining})}function s(){if(i){var e=a[i];TIERS[i].name=e.name,TIERS[i].rate=e.rate,TIERS[i].uniform=e.uniform,TIERS[i].joining=e.joining,i=null}}function p(e){return document.getElementById(e)}function c(e){var t=parseFloat(String((p(e)||{}).value||"").replace(/[^0-9.]/g,""));return isNaN(t)?null:t}function d(){var t=p("calc");if(!t||p("spBox")||"undefined"==typeof TIERS)return!1;var i=document.createElement("div");if(i.id="spBox",i.innerHTML='<h4>Special rate (management only)</h4><label class="sp-on"><input type="checkbox" id="spOn"> Use a special rate for this family</label><div id="spFields" class="hide"><div class="sp-row"><label>Program<select id="spTier">'+Object.keys(TIERS).map((function(e){return l(e),'<option value="'+e+'"'+("K"===e?" selected":"")+">"+a[e].name+" (normally $"+a[e].rate+"/wk)</option>"})).join("")+'</select></label><label>Name shown to the family<input id="spName" type="text"></label></div><div class="sp-row"><label>Weekly rate ($)<input id="spRate" type="text" inputmode="decimal" placeholder="e.g. 45"></label><label>Joining fee ($)<input id="spJoin" type="text" inputmode="decimal"></label><label>Uniform ($)<input id="spUni" type="text" inputmode="decimal"></label></div><div class="sp-row"><label>Reason (office only, not shown to the family)<input id="spWhy" type="text" placeholder="Why this family gets a special rate"></label></div><div class="sp-note">Applies to every member on this program. No payment link is sent: the office gets a manual billing task with these figures. Approved by '+e+".</div><div id=\"spMsg\" role=\"status\"></div></div>",t.parentNode.insertBefore(i,t),"function"==typeof efcLink&&!efcLink.amaSpecial){var n=efcLink;window.efcLink=function(){try{if(m()&&state&&state.special)return""}catch(e){}return n.apply(this,arguments)},window.efcLink.amaSpecial=!0}return window.__spMsg=function(x){var q=p("spMsg");q&&(q.textContent=x||"")},u(),p("spOn").addEventListener("change",(function(){p("spFields").classList.toggle("hide",!this.checked),this.checked||s()})),p("spTier").addEventListener("change",u),!0}function u(){var e=p("spTier").value;l(e),p("spName").value=a[e].name+" Special Rate",p("spJoin").value=a[e].joining,p("spUni").value=a[e].uniform,p("spRate").value=""}function m(){return p("spOn")&&p("spOn").checked}}();
SP_NEW && !function () {
  var me = "";
  try { var hs = JSON.parse(localStorage.getItem("amaHubSession") || "null"); if (hs && hs.name && (!hs.exp || hs.exp > Date.now())) me = String(hs.name).trim(); } catch (e) {}
  var mgmt = false; try { mgmt = !!(JSON.parse(localStorage.getItem("amaHubSession") || "null") || {}).mgmt; } catch (e) {}
  if (["mark", "sarah", "busra"].indexOf(me.toLowerCase().split(" ")[0]) < 0 && !mgmt) return;

  var orig = {}, applied = [];
  function $(id) { return document.getElementById(id); }
  function on() { return $("spOn") && $("spOn").checked; }
  function keep(c) { if (!orig[c] && TIERS[c]) orig[c] = { name: TIERS[c].name, rate: TIERS[c].rate, uniform: TIERS[c].uniform, joining: TIERS[c].joining }; }
  function restore() { applied.forEach(function (c) { var o = orig[c]; TIERS[c].name = o.name; TIERS[c].rate = o.rate; TIERS[c].uniform = o.uniform; TIERS[c].joining = o.joining; }); applied = []; }
  function num(id) { var v = String(($(id) || {}).value || "").trim(); if (!v) return null; var n = parseFloat(v.replace(/[^0-9.]/g, "")); return isNaN(n) ? NaN : n; }
  function weekly(c) { // "45" or "$45" = that price; "20%" = 20% off the normal price
    var v = String(($("spRate_" + c) || {}).value || "").trim(); if (!v) return null;
    var n = parseFloat(v.replace(/[^0-9.]/g, "")); if (isNaN(n)) return NaN;
    return /%/.test(v) ? Math.round(orig[c].rate * (100 - n)) / 100 : n;
  }
  function m2(n) { return "$" + Number(n).toFixed(2); }
  function msg(t) { var q = $("spMsg"); if (q) q.textContent = t || ""; }
  function rows() { var ch = chosen(); return Object.keys(TIERS).filter(function (c) { return ch[c]; }).filter(function (c) { return weekly(c) !== null || num("spJoin_" + c) !== null || num("spUni_" + c) !== null; }); }
  function chosen() { var s = {}; [].forEach.call(document.querySelectorAll(".mem"), function (x) { if (x.value) s[x.value] = 1; }); return s; }

  var css = document.createElement("style");
  css.textContent = "#spBox{border:1px solid #e3d9a6;border-radius:12px;padding:14px 16px;margin:14px 0;background:#fffbea}" +
    "#spBox h4{margin:0 0 4px;font-size:15px}#spBox .sp-on{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;cursor:pointer}" +
    "#spFields.hide{display:none}#spTbl{width:100%;border-collapse:collapse;margin-top:10px;font-size:14px}" +
    "#spTbl th{text-align:left;font-size:12px;font-weight:500;color:#6b6b6b;padding:0 6px 6px}#spTbl td{padding:4px 6px;vertical-align:middle}" +
    "#spTbl td.p{font-weight:600}#spTbl td.p small{display:block;font-weight:400;color:#6b6b6b;font-size:12px}" +
    "#spTbl tr.dim td.p{opacity:.55}#spTbl input{width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid #c9c9c9;font:inherit;font-size:14px}" +
    "#spTbl .now{font-size:12px;color:#1e6b3a;white-space:nowrap}#spBox label.why{display:flex;flex-direction:column;font-size:12px;gap:4px;margin-top:10px}" +
    "#spBox label.why input{padding:8px;border-radius:8px;border:1px solid #c9c9c9;font:inherit;font-size:14px}" +
    "#spBox .sp-note{font-size:12px;color:#6b6b6b;margin-top:8px}#spMsg{font-size:13px;color:#8a4b12;margin-top:8px;font-weight:600}#spMsg:empty{display:none}" +
    "@media (max-width:560px){#spTbl th:nth-child(n+3),#spTbl td:nth-child(n+3){display:none}}";
  document.head.appendChild(css);

  function preview() { // the price each row comes to, beside it
    Object.keys(TIERS).forEach(function (c) {
      var w = weekly(c), out = $("spNow_" + c), tr = $("spRow_" + c); if (!out) return;
      out.textContent = w === null ? "" : isNaN(w) || w <= 0 ? "check the price" : m2(w) + "/wk";
      if (tr) tr.style.display = chosen()[c] ? "" : "none"; // only the programs this family is getting
    });
    var none = !Object.keys(chosen()).length, e = $("spNone"); if (e) e.style.display = none ? "" : "none"; if ($("spTbl")) $("spTbl").style.display = none ? "none" : "";
  }

  function build() {
    var calc = $("calc"); if (!calc || $("spBox") || typeof TIERS === "undefined") return false;
    Object.keys(TIERS).forEach(keep);
    var box = document.createElement("div"); box.id = "spBox";
    box.innerHTML = '<h4>Special rates (management only)</h4><label class="sp-on"><input type="checkbox" id="spOn"> Give this family special rates</label>' +
      '<div id="spFields" class="hide"><table id="spTbl"><thead><tr><th>Program</th><th>Weekly price</th><th>Joining</th><th>Uniform</th><th></th></tr></thead><tbody>' +
      Object.keys(TIERS).map(function (c) {
        var o = orig[c];
        return '<tr id="spRow_' + c + '"><td class="p">' + o.name + '<small>normally $' + o.rate + '/wk</small></td>' +
          '<td><input id="spRate_' + c + '" type="text" inputmode="decimal" placeholder="e.g. 45 or 20%"></td>' +
          '<td><input id="spJoin_' + c + '" type="text" inputmode="decimal" placeholder="$' + o.joining + '"></td>' +
          '<td><input id="spUni_' + c + '" type="text" inputmode="decimal" placeholder="$' + o.uniform + '"></td>' +
          '<td class="now" id="spNow_' + c + '"></td></tr>';
      }).join("") + '</tbody></table>' +
      '<p id="spNone" class="sp-note" style="display:none">Choose a membership for each member above, then their programs show here.</p>' + '<label class="why">Reason (office only, not shown to the family)<input id="spWhy" type="text" placeholder="Why this family gets special rates"></label>' +
      '<div class="sp-note">Leave a box blank to keep the normal price. A rate applies to every member on that program. Approved by ' + me + '.</div>' +
      '<div id="spMsg" role="status"></div></div>';
    calc.parentNode.insertBefore(box, calc);
    if (typeof efcLink === "function" && !efcLink.amaSpecial) { var f = efcLink; window.efcLink = function () { try { if (on() && state && state.special) return ""; } catch (e) {} return f.apply(this, arguments); }; window.efcLink.amaSpecial = true; }
    $("spOn").addEventListener("change", function () { $("spFields").classList.toggle("hide", !this.checked); if (!this.checked) { restore(); msg(""); } preview(); });
    box.addEventListener("input", preview);
    document.addEventListener("change", function (e) { if (e.target && e.target.classList && e.target.classList.contains("mem")) preview(); });
    preview();
    return true;
  }

  // Calculate: put the special prices in before the page works out the totals
  document.addEventListener("click", function (e) {
    if (!e.target || e.target.id !== "calc") return;
    restore();
    if (!on()) return;
    var list = rows(), bad = list.filter(function (c) { var w = weekly(c), j = num("spJoin_" + c), u = num("spUni_" + c); return (w !== null && (isNaN(w) || w <= 0)) || (j !== null && isNaN(j)) || (u !== null && isNaN(u)); });
    var why = String(($("spWhy") || {}).value || "").trim();
    var stop = !list.length ? "Enter a special price for at least one program, or untick special rates." : bad.length ? "Check the price for " + bad.map(function (c) { return orig[c].name; }).join(", ") + "." : !why ? "Add the reason (office only) to apply the special rates." : "";
    msg(stop);
    if (stop) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    list.forEach(function (c) {
      var w = weekly(c), j = num("spJoin_" + c), u = num("spUni_" + c), o = orig[c];
      if (w !== null) { TIERS[c].rate = w; TIERS[c].name = o.name + " Special Rate"; }
      if (j !== null) TIERS[c].joining = j;
      if (u !== null) TIERS[c].uniform = u;
      applied.push(c);
    });
    setTimeout(function () {
      try {
        state.linkReady = false; state.special = true; state.specialTier = list[0]; state.specialTiers = list.slice();
        var box = $("manual");
        if (box) { box.innerHTML = "<strong>Special rates: " + list.map(function (c) { return TIERS[c].name + " " + m2(TIERS[c].rate) + "/week"; }).join(", ") + ".</strong> The joining form goes out as normal with these figures. There is no payment link: the office gets a task to set billing up by hand."; box.classList.remove("hide"); }
      } catch (err) {}
    }, 0);
  }, true);

  // Agree & send: the office note
  document.addEventListener("click", function (e) {
    if (!e.target || e.target.id !== "agree" || !on() || !state || !state.special) return;
    try {
      state.linkReady = false;
      var lk = document.querySelector('[data-q="efc_link"]'); if (lk) setNative(lk, "");
      var list = state.specialTiers || [state.specialTier], n = $("notes");
      var line = "SPECIAL RATE approved by " + me + ": " + list.map(function (c) { var t = TIERS[c], o = orig[c]; return t.name + " " + m2(t.rate) + "/week (normal " + o.name + " $" + o.rate + "/week), joining $" + t.joining + ", uniform $" + t.uniform; }).join("; ") +
        ". Reason: " + String(($("spWhy") || {}).value || "").trim() + ". MANUAL BILLING - do not use the standard EFC package.";
      if (n && n.value.indexOf("SPECIAL RATE approved") < 0) n.value = (n.value ? n.value.trim() + "\n" : "") + line;
    } catch (err) {}
  }, true);

  var tries = 0, t = setInterval(function () { if (build() || ++tries > 40) clearInterval(t); }, 250);
}();
