const d = require('../sites.json');
const S = d.sites;
const dom = (u) => {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
};
const by = {};
for (const s of S) (by[dom(s.url)] = by[dom(s.url)] || []).push(s);
for (const [k, v] of Object.entries(by)) {
  if (v.length > 1) {
    console.log('\n' + k + ' ×' + v.length);
    for (const s of v) console.log('   ', s.cat.padEnd(9), s.sub.padEnd(7), s.name.padEnd(14), s.url);
  }
}
console.log('\n任天堂相关:');
for (const s of S.filter((s) => /nintendo|任天堂/i.test(s.name + s.url))) console.log('   ', s.cat, s.sub, s.name, s.url);
