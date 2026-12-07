
(function(){
  function hidePipe(){
    var phone = document.querySelector('input[name="phone"]');
    if(!phone) return false;
    var row = phone.closest('.c-row') || phone.closest('.c-wrapper');
    if(!row || row.querySelector('.amawrap')) return false;
    row.classList.add('ama-datapipe');
    return true;
  }
  var tries = 0;
  var t = setInterval(function(){
    tries++;
    if(hidePipe() || tries > 40) clearInterval(t);
  }, 300);
})();
