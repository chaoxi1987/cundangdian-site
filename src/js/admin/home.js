/* 总览页（MUSE 执行文件 5.2 的第一个区）
   打开后台先看到这一屏：现在有多少站、数据都放在哪、下一步该做什么。 */
(function (global) {
  'use strict';
  var ADM = global.ADM;
  var $ = ADM.$, esc = ADM.esc;

  function num(n) { return n == null ? '—' : String(n); }

  function render() {
    var box = $('#homePane');
    if (!box) return;

    var sites = (ADM.data.sites && ADM.data.sites.sites) || [];
    var cats = (ADM.data.categories && ADM.data.categories.categories) || [];
    var tools = (ADM.data.tools && ADM.data.tools.tools) || [];
    var pro = (ADM.data.tools && ADM.data.tools.pro) || [];
    var cpus = (ADM.data.hardware && ADM.data.hardware.cpus) || [];
    var gpus = (ADM.data.hardware && ADM.data.hardware.gpus) || [];
    var hhs = (ADM.data.handhelds && ADM.data.handhelds.handhelds) || [];

    var statCards = [
      ['站点', num(sites.length), '个'],
      ['一级分类', num(cats.length), '个'],
      ['站内工具', num(tools.length), '个主推'],
      ['硬件天梯', num(cpus.length + gpus.length), '条'],
      ['掌机', num(hhs.length), '台']
    ].map(function (c) {
      return '<div class="home-stat px-frame"><span class="home-stat__n">' + esc(c[1]) + '</span>' +
        '<span class="home-stat__l">' + esc(c[0]) + ' · ' + esc(c[2]) + '</span></div>';
    }).join('');

    var files = [
      ['data/sites.json', '站点 + 网址 + 分类 + 二级'],
      ['data/categories.json', '一级分类、二级分组、顺序'],
      ['data/tools.json', '站内工具定义 + 外链工具'],
      ['data/handhelds.json', '掌机参数'],
      ['data/hardware.json', 'CPU / 显卡天梯'],
      ['data/config.json', '站名、域名、ICP、推荐位、广告位'],
      ['content/blog/*.md', '文章'],
      ['pages/*.md', '固定页；pages/custom/*.md 是新建的页'],
      ['生成网站.html', '生成器（浏览器里打开，点「生成网站」）']
    ].map(function (f) {
      return '<tr><td><code>' + esc(f[0]) + '</code></td><td>' + esc(f[1]) + '</td></tr>';
    }).join('');

    var steps = [
      ['改数据', '在下面的页签里改站点、分类、文章、掌机。改完点「保存」。'],
      ['生成', '打开 <code>生成网站.html</code>，点「生成网站」。有错会拦住，不生成。'],
      ['本地预览', '生成完用浏览器打开 <code>dist/index.html</code>，手机和电脑都看一遍。'],
      ['打包上传', '把整个 <code>dist/</code> 压成 zip 传服务器，解压覆盖。']
    ].map(function (s, i) {
      return '<div class="home-step px-frame"><span class="home-step__n ui">' + (i + 1) + '</span>' +
        '<div><b>' + esc(s[0]) + '</b><p class="adm-muted">' + s[1] + '</p></div></div>';
    }).join('');

    box.innerHTML =
      '<h2 class="adm-sub">现在有什么</h2>' +
      '<div class="home-stats">' + statCards + '</div>' +

      '<h2 class="adm-sub adm-sub--gap">数据都放在哪</h2>' +
      '<table class="home-table"><tbody>' + files + '</tbody></table>' +

      '<h2 class="adm-sub adm-sub--gap">固定的四步</h2>' +
      '<div class="home-steps">' + steps + '</div>' +

      '<h2 class="adm-sub adm-sub--gap">生成前先看一眼</h2>' +
      '<div class="home-issues">' +
        '<div class="issue' + (ADM.errors.length ? ' issue--bad' : '') + '">' +
          '错误 ' + ADM.errors.length + ' 条' + (ADM.errors.length ? '（必须改完才能保存）' : '（没有）') + '</div>' +
        '<div class="issue' + (ADM.warnings.length ? ' issue--warn' : '') + '">' +
          '提示 ' + ADM.warnings.length + ' 条（可以不管，建议看一眼）</div>' +
      '</div>' +
      '<div class="adm-acts">' +
        '<a class="px-btn px-frame" href="生成网站.html" target="_blank">打开生成器 ↗</a>' +
        '<button type="button" class="px-btn px-frame px-btn--primary" id="homeSave">保存</button>' +
      '</div>' +
      '<p class="adm-hint">生成器会检查：网址重复、分类计数、图标文件在不在、链接是不是 https、二级数量对不对。不过就不生成。</p>';

    var save = $('#homeSave');
    if (save) save.addEventListener('click', function () { ADM.save(); });
  }

  ADM.onTab('home', render);
})(window);
