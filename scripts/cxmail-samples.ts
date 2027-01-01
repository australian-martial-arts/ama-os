// The cancellation emails families get, with a made-up family. Nothing is sent.   deno run -A scripts/cxmail-samples.ts outdir
import { cxSample } from "../supabase/functions/_shared/cxflow.ts";
for (const k of ["link", "signed", "earlystop"]) Deno.writeTextFileSync(Deno.args[0] + "/cx-" + k + ".html", cxSample(k)!.html);
