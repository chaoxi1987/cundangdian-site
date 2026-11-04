const fs = require('fs');
const d = JSON.parse(fs.readFileSync('F:/AI/网站/网站项目/sites.json', 'utf8'));
const hosts = new Map();
d.sites.forEach(s => {
  try { hosts.set(new URL(s.url).host.replace(/^www\./, ''), s.name + ' (' + s.cat + '/' + s.sub + ')'); } catch (e) {}
});
['yesky.com', 'ithome.com', 'pcbeta.com', 'itsk.com', 'wepe.com.cn', 'sonkwo.cn', 'sonkwo.com', 'right.com.cn', 'gl.ali213.net', 'ali213.net', 'gcores.com', 'yystv.cn', 'indienova.com', 'cowlevel.net'].forEach(h => {
  console.log((hosts.get(h) || '—').padEnd(28), h);
});
