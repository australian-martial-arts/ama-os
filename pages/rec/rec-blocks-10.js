
/* AMA - Registration Week / promo EFC packages (free uniform, debit starts +7 days).
   Used instead of the standard links whenever a promotion is running.
   Covers 1 and 2 member combinations; 3-4 members fall back to manual billing. */
if (typeof PROMO !== 'undefined' && PROMO) {
  var EFC_PP = 'https://forms.efcaquila.net/package?token=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJMb2NhdGlvbklEIjoiZjM5Y2YyZjUtYTNlMC00N2JjLTk3Y2MtYmMwNWM5YjJiYzU4IiwiUGFja2FnZUlEIjoi';
  var EFC_PS = 'IiwiaXNzdWVyIjoiZWZjYXF1aWxhLm5ldCIsImV4cCI6NDk0MTQ5NDkxMCwidHlwZSI6ImFxdWlsYS5zZXJ2aWNlcy5saWJyYXJ5Lm5vZGVzLnBhY2thZ2UrcGFja2FnZXRva2VuIn0';
  var EFC_PM = {'G':'OWM0MjhmNTMtYTZiNy00NmIxLTk2OGMtNWNkOGY2ZDNlZjky 91Afq_jtI-Z514cpIekcifjv63OeuSVRdVsA6Ox0fPk','G,G':'MTgzYTkyZTctMDMxNy00OThmLWJhYWItYjlhMjFjYzYyYzY5 mMtS9mtFqbT6GVWGI4caRjCwJPpxV5TbjQLc9xVxF4k','G,K':'Y2EzNjg0ZjQtMDMzZS00ZThmLTkzYzAtOGY1ODE1MGM4ZGY2 j-z0p3DnedOfbMVWaoMLqMwlWwYdrBofC9sPEa1LozQ','G,U':'ZGUxZWIxNGEtMGFmOC00MzNjLWIwOTUtMmZmZGQ2ODZiY2Ux M3l2ubI1KRhTGXmnjzuraHb_vUtV41igR4ESKys2WvQ','G,W':'NTk2Mjg3YzctZjE0MC00NWY4LThhMGItYWQzZmMzMzc3OGM3 Ky5gCjhWTRX0rvHyMWBiy6GDbJCGrvqQZ-cdF0Rxh74','K':'NWVjYThjZmItMGJiYi00NzcyLTkwMzctY2Q1NzEyMTUyNDY3 ThWB9qOwhnd1aEUJxu7obLTpkz-I6YzEQAmGVqjmdy8','K,K':'MjQxYjc1MDQtN2QxMy00MzAyLWIxOWUtZThmZGIxYWEwMjE5 o-_aRwmxHLztPxyhN0fr5JU4ccEOee2Se6-sU23pxNg','K,U':'Mzk0YWIyMDYtOWFlMC00ZTA5LWJmZWYtYTg2ZWEyZDZkNTlh SnCzSRloJl1GDQJ7FCtUtoGTRMovcBPieN8FOx91IVg','K,W':'NWU2YmVkZmQtNzhkMi00N2RhLTg1NWEtZTAwNDU5OTRhYjVj eOkhsqkdsUm3sKctuHLFSgmqm_nxoYBKDU4-LI4_kNg','U':'NDRlZjE1MmMtYTBjYi00MTNlLWE4NmItMTljMGJiOTBmMzNj dtdOvOCjJB2TqYR7kzYKIkayyhxsH4qSVeUqiPj48kU','U,U':'MzY5YzI1ZmQtMzljNS00ZjhiLWE0ZjktM2U3MmU1ZmQ5MjQz mI15SiX5FVbyeMLiEk6TZJ0grCbP2yPtzQMqZH9RkXI','U,W':'YmEzYWYyMWMtZWM3Ni00YzE1LThjODYtNDI5NWFiODNhNGQ1 2H-43abl8697pomaXZbTwTqWqXnlKKklzqfeMxU29Ws','W':'MWRlNjE1MWYtOWM0ZC00MzhjLTk5YjMtNDYyMzE2ZTRlY2Fh atSTWxkkJXRmOP5I5xT0dTMpVnqCyOxK_7lK3yO0B4c','W,W':'YTQ3MWM3OWQtNjM1Yy00ODUzLTkyMjItMzhkMGI3OWMzMGI5 fFbJOYJxUHMZ3RZpqfrCxK_OAKCvfjhUNsY9yggDIJI'};
  var efcPromoLink = function(loc, key){
    if (loc !== 'Marrickville') return '';
    var r = EFC_PM[key];
    if (!r) return '';
    var p = r.split(' ');
    return EFC_PP + p[0] + EFC_PS + '.' + p[1];
  };
  var _amaSNpromo = setNative;
  setNative = function(el, val){
    try {
      var k = el && el.getAttribute ? el.getAttribute('data-q') : null;
      if (k === 'efc_link' || k === 'needs_manual_billing') {
        var ex = document.getElementById('exist');
        var link = (ex && ex.value === 'Yes') ? '' : efcPromoLink(state && state.loc, state && state.key);
        if (k === 'efc_link') val = link;
        if (k === 'needs_manual_billing') val = link ? 'No' : 'Yes';
      }
    } catch(e){}
    return _amaSNpromo(el, val);
  };
}
