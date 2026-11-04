const fs = require('fs');
const BP = 'F:/AI/网站/网站项目/tools/build.js';
let b = fs.readFileSync(BP, 'utf8');

// 1) 图标字段：只有真的是路径（含 . 或 /）才当图片，单字图标要当字母用
const old = "        else if (site.icon) src = /^(https?:|data:|\\/)/i.test(site.icon) ? site.icon : root + site.icon.replace(/^\\.?\\//, '');";
if (b.indexOf(old) > -1) {
  const neu = "        else if (site.icon && /[.\\/]/.test(site.icon)) src = /^(https?:|data:|\\/)/i.test(site.icon) ? site.icon : root + site.icon.replace(/^\\.?\\//, '');";
  b = b.replace(old, neu);
  console.log('icon 判定已修');
} else {
  console.log('!! 没找到 icon 那一行，未修改');
}

fs.writeFileSync(BP, b, 'utf8');
