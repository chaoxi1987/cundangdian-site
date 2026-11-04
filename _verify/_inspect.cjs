const fs = require('fs');
const path = require('path');
const D = path.join(__dirname, '..', 'dist');
const read = (p) => fs.readFileSync(path.join(D, p), 'utf8');

console.log('== consoles.json ==');
console.log(JSON.stringify(require('../consoles.json')).slice(0, 700));

console.log('\n== tools/index 链接 ==');
const ti = read('tools/index.html');
for (const m of ti.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]{0,60}?)<\/a>/g)) {
  const txt = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (txt) console.log(' ', m[1], '::', txt.slice(0, 30));
}

console.log('\n== 首页机种格 ==');
const home = read('index.html');
const consoles = home.match(/<div class="hero__consoles"[\s\S]*?<\/div>/);
if (consoles) {
  for (const m of consoles[0].matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    console.log(' ', m[1], '::', m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24));
  }
} else console.log('未找到 hero__consoles');

console.log('\n== 分类页互相链接 ==');
const cat = read('c/retro/index.html');
const hrefs = [...cat.matchAll(/href="(\/c\/[^"#]+)"/g)].map((m) => m[1]);
console.log('指向其他分类的链接数', new Set(hrefs).size, [...new Set(hrefs)].join(' '));
console.log('指向首页', (cat.match(/href="\/"/g) || []).length);

console.log('\n== 首页分类卡 href ==');
for (const m of home.matchAll(/<section class="cat-card[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
  console.log(' ', m[1], '::', m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 20));
}
