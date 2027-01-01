// 2 Jan 2027: copies the family email design (supabase/functions/_shared/cxmail.ts) into the hub's famMail_ so both look the same.
//   node scripts/hubmail.mjs          rewrites famMail_ in apps-script/Code.gs (the live hub is changed only by a deploy in the Apps Script editor)
import fs from 'node:fs'; import { stripTypeScriptTypes } from 'node:module';
const src = fs.readFileSync(new URL('../supabase/functions/_shared/cxmail.ts', import.meta.url), 'utf8'), C = new URL('../apps-script/Code.gs', import.meta.url);
const a = src.indexOf('\n', src.indexOf('// ---- design start')) + 1, b = src.indexOf('// ---- design end');
const js = stripTypeScriptTypes(src.slice(a, b), { mode: 'strip' }).replace(/^export /gm, '').replace(/[ \t]+$/gm, '').replace(/^\s*;?\n/gm, '').replace(/ {2,}(?=[,)=:;{])/g, '').replace(/^/gm, '  ').trimEnd();
const A = '// ==== famMail_ start', B = '// ==== famMail_ end';
const fn = A + ' (2 Jan 2027, Tate: designed family emails. Made by scripts/hubmail.mjs in the ama-os repo: change cxmail.ts there, not here)\nfunction famMail_(m) { // { subject, label, title, school, text, button, box }\n' + js + '\n  return famHtml({ subject: m.subject, label: m.label, title: m.title, school: m.school, blocks: fromText(m.text, m.button || "Open", m.box) });\n}\n' + B + '\n';
let t = fs.readFileSync(C, 'utf8'); const i = t.indexOf(A), at = 'function campEmailText_(rs) {';
if (i >= 0) t = t.slice(0, i) + fn + t.slice(t.indexOf(B) + B.length + 1); else { const k = t.lastIndexOf('\n', t.indexOf(at) - 2) + 1; t = t.slice(0, k) + fn + t.slice(k); }
fs.writeFileSync(C, t);
