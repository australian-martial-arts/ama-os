// 2 Jan 2027 (Tate: "lets replace it"): what happens after a family signs the joining form, done by AMA OS in place of the GHL workflow
// "Enrolment 2026 - 2. Joining Form to Payment Setup": the payment link text, the signed copy by email, three reminders until the payment
// is set up, and the family's card on GHL's Enrolment 2026 board. The texts are word for word what GHL sent (read back from the texts
// kept in AMA OS: 106 of the first one), at the same gaps: 3 hours, then a day, then two days, 8am to 8pm only.
// One owner per family: the form marks its row (joins.flow) when AMA OS takes it, and only then is the GHL workflow not started. Families
// already in the GHL workflow finish there. Switch (ama_os.settings join_flow): off (GHL, the default) | test (names with "test") | on.
import { sql } from "./amaos.ts";
import { chaseOpps, ghl } from "./ghl.ts";
import { deliver, owns, sendEmail, sendSms, uploadPdf } from "./send.ts";
import { famHtml, type FamMail } from "./cxmail.ts";
import { payState } from "./efcpay.ts";
import { JF } from "./efcjoin.ts";
import { clockOf, err, type Row, s } from "./tick.ts";

const HOUR = 3600e3, PHONE = "02 9569 1943", MAX_DAYS = 14;
const REC_WORKFLOW = "ad6bee50-a9d7-49f0-80f4-4b0eef41adf7"; // Enrolment 2026 - 1. Recommendation to Joining Link: it chases for the form, so a signed family comes out of it
export const KINDS = ["pay", "nudge1", "nudge2", "nudge3"] as const;
export type Kind = typeof KINDS[number];
/** How long after the message before it each one goes. */
export const GAPS: Record<Kind, number> = { pay: 0, nudge1: 3 * HOUR, nudge2: 24 * HOUR, nudge3: 48 * HOUR };

export function joinText(kind: Kind, first: string, link: string): string {
  const f = s(first) || "there";
  return kind === "pay" ? "Thanks " + f + ", joining form received. Last step is setting up your direct debit with our billing provider, Educational Funding Company: " + link + " Your enrolment is confirmed once that is done. Any trouble, reply here or call " + PHONE + "."
    : kind === "nudge1" ? "Hi " + f + ", you are one step from being enrolled - we just need the direct debit set up: " + link + " Takes 2 minutes. Reply here if you get stuck."
    : kind === "nudge2" ? "Hi " + f + ", just the direct debit left to set up and you're all enrolled: " + link + " Any trouble, just reply here. AMA"
    : "Hi " + f + ", we're holding your place at AMA. Would it be easier to set up the payment over the phone? Call " + PHONE + ", or reply here and we'll call you.";
}
/** The signed copy. link "" when the office sets the payment up by hand. */
export function signedCopy(o: { first: string; school: string; students: string[]; link: string; attached: boolean }): FamMail & { text: string } {
  const copy = o.attached ? "Your signed joining form is attached. It has the memberships, prices and terms you agreed to." : "We have saved your signed joining form. Just reply if you would like a copy sent through.";
  const names = o.students.map(s).filter(Boolean), who = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0] ?? "";
  const thanks = "Thanks for signing your joining form" + (who ? " for " + who : "") + ".";
  const next = o.link ? "The last step is setting up your direct debit with our billing provider, Educational Funding Company. It takes about 2 minutes, and your enrolment is confirmed once it is done." : "Our office will set up your payment with you and will be in touch.";
  const help = "If anything isn't right, just reply to this email or call us on " + PHONE + ".", bye = "Thanks,\nAustralian Martial Arts Academy";
  return { subject: "Your signed joining form - Australian Martial Arts Academy", label: "Joining form", title: "Joining form received", school: s(o.school) ? "AMA " + s(o.school) : "",
    blocks: [{ p: "Hi " + (s(o.first) || "there") + "," }, { p: thanks }, { p: next }, ...(o.link ? [{ button: "Set up direct debit", url: o.link }] : []), { p: copy }, { p: help }, { p: bye }],
    text: ["Hi " + (s(o.first) || "there") + ",", thanks, next, ...(o.link ? ["Set up direct debit: " + o.link] : []), copy, help, bye].join("\n\n") };
}

/** Texts go 8am to 8pm Sydney, as GHL's did. */
export const awake = (now: number) => { const h = clockOf(now).h; return h >= 8 && h < 20; };
export type Flow = { by: "amaos"; tagged?: boolean; tagTries?: number; moved?: boolean; moveTries?: number; out?: boolean; outTries?: number; mail?: string; sent?: { k: Kind; at: string; r: string }[]; stop?: string };
/** The next text, or null when it isn't time (or there are none left). Pure. */
export function nextText(f: Flow, now: number): Kind | null {
  const done = f.sent ?? [], k = KINDS[done.length]; if (!k || f.stop || !awake(now)) return null;
  return !done.length || now - Date.parse(done[done.length - 1].at) >= GAPS[k] ? k : null;
}
/** Why the reminders are over, from what GHL's board says ("" = carry on). Pure. */
export function stageStop(stage: string): string { return /^enrolled/i.test(stage) ? "enrolled" : /dnd|stop/i.test(stage) ? "opted out" : /contact list|nrn/i.test(stage) ? "not going ahead" : /manual billing/i.test(stage) ? "the office sets it up" : ""; }

/** Everything process() touches, so the order of things can be tested without GHL, EFC or a family. */
export type Io = {
  now: () => number; payLink: () => Promise<string>; // "" when the office sets it up by hand
  stage: () => Promise<string>; move: (to: "form" | "manual") => Promise<boolean>; leaveRec: () => Promise<boolean>; tag: (add: string) => Promise<boolean>;
  newer: () => Promise<boolean>; paid: () => Promise<boolean | null>; // null: EFC didn't answer
  mail: (link: string) => Promise<string>; text: (k: Kind, link: string) => Promise<string>; save: (f: Flow) => Promise<void>;
};
/** GHL's own tags for where a family is up to: staff screens (ghl.ts REC_TAGS) and the changed-recommendation text (reclog.ts) read them. */
export const TAGS = { chase: "in joining chase", link: "efc link sent automatically", office: "awaiting efc payment" };
const over = (r: string) => !/^failed|^already: failed|^would send|^already: the hub/.test(r); // sent, switched off or can't be sent: go on. Failed: try again
/** One family, one pass: safe to run again and again. */
export async function process(f: Flow, tries: (k: string) => Promise<number>, io: Io): Promise<Flow> {
  if (f.stop) return f;
  const keep = async () => { await io.save(f); }, link = await io.payLink();
  if (await io.newer()) { f.stop = "a newer recommendation or form"; await keep(); return f; }
  // 1. nobody who has signed is chased for the form
  if (!f.out) { f.outTries = (f.outTries ?? 0) + 1; f.out = await io.leaveRec().catch(() => false) || f.outTries >= 5; await keep(); }
  // GHL's tags, as its workflow kept them. Its "Joining forms" spreadsheet row is dropped (Tate, 2 Jan 2027: "we use supabase"): the form is in ama_os.joins
  if (!f.tagged && (f.tagTries ?? 0) < 10) { f.tagTries = (f.tagTries ?? 0) + 1; f.tagged = await io.tag(link ? TAGS.link : TAGS.office).catch(() => false); await keep(); }
  // 2. the card moves on the board staff work from
  if (!f.moved && (f.moveTries ?? 0) < 30) { f.moveTries = (f.moveTries ?? 0) + 1; f.moved = await io.move(link ? "form" : "manual").catch(() => false); await keep(); } // about an hour of tries
  // 3. the signed copy, straight away
  if (!f.mail) { const r = await io.mail(link); if (over(r) || await tries("copy") >= 3) { f.mail = r; await keep(); } }
  if (!link) { if (f.mail && (f.tagged || (f.tagTries ?? 0) >= 10) && (f.moved || (f.moveTries ?? 0) >= 30)) { f.stop = "the office sets it up"; await keep(); } return f; } // never a payment text for these
  // 4. the payment link, then the reminders, each only after checking they still need it
  const k = nextText(f, io.now()); if (!k) { if ((f.sent ?? []).length >= KINDS.length) { f.stop = "all sent"; await keep(); } return f; }
  const st = f.moved ? stageStop(await io.stage()) : ""; if (st) { f.stop = st; await keep(); return f; }
  const paid = await io.paid(); if (paid) { f.stop = "payment set up"; await keep(); return f; }
  if (paid === null && k !== "pay") return f; // can't tell if they've paid: don't nag, look again next time
  const r = await io.text(k, link);
  if (over(r) || await tries(k) >= 3) { f.sent = [...(f.sent ?? []), { k, at: new Date(io.now()).toISOString(), r: r.slice(0, 80) }]; await keep(); }
  return f;
}

export async function flowMode(): Promise<"off" | "test" | "on"> { const v = s((await sql`select value from ama_os.settings where key = 'join_flow'`.catch(() => []))[0]?.value); return v === "on" || v === "test" ? v : "off"; }
/** Does AMA OS look after this family, or the GHL workflow? */
export async function flowOurs(isTest: boolean) { const m = await flowMode(); return (m === "on" || (m === "test" && isTest)) && await owns("joinflow"); }
const payOf = (cf: Row) => { const l = s(cf[JF.efc]); return /^https:\/\//.test(l) && !/^yes/i.test(s(cf[JF.manual])) ? l : ""; };

/** One joining form (its row in ama_os.joins). Only one run at a time per form. Never throws. */
export async function joinFlowRun(id: number): Promise<string> {
  try {
    const row = (await sql`update ama_os.joins set flow_lock = now() where id = ${id} and flow->>'by' = 'amaos' and coalesce(flow->>'stop', '') = '' and result like 'ok%' and (flow_lock is null or flow_lock < now() - interval '3 minutes') returning cid, data, pdf_path, flow, at`)[0] as Row | undefined;
    if (!row) return "busy or finished";
    try {
      if (!(await owns("joinflow"))) return "sending is switched off";
      const cid = s(row.cid), d = (row.data ?? {}) as Row, at = new Date(row.at as string), rec = "join:" + id, key = (k: string) => "joinflow:" + id + ":" + k;
      const c = ((await ghl("/contacts/" + cid)) as { contact?: Row }).contact ?? {}, cf: Row = {}; for (const x of (c.customFields ?? []) as Row[]) cf[s(x.id)] = x.value ?? x.field_value;
      const first = s(d.first_name), mobile = s(d.phone) || s(c.phone), email = s(d.email) || s(c.email), names = ((d.names ?? []) as unknown[]).map(s).slice(0, Math.max(1, Number(d.count) || 1));
      const card = async () => (await chaseOpps()).filter((o) => o.cid === cid).sort((a, b) => Date.parse(b.created) - Date.parse(a.created))[0];
      const f = await process((row.flow ?? {}) as Flow, async (k) => Number((await sql`select tries from ama_os.flow_sends where key = ${key(k)} and status = 'failed'`)[0]?.tries ?? 0), {
        now: () => Date.now(), payLink: () => Promise.resolve(payOf(cf)),
        stage: async () => (await card())?.stage ?? "",
        move: async (to) => { const o = await card(); if (!o) return false; if (stageStop(o.stage)) return true; await (await import("./chase.ts")).moveOpp(o.id, to === "form" ? /^joining form completed/i : /^manual billing/i); await sql`delete from ama_os.cache where key = 'ghl_chase_opps'`.catch(() => {}); return true; },
        leaveRec: async () => { const r = await fetch("https://services.leadconnectorhq.com/contacts/" + cid + "/workflow/" + REC_WORKFLOW, { method: "DELETE", signal: AbortSignal.timeout(15000), headers: { Authorization: "Bearer " + await (await import("./keys.ts")).key("GHL_TOKEN"), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" } }); return r.ok; },
        tag: async (add) => { const u = "https://services.leadconnectorhq.com/contacts/" + cid + "/tags", H = { Authorization: "Bearer " + await (await import("./keys.ts")).key("GHL_TOKEN"), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" };
          for (const [method, tags] of [["POST", [add]], ["DELETE", [TAGS.chase]]] as const) if (!(await fetch(u, { method, headers: H, body: JSON.stringify({ tags }), signal: AbortSignal.timeout(15000) })).ok) return false; return true; },
        newer: async () => (await sql`select 1 from ama_os.audit where action = 'recsend' and detail->>'cid' = ${cid} and at > ${at} union all select 1 from ama_os.joins where cid = ${cid} and id > ${id} and result like 'ok%' limit 1`).length > 0,
        paid: () => payState(cid),
        mail: async (link) => {
          if (!email) return "not sent - no email"; const make = (attached: boolean) => signedCopy({ first, school: s(d.location), students: names, link, attached }), m = make(true);
          return await deliver(key("copy"), { flow: "joinflow", record: rec, kind: "copy", channel: "email", to: email, subject: m.subject, body: m.text }, async () => {
            const b = s(row.pdf_path) ? await pdf(s(row.pdf_path)) : null, url = b ? await uploadPdf(mobile, email, b, "AMA joining form - " + (first + " " + s(d.last_name)).trim() + ".pdf") : "", x = make(!!url);
            return await sendEmail(mobile, email, x.subject, x.text, { html: famHtml(x), ...(url ? { attachments: [url] } : {}) }); }); },
        text: async (k, link) => { const t = joinText(k, first, link); return await deliver(key(k), { flow: "joinflow", record: rec, kind: k, channel: "sms", to: mobile, body: t }, () => sendSms(mobile, t)); },
        save: async (x) => { await sql`update ama_os.joins set flow = ${sql.json(x as never)} where id = ${id}`; },
      });
      return f.stop || "waiting";
    } finally { await sql`update ama_os.joins set flow_lock = null where id = ${id}`; }
  } catch (e) { console.log("joinflow " + id + " " + err(e)); return "failed: " + err(e); }
}
async function pdf(path: string): Promise<Uint8Array | null> {
  const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", r = await fetch((Deno.env.get("SUPABASE_URL") ?? "") + "/storage/v1/object/" + SIGS + "/" + path, { headers: { Authorization: "Bearer " + k, apikey: k }, signal: AbortSignal.timeout(15000) }).catch(() => null);
  return r && r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
}
const SIGS = "amaos-joins"; // amaos-join's store
/** Every 2 minutes: families AMA OS is looking after who aren't finished. Carries on for them even after the switch goes back to GHL. */
export async function joinFlowTick(): Promise<Row> {
  await sql`update ama_os.joins set flow = flow || '{"stop":"too old"}'::jsonb where flow->>'by' = 'amaos' and coalesce(flow->>'stop', '') = '' and at < now() - ${MAX_DAYS} * interval '1 day'`;
  const L = await sql`select id from ama_os.joins where flow->>'by' = 'amaos' and coalesce(flow->>'stop', '') = '' and result like 'ok%' and at < now() - interval '30 seconds' order by at limit 25`, out: string[] = [];
  for (const r of L) out.push(r.id + " " + await joinFlowRun(Number(r.id)));
  return { ok: true, n: out.length, out };
}
/** Made-up family, for the Messages screen and the preview. */
export function flowSample(k: Kind | "copy"): string { const l = "https://ama-os.train-ama.com/pay/?c=..."; return k === "copy" ? signedCopy({ first: "Morgan", school: "Marrickville", students: ["Ruby", "Theo"], link: l, attached: true }).text : joinText(k, "Morgan", l); }
