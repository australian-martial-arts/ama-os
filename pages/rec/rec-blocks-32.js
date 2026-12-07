
/* Walk-ins (23 Oct 2026): log each recommendation to the hub when staff press Agree & send, so families with no trial booked still show on the hub. */
(function(){
var a=document.getElementById('agree'); if(!a) return;
a.addEventListener('click',function(){
  try{
    var v=function(id){var e=document.getElementById(id);return e?String(e.value||'').trim():'';};
    var kids=[].map.call(document.querySelectorAll('.snm'),function(x){return x.value.trim();}).filter(Boolean).join(', ');
    if(!v('ph')||!window.AMA_HUB_POST) return;
    window.AMA_HUB_POST({kind:'reclog',first:v('fn'),last:v('ln'),mobile:v('ph'),email:v('em'),loc:v('loc'),staff:v('staff'),students:kids}).catch(function(){});
  }catch(e){}
});
})();
