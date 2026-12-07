
(function(){

  /* ---------- helpers (kept local so they cannot clash with the page) ---- */

  function el(id){ return document.getElementById(id); }
  function fld(k){ return document.querySelector('[data-q="' + k + '"]'); }

  function setNative(node, val){
    if(!node) return false;
    var proto = node.tagName === "SELECT"   ? window.HTMLSelectElement.prototype
              : node.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype
              :                               window.HTMLInputElement.prototype;
    var d = Object.getOwnPropertyDescriptor(proto, "value");
    if(d && d.set) d.set.call(node, val); else node.value = val;
    node.dispatchEvent(new Event("input",  { bubbles:true }));
    node.dispatchEvent(new Event("change", { bubbles:true }));
    node.dispatchEvent(new Event("blur",   { bubbles:true }));
    return true;
  }

  /* The Yes/No on the intake form is a radio pair, not a text box, so it
     needs a click rather than a value. */
  function setRadio(key, val){
    var list = document.querySelectorAll('[data-q="' + key + '"]');
    var want = String(val).trim().toLowerCase();
    for(var i = 0; i < list.length; i++){
      if(String(list[i].value).trim().toLowerCase() !== want) continue;
      try { list[i].click(); } catch(e){}
      if(!list[i].checked){
        list[i].checked = true;
        list[i].dispatchEvent(new Event("input",  { bubbles:true }));
        list[i].dispatchEvent(new Event("change", { bubbles:true }));
      }
      return true;
    }
    return false;
  }

  /* ---------- 1. build the card ----------------------------------------- */

  function build(){
    if(el("refCard")) return true;              /* already built */
    var anchor = el("exist");                   /* "Existing family" card   */
    if(!anchor) return false;
    var card = anchor.closest(".card");
    if(!card) return false;

    card.insertAdjacentHTML("afterend",
      '<div class="card" id="refCard">' +
        '<h2>Referral</h2>' +
        '<div class="row">' +
          '<label>Was this student referred by a current AMA member?</label>' +
          '<select id="refYN">' +
            '<option value="No">No</option>' +
            '<option value="Yes">Yes</option>' +
          '</select>' +
        '</div>' +
        '<div class="row hide" id="refNameRow">' +
          '<label>Name of the AMA member who referred them</label>' +
          '<input id="refName" placeholder="First and last name">' +
        '</div>' +
        '<div class="note hide" id="refErr" ' +
             'style="border-left-color:#b3261e;background:#fdecea;color:#8c1d18"></div>' +
      '</div>');

    el("refYN").addEventListener("change", function(){
      el("refNameRow").classList.toggle("hide", el("refYN").value !== "Yes");
      if(el("refYN").value !== "Yes") el("refErr").classList.add("hide");
    });
    return true;
  }

  /* The page builds itself in stages, so try a few times rather than once. */
  var tries = 0;
  (function attempt(){
    if(build()) { wire(); return; }
    if(++tries < 40) setTimeout(attempt, 250);
  })();

  /* ---------- 2. validate and write on "Agree & send" -------------------- */

  function answers(){
    var yn = el("refYN")   ? el("refYN").value           : "No";
    var nm = el("refName") ? el("refName").value.trim()  : "";
    return { yn: yn, nm: nm };
  }

  function wire(){
    var agree = el("agree");
    if(!agree || agree.getAttribute("data-ref-wired")) return;
    agree.setAttribute("data-ref-wired", "1");

    /* Capture phase, so this runs BEFORE the page's own send handler. */
    agree.addEventListener("click", function(ev){
      var a = answers();

      if(a.yn === "Yes" && !a.nm){
        ev.preventDefault();
        ev.stopImmediatePropagation();
        el("refErr").textContent =
          "Please type the name of the AMA member who referred them.";
        el("refErr").classList.remove("hide");
        agree.disabled = false;
        agree.textContent = "Agree & send";
        el("refName").focus();
        return;
      }

      el("refErr").classList.add("hide");
      setRadio("referral", a.yn);
      setNative(fld("referred_by_member"), a.yn === "Yes" ? a.nm : "");
    }, true);
  }

  /* ---------- 3. add the line to the recommendation summary -------------- */

  /* The page sets the summary and then clicks the intake form's Submit
     button. This listener is on the document in capture phase, so it fires
     after the summary is written and before the form actually submits. */
  document.addEventListener("click", function(ev){
    var btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
    if(!btn || btn.innerText.trim() !== "Submit") return;

    var box = fld("recommendation_summary");
    if(!box || String(box.value).indexOf("Referral: ") !== -1) return;

    var a = answers();
    var line = "Referral: " + a.yn + (a.yn === "Yes" && a.nm ? " (" + a.nm + ")" : "");
    setNative(box, box.value + "\n" + line);
  }, true);

})();
