/* 3 Jan 2027 (Tate): the Documents tab on a family's page: signed joining forms, holds, cancellations and membership changes. Forms signed in
   AMA OS open from here (os: the "agreement" link the page already uses); older ones open from Google Drive, as before. */
(function () {
  var E = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var NAME = { join: 'Joining form', hold: 'Hold form', cancel: 'Cancellation form', change: 'Membership change form' };
  window.AMAOS_FAMDOCS = function (docs) {
    docs = docs || [];
    return '<div class="fw-lab" style="margin-bottom:6px">Documents</div>' + (docs.length ? docs.map(function (d) {
      var name = (NAME[d.kind] || 'Form') + (d.id ? ' ' + d.id : '');
      return '<div class="dx-row"><div><b>' + E(name) + '</b><small>Signed ' + E(d.when) + (d.signedBy ? ' by ' + E(d.signedBy) : '') + (d.detail ? ' \u00b7 ' + E(d.detail) : '') + '</small></div>' +
        (d.os ? '<button type="button" class="mw-more" data-agr="' + E(d.os) + '" aria-label="Open ' + E(name) + '">Open</button>' : d.fileId ? '<button type="button" class="mw-more" data-dxopen="' + E(d.fileId) + '" aria-label="Open ' + E(name) + '">Open</button>' : '<span class="fw-m" style="font-size:12px">PDF not saved</span>') + '</div>'; }).join('')
      : '<div class="fw-m" style="font-size:13px">No signed forms yet. Joining, hold, cancellation and membership change forms appear here once signed.</div>');
  };
})();
