// 12 Dec 2026 (Tate): grading and Black Belt Club invites from the Toolkit, for the family page and the Member Hub. Read only, through
// ama_os.family_invites (migration 0070). The links are the Toolkit's own (the same ones it texts): nothing is sent from here.
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
const SITE = "https://app.train-ama.com/";
const s = (v: unknown) => String(v ?? "").trim();

export async function familyInvites(mobile: unknown, ids: string[] = []): Promise<{ grading: Row[]; bbc: Row[] }> {
  const m9 = s(mobile).replace(/\D/g, "").slice(-9);
  if (m9.length !== 9 && !ids.length) return { grading: [], bbc: [] };
  try {
    const r = await sql`select ama_os.family_invites(${m9.length === 9 ? m9 : ""}, ${ids}::text[]) as j`;
    const j = (r[0]?.j ?? {}) as { grading?: Row[]; bbc?: Row[] };
    const grading = (j.grading ?? []).map(({ token, ...g }) => ({ ...g, time: s(g.time).slice(0, 5),
      status: g.result ? "Result: " + s(g.result) : g.cantMake ? "Can't make it" : g.paid ? "Booked and paid" : g.booked ? "Booked" : "Invited",
      link: token && !g.paid && !g.booked && !g.result && !g.cantMake ? SITE + "b#" + s(token) : "" }));
    const bbc = (j.bbc ?? []).map(({ token, ...b }) => ({ ...b,
      label: b.status === "signed" ? "Signed up" : b.status === "done" ? "Done" : "Invited",
      link: token && b.status === "active" ? SITE + "black-belt-club/#t=" + s(token) : "" }));
    return { grading, bbc };
  } catch (e) { console.log("invites " + String((e as Error).message ?? e).slice(0, 120)); return { grading: [], bbc: [] }; }
}
