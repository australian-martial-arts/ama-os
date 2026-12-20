// amaos-party (19 Dec 2026, Tate): the public side of birthday party invitations (_shared/partyinv.ts). No sign-in (deployed with
// --no-verify-jwt): the invitation link carries the party's invite token (RSVP and the waiver), the check-in link its door token.
//   invite  {t}            the party, for the invitation page (nothing about other guests)
//   rsvp    {t, ...}       a family's RSVP: yes (children, signed waiver) or no
//   door    {d}            the party and who's coming (names only), for the check-in tablet
//   checkin {d, id, undo?} a family on the list checks in (or is taken back off)
//   signup  {d, ...}       a family not on the list (or not signed yet) signs the waiver at the door and is checked in
// 19 Dec 2026 (the hub's party pages move here, _shared/party.ts):
//   slots   {school?}      the party times a family can book (site/party/book/)
//   book    {mode, ...}    a family holds a slot for 24 hours ("book") or asks us to call ("info")
//   staff   {t, save?, yes?} a staff member's party availability, from their personal link (site/party/staff/)
//   evfind / evout {school, child, mobile, picked?, sig?}  holiday camp and PNO sign-out on a parent's phone (_shared/eventck.ts)
import { cors } from "../_shared/amaos.ts";
import { pubCheckin, pubDoor, pubInvite, pubRsvp, pubSignup, pubWaiver, pubWaiverSign } from "../_shared/partyinv.ts";
import { partyPublic, partyRequest, partyStaffPublic } from "../_shared/party.ts";
import { evPhone } from "../_shared/eventck.ts";

type Row = Record<string, unknown>;
Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...c.headers, "content-type": "application/json" } });
  try {
    const b = await req.json().catch(() => ({})) as Row, act = String(b.act ?? "");
    if (act === "invite") return json(await pubInvite(b));
    if (act === "rsvp") return json(await pubRsvp(b));
    if (act === "door") return json(await pubDoor(b));
    if (act === "checkin") return json(await pubCheckin(b));
    if (act === "signup") return json(await pubSignup(b));
    if (act === "waiver") return json(await pubWaiver(b)); // 19 Dec 2026: the party's own waiver link (site/party/waiver/)
    if (act === "wsign") return json(await pubWaiverSign(b));
    if (act === "slots") return json(await partyPublic(b));
    if (act === "book") return json(await partyRequest(b));
    if (act === "staff") return json(await partyStaffPublic(b));
    if (act === "evfind" || act === "evout") return json(await evPhone(act, b)); // 19 Dec 2026: camp / PNO sign-out on the parent's phone (site/event/out/)
    return json({ ok: false, error: "Unknown request" });
  } catch (e) {
    console.log("amaos-party " + String((e as Error).stack ?? e).slice(0, 400));
    return json({ ok: false, error: "Something went wrong on our side. Please try again, or tell one of our instructors." });
  }
});
