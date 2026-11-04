/* 只读：校验 sitemap / rss / search-index / viewport / 字体加载策略 */
const fs = require('fs');
const D = 'F:/AI/网站/网站项目/dist/';

for (const f of ['sitemap.xml', 'rss.xml']) {
  const t = fs.readFileSync(D + f, 'utf8');
  const locs = [...t.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const links = [...t.matchAll(/<link>([^<]+)<\/link>/g)].map((m) => m[1]);
  console.log(f, '| bytes', t.length, '| locs', locs.length, '| links', links.length, '| xml decl', t.startsWith('<?xml'));
  console.log('   first:', locs[0] || links[0] || '');
}

const idx = JSON.parse(fs.readFileSync(D + 'search-index.json', 'utf8'));
console.log('search-index | entries', Array.isArray(idx) ? idx.length : Object.keys(idx).length);

const home = fs.readFileSync(D + 'index.html', 'utf8');
console.log('viewport |', (home.match(/<meta name="viewport"[^>]*>/) || ['(none)'])[0]);

const ff = fs.readFileSync(D + 'assets/css/font-face.css', 'utf8');
console.log('font-display swap |', /font-display:\s*swap/.test(ff), '| block |', /font-display:\s*block/.test(ff));

const robots = fs.readFileSync(D + 'robots.txt', 'utf8').trim();
console.log('robots.txt |', robots.replace(/\s+/g, ' ').slice(0, 120));
