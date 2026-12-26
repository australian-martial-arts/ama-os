// 27 Dec 2026 (Tate: "for all messages like enquires where stuff is hard written fix it"): the hub writes its staff alerts as text messages
// ("AMA: ...", +614 numbers, a hub link pasted at the end). When one goes out as an AMA OS alert instead, tidy it for a phone notification:
// a proper title, no "AMA:" label, numbers as 0412 345 678, and the link moved to the tap (the alert opens it) instead of printed in the text.
// Words are otherwise left exactly as the hub (and Mark) wrote them. Texts that still go by SMS are not touched.
const SCHOOLS = "Marrickville|Concord|Sydenham|Auburn|Sylvania";
const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
export function tidyAlert(title0: string, body0: string, url0?: string) {
  let title = String(title0 || "AMA").trim(), body = String(body0 || "").trim(), url = url0 && url0 !== "/" ? url0 : "";
  // shift reminder: "8am shift at Marrickville in 30 minutes"
  const sh = /your (\S+) shift at AMA ?([A-Za-z]*) starts in (\d+) minutes/i.exec(body);
  if (sh) title = sh[1] + " shift" + (sh[2] ? " at " + sh[2] : "") + " in " + sh[3] + " minutes";
  else if (/^hi [^,]{1,30},\s*\S/i.test(title)) title = cap(title.replace(/^hi [^,]{1,30},\s*/i, ""));
  // the link: kept for the tap, taken out of the words
  const links = body.match(/https?:\/\/[^\s)]+/g) ?? [];
  if (links.length) {
    if (!url) url = links[links.length - 1].replace(/[.,;]+$/, "");
    body = body.replace(/\s*(?:(?:List|See and tick off|Record each call on the hub|Assign in the hub|Sales chase in the hub|Open it|Open)\s*:\s*)?https?:\/\/[^\s)]+/gi, "").trim();
    body = body.replace(/\s*:\s*$/, ".").replace(/\s+([.,])/g, "$1");
  }
  // "AMA:" labels; "AMA close the sale: ..." when the title already says it; "AMA Auburn: ..." keeps the school
  const tl = title.toLowerCase().replace(/[^a-z0-9 ]/g, "");
  const lead = /^AMA\s+([^:.\n]{2,60})[:.]\s*/.exec(body);
  if (/^AMA\s*:\s*/.test(body)) body = body.replace(/^AMA\s*:\s*/, "");
  else if (lead && lead[1].toLowerCase().replace(/[^a-z0-9 ]/g, "") === tl) body = body.slice(lead[0].length);
  else if (new RegExp("^AMA (" + SCHOOLS + ")\\b").test(body)) body = body.replace(/^AMA /, "");
  else if (/^AMA (freeze|cancellation|later start|close the sale)/i.test(body)) body = cap(body.replace(/^AMA /, ""));
  // numbers as people say them
  body = body.replace(/\+61\s?4(\d{2})\s?(\d{3})\s?(\d{3})\b/g, "04$1 $2 $3").replace(/\b04(\d{2})(\d{3})(\d{3})\b/g, "04$1 $2 $3");
  title = cap(title === "AMA" && /^(Hold|Cover|Still no cover)/i.test(body) ? title : title);
  // an AMA OS link opens inside the app, on whichever of its two addresses the person uses
  if (url) url = url.replace(/^https:\/\/ama-os\.(train-ama\.com|australianmartialarts\.com\.au)/i, "") || "/";
  // 27 Dec 2026 (Tate: "when i press the notification it just opens to ama os, fix it so it goes where i need to see it"):
  // an alert with no screen of its own (the hub's texts come with "/"), or one pointing at a hub page, opens the AMA OS screen it is about.
  const u = url || url0 || "/";
  if (u === "/" || /^\/?#?$/.test(u) || /train\.australianmartialarts\.com\.au|script\.google\.com/i.test(u)) { const r = routeFor(title + " " + body0); if (r) return { title, body: cap(body), url: r }; }
  return { title, body: cap(body), url: url || url0 };
}

// What an alert is about -> the AMA OS screen to open (the menu ids in site/index.html). First match wins.
const ROUTES: [RegExp, string][] = [
  [/after-trial check/i, "/#/check"], [/trials? (today|tonight)/i, "/#/today"], [/enquir/i, "/#/trials"],
  [/close the sale|payment setup/i, "/#/close"], [/later start/i, "/#/close"], [/efc check/i, "/#/efcchk"],
  [/promotion/i, "/#/promos"], [/staff updates/i, "/#/updates"], [/leave request|need cover|no cover|not clocked on|clocked on/i, "/#/pay"],
  [/early stop|cancel/i, "/#/cancels"], [/\bhold\b|\bholds\b|pause/i, "/#/holds"], [/new member/i, "/#/newmem"], [/absen/i, "/#/absent"],
  [/referral/i, "/#/referrals"], [/grading/i, "/#/grading"], [/party|parties/i, "/#/parties"], [/camp/i, "/#/camp"],
  [/shift .* in \d+ minutes|your .* shift/i, "/#/myday"],
];
export function routeFor(text: string) { for (const [re, r] of ROUTES) if (re.test(text)) return r; return ""; }
