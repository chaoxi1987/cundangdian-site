const fs = require('fs');
const BP = 'F:/AI/网站/网站项目/tools/build.js';
let lines = fs.readFileSync(BP, 'utf8').split('\n');

// 删掉 sub-note 注入那一行
lines = lines.filter(l => l.indexOf('sub-note--emu') === -1);
// 删掉 emulatorDesc 整个函数（含注释行）
const out = [];
for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  if (l.indexOf('/* 模拟器只是播放器，不含游戏：描述里再直白说一次') > -1) { i++; continue; }
  if (l.indexOf('function emulatorDesc(site) {') > -1) {
    while (i < lines.length && lines[i].trim() !== '}') i++;
    continue;
  }
  out.push(l);
}
let b = out.join('\n');
// 万一还有调用，恢复成 site.desc
b = b.split('emulatorDesc(site)').join('site.desc');
fs.writeFileSync(BP, b, 'utf8');
console.log('build.js 已还原');

// 那段话直接写进 retro 的 intro（数据层，零布局风险）
const SP = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(SP, 'utf8'));
const retro = d.categories.find(c => c.id === 'retro');
if (retro && retro.intro.indexOf('模拟器官网') === -1) {
  retro.intro = retro.intro.replace(/。$/, '。') +
    '下面「模拟器」那一组都是模拟器官网：模拟器只负责运行，游戏文件要自己准备合法的。';
}
fs.writeFileSync(SP, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log('intro 已补一句');
