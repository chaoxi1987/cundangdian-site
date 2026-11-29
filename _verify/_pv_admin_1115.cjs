/* 后台「文章分类排序」真界面确认（2026-11-15，一次性出图工具）
   8126 静态服务指向 网站项目/ 根目录；iframe 载入 admin.html 后自动点「站长自填」页签，
   再截一张图，肉眼确认「排序」列与 ↑↓ 按钮在位。临时页跑完即删。 */
/* 8126 静态服务指向 网站项目/ 根目录。headless Chrome 没法真的「选项目文件夹」
   （File System Access API），所以用同源的 /data/config.json 填进 ADM.data.config，
   收起启动遮罩、点「站长自填」页签并滚到「文章分类」表。只为看清排序按钮，
   不改后台源码、不写任何数据。临时页跑完即删。 */
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.dirname(__dirname);
const BASE = 'http://127.0.0.1:8126';
const W = 1280, H = 1200, scale = 0.85;
const SHOT = path.join(PROJ, '..', '_verify', '预览-V3落地-后台分类排序-1115.png').replace(/\\/g, '/');
const TMP = path.join(PROJ, '__pv_admin.html');
const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;background:#fff}iframe{width:${W}px;height:${H}px;border:0;display:block}
#probe{font:16px/1.6 monospace;padding:8px 12px;background:#fffbe8;color:#2a2350;border-bottom:2px solid #33276e}</style>
<div id="probe">统计中…</div>
<iframe id="f" src="/admin.html"></iframe>
<script>
document.getElementById('f').addEventListener('load',function(){
  var d=this.contentDocument, w=this.contentWindow;
  fetch('/data/config.json').then(function(r){return r.json();}).then(function(cfg){
    if(w.ADM && w.ADM.data) w.ADM.data.config = cfg;
    var lock=d.getElementById('lock'); if(lock) lock.remove();
    var b=d.querySelector('[data-tab="settings"]'); if(b) b.click();
    setTimeout(function(){
      var hs=d.querySelectorAll('.adm-sub'), i, hit=null;
      for(i=0;i<hs.length;i++){ if(hs[i].textContent.indexOf('文章分类')>=0){hit=hs[i];break;} }
      if(hit) w.scrollTo(0, hit.getBoundingClientRect().top + w.scrollY - 20);
      var bs=d.querySelectorAll('[data-pcmove]'), up=0, down=0, du=0, dd=0;
      for(i=0;i<bs.length;i++){
        if(bs[i].dataset.dir==='-1'){up++; if(bs[i].disabled)du++;}
        else {down++; if(bs[i].disabled)dd++;}
      }
      document.getElementById('probe').textContent =
        '文章分类排序：↑ '+up+' 个 / ↓ '+down+' 个；置灰 上移 '+du+'（首行）、下移 '+dd+'（末行）；分类输入格 '+
        d.querySelectorAll('[data-pc]').length+' 个（每分类 2 个）';
    },1200);
  });
});
</script>`;
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-admin-'));
fs.writeFileSync(TMP, PAGE, 'utf8');
try {
  execFileSync(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars',
    '--user-data-dir=' + PROFILE,
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--force-device-scale-factor=' + scale,
    '--window-size=' + (W + 20) + ',' + (H + 20),
    '--virtual-time-budget=12000',
    '--screenshot=' + SHOT, BASE + '/__pv_admin.html'],
  { encoding: 'utf8', timeout: 90000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'] });
  console.log('后台截图 ->', SHOT);
} finally {
  try { fs.unlinkSync(TMP); } catch (e) {}
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (e) {}
}
