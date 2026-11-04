const fs = require('fs');
const p = 'F:/AI/网站/网站项目/使用说明.md';
let s = fs.readFileSync(p, 'utf8');

const NOTICE = [
  '> 📌 **2026-11-04 更新**：多出两个双击脚本——`打包上传.bat`（把 `dist/` 打成 zip，上传用）和 `本地预览.bat`（本机起个服务看效果）。',
  '> 上线那一套步骤看 `docs/上线操作手册-小白版.md`。类目已并成 5 个、站内工具 8 个，**具体数量以 `docs/README.md` 为准，本文的操作流程不变**。',
  ''
].join('\n');

if (s.includes('2026-11-04 更新')) {
  console.log('已有提示，跳过');
} else {
  const anchor = '## 一、文件夹里都有什么';
  const i = s.indexOf(anchor);
  if (i < 0) throw new Error('没找到插入点');
  s = s.slice(0, i) + NOTICE + '\n' + s.slice(i);
  fs.writeFileSync(p, s, 'utf8');
  console.log('ok', fs.statSync(p).size);
}
