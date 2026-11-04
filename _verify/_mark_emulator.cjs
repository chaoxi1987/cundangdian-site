/* 1) 给 retro/模拟器 的站点打 emulator:true；2) 校验器保留该字段；3) retro 加范围说明 */
const fs = require('fs');
const SP = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(SP, 'utf8'));

let n = 0;
d.sites.forEach(s => {
  if (s.cat === 'retro' && s.sub === '模拟器') { s.emulator = true; n++; }
  else delete s.emulator;
});

const retro = d.categories.find(c => c.id === 'retro');
if (retro) {
  retro.scope = '老掌机、Switch、开源掌机、模拟器和掌机硬件都在这一类——不是只有老机器。';
}

fs.writeFileSync(SP, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log('emulator 标记', n, '条；retro.scope 已写');

// validate.js：归一化时保留 emulator / added / status 等扩展字段
const VP = 'F:/AI/网站/网站项目/tools/validate.js';
let v = fs.readFileSync(VP, 'utf8');
if (!v.includes('emulator:') && !v.includes('emulator :')) {
  const m = v.match(/(\s+)verified:([^\n]*)\n/);
  if (!m) throw new Error('validate: 找不到 verified 归一化那一行');
  const indent = m[1];
  const insert = indent + "emulator: s.emulator === true || s.emulator === 'true' || s.emulator === 1,\n";
  v = v.replace(m[0], m[0] + insert);
  fs.writeFileSync(VP, v, 'utf8');
  console.log('validate.js: emulator 已加入归一化');
} else {
  console.log('validate.js: 已有 emulator');
}
