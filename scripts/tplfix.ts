// 15 Dec 2026 (Mark: Sarah's Gmail templates): tidy the import. Switch off what isn't a reusable family template (signature-only drafts,
// half-written replies to one family, internal notes); give the unnamed ones clear names. Nothing is deleted.
import { sql } from "../supabase/functions/_shared/amaos.ts";
const S = "Sarah's templates";
const off = await sql`update ama_os.email_templates set status = 'off' where section = ${S} and (name ilike 'kind regards%' or name ilike 'likhitha%' or name ilike 'nikita%' or name ilike '%TOP-TIER%' or name ilike 'To Australian Martial Arts head instructor team%') returning key`;
const ren: [string, string][] = [["Thank you so much for getting in touch%", "Enquiry: thanks for getting in touch"], ["Thank you for your enquiry with Australian Martial Arts%", "Enquiry: thanks for your enquiry"], ["Thanks for the email. I just tried giving you a call%", "Tried to call, left a message"], ["cancel no answer- busy sched", "Cancellation: couldn't reach them (busy schedule)"], ["It’s Almost Party Time!%", "Birthday party: final details"], ["Getting started on your martial arts journey!", "Getting started (new families)"], ["cancellation form after phone call", "Cancellation: form after a phone call"], ["cancellation when not answering", "Cancellation: when they don't answer"], ["Cancellation no notice", "Cancellation: no notice given"]];
let n = 0; for (const [a, b] of ren) n += (await sql`update ama_os.email_templates set name = ${b} where section = ${S} and name ilike ${a} returning key`).length;
const r = await sql`select name, status from ama_os.email_templates where section = ${S} order by status, ord`;
console.log("TPL off " + off.length + ", renamed " + n);
for (const x of r) console.log("TPL " + x.status + " | " + x.name);
Deno.exit(0);
