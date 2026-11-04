const fs = require('fs');
const BP = 'F:/AI/网站/网站项目/tools/build.js';
let b = fs.readFileSync(BP, 'utf8');

// 1) 撤掉描述里追加的那句（会把卡面挤成省略号）
b = b.replace(/esc\(emulatorDesc\(site\)\)/g, 'esc(site.desc)');

// 2) 改成在「模拟器」子分组标题下补一行说明
if (!b.includes('sub-note--emu')) {
  const old = "out.push('<h3 class=\"sub-head\" data-sub=\"' + esc(k) + '\"><span class=\"sub-head__name\">' + esc(k) + '</span>' + note +";
  const nu = "out.push('<h3 class=\"sub-head\" data-sub=\"' + esc(k) + '\"><span class=\"sub-head__name\">' + esc(k) + '</span>' + note +";
  if (b.indexOf(old) < 0) throw new Error('sub-head 行没找到');
  // 在这一行后面补一条 note（只对复古掌机·模拟器生效）
  const tail = "'<span class=\"sub-head__count\">' + counts[k] + ' 个</span></h3>');";
  const tailNu = tail + "\n    if (c.id === 'retro' && k === '模拟器') out.push('<p class=\"sub-note sub-note--emu\">以下都是模拟器官网：模拟器只负责运行，游戏文件要自己准备合法的。</p>');";
  b = b.replace(tail, tailNu);
  fs.writeFileSync(BP, b, 'utf8');
  console.log('sub-note ok');
}
