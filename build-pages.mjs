// Build a static copy of the store for GitHub Pages into ./_site
// Products come from the SQLite seed (db.js); the /api calls are served by pages-shim.js in the browser.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { db } from './db.js';
import { productSvg } from './svg.js';

const OUT = '_site';
rmSync(OUT, { recursive: true, force: true });
cpSync('public', OUT, { recursive: true });

const products = db.prepare('SELECT * FROM products WHERE active=1 ORDER BY id').all();
writeFileSync(`${OUT}/products.json`, JSON.stringify(products));
mkdirSync(`${OUT}/img`, { recursive: true });
for (const p of products) {
  writeFileSync(`${OUT}/img/${p.id}.svg`, productSvg(p));
  writeFileSync(`${OUT}/img/${p.id}-back.svg`, productSvg(p, true));
}
cpSync('pages-shim.js', `${OUT}/pages-shim.js`);

for (const f of readdirSync(OUT)) {
  if (!/\.(html|js|css)$/.test(f) || f === 'pages-shim.js') continue;
  let s = readFileSync(`${OUT}/${f}`, 'utf8')
    .replace(/\.svg\?v=back/g, '-back.svg')
    .replace(/(["'(])\/(?!\/|api\b)(?=[\w.-]|["'])/g, '$1./');
  if (f.endsWith('.html')) s = s.replace('<script', '<script src="./pages-shim.js"></script>\n<script');
  writeFileSync(`${OUT}/${f}`, s);
}
writeFileSync(`${OUT}/.nojekyll`, '');
console.log(`Built ${OUT} with ${products.length} products`);
