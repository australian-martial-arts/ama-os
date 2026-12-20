/* 21 Dec 2026: the Christmas Parents' Night Out is over. The GHL page train.australianmartialarts.com.au/parents-night-out-christmas-2026
   loads this file, so it now sends visitors to the main PNO page (until the GHL page is unpublished and GHL's own 301 is added).
   The old page is kept in site/pno/christmas-2026.html; scripts/build-pno.py would rebuild it, so don't run that for this page. */
(function () {
  var to = 'https://www.australianmartialarts.com.au/parents-night-out/';
  try { var h = document.getElementById('ama-pno'); if (h) h.innerHTML = '<p style="font:16px/1.5 sans-serif;text-align:center;padding:40px 16px">Taking you to <a href="' + to + '">Parents\u2019 Night Out</a>\u2026</p>'; } catch (e) {}
  location.replace(to);
})();
