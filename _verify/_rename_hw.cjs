const fs = require('fs');
const SP = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(SP, 'utf8'));
const hw = d.categories.find(c => c.id === 'hardware');
hw.name = '装机工具';
hw.tab = '装机工具';
hw.scope = '装机资料、系统驱动、模组与加速器、手柄和画面工具都在这一区——装完机就走，所以排最后。';
fs.writeFileSync(SP, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log(d.categories.map(c => c.name).join(' / '));
