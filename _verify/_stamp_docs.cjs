/* 给历史文档加归档横幅（幂等：已有横幅就跳过） */
const fs = require('fs');
const path = require('path');
const DIR = 'F:/AI/网站/网站项目/docs';

const BANNER = `> ⚠️ **历史文档（2026-11-04 归档）**：写的是 12 类目 / 6 工具时期的状态，结论大多已过时，**不要当现状读**。
> 现状见 [交接文档.md](./交接文档.md) 末尾「2026-11-04 之后」或 [开发日志.md](./开发日志.md) 对应章节；目录见 [README.md](./README.md)。

`;

const files = [
  '审核意见与下一步实施方案-v1.2.md',
  '审核文档-M18a-2026-11-03.md',
  '美化审核-2026-11-03.md',
  '分类与内容审核-2026-11-03.md',
  '工具改进与补站清单-2026-11-03.md',
  '收录扩展与自研游戏评审-2026-11-03.md',
  '本期改动清单-2026-11-03.md',
  '执行包-5.16-2026-11-03.md',
  '类目合并-2026-11-03.md',
  '后台与排版-第四轮-2026-11-03.md',
  '站内工具审核-2026-11-03.md',
  '交接-2026-11-03-夜间.md',
  '汇报-M7-2026-11-02.md',
  '汇报-M17-2026-11-03.md',
  '汇报-类目合并与工具-2026-11-02.md',
  '汇报-生成器提速-2026-11-02.md',
  '汇报-选品与后台-2026-11-02.md',
  '汇报-装机工具数据与分享图-2026-11-02.md',
  '汇报-资源站与快捷入口-2026-11-02.md'
];

let done = 0, skipped = 0;
for (const f of files) {
  const p = path.join(DIR, f);
  if (!fs.existsSync(p)) { console.log('缺少', f); continue; }
  const s = fs.readFileSync(p, 'utf8');
  if (s.startsWith('> ⚠️ **历史文档')) { skipped++; continue; }
  fs.writeFileSync(p, BANNER + s, 'utf8');
  done++;
}
console.log('加横幅', done, '跳过', skipped);
