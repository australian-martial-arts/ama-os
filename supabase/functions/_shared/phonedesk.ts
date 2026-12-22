// 22 Dec 2026 (Tate: "Record who's on"): desk phone sign-in. The Yealink's Sign In key opens these screens (names, then the person's AMA OS
// PIN); AMA OS records who is on which phone. Nothing on the phone changes, so calls ring exactly as before. The phone can only send what's
// typed in the web address, which Supabase logs, so functions/phone/[[path]].js (Cloudflare) moves it into the request body first.
import { sha256, sql } from "./amaos.ts";

const SITE = "https://ama-os.train-ama.com", PAGE = 25, CLOSE_HOUR = 22;
const s = (v: unknown) => String(v ?? "").trim();
const x = (v: unknown) => s(v).replace(/[\u0000-\u001f]/g, " ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';
const say = (title: string, text: string) => `${HEAD}<YealinkIPPhoneTextScreen Beep="yes" Timeout="8">\n<Title>${x(title)}</Title>\n<Text>${x(text)}</Text>\n</YealinkIPPhoneTextScreen>`;
const sid = async (email: string) => (await sha256("phone:" + email)).slice(0, 12);
const time = (d: unknown) => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit" }).format(new Date(d as string));

type Desk = { ghl_user: string; line: string; label: string };
async function onNow(user: string) {
  const r = await sql`select name, staff_email, in_at, until from ama_os.phone_signins where ghl_user = ${user} and out_at is null and until > now() order by in_at desc limit 1`;
  return r.length ? { name: s(r[0].name), email: s(r[0].staff_email), since: r[0].in_at as string, until: r[0].until as string } : null;
}
/** Who may sign in on the desk phones (22 Dec 2026, Tate: "limit what staff can sign in"): their emails, or null for everyone. */
async function allowed(): Promise<string[] | null> {
  const r = await sql`select value from ama_os.settings where key = 'phone_signin_staff'`; if (!r.length) return null;
  const v = JSON.parse(s(r[0].value)); return Array.isArray(v) ? v.map(String) : null; // unreadable: throws, so the phone says try again rather than letting everyone in
}
/** Active staff with a mobile (the PIN check needs it); whoever used a desk phone lately comes first. */
async function people(everyone = false) {
  const only = everyone ? null : await allowed();
  const r = await sql`select s.email, s.name, s.phone from ama_os.staff s
    left join (select staff_email, max(in_at) as last from ama_os.phone_signins where in_at > now() - interval '30 days' group by 1) p on p.staff_email = s.email
    where s.active and coalesce(s.phone, '') <> '' order by p.last desc nulls last, s.name`;
  return await Promise.all(r.filter((p) => !only || only.includes(s(p.email))).map(async (p) => ({ id: await sid(s(p.email)), email: s(p.email), name: s(p.name), phone: s(p.phone) })));
}
async function pinOk(mobile: string, pin: string): Promise<{ ok: boolean; error?: string }> {
  const sec = Deno.env.get("AMAOS_PIN_SECRET") ?? ""; if (sec.length < 32) return { ok: false, error: "PIN sign-in isn't set up yet." };
  // amaos-pin has the lockouts (5 wrong, 15 minutes) and asks the hub when AMA OS has no copy of the PIN
  const r = await fetch((Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/amaos-pin", { method: "POST", headers: { "content-type": "application/json", "x-amaos-pin-secret": sec },
    body: JSON.stringify({ kind: "login", mobile, pin }), signal: AbortSignal.timeout(35000) }).catch(() => null);
  const j = r ? await r.json().catch(() => null) as { ok?: boolean; error?: string } | null : null;
  if (!j) return { ok: false, error: "The PIN check is having trouble. Try again." };
  return j.ok ? { ok: true } : { ok: false, error: j.error ? j.error.replace("mobile and PIN", "PIN").replace(", or tap Forgot PIN", "") : "That PIN didn't match." };
}

/** One screen for the phone. step: in | list | who | pin | out */
export async function phoneScreen(b: { key?: unknown; step?: unknown; arg?: unknown; pin?: unknown }): Promise<string> {
  const key = s(b.key), step = s(b.step), arg = s(b.arg);
  const d = /^[0-9a-f]{32}$/.test(key) ? (await sql`select ghl_user, line, label from ama_os.phone_desks where key = ${key}`)[0] as unknown as Desk | undefined : undefined;
  if (!d) return say("AMA OS", "This phone's link is old. Ask Mark or Tate for the new one.");
  const base = `${SITE}/phone/${key}`, desk = d.label || "this phone";
  if (step === "out") {
    const was = await onNow(d.ghl_user);
    await sql`update ama_os.phone_signins set out_at = now() where ghl_user = ${d.ghl_user} and out_at is null and until > now()`;
    return say("Signed out", was ? `${was.name} is signed out. Calls still ring here.` : `Nobody was signed in on ${desk}.`);
  }
  const all = await people();
  if (step === "in" || step === "list") {
    // signed in: the title says who, Sign out is the first choice, and picking another name swaps over
    const from = step === "list" ? Math.max(0, Number(arg) || 0) * PAGE : 0, on = await onNow(d.ghl_user), rest = on ? all.filter((p) => p.email !== on.email) : all;
    const items = rest.slice(from, from + PAGE).map((p) => [p.name, `${base}/who/${p.id}`]);
    if (on && !from) items.unshift(["Sign out " + on.name, `${base}/out`]);
    if (rest.length > from + PAGE) items.push(["More names", `${base}/list/${from / PAGE + 1}`]);
    if (!items.length) return say("Sign in", "Nobody is allowed to sign in yet. Ask Mark or Tate.");
    return `${HEAD}<YealinkIPPhoneTextMenu defaultIndex="1" destroyOnExit="yes" Timeout="60">\n<Title>${x(on ? `${on.name} is signed in` : `Who's on ${desk}?`)}</Title>\n` +
      items.map(([n, u]) => `<MenuItem>\n<Prompt>${x(n)}</Prompt>\n<URI>${x(u)}</URI>\n</MenuItem>\n`).join("") + "</YealinkIPPhoneTextMenu>";
  }
  const p = all.find((y) => y.id === arg);
  if (!p) return say("Sign in", "That name can't sign in on this phone. Press Sign In again.");
  if (step === "who") return `${HEAD}<YealinkIPPhoneInputScreen type="number" password="yes" destroyOnExit="yes" Timeout="60">\n<Title>${x(p.name)}</Title>\n<Prompt>AMA OS PIN:</Prompt>\n<URL>${x(`${base}/pin/${p.id}`)}</URL>\n<Parameter>pin</Parameter>\n<Default></Default>\n</YealinkIPPhoneInputScreen>`;
  if (step !== "pin") return say("AMA OS", "Press Sign In to start again.");
  const pin = s(b.pin); if (!/^\d{4,8}$/.test(pin)) return say("Not signed in", "Type your AMA OS PIN. Press Sign In to try again.");
  const ok = await pinOk(p.phone, pin); if (!ok.ok) return say("Not signed in", ok.error ?? "Try again.");
  const r = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('phone_signins'))`; // one sign-in at a time, so a phone never has two people
    // whoever was on this phone is signed out, and so is this person on any other phone
    await tx`update ama_os.phone_signins set out_at = now() where out_at is null and until > now() and (ghl_user = ${d.ghl_user} or staff_email = ${p.email})`;
    return await tx`insert into ama_os.phone_signins (ghl_user, staff_email, name, until) values (${d.ghl_user}, ${p.email}, ${p.name},
      greatest(((now() at time zone 'Australia/Sydney')::date + make_interval(hours => ${CLOSE_HOUR})) at time zone 'Australia/Sydney', now() + interval '1 hour')) returning until`;
  });
  return say("Signed in", `${p.name}, you're on ${desk} until ${time(r[0].until)}. Press Sign Out when you leave.`);
}

/** Set-up and who's on now, for the Staff calls tab (Mark and Tate). make: a GHL user to make new links for. user + label: name a phone. staff: "all", or the ids of who may sign in. out: a GHL user to sign out. */
export async function phoneDesks(by: { name: string; role?: string }, b: { make?: unknown; out?: unknown; label?: unknown; user?: unknown; staff?: unknown }) {
  // the phones GHL has logged calls for
  const lines = await sql`select user_id, max(by_name) as line from ama_os.calls where by_name ilike 'phone voip%' and coalesce(user_id, '') <> '' group by 1 order by 2`;
  if (b.make) {
    const l = lines.find((y) => s(y.user_id) === s(b.make)); if (!l) return { ok: false, error: "AMA OS hasn't seen a call from that phone yet." };
    const key = [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, "0")).join("");
    await sql`insert into ama_os.phone_desks (ghl_user, line, key, set_by) values (${s(l.user_id)}, ${s(l.line)}, ${key}, ${by.name})
      on conflict (ghl_user) do update set line = excluded.line, key = excluded.key, set_by = excluded.set_by, set_at = now()`;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by.name}, '', ${s(by.role)}, 'phone-signin-links', ${sql.json({ line: s(l.line) })})`;
  }
  if (b.out) await sql`update ama_os.phone_signins set out_at = now() where ghl_user = ${s(b.out)} and out_at is null and until > now()`;
  if (b.user && typeof b.label === "string") await sql`update ama_os.phone_desks set label = ${b.label.replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 24)} where ghl_user = ${s(b.user)}`;
  if (b.staff !== undefined) {
    const every = await people(true), ids = Array.isArray(b.staff) ? b.staff.map(String) : [], pick = every.filter((p) => ids.includes(p.id));
    if (b.staff !== "all" && !pick.length) return { ok: false, error: "Tick at least one person." };
    if (b.staff === "all") await sql`delete from ama_os.settings where key = 'phone_signin_staff'`;
    else {
      const emails = pick.map((p) => p.email);
      await sql`insert into ama_os.settings (key, value, set_by) values ('phone_signin_staff', ${JSON.stringify(emails)}, ${by.name}) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
      // anyone signed in now who was taken off the list is signed out
      await sql`update ama_os.phone_signins set out_at = now() where out_at is null and until > now() and not (staff_email = any(${emails}))`;
    }
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by.name}, '', ${s(by.role)}, 'phone-signin-staff', ${sql.json({ who: b.staff === "all" ? "everyone" : pick.map((p) => p.name) })})`;
  }
  const only = await allowed(), team = (await people(true)).map((p) => ({ id: p.id, name: p.name, ok: !only || only.includes(p.email) })).sort((a, c) => a.name.localeCompare(c.name));
  const keys = await sql`select ghl_user, key, label from ama_os.phone_desks`;
  // today's sign-ins, with the calls each person had on that phone (15 seconds or more, as the dashboard counts them)
  const today = await sql`select p.ghl_user, p.name, p.in_at, least(p.until, coalesce(p.out_at, p.until)) as end_at,
      (select count(*)::int from ama_os.calls c where c.user_id = p.ghl_user and not c.hidden and c.at >= p.in_at and c.at < least(p.until, coalesce(p.out_at, p.until))
        and c.status ~ 'completed|answered' and c.duration >= 15) as calls
    from ama_os.phone_signins p where p.in_at >= date_trunc('day', now() at time zone 'Australia/Sydney') at time zone 'Australia/Sydney' order by p.in_at desc limit 60`;
  return { ok: true, everyone: !only, staff: team, phones: await Promise.all(lines.map(async (l) => { const row = keys.find((y) => y.ghl_user === l.user_id), k = row?.key, on = await onNow(s(l.user_id));
    return { user: s(l.user_id), line: s(l.line), label: s(row?.label), on: on && { name: on.name, since: on.since, until: on.until },
      today: today.filter((y) => y.ghl_user === l.user_id).map((y) => ({ name: s(y.name), from: y.in_at, to: y.end_at, calls: Number(y.calls) || 0, now: new Date(y.end_at as string).getTime() > Date.now() })), signIn: k ? `${SITE}/phone/${k}/in` : "", signOut: k ? `${SITE}/phone/${k}/out` : "" }; })) };
}
