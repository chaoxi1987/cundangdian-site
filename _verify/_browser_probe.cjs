/* 用真实 Chrome 打开几个站在「本机 Node/curl 打不开」清单里的网址，
   看浏览器里到底能不能出来。判断「站挂了」还是「脚本被拦了」只能靠它。
   用法：node _verify/_browser_probe.cjs <url> [url...] */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(os.homedir(), 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe')
].find(p => fs.existsSync(p));
if (!CHROME) { console.log('找不到 Chrome'); process.exit(1); }

const PORT = 9341 + Math.floor(Math.random() * 200);
const PROF = path.join(os.tmpdir(), '_bp_' + Date.now());

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function jsonList() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const j = await r.json();
      const p = j.find(t => t.type === 'page');
      if (p) return p;
    } catch (e) { }
    await sleep(250);
  }
  return null;
}

(async () => {
  const urls = process.argv.slice(2);
  const ch = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run',
    '--disable-features=Translate', '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + PROF, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore'] });

  const page = await jsonList();
  if (!page) { console.log('CDP 起不来'); ch.kill(); process.exit(1); }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const send = (method, params) => new Promise(res => {
    const mid = ++id;
    pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  });
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
  });

  await send('Page.enable');
  await send('Network.enable');

  for (const u of urls) {
    /* 先收集主文档响应码 */
    let status = null, errText = '';
    const handler = ev => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Network.responseReceived' && m.params.type === 'Document') {
        status = m.params.response.status;
      }
      if (m.method === 'Network.loadingFailed' && m.params.type === 'Document') {
        errText = m.params.errorText || '';
      }
    };
    ws.addEventListener('message', handler);

    await send('Page.navigate', { url: u });
    await sleep(7000);
    const r = await send('Runtime.evaluate', {
      expression: 'JSON.stringify({t:document.title,l:location.href,body:(document.body?document.body.innerText:"").slice(0,120)})',
      returnByValue: true
    });
    ws.removeEventListener('message', handler);
    let d = {};
    try { d = JSON.parse((r.result && r.result.value) || '{}'); } catch (e) { }

    console.log(u);
    console.log('   状态码 : ' + (status === null ? '没有响应（' + (errText || '未知') + '）' : status));
    console.log('   标题   : ' + (d.t || ''));
    console.log('   正文   : ' + String(d.body || '').replace(/\s+/g, ' ').slice(0, 100));
  }

  ws.close();
  ch.kill();
  await sleep(400);
  try { fs.rmSync(PROF, { recursive: true, force: true }); } catch (e) { }
  process.exit(0);
})();
