
(function(){
  var HALF = ['existing family','referral'];
  function dress(){
    var step1 = document.getElementById('step1');
    if(!step1) return false;

    // number the panels in the order staff work through them
    var cards = step1.querySelectorAll(':scope > .card');
    cards.forEach(function(c, i){
      var h = c.querySelector('h2');
      if(h && !h.getAttribute('data-n')){
        h.setAttribute('data-n', (i + 1) < 10 ? '0' + (i + 1) : String(i + 1));
      }
      if(h && HALF.indexOf(h.textContent.trim().toLowerCase()) > -1) c.classList.add('ama-half');
    });

    // masthead: wrap the logo and title, add the academy name and a step indicator
    var head = document.querySelector('.amawrap header');
    if(head && !head.querySelector('.ama-mast')){
      var mast = document.createElement('div');
      mast.className = 'ama-mast';
      while(head.firstChild) mast.appendChild(head.firstChild);
      head.appendChild(mast);
      var t = mast.querySelector('.t');
      if(t) t.innerHTML = 'Australian Martial Arts<small>Enrolment recommendation - staff use</small>';
      var steps = document.createElement('div');
      steps.className = 'ama-steps';
      steps.innerHTML = '<b data-s="1">1 Details</b><b data-s="2">2 The numbers</b><b data-s="3">3 Sent</b>';
      mast.appendChild(steps);
    }

    if(!document.querySelector('.ama-foot')){
      var f = document.createElement('div');
      f.className = 'ama-foot';
      f.textContent = 'Australian Martial Arts Academy - internal use only';
      var wrap = document.querySelector('.amawrap .wrap');
      if(wrap && wrap.parentNode) wrap.parentNode.appendChild(f);
    }
    return true;
  }

  function mark(){
    var on = '1';
    var s2 = document.getElementById('step2'), s3 = document.getElementById('step3');
    if(s3 && !s3.classList.contains('hide')) on = '3';
    else if(s2 && !s2.classList.contains('hide')) on = '2';
    document.querySelectorAll('.ama-steps b').forEach(function(b){
      b.classList.toggle('on', b.getAttribute('data-s') === on);
    });
  }

  var tries = 0;
  var t = setInterval(function(){
    tries++;
    if(dress() || tries > 40){ clearInterval(t); mark(); }
  }, 300);
  document.addEventListener('click', function(){ setTimeout(mark, 120); }, true);
  document.addEventListener('change', function(e){
    if(e.target && e.target.id === 'cnt') setTimeout(dress, 150);
  });
})();
