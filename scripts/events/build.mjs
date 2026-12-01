// Builds the public AMA events calendar as ready-made pages, so it opens instantly and Google can read every event.
// Reads the live calendar from the hub (public 'evpub', no keys), downloads AMA's own photos once, then writes:
//   <OUT>/index.html, <OUT>/<event-slug>/index.html, <OUT>/data.json, <OUT>/sitemap.xml
// Run by .github/workflows/events-publish.yml. Local test: DATA=file.json node scripts/events/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const HUB = 'https://script.google.com/macros/s/AKfycby0ZH6268IMypMEv7gjQFRdBxZ0L1jxe7LB780wEya8XRjiOAKf4pbO6MOFOrJVO35J/exec';
const ORIGIN = 'https://ama-os.train-ama.com';
const OUT = process.env.OUT || 'site/events-new';
const ROOT = process.env.ROOT || '/events-new/';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const SM = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

async function getData() {
  if (process.env.DATA) return JSON.parse(fs.readFileSync(process.env.DATA, 'utf8'));
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(HUB, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ kind: 'evpub' }), redirect: 'follow' });
      const j = await r.json(); if (j && j.ok && Array.isArray(j.events) && j.events.length) return j;
    } catch (e) { console.log('hub read failed, retrying', String(e)); }
    await new Promise(r => setTimeout(r, 5000));
  }
  throw new Error('Could not read the events calendar from the hub');
}

async function photos(P) {
  const dir = path.join(OUT, 'img'); fs.mkdirSync(dir, { recursive: true });
  let sharp = null; try { sharp = (await import('sharp')).default; } catch (e) { }
  for (const [name, rel] of Object.entries(P.files)) {
    const big = path.join(dir, name + '-1600.webp'), small = path.join(dir, name + '-720.webp');
    if (fs.existsSync(big) && fs.existsSync(small)) continue;
    if (!sharp) { console.log('sharp missing, skipping photo', name); continue; }
    try {
      const src = P.drive && P.drive[name] ? 'https://drive.usercontent.google.com/download?export=download&confirm=t&id=' + P.drive[name] : P.base + rel;
      const r = await fetch(src, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', Accept: 'image/avif,image/webp,image/*,*/*;q=0.8', Referer: 'https://www.australianmartialarts.com.au/' } });
      const ct = r.headers.get('content-type') || ''; if (!r.ok || !/^image\//.test(ct)) throw new Error('HTTP ' + r.status + ' ' + ct + ' ' + (r.headers.get('server') || ''));
      const buf = Buffer.from(await r.arrayBuffer());
      await sharp(buf).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 72 }).toFile(big);
      await sharp(buf).rotate().resize({ width: 720, withoutEnlargement: true }).webp({ quality: 68 }).toFile(small);
      console.log('photo', name);
    } catch (e) { console.log('photo failed', name, String(e)); }
  }
  const ok = n => fs.existsSync(path.join(dir, n + '-720.webp'));
  return ok;
}

function slugify(s) { return String(s).toLowerCase().replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); }

function sydneyToday() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }

const D = await getData();
const P = JSON.parse(fs.readFileSync(path.join(HERE, 'photos.json'), 'utf8'));
fs.mkdirSync(OUT, { recursive: true });
const have = await photos(P);
const LOGO = 'https://www.australianmartialarts.com.au/wp-content/uploads/2019/12/logo1-273x300.png'; // 1 Dec 2026: placeholder when an event has no photo
const pic = n => ROOT + 'img/' + n + '-720.webp', picBig = n => ROOT + 'img/' + n + '-1600.webp';
const home = have(P.home) ? P.home : Object.keys(P.files).find(have);
D.homePhoto = home ? pic(home) : ''; D.homePhotoBig = home ? picBig(home) : '';

// stable, readable addresses: /events/summer-holiday-camp-marrickville-jan-2027/
const used = {}, perKind = {};
D.events.forEach(e => {
  const m = SM[Number(e.start.slice(5, 7)) - 1], y = e.start.slice(0, 4);
  let s = slugify(e.title.replace(/:\s*closed$/i, '-closed')) + (e.schools.length === 1 && !slugify(e.title).includes(slugify(e.schools[0])) ? '-' + slugify(e.schools[0]) : '') + '-' + m + '-' + y;
  if (used[s]) s += '-' + e.id.toLowerCase(); used[s] = 1;
  e.slug = e.kind === 'closure' ? '' : s;
  const list = (P.kinds[e.kind] || P.kinds.default).filter(have), i = perKind[e.kind] = (perKind[e.kind] || 0) + 1;
  const n = list.length ? list[(i - 1) % list.length] : home;
  // 1 Dec 2026 (Mark): only a photo Laurie or Mark sets on the event in the hub is shown; otherwise the AMA logo is the placeholder.
  void n;
  e.photo = /^(https:\/\/|\/)/.test(e.img || '') ? e.img : LOGO;
  e.photoBig = e.photo;
  if (e.kind === 'closure') { e.photo = ''; e.photoBig = ''; }
});

const tpl = fs.readFileSync(path.join(HERE, 'template.html'), 'utf8');
const data = JSON.stringify(D).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
const page = tpl.replace('__DATA__', () => data).replace(/__ROOT__/g, ROOT);
const today = sydneyToday();

function render(p) {
  const dom = new JSDOM(page, { url: ORIGIN + p, runScripts: 'dangerously', pretendToBeVisual: false,
    beforeParse(w) { w.__SSR = true; w.__TODAY = today; w.fetch = () => new Promise(() => { }); w.scrollTo = () => { }; } });
  const html = dom.serialize(); dom.window.close();
  if (!/id="app"><[a-z]/.test(html)) throw new Error('Nothing rendered for ' + p);
  return html;
}

// pages from the last build that are no longer on the calendar are removed (only ones this script made)
const mf = path.join(OUT, '.pages.json'), before = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : [];
const slugs = D.events.filter(e => e.slug).map(e => e.slug);
before.filter(s => !slugs.includes(s)).forEach(s => { try { fs.rmSync(path.join(OUT, s), { recursive: true, force: true }); console.log('removed', s); } catch (e) { } });

fs.writeFileSync(path.join(OUT, 'index.html'), render(ROOT));
for (const s of slugs) { fs.mkdirSync(path.join(OUT, s), { recursive: true }); fs.writeFileSync(path.join(OUT, s, 'index.html'), render(ROOT + s + '/')); }
fs.writeFileSync(path.join(OUT, '.pages.json'), JSON.stringify(slugs, null, 1));
fs.writeFileSync(path.join(OUT, 'data.json'), JSON.stringify(D));
const sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', '<url><loc>' + ORIGIN + ROOT + '</loc><changefreq>daily</changefreq><priority>0.8</priority></url>']
  .concat(D.events.filter(e => e.slug && (e.end || e.start) >= today).map(e => '<url><loc>' + ORIGIN + ROOT + e.slug + '/</loc><changefreq>weekly</changefreq></url>')).concat(['</urlset>']);
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), D.live ? sm.join('\n') + '\n' : '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n');
console.log('built', slugs.length + 1, 'pages into', OUT, 'live:', !!D.live);
