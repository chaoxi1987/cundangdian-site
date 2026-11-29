// 2026-11-13 DOM 取证：热门角标真实渲染验证（不靠看图）
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pvdom_'));
const target = process.argv[2] || 'week/pc/index.html';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const html = '<!doctype html><meta charset="utf-8">' +
  '<script>location.replace("http://127.0.0.1:8125/' + target + '")</script>';
fs.writeFileSync(path.join(tmp, 'p.html'), html);
try {
  const out = execFileSync(CHROME, [
    '--headless=new', '--disable-gpu',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--user-data-dir=' + tmp,
    '--dump-dom', '--virtual-time-budget=8000',
    path.join(tmp, 'p.html'),
  ], { timeout: 30000, encoding: 'utf8' });
  const m = out.match(/<tr class="deal-row">[\s\S]*?deal-hot[\s\S]*?<\/tr>/);
  console.log(m ? m[0].slice(0, 700) : 'NO HOT ROW');
  console.log('hot count:', (out.match(/deal-hot/g) || []).length);
} catch (e) {
  console.log('ERR', String(e.message).slice(0, 200));
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
}
