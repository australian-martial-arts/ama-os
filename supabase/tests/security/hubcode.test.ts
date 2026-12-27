// 27 Dec 2026: the hub code copy names files as the repo does, and refuses a copy without the Toolkit's pieces
import { assertEquals } from "jsr:@std/assert@1";
import { markersMissing, scriptFiles, TK_MARKERS } from "../../functions/_shared/google.ts";

Deno.test("Apps Script files get the repo's names; others are dropped", () => {
  const f = scriptFiles([{ name: "Code", type: "SERVER_JS", source: "a" }, { name: "HubUi", type: "html", source: "b" }, { name: "appsscript", type: "JSON", source: "{}" }, { name: "Scratch", type: "SERVER_JS", source: "x" }]);
  assertEquals(f.map((x) => x.name), ["Code.gs", "HubUi.html", "appsscript.json"]);
});
Deno.test("a copy without the Toolkit's pieces is caught", () => {
  const good = [{ name: "Code.gs", content: TK_MARKERS["Code.gs"].join(" ") }, { name: "HubUi.html", content: TK_MARKERS["HubUi.html"].join(" ") }];
  assertEquals(markersMissing(good), []);
  assertEquals(markersMissing([good[0], { name: "HubUi.html", content: "bbCallsRender" }]), ["HubUi.html: hbAmaTkPick"]);
  assertEquals(markersMissing([good[0]]), ["HubUi.html"]);
});
