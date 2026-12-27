// 27 Dec 2026: staff alerts read as phone alerts (alerttidy.ts)
import { assertEquals } from "jsr:@std/assert@1";
import { tidyAlert } from "../../functions/_shared/alerttidy.ts";
Deno.test("enquiry alert: no AMA label, spaced number, link on the tap", () => {
  const r = tidyAlert("New enquiry waiting for a reply", "AMA: new enquiry with no reply from a person yet: Sam (Website or link), waiting 2 hrs. +61400111222. Please call or text now. List: https://ama-os.train-ama.com/#/followup", "/");
  assertEquals(r, { title: "New enquiry waiting for a reply", body: "New enquiry with no reply from a person yet: Sam (Website or link), waiting 2 hrs. 0400 111 222. Please call or text now.", url: "/#/followup" });
});
Deno.test("title repeated in the text is dropped; a hub link opens the AMA OS screen it is about", () => {
  const r = tidyAlert("close the sale", "AMA close the sale: 1 family to call today. Record each call on the hub: https://train.australianmartialarts.com.au/admin#close");
  assertEquals(r, { title: "Close the sale", body: "1 family to call today.", url: "/#/close" });
});
Deno.test("hub link kept for the tap when no AMA OS screen matches", () => {
  const r = tidyAlert("Stock count", "AMA: stock count is due. Open: https://train.australianmartialarts.com.au/admin#stock", "/");
  assertEquals(r, { title: "Stock count", body: "Stock count is due.", url: "https://train.australianmartialarts.com.au/admin#stock" });
});
Deno.test("shift reminder gets a real title", () => {
  assertEquals(tidyAlert("Hi Tate, reminder", "Hi Tate, reminder: your 8am shift at AMA Marrickville starts in 30 minutes.").title, "8am shift at Marrickville in 30 minutes");
});
