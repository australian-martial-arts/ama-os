
const WEBHOOK = "https://services.leadconnectorhq.com/hooks/mJHWOMMUzCTf7U6UVESA/webhook-trigger/d30a74dd-c276-4796-a261-c5a1fe479730";
const LINK_READY = {"Marrickville":true,"Concord":false,"Sydenham":false,"Auburn":false,"Sylvania":false};
const TIERS = {
  "W":{name:"1 Per Week", rate:35,  uniform:130, joining:75},
  "K":{name:"Kickstarter",rate:59,  uniform:130, joining:75},
  "G":{name:"Gold",       rate:65,  uniform:65,  joining:75},
  "U":{name:"Unlimited",  rate:120, uniform:0,   joining:0}
};
const money = n => "$" + n.toLocaleString("en-AU",{minimumFractionDigits:2,maximumFractionDigits:2});
const $ = id => document.getElementById(id);
const esc = t => (t||"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));

function buildStudents(){
  const n = +$("cnt").value, box = $("students");
  box.innerHTML = "";
  for(let i=1;i<=n;i++){
    const d=document.createElement("div"); d.className="stu";
    d.innerHTML = '<div class="n">Member '+i+'</div>'+
      '<div class="grid2"><div><label style="font-weight:500">Name</label><input class="snm"></div>'+
      '<div><label style="font-weight:500">Age</label><input class="sage" inputmode="numeric" style="max-width:110px"></div></div>'+
      '<div style="margin-top:10px"><label style="font-weight:500">Membership</label>'+
      '<select class="mem"><option value="">Select…</option>'+
      Object.keys(TIERS).map(k=>'<option value="'+k+'">'+TIERS[k].name+' — $'+TIERS[k].rate+'/wk</option>').join("")+
      '</select></div>';
    box.appendChild(d);
  }
}
$("cnt").addEventListener("change",buildStudents);
$("exist").addEventListener("change",()=>$("existNameRow").classList.toggle("hide",$("exist").value!=="Yes"));
buildStudents();

function priceOf(codes){
  // 25% off from the third member, applied to the cheapest so order of joining never penalises them
  const order=codes.map((c,i)=>i).sort((a,b)=>TIERS[codes[a]].rate-TIERS[codes[b]].rate);
  const disc = Math.max(0, codes.length-2);
  const off = {}; order.slice(0,disc).forEach(i=>{off[i]=1;});
  // returned in the SAME order as entered, so member names always line up
  return codes.map(function(c,i){
    var on = !!off[i];
    return {code:c, rate:TIERS[c].rate, discounted:on, charged:on ? TIERS[c].rate*0.75 : TIERS[c].rate};
  });
}

let state={};
$("calc").addEventListener("click",()=>{
  const codes=[...document.querySelectorAll(".mem")].map(s=>s.value);
  const names=[...document.querySelectorAll(".snm")].map(s=>s.value.trim());
  const ages =[...document.querySelectorAll(".sage")].map(s=>s.value.trim());
  const miss=[];
  if(!$("fn").value.trim()) miss.push("first name");
  if(!$("ph").value.trim()) miss.push("mobile");
  if(!$("em").value.trim()) miss.push("email");
  if(!$("loc").value) miss.push("location");
  if(!$("staff").value) miss.push("staff member");
  if(!$("why").value.trim()) miss.push("why");
  if(!$("whynow").value.trim()) miss.push("why now");
  if(!$("score").value) miss.push("importance score");
  if(!$("tf").value) miss.push("timeframe");
  if(codes.some(c=>!c)) miss.push("a membership for every member");
  if(miss.length){ $("err1").textContent="Still needed: "+miss.join(", ")+"."; $("err1").classList.remove("hide"); return; }
  $("err1").classList.add("hide");

  const key=[...codes].sort().join(",");
  const loc=$("loc").value;
  const linkReady=!!LINK_READY[loc];
  const parts=priceOf(codes);
  const weekly=parts.reduce((s,p)=>s+p.charged,0);
  const upfront=codes.reduce((s,c)=>s+TIERS[c].uniform+TIERS[c].joining,0);
  state={codes,names,ages,key,loc,linkReady,weekly,upfront};

  $("qtitle").textContent = codes.length===1 ? TIERS[codes[0]].name+" · "+loc : codes.length+" members · "+loc;
  $("wklines").innerHTML = parts.map((p,i)=>
    '<div class="line"><span class="d">'+esc(state.names[i]||('Member '+(i+1)))+' — '+TIERS[p.code].name+
    (p.discounted?' <em style="color:#1B7A3D">(25% family discount)</em>':'')+
    '</span><span>'+money(p.charged)+'</span></div>').join("");
  $("wktot").textContent=money(weekly);
  $("whybox").innerHTML =
    '<strong>Why:</strong> '+esc($("why").value.trim())+'<br>'+
    '<strong>Why now:</strong> '+esc($("whynow").value.trim())+'<br>'+
    '<strong>Importance:</strong> '+$("score").value+'/10 &nbsp;·&nbsp; <strong>Timeframe:</strong> '+$("tf").value;

  $("uplines").innerHTML = codes.map((c,i)=>{
    const t=TIERS[c], tot=t.uniform+t.joining;
    const d = tot===0 ? "included" : [t.uniform?"uniform "+money(t.uniform):null, t.joining?"joining fee "+money(t.joining):null].filter(Boolean).join(" + ");
    return '<div class="line"><span class="d">'+esc(names[i]||('Member '+(i+1)))+' — '+t.name+'<br><span style="font-size:12.5px;color:#8b959e">'+d+'</span></span><span>'+money(tot)+'</span></div>';
  }).join("");
  $("uptot").textContent=upfront===0?"Nothing":money(upfront);
  $("upsub").textContent=upfront===0?"No uniform or joining fee on this membership.":"Uniform and joining fee, charged once per member.";

  const m=$("manual");
  if($("exist").value==="Yes"){
    m.innerHTML="<strong>Existing family member.</strong> They'll get the joining form as normal, but the payment step will come to the office as a task — we can't add them to an existing agreement automatically.";
    m.classList.remove("hide");
  } else if(!state.linkReady){
    m.innerHTML="<strong>No payment link for "+loc+" yet.</strong> The joining form will still go out and the office will get a task to set the payment up by hand.";
    m.classList.remove("hide");
  } else m.classList.add("hide");

  $("step1").classList.add("hide"); $("step2").classList.remove("hide"); window.scrollTo(0,0);
});

$("back").addEventListener("click",()=>{ $("step2").classList.add("hide"); $("step1").classList.remove("hide"); window.scrollTo(0,0); });

function q(k){ return document.querySelector('[data-q="'+k+'"]'); }
function setNative(el,val){
  if(!el) return false;
  var proto = el.tagName==="SELECT" ? window.HTMLSelectElement.prototype
            : el.tagName==="TEXTAREA" ? window.HTMLTextAreaElement.prototype
            : window.HTMLInputElement.prototype;
  var d = Object.getOwnPropertyDescriptor(proto,"value");
  if(d && d.set) d.set.call(el,val); else el.value = val;
  el.dispatchEvent(new Event("input",{bubbles:true}));
  el.dispatchEvent(new Event("change",{bubbles:true}));
  el.dispatchEvent(new Event("blur",{bubbles:true}));
  return true;
}
function hideIntakeForm(){
  var items = document.querySelectorAll(".form-builder--item");
  for(var i=0;i<items.length;i++){ items[i].style.display="none"; }
  var btns = document.querySelectorAll("button");
  for(var j=0;j<btns.length;j++){
    if(btns[j].innerText.trim()==="Submit"){
      var box = btns[j].closest(".form-builder--item") || btns[j].parentElement;
      if(box) box.style.display="none";
    }
  }
}
hideIntakeForm();
setTimeout(hideIntakeForm,1200);
setTimeout(hideIntakeForm,3000);

function intakeSubmitButton(){
  var btns = document.querySelectorAll("button");
  for(var i=0;i<btns.length;i++){ if(btns[i].innerText.trim()==="Submit") return btns[i]; }
  return null;
}

$("agree").addEventListener("click",function(){
  var btn=$("agree"); btn.disabled=true; btn.textContent="Sending\u2026";
  var tierName = function(c){ return TIERS[c].name; };
  var members = state.codes.map(function(c,i){
    return (state.names[i]||("Member "+(i+1)))+":"+tierName(c);
  }).join("|");
  var params = "loc="+encodeURIComponent(state.loc)+
               "&w="+state.weekly.toFixed(2)+
               "&u="+state.upfront.toFixed(2)+
               "&m="+encodeURIComponent(members);
  var readable = state.codes.map(function(c,i){
    return (state.names[i]||("Member "+(i+1)))+" \u2014 "+tierName(c);
  }).join(", ");
  var manual = (!state.linkReady || $("exist").value==="Yes") ? "Yes" : "No";
  var summaryLines = [
    "Venue: "+state.loc,
    "Members: "+readable,
    "Ages: "+state.ages.filter(Boolean).join(", "),
    "Weekly: "+money(state.weekly)+"   Due today: "+(state.upfront===0?"Nothing":money(state.upfront)),
    "Combination key: "+state.key,
    "Primary goal: "+$("g1").value.trim(),
    "Secondary goal: "+$("g2").value.trim(),
    "Desired outcome: "+$("outcome").value.trim(),
    "Decision maker: "+$("dm").value.trim(),
    "Commitment: "+$("commit").value,
    "Existing family member: "+$("exist").value+($("exist").value==="Yes"?" ("+$("existName").value.trim()+")":""),
    "Recommended by: "+$("staff").value,
    "Notes: "+$("notes").value.trim()
  ];

  setNative(q("first_name"), $("fn").value.trim());
  setNative(q("last_name"),  $("ln").value.trim());
  setNative(q("phone"),      $("ph").value.trim());
  setNative(q("email"),      $("em").value.trim());
  setNative(q("staff_member"), $("staff").value);
  setNative(q("membership_combination_key"), state.key);
  setNative(q("joining_link_params"), params);
  setNative(q("needs_manual_billing"), manual);
  setNative(q("recommended_memberships"), readable);
  setNative(q("why_-_problem_identified"), $("why").value.trim());
  setNative(q("why_now"), $("whynow").value.trim());
  setNative(q("importance_score"), $("score").value);
  setNative(q("timeframe"), $("tf").value);
  setNative(q("recommendation_summary"), summaryLines.join("\n"));

  var sb = intakeSubmitButton();
  if(!sb){
    $("err2").textContent="Couldn\u2019t reach the enrolment system \u2014 tell the office before the family leaves.";
    $("err2").classList.remove("hide");
    btn.disabled=false; btn.textContent="Agree & send";
    return;
  }
  sb.click();
  $("doneMsg").textContent = $("fn").value.trim()+" will get the joining form by text and email now.";
  $("step2").classList.add("hide"); $("step3").classList.remove("hide"); window.scrollTo(0,0);
  setTimeout(hideIntakeForm,500);
  setTimeout(hideIntakeForm,2000);
});
