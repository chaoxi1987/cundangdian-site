const fs = require('fs');
const p = 'F:/AI/网站/网站项目/docs/交接文档.md';
const add = `
---

## 2026-11-04 之后的结构变更（读这一节再看前文）

前文描述的是 12 类目、6 个工具的版本。**2026-11-04 起已改成 5 类目、8 个工具**，细节见《开发日志.md》里的「2026-11-04　五类收编 · 工具扩到 8 个 · 发布链路 · BB 评审执行」。

一句话版本：

- 类目：复古掌机 / 单机游戏 / 游戏史低 / 攻略社区 / 装机工具，外加一个链到 \`/start/\` 的「新手入口」pill；
- 工具：预算分配器、配置单生成器（询价单）、电源估算、掌机对比（40 台）、硬件天梯、屏幕计算、在线手柄测试、键鼠测试；
- 发布：\`生成网站.html\` → \`打包上传.bat\` → 上传；上线前必须填 \`domain\` / \`icp\` 并把 \`live\` 改 \`true\`。
`;
const a = fs.readFileSync(p, 'utf8');
fs.writeFileSync(p, a.replace(/\s*$/, '\n') + add, 'utf8');
console.log('ok', fs.statSync(p).size);
