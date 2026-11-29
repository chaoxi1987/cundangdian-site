const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const SRC = path.resolve(__dirname, '..');
const BIN = /\.(woff2?|png|jpe?g|gif|webp|ico)$/i;
/* 跟 生成网站.html 的 SKIP 保持一致：build 用不到的东西不读 */
const SKIP = new Set(['dist', '.git', 'node_modules', '.workbuddy', 'backup', 'docs', '贴图工具']);
function walk(d, b, a) {
  for (const n of fs.readdirSync(d)) {
    if (!b && SKIP.has(n)) continue;
    if (n.charAt(0) === '.' && n !== '.htaccess') continue;
    const f = path.join(d, n), r = b ? b + '/' + n : n;
    const st = fs.statSync(f);
    if (st.isDirectory()) walk(f, r, a);
    else a[r] = BIN.test(n) ? new Uint8Array(fs.readFileSync(f)) : fs.readFileSync(f, 'utf8');
  }
  return a;
}
const src = walk(SRC, '', {});
const mod = require(path.join(SRC, 'tools', 'build.js'));
const r = mod.build(src);
console.log('错误', r.report.errors.length, '警告', r.report.warnings.length,
  '信息', (r.report.infos || []).length, '文件', r.report.stats.files);
if (r.report.errors.length) r.report.errors.slice(0, 20).forEach(e => console.log('  ✗', e));
r.report.warnings.slice(0, 25).forEach(e => console.log('  !', e));
(r.report.infos || []).slice(0, 25).forEach(e => console.log('  i', e));
if (!process.argv[2]) {
  const dist = path.join(SRC, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  for (const o of r.outputs) {
    const p = path.join(dist, o.path);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    if (o.bytes) fs.writeFileSync(p, Buffer.from(o.bytes)); else fs.writeFileSync(p, o.text);
  }
  /* 2026-11-05：自定义页删掉之后，dist 里的旧页面以前不会自动消失（站长以为删了页还在线）。
     现在构建成功（0 错误）就把多余产物清掉。
     安全做法：先写完所有产物再删；只删文件不硬删目录；每个删除单独 try，
     拦不住就跳过并如实报出来，绝不把 dist 清空。 */
  const want = new Set(r.outputs.map(o => o.path.replace(/\\/g, '/')));
  const extra = [];
  (function scan(d, b) {
    for (const n of fs.readdirSync(d)) {
      const f = path.join(d, n), rel = b ? b + '/' + n : n;
      if (fs.statSync(f).isDirectory()) scan(f, rel);
      else if (!want.has(rel)) extra.push({ rel, f });
    }
  })(dist, '');
  if (extra.length) {
    if (r.report.errors.length) {
      console.log('dist 里有 ' + extra.length + ' 个多余文件（这次有错误，没删，改完再生成会自动清）：' + extra.slice(0, 8).map(e => e.rel).join(', '));
    } else {
      let ok = 0, bad = [];
      for (const e of extra) {
        try { fs.unlinkSync(e.f); ok++; } catch (err) { bad.push(e.rel); }
      }
      // 顺手把空目录收掉（只收空的，非空说明还有东西，留着）
      (function prune(d) {
        for (const n of fs.readdirSync(d)) {
          const f = path.join(d, n);
          if (fs.statSync(f).isDirectory()) {
            prune(f);
            try { if (!fs.readdirSync(f).length) fs.rmdirSync(f); } catch (err) {}
          }
        }
      })(dist);
      console.log('清掉 ' + ok + ' 个多余产物' + (bad.length ? '；删不掉的 ' + bad.length + ' 个：' + bad.slice(0, 5).join(', ') : ''));
    }
  }
  /* 复核清单不再进发布目录（v1.3 R8），落到项目 docs/reports/ 给自己看 */
  if (r.report.csv) {
    const rep = path.join(SRC, 'docs', 'reports');
    fs.mkdirSync(rep, { recursive: true });
    fs.writeFileSync(path.join(rep, '链接复核清单.csv'), r.report.csv);
    console.log('复核清单 -> docs/reports/链接复核清单.csv');
  }
  console.log('已写入 dist');

  /* 2026-11-03（5.16 B3）：链接巡检后置跑，一次构建就能看到「正常 / 403 / 异常」汇总，
     异常清单落 docs/reports/。
     外链抖动是常态，所以巡检只是提醒：跑挂了、网络不通、发现一堆坏链，
     都不许中断构建 —— 构建是本地的，不该被别人的服务器带偏。
     想跳过：SKIP_LINKCHECK=1 node build.cjs */
  const lc = path.join(__dirname, '_linkcheck.cjs');
  if (process.env.SKIP_LINKCHECK !== '1' && fs.existsSync(lc)) {
    try {
      execFileSync(process.execPath, [lc], { stdio: 'inherit', cwd: __dirname, timeout: 300000 });
    } catch (e) {
      console.log('链接巡检没跑完（不影响构建）：' + ((e && e.message) || e));
    }
  }
}
