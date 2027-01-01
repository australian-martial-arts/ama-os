// The cancellation and hold emails families get, with a made-up family. Nothing is sent.   deno run -A scripts/cxmail-samples.ts outdir
import { cxSample } from "../supabase/functions/_shared/cxflow.ts";
import { EVENT_SAMPLES, eventSample } from "../supabase/functions/_shared/eventmail.ts";
import { holdSample } from "../supabase/functions/_shared/holdflow.ts";
for (const k of ["link", "signed", "earlystop"]) Deno.writeTextFileSync(Deno.args[0] + "/cx-" + k + ".html", cxSample(k)!.html);
for (const k of ["link", "remind", "signed"]) holdSample(k).forEach((x, i) => Deno.writeTextFileSync(Deno.args[0] + "/hold-" + k + (i ? "-ext" : "") + ".html", x.html));
for (const k of EVENT_SAMPLES) Deno.writeTextFileSync(Deno.args[0] + "/ev-" + k.split(":")[1] + ".html", (await eventSample(k))!.html);
