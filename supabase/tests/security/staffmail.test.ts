import { assert, assertEquals } from "jsr:@std/assert@1";
import { manualMail, recMail, signedMail, staffHtml, staffText } from "../../functions/_shared/staffmail.ts";
Deno.test("staff emails: typed-in text can't add HTML or unsafe links", () => {
  const h = staffHtml(recMail({ name: "<img src=x onerror=1>", phone: "0400\"><b>", email: "a@b.co\"><i>", students: [{ name: "<script>1</script>" }], link: { text: "x", url: "javascript:1" } }, { by: "Sam", why: "<a href=1>" }));
  assert(!/<img|<script|<a href=1|javascript:|<i>|<b>/.test(h));
});
Deno.test("staff emails: skipped answers are left out; medical and no-photo are always clear", () => {
  const r = recMail({ name: "A B" }, { by: "Sam", whyNow: ".", promo: "None" }); assert(!/Why now|Promotion|undefined/.test(staffHtml(r) + staffText(r)));
  const s = staffText(signedMail({ name: "A B", school: "Concord" }, { photoNo: true })); assert(/Medical: None given/.test(s) && /Don't use photos or video/.test(s));
  assertEquals(signedMail({ name: "A B", school: "Concord" }, {}).subject, "Joining form signed: A B, Concord");
});
Deno.test("staff emails: the on-the-spot fees are asked for only when the start is more than 2 weeks away", () => {
  const T = (far: boolean) => staffText(manualMail({ name: "A B" }, { start: "Mon 1 Feb", far, fees: "$205.00" }));
  assert(/Take the joining and uniform fees \(\$205\.00\) now/.test(T(true)) && !/Take the joining/.test(T(false)));
});

import { ageText, agreed, type Con, firstOne, joinOf, KINDS, recOf, sampleText, trialTitle } from "../../functions/_shared/staffmailrun.ts";
import { JF } from "../../functions/_shared/efcjoin.ts";
const T = "2027-01-02", con = (cf: Record<string, unknown>): Con => ({ id: "c", name: "Morgan Sampleton", phone: "0400 000 000", email: "m@example.com", post: "", address: "", cf, attr: {} });
const CFS = { [JF.combo]: "W,K", [JF.pkg[0]]: "1 Per Week", [JF.pkg[1]]: "Kickstarter", [JF.pkg[2]]: "Gold", [JF.rate[0]]: "35", [JF.rate[1]]: "59.00", [JF.rate[2]]: "65", [JF.weekly]: "94", [JF.dueToday]: "504", [JF.promotion]: "None", [JF.recLocation]: "Concord", [JF.params]: "m=Ruby:1 Per Week|Theo:Kickstarter&f=410.00&ls=2027-02-01" };
Deno.test("staff emails: a recommendation reads this one's students only, never an old third box", () => {
  const a = agreed(CFS, T); assertEquals(a.students.map((k) => [k.name, k.plan, k.price]), [["Ruby", "1 Per Week", "$35.00 a week"], ["Theo", "Kickstarter", "$59.00 a week"]]);
  assertEquals([a.due, a.later, a.far], ["$504.00 (fees $410.00 + first week)", "2027-02-01", true]);
  const m = recOf(con(CFS), { by: "Sam", fix: true }, T); assertEquals(m.subject, "Changed recommendation: Morgan Sampleton, Concord"); assert(/Wants to start: Mon 1 Feb 2027/.test(staffText(m)));
});
Deno.test("staff emails: a signed form asks for payment by hand only when there is no payment link", () => {
  const d = { first_name: "Morgan", last_name: "Sampleton", phone: "0400000000", email: "m@example.com", location: "Concord", count: 2, names: ["Ruby", "Theo", "", ""], dobs: ["2021-03-01", "2017-01-02", "", ""], medical: "Asthma", programs: ["Dragons"], photo_no: true };
  const link = joinOf(d, con({ ...CFS, [JF.efc]: "https://example.com/x" }), Date.parse("2027-01-01T11:24:00Z"), "", T); assertEquals(link.manual, null); assert(/signed Fri 1 Jan, 10:24pm/.test(staffText(link.signed)) && /Ruby, 5 years old, 1 Per Week/.test(staffText(link.signed)) && /Medical: Asthma/.test(staffText(link.signed)));
  const hand = joinOf(d, con({ ...CFS, [JF.manual]: "Yes", [JF.efc]: "https://example.com/x" }), 0, "", T).manual!; assert(/^Later start, set up payment/.test(hand.subject) && /uniform fees \(\$410\.00\) now/.test(staffText(hand)));
  const one = joinOf({ ...d, count: 1 }, con(CFS), 0, "", T).signed; assertEquals(one.students!.map((k) => [k.name, k.plan]), [["Ruby", ""]]); // one student on the form, two agreed: not guessed
});
Deno.test("staff emails: trials, ages, samples and switches", () => {
  assertEquals([firstOne("A - Dragons (1-month trial 2 of 8) trial"), firstOne("A (2 classes + shirt 1 of 2) trial"), firstOne("A - Dragons (6-8 years) trial")], [false, true, true]);
  assertEquals(trialTitle("Ava & Leo - Dragons (6-8 years) trial"), { kids: ["Ava", "Leo"], cls: "Dragons (6-8 years)" }); assertEquals([ageText("2017-01-03", T), ageText("2017-01-02", T), ageText("")], ["9 years old", "10 years old", ""]);
  const cat = Deno.readTextFileSync(new URL("../../functions/_shared/msgcat.ts", import.meta.url));
  for (const k of KINDS) assert(sampleText(k).includes("Subject: ") && cat.includes(`key: "staffmail:${k}"`) && cat.includes(`setting: "staffmail_${k}"`), k);
  assert(!/staffmail_\w+', *'(on|test)'/.test(Deno.readTextFileSync(new URL("../../migrations/0230_staff_emails.sql", import.meta.url)))); // goes out switched off
});

Deno.test("staff emails: a member added to a family shows what each person pays for each class, adding up to the family's total", async () => {
  const F = { [JF.combo]: "K,G,K", [JF.pkg[0]]: "Kickstarter Current Rate", [JF.pkg[1]]: "Gold Joined Rate", [JF.pkg[2]]: "Kickstarter", [JF.rate[0]]: "63", [JF.rate[1]]: "55", [JF.rate[2]]: "44.25", [JF.weekly]: "162.25", [JF.dueToday]: "300", [JF.recLocation]: "Concord", [JF.params]: "xr=1&fq=2&m=Sam Lee:Kickstarter|Ava Lee:Gold|Jo Lee:Kickstarter" };
  const kids = [{ name: "Sam Lee", since: "2023-02-03", what: "Kickstarter $48 + Black Belt Club $15" }, { name: "Ava Lee", what: "Kickstarter $48" }], m = recOf({ ...con(F), kids }, { by: "Sam" }, T), t = staffText(m);
  assert(t.includes("- Sam Lee, Current member since 3 Feb 2023, keeps their rate, Kickstarter $48.00 + Black Belt Club $15.00, $63.00 a week"), t);
  assert(t.includes("- Ava Lee, Current member, changing to Gold, Gold, $55.00 a week") && t.includes("- Jo Lee, New member, Kickstarter, $44.25 a week") && t.includes("Family total: $162.25 a week ($324.50 a fortnight)"), t);
  assert(/Black Belt Club \$15\.00/.test(staffHtml(m)) && /Family total/.test(staffHtml(m)));
  const d = { first_name: "Kim", last_name: "Lee", count: 3, names: ["Sam Lee", "Ava Lee", "Jo Lee"], dobs: [], location: "Concord" }; assert(staffText(joinOf(d, { ...con(F), kids }, 0, "", T).signed).includes("Family total: $162.25 a week"));
  const off = staffText(recOf({ ...con({ ...F, [JF.rate[0]]: "60", [JF.weekly]: "159.25" }), kids }, { by: "Sam" }, T)); assert(!off.includes("Black Belt Club") && off.includes("Kickstarter, $60.00 a week"), "a split that isn't what they'll pay isn't shown");
  assert(!staffText(recOf({ ...con({ ...F, [JF.weekly]: "150" }), kids }, { by: "Sam" }, T)).includes("Family total"), "no total that doesn't add up");
  const same = staffText(recOf(con(CFS), { by: "Sam" }, T)); assert(!/member|Family total/.test(same), "other families as before");
  const out = Deno.env.get("MAILOUT"); if (out) await Deno.writeTextFile(out, staffHtml(m));
});
