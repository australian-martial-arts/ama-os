/* 11 Dec 2026 (Mark: "I want management to be able to adjust fees, but not visible to others"): the two management-only boxes (one-off
   adjustments to the first payment, and a special weekly rate) go together in one folded "Adjust fees" panel. Only management see it
   (the boxes themselves already only appear for Mark, Sarah and Busra); it stays folded so a family looking at the screen doesn't see it,
   and says when something is set. Preview: Mark first. */
(function () {
  var ON_FOR = ['mark'];
  (window.__amaOsReady || Promise.resolve()).then(function () {
    var who = ''; try { who = String((JSON.parse(localStorage.getItem('amaHubSession') || 'null') || {}).name || '').trim().split(/\s+/)[0].toLowerCase(); } catch (e) {}
    if (ON_FOR.indexOf(who) < 0 && ON_FOR.indexOf('*') < 0 && !(function () { try { return !!(JSON.parse(localStorage.getItem('amaHubSession') || 'null') || {}).mgmt; } catch (e) { return false; } })()) return;
    function count() {
      var n = 0; [].forEach.call(document.querySelectorAll('.amaAdjA'), function (a) { var v = parseFloat(a.value); if (!isNaN(v) && v !== 0) n++; });
      var sp = document.getElementById('spOn'); if (sp && sp.checked) n++; return n;
    }
    function place() {
      var adj = document.getElementById('amaAdj'), sp = document.getElementById('spBox'); if (!adj && !sp) return;
      var d = document.getElementById('amaFees');
      if (!d) {
        d = document.createElement('details'); d.id = 'amaFees'; d.style.cssText = 'border:2px dashed #c9a227;border-radius:12px;padding:10px 14px;margin:14px 0;background:#fffdf4';
        d.innerHTML = '<summary style="cursor:pointer;font-weight:700;font-size:15px">Adjust fees (management only) <span id="amaFeesN" style="font-weight:600;color:#b3261e"></span></summary><div id="amaFeesIn" style="margin-top:8px"></div>';
        var host = adj || sp; host.parentNode.insertBefore(d, host);
      }
      var inn = document.getElementById('amaFeesIn');
      if (adj && adj.parentNode !== inn) { adj.style.border = '0'; adj.style.padding = '0'; adj.style.margin = '0 0 12px'; inn.appendChild(adj); }
      if (sp && sp.parentNode !== inn) { sp.style.margin = '0'; inn.appendChild(sp); }
      var n = count(), lab = document.getElementById('amaFeesN'), t = n ? '(' + n + ' set)' : ''; if (lab.textContent !== t) lab.textContent = t;
    }
    setInterval(place, 700);
  }).catch(function () {});
})();
