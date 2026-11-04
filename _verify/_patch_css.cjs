const fs = require('fs');
const P = 'F:/AI/网站/网站项目/src/css/site.css';
let s = fs.readFileSync(P, 'utf8');

function add(css, marker) {
  if (s.indexOf(marker) > -1) return false;
  s += '\n' + css + '\n';
  return true;
}

// 1) 描述文字加深（浅紫底上 12px 灰字太淡）
s = s.replace(
  '.site-card__desc { grid-area: desc; min-width: 0; font-size: 12px; line-height: 1.4; color: var(--muted);',
  '.site-card__desc { grid-area: desc; min-width: 0; font-size: 12px; line-height: 1.4; color: var(--fg-soft, var(--fg));')

// 2) 「仅模拟器」徽标 + 分类页范围说明
add(`
/* 模拟器只是播放器，不含游戏：卡片上给一个能看懂的徽标 */
.px-badge--warn { color: #3a2a00; background: var(--label); box-shadow: 0 0 0 2px var(--line); }
.px-badge--warn::before { content: "!"; margin-right: 3px; font-weight: bold; }

/* 分类页顶部一句话讲清范围（复古掌机不只老机器） */
.cat-scope {
  margin: -4px 0 10px;
  padding: 6px 10px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--fg);
  background: var(--inset);
  box-shadow: inset 3px 0 0 0 var(--accent);
  max-width: 62ch;
}
`, 'cat-scope');

fs.writeFileSync(P, s, 'utf8');
console.log('css ok');
