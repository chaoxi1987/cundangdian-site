const https = require('https');
const http = require('http');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

const list = [
  ['电玩巴士', 'https://www.tgbus.com/'],
  ['游戏时光', 'https://www.vgtime.com/'],
  ['17173', 'https://www.17173.com/'],
  ['Stage1st', 'https://stage1st.com/'],
  ['TapTap', 'https://www.taptap.cn/'],
  ['游戏葡萄', 'https://youxiputao.com/'],
  ['什么值得买', 'https://www.smzdm.com/'],
  ['OBS', 'https://obsproject.com/'],
  ['MSI Afterburner', 'https://www.msi.com/Landing/afterburner'],
  ['HWiNFO', 'https://www.hwinfo.com/'],
  ['篝火营地', 'https://www.gamer.cn/'],
  ['游迅网', 'https://www.yxdown.com/']
];

function probe(url) {
  return new Promise(resolve => {
    const mod = url.startsWith('https') ? https : http;
    const req = mod.request(url, {
      method: 'GET',
      headers: { 'user-agent': UA, 'accept-language': 'zh-CN,zh;q=0.9', accept: 'text/html,*/*' },
      timeout: 9000
    }, res => {
      const code = res.statusCode;
      let loc = res.headers.location || '';
      res.destroy();
      resolve({ code, loc });
    });
    req.on('timeout', () => { req.destroy(); resolve({ code: 'TIMEOUT' }); });
    req.on('error', e => resolve({ code: 'ERR', err: e.code || e.message }));
    req.end();
  });
}

(async () => {
  for (const [name, url] of list) {
    const r = await probe(url);
    console.log([name, url, r.code, r.loc, r.err || ''].join(' | '));
  }
})();
