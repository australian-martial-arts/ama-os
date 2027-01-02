/* Special rates (management only). 29 Dec 2026 (Tate: "should be easier to give discounts for each program"): one row per program,
   each with its own weekly price (a dollar amount, or a percentage off such as "20%"), joining fee and uniform. Blank means normal.
   No pop-ups: the tool re-runs Calculate on every change, so what's missing shows as a quiet line in the panel. */
/* Preview: the per-program panel shows on Mark's and Tate's logins first (Mark's rule for changes staff see); other managers keep the
   one-program panel until Mark OKs it, then add "*" to SP_NEW_FOR. */
var SP_NEW_FOR = ["mark", "tate"];
var SP_NEW = (function () { try { var f = String((JSON.parse(localStorage.getItem("amaHubSession") || "null") || {}).name || "").trim().split(/\s+/)[0].toLowerCase(); return SP_NEW_FOR.indexOf(f) >= 0 || SP_NEW_FOR.indexOf("*") >= 0; } catch (e) { return false; } })();
if (!SP_NEW) !function(){var e="";try{var t=JSON.parse(localStorage.getItem("amaHubSession")||"null");t&&t.name&&(!t.exp||t.exp>Date.now())&&(e=String(t.name).trim())}catch(e){}if(!(["mark","sarah","busra"].indexOf(e.toLowerCase().split(" ")[0])<0&&!function(){try{return!!(JSON.parse(localStorage.getItem("amaHubSession")||"null")||{}).mgmt}catch(e){return!1}}())){var a={},i=null,n=document.createElement("style");n.textContent="#spBox{border:2px dashed #ffd200;border-radius:12px;padding:12px 14px;margin:14px 0;background:rgba(255,210,0,.06)}#spBox h4{margin:0 0 6px;font-size:15px}#spBox .sp-row{display:flex;gap:10px;flex-wrap:wrap;margin-top:8px}#spBox label{display:flex;flex-direction:column;font-size:12px;gap:3px;flex:1;min-width:120px}#spBox input,#spBox select{padding:8px;border-radius:8px;border:1px solid #bbb;font:inherit;font-size:14px}#spBox .sp-note{font-size:12px;opacity:.8;margin-top:8px}#spBox .sp-on{display:flex;flex-direction:row;align-items:center;gap:8px;font-size:14px;font-weight:700}#spFields.hide{display:none}#spMsg{font-size:13px;color:#8a4b12;margin-top:8px;font-weight:600}#spMsg:empty{display:none}",document.head.appendChild(n),document.addEventListener("click",(function(e){if(e.target&&"calc"===e.target.id&&(s(),m())){var t=p("spTier").value,n=c("spRate");var spM=null===n||n<=0?"Enter the special weekly rate to apply it.":String(p("spWhy").value||"").trim()?"":"Add the reason (office only) to apply it.";if(window.__spMsg&&window.__spMsg(spM),spM)return e.stopImmediatePropagation(),void e.preventDefault();l(t),i=t,TIERS[t].name=String(p("spName").value||"").trim()||a[t].name+" Special Rate",TIERS[t].rate=n;var r=c("spJoin"),o=c("spUni");TIERS[t].joining=null===r?a[t].joining:r,TIERS[t].uniform=null===o?a[t].uniform:o,setTimeout((function(){try{state.linkReady=!1,state.special=!0,state.specialTier=t;var e=p("manual");e&&(e.innerHTML="<strong>Special rate: "+TIERS[t].name+" at $"+n.toFixed(2)+"/week.</strong> The joining form goes out as normal with these figures. There is no payment link: the office gets a task to set billing up by hand.",e.classList.remove("hide"))}catch(e){}}),0)}}),!0),document.addEventListener("click",(function(t){if(t.target&&"agree"===t.target.id&&m()&&state&&state.special)try{state.linkReady=!1;var i=document.querySelector('[data-q="efc_link"]');i&&setNative(i,"");var n=state.specialTier||p("spTier").value,r=p("notes"),o="SPECIAL RATE approved by "+e+": "+TIERS[n].name+" $"+Number(TIERS[n].rate).toFixed(2)+"/week (normal "+a[n].name+" $"+a[n].rate+"/week), joining $"+TIERS[n].joining+", uniform $"+TIERS[n].uniform+". Reason: "+String(p("spWhy").value||"").trim()+". MANUAL BILLING - do not use the standard EFC package.";r&&r.value.indexOf("SPECIAL RATE approved")<0&&(r.value=(r.value?r.value.trim()+"\n":"")+o)}catch(e){}}),!0);var r=0,o=setInterval((function(){(d()||++r>40)&&clearInterval(o)}),250)}function l(e){!a[e]&&TIERS[e]&&(a[e]={name:TIERS[e].name,rate:TIERS[e].rate,uniform:TIERS[e].uniform,joining:TIERS[e].joining})}function s(){if(i){var e=a[i];TIERS[i].name=e.name,TIERS[i].rate=e.rate,TIERS[i].uniform=e.uniform,TIERS[i].joining=e.joining,i=null}}function p(e){return document.getElementById(e)}function c(e){var t=parseFloat(String((p(e)||{}).value||"").replace(/[^0-9.]/g,""));return isNaN(t)?null:t}function d(){var t=p("calc");if(!t||p("spBox")||"undefined"==typeof TIERS)return!1;var i=document.createElement("div");if(i.id="spBox",i.innerHTML='<h4>Special rate (management only)</h4><label class="sp-on"><input type="checkbox" id="spOn"> Use a special rate for this family</label><div id="spFields" class="hide"><div class="sp-row"><label>Program<select id="spTier">'+Object.keys(TIERS).map((function(e){return l(e),'<option value="'+e+'"'+("K"===e?" selected":"")+">"+a[e].name+" (normally $"+a[e].rate+"/wk)</option>"})).join("")+'</select></label><label>Name shown to the family<input id="spName" type="text"></label></div><div class="sp-row"><label>Weekly rate ($)<input id="spRate" type="text" inputmode="decimal" placeholder="e.g. 45"></label><label>Joining fee ($)<input id="spJoin" type="text" inputmode="decimal"></label><label>Uniform ($)<input id="spUni" type="text" inputmode="decimal"></label></div><div class="sp-row"><label>Reason (office only, not shown to the family)<input id="spWhy" type="text" placeholder="Why this family gets a special rate"></label></div><div class="sp-note">Applies to every member on this program. New families get their own payment link at these figures. For existing families, the office sets up the payment. Approved by '+e+".</div><div id=\"spMsg\" role=\"status\"></div></div>",t.parentNode.insertBefore(i,t),"function"==typeof efcLink&&!efcLink.amaSpecial){var n=efcLink;window.efcLink=function(){try{if(m()&&state&&state.special)return""}catch(e){}return n.apply(this,arguments)},window.efcLink.amaSpecial=!0}return window.__spMsg=function(x){var q=p("spMsg");q&&(q.textContent=x||"")},u(),p("spOn").addEventListener("change",(function(){p("spFields").classList.toggle("hide",!this.checked),this.checked||s()})),p("spTier").addEventListener("change",u),!0}function u(){var e=p("spTier").value;l(e),p("spName").value=a[e].name+" Special Rate",p("spJoin").value=a[e].joining,p("spUni").value=a[e].uniform,p("spRate").value=""}function m(){return p("spOn")&&p("spOn").checked}}();
/* Special rates (management only). 29 Dec 2026 (Tate): one row per family member, so one child can get a special rate while a
   brother or sister on the same program pays the normal price. Each row: weekly price (a dollar amount, or "20%" off), joining fee,
   uniform; blank keeps the normal price. The rate goes in through priceOf, the page's own pricing step (the 25% family discount is
   worked out there too), so every figure that follows uses it: weekly total, GHL fields, joining form, EFC link. No pop-ups: the tool
   re-runs Calculate on every change, so what's missing shows as a quiet line in the panel. */
SP_NEW && !function () {
  var me = "";
  try { var hs = JSON.parse(localStorage.getItem("amaHubSession") || "null"); if (hs && hs.name && (!hs.exp || hs.exp > Date.now())) me = String(hs.name).trim(); } catch (e) {}
  var mgmt = false; try { mgmt = !!(JSON.parse(localStorage.getItem("amaHubSession") || "null") || {}).mgmt; } catch (e) {}
  if (["mark", "sarah", "busra", "tate"].indexOf(me.toLowerCase().split(" ")[0]) < 0 && !mgmt) return;

  window.SP_OVR = {}; window.SP_FEE_DELTA = 0;
  function $(id) { return document.getElementById(id); }
  function on() { return $("spOn") && $("spOn").checked; }
  function m2(n) { return "$" + Number(n).toFixed(2); }
  function msg(t) { var q = $("spMsg"); if (q) q.textContent = t || ""; }
  function members() { // [{i, code, name}] in the order the page lists them
    var n = [].map.call(document.querySelectorAll(".snm"), function (x) { return x.value.trim(); });
    return [].map.call(document.querySelectorAll(".mem"), function (s, i) { return { i: i, code: s.value, name: n[i] || "Member " + (i + 1) }; });
  }
  function raw(id) { return String(($(id) || {}).value || "").trim(); }
  function num(id) { var v = raw(id); if (!v) return null; var n = parseFloat(v.replace(/[^0-9.]/g, "")); return isNaN(n) ? NaN : n; }
  function weekly(i, code) { // "45" or "$45" = that price; "20%" = 20% off the normal price
    var v = raw("spRate_" + i); if (!v || !TIERS[code]) return null;
    var n = parseFloat(v.replace(/[^0-9.]/g, "")); if (isNaN(n)) return NaN;
    return /%/.test(v) ? Math.round(TIERS[code].rate * (100 - n)) / 100 : n;
  }

  // the page's pricing step, with each member's special rate (they don't also get the family discount; it moves to the next cheapest)
  var base = window.priceOf;
  if (typeof base === "function" && !base.amaSp) {
    window.priceOf = function (codes) {
      var parts = base(codes), O = window.SP_OVR || {}, lost = 0;
      parts.forEach(function (p, i) { var o = O[i]; if (o && o.code === p.code && o.rate != null) { if (p.discounted) lost++; p.rate = o.rate; p.charged = o.rate; p.discounted = false; p.special = true; } });
      if (lost) parts.map(function (p, i) { return i; }).filter(function (i) { return !parts[i].special && !parts[i].discounted; })
        .sort(function (a, b) { return parts[a].rate - parts[b].rate; }).slice(0, lost).forEach(function (i) { parts[i].discounted = true; parts[i].charged = parts[i].rate * 0.75; });
      return parts;
    };
    window.priceOf.amaSp = true;
  }

  var css = document.createElement("style");
  css.textContent = "#spBox{border:1px solid #e3d9a6;border-radius:12px;padding:14px 16px;margin:14px 0;background:#fffbea}" +
    "#spBox h4{margin:0 0 4px;font-size:15px}#spBox .sp-on{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;cursor:pointer}" +
    "#spFields.hide{display:none}#spTbl{width:100%;border-collapse:collapse;margin-top:10px;font-size:14px}" +
    "#spTbl th{text-align:left;font-size:12px;font-weight:500;color:#6b6b6b;padding:0 6px 6px}#spTbl td{padding:4px 6px;vertical-align:middle}" +
    "#spTbl td.p{font-weight:600}#spTbl td.p small{display:block;font-weight:400;color:#6b6b6b;font-size:12px}" +
    "#spTbl input{width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid #c9c9c9;font:inherit;font-size:14px}" +
    "#spTbl .now{font-size:12px;color:#1e6b3a;white-space:nowrap}#spBox label.why{display:flex;flex-direction:column;font-size:12px;gap:4px;margin-top:10px}" +
    "#spBox label.why input{padding:8px;border-radius:8px;border:1px solid #c9c9c9;font:inherit;font-size:14px}" +
    "#spBox .sp-note{font-size:12px;color:#6b6b6b;margin-top:8px}#spMsg{font-size:13px;color:#8a4b12;margin-top:8px;font-weight:600}#spMsg:empty{display:none}" +
    "@media (max-width:560px){#spTbl th:nth-child(n+3),#spTbl td:nth-child(n+3){display:none}}";
  document.head.appendChild(css);

  var keep = {}; // what's typed, by member, so redrawing the rows (a name or program changed) loses nothing
  function save() { [].forEach.call(document.querySelectorAll("#spTbl input"), function (x) { keep[x.id] = x.value; }); }
  function draw() {
    var tb = $("spBody"); if (!tb) return; save();
    var ms = members().filter(function (m) { return m.code && TIERS[m.code]; });
    tb.innerHTML = ms.map(function (m) {
      var t = TIERS[m.code], e = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
      return '<tr><td class="p">' + e(m.name) + '<small>' + e(t.name) + ', normally $' + t.rate + '/wk</small></td>' +
        '<td><input id="spRate_' + m.i + '" type="text" inputmode="decimal" placeholder="e.g. 45 or 20%"></td>' +
        '<td><input id="spJoin_' + m.i + '" type="text" inputmode="decimal" placeholder="$' + t.joining + '"></td>' +
        '<td><input id="spUni_' + m.i + '" type="text" inputmode="decimal" placeholder="$' + t.uniform + '"></td>' +
        '<td class="now" id="spNow_' + m.i + '"></td></tr>';
    }).join("");
    [].forEach.call(tb.querySelectorAll("input"), function (x) { if (keep[x.id] != null) x.value = keep[x.id]; });
    $("spNone").style.display = ms.length ? "none" : ""; $("spTbl").style.display = ms.length ? "" : "none";
    preview();
  }
  function preview() { members().forEach(function (m) { var o = $("spNow_" + m.i); if (!o) return; var w = weekly(m.i, m.code); o.textContent = w === null ? "" : isNaN(w) || w <= 0 ? "check the price" : m2(w) + "/wk"; }); }

  function build() {
    var calc = $("calc"); if (!calc || $("spBox") || typeof TIERS === "undefined") return false;
    var box = document.createElement("div"); box.id = "spBox";
    box.innerHTML = '<h4>Special rates (management only)</h4><label class="sp-on"><input type="checkbox" id="spOn"> Give special rates</label>' +
      '<div id="spFields" class="hide"><table id="spTbl"><thead><tr><th>Member</th><th>Weekly price</th><th>Joining</th><th>Uniform</th><th></th></tr></thead><tbody id="spBody"></tbody></table>' +
      '<p id="spNone" class="sp-note" style="display:none">Choose a membership for each member above, then they show here.</p>' +
      '<label class="why">Reason (office only, not shown to the family)<input id="spWhy" type="text" placeholder="Why this family gets special rates"></label>' +
      '<div class="sp-note">Fill in only the members who get a special rate; leave a box blank to keep the normal price. Approved by ' + me + '.</div>' +
      '<div id="spMsg" role="status"></div></div>';
    calc.parentNode.insertBefore(box, calc);
    if (typeof efcLink === "function" && !efcLink.amaSpecial) { var f = efcLink; window.efcLink = function () { try { if (on() && state && state.special) return ""; } catch (e) {} return f.apply(this, arguments); }; window.efcLink.amaSpecial = true; }
    $("spOn").addEventListener("change", function () { $("spFields").classList.toggle("hide", !this.checked); if (!this.checked) { window.SP_OVR = {}; window.SP_FEE_DELTA = 0; msg(""); } draw(); });
    box.addEventListener("input", preview);
    document.addEventListener("change", function (e) { var c = e.target && e.target.classList; if (c && (c.contains("mem") || c.contains("snm") || e.target.id === "cnt")) setTimeout(draw, 0); });
    document.addEventListener("input", function (e) { if (e.target && e.target.classList && e.target.classList.contains("snm")) draw(); });
    draw();
    return true;
  }

  // Calculate: work out each member's special rate before the page prices the family
  document.addEventListener("click", function (e) {
    if (!e.target || e.target.id !== "calc") return;
    window.SP_OVR = {}; window.SP_FEE_DELTA = 0;
    var nowOf = function () { members().forEach(function (m) { var k = m.code && TIERS[m.code] && window.amaNow ? window.amaNow(m.i, m.code) : null; if (!k) return; var o = window.SP_OVR[m.i]; // 2 Jan 2027: already trains here (scripts/rec_exist.js)
      if (!o) window.SP_OVR[m.i] = { code: m.code, name: m.name, rate: k.rate, joining: 0, uniform: 0, now: true, moved: k.moved }; else { if (o.joining == null) o.joining = 0; if (o.uniform == null) o.uniform = 0; if (o.rate == null && k.rate != null) { o.rate = k.rate; o.now = true; o.moved = k.moved; } } }); };
    if (!on()) { nowOf(); return; }
    var ms = members().filter(function (m) { return m.code && TIERS[m.code]; }), bad = [], O = {};
    ms.forEach(function (m) {
      var w = weekly(m.i, m.code), j = num("spJoin_" + m.i), u = num("spUni_" + m.i);
      if ((w !== null && (isNaN(w) || w <= 0)) || (j !== null && isNaN(j)) || (u !== null && isNaN(u))) bad.push(m.name);
      else if (w !== null || j !== null || u !== null) O[m.i] = { code: m.code, name: m.name, rate: w, joining: j, uniform: u };
    });
    var why = raw("spWhy");
    var stop = !Object.keys(O).length && !bad.length ? "Enter a special price for at least one member, or untick special rates." : bad.length ? "Check the prices for " + bad.join(", ") + "." : !why ? "Add the reason (office only) to apply the special rates." : "";
    msg(stop);
    if (stop) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    window.SP_OVR = O; nowOf();
  }, true);

  // after the page (and its promotion and first-week steps) has worked out the figures: the fees, the lines, the note
  document.addEventListener("click", function (e) {
    if (!e.target || e.target.id !== "calc" || !Object.keys(window.SP_OVR).length) return;
    setTimeout(function () {
      try {
        var O = window.SP_OVR, parts = priceOf(state.codes), d = 0;
        Object.keys(O).forEach(function (i) { var o = O[i], t = TIERS[o.code]; if (o.joining != null) d += o.joining - t.joining; if (o.uniform != null) d += o.uniform - t.uniform; });
        window.SP_FEE_DELTA = d; state.upfront = Math.max(0, state.upfront + d);
        if (on()) { state.linkReady = false; state.special = true; state.specialTier = O[Object.keys(O)[0]].code; }
        state.specialLines = Object.keys(O).filter(function (i) { return O[i].rate != null && !O[i].now; }).map(function (i) { return O[i].name + " (" + TIERS[O[i].code].name + ") " + m2(O[i].rate) + "/week"; });
        var nm = function (i) { return TIERS[state.codes[i]].name + (O[i] && O[i].rate != null && !O[i].now ? " Special Rate" : ""); };
        var esc2 = function (s) { return String(s).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); };
        var wl = $("wklines"); if (wl) wl.innerHTML = parts.map(function (p, i) { return '<div class="line"><span class="d">' + esc2(state.names[i] || "Member " + (i + 1)) + " \u2014 " + nm(i) + (p.discounted ? ' <em style="color:#1B7A3D">(25% family discount)</em>' : "") + "</span><span>" + money(p.charged) + "</span></div>"; }).join("");
        var ul = $("uplines"); if (ul) ul.innerHTML = state.codes.map(function (c, i) {
          var t = TIERS[c], o = O[i] || {}, un = o.uniform != null ? o.uniform : t.uniform, jo = o.joining != null ? o.joining : t.joining, tot = un + jo;
          var dd = tot === 0 ? (window.amaNow && window.amaNow(i, c) ? "already a member" : "included") : [un ? "uniform " + money(un) : null, jo ? "joining fee " + money(jo) : null].filter(Boolean).join(" + ");
          return '<div class="line"><span class="d">' + esc2(state.names[i] || "Member " + (i + 1)) + " \u2014 " + nm(i) + '<br><span style="font-size:12.5px;color:#8b959e">' + dd + "</span></span><span>" + money(tot) + "</span></div>"; }).join("");
        var ut = $("uptot"); if (ut) ut.textContent = state.upfront === 0 ? "Nothing" : money(state.upfront);
        var box = $("manual"); if (box && on()) { box.innerHTML = "<strong>Special rates: " + (state.specialLines.join(", ") || "fees only") + ".</strong> The joining form goes out as normal with these figures. There is no payment link: the office gets a task to set billing up by hand."; box.classList.remove("hide"); }
      } catch (err) {}
    }, 0);
  });

  // Agree & send: each member's package name, and the office note (after the page fills the student fields)
  document.addEventListener("click", function (e) {
    if (!e.target || e.target.id !== "agree" || !state) return;
    Object.keys(window.SP_OVR || {}).forEach(function (i) { var f = document.querySelector('[data-q="student_' + (+i + 1) + '_package"]'), o = window.SP_OVR[i]; if (f && o.now && o.rate != null) setNative(f, TIERS[o.code].name + (o.moved ? " Joined Rate" : " Current Rate")); });
    if (!on() || !state.special) return;
    try {
      var O = window.SP_OVR; state.linkReady = false;
      var lk = document.querySelector('[data-q="efc_link"]'); if (lk) setNative(lk, "");
      Object.keys(O).forEach(function (i) { var f = document.querySelector('[data-q="student_' + (+i + 1) + '_package"]'); if (f && O[i].rate != null && !O[i].now) setNative(f, TIERS[O[i].code].name + " Special Rate"); });
      var n = $("notes");
      var line = "SPECIAL RATE approved by " + me + ": " + Object.keys(O).filter(function (i) { return !O[i].now; }).map(function (i) {
        var o = O[i], t = TIERS[o.code];
        return o.name + " (" + t.name + ") " + (o.rate != null ? m2(o.rate) + "/week (normal $" + t.rate + "/week)" : "normal weekly") + ", joining $" + (o.joining != null ? o.joining : t.joining) + ", uniform $" + (o.uniform != null ? o.uniform : t.uniform);
      }).join("; ") + ". Reason: " + raw("spWhy") + ". MANUAL BILLING - do not use the standard EFC package.";
      if (n && n.value.indexOf("SPECIAL RATE approved") < 0) n.value = (n.value ? n.value.trim() + "\n" : "") + line;
    } catch (err) {}
  }, true);

  var tries = 0, t = setInterval(function () { if (build() || ++tries > 40) clearInterval(t); }, 250);
}();
