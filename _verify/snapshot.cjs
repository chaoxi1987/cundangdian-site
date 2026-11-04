/* 交接用状态快照：只读，不写盘 */
const fs = require('fs');
const path = require('path');
const root = 'F:/AI/网站/网站项目';

const sites = JSON.parse(fs.readFileSync(path.join(root, 'sites.json'), 'utf8'));
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));
const hw = JSON.parse(fs.readFileSync(path.join(root, 'data/hardware.json'), 'utf8'));
const hh = JSON.parse(fs.readFileSync(path.join(root, 'data/handhelds.json'), 'utf8'));

const posts = fs.readdirSync(path.join(root, 'posts')).filter(f => f.endsWith('.md'));
const dist = path.join(root, 'dist');
let html = 0;
function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) html++;
  }
}
walk(dist);

const byCat = {};
sites.sites.forEach(s => { byCat[s.cat] = (byCat[s.cat] || 0) + 1; });
const out = [];
out.push('sites total: ' + sites.sites.length);
out.push('categories: ' + sites.categories.length);
sites.categories.forEach(c => {
  const n = byCat[c.id] || 0;
  out.push('  - ' + c.id + ' ' + c.name + ' ' + n + ' 站 / ' + c.subs.length + ' 组 [' + c.subs.join(' | ') + ']');
});
out.push('posts: ' + posts.length + ' -> ' + posts.join(', '));
out.push('hardware: cpu ' + hw.cpus.length + ' / gpu ' + hw.gpus.length + ' / mb ' + hw.mbs.length +
  ' / mem ' + hw.mem.length + ' / ssd ' + hw.ssd.length + ' / psu ' + hw.psu.length);
out.push('handhelds: ' + hh.handhelds.length + ' 台，有发布日期 ' +
  hh.handhelds.filter(h => h.released).length + ' 台，有 cfw ' +
  hh.handhelds.filter(h => h.cfw).length + ' 台');
out.push('domain: ' + cfg.domain + ' | icp: "' + (cfg.icp || '') + '" | live: ' + cfg.live);
out.push('dist html: ' + html);
out.push('sitemap urls: ' + (fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8').match(/<loc>/g) || []).length);
console.log(out.join('\n'));
