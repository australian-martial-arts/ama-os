
(function(){
  function renumber(){
    var step1 = document.getElementById('step1');
    if(step1){
      var i = 0;
      step1.querySelectorAll(':scope > .card').forEach(function(c){
        var h = c.querySelector('h2');
        if(!h) return;
        i++;
        h.setAttribute('data-n', i < 10 ? '0' + i : String(i));
      });
    }
    document.querySelectorAll('.stu .n').forEach(function(n){
      if(/^member/i.test(n.textContent.trim())){
        n.textContent = n.textContent.trim().replace(/^member/i, 'Student');
      }
    });
  }
  setTimeout(renumber, 1200);
  setTimeout(renumber, 2600);
  document.addEventListener('change', function(e){
    if(e.target && e.target.id === 'cnt') setTimeout(renumber, 300);
  });
})();
