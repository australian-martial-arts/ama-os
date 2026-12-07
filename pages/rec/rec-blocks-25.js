
(function(){
  function sync(){
    var rows = document.querySelectorAll('.stu');
    for(var i = 0; i < 4; i++){
      var target = document.querySelector('input[data-q="student_' + (i + 1) + '_date_of_birth"]');
      if(!target) continue;
      var src = rows[i] ? rows[i].querySelector('.sdob') : null;
      var val = (src && src.value) ? src.value : '';
      if(target.value === val) continue;
      target.value = val;
      target.dispatchEvent(new Event('input', {bubbles:true}));
      target.dispatchEvent(new Event('change', {bubbles:true}));
    }
  }
  document.addEventListener('change', function(e){
    if(e.target && e.target.classList && e.target.classList.contains('sdob')) sync();
  });
  document.addEventListener('click', function(e){
    if(e.target && (e.target.id === 'calc' || e.target.id === 'agree')) sync();
  }, true);
})();
