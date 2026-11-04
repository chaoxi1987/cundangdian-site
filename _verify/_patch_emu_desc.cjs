const fs = require('fs');

// 1) validate.js：类目也允许 scope 字段
const VP = 'F:/AI/网站/网站项目/tools/validate.js';
let v = fs.readFileSync(VP, 'utf8');
if (!v.includes('scope:')) {
  const m = v.match(/(\s+)homeCard:([^\n]*)\n/);
  if (m) {
    v = v.replace(m[0], m[0] + m[1] + 'scope: trim(c.scope || \'\'),\n');
    fs.writeFileSync(VP, v, 'utf8');
    console.log('validate: scope ok');
  } else {
    console.log('!! 没找到 homeCard 行');
  }
} else console.log('validate: 已有 scope');

// 2) build.js：撤掉徽标写法，改成卡片描述里直说
const BP = 'F:/AI/网站/网站项目/tools/build.js';
let b = fs.readFileSync(BP, 'utf8');
const badgeBlock = [
  "      /* 模拟器只是播放器，不含游戏——这句必须写在卡片上，不能只靠页脚免责 */",
  "      if (site.emulator) {",
  "        items.push('<span class=\"px-badge px-badge--warn site-card__badge\" title=\"模拟器官网，不含游戏文件\">' +",
  "          '<span aria-hidden=\"true\">仅模拟器</span></span>');",
  "      }",
  ""
].join('\n');
if (b.includes(badgeBlock)) {
  b = b.replace(badgeBlock, '');
  console.log('build: 徽标已撤');
}
if (!b.includes('emulatorDesc')) {
  // 在 siteCard 里给描述加一句
  const anchor = "    function siteCard(site, cat, root) {";
  if (b.indexOf(anchor) > -1) {
    const helper = [
      "    /* 模拟器只是播放器，不含游戏：描述里再直白说一次（BB 评审第 5 节） */",
      "    function emulatorDesc(site) {",
      "      if (!site.emulator) return site.desc || '';",
      "      var d = site.desc || '';",
      "      if (d.indexOf('仅模拟器') > -1) return d;",
      "      return (d ? d.replace(/[。；]$/, '') + '；' : '') + '仅模拟器，不含游戏';",
      "    }",
      ""
    ].join('\n');
    b = b.replace(anchor, helper + anchor);
    // 描述渲染改用 emulatorDesc
    b = b.replace(/esc\(site\.desc\)/g, 'esc(emulatorDesc(site))');
    fs.writeFileSync(BP, b, 'utf8');
    console.log('build: emulatorDesc ok');
  }
}
