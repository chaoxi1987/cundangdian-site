const fs = require('fs');
const d = JSON.parse(fs.readFileSync('F:/AI/网站/网站项目/sites.json', 'utf8'));
d.categories.forEach(c => console.log(c.id, c.name, '|', (c.subs || []).join(' / ')));
console.log('total sites', d.sites.length);
const urls = new Set(d.sites.map(s => s.url));
['https://www.tgbus.com/', 'https://www.vgtime.com/', 'https://www.17173.com/', 'https://stage1st.com/',
 'https://www.taptap.cn/', 'https://youxiputao.com/', 'https://www.smzdm.com/', 'https://obsproject.com/'
].forEach(u => console.log('dup?', u, urls.has(u)));
