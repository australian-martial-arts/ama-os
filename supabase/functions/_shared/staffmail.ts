// 2 Jan 2027 (Tate: "make the staff email notifications of signed form and new rec and all that look better and easier to read").
// One layout for every staff notification: what happened, what to do next, then the details. Empty details are left out.
// Only draws the emails. Nothing here sends: GHL's workflows still send theirs until Mark OKs these and GHL's are switched off at the same moment.
type V = unknown;
const s = (v: V) => String(v ?? "").trim();
const esc = (v: V) => s(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const G = "#1B7A3D", INK = "#1c2420", MUTE = "#5d6963", LINE = "#e3e8e5", F = "font-family:Arial,Helvetica,sans-serif;";
const TONE = { good: ["#e9f5ed", G], act: ["#fff4dc", "#8a5600"], info: ["#eaf1fa", "#235a97"] } as const;
export type Student = { name: string; info?: string; plan?: string; price?: string; parts?: [string, string][] }; // parts: each class and its price, when it's known
export type StaffMail = { subject: string; label: string; tone: keyof typeof TONE; who: string; line?: string; note?: string; todo?: string[]; facts?: [string, V][]; students?: Student[]; total?: string;
  more?: [string, [string, V][]][]; phone?: string; email?: string; link?: { text: string; url: string } };

const tel = (p: V) => { const d = s(p).replace(/[^\d+]/g, ""); return /^\+?\d{8,15}$/.test(d) ? d : ""; };
const mail = (e: V) => /^[^@\s"<>?&]+@[^@\s"<>?&]+\.[^@\s"<>?&]+$/.test(s(e)) ? s(e) : "";
const safe = (u: V) => /^https:\/\/[^\s"<>]+$/.test(s(u)) ? s(u) : "";
const kept = (L: [string, V][] = []) => L.filter(([, v]) => s(v) && !/^[.\-–]+$/.test(s(v))); // "Why now: ." is somebody skipping the box
const br = (v: V) => esc(v).replace(/\r?\n/g, "<br>");
const head = (t: string) => `<tr><td style="${F}padding:22px 24px 6px;font-size:15px;line-height:20px;font-weight:bold;color:${INK}">${esc(t)}</td></tr>`;
const rows = (L: [string, V][]) => `<tr><td style="padding:0 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${L.map(([k, v]) =>
  `<tr><td width="38%" valign="top" style="${F}padding:9px 12px 9px 0;border-top:1px solid ${LINE};font-size:14px;line-height:20px;color:${MUTE}">${esc(k)}</td><td valign="top" style="${F}padding:9px 0;border-top:1px solid ${LINE};font-size:15px;line-height:21px;color:${INK};word-break:break-word">${br(v)}</td></tr>`).join("")}</table></td></tr>`;
const btn = (t: string, u: string, main: boolean) => `<a href="${esc(u)}" style="${F}display:inline-block;white-space:nowrap;margin:0 8px 8px 0;padding:11px 16px;border-radius:6px;font-size:15px;line-height:20px;font-weight:bold;text-decoration:none;border:1px solid ${G};${main ? `background:${G};color:#ffffff` : `background:#ffffff;color:${G}`}">${esc(t)}</a> `;

export function staffHtml(m: StaffMail): string {
  const [bg, fg] = TONE[m.tone], facts = kept(m.facts), kids = (m.students ?? []).filter((k) => s(k.name) || s(k.plan)), more = (m.more ?? []).map(([t, L]) => [t, kept(L)] as [string, [string, V][]]).filter(([, L]) => L.length);
  const t = tel(m.phone), e = mail(m.email), u = safe(m.link?.url), B = [t ? btn("Call " + s(m.phone), "tel:" + t, true) : "", e ? btn("Email", "mailto:" + e, false) : "", u ? btn(m.link!.text, u, false) : ""].join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(m.subject)}</title></head>` +
    `<body style="margin:0;padding:0;background:#f2f5f3"><div style="display:none;max-height:0;overflow:hidden">${esc([m.line, m.todo?.[0] ?? m.note].filter(Boolean).join(" "))}</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f5f3"><tr><td align="center" style="padding:16px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${LINE};border-radius:8px">` +
    `<tr><td style="padding:22px 24px 0"><span style="${F}display:inline-block;padding:5px 10px;border-radius:4px;background:${bg};color:${fg};font-size:14px;line-height:18px;font-weight:bold">${esc(m.label)}</span></td></tr>` +
    `<tr><td style="${F}padding:12px 24px 0;font-size:25px;line-height:31px;font-weight:bold;color:${INK}">${esc(m.who)}</td></tr>` +
    (m.line ? `<tr><td style="${F}padding:5px 24px 0;font-size:16px;line-height:23px;color:${MUTE}">${esc(m.line)}</td></tr>` : "") +
    (B ? `<tr><td style="padding:16px 24px 0">${B}</td></tr>` : "") +
    (m.note ? `<tr><td style="${F}padding:10px 24px 0;font-size:16px;line-height:23px;color:${INK}">${esc(m.note)}</td></tr>` : "") +
    (m.todo?.length ? `<tr><td style="padding:10px 24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};border-radius:6px"><tr><td style="${F}padding:14px 16px;font-size:16px;line-height:23px;color:${INK}"><strong>To do</strong>${m.todo.map((x, i) => `<br>${m.todo!.length > 1 ? i + 1 + ". " : ""}${esc(x)}`).join("")}</td></tr></table></td></tr>` : "") +
    (kids.length ? head(kids.length === 1 ? "Student" : kids.length + " students") + `<tr><td style="padding:0 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${kids.map((k) =>
      `<tr><td valign="top" style="${F}padding:10px 12px 10px 0;border-top:1px solid ${LINE};font-size:16px;line-height:22px;color:${INK}"><strong>${esc(k.name || "Name not given yet")}</strong>${k.info ? `<br><span style="font-size:14px;color:${MUTE}">${esc(k.info)}</span>` : ""}</td><td valign="top" align="right" style="${F}padding:10px 0;border-top:1px solid ${LINE};font-size:15px;line-height:22px;color:${INK}">${k.parts?.length ? k.parts.map(([a, b]) => esc(a) + " " + esc(b)).join("<br>") : esc(k.plan)}${k.price ? `<br><strong>${esc(k.price)}</strong>` : ""}</td></tr>`).join("")}${m.total ? `<tr><td style="${F}padding:10px 12px 10px 0;border-top:2px solid ${INK};font-size:16px;line-height:22px;color:${INK}"><strong>Family total</strong></td><td align="right" style="${F}padding:10px 0;border-top:2px solid ${INK};font-size:16px;line-height:22px;color:${INK}"><strong>${esc(m.total)}</strong></td></tr>` : ""}</table></td></tr>` : "") +
    (facts.length ? head("Details") + rows(facts) : "") + more.map(([h, L]) => head(h) + rows(L)).join("") +
    `<tr><td style="${F}padding:20px 24px 22px;font-size:13px;line-height:19px;color:${MUTE}">Automatic staff email from AMA. For staff only, please don't forward it to families.</td></tr></table></td></tr></table></body></html>`;
}
/** The same email as plain text. */
export function staffText(m: StaffMail): string {
  const L = (x: [string, V][] = []) => kept(x).map(([k, v]) => k + ": " + s(v)).join("\n");
  return [m.label + ": " + m.who, m.line, m.note, m.todo?.length ? "To do:\n" + m.todo.map((x) => "- " + x).join("\n") : "", [m.phone && "Phone: " + m.phone, m.email && "Email: " + m.email].filter(Boolean).join("\n"),
    (m.students ?? []).filter((k) => s(k.name) || s(k.plan)).map((k) => "- " + [k.name || "Name not given yet", k.info, k.parts?.length ? k.parts.map((x) => x.join(" ")).join(" + ") : k.plan, k.price].filter(Boolean).join(", ")).concat(m.total ? ["Family total: " + m.total] : []).join("\n"), L(m.facts), ...(m.more ?? []).map(([h, x]) => kept(x).length ? h + "\n" + L(x) : "")].filter(Boolean).join("\n\n");
}

type Fam = { name: string; phone?: string; email?: string; school?: string; students?: Student[]; total?: string; link?: StaffMail["link"] };
const base = (f: Fam) => ({ who: f.name, phone: f.phone, email: f.email, link: f.link, students: f.students, total: f.total });
const nk = (f: Fam) => { const n = f.students?.length ?? 0; return n ? n + (n === 1 ? " student" : " students") : ""; };
const at = (f: Fam, ...x: V[]) => [nk(f), f.school, ...x].map(s).filter(Boolean).join(", ");

export const recMail = (f: Fam, r: { by: string; weekly?: string; today?: string; promo?: string; start?: string; why?: string; whyNow?: string; score?: string; time?: string; referred?: string; manual?: boolean; changed?: boolean }): StaffMail => ({ ...base(f),
  subject: (r.changed ? "Changed recommendation: " : "New recommendation: ") + f.name + (f.school ? ", " + f.school : ""), label: r.changed ? "Changed recommendation" : "New recommendation", tone: r.manual ? "act" : "info", line: at(f, r.by && "recommended by " + r.by),
  note: r.changed ? "They've been sent the new joining link. The old one no longer works." : "They've been sent their joining link.", todo: r.manual ? ["Set up their payment by hand in EFC once the joining form is signed."] : [],
  facts: [["Weekly total", r.weekly], ["To get started", r.today], ["Promotion", /^none$/i.test(s(r.promo)) ? "" : r.promo], ["Wants to start", r.start]],
  more: [["Why they're joining", [["Why", r.why], ["Why now", r.whyNow], ["How important", r.score], ["Timeframe", r.time], ["Referred by", r.referred]]]] });
export const signedMail = (f: Fam, r: { days?: string; programs?: string; medical?: string; emergency?: string; heard?: string; photoNo?: boolean; address?: string; signedAt?: string; weekly?: string; pay?: string; manual?: boolean }): StaffMail => ({ ...base(f),
  subject: "Joining form signed: " + f.name + (f.school ? ", " + f.school : ""), label: "Joining form signed", tone: r.manual ? "act" : "good", line: at(f, r.signedAt && "signed " + r.signedAt),
  todo: [r.manual ? "Set up their payment by hand in EFC, then send them the link." : "Check they finish setting up payment. They've been sent the link."],
  facts: [["Medical", r.medical || "None given"], ["Photos and video", r.photoNo ? "NO. Don't use photos or video" : "OK to use"], ["Training times", r.days], ["Programs", r.programs], ["Weekly total", r.weekly], ["Payment", r.pay]],
  more: [["Contact", [["Emergency contact", r.emergency], ["Address", r.address], ["How they heard about us", r.heard]]]] });
export const manualMail = (f: Fam, r: { start?: string; far?: boolean; weekly?: string; fees?: string; memberships?: string }): StaffMail => ({ ...base(f),
  subject: (r.start ? "Later start, set up payment: " : "Set up payment by hand: ") + f.name + (f.school ? ", " + f.school : ""), label: r.start ? "Later start: set up payment" : "Set up payment by hand", tone: "act", line: at(f, "joining form signed"),
  // Tate, 1 Jan: a start more than 2 weeks away pays the joining and uniform fees on the spot
  todo: [...(r.start && r.far ? ["Take the joining and uniform fees" + (s(r.fees) ? " (" + s(r.fees) + ")" : "") + " now. They start more than 2 weeks away."] : []), "Set up their membership in EFC" + (r.start ? ", starting " + r.start : "") + ".", "Send them the payment link, or call to set it up."],
  facts: [["Why by hand", r.start ? "They picked a later start date" : "No EFC link matches their memberships"], ["Start date", r.start], ["Memberships", r.memberships], ["Weekly total", r.weekly], ["Joining and uniform", r.fees]] });
export const enrolledMail = (f: Fam, r: { weekly?: string; first?: string; days?: string; medical?: string; address?: string }): StaffMail => ({ ...base(f),
  subject: "Enrolled: " + f.name + (f.school ? ", " + f.school : ""), label: "Enrolled", tone: "good", line: at(f, "form signed and payment set up"), todo: ["Have their uniform and belt ready for their first class."],
  facts: [["First class", r.first], ["Training times", r.days], ["Medical", r.medical || "None given"], ["Weekly total", r.weekly], ["Address", r.address]] });
export const enquiryMail = (f: Fam, r: { message?: string; postcode?: string; source?: string }): StaffMail => ({ ...base(f),
  subject: "New enquiry: " + f.name + (f.school ? ", " + f.school : ""), label: "New enquiry", tone: "act", line: at(f), todo: ["Call them to book a trial."], facts: [["Message", r.message], ["Postcode", r.postcode], ["Came from", r.source]] });
export const trialMail = (f: Fam, r: { when: string; cls?: string; notes?: string }): StaffMail => ({ ...base(f),
  subject: "Trial booked: " + (f.students?.[0]?.name || f.name) + ", " + r.when, label: "Trial booked", tone: "good", line: [r.when, f.school].filter(Boolean).join(", "), facts: [["Class", r.cls], ["Notes", r.notes]] });
