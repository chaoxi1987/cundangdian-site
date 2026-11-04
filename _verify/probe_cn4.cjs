const https = require('https');
const http = require('http');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36';
const list = [
  ['极客湾', 'https://www.geekerwan.com/'],
  ['无忧启动', 'https://www.wuyou.net/'],
  ['恩山无线论坛', 'https://www.right.com.cn/forum/'],
  ['电脑爱好者', 'https://www.cfan.com.cn/'],
  ['泡泡网', 'https://www.pcpop.com/'],
  ['硬件茶谈', 'https://www.hardwaretalk.cn/'],
  ['软媒魔方', 'https://mofang.ruanmei.com/'],
  ['火绒安全', 'https://www.huorong.cn/'],
  ['Dism++', 'https://www.chuyu.me/'],
  ['优启通', 'https://www.itsk.com/thread-414060-1-1.html'],
  ['游戏动力', 'https://www.gamersky.com/'],
  ['篝火营地', 'https://www.gamer.cn/'],
  ['VGTIME', 'https://www.vgtime.com/'],
  ['电玩巴士', 'https://www.tgbus.com/'],
  ['掌机迷', 'https://www.zhangjimi.com/'],
  ['游侠攻略库', 'https://gl.ali213.net/']
];
function probe(url) {
  return new Promise((resolve) => {
    let u; try { u = new URL(url); } catch (e) { return resolve({ code: 'BADURL' }); }
    const mod = u.protocol === 'http:' ? http : https;
    const req = mod.get(url, { headers: { 'User-Agent': UA, Accept: 'text/html,*/*' }, timeout: 9000 }, (res) => {
      res.resume();
      resolve({ code: res.statusCode, loc: res.headers.location || '' });
    });
    req.on('timeout', () => { req.destroy(); resolve({ code: 'TIMEOUT' }); });
    req.on('error', (e) => resolve({ code: 'ERR ' + (e.code || e.message) }));
  });
}
(async () => {
  for (const [name, url] of list) {
    const r = await probe(url);
    console.log([name, r.code, r.loc ? '→ ' + r.loc : '', url].join('\t'));
  }
})();
