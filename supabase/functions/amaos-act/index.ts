// amaos-act (13 Dec 2026, Mark): the Approve / Decline buttons on an AMA OS alert. Public (deployed with --no-verify-jwt) because the
// phone's alert service calls it without a sign-in: it only acts on a signed one-off code made for that alert, that request and that staff
// member (see _shared/acttoken.ts). Each code works once and for 24 hours. The same rules as tapping Approve in AMA OS apply
// (only Mark or Sarah for holds; Mark, Sarah or Busra for early stops), and every decision goes in the audit log.
import { cors, sql } from "../_shared/amaos.ts";
import { ACT_LABELS, actVerify } from "../_shared/acttoken.ts";

Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...c.headers, "content-type": "application/json" } });
  try {
    const b = await req.json().catch(() => ({})) as Record<string, unknown>, a = await actVerify(String(b.t ?? ""));
    if (!a) return json({ ok: false, error: "This alert has expired. Open AMA OS to decide." });
    const used = await sql`insert into ama_os.cache (key, data, at) values (${"act_used_" + a.j}, ${sql.json({ id: a.id, n: a.n } as never)}, now()) on conflict (key) do nothing returning key`;
    if (!used.length) return json({ ok: false, error: "Already used. Open AMA OS to check it." });
    const st = await sql`select name from ama_os.staff where active and split_part(lower(trim(name)), ' ', 1) = ${a.n} limit 1`;
    const who = { name: String(st[0]?.name ?? a.n), first: a.n }, yes = b.yes === true || b.yes === "yes";
    const r = a.k === "hold" ? await (await import("../_shared/holdflow.ts")).holdDecide(who, { id: a.id, yes })
      : await (await import("../_shared/cxflow.ts")).cxDecide(who, { id: a.id, yes });
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${who.name}, ${"alert button"}, ${"staff"}, ${(a.k === "hold" ? "apprhold" : "cxapprove") + " from alert"}, ${sql.json({ id: a.id, yes, ok: r.ok, error: (r as { error?: string }).error ?? null } as never)})`;
    if (r.ok) { // the follow-on messages (sign link, confirmations) go on AMA OS's next run, as when it's tapped in AMA OS
      const p = a.k === "hold" ? (await import("../_shared/holdflow.ts")).holdTick(a.id) : (await import("../_shared/cxflow.ts")).cxTick(a.id);
      const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt && p) rt.waitUntil(Promise.resolve(p).catch(() => {}));
    }
    const L = ACT_LABELS[a.k];
    return json(r.ok ? { ok: true, msg: (yes ? L.yes : L.no) + ": done (" + a.id + ")" } : { ok: false, error: String((r as { error?: string }).error ?? "Not saved.") });
  } catch (e) { console.log("act " + String(e).slice(0, 200)); return json({ ok: false, error: "Something went wrong. Open AMA OS to decide." }); }
});
