
(function(){
  function tidy(el){
    if(!el) return;
    var v = (el.value || '').replace(/[\s()\-\.]/g, '');
    if(v === el.value) return;
    el.value = v;
    el.dispatchEvent(new Event('input', {bubbles:true}));
    el.dispatchEvent(new Event('change', {bubbles:true}));
  }
  function run(){
    tidy(document.getElementById('ph'));
    tidy(document.querySelector('input[name="phone"]'));
  }
  document.addEventListener('blur', function(e){
    if(e.target && e.target.id === 'ph') tidy(e.target);
  }, true);
  document.addEventListener('click', function(e){
    if(e.target && (e.target.id === 'calc' || e.target.id === 'agree')) run();
  }, true);
})();
