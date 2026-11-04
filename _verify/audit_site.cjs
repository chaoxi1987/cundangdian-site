/* 肉眼看不出来的问题扫描：扫 dist 里所有 html，按「新手绝对发现不了」的维度查
   只读，不改任何文件。结果写 _verify/site-audit.txt */
const fs = require('fs');
const path = require('path');

const ROOT = 'F:/AI/网站/网站项目/dist';
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) files.push(p);
  }
})(ROOT);

const out = [];
const add = (level, file, msg) => out.push(`[${level}] ${path.relative(ROOT, file).replace(/\\/g, '/')} · ${msg}`);

const titles = new Map();
const descs = new Map();

for (const f of files) {
  const h = fs.readFileSync(f, 'utf8');
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  const isRedirect = /http-equiv="refresh"/i.test(h);

  /* 1. title */
  const t = (h.match(/<title>([^<]*)<\/title>/i) || [])[1];
  if (!t) add('错', f, '没有 <title>');
  else {
    titles.set(t, (titles.get(t) || []).concat(rel));
    if (t.length > 60) add('警', f, `title 偏长（${t.length} 字），搜索结果会被截`);
  }

  /* 2. description */
  const d = (h.match(/<meta name="description" content="([^"]*)"/i) || [])[1];
  if (!isRedirect) {
    if (!d) add('警', f, '没有 meta description');
    else {
      if (d.length < 20) add('警', f, `description 太短（${d.length} 字）`);
      if (d.length > 120) add('警', f, `description 偏长（${d.length} 字）`);
      descs.set(d, (descs.get(d) || []).concat(rel));
    }
  }

  /* 3. h1 数量 */
  const h1n = (h.match(/<h1[\s>]/gi) || []).length;
  if (!isRedirect && !/404\.html$/.test(f)) {
    if (h1n === 0) add('警', f, '没有 h1');
    if (h1n > 1) add('警', f, `h1 有 ${h1n} 个`);
  }

  /* 4. img 缺 alt / 缺尺寸 */
  for (const m of h.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/\balt=/.test(tag)) add('错', f, 'img 缺 alt：' + tag.slice(0, 70));
    if (!/\bwidth=/.test(tag) || !/\bheight=/.test(tag)) {
      if (!/class="[^"]*cover/.test(tag)) add('警', f, 'img 没写 width/height（会闪一下）：' + tag.slice(0, 60));
    }
  }

  /* 5. 外链 target=_blank 缺 rel */
  for (const m of h.matchAll(/<a\b[^>]*target="_blank"[^>]*>/gi)) {
    if (!/rel="[^"]*noopener/.test(m[0])) add('警', f, 'target=_blank 缺 rel=noopener：' + m[0].slice(0, 70));
  }

  /* 6. 表单控件没标签 */
  for (const m of h.matchAll(/<(input|select|textarea)\b[^>]*>/gi)) {
    const tag = m[0];
    if (/type="(hidden|submit|button)"/.test(tag)) continue;
    if (!/\baria-label=/.test(tag) && !/\bid="[^"]+"/.test(tag)) add('警', f, '表单控件既没 id 也没 aria-label：' + tag.slice(0, 60));
  }

  /* 7. 空链接 / 占位链接 */
  for (const m of h.matchAll(/<a\b[^>]*href="(#|)"/gi)) add('警', f, '有 href 为空或 # 的链接');

  /* 8. 重复 id */
  const ids = [...h.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((v, i) => ids.indexOf(v) !== i);
  if (dup.length) add('错', f, '重复 id：' + [...new Set(dup)].join(', '));

  /* 9. lang 属性 */
  if (!/<html[^>]+lang=/.test(h)) add('警', f, '<html> 没写 lang');

  /* 10. 页面体积 */
  const kb = Math.round(h.length / 1024);
  if (kb > 200) add('警', f, `单页 ${kb} KB，偏大`);
}

/* 全站重复 title / description */
for (const [t, list] of titles) if (list.length > 1) out.push(`[警] 重复 title「${t}」：${list.join(', ')}`);
for (const [d, list] of descs) if (list.length > 1) out.push(`[警] 重复 description：${list.join(', ')}`);

/* 汇总 */
out.unshift(`扫描 ${files.length} 个 html，问题 ${out.length} 条`);
fs.writeFileSync('F:/AI/网站/_verify/site-audit.txt', out.join('\n') + '\n', 'utf8');
console.log(out[0]);
const byLevel = { 错: 0, 警: 0 };
out.forEach((l) => { if (l.startsWith('[错]')) byLevel.错++; if (l.startsWith('[警]')) byLevel.警++; });
console.log('错 ' + byLevel.错 + ' 条，警 ' + byLevel.警 + ' 条');
