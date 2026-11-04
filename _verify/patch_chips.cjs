const fs = require('fs');
const B = 'F:/AI/网站/网站项目/tools/build.js';
const T = 'F:/AI/网站/网站项目/src/templates/category.html';

let t = fs.readFileSync(T, 'utf8');
if (!/\{\{CAT_CHIPS\}\}/.test(t)) {
  t = t.replace('{{CAT_CONSOLE_TILES}}', '{{CAT_CONSOLE_TILES}}\n\n{{CAT_CHIPS}}');
  fs.writeFileSync(T, t, 'utf8');
}

let b = fs.readFileSync(B, 'utf8');
if (!/CAT_CHIPS: catChipsHtml/.test(b)) {
  b = b.replace(
    "      CAT_CONSOLE_TILES: c.id === 'retro'",
    "      CAT_CHIPS: catChipsHtml(c, root),\n      CAT_CONSOLE_TILES: c.id === 'retro'"
  );
  fs.writeFileSync(B, b, 'utf8');
}
console.log('template token:', /\{\{CAT_CHIPS\}\}/.test(fs.readFileSync(T, 'utf8')));
console.log('build wired:', /CAT_CHIPS: catChipsHtml/.test(fs.readFileSync(B, 'utf8')));
