
/* AMA - Part 4. Auburn EFC payment links.

   Auburn's packages live under the "Australian Martial Arts - West" location in
   EFC and have their own package ids - they are NOT the shared ones the other
   four schools use, because Auburn's prices differ.

   20 packages are built: every 1-member and 2-member combination. Three- and
   four-member Auburn families still fall through to a manual billing task,
   which is handled automatically - no link means the office gets the job.

   Verified 11 August 2026: every one of the 20 was opened and identified by its
   actual weekly and upfront price rather than by its name, because several EFC
   names are ambiguous. All 20 matched, none missing, none duplicated. */
(function(){
  var AUBURN_LOC = "eafda575-a10e-4656-a045-8e20201aad40";
  var AUBURN_PKG = {
    "G":"cc542eda-ec56-44a5-ae21-3ca6422df88b",
    "K":"d12f34b1-675f-4980-8023-f6f1d1f68014",
    "P":"3f13d529-0c56-46e8-8e6e-f03decf87db1",
    "U":"926985f3-8461-463a-b099-40efb97068ea",
    "W":"99dfbc7b-0b23-461f-bb96-457fd87cc6b8",
    "G,G":"245e4ea5-6d3a-48aa-9986-4b9336645fd9",
    "G,K":"d23e673f-f486-403c-8c6b-c0a96068dddd",
    "G,P":"c901e590-e188-4e8e-a29c-d66c286c2231",
    "G,U":"5c938145-5579-4d32-9e66-0e2a5a5bf19a",
    "G,W":"a3f0de8f-6ba5-4739-b10a-ccae8742f803",
    "K,K":"676d69ca-3280-4d06-a1a8-dc7066cffd7d",
    "K,P":"0b077b50-2aa8-4ca0-9316-df5c65b68d00",
    "K,U":"914a6236-2160-4465-afeb-67b5f6389fcd",
    "K,W":"73d29be1-e462-4b0a-a474-2551c4943202",
    "P,P":"1d355d40-2934-4f9d-ba02-b689040c0982",
    "P,U":"4a3f59b3-2b4b-4d9b-9d33-fd6308b4ca84",
    "P,W":"569b2f11-fe4d-46d4-8412-541e78c5702c",
    "U,U":"a5b7ee20-f0bc-4dea-b0d2-a70a05ae68d3",
    "U,W":"569edd9e-3162-493d-b793-e663ca19bfef",
    "W,W":"6490142b-6265-48b0-8968-f6f33dff9288"
  };

  function b64url(s){
    return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  }

  var prev = window.efcLink;
  window.efcLink = function(loc, key){
    if (loc === "Auburn"){
      var p = AUBURN_PKG[key];
      if (!p) return "";                    /* not built yet - manual billing */
      return "https://forms.efcaquila.net/package?token=" +
             b64url('{"LocationID":"' + AUBURN_LOC + '","PackageID":"' + p + '"}');
    }
    return prev ? prev(loc, key) : "";
  };

  /* Safe to switch on: the warning and the manual-billing flag both follow the
     actual link, so a 3- or 4-member Auburn family still routes to the office. */
  try { LINK_READY.Auburn = true; } catch(e){}
})();
