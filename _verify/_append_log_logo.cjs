const fs = require('fs');
const p = 'F:/AI/网站/网站项目/docs/开发日志.md';
let s = fs.readFileSync(p, 'utf8');

const add = `
### 2026-11-04 晚：换新 LOGO + 接入 cundangdian.com

**LOGO**：站长给了新图（3547×1182，透明底，游戏手柄 + 「存档点」三个像素字）。原来的做法是「小图标 + HTML 文字」两段拼的，新图自带字，所以把 \`<span class="brand__text">\` 从 \`src/templates/base.html\` 里删掉了。

- 生成脚本 \`网站项目\\_verify\\_make_logo.py\`：用 \`alpha.point(v>=160)\` 求紧 bbox（**第一次用 \`getbbox()\` 被半透明噪点骗了，图裁出来四周全是空，显示只有 15px 高**），裁到 2040×467 再等比缩到高 120（3 倍图），输出 524×120。
- 暗色版：把「深蓝」像素（\`b > r+20 and b > g+12 and 亮度 < 120\`）换成 \`#EAE9FA\`，青色描边和橙色十字原样保留，输出 \`logo-header-dark.png\`。
- 尺寸：桌面 \`.brand__logo\` 40 → **44px**，手机 28 → **32px**；\`base.html\` 的 \`width/height\` 属性同步成 524×120（避免 CLS）。
- 图标（favicon）没动——favicon 就该是纯手柄，不该带三个字。

**域名**：\`config.json\` 的 \`domain\` 填 \`https://cundangdian.com\`（备案中，\`live\` 仍为 \`false\`）。

- 生效范围：\`<link rel="canonical">\`、\`og:url\`、\`og:image\`、\`sitemap.xml\` 全部变成绝对地址（之前 domain 空时 canonical 干脆不输出，sitemap 是相对路径，爬虫不认）。
- **\`robots.txt\` 还是 \`Disallow: /\`、每页仍是 \`noindex, nofollow\`**——备案没下来之前这是对的，别手改。等 ICP 号下来：填 \`icp\`、\`live\` 改 \`true\`、重新生成，三处一起解封。
- 分享图重做：\`_verify\\shots\\og.html\` 换成新 LOGO、5 个类目 chip（43/32/22/23/70）、脚注加 \`cundangdian.com\`，渲染成 \`src/img/og-default.png\`（1200×630）。

**预览图**：\`docs/预览-首页-桌面.png\`（1440×2400）和 \`预览-首页-手机.png\`（390×1400）重新截，换上新 LOGO，给备案/审核用。

构建仍然是 \`错误 0 警告 3 文件 145\`。
`;

if (s.includes('换新 LOGO + 接入 cundangdian.com')) {
  console.log('已存在，跳过');
} else {
  fs.writeFileSync(p, s.replace(/\s*$/, '\n') + add, 'utf8');
  console.log('ok', fs.statSync(p).size);
}
