const d = require('../sites.json');
const S = d.sites;
console.log('cat'.padEnd(10), 'sites', 'subs', 'introLen', 'home', 'pin');
for (const c of d.categories) {
  const list = S.filter((s) => s.cat === c.id);
  console.log(
    c.id.padEnd(10),
    String(list.length).padStart(4),
    String(c.subs.length).padStart(4),
    String(c.intro.length).padStart(7),
    String(list.filter((s) => s.home).length).padStart(4),
    String(list.filter((s) => s.pin).length).padStart(3)
  );
}
const one = [];
for (const c of d.categories) {
  for (const su of c.subs) {
    const n = S.filter((s) => s.cat === c.id && s.sub === su).length;
    if (n === 1) one.push(c.name + ' / ' + su);
  }
}
console.log('\n只有 1 个站点的子分组:', one.length);
console.log(one.join('\n'));
const sizes = {};
for (const c of d.categories)
  for (const su of c.subs) {
    const n = S.filter((s) => s.cat === c.id && s.sub === su).length;
    sizes[n] = (sizes[n] || 0) + 1;
  }
console.log('\n子分组规模分布(站点数×分组数):', JSON.stringify(sizes));
