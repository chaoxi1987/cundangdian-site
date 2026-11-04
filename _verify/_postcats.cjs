const fs = require('fs');
const d = JSON.parse(fs.readFileSync('F:/AI/网站/网站项目/sites.json', 'utf8'));
const rows = d.categories.map(c => [c.id, c.name, (c.postCats || []).join(','), (c.tools || []).join(',')]);
for (const r of rows) console.log(r[0].padEnd(10), String(r[1]).padEnd(8), 'postCats=[' + r[2] + ']', 'tools=[' + r[3] + ']');
const withSite = d.categories.filter(c => (c.postCats || []).includes('site')).length;
console.log('categories containing postCat "site":', withSite, '/', d.categories.length);
