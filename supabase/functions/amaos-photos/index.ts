// amaos-photos: lists grading photos taken in Tate's Toolkit so the hub can copy each one onto the student's
// Member Hub profile (the Toolkit removes its copies after 30 days). Read-only, ama_os_app login, Tate's
// ama_os.grading_photos view. Called by the Apps Script hub with the shared sync key (AMAOS_SYNC_KEY).
// The image itself is fetched from the Toolkit with a short-lived link (Tate's side), never stored here.
import { sha256 } from "../_shared/amaos.ts";
import { photoList } from "../_shared/photolist.ts";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "POST only." }, 405);
  const want = Deno.env.get("AMAOS_SYNC_KEY") ?? "", got = req.headers.get("x-amaos-sync-key") ?? "";
  if (!want || !got || (await sha256(got)) !== (await sha256(want))) return json({ ok: false, error: "Not allowed." }, 401);
  try {
    const b = await req.json() as { since?: string; limit?: number };
    return json({ ok: true, photos: await photoList(b.since, b.limit) });
  } catch (e) {
    return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 300) }, 500);
  }
});
