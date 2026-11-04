const fs = require('fs');
const p = 'F:/AI/网站/网站项目/docs/交接文档.md';
let s = fs.readFileSync(p, 'utf8');

const NOTICE = `> 📌 **2026-11-04 更新（先读这条）**：本文主体写于 12 类目 / 6 工具时期，**类目已并成 5 个、工具已扩到 8 个、首页结构重做过**。
> 最新结构见文末「[2026-11-04 之后的结构变更](#2026-11-04-之后的结构变更读这一节再看前文)」，细节见《[开发日志.md](./开发日志.md)》，文档目录见《[README.md](./README.md)》。

`;

if (s.includes('📌 **2026-11-04 更新（先读这条）**')) {
  console.log('已有提示，跳过');
} else {
  const anchor = '\n---\n\n## 一、这是什么';
  const i = s.indexOf(anchor);
  if (i < 0) throw new Error('没找到插入点');
  s = s.slice(0, i + 1) + NOTICE + s.slice(i + 1);
  fs.writeFileSync(p, s, 'utf8');
  console.log('已插入顶部提示');
}
