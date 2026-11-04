/* 外链存活抽查：并发 HEAD/GET，只报告，不改数据 */
const fs = require('fs');
const path = require('path');
const sites = require('../sites.json').sites;

const CONC = 10;
const TIMEOUT = 9000;

async function probe(s) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT);
  const started = Date.now();
  try {
    let r = await fetch(s.url, {
      redirect: 'follow',
      signal: ctl.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
        accept: 'text/html,application/xhtml+xml',
        range: 'bytes=0-2047',
      },
    });
    if (r.status === 405 || r.status === 501) {
      r = await fetch(s.url, { redirect: 'follow', signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 Chrome/126' } });
    }
    return { id: s.id, name: s.name, cat: s.cat, url: s.url, status: r.status, final: r.url, ms: Date.now() - started };
  } catch (e) {
    const msg = e.name === 'AbortError' ? 'TIMEOUT' : (e.cause && e.cause.code) || e.code || e.message;
    return { id: s.id, name: s.name, cat: s.cat, url: s.url, status: 0, err: String(msg), ms: Date.now() - started };
  } finally {
    clearTimeout(t);
  }
}

(async () => {
  const out = [];
  let i = 0;
  async function worker() {
    while (i < sites.length) {
      const s = sites[i++];
      const r = await probe(s);
      out.push(r);
      process.stdout.write('.');
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));
  fs.writeFileSync(path.join(__dirname, 'linkcheck.json'), JSON.stringify(out, null, 1));
  const bad = out.filter((r) => r.status === 0 || r.status >= 400);
  console.log('\n总', out.length, '异常', bad.length);
  for (const r of bad) console.log(r.status || r.err, r.cat, r.name, r.url);
})();
