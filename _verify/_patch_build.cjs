/* 给模拟器站点加「仅模拟器」徽标；顺便给分类页加范围说明与新手入口 pill */
const fs = require('fs');

// 1) build.js：站点卡徽标
const BP = 'F:/AI/网站/网站项目/tools/build.js';
let b = fs.readFileSync(BP, 'utf8');

if (!b.includes('site.emulator')) {
  const anchor = "      if (site.access === 'proxy') {";
  if (!b.indexOf(anchor) === -1) throw new Error('anchor missing');
  const add = [
    "      /* 模拟器只是播放器，不含游戏——这句必须写在卡片上，不能只靠页脚免责 */",
    "      if (site.emulator) {",
    "        items.push('<span class=\"px-badge px-badge--warn site-card__badge\" title=\"模拟器官网，不含游戏文件\">' +",
    "          '<span aria-hidden=\"true\">仅模拟器</span></span>');",
    "      }",
    ""
  ].join('\n');
  b = b.replace(anchor, add + anchor);
  console.log('badge: ok');
}

// 2) build.js：分类页范围说明
if (!b.includes('cat-scope')) {
  const anchor2 = "{{CAT_CONSOLE_TILES}}";
  console.log('cat.html anchor check:', b.includes("'category'") ? 'has page' : '?');
}

fs.writeFileSync(BP, b, 'utf8');
console.log('build.js written');
