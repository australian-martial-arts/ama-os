// 9 Dec 2026 (Mark): "who is signed in" shared by amaos-me and amaos-dash. Sign-in now asks amaos-dash (always warm) first,
// so a sign-in doesn't wait for amaos-me to start up. Same checks as before, word for word; staff row, hub role and permissions in one query.
import { can, claims, effectivePerms, getUser, hasStepUp, passkeySignIn, sql } from "./amaos.ts";

const SECOND_STEP_ROLES = ["owner", "full", "admin"];
const bg = (p: Promise<unknown>) => { const w = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (w) w.waitUntil(p); else p.catch(() => {}); };

export async function whoAmI(req: Request, json: (b: unknown, s?: number) => Response): Promise<Response> {
    const auth = req.headers.get("authorization") ?? "";
    const u = await getUser(auth);
    if (!u) return json({ ok: false, error: "Please sign in again." }, 401);
    const rows = await sql`select name, role, preview, email, coalesce(hub_role, '') as hub_role, need_passkey, skip_second_step, array(select perm from ama_os.permissions p where p.email = staff.email order by perm) as perms from ama_os.staff
      where active and ((${u.digits} <> '' and regexp_replace(coalesce(phone, ''), '\\D', '', 'g') = ${u.digits})
                        or (${u.email} <> '' and email = ${u.email}))
      order by (role = 'full') desc, preview desc limit 1`;
    if (!rows.length) return json({ ok: false, error: "This login isn't set up for AMA OS yet (" + (u.email || "+" + u.digits) + ")." }, 403);
    const s = rows[0];
    if (!s.preview) return json({ ok: false, error: "AMA OS is coming soon." }, 403);

    const pkOnly = !!s.need_passkey; // 19 Dec 2026 (Tate): "needs a passkey to sign in" (Staff access): only a passkey counts
    // 21 Dec 2026 (Tate): no passkey step at AMA OS's second address (ama-os.australianmartialarts.com.au): passkeys belong to train-ama.com
    // and can't work there, so mobile + PIN is enough on that address. ama-os.train-ama.com keeps the passkey step.
    const altSite = /^https:\/\/ama-os\.australianmartialarts\.com\.au$/.test(req.headers.get("origin") ?? "");
    // 21 Dec 2026 (Tate): but someone who "needs a passkey to sign in" still does: there they're sent to ama-os.train-ama.com (moveTo)
    const needs = (SECOND_STEP_ROLES.includes(s.role) && !s.skip_second_step) || pkOnly; // 22 Dec 2026 (security review): the address only decides where they're sent (moveTo), never whether the step is needed // 22 Dec 2026: switch turned off = mobile + PIN only
    const aal = String(claims(auth).aal ?? "aal1");
    const native = passkeySignIn(auth);
    const passkey = needs && (aal !== "aal2" || pkOnly) ? (native || await hasStepUp(req, u.id)) : false;
    if (needs && (aal !== "aal2" || pkOnly) && !passkey) {
      const pk = await sql`select count(*)::int as n from ama_os.passkeys where user_id = ${u.id}`;
      return json({ ok: false, mfa: true, passkeyOnly: pkOnly, passkeys: pk[0].n, name: s.name, role: s.role, error: "Confirm it's you.", ...(altSite ? { moveTo: "https://ama-os.train-ama.com/" } : {}) }, 403);
    }
    if (req.headers.get("x-amaos-event") === "signin") {
      bg(sql`insert into ama_os.audit (actor, actor_login, role, action, detail)
        values (${s.name}, ${u.digits || u.email}, ${s.role}, 'signin',
                ${sql.json({ second_step: needs ? (aal === "aal2" && !passkey ? "authenticator" : native ? "passkey sign-in" : "passkey") : (native ? "passkey sign-in" : "none"), ua: (req.headers.get("user-agent") ?? "").slice(0, 160) })})`);
    }
    const hr = [{ r: s.hub_role, perms: s.perms }]; // 9 Dec 2026: read with the staff row above (one database trip fewer)
    const perms0 = effectivePerms((hr[0]?.perms ?? []) as string[], String(hr[0]?.r ?? ""));
    // 8 Dec 2026: the old screen permission names too, for pages still open from before the screen switches (and the site until it is updated)
    const perms = perms0.concat(([["s.evcal", "evcal"], ["s.updates", "updates"], ["s.moves", "moves"], ["s.mgmtd", "reports"]] as const).filter(([s1]) => perms0.includes(s1)).map(([, o]) => o)); // 8 Dec 2026 (Tate): AMA OS permissions, so the app shows only what this person may use // 7 Dec 2026: the hub role, for the hub screens running inside AMA OS
    const EP = await import("./editperm.ts"), eOn = await EP.editOn().catch(() => false); // 18 Dec 2026: View and Edit
    return json({ ok: true, email: s.email, name: s.name, role: s.role, hubRole: String(hr[0]?.r ?? ""), secondStep: needs, perms, editOn: eOn, editable: EP.EDITABLE, editFree: EP.editFree({ role: String(s.role ?? ""), perms }), recOn: can({ perms }, "recsend") || can({ perms }, "mgmt") || s.role === "owner" }); // 8 Dec 2026: recommendation tool in AMA OS, Mark and Tate first
}
