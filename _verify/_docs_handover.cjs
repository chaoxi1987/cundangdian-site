const fs = require('fs');
const path = require('path');

// 1) 把部署交接写进 README 索引（现行文档表）
const readme = 'F:/AI/网站/网站项目/docs/README.md';
let r = fs.readFileSync(readme, 'utf8');
const anchor = '| [上线前待办-2026-11-04.md](./上线前待办-2026-11-04.md) |';
if (!r.includes('部署交接-2026-11-04.md')) {
  const row = '| [部署交接-2026-11-04.md](./部署交接-2026-11-04.md) | **现行** | **把部署交给别人时，先给这份**。服务器要求、nginx 配置、验收清单、别踩的坑 |\n';
  const i = r.indexOf(anchor);
  const j = r.indexOf('\n', i) + 1;
  r = r.slice(0, j) + row + r.slice(j);
  fs.writeFileSync(readme, r, 'utf8');
  console.log('README 已加部署交接一行');
} else {
  console.log('README 已有');
}

// 2) 开发日志补一条
const log = 'F:/AI/网站/网站项目/docs/开发日志.md';
let s = fs.readFileSync(log, 'utf8');
const entry = `
### 2026-11-04 夜：整理部署交接包

站长决定把「网上部署」交给别人，所以产出了一份**对外可读**的交接单，而不是继续写给人看的开发记录。

- 新增 \`docs/部署交接-2026-11-04.md\`：服务器要求、上传步骤（宝塔/FTP/裸 nginx）、nginx 配置片段（含 \`error_page 404 /404.html\`、gzip、缓存策略）、上线前三个确认项（ICP / live 开关 / 404）、八条验收清单、回滚办法、六条「绝对不要做」、六条排障对照。
- 打包脚本 \`_verify\\_pack.cjs\`：把该 md 拷成包内 \`DEPLOY.md\` → \`Compress-Archive dist\\*\` → 删临时文件。产出 \`网站项目\\dist-YYYYMMDD-HHmm.zip\`（**根层直接是 index.html，不套 dist/**）。
- 顺手清了两处体积浪费：\`src/img/logo-source.png\`（666KB 原图）和 \`src/img/logo/savepoint-logo-*.png\`（旧 LOGO 源文件 2.7MB）移到 \`src/art/\`，这类源文件不该跟着构建进 dist。**包从 1.41MB 降到 0.79MB，144 个文件。**
- 教训：\`dist/\` 是增量写入的，删掉源文件后旧产物还留在里面，**打包前必须整个删掉 dist 重建**，否则会带出已废弃的 666KB 图片。
`;

if (s.includes('整理部署交接包')) {
  console.log('开发日志已有');
} else {
  fs.writeFileSync(log, s.replace(/\s*$/, '\n') + entry, 'utf8');
  console.log('开发日志已补');
}
