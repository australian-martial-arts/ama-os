
(function(){
  function go(){
    var step1 = document.getElementById('step1');
    if(!step1) return;
    function cardByHeading(t){
      var all = step1.querySelectorAll('.card');
      for(var i=0;i<all.length;i++){
        var h = all[i].querySelector('h2');
        if(h && h.textContent.trim().toLowerCase().indexOf(t) === 0) return all[i];
      }
      return null;
    }
    var why = cardByHeading('why'), rec = cardByHeading('recommendation');
    if(why && rec && (why.compareDocumentPosition(rec) & Node.DOCUMENT_POSITION_PRECEDING)){
      rec.parentNode.insertBefore(why, rec);
    }
    if(why){ var hh = why.querySelector('h2'); if(hh) hh.textContent = 'Fact finding'; }
    var wb = document.getElementById('why');
    if(wb && wb.closest('.row')){ var wl = wb.closest('.row').querySelector('label'); if(wl) wl.textContent = 'Why'; }
    var wn = document.getElementById('whynow');
    if(wn && wn.closest('.row')){ var wnl = wn.closest('.row').querySelector('label'); if(wnl) wnl.textContent = 'Why now'; }
    ['g1','g2','outcome','commit'].forEach(function(id){
      var el = document.getElementById(id);
      var row = el && el.closest('.row');
      if(row) row.classList.add('ama-hide'); else if(el) el.classList.add('ama-hide');
    });
    document.querySelectorAll('.stu').forEach(function(stu, i){
      var age = stu.querySelector('.sage');
      if(!age || stu.querySelector('.sdob')) return;
      var holder = age.parentNode;
      var lab = holder.querySelector('label');
      if(lab) lab.textContent = 'Date of birth';
      var dob = document.createElement('input');
      dob.type = 'date'; dob.className = 'sdob'; dob.id = 'sdob' + i;
      holder.insertBefore(dob, age);
      age.classList.add('ama-hide');
      dob.addEventListener('change', function(){
        if(!dob.value){ age.value = ''; return; }
        var b = new Date(dob.value), n = new Date();
        var a = n.getFullYear() - b.getFullYear();
        var m = n.getMonth() - b.getMonth();
        if(m < 0 || (m === 0 && n.getDate() < b.getDate())) a--;
        age.value = a >= 0 ? String(a) : '';
        age.dispatchEvent(new Event('input', {bubbles:true}));
        age.dispatchEvent(new Event('change', {bubbles:true}));
      });
    });
  }
  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', function(){ setTimeout(go, 400); });
  } else { setTimeout(go, 400); }
  document.addEventListener('change', function(e){
    if(e.target && e.target.id === 'cnt') setTimeout(go, 120);
  });
})();
