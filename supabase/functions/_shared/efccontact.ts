// 2 Jan 2027 (Tate): the emergency contact from the joining form, saved in EFC under the student's Other contacts, ticked as the emergency contact.
// In EFC one contact is shared by the whole household and each member has their own relationship and ticks for it, so the person is added once and
// ticked on each student. EFC sends the contact nothing and gives them no app access. Nothing already on a contact is changed or cleared.
type Row = Record<string, unknown>;
type Res = { code: number; body: unknown; text?: string };
const s = (v: unknown) => String(v ?? "").trim(), norm = (x: string) => x.toLowerCase().replace(/\s+/g, " ").trim(), last9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
const list = (b: unknown): Row[] => { if (Array.isArray(b)) return b as Row[]; const o = (b ?? {}) as Row; for (const k of ["records", "items", "contacts", "data"]) if (Array.isArray(o[k])) return o[k] as Row[]; return []; };
const RELS = ["Mum", "Dad", "Partner", "Grandparent", "Aunt or uncle", "Brother or sister", "Friend", "Other"]; // the joining form's list
// everything EFC lets a contact's edit change: an edit replaces them all, so each is sent back as it was
const KEEP = ["title", "firstName", "lastName", "email", "telephoneMobile", "telephoneHome", "telephoneWork", "address1", "address2", "town", "county", "postCode", "relationship", "emergency", "collect", "messages"];
export type Emergency = { first: string; last: string; rel: string; phone: string };

/** "Kim Ng (Grandparent) 0400 000 002", as the joining form saves it. null without a name and a full phone number. Pure. */
export function readEmergency(line: string): Emergency | null {
  let x = s(line).replace(/\s+/g, " "); const p = (x.match(/\+?\d[\d ()-]{6,}\d/) ?? [""])[0]; if (p.replace(/\D/g, "").length < 8) return null; x = x.replace(p, " ");
  const rel = RELS.find((r) => x.toLowerCase().includes("(" + r.toLowerCase() + ")")) ?? ""; if (rel) x = x.replace(new RegExp("\\(" + rel + "\\)", "i"), " ");
  const [first, ...rest] = x.replace(/\s+/g, " ").replace(/^[\s,:;-]+|[\s,:;-]+$/g, "").split(" "); if (!first) return null;
  const d = p.replace(/\D/g, ""); return { first: first.slice(0, 50), last: rest.join(" ").slice(0, 80) || "Emergency contact", rel: rel === "Other" ? "" : rel, phone: /^61\d{9}$/.test(d) ? "0" + d.slice(2) : (p.startsWith("+") ? "+" : "") + d }; // EFC needs a last name
}
/** Save it on one student. "added", "ticked" (already a contact), "there", or why not. Never throws. */
export async function saveEmergency(get: (p: string) => Promise<Res>, write: (m: string, p: string, b: unknown) => Promise<Res>, member: string, e: Emergency, parentPhone: string): Promise<string> {
  try {
    if (last9(e.phone) === last9(parentPhone)) return "same number as the parent, so not added";
    const base = "/" + member + "/contacts", l = await get(base); if (l.code !== 200) return "failed: EFC contacts " + l.code;
    const same = (c: Row) => [c.telephoneMobile, c.telephoneHome, c.telephoneWork].some((t) => last9(t) === last9(e.phone)), name = (c: Row) => norm(s(c.firstName) + " " + s(c.lastName)) === norm(e.first + " " + e.last), C = list(l.body);
    const hit = C.find((c) => same(c) && name(c)) ?? C.find((c) => same(c) && norm(s(c.firstName)) === norm(e.first)) ?? C.find((c) => name(c) && ![c.telephoneMobile, c.telephoneHome, c.telephoneWork].some(s)); // a shared home phone alone isn't the same person
    if (hit && hit.emergency === true) return "there";
    if (hit) { const r0 = await get(base + "/" + s(hit.id)); if (r0.code !== 200) return "failed: EFC contact " + r0.code; const c = (r0.body ?? {}) as Row, b: Row = {}; for (const k of KEEP) if (k in c) b[k] = c[k];
      b.emergency = true; if (!s(b.relationship) && e.rel) b.relationship = e.rel; if (![c.telephoneMobile, c.telephoneHome, c.telephoneWork].some(s)) b.telephoneMobile = e.phone;
      const r = await write("PUT", base + "/" + s(hit.id), b); return r.code >= 200 && r.code < 300 ? "ticked" : "failed: EFC " + r.code + " " + s(r.text).slice(0, 120); }
    const r = await write("POST", base, { firstName: e.first, lastName: e.last, telephoneMobile: e.phone, ...(e.rel ? { relationship: e.rel } : {}), emergency: true, collect: false, messages: false });
    return r.code >= 200 && r.code < 300 ? "added" : "failed: EFC " + r.code + " " + s(r.text).slice(0, 120);
  } catch (x) { return "failed: " + String((x as Error).message ?? x).slice(0, 120); }
}
