/* 预览截图（2026-11-12）
 * 用法：node _verify/_pv_shot.cjs <url相对dist> <宽> <高> <输出名> [scale] [dark] [palette]
 * 视口用 iframe 卡（Chrome headless 的 --window-size 不可靠）。
 */
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
/* 2026-11-13：本脚本同时存在于 网站\_verify 与 网站项目\_verify 两处，
   原来固定 path.join(__dirname,'..','网站项目','dist')，搬到项目内就变成 网站项目\网站项目\dist。
   这里按「自己是不是在 网站项目 里」判断一次，两边都能跑。 */
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目'
  ? path.dirname(__dirname)
  : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';
const url = process.argv[2];
const W = Number(process.argv[3] || 1440);
const H = Number(process.argv[4] || 1200);
const name = process.argv[5] || '_pv.png';
const scale = Number(process.argv[6] || 1);
const dark = process.argv[7] === 'dark';
const palette = /^(teal|indigo|candy|mustard)$/.test(process.argv[8] || '') ? process.argv[8] : 'indigo';
const SHOT = path.join(__dirname, name).replace(/\\/g, '/');
const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;background:${dark ? '#12101c' : '#fff'}}iframe{width:${W}px;height:${H}px;border:0;display:block}</style>
<script>localStorage.setItem('gba-theme','${dark ? 'dark' : 'light'}');localStorage.setItem('gba-palette','${palette}');localStorage.setItem('gba-motion','off');</script>
<iframe src="${url}"></iframe>`;
const dst = path.join(DIST, '__pv_shot.html');
/* 2026-11-13：用独立配置目录，别和站长自己开着的 Chrome 抢同一个 profile 锁。 */
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-shot-'));
fs.writeFileSync(dst, PAGE, 'utf8');
try {
  execFileSync(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars',
    '--user-data-dir=' + PROFILE,
    /* 出图只渲染本机 dist。首页天气组件会去 ipwho.is / ipinfo.io / open-meteo
       取数（src/js/site.js:1041 / :1046 / :1061 / :1069），外网慢的时候 headless
       的虚拟时间会一直等下去 —— 11-13 手机尺寸连着卡死两次就是这个。
       这里只让本机通、外网直接解析失败：URL 一个都不改、不走代理，
       天气会自然落到它自己的兜底文案「天气暂不可用」。 */
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--force-device-scale-factor=' + scale,
    '--window-size=' + (W + 20) + ',' + (H + 20), '--virtual-time-budget=7000',
    '--screenshot=' + SHOT, BASE + '/__pv_shot.html'],
    /* 硬超时：卡住就失败退出，不再无限等；stderr 是 Chrome 更新器的噪音，丢掉。 */
    { encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'] });
  console.log(name, '<-', url, W + 'x' + H, 'x' + scale);
} finally {
  try { fs.unlinkSync(dst); } catch (e) {}
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (e) {}
}
