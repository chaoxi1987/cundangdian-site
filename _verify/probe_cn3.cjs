/* 探活一批候选中文站：只报告状态码，不改数据 */
const https = require('https');
const http = require('http');
const { URL } = require('url');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36';

const list = [
  ['天极网', 'https://www.yesky.com/'],
  ['IT之家', 'https://www.ithome.com/'],
  ['远景论坛', 'https://bbs.pcbeta.com/'],
  ['IT天空', 'https://www.itsk.com/'],
  ['微PE', 'https://www.wepe.com.cn/'],
  ['杉果', 'https://www.sonkwo.com/'],
  ['游侠网', 'https://www.ali213.net/'],
  ['3DM', 'https://www.3dmgame.com/'],
  ['游民星空', 'https://www.gamersky.com/'],
  ['机核', 'https://www.gcores.com/'],
  ['游研社', 'https://www.yystv.cn/'],
  ['indienova', 'https://indienova.com/'],
  ['奶牛关', 'https://cowlevel.net/'],
  ['恩山无线', 'https://www.right.com.cn/'],
  ['快科技', 'https://www.mydrivers.com/'],
  ['中关村在线', 'https://www.zol.com.cn/'],
  ['太平洋电脑网', 'https://www.pconline.com.cn/'],
  ['超能网', 'https://www.expreview.com/'],
  ['Chiphell', 'https://www.chiphell.com/'],
  ['B站游戏区', 'https://www.bilibili.com/v/game/'],
  ['TapTap', 'https://www.taptap.cn/'],
  ['杉果社区', 'https://www.sonkwo.com/posts'],
  ['游侠攻略', 'https://gl.ali213.net/'],
  ['3DM 攻略', 'https://gl.3dmgame.com/']
];

function probe(url) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(url); } catch (e) { return resolve({ url, code: 'BADURL' }); }
    const mod = u.protocol === 'http:' ? http : https;
    const req = mod.get(url, {
      headers: { 'User-Agent': UA, 'Accept': 'text/html,*/*' },
      timeout: 9000
    }, (res) => {
      res.resume();
      resolve({ url, code: res.statusCode, loc: res.headers.location || '' });
    });
    req.on('timeout', () => { req.destroy(); resolve({ url, code: 'TIMEOUT' }); });
    req.on('error', (e) => resolve({ url, code: 'ERR ' + (e.code || e.message) }));
  });
}

(async () => {
  for (const [name, url] of list) {
    const r = await probe(url);
    console.log([name, r.code, r.loc ? '→ ' + r.loc : '', url].join('\t'));
  }
})();
