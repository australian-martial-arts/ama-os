// 11 Dec 2026: the signed agreement PDF (hub holdPdf_ / cxPdf_), made in AMA OS with pdf-lib.
import { PDFDocument, rgb, StandardFonts } from "npm:pdf-lib@1.17.1";

const safe = (t: unknown) => String(t ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/·/g, "-")
  .replace(/[^\x20-\x7E -ÿ\n]/g, "");

export async function agreementPdf(o: { title: string; sub: string; rows: [string, string][]; terms: string; agree: string; sig: string; name: string; signed: string }) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([595, 842]); const M = 48, W = 595 - 2 * M; let y = 842 - M;
  const wrap = (t: string, f: typeof font, size: number, width: number) => {
    const out: string[] = [];
    for (const para of safe(t).split("\n")) { let line = ""; for (const w of para.split(/\s+/)) { const tr = line ? line + " " + w : w; if (f.widthOfTextAtSize(tr, size) > width && line) { out.push(line); line = w; } else line = tr; } out.push(line); }
    return out;
  };
  const need = (h: number) => { if (y - h < M) { page = doc.addPage([595, 842]); y = 842 - M; } };
  const text = (t: string, size: number, f = font, color = rgb(0.07, 0.07, 0.07), x = M, width = W) => { for (const l of wrap(t, f, size, width)) { need(size + 4); page.drawText(l, { x, y: y - size, size, font: f, color }); y -= size + 4; } };
  text(o.title, 18, bold); y -= 2; text(o.sub, 10, font, rgb(0.33, 0.33, 0.33)); y -= 10;
  for (const [k, v] of o.rows) {
    if (!v) continue;
    const kl = wrap(k, font, 10.5, W * 0.32), vl = wrap(v, font, 10.5, W * 0.64), h = Math.max(kl.length, vl.length) * 14.5 + 8; need(h);
    kl.forEach((l, i) => page.drawText(l, { x: M + 4, y: y - 14 - i * 14.5, size: 10.5, font, color: rgb(0.33, 0.33, 0.33) }));
    vl.forEach((l, i) => page.drawText(l, { x: M + W * 0.34, y: y - 14 - i * 14.5, size: 10.5, font, color: rgb(0.07, 0.07, 0.07) }));
    y -= h; page.drawLine({ start: { x: M, y }, end: { x: M + W, y }, thickness: 0.5, color: rgb(0.85, 0.85, 0.85) });
  }
  y -= 14;
  const tl = wrap(o.terms, font, 9.5, W - 24), th = tl.length * 13 + 30; need(th);
  page.drawRectangle({ x: M, y: y - th, width: W, height: th, borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 0.8 });
  page.drawText("Terms", { x: M + 12, y: y - 18, size: 10, font: bold }); tl.forEach((l, i) => page.drawText(l, { x: M + 12, y: y - 33 - i * 13, size: 9.5, font, color: rgb(0.2, 0.2, 0.2) }));
  y -= th + 16; text(o.agree, 10.5); y -= 8;
  need(140);
  try { const png = await doc.embedPng(o.sig); const sc = Math.min(90 / png.height, 260 / png.width); page.drawImage(png, { x: M, y: y - png.height * sc, width: png.width * sc, height: png.height * sc }); y -= png.height * sc + 4; } catch (_) { y -= 20; }
  page.drawLine({ start: { x: M, y }, end: { x: M + 260, y }, thickness: 0.8, color: rgb(0.2, 0.2, 0.2) }); y -= 4;
  text(o.name, 10.5); text("Signed " + o.signed, 9, font, rgb(0.4, 0.4, 0.4));
  return await doc.save();
}
