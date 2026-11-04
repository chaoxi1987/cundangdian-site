/* 一次性审核脚本：读取 dist 产物做结构与一致性检查，不写任何文件 */
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist');
const read = (p) => fs.readFileSync(p, 'utf8');
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};

const files = walk(DIST);
const htmls = files.filter((f) => f.endsWith('.html'));
console.log('== 文件 ==');
console.log('html', htmls.length);

const rel = (f) => path.relative(DIST, f).replace(/\\/g, '/');

const pick = (h, re) => [...h.matchAll(re)].map((m) => m[1]);

console.log('\n== 首页 head ==');
const home = read(path.join(DIST, 'index.html'));
console.log('title:', pick(home, /<title>([\s\S]*?)<\/title>/g)[0]);
console.log('desc :', pick(home, /<meta name="description" content="([\s\S]*?)">/g)[0]);
console.log('canon:', pick(home, /<link rel="canonical" href="([^"]+)">/g)[0]);
console.log('og:image:', pick(home, /<meta property="og:image" content="([^"]+)">/g)[0]);
console.log('ld+json:', (home.match(/application\/ld\+json/g) || []).length);
console.log('h1:', pick(home, /<h1[^>]*>([\s\S]*?)<\/h1>/g).map((s) => s.replace(/<[^>]+>/g, '')).join(' | '));
console.log('h2 数:', (home.match(/<h2/g) || []).length, ' h3 数:', (home.match(/<h3/g) || []).length);

console.log('\n== 各页 canonical / 描述 ==');
for (const f of htmls) {
  const h = read(f);
  const canon = pick(h, /<link rel="canonical" href="([^"]+)">/g)[0] || '-';
  const desc = pick(h, /<meta name="description" content="([\s\S]*?)">/g)[0] || '-';
  const robots = pick(h, /<meta name="robots" content="([^"]+)">/g)[0] || '-';
  console.log(rel(f).padEnd(38), '| canon', canon.replace('https://example.com', '∅'), '| desc', desc.length, '| robots', robots);
}

console.log('\n== 内部链接检查 ==');
const missing = new Map();
for (const f of htmls) {
  const h = read(f);
  for (const m of h.matchAll(/href="(\/[^"#?]*)/g)) {
    const u = m[1];
    if (u.startsWith('//')) continue;
    let target = path.join(DIST, u);
    let ok = fs.existsSync(target) && fs.statSync(target).isFile() || fs.existsSync(path.join(target, 'index.html'));
    if (!ok) {
      if (!missing.has(u)) missing.set(u, new Set());
      missing.get(u).add(rel(f));
    }
  }
}
console.log('失效内部链接', missing.size);
for (const [u, from] of missing) console.log('  ', u, '←', [...from].slice(0, 3).join(','));

console.log('\n== 站点卡片外链属性 ==');
const catPage = read(path.join(DIST, 'c', 'retro', 'index.html'));
const card = (catPage.match(/<a class="site-card[\s\S]*?<\/a>/g) || [])[0] || '';
console.log(card.replace(/\s+/g, ' ').slice(0, 420));
console.log('rel=nofollow 卡片数:', (catPage.match(/site-card[^>]*rel="nofollow/g) || []).length);
console.log('target=_blank 卡片数:', (catPage.match(/site-card[^>]*target="_blank/g) || []).length);
