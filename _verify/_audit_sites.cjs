/* 站点体检（2026-11-13）：为「上线闸门」准备数据，只读不写。
   和 _linkcheck.cjs 的区别：
   - _linkcheck 只探 HEAD、8 秒、不跟随跳转，目的是提醒；
   - 这个真的要判断「这个站现在能不能用」，所以：
     * GET（有些站 HEAD 直接 403）
     * 跟随跳转（最多 5 跳，并记录最终落点）
     * 12 秒超时
     * 浏览器 UA（很多站反爬会按 UA 判）
   输出 docs/reports/站点体检-YYYY-MM-DD.csv + 分类汇总，不修改任何数据文件。

   用法：node _verify/_audit_sites.cjs [--limit 20] [--cat games] [--name 游民] */
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');

const SRC = path.basename(path.dirname(__dirname)) === '网站项目'
  ? path.dirname(__dirname)
  : path.join(__dirname, '..', '网站项目');
const OUT = path.join(SRC, 'docs', 'reports');
const TIMEOUT = 12000;
const CONCURRENCY = 10;
const MAX_HOP = 5;
const RETRY = 2;
/* 用真实浏览器 UA：不少站（掌机圈、咪咕）对非浏览器 UA 直接 400/403，
   那不是站坏了，是它不想给脚本看。 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function getOnce(url) {
  return new Promise(resolve => {
    let u;
    try { u = new URL(url); } catch (e) { resolve({ err: 'BADURL' }); return; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') { resolve({ err: 'BADURL' }); return; }
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.request(u, {
      method: 'GET',
      timeout: TIMEOUT,
      headers: {
        'user-agent': UA,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'accept-encoding': 'identity'
      },
      rejectUnauthorized: false
    }, res => {
      const loc = res.headers['location'] || '';
      /* body 不读，但如果一个字节都不收，很多服务器会当成提前断开；
         收一点再 destroy，足够判断状态码。 */
      let got = 0;
      res.on('data', c => { got += c.length; if (got > 4096) { res.destroy(); } });
      res.on('end', () => resolve({ code: res.statusCode, loc }));
      res.on('close', () => resolve({ code: res.statusCode, loc }));
      res.on('error', () => resolve({ code: res.statusCode, loc }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ err: 'TIMEOUT' }); });
    req.on('error', e => resolve({ err: e.code || e.message || 'ERR' }));
    req.end();
  });
}

/* 跟随跳转，返回最终状态码 + 最终网址 + 跳了几跳 */
async function probeOnce(url) {
  let cur = url;
  let hop = 0;
  const chain = [];
  while (hop <= MAX_HOP) {
    const r = await getOnce(cur);
    if (r.err) return { code: r.err, final: cur, hop, chain };
    if (r.code >= 300 && r.code < 400 && r.loc) {
      let next;
      try { next = new URL(r.loc, cur).toString(); } catch (e) { return { code: r.code, final: cur, hop, chain }; }
      chain.push(r.code + ' -> ' + next);
      cur = next;
      hop++;
      continue;
    }
    return { code: r.code, final: cur, hop, chain };
  }
  return { code: 'TOOMANY', final: cur, hop, chain };
}

/* 2026-11-13：并发 + 12 秒超时会让慢站、限流站假死（实测咪咕、格来、4Gamer
   单独跑都是 200，混在全量里就成了超时）。所以失败的再给两次机会，
   中间隔一会儿——「能连上但慢」不该被判成「站没了」。 */
async function probe(url) {
  let r = await probeOnce(url);
  for (let i = 0; i < RETRY && bucket(r) !== '正常' && bucket(r) !== '拦截'; i++) {
    await new Promise(res => setTimeout(res, 1500 + i * 1500));
    const again = await probeOnce(url);
    /* 重试只要拿到更好看的结果就采用（正常/拦截 > 其它） */
    const rank = x => (bucket(x) === '正常' ? 2 : bucket(x) === '拦截' ? 1 : 0);
    if (rank(again) >= rank(r)) r = again;
    if (rank(r) === 2) break;
  }
  return r;
}

/* 分类：要能直接拿去做「标 review / 人工看 / 疑似失效」的判断 */
function bucket(r) {
  const c = r.code;
  if (c === 'TIMEOUT') return '超时';
  if (c === 'BADURL') return '网址错';
  if (c === 'TOOMANY') return '跳转死循环';
  if (typeof c === 'string') return '连不上';
  if (c >= 200 && c < 300) return '正常';
  if (c === 403 || c === 401 || c === 429) return '拦截';   // WAF/反爬/限流：站活着
  if (c === 404 || c === 410) return '不存在';
  if (c === 500 || c === 502 || c === 503 || c === 504) return '服务端错';
  if (c >= 300 && c < 400) return '跳转';                    // 到 5 跳上限还没落定
  return '其它 ' + c;
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

(async function main() {
  const arg = k => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : ''; };
  const limit = parseInt(arg('--limit') || '0', 10) || 0;
  const onlyCat = arg('--cat');
  const onlyName = arg('--name');

  const sitesFile = path.join(SRC, 'data', 'sites.json');
  const sd = JSON.parse(fs.readFileSync(sitesFile, 'utf8'));
  let sites = sd.sites || [];
  if (onlyCat) sites = sites.filter(s => s.cat === onlyCat);
  if (onlyName) sites = sites.filter(s => String(s.name).indexOf(onlyName) > -1);
  if (limit) sites = sites.slice(0, limit);

  const t0 = Date.now();
  const results = new Array(sites.length);
  let idx = 0;
  async function worker() {
    while (idx < sites.length) {
      const i = idx++;
      const s = sites[i];
      const st = Date.now();
      let r;
      try { r = await probe(s.url); }
      catch (e) { r = { code: 'ERR', final: s.url, hop: 0, chain: [] }; }
      results[i] = {
        name: s.name, cat: s.cat, status: s.status, access: s.access,
        url: s.url, code: r.code, final: r.final, hop: r.hop,
        kind: bucket(r), ms: Date.now() - st,
        moved: r.final.replace(/\/$/, '') !== s.url.replace(/\/$/, '')
      };
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, sites.length) }, worker));

  const by = {};
  results.forEach(r => { by[r.kind] = (by[r.kind] || 0) + 1; });
  const secs = Math.round((Date.now() - t0) / 1000);

  console.log('站点体检：' + results.length + ' 个站，耗时 ' + secs + ' 秒');
  Object.keys(by).sort((a, b) => by[b] - by[a]).forEach(k => {
    console.log('  ' + k + '：' + by[k]);
  });

  const bad = results.filter(r => ['超时', '连不上', '不存在', '服务端错', '跳转死循环', '网址错'].indexOf(r.kind) > -1);
  if (bad.length) {
    console.log('\n需要人工看的（' + bad.length + ' 条）：');
    bad.forEach(r => console.log('  - [' + r.kind + '] ' + r.name + '  ' + r.url + '  (' + r.code + ')'));
  }

  const moved = results.filter(r => r.moved && r.kind === '正常');
  if (moved.length) {
    console.log('\n跳转后换了网址的（' + moved.length + ' 条，建议顺手更新 url）：');
    moved.forEach(r => console.log('  - ' + r.name + '\n      旧 ' + r.url + '\n      新 ' + r.final));
  }

  fs.mkdirSync(OUT, { recursive: true });
  const d = new Date();
  const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const head = '站点,分类,当前status,当前access,结果,状态码,跳数,耗时ms,网址,最终网址';
  const lines = results.map(r => [r.name, r.cat, r.status, r.access, r.kind, r.code, r.hop, r.ms, r.url, r.final].map(csvCell).join(','));
  const f = path.join(OUT, '站点体检-' + stamp + '.csv');
  fs.writeFileSync(f, '\ufeff' + head + '\n' + lines.join('\n') + '\n', 'utf8');
  console.log('\n清单 -> ' + path.relative(SRC, f));
})();
