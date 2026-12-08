/* 外链巡检：逐个站点探一下还在不在
   汇总分三类：正常 / 403 / 异常。
   —— 403 单独拎出来，是因为很多站点挂 WAF 或禁 HEAD，403 不等于站没了；
      真正要盯的是「连不上 / 超时 / 4xx 其它 / 5xx」。

   这个脚本永远以 0 退出，绝不中断构建：
   外链抖动是常态，构建是本地的，不该被别人的服务器带偏。
   用法：node _linkcheck.cjs            （正常跑）
         node _linkcheck.cjs --quiet    （只打汇总，不列明细） */
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');

/* 2026-11-13：本脚本同时存在于 网站\_verify 与 网站项目\_verify 两处，
   原来固定 path.join(__dirname,'..','网站项目')，搬到项目内会变成 网站项目\网站项目。 */
const SRC = path.basename(path.dirname(__dirname)) === '网站项目'
  ? path.dirname(__dirname)
  : path.join(__dirname, '..', '网站项目');
const OUT = path.join(SRC, 'docs', 'reports');
const TIMEOUT = 15000;
const CONCURRENCY = 12;
/* 2026-12-08：原来只用一种带 SavePointLinkCheck 标识的机器人 UA + 8 秒超时，
   掌机圈对机器人 UA 直接回 400、微软 DirectX 下载页要 10 秒以上，两个站从
   11-05 起被误报了 25 次和 27 次，异常清单里长期只有这两条，等于没有信噪比。
   但换成纯浏览器 UA 也不对：ReShade 挂在 Cloudflare 后面，看到「浏览器 UA 却
   不是浏览器」就回 503（默认 UA 和机器人 UA 都是 200）。
   所以两种 UA 都试，先拿到 2xx/3xx 的算正常；超时只试一次，不再换 UA 重来。 */
const UA_BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_BOT = 'Mozilla/5.0 (compatible; SavePointLinkCheck/1.0; +static-site-check)';
const UAS = [UA_BROWSER, UA_BOT];

function fetchOnce(url, method, ua) {
  return new Promise(resolve => {
    let u;
    try { u = new URL(url); } catch (e) { resolve({ code: 'BADURL', note: '网址格式不对' }); return; }
    const mod = u.protocol === 'https:' ? https : http;
    if (mod !== http && mod !== https) { resolve({ code: 'BADURL', note: '不是 http(s)' }); return; }
    const req = mod.request(u, {
      method: method,
      timeout: TIMEOUT,
      headers: { 'user-agent': ua, accept: '*/*' },
      rejectUnauthorized: false
    }, res => {
      res.resume();
      resolve({ code: res.statusCode, note: '' });
    });
    req.on('timeout', () => { req.destroy(); resolve({ code: 'TIMEOUT', note: '超过 ' + (TIMEOUT / 1000) + ' 秒没响应' }); });
    req.on('error', e => { resolve({ code: 'ERR', note: e.code || e.message || '连不上' }); });
    req.end();
  });
}

function isOk(code) { return typeof code === 'number' && code >= 200 && code < 400; }

/* 每个 UA 先 HEAD 再 GET；任一次拿到 2xx/3xx 就收工。
   全部失败时按「403 > 具体状态码 > 连不上/超时」挑一条最能说明问题的。 */
async function probe(url) {
  const tries = [];
  for (const ua of UAS) {
    for (const method of ['HEAD', 'GET']) {
      const r = await fetchOnce(url, method, ua);
      if (r.code === 'BADURL') return r;
      if (isOk(r.code)) return r;
      tries.push(r);
      if (r.code === 'TIMEOUT') return r;
    }
  }
  const f403 = tries.find(r => r.code === 403);
  if (f403) return f403;
  const num = tries.find(r => typeof r.code === 'number');
  if (num) return num;
  const err = tries.find(r => r.code === 'ERR');
  return err || tries[tries.length - 1];
}

function bucket(code) {
  if (typeof code === 'number' && code >= 200 && code < 400) return '正常';
  if (code === 403) return '403';
  return '异常';
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

(async function main() {
  const quiet = process.argv.indexOf('--quiet') > -1;
  /* 2026-11-05：站表早就搬进 data/ 了，别再去项目根目录找那个老位置。
     找不到、读坏了都只打一句人话然后正常收工 —— 巡检是提醒，不是闸门，绝不拖垮构建。 */
  const sitesFile = path.join(SRC, 'data', 'sites.json');
  if (!fs.existsSync(sitesFile)) {
    console.log('链接巡检跳过：找不到 ' + sitesFile + '（站表现在放在 data/ 里）');
    process.exit(0);
  }
  let sd;
  try { sd = JSON.parse(fs.readFileSync(sitesFile, 'utf8')); }
  catch (e) {
    console.log('链接巡检跳过：' + sitesFile + ' 读不出来（' + (e && e.message || e) + '）');
    process.exit(0);
  }
  const sites = (sd.sites || []);
  const t0 = Date.now();

  const results = new Array(sites.length);
  let idx = 0;
  async function worker() {
    while (idx < sites.length) {
      const i = idx++;
      const s = sites[i];
      let r;
      try { r = await probe(s.url); }
      catch (e) { r = { code: 'ERR', note: String(e && e.message || e) }; }
      results[i] = { name: s.name, cat: s.cat, url: s.url, code: r.code, note: r.note || '', kind: bucket(r.code) };
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, sites.length) }, worker));

  const ok = results.filter(r => r.kind === '正常');
  const forbidden = results.filter(r => r.kind === '403');
  const bad = results.filter(r => r.kind === '异常');
  const secs = Math.round((Date.now() - t0) / 1000);

  console.log('链接巡检：正常 ' + ok.length + ' / 403 ' + forbidden.length + ' / 异常 ' + bad.length +
    '（共 ' + results.length + ' 个站，耗时 ' + secs + ' 秒）');
  if (!quiet && bad.length) {
    console.log('  异常清单：');
    bad.slice(0, 12).forEach(r => console.log('   - ' + r.name + '（' + r.code + (r.note ? '，' + r.note : '') + '）'));
    if (bad.length > 12) console.log('   …… 还有 ' + (bad.length - 12) + ' 条，见 CSV');
  }

  fs.mkdirSync(OUT, { recursive: true });
  const day = new Date();
  const stamp = day.getFullYear() + '-' + String(day.getMonth() + 1).padStart(2, '0') + '-' + String(day.getDate()).padStart(2, '0');
  const head = '站点,分类,结果,状态码,网址,备注';
  const lines = results.map(r => [r.name, r.cat, r.kind, r.code, r.url, r.note].map(csvCell).join(','));
  const allFile = path.join(OUT, '链接巡检-' + stamp + '.csv');
  fs.writeFileSync(allFile, '﻿' + head + '\n' + lines.join('\n') + '\n', 'utf8');
  const badFile = path.join(OUT, '链接异常-' + stamp + '.csv');
  fs.writeFileSync(badFile, '﻿' + head + '\n' + bad.map(r => [r.name, r.cat, r.kind, r.code, r.url, r.note].map(csvCell).join(',')).join('\n') + '\n', 'utf8');
  console.log('巡检清单 -> docs/reports/链接巡检-' + stamp + '.csv（异常 ' + bad.length + ' 条另存 链接异常-' + stamp + '.csv）');

  process.exit(0);
})();
