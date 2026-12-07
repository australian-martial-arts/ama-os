
/* Normalise Australian mobiles before they reach the intake form.
   +61432917313 and 61432917313 both become 0432917313.
   GHL's phone field silently drops some E.164 input, which kills the SMS. */
(function(){
  var _snPhone = setNative;
  setNative = function(el, val){
    try {
      var k = el && el.getAttribute ? el.getAttribute('data-q') : null;
      if (k === 'phone' && typeof val === 'string' && val) {
        var v = val.replace(/[^0-9+]/g, '');
        if (v.indexOf('+61') === 0) v = '0' + v.slice(3);
        else if (v.indexOf('61') === 0 && v.length === 11) v = '0' + v.slice(2);
        if (v) val = v;
      }
    } catch(e){}
    return _snPhone(el, val);
  };
})();
