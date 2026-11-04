const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = 'F:/AI/网站/网站项目';
const DIST = path.join(ROOT, 'dist');
const DOC = path.join(ROOT, 'docs', '部署交接-2026-11-04.md');

// 1) 清掉不该进包的调试文件
for (const junk of ['_probe.html']) {
  const p = path.join(DIST, junk);
  if (fs.existsSync(p)) { fs.unlinkSync(p); console.log('removed', junk); }
}

// 2) 把部署说明拷进包根（解压就能看到）
if (!fs.existsSync(DOC)) throw new Error('部署交接文档不存在：' + DOC);
fs.copyFileSync(DOC, path.join(DIST, 'DEPLOY.md'));

// 3) 打包
const stamp = (() => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
})();
const zip = path.join(ROOT, `dist-${stamp}.zip`);
if (fs.existsSync(zip)) fs.unlinkSync(zip);

execFileSync('powershell', [
  '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command',
  `Compress-Archive -Path '${path.join(DIST, '*')}' -DestinationPath '${zip}' -CompressionLevel Optimal`
], { stdio: 'inherit' });

// 4) 收尾
fs.unlinkSync(path.join(DIST, 'DEPLOY.md'));

const size = (fs.statSync(zip).size / 1024 / 1024).toFixed(2);
const count = (function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true })
    .reduce((n, e) => n + (e.isDirectory() ? walk(path.join(d, e.name)) : 1), 0);
})(DIST);
console.log(`zip  : ${zip}`);
console.log(`size : ${size} MB`);
console.log(`files: ${count}`);
console.log(`root : ${fs.readdirSync(DIST).filter(f => !f.startsWith('.')).sort().join(', ')}`);
