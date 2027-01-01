// Images des exercices (banque gratuite RepDB, repdb.co) : téléchargées et réduites pendant le build, dans public/exos/.
// Leur licence interdit de les redistribuer : elles ne sont JAMAIS dans le dépôt (.gitignore), seulement dans le site.
//
// Si RepDB ne répond pas : on reprend l'image déjà en ligne sur le site. Si elle manque aussi, l'app affiche
// l'initiale de l'exercice. Dans tous les cas, le build continue.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const out = join(root, 'public/exos');
const cache = join(root, 'node_modules/.cache/exos'); // gardé par Vercel d'une mise en ligne à l'autre
const SOURCE = 'https://raw.githubusercontent.com/sergei-argutin/exercise-dataset/main/images/flat';
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const SIZE = 192;

// Cinquième colonne du catalogue
const rows = readFileSync(join(root, 'src/sport/gym/catalog.data.ts'), 'utf8');
const names = [...new Set([...rows.matchAll(/^ {2}\['[^']*', '(?:[^'\\]|\\.)*', '[a-z_]*', '[a-z_ ]*', '([a-z0-9-]+)'/gm)].map(m => m[1]))];

const isWebp = b => b.length > 200 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP';
async function get(url) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (!r.ok) return null;
      const b = Buffer.from(await r.arrayBuffer());
      return isWebp(b) ? b : null;
    } catch { /* on réessaie une fois */ }
  }
  return null;
}

let sharp = null;
try { sharp = (await import('sharp')).default; } catch { console.warn('Images des exercices : outil de réduction absent.'); }
mkdirSync(out, { recursive: true });
mkdirSync(cache, { recursive: true });
for (const f of readdirSync(out)) if (!names.includes(f.replace(/\.webp$/, ''))) rmSync(join(out, f));

const count = { cache: 0, repdb: 0, site: 0, absente: 0 };
async function one(name) {
  const file = join(out, `${name}.webp`), kept = join(cache, `${name}-${SIZE}.webp`);
  if (existsSync(kept)) { writeFileSync(file, readFileSync(kept)); count.cache++; return; }
  const original = sharp && await get(`${SOURCE}/${name}.webp`);
  if (original) {
    try {
      const small = await sharp(original).resize(SIZE, SIZE, { fit: 'cover' }).webp({ quality: 78, effort: 6 }).toBuffer();
      writeFileSync(file, small); writeFileSync(kept, small); count.repdb++; return;
    } catch { /* image abîmée : on essaie le site */ }
  }
  const online = site && await get(`https://${site}/exos/${name}.webp`);
  if (online) { writeFileSync(file, online); count.site++; return; }
  if (!existsSync(file)) count.absente++;
}
const queue = [...names];
await Promise.all(Array.from({ length: 16 }, async () => { for (let n = queue.pop(); n; n = queue.pop()) await one(n).catch(() => { count.absente++; }); }));
console.log(`Images des exercices : ${names.length} (${Object.entries(count).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ')})`);
