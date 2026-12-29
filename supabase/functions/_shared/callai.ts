// 17 Dec 2026 (Tate: "see the call recordings on AMA OS, AI the transcription, and if there is a problem it alerts selected people").
// Every answered call on the GHL number (15 seconds or longer): AMA OS gets GHL's transcript, Claude writes a two-line summary and says
// whether a manager should look at it (an upset or complaining family, a threat to leave, an injury or safety worry, a child-safety
// concern, staff being rude, a billing dispute, a legal threat, a promise not kept). If so, and alerts are on, the people picked in
// settings 'call_alert' get a push notification. The recording itself is played from GHL on demand (callAudio); AMA OS keeps no audio.
// Read only towards GHL: nothing is sent to families.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { claudeFetch } from "./claude.ts";
import { ghlRaw } from "./ghl.ts";

/* 22 Dec 2026 (Tate: a call showed "Ted took it"): the staff member's name is heard from the recording, so it can come out wrong
   (Tate as "Ted", Phu as "Fu"). Snap it to the one active staff first name it sounds like; leave it if none or more than one fit. */
const lev = (a: string, b: string) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
const snd = (x: string) => x.toLowerCase().replace(/[^a-z]/g, "").replace(/ph/g, "f").replace(/(.)\1+/g, "$1").replace(/e$/, "");
const skel = (x: string) => { const a = snd(x).replace(/d/g, "t").replace(/c/g, "k"); return a[0] + a.slice(1).replace(/[aeiouy]/g, "").replace(/(.)\1+/g, "$1"); }; // Ted / Tate
let FIRSTS: { at: number; names: string[] } | null = null;
export async function staffSnap(name: string): Promise<string> {
  const n = name.trim(); if (!n || /^kate$/i.test(n)) return n;
  if (!FIRSTS || Date.now() - FIRSTS.at > 600000) FIRSTS = { at: Date.now(), names: [...new Set((await sql`select name from ama_os.staff where active`).map((r) => String(r.name ?? "").trim().split(/\s+/)[0]).filter(Boolean))] };
  const f = n.split(/\s+/)[0], L = FIRSTS.names; if (L.some((x) => x.toLowerCase() === f.toLowerCase())) return n;
  const hit = L.filter((x) => snd(x) === snd(f)); if (hit.length === 1) return hit[0];
  const sk = L.filter((x) => skel(x) === skel(f)); if (sk.length === 1) return sk[0];
  const near = L.filter((x) => { const a = snd(x), b = snd(f); return b.length >= 2 && lev(a, b) <= (Math.min(a.length, b.length) <= 3 ? 1 : 2); });
  return near.length === 1 ? near[0] : n;
}

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const LOC = "mJHWOMMUzCTf7U6UVESA";

export async function alertCfg() {
  const r = await sql`select value, set_by, set_at from ama_os.settings where key = 'call_alert'`;
  let v: { on?: boolean; people?: string[] } = {}; try { v = JSON.parse(s(r[0]?.value) || "{}"); } catch (_) { /* default */ }
  return { on: !!v.on, people: (v.people ?? []).map((x) => s(x).toLowerCase()).filter(Boolean), setBy: s(r[0]?.set_by), setAt: r[0]?.set_at ?? null };
}
export async function alertSet(me: { name: string }, b: Row) {
  const people = (Array.isArray(b.people) ? b.people : []).map((x) => s(x).toLowerCase().split(" ")[0]).filter((x) => /^[a-z]{2,20}$/.test(x)).slice(0, 12);
  const v = JSON.stringify({ on: !!b.on, people });
  await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('call_alert', ${v}, ${me.name}, now())
    on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  return { ok: true, ...(await alertCfg()) };
}

/** GHL's transcript for one call: [{who, text, t}] or null when GHL has none (yet). */
async function transcript(id: string): Promise<{ lines: { ch: number; t: number; text: string }[] | null; code: number; note: string }> {
  const r = await ghlRaw(`/conversations/locations/${LOC}/messages/${id}/transcription`);
  const body = await r.text(); let j: unknown = null; try { j = JSON.parse(body); } catch (_) { /* not json */ }
  if (!r.ok) return { lines: null, code: r.status, note: body.slice(0, 160) };
  const arr = (Array.isArray(j) ? j : ((j as Row)?.transcription ?? (j as Row)?.data ?? (j as Row)?.sentences ?? [])) as Row[];
  const lines = arr.map((x) => ({ ch: Number(x.mediaChannel ?? x.channel ?? 0) || 0, t: Number(x.startTime ?? x.start ?? 0) || 0, text: s(x.transcript ?? x.text) }))
    .filter((x) => x.text).sort((a, c) => a.t - c.t);
  return { lines: lines.length ? lines : null, code: r.status, note: lines.length ? "" : "empty: " + Object.keys((Array.isArray(j) ? (j[0] ?? {}) : (j ?? {})) as Row).join(" ").slice(0, 120) };
}

/** 21 Dec 2026 (Tate: "it should say Concord"): the school is Concord, never "Concorde" as the transcript hears it. */
const oc = (v: unknown) => { const x = s(v).toLowerCase().trim(); return x === "good" || x === "okay" || x === "poor" ? x : ""; };
// 26 Dec 2026 (Tate: "marrickville *"): the transcript and the AI spell AMA's schools by ear; put them right everywhere a call is shown
const SCHOOL_FIX: [RegExp, string][] = [
  [/\b(?:m[ae]r+[iy]+c?k+[\s-]?v[iy]l+e?|mar+[iy]ck+ville|merrick\s?ville|mary\s?k?ville)\b/gi, "Marrickville"],
  [/\bconcorde?\b/gi, "Concord"], [/\b(?:s[iy]d+[ae]?n+h?[ae]m|sydnam|sidenham|sydenam)\b/gi, "Sydenham"],
  [/\b(?:s[iy]l+v[ae]n+[iy]a|silvania|sylvannia)\b/gi, "Sylvania"], [/\b(?:au?b[ou]rne?|aubern|orbern)\b/gi, "Auburn"],
  [/\baustralian\s+mart(?:\s+stocks?|ial\s+art|ial\s+arts?)\b/gi, "Australian Martial Arts"],
];
export const schoolNames = (v: string) => SCHOOL_FIX.reduce((x, [re, to]) => x.replace(re, to), v);
// 21 Dec 2026 (Tate): how each call went, for the Staff calls dashboard
const OUTCOME = "outcome is how the call went for the caller and AMA: good = the caller got what they needed and it ended on a good note (booked, answered, sorted, thanked); " +
  "okay = neutral, or left open with a clear next step (a callback, an email to follow); poor = not sorted, the caller left unhappy or confused, or the AMA side came across badly. " +
  "Voicemail, a wrong number or a call with nobody on it is okay.";
const SYSTEM = "You read transcripts of phone calls to AMA (Australian Martial Arts), a martial arts school for children and adults in Sydney. " +
  "The transcript is machine-made, so expect mistakes. AMA's schools are Auburn, Concord, Marrickville, Sydenham and Sylvania: spell them exactly like that (the transcript often says Concorde). Each line is numbered and shows its audio channel, but the channel is NOT reliable: often both people are on the same channel. " +
  "Work out who said each line from what is said (AMA staff answer with the school name, offer classes and times, look things up; the caller asks, gives their child's details, and so on). " +
  "Reply with JSON only, no other text: {\"summary\": \"two short sentences: who called, what about, what was agreed or what happens next\", " +
  "\"problem\": true or false, \"kind\": \"one of: complaint, upset, leaving, injury, child safety, staff conduct, billing dispute, legal, promise not kept, other, none\", " +
  "\"severity\": \"low, medium or high\", \"outcome\": \"good, okay or poor (see below)\", \"why\": \"one sentence a manager can act on, naming the family and the problem, or empty when there is no problem\", " +
  "\"staff\": \"the first name of the AMA staff member on the call if they say it, else empty (if AMA's AI receptionist Kate or Jess is the AMA side, that name)\", \"caller\": \"the caller's name if said, else empty\", " +
  "\"who\": \"every line's number followed by its letter, comma-separated, covering every line, e.g. 1R,2A,3C,4C,5A: A = AMA side (staff or AMA's AI receptionist), C = caller, R = recorded or automatic message (this call is recorded, voicemail, hold message)\"}. " +
  // 22 Dec 2026 (Tate: "revamp what a problem call is"): a problem is something AMA did or didn't do, or something that happened at AMA, that a manager
  // needs to act on. Worries from outside AMA, nervous children, routine requests and calls that ended sorted are not problems.
  "problem is true ONLY when a manager needs to act because of something AMA did or didn't do, or something that happened at AMA. It is a problem when: " +
  "(1) money: the family was charged wrongly, charged after cancelling or during an agreed hold, is owed a refund, or disputes a fee; " +
  "(2) AMA let them down BEFORE this call: the caller says an earlier email, call, form or request went unanswered, a cancellation or hold wasn't processed, or AMA didn't do something it said it would; " +
  "(3) a complaint about AMA: an instructor, staff member, class, school, booking or the AI receptionist, and the caller is clearly unhappy about it (not just asking); " +
  "(4) leaving because of AMA: they are cancelling or thinking of it because of something about AMA (a class, an instructor, a bad experience, fees, the schedule changing); " +
  "(5) safety at AMA: a child or adult was hurt at AMA (class, camp, party, premises), a child was unsupervised, left, collected by the wrong person, or hurt or bullied by another AMA student, or any worry about how an AMA staff member treats a child; " +
  "(6) privacy or legal: another family's details were sent or said to them, a legal threat, or a formal complaint body mentioned; " +
  "(7) the caller was angry, swore or was very distressed with the AMA side, or asked for a person and never got one and is upset about it. " +
  "It is NOT a problem: bookings, questions, prices, class times; asking for a hold, pause, make-up class or cancellation, including talking about fees calmly; a child who is nervous, shy, anxious or not enjoying class, " +
  "unless the caller says something happened at AMA; worries from outside AMA (bullying at school or preschool, family matters, an injury or illness that didn't happen at AMA, a medical certificate); " +
  "a request made on this call that is still to be done, even if staff didn't say on the call that it would be done (updating contact details, removing a number, changing a booking, sending something): that is a follow-up, not a promise not kept; " +
  "texts or calls reaching another adult on the same family's account (a partner, grandparent or other carer) when the caller asks to change who is contacted: a contact-details update, not a privacy problem; " + // 23 Dec 2026 (Tate: "this isnt a promise not kept")
  "a caller who was a little frustrated but the call ended sorted; voicemail, wrong numbers, sales calls, and missed or very short calls; and AMA staff testing the phones or the AI receptionist. " +
  "kind: money = billing dispute, AMA let them down = promise not kept, a complaint = complaint (or staff conduct when it is about how a staff member behaved), leaving = leaving, safety = injury or child safety, privacy or legal = legal, angry = upset. " +
  "severity: high = a child's safety, an injury needing treatment, a staff member's conduct with a child, a privacy breach, or a legal threat; medium = money owed or charged wrongly, AMA failed to act, or a family leaving because of AMA; low = everything else. " +
  "why: one sentence saying what went wrong and what the manager should do, naming the family. " +
  OUTCOME + " Australian English. No emoji."; // 18 Dec 2026 (Tate: a hold for a ligament injury shouldn't be a problem call)

type Line = { ch: number; t: number; text: string; w?: string };
async function judge(lines: Line[], who: string) {
  const k = await key("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key");
  const text = "Caller on file: " + (who || "unknown") + "\n\n" + lines.map((l, i) => (i + 1) + ". [ch " + (l.ch || "?") + "] " + l.text).join("\n").slice(0, 30000);
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(90000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json", "x-ama-use": "calls:read" },
    body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 6000, system: SYSTEM, messages: [{ role: "user", content: text }] }) });
  const j = await r.json().catch(() => ({})) as { content?: { type?: string; text?: string }[]; error?: { message?: string }; stop_reason?: string };
  if (!r.ok) throw new Error("AI " + r.status + " " + s(j.error?.message).slice(0, 100));
  const out = (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("").replace(/^```(?:json)?|```$/g, "").trim();
  if (!out) throw new Error("AI gave no answer (" + s(j.stop_reason) + ")");
  const m = out.match(/\{[\s\S]*\}/); const v = JSON.parse(m ? m[0] : out) as Row;
  // each line's side: the AI's letter; where it ran out, the side most of that channel's lines were given
  // "1R,2A,3C": by line number, so one slip can't shift every line after it
  const L: string[] = []; for (const m of s(v.who).toUpperCase().matchAll(/(\d+)\s*[:.=-]?\s*([ACR])/g)) { const n = Number(m[1]) - 1; if (n >= 0 && n < lines.length) L[n] = m[2]; }
  const byCh: Record<number, Record<string, number>> = {};
  lines.forEach((l, i) => { if (L[i]) { const m = byCh[l.ch] ??= {}; m[L[i]] = (m[L[i]] ?? 0) + 1; } });
  const chGuess = (ch: number) => { const m = byCh[ch] ?? {}; return Object.keys(m).sort((a, b) => m[b] - m[a])[0] ?? ""; };
  const labelled = lines.map((l, i) => ({ ...l, w: ({ A: "s", C: "c", R: "x" } as Record<string, string>)[L[i] || chGuess(l.ch)] ?? "" }));
  return { lines: labelled, staff: await staffSnap(s(v.staff).slice(0, 40)), caller: s(v.caller).slice(0, 60), summary: schoolNames(s(v.summary)).slice(0, 600), problem: v.problem === true, kind: s(v.kind).slice(0, 40), severity: s(v.severity).toLowerCase().slice(0, 10), why: schoolNames(s(v.why)).slice(0, 400), outcome: oc(v.outcome) };
}

/** 29 Dec 2026 (Tate: "ai receptionist calls transcript isn't working"): the AI being off (spend limit, no credit, too busy) isn't the call's fault, so it
 *  doesn't use up one of the call's 12 tries. Two days of calls had stopped being tried when the monthly limit was reached. */
export const aiOff = (msg: string) => /^AI (429|5\d\d)\b/.test(msg) || /^AI 400\b.*(usage limits|credit balance|billing)/i.test(msg);
/** Each minute (refresh): up to 3 calls. A call is tried again every 10 minutes for 2 hours while GHL has no transcript yet. */
export async function callAiTick() {
  const due = await sql`select c.id, c.conv_id, c.at, coalesce(t.name, '') as name, coalesce(t.phone, '') as phone, coalesce(t.contact_id, '') as contact_id, a.tries, a.status as ai_status, a.labelled, a.transcript as old_tr
    from ama_os.calls c left join ama_os.call_ai a on a.call_id = c.id left join ama_os.sms_threads t on t.id = c.conv_id
    where c.duration >= 15 and c.status ~ 'completed|answered' and c.at < now() - interval '1 minute'
      and ((c.at > now() - interval '3 days' and (a.call_id is null or (a.status = 'waiting' and a.tried_at < now() - interval '10 minutes' and a.tries < 12)))
        or (a.status = 'done' and not a.labelled and a.tried_at < now() - interval '5 minutes' and a.tries < 30))
    order by c.at desc limit 3`;
  const out: string[] = [];
  for (const c of due) {
    const id = s(c.id);
    try {
      const redo = s(c.ai_status) === "done" && Array.isArray(c.old_tr) && (c.old_tr as unknown[]).length > 0; // done before lines were labelled: label them, no new alert
      const tr = redo ? { lines: c.old_tr as Line[], code: 200, note: "" } : await transcript(id);
      if (!tr.lines) {
        const tries = (Number(c.tries) || 0) + 1, gaveUp = tries >= 12;
        await sql`insert into ama_os.call_ai (call_id, conv_id, at, status, tries, tried_at, error) values (${id}, ${s(c.conv_id)}, ${c.at}, ${gaveUp ? "no transcript" : "waiting"}, ${tries}, now(), ${"GHL " + tr.code + " " + tr.note})
          on conflict (call_id) do update set status = excluded.status, tries = excluded.tries, tried_at = now(), error = excluded.error, updated_at = now()`;
        out.push(id + " no transcript (" + tr.code + " " + tr.note.slice(0, 60) + ")"); continue;
      }
      const v = await judge(tr.lines, s(c.name));
      await sql`insert into ama_os.call_ai (call_id, conv_id, at, status, tries, tried_at, transcript, summary, problem, kind, severity, why, error, staff_name, caller_name, labelled, outcome)
        values (${id}, ${s(c.conv_id)}, ${c.at}, 'done', ${(Number(c.tries) || 0) + 1}, now(), ${sql.json(v.lines as never)}, ${v.summary}, ${v.problem}, ${v.kind}, ${v.severity}, ${v.why}, null, ${v.staff}, ${v.caller}, true, ${v.outcome || null})
        on conflict (call_id) do update set status = 'done', tries = excluded.tries, tried_at = now(), transcript = excluded.transcript, summary = excluded.summary, problem = excluded.problem,
          kind = excluded.kind, severity = excluded.severity, why = excluded.why, error = null, staff_name = excluded.staff_name, caller_name = excluded.caller_name, labelled = true, outcome = excluded.outcome, updated_at = now()`;
      out.push(id + (redo ? " relabelled" : "") + (v.problem ? " PROBLEM " + v.kind : " ok"));
      // 22 Dec 2026 (Tate): a call from a staff phone (testing the phones or Kate) is never alerted
      const staffPhone = v.problem && !redo && s(c.phone).replace(/\D/g, "").length >= 9 ? (await sql`select 1 from ama_os.staff where right(regexp_replace(coalesce(phone, ''), '\\D', '', 'g'), 9) = ${s(c.phone).replace(/\D/g, "").slice(-9)} limit 1`).length > 0 : false;
      // 22 Dec 2026 (Tate): a family who confirmed their upcoming online trial on this call is marked confirmed (trialconfirm.ts)
      if (!redo && s(c.contact_id)) { try { const T = await import("./trialconfirm.ts"); const m = await T.trialConfirmFromCall({ callId: id, at: c.at, contactId: s(c.contact_id), staff: v.staff }, v.lines as Line[]); if (m) out.push(id + " " + m); } catch (e) { out.push(id + " trial check error " + String(e).slice(0, 80)); } }
      if (v.problem && !redo && !staffPhone) await alert(id, s(c.conv_id), s(c.name) || s(c.phone) || "A caller", v);
    } catch (e) {
      const msg = String((e as Error)?.message ?? e).slice(0, 200);
      await sql`insert into ama_os.call_ai (call_id, conv_id, at, status, tries, tried_at, error) values (${id}, ${s(c.conv_id)}, ${c.at}, 'waiting', ${(Number(c.tries) || 0) + (aiOff(msg) ? 0 : 1)}, now(), ${msg})
        on conflict (call_id) do update set tries = excluded.tries, tried_at = now(), error = excluded.error, updated_at = now()`.catch(() => {});
      out.push(id + " error " + msg.slice(0, 80));
    }
  }
  // 21 Dec 2026: calls read before outcomes existed get one (last 90 days, a few each minute, from the transcript already saved)
  if (!due.length) await rateOld().then((n) => { if (n) out.push("rated " + n); }).catch((e) => out.push("rate error " + String(e).slice(0, 80)));
  return out;
}

const RATE = "You read transcripts of phone calls to AMA (Australian Martial Arts), a martial arts school in Sydney. Each line starts with A (AMA side: staff or the AI receptionist Kate), " +
  "C (caller) or R (recorded message). Reply with JSON only: {\"outcome\": \"good, okay or poor\", \"staff\": \"the first name of the AMA staff member on the call if they say it, else empty (Kate if AMA's AI receptionist is the AMA side)\"}. " + OUTCOME;
async function rateOld() {
  const rows = await sql`select call_id, transcript, staff_name from ama_os.call_ai where status = 'done' and (outcome is null or outcome in ('unknown', 'unrated')) and at > now() - interval '90 days'
    and jsonb_typeof(transcript) = 'array' and jsonb_array_length(transcript) > 0 order by at desc limit 4`;
  const k = await key("ANTHROPIC_API_KEY"); if (!k || !rows.length) return 0;
  let n = 0;
  for (const r of rows) {
    const side: Record<string, string> = { s: "A", c: "C", x: "R" };
    const lines = (r.transcript as Line[]).map((l) => (side[s(l.w)] ?? "?") + ": " + s(l.text)).join("\n").slice(0, 20000);
    const res = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(40000),
      headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json", "x-ama-use": "calls:rate", "x-ama-ref": s(r.call_id) },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 2000, system: RATE, messages: [{ role: "user", content: lines }] }) });
    if (!res.ok) break; // try again next minute
    const j = await res.json().catch(() => ({})) as { content?: { type?: string; text?: string }[] };
    const txt = (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("");
    let v: Row = {}; try { v = JSON.parse((txt.match(/\{[\s\S]*\}/) ?? ["{}"])[0]) as Row; } catch (_) { v = {}; }
    const o = oc(v.outcome) || oc((s(v.outcome) || txt).toLowerCase().match(/\b(good|okay|poor)\b/)?.[1]) || "no rating"; // "no rating" so it isn't tried again every minute
    if (o === "no rating") console.log("callai rate: no outcome in " + JSON.stringify(txt.slice(0, 200)));
    await sql`update ama_os.call_ai set outcome = ${o}, staff_name = case when coalesce(staff_name, '') = '' then ${await staffSnap(s(v.staff).slice(0, 40))} else staff_name end where call_id = ${s(r.call_id)}`;
    n++;
  }
  return n;
}

async function alert(id: string, conv: string, who: string, v: { kind: string; severity: string; why: string }) {
  const c = await alertCfg(); if (!c.on || !c.people.length) return;
  // 22 Dec 2026 (Tate): one alert per call. When Kate puts a caller through, each part of the call is read separately, so a second part within 45 minutes isn't alerted again.
  const dup = await sql`select 1 from ama_os.call_ai where conv_id = ${conv} and call_id <> ${id} and alerted_at > now() - interval '45 minutes' limit 1`; if (dup.length) return;
  const { notify } = await import("./push.ts");
  const title = "Call to check: " + who.slice(0, 40), body = (v.severity === "high" ? "Urgent. " : "") + (v.why || v.kind);
  await notify(c.people, { title, body, url: "/#/texts?conv=" + encodeURIComponent(conv), tag: "callai-" + id }).catch((e) => console.log("callai push " + String(e).slice(0, 100)));
  await sql`update ama_os.call_ai set alerted_to = ${c.people}, alerted_at = now() where call_id = ${id}`;
}

/** The recording, from GHL, for playing in AMA OS (audio bytes and their type), or null when GHL has none. */
export async function callAudio(id: string): Promise<{ bytes: Uint8Array; type: string } | { error: string; code: number }> {
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) return { error: "Which call?", code: 400 };
  const known = await sql`select 1 from ama_os.calls where id = ${id}`; if (!known.length) return { error: "That call isn't in AMA OS.", code: 404 };
  const r = await ghlRaw(`/conversations/messages/${id}/locations/${LOC}/recording`, "audio/*, application/octet-stream, */*");
  if (!r.ok) { const t = (await r.text()).slice(0, 160); console.log("callaudio " + id + " GHL " + r.status + " " + t); return { error: r.status === 404 ? "GHL has no recording for this call." : "GHL didn't send the recording (" + r.status + ").", code: r.status }; }
  return { bytes: new Uint8Array(await r.arrayBuffer()), type: r.headers.get("content-type") || "audio/wav" };
}
