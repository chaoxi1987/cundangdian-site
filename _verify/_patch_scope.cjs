/* 分类页顶部加「范围说明」一行；首页加「新手入口」pill */
const fs = require('fs');
const BP = 'F:/AI/网站/网站项目/tools/build.js';
let b = fs.readFileSync(BP, 'utf8');

// 1) 分类页 scope
if (!b.includes('CAT_SCOPE')) {
  const anchor = "        CAT_INTRO: esc(intro),";
  const add = [
    "        CAT_SCOPE: c.scope ? '<p class=\"cat-scope\">' + esc(c.scope) + '</p>' : '',"
  ].join('\n');
  b = b.replace(anchor, anchor + '\n' + add);
  console.log('CAT_SCOPE ok');
}

// 2) 新手入口 pill：放在 6 个类目 pill 前面
if (!b.includes('cat-pill--start')) {
  const anchor2 = "      CAT_PILLS:";
  const line = b.split('\n').find(l => l.indexOf(anchor2) > -1);
  if (!line) throw new Error('CAT_PILLS 行没找到');
  const startPill =
    "        '<a class=\"cat-pill cat-pill--start px-frame sel\" href=\"' + root + 'start/\" data-start=\"1\">' +" +
    "\n          '<span class=\"px-orb px-orb--sm orb--mint\" aria-hidden=\"true\"><b>新</b></span>' +" +
    "\n          '<span class=\"cat-pill__name\">新手入口</span>' +
    "\n          '<span class=\"cat-pill__num\">不装也能玩</span>' +
    "\n        '</a>' +";
  const replaced = line.replace('CAT_PILLS:', "CAT_PILLS: " + startPill);
  b = b.replace(line, replaced);
  console.log('start pill ok');
}

fs.writeFileSync(BP, b, 'utf8');
console.log('done');
