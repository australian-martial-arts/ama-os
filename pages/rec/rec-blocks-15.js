
/* AMA - Part 3.
   (a) Records the venue on the contact, so every enrolment can be filtered,
       reported and routed by school. Until now the venue only existed as a line
       of text inside the recommendation summary, which nothing could query.
   (b) Makes "no promotion - normal pricing" the default every time the page
       loads. Staff turn a promotion on deliberately; it is never on by accident. */
(function(){

  /* ---- (a) venue -> its own field -------------------------------------- */
  /* Tries the likely field keys so it keeps working whichever name the field
     is given in GoHighLevel. Add yours to the front of this list if different. */
  var LOC_KEYS = ["location","training_location","location_you_will_train_at","venue","school"];

  function locField(){
    for (var i = 0; i < LOC_KEYS.length; i++){
      var el = document.querySelector('[data-q="' + LOC_KEYS[i] + '"]');
      if (el) return el;
    }
    return null;
  }

  /* Capture phase, so this lands before the page's own send handler runs. */
  document.addEventListener("click", function(e){
    if (!e.target || e.target.id !== "agree") return;
    try {
      var el = locField();
      if (el && state && state.loc) setNative(el, state.loc);
    } catch(err){}
  }, true);

  /* ---- (b) normal pricing is the default ------------------------------- */
  /* The promotion list is built from a location-wide setting, which had
     "Registration Week" pre-selected. The option stays in the list - it just
     is not chosen for you. */
  var sel = document.getElementById("promoSel");
  if (sel && sel.value !== ""){
    sel.value = "";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }

})();
