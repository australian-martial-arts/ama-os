// 2 Jan 2027 (Tate: "can we please have ld belts updated in efc?"): each Little Dragon's belt in AMA OS (ldbelts.ts) copied to EFC's "Taekwondo -
// Little Dragon" programme. Timer ldefc, every 5 minutes: reads EFC for anyone new or whose AMA OS belt has changed, and works out what to do
// (ama_os.ld_efc). EFC is only changed while settings ld_belts_efc is 'on' (or holds EFC member ids: just those, for a first try), because EFC may
// run its own promotion automations. A belt EFC has higher is left alone and listed, unless AMA OS put it there and staff have since corrected it.
import { sql } from "./amaos.ts";
import { efcGetFull, efcLoc, efcWrite, SCHOOLS } from "./efc.ts";
import { beltKey, type Ladder } from "./efcbelts.ts";
import { AUTO } from "./ldbelts.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v)).trim();
const list = (b: unknown): Row[] => { const x = b as Row; for (const k of ["records", "items", "data", "grades", "programmes"]) if (Array.isArray(x?.[k])) return x[k] as Row[]; return Array.isArray(b) ? b as Row[] : []; };
export const EFC_LD = ["White", "Yellow", "Orange", "Green", "Blue", "Purple", "Brown", "Red", "Red/Black", "Master"]; // EFC's names, in LADDER's order
const isLd = (n: unknown) => /little dragon/i.test(s(n));

/** What to do for one child. ours = the belt AMA OS last set in EFC ("" if never). */
export function decideLd(ladder: Ladder, efcBelt: string, belt: number, ours: string) {
  const at = (b: string) => ladder.find((g) => beltKey(g.name) === beltKey(b)), want = at(EFC_LD[belt] ?? "");
  if (!want) return { status: "nobelt", grade: null };
  const have = efcBelt ? at(efcBelt) : undefined;
  if (have?.id === want.id) return { status: "same", grade: want };
  if (efcBelt && !have) return { status: "nobelt", grade: null }; // a belt we can't place: leave it for a person
  return { status: have && have.rank > want.rank && beltKey(ours) !== beltKey(efcBelt) ? "ahead" : "update", grade: want };
}
/** The day they got this belt: when they went up or staff set it; for belts set from attendance on 29 Dec 2026, the class that earned it.
 *  Never before the date EFC has for their last belt. */
// deno-lint-ignore no-explicit-any
export async function dayGot(db: any, mid: string, efcSince: string): Promise<string> {
  const r = (await db`with b as (select b.*, b.adj + (select count(*) from ama_os.ld_classes k where k.member_id = b.member_id and k.class_at > b.since)::int as n from ama_os.ld_belts b where b.member_id = ${mid}),
      l as (select (l.at at time zone 'Australia/Sydney')::date as d from ama_os.ld_belt_log l, b where l.member_id = b.member_id and l.to_belt = b.belt and l.from_belt is distinct from l.to_belt and l.by_name <> 'Attendance (Tate)' order by l.id desc limit 1),
      c as (select ymd from (select ymd from ama_os.efc_classes where member_id = ${mid} and name ~* 'little dragon' union all select k.ymd from ama_os.ld_classes k where k.member_id = ${mid}
          and not exists (select 1 from ama_os.efc_classes e where e.member_id = k.member_id and e.ymd = k.ymd and e.name ~* 'little dragon')) x order by ymd desc offset (select greatest(0, n) from b) limit 1)
    select coalesce((select d from l), (select ymd from c), (select (since at time zone 'Australia/Sydney')::date from b))::text as d`)[0];
  const d = s(r?.d).slice(0, 10); return efcSince > d ? efcSince : d;
}

const ladders = new Map<string, Ladder>();
export async function ldEfcTick(limit = 60) {
  const mode = s((await sql`select value from ama_os.settings where key = 'ld_belts_efc'`)[0]?.value) || "off", may = (id: string) => mode === "on" || mode.includes(id);
  const only = mode.match(/[0-9a-f-]{36}/gi) ?? [];
  const due = await sql`select b.member_id, b.name, b.school, b.belt, e.ours, e.status from ama_os.ld_belts b left join ama_os.ld_efc e on e.mid = b.member_id
    where e.mid is null or e.want <> b.belt or (e.status = 'update' and (${mode === "on"} or b.member_id = any(${only}))) or (e.status in ('noprog', 'nobelt', 'error', 'left') and e.checked_at < now() - interval '12 hours')
    order by e.checked_at nulls first limit ${limit}`;
  const t0 = Date.now(), out = { mode, checked: 0, set: 0, failed: 0 };
  for (const r of due) {
    if (Date.now() - t0 > 90000) break;
    const mid = s(r.member_id), school = s(r.school), belt = Number(r.belt); let status = "error", efc = "", err = "", ours = s(r.ours), on: string | null = null, set = false, refused = false;
    try {
      if (!SCHOOLS.includes(school)) throw new Error("no school for them in AMA OS");
      const L = "/version/1/locations/" + await efcLoc(school), en = await efcGetFull(school, L + "/members/" + mid + "/enrolment"), b = (en.body ?? {}) as Row;
      if (en.code !== 200) throw new Error("EFC " + en.code);
      const P = list(b.programmes ?? []), p = P.find((x) => isLd(x.name));
      if (s(b.status) && s(b.status) !== "enrolled") { status = "left"; err = "not a current member in EFC (" + s(b.status) + ")"; }
      else if (!p) { status = "noprog"; err = "on: " + (P.map((x) => s(x.name)).join(", ") || "nothing"); }
      else {
        const pid = s(p.programmeId), g = (p.grade ?? {}) as Row, k = school + "|" + pid; efc = s(g.name);
        if (!ladders.has(k)) { const a = await efcGetFull(school, L + "/programmes/" + pid + "/grades"); if (a.code !== 200) throw new Error("EFC belts " + a.code); ladders.set(k, list(a.body).map((x) => ({ id: s(x.id), name: s(x.name), rank: Number(x.rank) || 0 }))); }
        const j = decideLd(ladders.get(k)!, efc, belt, ours); status = j.status; if (status === "nobelt") err = "EFC's belts: " + ladders.get(k)!.map((x) => x.name).join(", ");
        if (status === "update") on = await dayGot(sql, mid, s(g.promoted ?? g.promotedOn).slice(0, 10));
        if (status === "update" && may(mid)) {
          const w = await efcWrite(school, "PUT", L + "/members/" + mid + "/enrolment/programmes/" + pid + "/grade", { gradeId: j.grade!.id, promotedOn: on });
          if (w.code < 200 || w.code >= 300) { refused = w.code === 401 || w.code === 403; throw new Error("EFC didn't take it: " + w.code + " " + w.text.slice(0, 120)); }
          const was = efc; status = "done"; efc = ours = j.grade!.name; set = true; out.set++;
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${AUTO}, '', 'system', 'little dragons belt in EFC', ${sql.json({ member: mid, name: s(r.name), from: was, to: efc, since: on } as never)})`;
        }
      }
    } catch (e) { status = "error"; err = s((e as Error).message ?? e).slice(0, 200); out.failed++; }
    await sql`insert into ama_os.ld_efc (mid, name, school, want, efc_belt, ours, status, error, promoted_on, checked_at, applied_at) values (${mid}, ${s(r.name)}, ${school}, ${belt}, ${efc}, ${ours}, ${status}, ${err}, ${on}, now(), ${set ? new Date().toISOString() : null})
      on conflict (mid) do update set name = excluded.name, school = excluded.school, want = excluded.want, efc_belt = excluded.efc_belt, ours = excluded.ours, status = excluded.status, error = excluded.error,
        promoted_on = coalesce(excluded.promoted_on, ld_efc.promoted_on), checked_at = now(), applied_at = coalesce(excluded.applied_at, ld_efc.applied_at)`;
    out.checked++;
    if (refused) { await sql`update ama_os.settings set value = 'off', set_by = 'AMA OS (EFC refused)', set_at = now() where key = 'ld_belts_efc'`; break; } // never hammer EFC
  }
  return out;
}
