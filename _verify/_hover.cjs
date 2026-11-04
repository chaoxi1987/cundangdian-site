/* 用 CDP 真hover 一张站点卡并截图，验证 :hover 的实际观感 */
const fs = require('fs');
const { spawn } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = 'file:///F:/AI/网站/网站项目/dist/c/retro/index.html';
const OUT = 'F:/AI/网站/_verify/shots/hover.png';
const PORT = 9333;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars',
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=F:\\AI\\网站\\_verify\\chrome-prof-hover',
    '--window-size=1440,900', URL,
  ], { stdio: 'ignore' });

  let list = null;
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    try {
      list = await (await fetch('http://127.0.0.1:' + PORT + '/json')).json();
      if (list && list.length) break;
    } catch (e) { /* 还没起来 */ }
  }
  if (!list) throw new Error('CDP 没起来');
  const page = list.find((t) => t.type === 'page' && t.url.indexOf('dist/') >= 0) || list[0];

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  await new Promise((r) => ws.addEventListener('open', r));
  const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });

  await send('Page.enable');
  await sleep(1500);

  const box = await send('Runtime.evaluate', {
    expression: `(function(){var c=document.querySelectorAll('.site-card')[2];var r=c.getBoundingClientRect();return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2,name:c.querySelector('.site-card__name').textContent});})()`,
    returnByValue: true,
  });
  const pos = JSON.parse(box.result.result.value);
  console.log('目标卡:', pos.name, Math.round(pos.x), Math.round(pos.y));

  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x, y: pos.y, button: 'none' });
  await sleep(600);

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(OUT, Buffer.from(shot.result.data, 'base64'));
  console.log('已保存', OUT);

  ws.close();
  chrome.kill();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
