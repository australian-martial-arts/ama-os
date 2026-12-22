// 22 Dec 2026 (security review H4/upload checks): the real type of an uploaded file, from its first bytes, not from what the browser says.
// Only these image types are ever shown as images; anything else is stored as a plain download (application/octet-stream), except PDFs.
const SIGS: [string, number[]][] = [
  ["image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/gif", [0x47, 0x49, 0x46, 0x38]],
  ["application/pdf", [0x25, 0x50, 0x44, 0x46, 0x2d]],
];
export function sniffMime(bytes: Uint8Array): string {
  for (const [mime, sig] of SIGS) if (sig.every((b, i) => bytes[i] === b)) return mime;
  // WebP: "RIFF" .... "WEBP"
  if (bytes.length > 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return "application/octet-stream";
}
/** A file name safe to store and offer as a download: no paths, no control characters, at most 120 characters. */
export function safeName(name: string): string {
  const n = String(name ?? "").replace(/[\\/]/g, "_").replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "").trim().slice(0, 120);
  return n || "file";
}
