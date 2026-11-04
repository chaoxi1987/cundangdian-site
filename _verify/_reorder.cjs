const fs = require('fs');
const p = 'F:/AI/网站/网站项目/sites.json';
const sd = JSON.parse(fs.readFileSync(p, 'utf8'));

const cats = sd.categories.slice().sort((a, b) => a.order - b.order);
const out = [];
cats.forEach(c => {
  const list = sd.sites.filter(s => s.cat === c.id);
  const subs = c.subs || [];
  const grouped = [];
  subs.forEach(k => {
    list.filter(s => s.sub === k)
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .forEach(s => grouped.push(s));
  });
  list.filter(s => subs.indexOf(s.sub) < 0)
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .forEach(s => grouped.push(s));
  grouped.forEach((s, i) => { s.order = i + 1; out.push(s); });
});

sd.sites = out;
fs.writeFileSync(p, JSON.stringify(sd, null, 2) + '\n', 'utf8');

// verify contiguity
const notContig = [];
sd.categories.forEach(c => {
  const list = sd.sites.filter(s => s.cat === c.id);
  const seq = [];
  list.forEach(s => { const k = s.sub || '?'; if (seq[seq.length - 1] !== k) seq.push(k); });
  const want = (c.subs || []).filter(k => list.some(s => s.sub === k));
  if (JSON.stringify(seq) !== JSON.stringify(want)) notContig.push(c.id);
});
console.log('categories', sd.categories.length, 'sites', sd.sites.length, 'notContiguous', notContig.join(',') || 'none');
cats.forEach(c => console.log(' ', c.id, c.order, sd.sites.filter(s => s.cat === c.id).length));
