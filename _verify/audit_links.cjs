/* 只读检查：dist 里所有本地链接 / 资源是否都存在，锚点是否有效 */
const fs = require('fs');
const path = require('path');
const root = 'F:/AI/网站/网站项目/dist';

function walk(dir, out = []) {
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const files = walk(root);
const html = files.filter((f) => f.endsWith('.html'));
const rel = (f) => '/' + path.relative(root, f).replace(/\\/g, '/');

const ids = new Map(); // html path -> Set(ids)
for (const f of html) {
  const t = fs.readFileSync(f, 'utf8');
  const set = new Set();
  const re = /\sid="([^"]+)"/g;
  let m;
  while ((m = re.exec(t))) set.add(m[1]);
  ids.set(f, set);
}

let missing = [];
let badAnchor = [];
let external = 0;
let ok = 0;

for (const f of html) {
  const t = fs.readFileSync(f, 'utf8');
  const re = /(?:href|src)="([^"]+)"/g;
  let m;
  while ((m = re.exec(t))) {
    const raw0 = m[1];
    const raw = raw0.split('?')[0];
    if (/^(https?:|mailto:|data:|javascript:|#)/.test(raw)) {
      if (raw.startsWith('#')) {
        const id = raw.slice(1);
        /* #pi-* 是 JS 注入的像素图标 sprite，不在静态 HTML 里 */
        if (id && !id.startsWith('pi-') && !ids.get(f).has(id)) badAnchor.push(`${rel(f)} -> ${raw}`);
      } else if (/^https?:/.test(raw)) external++;
      continue;
    }
    const [p0, hash] = raw.split('#');
    let target = p0.startsWith('/')
      ? path.join(root, p0)
      : path.resolve(path.dirname(f), p0);
    if (p0 === '' ) { if (hash && !ids.get(f).has(hash)) badAnchor.push(`${rel(f)} -> ${raw}`); continue; }
    if (p0.endsWith('/')) target = path.join(target, 'index.html');
    if (!fs.existsSync(target)) {
      if (fs.existsSync(target + '.html')) target += '.html';
      else { missing.push(`${rel(f)} -> ${raw}`); continue; }
    }
    if (target.endsWith('.html')) {
      const tset = ids.get(target);
      if (hash && tset && !tset.has(hash)) badAnchor.push(`${rel(f)} -> ${raw}`);
    }
    ok++;
  }
}

console.log(`页面 ${html.length} · 本地链接通过 ${ok} · 断链 ${missing.length} · 坏锚点 ${badAnchor.length}`);
missing.slice(0, 20).forEach((x) => console.log('  断链 ' + x));
badAnchor.slice(0, 20).forEach((x) => console.log('  锚点 ' + x));
