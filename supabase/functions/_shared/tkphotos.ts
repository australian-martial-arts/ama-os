// 27 Dec 2026 (Tate: "do the 13 hub timers"): grading photos from the Toolkit go onto the student's Member Hub page (hub tkphTick_): the photo
// into the private Drive folder, a line on the hub's "Member photos" tab. Active EFC members only, each photo once. The Toolkit is only
// asked for a photo's link, as the hub asks it. Nothing is sent. Off until the automation toolkit_photos is AMA OS's.
import { sql } from "./amaos.ts";
import { gapi, googleAccess, HUB_SHEET } from "./google.ts";
import { owns } from "./send.ts";
import { claim, err, m9, type Row, s, TZ } from "./tick.ts";

const TAB = "Member photos", FOLDER = "AMA Member Hub - student photos (private)", PER_RUN = 15, DRIVE = "https://www.googleapis.com/drive/v3/files", SHEET = "https://sheets.googleapis.com/v4/spreadsheets/" + HUB_SHEET + "/values/";
type Photo = { photo_id: string; kind: string; id: string; belt_to: string; grading_date: string; location: string; photo_path: string };
/** The line on the tab: Id, Family, Student id, Student, Caption, Taken on, File id, Thumb id, Added by, Added at, Removed at, Removed by. */
export const photoRow = (p: Photo, kid: { mobile: string; student: string }, file: string, stamp: string) => ["tk:" + p.photo_id, "'" + (m9(kid.mobile) || p.id), "'" + p.id, /^[=+@-]/.test(kid.student) ? "'" + kid.student : kid.student, (p.kind === "group" ? "Group photo: " : "Grading: ") + s(p.belt_to) + (p.location ? " · " + p.location : ""), s(p.grading_date).slice(0, 10), file, "", "Toolkit (automatic)", stamp, "", ""];
export const fileName = (p: Photo, student: string) => (student + " " + (p.kind === "group" ? "group " : "") + (s(p.belt_to) || "grading") + " " + s(p.grading_date).slice(0, 10)).replace(/[^A-Za-z0-9 -]+/g, "") + "." + (/\.(jpe?g|png|webp)$/i.exec(p.photo_path)?.[1] ?? "jpg").toLowerCase();
async function upload(name: string, folder: string, img: Response) {
  const type = img.headers.get("content-type") || "image/jpeg", mark = "amaos" + crypto.randomUUID(), body = new Blob(["--" + mark + "\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify({ name, parents: [folder] }) + "\r\n--" + mark + "\r\ncontent-type: " + type + "\r\n\r\n", await img.arrayBuffer(), "\r\n--" + mark + "--"]);
  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", { method: "POST", headers: { Authorization: "Bearer " + await googleAccess(), "content-type": "multipart/related; boundary=" + mark }, body }), j = await r.json().catch(() => ({})) as Row; if (!r.ok || !j.id) throw new Error("Drive " + r.status); return s(j.id);
}
/** Every 30 minutes. */
export async function photoTick(o: { preview?: boolean } = {}): Promise<Row> {
  if (!o.preview) { if (!(await owns("tkphotos"))) return { off: true }; if (!(await claim("tkphotos_run", 25))) return { busy: true }; }
  const P = (await sql`select photo_id::text as photo_id, kind, regexp_replace(coalesce(member_key, ''), '^efc:', '') as id, belt_to, grading_date::text as grading_date, location, photo_path from ama_os.grading_photos where photo_at > now() - interval '35 days' order by photo_at, photo_id`) as unknown as Photo[]; if (!P.length) return { ok: true, photos: 0 };
  const have = new Set((((await gapi(SHEET + encodeURIComponent("'" + TAB + "'!A2:A"))).values ?? []) as unknown[][]).map((r) => s(r[0]))), F = ((await gapi(DRIVE + "?fields=files(id)&q=" + encodeURIComponent("name = '" + FOLDER + "' and mimeType = 'application/vnd.google-apps.folder' and 'me' in owners and trashed = false"))).files ?? []) as Row[];
  if (F.length !== 1) throw new Error(F.length + " Drive folders called " + FOLDER); // never a second folder: the first is the private one
  const { membersSaved } = await import("./efc.ts"), kids = new Map((((await membersSaved({}))?.rows ?? []) as Row[]).map((m) => [s(m["Member ID"]).toLowerCase(), { student: s(m["Student"]), mobile: s(m["Mobile"]) }])), todo = P.filter((p) => !have.has("tk:" + p.photo_id) && kids.has(s(p.id).toLowerCase()));
  if (o.preview) return { ok: true, photos: P.length, already: P.filter((p) => have.has("tk:" + p.photo_id)).length, toCopy: todo.length }; let copied = 0; const errs: string[] = [];
  for (const p of todo) if (copied >= PER_RUN) break; else try {
    const u = await (await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/cb", { method: "POST", headers: { "content-type": "application/json", "x-amaos-sync-key": Deno.env.get("AMAOS_SYNC_KEY") ?? "" }, body: JSON.stringify({ act: "amaos-photo", path: p.photo_path }) })).json().catch(() => ({})) as Row; if (!u.url) throw new Error("the Toolkit gave no link");
    const img = await fetch(s(u.url)); if (!img.ok) throw new Error("photo " + img.status); const kid = kids.get(s(p.id).toLowerCase())!, id = await upload(fileName(p, kid.student), s(F[0].id), img), stamp = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, dateStyle: "short", timeStyle: "medium", hourCycle: "h23" }).format(new Date()).replace(",", "");
    await gapi(SHEET + encodeURIComponent("'" + TAB + "'!A:L") + ":append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS", { method: "POST", body: JSON.stringify({ values: [photoRow(p, kid, id, stamp)] }) }); copied++;
  } catch (e) { errs.push(err(e)); if (errs.length >= 3) break; } // one bad photo never holds up the rest; the bad one is tried again next run
  return { ok: true, copied, left: todo.length - copied, ...(errs.length ? { errs } : {}) };
}
