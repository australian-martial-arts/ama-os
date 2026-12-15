// amaos-sign (11 Dec 2026): AMA OS's own signing page for families (site/sign/), replacing the hub's membership-sign page for
// every link AMA OS sends. Public (no sign-in; deployed with --no-verify-jwt): the link carries a random token made for that one
// record (ama_os.sign_links), nothing else. Holds and cancellations; membership changes use the same page as they move.
// Signing saves the record (through the outbox, so the hub's sheet has it too), makes the PDF (private bucket amaos-agreements)
// and then that flow's messages run at once (the family's signed copy, the staff alerts), only if AMA OS owns them.
import { cors, sql } from "../_shared/amaos.ts";
import { rows, stamp, writeRecord } from "../_shared/holds.ts";
import { certList, certSave, details, holdTick, savePdf } from "../_shared/holdflow.ts";
import { cxDetails, cxSignFields, cxTick } from "../_shared/cxflow.ts";
import { mcDetails, mcRows, mcSigned, mcTick } from "../_shared/mcflow.ts";
import { agreementPdf } from "../_shared/signpdf.ts";
import { warmTerms } from "../_shared/terms.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const BAD = { ok: false, error: "This link is not valid. Please call us on 02 9569 1943." };

async function find(t: string) {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(t)) return null;
  const l = await sql`select flow, record_id from ama_os.sign_links where token = ${t}`; if (!l.length) return null;
  const flow = s(l[0].flow), id = s(l[0].record_id);
  if (!["holds", "cancels", "changes"].includes(flow)) return null;
  const v = (flow === "holds" ? await rows() : flow === "cancels" ? await rows("cancellations", "Cancellations") : await mcRows()).find((r) => s(r["Request ID"]) === id); return v ? { flow, id, v } : null;
}
const pubHold = (d: ReturnType<typeof details>) => ({ kind: d.kind, id: d.id, holder: d.holder, first: d.first, students: d.students, location: d.location, reason: d.reason, detail: d.detail,
  words: d.words, staff: d.staff, start: d.start, end: d.end, weeks: d.weeks, ext: d.ext, certificate: d.certificate, terms: d.terms, signedAt: d.signedAt, signedName: d.signedName });
const pubCx = (d: ReturnType<typeof cxDetails>) => ({ kind: d.kind, id: d.id, holder: d.holder, first: d.first, students: d.students, location: d.location, reason: d.reason, words: d.words,
  offered: d.offered, staff: d.staff, pending: d.pending, noticeFrom: d.noticeFrom, noticeEnds: d.noticeEnds, lastClass: d.lastClass, uniform: d.uniform, terms: d.terms, signedAt: d.signedAt, signedName: d.signedName });

Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { ...c.headers, "content-type": "application/json" } });
  try {
    await warmTerms(); // 11 Dec 2026: the published AMA T&Cs
    const b = await req.json().catch(() => ({})) as Row, act = s(b.act), f = await find(s(b.t));
    if (!f) return json(BAD);
    const hold = f.flow === "holds", change = f.flow === "changes";
    if (change) { if (mcDetails(f.v).closed) return json({ ok: false, error: "This change has been withdrawn, so there is nothing to sign." }); }
    else if (hold) {
      const d = details(f.v);
      if (d.closed) return json({ ok: false, error: "This hold is no longer going ahead, so there is nothing to sign. Please call us on 02 9569 1943." });
      if (d.waiting) return json({ ok: false, error: "This hold is still being approved. We will email you as soon as it is ready to sign." });
    } else if (cxDetails(f.v).closed) return json({ ok: false, error: "This cancellation has been withdrawn, so there is nothing to sign." });
    const doc = (v: Row) => change ? mcDetails(v) : hold ? pubHold(details(v)) : pubCx(cxDetails(v));
    const certs = async (d: Row) => hold && d.certificate ? { ...d, certs: ((await certList([f.id]))[f.id] ?? []).length } : d;
    if (act === "doc") return json({ ok: true, doc: await certs(doc(f.v) as Row) });
    if (act === "cert") { // 15 Dec 2026 (Tate): the family uploads the doctor's certificate for a medical hold (photo or PDF)
      if (!hold || s(f.v["Reason"]) !== "medical") return json({ ok: false, error: "A certificate is only needed for an injury or illness hold." });
      const m = /^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(s(b.file));
      if (!m) return json({ ok: false, error: "Please choose a photo or a PDF of the certificate." });
      if (m[2].length > 11000000) return json({ ok: false, error: "That file is too big. Please take a photo of the certificate instead." });
      const bin = atob(m[2]), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const path = await certSave(f.id, m[1], bytes, "family").catch((e) => { console.log("cert " + e); return ""; });
      if (!path) return json({ ok: false, error: "We couldn't read that file. Please try a photo of the certificate, or call us on 02 9569 1943." });
      await writeRecord("Holds", "holds", f.id, { Certificate: "received" }, "Family (signing page): medical certificate uploaded");
      return json({ ok: true, doc: await certs(doc({ ...f.v, Certificate: "received" }) as Row) });
    }
    if (act !== "sign") return json({ ok: false, error: "Unknown request" });
    if (s(f.v["Signed at"])) return json({ ok: true, already: true, doc: doc(f.v) });
    const name = s(b.name).replace(/\s+/g, " ").slice(0, 80), sig = s(b.sig);
    if (!b.agree) return json({ ok: false, error: "Please tick the box to agree." });
    if (name.length < 3) return json({ ok: false, error: "Please type your full name." });
    if (!sig.startsWith("data:image/png;base64,") || sig.length < 1500 || sig.length > 400000) return json({ ok: false, error: "Please sign in the box." });
    const again = await find(s(b.t)); if (again && s(again.v["Signed at"])) return json({ ok: true, already: true, doc: doc(again.v) });
    const now = new Date(), by = name + " (family, signing page)";
    let v2: Row, bytes: Uint8Array | null = null;
    if (change) {
      await mcSigned(f.id, name);
      v2 = { ...f.v, "Signed at": now.toISOString(), "Signed name": name, Status: "signed: update EFC" };
      const d = mcDetails(v2);
      try { bytes = await agreementPdf({ title: "Membership change agreement", sub: "Australian Martial Arts Academy - Signed agreement - Ref " + d.id,
        rows: [["Account holder", d.holder], ["Students", d.students], ["School", d.location], ["Current membership", d.current], ["New membership", d.next], ["Starts", d.starts],
          ["New price", d.price + (d.billing ? " " + d.billing : "")], ["Spoke with", d.staff]],
        terms: d.terms, agree: "I agree to this change and to AMA's membership terms.", sig, name, signed: d.signedAt }); } catch (e) { console.log("sign pdf " + e); }
    } else if (hold) {
      await writeRecord("Holds", "holds", f.id, { "Signed at": stamp(), "Signed name": name, ...(/^approved/.test(s(f.v["Status"])) ? { Status: "approved - signed" } : {}) }, by);
      v2 = { ...f.v, "Signed at": now.toISOString(), "Signed name": name };
      const d = details(v2);
      try { bytes = await agreementPdf({ title: "Membership hold " + (d.ext ? "extension " : "") + "agreement", sub: "Australian Martial Arts Academy - Signed agreement - Ref " + d.id,
        rows: [["Account holder", d.holder], ["Students", d.students], ["School", d.location], ["Reason", d.reason + (d.detail ? " - " + d.detail : "")], ["What you told us", d.words],
          ["Spoke with", d.staff], ["Extension of hold", d.ext], [d.ext ? "Extension starts" : "Hold starts", d.start], ["Hold ends and billing restarts", d.end],
          ["Length", d.weeks ? d.weeks + " weeks" : ""], ["Medical certificate", d.certificate]],
        terms: d.terms, agree: "I agree to the hold and the dates and terms shown above.", sig, name, signed: d.signedAt }); } catch (e) { console.log("sign pdf " + e); }
    } else {
      const { f: fields } = cxSignFields(f.v, name);
      await writeRecord("Cancellations", "cancellations", f.id, fields, by);
      const flat = Object.fromEntries(Object.entries(fields).map(([k, x]) => [k, x && typeof x === "object" ? ((x as Row).$day ?? now.toISOString()) : x]));
      v2 = { ...f.v, ...flat };
      const d = cxDetails(v2);
      try { bytes = await agreementPdf({ title: "Membership cancellation", sub: "Australian Martial Arts Academy - Signed confirmation - Ref " + d.id,
        rows: [["Account holder", d.holder], ["Students", d.students], ["School", d.location], ["Reason", d.reason], ["What you told us", d.words],
          ["Options discussed", d.offered ? d.offered + " (declined)" : ""], ["Spoke with", d.staff], ["Notice starts", d.noticeFrom], ["Payments continue until", d.noticeEnds],
          ["Last class", d.lastClass], ["Uniform or equipment", d.uniform]],
        terms: d.terms, agree: "I confirm this is my notice to cancel the membership above, and I agree to the dates and terms shown.", sig, name, signed: d.signedAt }); } catch (e) { console.log("sign pdf " + e); }
    }
    let path = "";
    if (bytes) { const p = f.flow + "/" + f.id + "-" + now.getTime() + ".pdf"; if (await savePdf(p, bytes)) path = p; }
    await sql`insert into ama_os.signatures (flow, record_id, name, pdf_path, ip, ua) values (${f.flow}, ${f.id}, ${name}, ${path}, ${s(req.headers.get("x-forwarded-for")).split(",")[0]}, ${s(req.headers.get("user-agent")).slice(0, 200)})`;
    if (path) { if (change) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Membership changes', ${f.id}, 'Request ID', 'set', ${sql.json({ "Agreement PDF": "amaos:" + path } as never)}, 'AMA OS')`;
      else await writeRecord(hold ? "Holds" : "Cancellations", hold ? "holds" : "cancellations", f.id, { "Agreement PDF": "amaos:" + path }, "AMA OS"); }
    const sent = await (change ? mcTick(f.id) : hold ? holdTick(f.id) : cxTick(f.id)).catch((e) => [String(e)]);
    return json({ ok: true, doc: doc(v2), emailed: sent.some((x) => / signed copy: sent/.test(x)) });
  } catch (e) { console.log("amaos-sign " + e); return json({ ok: false, error: "Something went wrong. Please try again, or call us on 02 9569 1943." }); }
});
