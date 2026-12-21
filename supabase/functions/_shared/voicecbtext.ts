// 21 Dec 2026 (Tate): when Kate says a team member will call back, one text so the family knows the message got through. Off until Mark OKs the text.
import { sql } from "./amaos.ts";
import { deliver, owns, sendSms } from "./send.ts";
const s = (v: unknown) => String(v ?? "").trim(), d9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
export const cbTextBody = (first: string) => "Hi" + (first ? " " + first : "") + ", thanks for calling Australian Martial Arts Academy. We have your message and a team member will call you back as soon as they can.";
/** Once a day per number. While it is off, it is only recorded as 'would send'. */
export async function cbText(name: string, mobile: string) {
  if (d9(mobile).length !== 9 || !/^(\+?61|0)?4/.test(s(mobile).replace(/[^\d+]/g, ""))) return "not a mobile";
  const first = s(name).split(/\s+/)[0].replace(/^(name|not|unknown)$/i, ""), body = cbTextBody(first[0] ? first[0].toUpperCase() + first.slice(1) : "");
  return await deliver(["voicecb", d9(mobile), today()].join("|"), { flow: "voicecb", record: "callback " + today(), kind: "callback", channel: "sms", to: mobile, body }, () => sendSms(mobile, body));
}
export async function cbTextCfg(who: string, on?: unknown) {
  if (typeof on === "boolean") await sql`update ama_os.automations set owner = ${on ? "amaos" : "hub"}, moved_at = now(), moved_by = ${who} where key = 'voice_cb_text'`;
  return { ok: true, on: await owns("voicecb"), text: cbTextBody("Sarah") };
}
