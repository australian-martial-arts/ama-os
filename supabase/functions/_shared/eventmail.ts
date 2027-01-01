// 2 Jan 2027 (Tate): made-up samples of the event and offer emails families get, for the Messages screen and "Email me a sample". Nothing is sent here.
import { famHtml, type FamMail, fromText } from "./cxmail.ts";
/** The hub's "finish your order" email (Code.gs spkFinishEmail_), word for word. */
export function offerText(c: { name: string; endText: string; checkout: string }, first: string) {
  return "Hi " + first + ",\n\nYou started claiming our " + c.name + " offer but didn't finish. Your spot is still here until " + c.endText + ": 1 month of classes, your own uniform and first belt for $195 (valued at $350). Start any time in the next 12 months.\n\nComplete your order: https://train.australianmartialarts.com.au/" + c.checkout + "\n\nSee you on the mat,\nThe AMA Team";
}
export const offerMail = (c: { name: string }, text: string): FamMail => ({ subject: "Your $195 " + c.name + " offer is still waiting", label: c.name + " offer", title: "Your spot is still here", school: "", blocks: fromText(text, "Complete your order") });
export const EVENT_SAMPLES = ["pno:email", "hub:campemail", "hub:offeremail"];
export async function eventSample(key: string): Promise<{ m: FamMail; text: string; html: string } | null> {
  let m: FamMail, text: string;
  if (key === "pno:email") { const P = await import("./pno.ts"), n = { title: "Valentine's Parents' Night Out", label: "Saturday 13 February", day_word: "13th", start_lbl: "5:00pm", end_lbl: "8:00pm", price: 60, theme: "martial arts games, Valentine's challenges and heart craft, and a pizza dinner", dress: "Red and pink outfits welcome.", page_url: "https://ama-os.australianmartialarts.com.au/pno/valentines-2027.html" } as never;
    const e = P.emailText(n, [{ child: "Ruby Sampleton", age: 7, parent_first: "Morgan", booking_id: "PX1234EXAMPLE", price: 60 }]); text = e.text; m = P.emailMail(n, e); }
  else if (key === "hub:campemail") { const C = await import("./camp.ts"), e = C.emailText([{ "Booking ID": "HC1234EXAMPLE", "Parent first": "Morgan", Child: "Ruby Sampleton", Member: "No", Days: "2027-01-11, 2027-01-15", Total: 160 }]); text = e.text; m = C.emailMail(e); }
  else if (key === "hub:offeremail") { const c = { name: "New Year", endText: "10 January", checkout: "new-year-checkout" }; text = offerText(c, "Morgan"); m = offerMail(c, text); }
  else return null;
  return { m, text, html: famHtml(m) };
}
