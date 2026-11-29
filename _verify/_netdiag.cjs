/* 网络可达性分层诊断：区分「站挂了」和「本机网络到不了」。
   对每个网址分三步测：
     ① DNS 能不能解析
     ② TCP 443/80 能不能连上
     ③ TLS 握手能不能完成
   三者都在、只是 HTTP 慢 → 站慢；
   TCP 通则 TLS 失败 → 疑似 SNI 干扰 / 中间设备（站在，是本机网络的问题）；
   DNS 失败或 TCP 连不上 → 本机到不了（不代表站挂）。
   用法：node _verify/_netdiag.cjs <url> [url...] */
const net = require('net');
const tls = require('tls');
const dns = require('dns');

function tcp(host, port, timeout) {
  return new Promise(resolve => {
    const s = new net.Socket();
    const t0 = Date.now();
    let done = false;
    const fin = ok => { if (done) return; done = true; s.destroy(); resolve({ ok, ms: Date.now() - t0 }); };
    s.setTimeout(timeout);
    s.on('connect', () => fin(true));
    s.on('timeout', () => fin(false));
    s.on('error', () => fin(false));
    s.connect(port, host);
  });
}

function handshake(host, port, timeout) {
  return new Promise(resolve => {
    const t0 = Date.now();
    let done = false;
    const fin = (ok, note) => { if (done) return; done = true; resolve({ ok, ms: Date.now() - t0, note: note || '' }); };
    let sock;
    try {
      sock = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout }, () => {
        const cert = sock.getPeerCertificate();
        fin(true, cert && cert.subject ? cert.subject.CN : '');
        sock.destroy();
      });
    } catch (e) { fin(false, e.message); return; }
    sock.setTimeout(timeout);
    sock.on('timeout', () => { fin(false, 'TLS 超时'); sock.destroy(); });
    sock.on('error', e => { fin(false, e.code || e.message); sock.destroy(); });
  });
}

(async function main() {
  const urls = process.argv.slice(2);
  if (!urls.length) { console.log('用法: node _verify/_netdiag.cjs <url> [url...]'); process.exit(0); }
  for (const raw of urls) {
    let u;
    try { u = new URL(raw); } catch (e) { console.log(raw + '  网址格式错'); continue; }
    const host = u.hostname;
    const port = u.protocol === 'https:' ? 443 : 80;
    const d = await new Promise(r => dns.lookup(host, (e, a) => r(e ? '' : a)));
    const t = d ? await tcp(host, port, 8000) : { ok: false, ms: 0 };
    const h = t.ok && port === 443 ? await handshake(host, port, 10000) : { ok: false, ms: 0, note: '' };

    let verdict;
    if (!d) verdict = 'DNS 解析不出来（本机到不了）';
    else if (!t.ok) verdict = 'TCP ' + port + ' 连不上（本机到不了，不代表站挂）';
    else if (port === 443 && !h.ok) verdict = 'TCP 通但 TLS 握手失败（疑似网络干扰，站大概率是好的）';
    else verdict = '网络层完全通 → 慢/慢响应属于站自己的问题';

    console.log(raw);
    console.log('   DNS      : ' + (d || '失败'));
    console.log('   TCP ' + port + '   : ' + (t.ok ? '通 ' + t.ms + 'ms' : '失败 ' + t.ms + 'ms'));
    if (port === 443) console.log('   TLS      : ' + (h.ok ? '通 ' + h.ms + 'ms' : '失败 ' + h.ms + 'ms ' + (h.note || '')));
    console.log('   结论     : ' + verdict);
  }
})();
