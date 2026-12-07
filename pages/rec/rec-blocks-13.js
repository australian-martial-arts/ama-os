
/* AMA - EFC payment links for Sydenham, Concord and Sylvania.
   In EFC these three schools share Marrickville's package folder, so every school
   uses the SAME package id; only the school's own id changes inside the link.
   This block builds the link from those two ids instead of storing 207 pasted URLs.
   Verified against EFC on 11 Aug 2026: all 69 combinations x 4 schools returned a
   live page with the correct school name and the correct weekly price. 0 failures.
   Auburn is deliberately NOT here - it is not set up in EFC and its pricing differs,
   so it still falls through to a manual-billing task. */
(function(){
  var EFC_LOC = {
    "Marrickville":"f39cf2f5-a3e0-47bc-97cc-bc05c9b2bc58",
    "Sydenham":"5af07764-95bc-4caf-b889-ba846e409dc5",
    "Concord":"7ca1c142-be41-4d02-b5eb-13534b23043b",
    "Sylvania":"a5a5ab24-e85d-4e14-ac16-1d9c189ff0dd"
  };
  var PKG = {
    "G":"44667014-0515-4f0f-b16a-b0ed3a5960d9",
    "K":"3c92c5bb-9246-48a5-b536-e1e9f03e5abd",
    "U":"7d46e70e-03bc-4dfd-b962-c8908eacbd1b",
    "W":"143918e4-d1dd-4713-ba5d-8906a78f4b15",
    "G,G":"d5980834-fd3e-458f-b706-5da270943f7b",
    "G,K":"7e1cbbd0-8e8a-418b-8919-5959fedf54cd",
    "G,U":"26d0c233-8c5b-4fc2-bcbb-f486ec9359a6",
    "G,W":"919c4449-25e9-40d8-b7ed-09b734b639e9",
    "K,K":"5541de25-62c4-44fb-9f1f-e538c0dbc996",
    "K,U":"8cd59da8-8f32-4502-bfe0-4d9d5614ca3c",
    "K,W":"b173cc6e-911a-4fdc-8292-527f7612fe29",
    "U,U":"db5af10f-03dc-49f0-b265-57b185135ce8",
    "U,W":"2252087b-7945-468c-90c2-5273dc98cc76",
    "W,W":"248e4413-f5d9-4a59-adc4-1ecab6bfea91",
    "G,G,G":"f754c7f0-6061-4682-85e6-37111e2b0753",
    "G,G,K":"28dff1c9-87c9-4ed4-ae82-d1cf2ebf7a49",
    "G,G,U":"df6d4a1f-7409-4a98-b8d7-5992064d5a0a",
    "G,G,W":"936b5629-8501-4876-bc62-1e6a71318069",
    "G,K,K":"efaf0b83-9a1b-4ee2-8118-55f0482829d5",
    "G,K,U":"67f36ae8-e99b-42f7-bffa-9841ff559442",
    "G,K,W":"9c448e1c-fd48-4aa4-8595-daac95c0bfc8",
    "G,U,U":"a09db173-a2b3-4446-a1dc-0abd451ba7e3",
    "G,U,W":"69a1f78f-6da8-4dec-b809-f7d3acd87a93",
    "G,W,W":"c3ed0137-9f68-4fee-ab96-0e4113721478",
    "K,K,K":"54b22f86-359c-41fc-ba3c-6fc9e31ebd94",
    "K,K,U":"85337ac9-86a0-45cc-b424-af76192c6a41",
    "K,K,W":"5d4aa3c8-c71c-4a21-9bb5-4cd33dcb4312",
    "K,U,U":"342bb565-503b-4fc7-a16e-a357e04b8c89",
    "K,U,W":"7511d168-d2e9-4ec1-86ff-67119692478b",
    "K,W,W":"3493204c-88de-46ad-ba28-3633f38db6e5",
    "U,U,U":"8d4f99d4-a44b-4d2f-9dd3-5da23abd5201",
    "U,U,W":"3d974119-a513-4cb7-b34e-c8503f7e1edd",
    "U,W,W":"485baeca-ebf3-46bd-aa0a-9e7054c8ff06",
    "W,W,W":"ef6771af-0528-4818-845a-1d038daec88f",
    "G,G,G,G":"8f6d32cc-ff75-4b19-b6b8-ab690a1e7b15",
    "G,G,G,K":"89bdffec-0291-445b-9479-c6ddea916d14",
    "G,G,G,U":"8e7b428d-5f11-4f63-8a96-bb45e52b9b00",
    "G,G,G,W":"00914446-2ea6-4ce0-b75a-472a85662be9",
    "G,G,K,K":"0dfde982-9f29-4397-9550-498b3f17c8c1",
    "G,G,K,U":"9eada4d3-2ec2-4fc7-828d-4bb1fbdf788f",
    "G,G,K,W":"431e92d3-1bd1-4c36-9a71-a84dd39bd94d",
    "G,G,U,U":"00b63f8f-38bd-4f96-b388-e9bd501a1773",
    "G,G,U,W":"b1f254aa-c589-49ad-9f4d-86a05ad3363e",
    "G,G,W,W":"8f225329-610b-4492-8e34-26daed3a877d",
    "G,K,K,K":"cd709aa3-5e2d-405b-acad-13bdb4805ad7",
    "G,K,K,U":"51d86e18-a5ce-4f60-aee3-ca20b9ed6a34",
    "G,K,K,W":"5cd0d5a5-086f-479e-99db-05acda934273",
    "G,K,U,U":"d06da013-4a4a-4afe-bcf4-34fb13c287fa",
    "G,K,U,W":"20420932-fbce-49cd-a350-579e3dcdeb69",
    "G,K,W,W":"27bb8b1d-edcf-404c-b43b-26ff49bf22a6",
    "G,U,U,U":"cf4dc631-66d6-4b2d-a955-2497dfffc2fb",
    "G,U,U,W":"afed6cad-1130-4b3a-b9b6-0344918b1db6",
    "G,U,W,W":"ec3e965f-2323-4b26-b8b7-56ac64982a48",
    "G,W,W,W":"f1f170a5-e238-4e9f-b65d-249f8df37a70",
    "K,K,K,K":"f8e239d2-8773-4bc2-9a1b-e585708fc75f",
    "K,K,K,U":"e6abc1f8-1594-4f52-baa4-866c5d77e6dd",
    "K,K,K,W":"5b3d999d-fb35-48e2-9a98-1e66408f7620",
    "K,K,U,U":"96bc011b-4a4e-44ef-85fe-274b63de703f",
    "K,K,U,W":"021ca0ce-7c66-4086-b1d8-037579950a47",
    "K,K,W,W":"1234368b-af7f-4302-9525-4500202650bd",
    "K,U,U,U":"1fe17f5e-a30c-4a3e-b3e6-379fb2807316",
    "K,U,U,W":"96466f58-f7e4-466d-a49c-1babcde3f7ab",
    "K,U,W,W":"22421317-f46c-4a21-8970-b69a38e2712d",
    "K,W,W,W":"6a9de2c8-73fa-4217-aaf0-fb41c235607b",
    "U,U,U,U":"e589d3dd-4c4d-48e7-b243-c76c0bf7e050",
    "U,U,U,W":"43695131-515c-4f4f-9da5-3455d3895bae",
    "U,U,W,W":"55c849f8-ea64-45e3-93c6-d181aa12f1f0",
    "U,W,W,W":"7ff890e6-cee6-48f8-8f37-93d0ff86d157",
    "W,W,W,W":"8df56343-1218-4425-9045-4b816da3178d"
  };

  function b64url(s){
    return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  }
  function build(loc, key){
    var l = EFC_LOC[loc], p = PKG[key];
    if (!l || !p) return "";
    return "https://forms.efcaquila.net/package?token=" +
           b64url('{"LocationID":"' + l + '","PackageID":"' + p + '"}');
  }

  /* Keep Marrickville on its existing, already-live links. Only fall back to the
     builder if the old table has no entry for that combination. */
  var prev = (typeof efcLink === "function") ? efcLink : null;
  window.efcLink = function(loc, key){
    if (loc === "Marrickville" && prev){
      var m = "";
      try { m = prev(loc, key); } catch(e){}
      if (m) return m;
    }
    return build(loc, key);
  };

  try {
    LINK_READY.Sydenham = true;
    LINK_READY.Concord  = true;
    LINK_READY.Sylvania = true;
  } catch(e){}

  /* Keep the on-screen "no payment link" warning honest.
     LINK_READY is per venue, but during a promotion a venue can have normal
     packages and no promo packages, so the real test is whether a link actually
     came back. Runs after the page's own calc handler. */
  document.addEventListener("click", function(e){
    if (!e.target || e.target.id !== "calc") return;
    setTimeout(function(){
      try {
        if (!state || !state.loc) return;
        var box = document.getElementById("manual");
        if (!box) return;
        if (document.getElementById("exist").value === "Yes") return;  /* page already handles this */
        var link = (typeof window.efcPromoLink === "function")
                     ? window.efcPromoLink(state.loc, state.key)
                     : window.efcLink(state.loc, state.key);
        if (link){
          box.classList.add("hide");
        } else {
          box.innerHTML = "<strong>No payment link for this combination at " + state.loc +
            " yet.</strong> The joining form will still go out and the office will get a task " +
            "to set the payment up by hand.";
          box.classList.remove("hide");
        }
      } catch(err){}
    }, 0);
  }, false);
})();
