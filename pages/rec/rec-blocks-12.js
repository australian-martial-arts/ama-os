
/* AMA - promotion toggle (v2). Supersedes the earlier promo blocks: restores
   normal pricing at load, injects an on-page switch in the Recommendation card,
   and takes over setNative so pricing, EFC link, summary and joining params all
   follow the switch instead of the location-wide custom value. */
(function(){
  var ORIG_U = {W:130, K:130, G:65, U:0};
  var DEFAULT_PROMO = (typeof PROMO === 'string' ? PROMO : '').trim();
  var EFC_PP = 'https://forms.efcaquila.net/package?token=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJMb2NhdGlvbklEIjoiZjM5Y2YyZjUtYTNlMC00N2JjLTk3Y2MtYmMwNWM5YjJiYzU4IiwiUGFja2FnZUlEIjoi';
  var EFC_PS = 'IiwiaXNzdWVyIjoiZWZjYXF1aWxhLm5ldCIsImV4cCI6NDk0MTQ5NDkxMCwidHlwZSI6ImFxdWlsYS5zZXJ2aWNlcy5saWJyYXJ5Lm5vZGVzLnBhY2thZ2UrcGFja2FnZXRva2VuIn0';
  var EFC_PM = {'G':'OWM0MjhmNTMtYTZiNy00NmIxLTk2OGMtNWNkOGY2ZDNlZjky 91Afq_jtI-Z514cpIekcifjv63OeuSVRdVsA6Ox0fPk','G,G':'MTgzYTkyZTctMDMxNy00OThmLWJhYWItYjlhMjFjYzYyYzY5 mMtS9mtFqbT6GVWGI4caRjCwJPpxV5TbjQLc9xVxF4k','G,K':'Y2EzNjg0ZjQtMDMzZS00ZThmLTkzYzAtOGY1ODE1MGM4ZGY2 j-z0p3DnedOfbMVWaoMLqMwlWwYdrBofC9sPEa1LozQ','G,U':'ZGUxZWIxNGEtMGFmOC00MzNjLWIwOTUtMmZmZGQ2ODZiY2Ux M3l2ubI1KRhTGXmnjzuraHb_vUtV41igR4ESKys2WvQ','G,W':'NTk2Mjg3YzctZjE0MC00NWY4LThhMGItYWQzZmMzMzc3OGM3 Ky5gCjhWTRX0rvHyMWBiy6GDbJCGrvqQZ-cdF0Rxh74','K':'NWVjYThjZmItMGJiYi00NzcyLTkwMzctY2Q1NzEyMTUyNDY3 ThWB9qOwhnd1aEUJxu7obLTpkz-I6YzEQAmGVqjmdy8','K,K':'MjQxYjc1MDQtN2QxMy00MzAyLWIxOWUtZThmZGIxYWEwMjE5 o-_aRwmxHLztPxyhN0fr5JU4ccEOee2Se6-sU23pxNg','K,U':'Mzk0YWIyMDYtOWFlMC00ZTA5LWJmZWYtYTg2ZWEyZDZkNTlh SnCzSRloJl1GDQJ7FCtUtoGTRMovcBPieN8FOx91IVg','K,W':'NWU2YmVkZmQtNzhkMi00N2RhLTg1NWEtZTAwNDU5OTRhYjVj eOkhsqkdsUm3sKctuHLFSgmqm_nxoYBKDU4-LI4_kNg','U':'NDRlZjE1MmMtYTBjYi00MTNlLWE4NmItMTljMGJiOTBmMzNj dtdOvOCjJB2TqYR7kzYKIkayyhxsH4qSVeUqiPj48kU','U,U':'MzY5YzI1ZmQtMzljNS00ZjhiLWE0ZjktM2U3MmU1ZmQ5MjQz mI15SiX5FVbyeMLiEk6TZJ0grCbP2yPtzQMqZH9RkXI','U,W':'YmEzYWYyMWMtZWM3Ni00YzE1LThjODYtNDI5NWFiODNhNGQ1 2H-43abl8697pomaXZbTwTqWqXnlKKklzqfeMxU29Ws','W':'MWRlNjE1MWYtOWM0ZC00MzhjLTk5YjMtNDYyMzE2ZTRlY2Fh atSTWxkkJXRmOP5I5xT0dTMpVnqCyOxK_7lK3yO0B4c','W,W':'YTQ3MWM3OWQtNjM1Yy00ODUzLTkyMjItMzhkMGI3OWMzMGI5 fFbJOYJxUHMZ3RZpqfrCxK_OAKCvfjhUNsY9yggDIJI'};
  function promoLinkFor(loc, key){
    if (loc !== 'Marrickville') return '';
    var r = EFC_PM[key];
    if (!r) return '';
    var p = r.split(' ');
    return EFC_PP + p[0] + EFC_PS + '.' + p[1];
  }

  function selEl(){ return document.getElementById('promoSel'); }
  function promoName(){ var s = selEl(); return s ? s.value : ''; }
  function promoOn(){ return !!promoName(); }

  function applyUniforms(){
    var on = promoOn();
    ['W','K','G','U'].forEach(function(c){
      if (TIERS[c]) TIERS[c].uniform = on ? 0 : ORIG_U[c];
    });
  }

  function buildToggle(){
    if (selEl()) return;
    var cnt = document.getElementById('cnt');
    if (!cnt) return;
    var row = cnt.parentNode;
    var opts = ['', 'Rego Week', 'Birthday Party', 'Event / Special Offer'];
    if (DEFAULT_PROMO && opts.indexOf(DEFAULT_PROMO) === -1) opts.splice(1, 0, DEFAULT_PROMO);
    var html = '<label>Promotion running <span style="font-weight:400;color:#7a8590">(free uniform + first week free)</span></label><select id="promoSel">';
    for (var i = 0; i < opts.length; i++){
      var label = opts[i] === '' ? 'No promotion - normal pricing' : opts[i];
      var sel = (opts[i] === DEFAULT_PROMO) ? ' selected' : '';
      html += '<option value="' + opts[i] + '"' + sel + '>' + label + '</option>';
    }
    html += '</select>';
    var d = document.createElement('div');
    d.className = 'row';
    d.style.cssText = 'background:#fff7e6;border:1px solid #f0d9a0;border-radius:8px;padding:10px 12px;margin-top:8px';
    d.innerHTML = html;
    row.parentNode.insertBefore(d, row.nextSibling);
    selEl().addEventListener('change', applyUniforms);
  }

  buildToggle();
  applyUniforms();

  document.addEventListener('click', function(e){
    if (e.target && e.target.id === 'calc') applyUniforms();
  }, true);

  document.addEventListener('click', function(e){
    if (!e.target || e.target.id !== 'calc') return;
    setTimeout(function(){
      try {
        if (!state || typeof state.upfront !== 'number') return;
        var t = document.getElementById('uptot');
        if (t) t.textContent = state.upfront === 0 ? 'Nothing' : money(state.upfront);
        var s = document.getElementById('upsub');
        if (!s) return;
        if (promoOn()) s.textContent = promoName() + ': free uniform, and your first week is free (payments start in 7 days). Joining fee only today.';
        else s.textContent = state.upfront === 0 ? 'No uniform or joining fee on this membership.' : 'Uniform and joining fee, charged once per member.';
      } catch(err){}
    }, 0);
  }, false);

  window.efcPromoLink = function(loc, key){
    return promoOn() ? promoLinkFor(loc, key) : efcLink(loc, key);
  };

  var base = (typeof _amaSetNative === 'function') ? _amaSetNative : setNative;
  setNative = function(el, val){
    try {
      var k = el && el.getAttribute ? el.getAttribute('data-q') : null;
      if (k === 'phone' && typeof val === 'string' && val){
        var v = val.replace(/[^0-9+]/g, '');
        if (v.indexOf('+61') === 0) v = '0' + v.slice(3);
        else if (v.indexOf('61') === 0 && v.length === 11) v = '0' + v.slice(2);
        if (v) val = v;
      }
      if (k === 'efc_link' || k === 'needs_manual_billing'){
        var ex = document.getElementById('exist');
        var link = (ex && ex.value === 'Yes') ? '' : window.efcPromoLink(state && state.loc, state && state.key);
        if (k === 'efc_link') val = link;
        if (k === 'needs_manual_billing') val = link ? 'No' : 'Yes';
      }
      if (promoOn()){
        if (k === 'recommendation_summary') val = val + String.fromCharCode(10) + 'Promotion: ' + promoName();
        if (k === 'joining_link_params') val = val + '&promo=' + encodeURIComponent(promoName());
      }
    } catch(err){}
    return base(el, val);
  };
})();
