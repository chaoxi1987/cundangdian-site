const fs = require('fs');
const p = 'F:/AI/网站/网站项目/_verify/_make_logo.py';
console.log('--- _make_logo.py 前 4 行 ---');
console.log(fs.readFileSync(p, 'utf8').split('\n').slice(0, 4).join('\n'));
console.log('--- src/img 下以 logo 开头的 ---');
for (const f of fs.readdirSync('F:/AI/网站/网站项目/src/img')) {
  if (f.startsWith('logo')) {
    const full = 'F:/AI/网站/网站项目/src/img/' + f;
    const st = fs.statSync(full);
    console.log(' ', f, st.isDirectory() ? 'DIR' : st.size + 'B');
  }
}
