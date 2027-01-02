// 3 Jan 2027 (Tate: "make pdf pretty"): the signed joining form as a designed PDF in AMA's family look (the emails' colours, cxmail.ts). Says
// exactly what the plain one says; if it can't be drawn, the plain one (signpdf.ts) is saved instead, so a family always has their copy.
import { PDFDocument, type PDFFont, rgb, StandardFonts } from "npm:pdf-lib@1.17.1";
import { LOGO } from "./pdflogo.ts";
import type { Agreed } from "./efcjoin.ts";

const safe = (t: unknown) => String(t ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/·/g, "-").replace(/\r/g, "").replace(/\t/g, " ").replace(/[^\x20-\x7E\u00A0-\u00FF\n]/g, "");
const hex = (h: string) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4), 16) / 255);
const INK = hex("0E0E0E"), GREEN = hex("0B6A35"), GOLD = hex("FFD200"), GREY = hex("5A5A5A"), SOFT = hex("F3F2EE"), LINE = hex("DDDAD1"), WHITE = rgb(1, 1, 1);
const PW = 595, PH = 842, M = 44, W = PW - 2 * M, FOOT = 52;

export type JoinPdf = { version: string; school: string; details: [string, string][]; training: [string, string][]; agreed: Agreed | null; terms: string[]; agree: string; sig: string; name: string; signed: string };
export async function joinPdf(o: JoinPdf): Promise<Uint8Array> {
  const doc = await PDFDocument.create(), R = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold), logo = await doc.embedPng(LOGO);
  doc.setTitle("AMA membership joining form"); doc.setAuthor("Australian Martial Arts Academy"); doc.setLanguage("en-AU");
  let page = doc.addPage([PW, PH]), y = PH;
  const wrap = (t: string, f: PDFFont, size: number, width: number) => { const out: string[] = [];
    for (const para of safe(t).split("\n")) { let line = "";
      for (let w of para.split(/\s+/)) {
        while (f.widthOfTextAtSize(w, size) > width) { let n = w.length - 1; while (n > 1 && f.widthOfTextAtSize(w.slice(0, n), size) > width) n--; if (line) { out.push(line); line = ""; } out.push(w.slice(0, n)); w = w.slice(n); } // one very long word
        const tr = line ? line + " " + w : w; if (line && f.widthOfTextAtSize(tr, size) > width) { out.push(line); line = w; } else line = tr; }
      out.push(line); }
    return out; };
  const fresh = () => { page = doc.addPage([PW, PH]); page.drawRectangle({ x: 0, y: PH - 8, width: PW, height: 8, color: GREEN }); y = PH - 40; };
  const need = (h: number) => { if (y - h < FOOT) fresh(); };
  const at = (t: string, x: number, top: number, size: number, f = R, color = INK) => page.drawText(safe(t), { x, y: top - size, size, font: f, color });
  const right = (t: string, x: number, top: number, size: number, f = R, color = INK) => at(t, x - f.widthOfTextAtSize(safe(t), size), top, size, f, color);
  const head = (t: string, keep = 60) => { need(keep + 34); y -= 24; page.drawRectangle({ x: M, y: y - 15, width: 4, height: 16, color: GOLD }); at(t, M + 12, y, 14, B); y -= 26; };
  const para = (t: string, size: number, f = R, color = INK, lead = size * 1.45) => { for (const l of wrap(t, f, size, W)) { need(lead); at(l, M, y, size, f, color); y -= lead; } };

  // header: black with the logo, then the green title band
  page.drawRectangle({ x: 0, y: PH - 78, width: PW, height: 78, color: INK }); page.drawImage(logo, { x: M, y: PH - 68, width: 53, height: 58 });
  at("Australian Martial Arts Academy", M + 68, PH - 24, 14, B, WHITE); at(o.school ? "AMA " + o.school : "", M + 68, PH - 45, 11, R, GOLD);
  page.drawRectangle({ x: 0, y: PH - 158, width: PW, height: 80, color: GREEN }); at("Membership joining form", M, PH - 94, 24, B, WHITE); at("Signed by " + o.name + ", " + o.signed, M, PH - 127, 10.5, R, WHITE);
  y = PH - 164;

  // label over value, two to a row
  const pairs = (L: [string, string][]) => { const rows = L.filter((x) => safe(x[1]).trim()), cw = (W - 24) / 2, wide = (v: string) => wrap(v, R, 11, cw).length > 3;
    for (let i = 0; i < rows.length;) { const full = wide(rows[i][1]), two = !full && i + 1 < rows.length && !wide(rows[i + 1][1]) ? [rows[i], rows[i + 1]] : [rows[i]], w = full ? W : cw, ls = two.map((x) => wrap(x[1], R, 11, w));
      need(Math.min(3, Math.max(...ls.map((l) => l.length))) * 15 + 28); two.forEach((x, n) => at(x[0], M + n * (cw + 24), y, 9, R, GREY));
      y -= 13; if (full) for (const l of ls[0]) { need(15); at(l, M, y, 11); y -= 15; } else { ls.forEach((l, n) => l.forEach((z, k) => at(z, M + n * (cw + 24), y - k * 15, 11))); y -= Math.max(...ls.map((l) => l.length)) * 15; }
      y -= 10; i += two.length; } };

  const a = o.agreed;
  if (a && (a.members.length || a.pays.length)) {
    head("What you agreed to", 130);
    for (const m of a.members) { const nl = wrap(m.name, B, 12, W - 170).slice(0, 2), sub = m.tier + (m.now ? " - current member" : ""), h = nl.length * 16 + 26; need(h);
      nl.forEach((l, i) => at(l, M, y - 4 - i * 16, 12, B)); at(sub, M, y - 6 - nl.length * 16, 10, R, GREY); if (m.price) right(m.price, M + W, y - 4, 12, B);
      y -= h; page.drawLine({ start: { x: M, y }, end: { x: M + W, y }, thickness: 0.7, color: LINE }); }
    if (a.total) { need(30); at("Family total", M, y - 8, 12, B); right(a.total, M + W, y - 8, 12, B, GREEN); y -= 28; }
    if (a.pays.length) { const n = a.pays.length, gap = 10, w = (W - gap * (n - 1)) / n, box = a.pays.map(([k, v, what]) => ({ k: wrap(k, R, 9.5, w - 24), v, what: wrap(what, R, 9, w - 24).filter(Boolean).slice(0, 5) })), kh = Math.max(...box.map((b) => b.k.length)) * 13, h = 12 + kh + 30 + Math.max(...box.map((b) => b.what.length)) * 12 + 12;
      y -= 12; need(h); box.forEach((b, i) => { const x = M + i * (w + gap), last = i === n - 1; page.drawRectangle({ x, y: y - h, width: w, height: h, color: last ? GREEN : SOFT }); const c = last ? WHITE : INK, g = last ? WHITE : GREY;
        b.k.forEach((l, j) => at(l, x + 12, y - 12 - j * 13, 9.5, R, g)); at(b.v, x + 12, y - 12 - kh - 3, 20, B, last ? GOLD : c); b.what.forEach((l, j) => at(l, x + 12, y - 12 - kh - 32 - j * 12, 9, R, g)); }); y -= h; }
    if (a.free) { y -= 10; para("Your first week is free.", 11, B, GREEN); }
  }
  head("Your details"); pairs(o.details);
  head("Training"); pairs(o.training);

  head("Membership terms", 80);
  o.terms.forEach((t) => { const k = t.indexOf(". "), title = k > 0 && k < 60 ? t.slice(0, k) : "", body = title ? t.slice(k + 2) : t;
    need(title ? 44 : 28); if (title) para(title, 10.5, B, INK, 15); para(body, 9.5, R, hex("2B2B2B"), 13.5); y -= 7; });
  y -= 2; at("Membership terms version " + o.version, M, y, 8.5, R, GREY); y -= 12;

  // agreement and signature, never split across pages
  const al = wrap(o.agree, R, 10.5, W - 32), h = 20 + al.length * 15 + 8 + 76 + 18; need(h + 16); y -= 14;
  page.drawRectangle({ x: M, y: y - h, width: W, height: h, color: SOFT }); page.drawRectangle({ x: M, y: y - h, width: 4, height: h, color: GREEN });
  let z = y - 18; for (const l of al) { at(l, M + 18, z, 10.5); z -= 15; } z -= 8;
  page.drawRectangle({ x: M + 18, y: z - 76, width: 264, height: 76, color: WHITE, borderColor: LINE, borderWidth: 0.8 });
  try { const png = await doc.embedPng(o.sig), sc = Math.min(64 / png.height, 244 / png.width); page.drawImage(png, { x: M + 28, y: z - 70, width: png.width * sc, height: png.height * sc }); } catch (_) { /* no picture of it: the name and time still stand */ }
  const sx = M + 300, sw = W - 318; at("Signed by", sx, z - 6, 9, R, GREY); const nl = wrap(o.name, B, 12, sw).slice(0, 2); nl.forEach((l, i) => at(l, sx, z - 19 - i * 15, 12, B)); at("Date and time", sx, z - 26 - nl.length * 15, 9, R, GREY); at(o.signed, sx, z - 39 - nl.length * 15, 11);
  y -= h;

  const P = doc.getPages(); P.forEach((p, i) => { p.drawLine({ start: { x: M, y: 38 }, end: { x: PW - M, y: 38 }, thickness: 0.7, color: LINE }); p.drawText("australianmartialarts.com.au   02 9569 1943", { x: M, y: 22, size: 8.5, font: R, color: GREY }); const n = "Page " + (i + 1) + " of " + P.length; p.drawText(n, { x: PW - M - R.widthOfTextAtSize(n, 8.5), y: 22, size: 8.5, font: R, color: GREY }); });
  return await doc.save();
}
