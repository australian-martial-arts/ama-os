// 18 Dec 2026: read-only probe for the Christmas roster view. Prints field names and counts only (no names, no family data).
import { sql } from "../supabase/functions/_shared/amaos.ts";
import { efcGet, efcLoc, SCHOOLS } from "../supabase/functions/_shared/efc.ts";
type Row = Record<string, unknown>;
const msJ = async (q: Promise<Row[]>) => { const r = await q; return r[0]?.j as Row; };
// Matside: published shifts per day per school
const meta = await msJ(sql`select ama_ms.ms_meta() as j`) as { people: Row[]; units: Row[] };
const unitSchool: Record<string, string> = {}, unitName: Record<string, string> = {};
for (const u of meta.units) { unitSchool[String(u.id)] = String(u.school); unitName[String(u.id)] = String(u.name); }
console.log("MATSIDE people " + meta.people.length + " units " + meta.units.length + " areas: " + [...new Set(meta.units.map((u) => String(u.name)))].join(", "));
const d0 = new Date(Date.UTC(2026, 11, 19));
for (let i = 0; i < 23; i++) {
  const d = new Date(d0.getTime() + i * 864e5).toISOString().slice(0, 10);
  const j = await msJ(sql`select ama_ms.ms_today(${d}::date) as j`) as { ro: Row[] };
  const by: Record<string, number> = {}; for (const r of j.ro || []) { const k = unitSchool[String(r.OperationalUnit)] || "?"; by[k] = (by[k] || 0) + 1; }
  console.log("MS " + d + " " + (j.ro || []).length + " " + JSON.stringify(by));
}
// EFC: one past holiday day, field names
for (const sc of ["Marrickville"]) {
  const loc = await efcLoc(sc);
  for (const path of ["/version/1/locations/" + loc + "/calendar/sessions?dateFrom=2025-12-22&dateTo=2025-12-22"]) {
    const r = await efcGet(sc, path); const a = Array.isArray(r.body) ? r.body as Row[] : [];
    console.log("EFC " + sc + " code " + r.code + " sessions " + a.length);
    if (a[0]) { console.log("EFC keys " + Object.keys(a[0]).join(",")); for (const [k, v] of Object.entries(a[0])) if (typeof v === "number" || (v && typeof v === "object")) console.log("  " + k + ": " + (typeof v === "number" ? v : "{" + Object.keys(v as Row).join(",") + "}")); }
  }
}
// staff columns that might hold roles/skills
const cols = await sql`select table_name, column_name from information_schema.columns where table_schema='ama_os' and (column_name ilike '%skill%' or column_name ilike '%role%' or table_name ilike '%skill%')`;
console.log("COLS " + cols.map((c) => c.table_name + "." + c.column_name).join(" "));
Deno.exit(0);
