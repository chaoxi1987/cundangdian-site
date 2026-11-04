const fs = require('fs');

// 1) category.html 顶部加范围说明占位
const CP = 'F:/AI/网站/网站项目/src/templates/category.html';
let c = fs.readFileSync(CP, 'utf8');
if (c.indexOf('CAT_SCOPE') === -1) {
  c = c.replace('<p class="page-hero__intro">{{CAT_INTRO}}</p>',
    '{{CAT_SCOPE}}\n        <p class="page-hero__intro">{{CAT_INTRO}}</p>');
  fs.writeFileSync(CP, c, 'utf8');
  console.log('category.html ok');
}

// 2) build.js payload 传 CAT_SCOPE
const BP = 'F:/AI/网站/网站项目/tools/build.js';
let b = fs.readFileSync(BP, 'utf8');
if (b.indexOf('CAT_SCOPE') === -1) {
  const anchor = '        CAT_INTRO: esc(intro),';
  const line = "        CAT_SCOPE: c.scope ? '<p class=\"cat-scope\">' + esc(c.scope) + '</p>' : '',";
  b = b.replace(anchor, anchor + '\n' + line);
  fs.writeFileSync(BP, b, 'utf8');
  console.log('build.js ok');
}
