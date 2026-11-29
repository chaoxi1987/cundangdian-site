/* 候选站可达性体检：给还没收录的候选站探一遍「还在不在」
   —— 补站（D2 / D3）用。收录前先跑它，别靠印象加站。

   和 _linkcheck.cjs 同一套判定：HEAD 不支持就退回 GET；403 单独归类
   （很多站挂 WAF 禁 HEAD，403 不等于站没了）；真正的异常是连不上 / 超时 / 4xx 其它 / 5xx。

   用法：
     node _cand_check.cjs                      读 _verify/_cands.txt
     node _cand_check.cjs 别的.txt
     node _cand_check.cjs --quiet              只打汇总

   _cands.txt 每行一个候选，格式：
     名称 网址            # 井号后面是备注，可省
     名称 网址 归类

   永远 exit 0：网络抖动不该让流程断掉。 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');

const TIMEOUT = 8000;
const CONCURRENCY = 10;
const UA = 'Mozilla/5.0 (compatible; SavePointCandCheck/1.0; +static-site-check)';

function fetchOnce(url, method) {
  return new Promise(resolve => {
    let u;
    try { u = new URL(url); } catch (e) { resolve({ code: 'BADURL', note: '网址格式不对' }); return; }
    const mod = u.protocol === 'https:' ? https : http;
    if (mod !== http && mod !== https) { resolve({ code: 'BADURL', note: '不是 http(s)' }); return; }
    const req = mod.request(u, {
      method: method,
      timeout: TIMEOUT,
      headers: { 'user-agent': UA, accept: '*/*' },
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

async function probe(url) {
  let r = await fetchOnce(url, 'HEAD');
  if (r.code === 405 || r.code === 501 || r.code === 'ERR') {
    const g = await fetchOnce(url, 'GET');
    if (!(g.code === 'ERR' && r.code !== 'ERR')) r = g;
  }
  return r;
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
  const args = process.argv.slice(2).filter(a => a !== '--quiet');
  const quiet = process.argv.indexOf('--quiet') > -1;
  const listFile = args[0] || path.join(__dirname, '_cands.txt');
  const PROJ = path.basename(path.dirname(__dirname)) === '网站项目'
    ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
  const OUT = path.join(PROJ, 'docs', 'reports');

  let raw;
  try { raw = fs.readFileSync(listFile, 'utf8'); }
  catch (e) { console.log('读不到候选表：' + listFile); process.exit(0); }

  const cands = [];
  raw.split(/\r?\n/).forEach(line => {
    const s = line.replace(/#.*$/, '').trim();
    if (!s) return;
    /* 站名可能带空格（Humble Bundle / Lossless Scaling），所以按「含 http 的那」切，
       切不动就是没填网址 —— 留给接手人标「待核」 */
    const m = s.match(/^(.*?)\s+(https?:\/\/\S+)\s*(.*)$/);
    if (m) cands.push({ name: m[1].trim(), url: m[2], cat: m[3].trim() });
    else cands.push({ name: s, url: '', cat: '' });
  });

  const results = new Array(cands.length);
  let idx = 0;
  async function worker() {
    while (idx < cands.length) {
      const i = idx++;
      const c = cands[i];
      let r;
      if (!c.url) r = { code: 'BADURL', note: '没填网址' };
      else {
        try { r = await probe(c.url); }
        catch (e) { r = { code: 'ERR', note: String(e && e.message || e) }; }
      }
      results[i] = { name: c.name, cat: c.cat, url: c.url, code: r.code, note: r.note || '', kind: bucket(r.code) };
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, cands.length) }, worker));

  const ok = results.filter(r => r.kind === '正常');
  const forbidden = results.filter(r => r.kind === '403');
  const bad = results.filter(r => r.kind === '异常');

  if (!quiet) {
    results.forEach(r => {
      console.log((r.kind === '正常' ? '  OK  ' : r.kind === '403' ? ' 403  ' : ' 异常  ') +
        (r.name + '                ').slice(0, 18) + (r.url + '                        ').slice(0, 34) +
        ' ' + r.code + (r.note ? '  ' + r.note : ''));
    });
  }
  console.log('候选体检：正常 ' + ok.length + ' / 403 ' + forbidden.length + ' / 异常 ' + bad.length +
    '（共 ' + results.length + ' 个候选）');
  if (bad.length) {
    console.log('  异常清单：');
    bad.forEach(r => console.log('   - ' + r.name + '（' + r.code + (r.note ? '，' + r.note : '') + '）'));
  }

  try {
    fs.mkdirSync(OUT, { recursive: true });
    const d = new Date();
    const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const head = '候选站,归类,结果,状态码,网址,备注';
    const lines = results.map(r => [r.name, r.cat, r.kind, r.code, r.url, r.note].map(csvCell).join(','));
    const f = path.join(OUT, '候选站可达性-' + stamp + '.csv');
    fs.writeFileSync(f, '\ufeff' + head + '\n' + lines.join('\n') + '\n', 'utf8');
    console.log('候选清单 -> docs/reports/候选站可达性-' + stamp + '.csv');
  } catch (e) {
    console.log('清单没写成（不影响结论）：' + e.message);
  }

  process.exit(0);
})();
