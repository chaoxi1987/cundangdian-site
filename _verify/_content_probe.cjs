/* 内容抽查（2026-11-13）：体检只看了状态码，但「200 且已经不是那个站」是真实风险
   （实测 gloud.cn 已变成博彩引流站，站点名还是「格来云游戏」）。
   这里用真实 Chrome 打开每个站，取 <title> + 正文前 200 字，
   再和 sites.json 里的 name / id 做粗匹配：一个字都对不上就标 suspect，交人工看。
   用法：node _verify/_content_probe.cjs [--cat games] [--limit 20] [--only-unknown] */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const SRC = path.basename(path.dirname(__dirname)) === '网站项目'
  ? path.dirname(__dirname)
  : path.join(__dirname, '..', '网站项目');

const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(os.homedir(), 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe')
].find(p => fs.existsSync(p));
if (!CHROME) { console.log('找不到 Chrome'); process.exit(1); }

const PORT = 9500 + Math.floor(Math.random() * 300);
const PROF = path.join(os.tmpdir(), '_cp_' + Date.now());
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function jsonList() {
  for (let i = 0; i < 60; i++) {
    try {
      const j = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
      const p = j.find(t => t.type === 'page');
      if (p) return p;
    } catch (e) { }
    await sleep(250);
  }
  return null;
}

/* 把站点名拆成可比较的片段：中文两字一组、英数小写词。
   注意英文/数字词要允许数字开头 —— 「3DM」「52PK」「17yy」都是这种，
   只用 [A-Za-z] 开头会把它们全漏掉，误报成「名字对不上」。 */
function tokens(name, id) {
  const out = new Set();
  const s = String(name || '') + ' ' + String(id || '');
  (s.match(/[\u4e00-\u9fa5]{2,}/g) || []).forEach(w => {
    if (w.length <= 4) out.add(w);
    else { for (let i = 0; i + 2 <= w.length; i++) out.add(w.slice(i, i + 2)); }
  });
  (s.match(/[A-Za-z0-9][A-Za-z0-9\-]{1,}/g) || []).forEach(w => out.add(w.toLowerCase()));
  return Array.from(out);
}

/* 反爬拦截页：站是活的，只是不给脚本看。这类不算「名字对不上」。 */
const BLOCK = /滑动验证|安全验证|人机验证|Just a moment|Attention Required|Access denied|Cloudflare|Verify you are human|请稍候|正在验证/i;

(async () => {
  const arg = k => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : ''; };
  const sd = JSON.parse(fs.readFileSync(path.join(SRC, 'data', 'sites.json'), 'utf8'));
  let sites = sd.sites || [];
  if (arg('--cat')) sites = sites.filter(s => s.cat === arg('--cat'));
  if (process.argv.indexOf('--only-unknown') > -1) sites = sites.filter(s => s.access === 'unknown');
  if (arg('--limit')) sites = sites.slice(0, parseInt(arg('--limit'), 10));

  const ch = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run',
    '--disable-features=Translate', '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + PROF, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore'] });
  const page = await jsonList();
  if (!page) { console.log('CDP 起不来'); ch.kill(); process.exit(1); }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  const send = (m, p) => new Promise(res => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method: m, params: p || {} })); });
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
  });
  await send('Page.enable');

  const rows = [];
  for (const s of sites) {
    await send('Page.navigate', { url: s.url });
    await sleep(3600);
    const r = await send('Runtime.evaluate', {
      expression: 'JSON.stringify({t:document.title||"",u:location.href,b:(document.body?document.body.innerText:"").replace(/\\s+/g," ").slice(0,200)})',
      returnByValue: true
    });
    let d = {};
    try { d = JSON.parse((r.result && r.result.value) || '{}'); } catch (e) { }
    /* 只用标题 + 正文判断，**不能带网址** —— 网址里本来就含 id（gloud.cn 换成博彩站后
       网址还是 gloud.cn），带上网址会永远判「对得上」，这条检查就白做了。 */
    const hay = ((d.t || '') + ' ' + (d.b || '')).toLowerCase();
    const tk = tokens(s.name, s.id);
    /* 两种匹配都算对得上：
       ① 词直接出现（「游民星空」出现「游民」）；
       ② 页面里有以它开头的词（「Fami通」的 fami → famitsu.com 的 famitsu）——
          日文站常把汉字名写成片假名，硬比中文永远对不上。 */
    const words = hay.split(/[^a-z0-9]+/).filter(Boolean);
    const hit = tk.filter(t => {
      const lt = t.toLowerCase();
      if (hay.indexOf(lt) > -1) return true;
      if (lt.length >= 3 && words.some(w => w.startsWith(lt))) return true;
      return false;
    });
    const blocked = BLOCK.test((d.t || '') + ' ' + (d.b || ''));
    const blank = !(d.t || '').trim() && !(d.b || '').trim();
    /* 有匹配词 = 对得上；反爬页 / 空白页 = 看不清但站没坏；两者都不是才可疑 */
    const verdict = hit.length ? 'ok' : (blocked ? 'blocked' : (blank ? 'blank' : 'suspect'));
    rows.push({ name: s.name, url: s.url, final: d.u || '', title: d.t || '', verdict, hit: hit.slice(0, 4), body: (d.b || '').slice(0, 120) });
    process.stdout.write(verdict === 'ok' ? '.' : verdict === 'blocked' ? 'b' : verdict === 'blank' ? '?' : 'X');
  }
  console.log('\n');

  const bad = rows.filter(r => r.verdict === 'suspect');
  console.log('内容对不上名字的：' + bad.length + ' / ' + rows.length +
    '（另有 ' + rows.filter(r => r.verdict === 'blocked').length + ' 个被反爬页挡住、' +
    rows.filter(r => r.verdict === 'blank').length + ' 个页面空白，都看不清）');
  bad.forEach(r => {
    console.log('\n  ' + r.name + '  ' + r.url);
    console.log('    落地: ' + r.final);
    console.log('    标题: ' + String(r.title).slice(0, 90));
    console.log('    正文: ' + String(r.body).slice(0, 110));
  });

  fs.mkdirSync(path.join(SRC, 'docs', 'reports'), { recursive: true });
  const d = new Date();
  const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const f = path.join(SRC, 'docs', 'reports', '内容抽查-' + stamp + '.csv');
  const cell = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  fs.writeFileSync(f, '\ufeff' + '站点,网址,落地网址,标题,判定,匹配到的词,正文片段\n' +
    rows.map(r => [r.name, r.url, r.final, r.title, r.verdict, r.hit.join('|'), r.body].map(cell).join(',')).join('\n') + '\n', 'utf8');
  console.log('\n清单 -> ' + path.relative(SRC, f));

  ws.close(); ch.kill(); await sleep(400);
  try { fs.rmSync(PROF, { recursive: true, force: true }); } catch (e) { }
  process.exit(0);
})();
