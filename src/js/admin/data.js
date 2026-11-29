/* 硬件数据 / 掌机数据 两个页签：直接在表格里改，和生成器读同一份 JSON */
(function (global) {
  'use strict';
  var ADM = global.ADM;
  var $ = ADM.$, $$ = ADM.$$, esc = ADM.esc;
  var TIERS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'];
  var PARTS = ['cpu', 'gpu', 'mb', 'ram', 'ssd', 'psu', 'case'];
  var PART_LABEL = { cpu: 'CPU', gpu: '显卡', mb: '主板', ram: '内存', ssd: '硬盘', psu: '电源', case: '机箱散热' };

  function hw() { return ADM.data.hardware || {}; }

  /* 除了 CPU / 显卡，其余配件是「一堆同构对象」，用一张表描述就够 */
  var SIMPLE = [
    { key: 'mbs', label: '主板', fields: [['name', '芯片组', 150], ['socket', '接口', 100], ['mem', '内存', 80], ['form', '板型', 80], ['tier', '档位', 60]] },
    { key: 'mem', label: '内存', fields: [['name', '名称', 210], ['mem', '类型', 80], ['cap', '容量 GB', 80], ['sticks', '条数', 70]] },
    { key: 'ssd', label: '硬盘', fields: [['name', '名称', 210], ['kind', '类型', 90], ['cap', '容量 GB', 80]] },
    { key: 'psu', label: '电源', fields: [['name', '名称', 190], ['watt', '功率 W', 80], ['level', '认证', 130], ['atx3', 'ATX 3.1', 70]] },
    { key: 'coolers', label: '散热', fields: [['name', '名称', 200], ['cap', '解热 W', 80], ['kind', '形式', 80]] },
    { key: 'cases', label: '机箱', fields: [['name', '名称', 200], ['form', '支持板型', 90]] }
  ];
  var RULE_LABEL = {
    cpuBoost: 'CPU 动态余量倍数', gpuBoost: '显卡倍数', mbW: '主板与 USB 功耗 W',
    ramW: '每根内存 W', ssdW: '每块固态 W', hddW: '每块机械 W', fanW: '每个风扇 W',
    aioW: '水冷泵 W', factor: '总功耗冗余倍数', step: '向上取整步长 W', minW: '建议值下限 W',
    monitorShare: '显示器与外设占比', minTotal: '预算下限 元', maxTotal: '预算上限 元'
  };

  /* ---------------- 硬件 ---------------- */
  function renderHw() {
    var box = $('#dataHw');
    if (!box) return;
    var d = hw();
    d.cpus = d.cpus || [];
    d.gpus = d.gpus || [];

    var h = '<h3 class="adm-sub">CPU（' + d.cpus.length + '）</h3>' +
      '<p class="adm-hint">档位 T1–T8 是本站自己划的，只用来比高低。标称功耗填厂商标称的 TDP，最大功耗只填官方给出的 PL2 / PPT，单位 W，查不到就留空。接口要和主板一致，工具靠它查兼容性；核显决定不装显卡能否开机。</p>' +
      chipTable('cpus', d.cpus) +
      '<h3 class="adm-sub">显卡（' + d.gpus.length + '）</h3>' +
      '<p class="adm-hint">功耗填厂商标称的 TGP / TBP，显存填 GB。厂商建议或最低整机电源只在官方给过数字时填，没给就留空，工具会退回自己的估算；显存也只在有依据时填写。</p>' +
      chipTable('gpus', d.gpus);

    SIMPLE.forEach(function (s) {
      var list = d[s.key] || (d[s.key] = []);
      h += '<h3 class="adm-sub">' + s.label + '（' + list.length + '）</h3>' + simpleTable(s, list);
    });

    h += '<h3 class="adm-sub">预算分配比例</h3>' +
      '<p class="adm-hint">每种用途 7 项，加起来应该是 1.00。这里只分配金额，不自动选型号或容量；CPU、显卡、内存价格变化快，以实际成交价为准。</p>' +
      budgetTable();

    h += '<h3 class="adm-sub">估算参数</h3>' +
      '<p class="adm-hint">功耗估算和预算页共用这几个数，改完三个工具一起变。</p>' +
      '<div class="adm-grid3">' + ruleFields() + '</div>';

    h += '<div class="adm-acts"><button type="button" class="px-btn px-frame" id="hwAddCpu">加一颗 CPU</button>' +
      '<button type="button" class="px-btn px-frame" id="hwAddGpu">加一张显卡</button></div>';

    box.innerHTML = h;
    bindHw();
  }

  function simpleTable(s, list) {
    return '<table class="adm-table"><thead><tr>' +
      s.fields.map(function (f) { return '<th style="width:' + f[2] + 'px">' + f[1] + '</th>'; }).join('') +
      '<th style="width:36px"></th></tr></thead><tbody>' +
      list.map(function (x, i) {
        return '<tr data-sk="' + s.key + '" data-si="' + i + '">' +
          s.fields.map(function (f) {
            if (f[0] === 'atx3') {
              return '<td><input type="checkbox" data-sf="atx3"' + (x.atx3 ? ' checked' : '') + '></td>';
            }
            var num = f[0] === 'cap' || f[0] === 'watt' || f[0] === 'sticks';
            return '<td><input class="inp' + (num ? ' mono' : '') + '"' + (num ? ' type="number"' : '') +
              ' data-sf="' + f[0] + '" value="' + esc(x[f[0]] == null ? '' : x[f[0]]) + '"></td>';
          }).join('') +
          '<td><button type="button" class="mini mini--danger" data-sdel>×</button></td></tr>';
      }).join('') + '</tbody></table>' +
      '<div class="adm-acts"><button type="button" class="px-btn px-frame" data-sadd="' + s.key + '">加一条' + s.label + '</button></div>';
  }

  function ruleFields() {
    var d = hw();
    var out = '';
    ['psuRule', 'budgetMeta'].forEach(function (grp) {
      var o = d[grp] || {};
      Object.keys(o).forEach(function (k) {
        if (/^_/.test(k) || typeof o[k] !== 'number') return;
        out += '<label class="adm-field"><span>' + esc(RULE_LABEL[k] || k) + '</span>' +
          '<input class="inp mono" type="number" step="0.01" data-rule="' + grp + '.' + k + '" value="' + o[k] + '"></label>';
      });
    });
    return out;
  }

  function chipTable(key, list) {
    var isCpu = key === 'cpus';
    return '<table class="adm-table"><thead><tr>' +
      '<th style="width:150px">型号</th><th style="width:76px">品牌</th><th style="width:60px">档位</th>' +
      '<th style="width:68px">标称功耗 W</th>' +
      (isCpu ? '<th style="width:86px">最大功耗 W</th><th style="width:96px">接口</th><th style="width:52px">核显</th>'
        : '<th style="width:76px">建议电源</th><th style="width:72px">显存 GB</th>') +
      '<th style="width:80px">价格</th><th>来源</th><th style="width:84px">核验</th><th style="width:36px"></th>' +
      '</tr></thead><tbody>' +
      list.map(function (x, i) {
        return '<tr data-k="' + key + '" data-i="' + i + '">' +
          '<td><input class="inp" data-p="name" value="' + esc(x.name) + '"></td>' +
          '<td><input class="inp" data-p="brand" value="' + esc(x.brand || '') + '"></td>' +
          '<td><select class="inp" data-p="tier">' + TIERS.map(function (t) {
            return '<option' + (x.tier === t ? ' selected' : '') + '>' + t + '</option>';
          }).join('') + '</select></td>' +
          '<td><input class="inp mono" type="number" data-p="tdp" value="' + (x.tdp == null ? '' : x.tdp) + '"></td>' +
          (isCpu
            ? '<td><input class="inp mono" type="number" data-p="maxW" value="' + (x.maxW == null ? '' : x.maxW) + '" placeholder="空"></td>' +
              '<td><input class="inp mono" data-p="socket" value="' + esc(x.socket || '') + '" placeholder="AM5"></td>' +
              '<td><input type="checkbox" data-p="igpu" aria-label="核显"' + (x.igpu !== false ? ' checked' : '') + '></td>'
            : '<td><input class="inp mono" type="number" data-p="psuRec" value="' + (x.psuRec == null ? '' : x.psuRec) + '" placeholder="空"></td>' +
              '<td><input class="inp mono" type="number" data-p="vram" value="' + (x.vram == null ? '' : x.vram) + '" placeholder="空"></td>') +
          '<td><input class="inp mono" type="number" data-p="price" value="' + (x.price == null ? '' : x.price) + '" placeholder="空"></td>' +
          '<td><input class="inp mono" data-p="source" value="' + esc(x.source || '') + '"></td>' +
          '<td><input class="inp mono" data-p="verified" value="' + esc(x.verified || '') + '" placeholder="2026-11"></td>' +
          '<td><button type="button" class="mini mini--danger" data-del>×</button></td>' +
          '</tr>';
      }).join('') + '</tbody></table>';
  }

  function budgetTable() {
    var rules = (hw().budgetRules) || {};
    var keys = Object.keys(rules).filter(function (k) { return !/^_/.test(k) && typeof rules[k] === 'object'; });
    return '<table class="adm-table adm-table--num"><thead><tr><th style="width:110px">用途</th>' +
      PARTS.map(function (p) { return '<th>' + PART_LABEL[p] + '</th>'; }).join('') +
      '<th style="width:70px">合计</th></tr></thead><tbody>' +
      keys.map(function (k) {
        var r = rules[k];
        var sum = PARTS.reduce(function (m, p) { return m + (Number(r[p]) || 0); }, 0);
        return '<tr data-bk="' + k + '"><td>' + esc(r.label || k) + '</td>' +
          PARTS.map(function (p) {
            return '<td><input class="inp mono" type="number" step="0.01" min="0" max="1" data-bp="' + p + '" value="' +
              (r[p] == null ? '' : r[p]) + '"></td>';
          }).join('') +
          '<td class="sum' + (Math.abs(sum - 1) > 0.011 ? ' sum--bad' : '') + '">' + sum.toFixed(2) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  function bindHw() {
    var box = $('#dataHw');
    $$('[data-p]', box).forEach(function (inp) {
      inp.addEventListener('input', function () {
        var tr = inp.closest('tr');
        var list = hw()[tr.dataset.k] || [];
        var item = list[Number(tr.dataset.i)];
        if (!item) return;
        ADM.dirty = true;
        var v;
        if (inp.type === 'checkbox') v = inp.checked;
        else if (inp.type === 'number') v = inp.value === '' ? null : Number(inp.value);
        else v = inp.value;
        item[inp.dataset.p] = v;
      });
      inp.addEventListener('change', function () { ADM.dirty = true; });
    });

    $$('[data-del]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var tr = b.closest('tr');
        var key = tr.dataset.k;
        var list = hw()[key] || [];
        var item = list[Number(tr.dataset.i)];
        if (!item) return;
        if (!confirm('删掉「' + item.name + '」？')) return;
        ADM.snapshot('删除硬件：' + item.name);
        list.splice(Number(tr.dataset.i), 1);
        renderHw();
      });
    });

    $$('[data-bp]', box).forEach(function (inp) {
      inp.addEventListener('input', function () {
        var tr = inp.closest('tr');
        var r = hw().budgetRules[tr.dataset.bk];
        if (!r) return;
        ADM.dirty = true;
        r[inp.dataset.bp] = Number(inp.value) || 0;
        var sum = PARTS.reduce(function (m, p) { return m + (Number(r[p]) || 0); }, 0);
        var cell = $('.sum', tr);
        cell.textContent = sum.toFixed(2);
        cell.className = 'sum' + (Math.abs(sum - 1) > 0.011 ? ' sum--bad' : '');
      });
    });

    $$('[data-rule]', box).forEach(function (inp) {
      inp.addEventListener('input', function () {
        ADM.dirty = true;
        var p = inp.dataset.rule.split('.');
        hw()[p[0]] = hw()[p[0]] || {};
        hw()[p[0]][p[1]] = Number(inp.value) || 0;
      });
    });

    /* 主板 / 内存 / 硬盘 / 电源 / 散热 / 机箱：同一套绑定 */
    $$('[data-sf]', box).forEach(function (inp) {
      var ev = inp.type === 'checkbox' ? 'change' : 'input';
      inp.addEventListener(ev, function () {
        var tr = inp.closest('tr');
        var list = hw()[tr.dataset.sk] || [];
        var item = list[Number(tr.dataset.si)];
        if (!item) return;
        ADM.dirty = true;
        var v;
        if (inp.type === 'checkbox') v = inp.checked;
        else if (inp.type === 'number') v = inp.value === '' ? null : Number(inp.value);
        else v = inp.value;
        item[inp.dataset.sf] = v;
      });
    });

    $$('[data-sdel]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var tr = b.closest('tr');
        var list = hw()[tr.dataset.sk] || [];
        var item = list[Number(tr.dataset.si)];
        if (!item) return;
        if (!confirm('删掉「' + item.name + '」？')) return;
        ADM.snapshot('删除配件：' + item.name);
        list.splice(Number(tr.dataset.si), 1);
        renderHw();
      });
    });

    $$('[data-sadd]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var key = b.dataset.sadd;
        hw()[key] = hw()[key] || [];
        ADM.snapshot('新增配件：' + key);
        var blank = { id: key + '-' + Date.now(), name: '新的', price: null };
        if (key === 'mbs') { blank.socket = 'AM5'; blank.mem = 'DDR5'; blank.form = 'M-ATX'; blank.tier = 'T3'; }
        if (key === 'mem') { blank.mem = 'DDR5'; blank.cap = 32; blank.sticks = 2; }
        if (key === 'ssd') { blank.kind = 'nvme'; blank.cap = 1000; }
        if (key === 'psu') { blank.watt = 650; blank.level = '80Plus 金牌'; blank.atx3 = true; }
        if (key === 'coolers') { blank.cap = 150; blank.kind = 'air'; }
        if (key === 'cases') { blank.form = 'ATX'; }
        hw()[key].push(blank);
        renderHw();
      });
    });

    var ac = $('#hwAddCpu');
    if (ac) ac.addEventListener('click', function () {
      ADM.snapshot('新增 CPU');
      hw().cpus.push({ id: 'cpu-' + Date.now(), name: '新型号', brand: '', tier: 'T1', tdp: 65, maxW: null, igpu: true, socket: '', price: null, source: '', verified: '' });
      renderHw();
    });
    var ag = $('#hwAddGpu');
    if (ag) ag.addEventListener('click', function () {
      ADM.snapshot('新增显卡');
      hw().gpus.push({ id: 'gpu-' + Date.now(), name: '新型号', brand: '', tier: 'T1', tdp: 150, psuRec: null, vram: null, price: null, source: '', verified: '' });
      renderHw();
    });
  }

  /* ---------------- 掌机 ---------------- */
  function renderHh() {
    var box = $('#dataHh');
    if (!box) return;
    var h = ADM.data.handhelds || {};
    var list = h.handhelds || (h.handhelds = []);
    var F = [
      ['name', '型号', 130], ['vendor', '厂商', 110], ['soc', 'SoC', 150],
      ['ram', '内存', 110], ['screen', '屏幕', 90], ['resolution', '分辨率', 100],
      ['battery', '电池', 90], ['os', '系统', 200], ['price', '价格', 80],
      ['released', '上市', 80], ['url', '官网', 200], ['verified', '核验', 80],
      /* 2026-11-05（MUSE 执行文件第 4 节）：官网查不到的写「未标」 */
      ['weight', '重量', 90], ['dimensions', '尺寸', 110], ['panel', '面板类型', 90],
      ['refresh', '刷新率', 80], ['storage', '存储', 100], ['hall', '霍尔摇杆', 90],
      ['wifi', 'WiFi', 90], ['frozen', '数据状态', 110]
    ];

    box.innerHTML =
      '<p class="adm-hint">拿不准的字段留空就行，页面上会显示「待核验」，别猜。价格留空，行情变得太快。' +
      '「图」选一张实拍图，会存进 <code>src/img/handhelds/</code>，工具页就用它替掉示意图。</p>' +
      '<table class="adm-table"><thead><tr>' +
      F.map(function (f) { return '<th style="width:' + f[2] + 'px">' + f[1] + '</th>'; }).join('') +
      '<th style="width:44px">图</th><th style="width:36px"></th></tr></thead><tbody>' +
      list.map(function (x, i) {
        return '<tr data-hi="' + i + '">' + F.map(function (f) {
          var v = x[f[0]];
          if (f[0] === 'price') {
            return '<td><input class="inp mono" type="number" data-h="price" value="' + (v == null ? '' : v) + '" placeholder="空"></td>';
          }
          return '<td><input class="inp' + (/url|source/.test(f[0]) ? ' mono' : '') + '" data-h="' + f[0] + '" value="' + esc(v == null ? '' : v) + '"></td>';
        }).join('') +
        '<td><button type="button" class="mini' + (x.img ? ' mini--on' : '') + '" data-himg title="' + (x.img || '还没有图') + '">' + (x.img ? '有图' : '选图') + '</button>' +
        '<input type="file" accept="image/*" hidden data-hfile></td>' +
        '<td><button type="button" class="mini mini--danger" data-hdel>×</button></td></tr>';
      }).join('') + '</tbody></table>' +
      '<div class="adm-acts"><button type="button" class="px-btn px-frame" id="hhAdd">加一台掌机</button></div>';

    $$('[data-h]', box).forEach(function (inp) {
      inp.addEventListener('input', function () {
        var tr = inp.closest('tr');
        var item = list[Number(tr.dataset.hi)];
        if (!item) return;
        ADM.dirty = true;
        var v = inp.value;
        if (inp.type === 'number') v = v === '' ? null : Number(v);
        item[inp.dataset.h] = v;
      });
    });
    /* 选一张图：存到 src/img/handhelds/<id>.<ext>，字段只记文件名。
       构建会把 src/img/** 原样搬到 assets/img/**，所以工具页按 assets/img/handhelds/ 取。 */
    $$('[data-himg]', box).forEach(function (btn) {
      var file = $('[data-hfile]', btn.parentNode);
      btn.addEventListener('click', function () {
        if (!ADM.dir) { ADM.toast('先打开项目文件夹', 'bad'); return; }
        file.click();
      });
      file.addEventListener('change', async function () {
        var f = file.files && file.files[0];
        file.value = '';
        if (!f) return;
        var tr = btn.closest('tr');
        var item = list[Number(tr.dataset.hi)];
        if (!item) return;
        if (/\.svg$/i.test(f.name)) { ADM.toast('用 png / jpg / webp，svg 工具页当图片加载没问题但排版会飘', 'bad'); return; }
        var ext = (f.name.match(/\.(png|jpe?g|webp)$/i) || ['.png'])[0].toLowerCase();
        var id = item.id || (item.id = 'hh-' + Date.now());
        var name = id + ext;
        try {
          var buf = await f.arrayBuffer();
          await ADM.writeBin('src/img/handhelds/' + name, buf);
          ADM.snapshot('掌机配图：' + item.name);
          item.img = name;
          ADM.dirty = true;
          renderHh();
          ADM.toast('图已存进 src/img/handhelds/' + name + '，记得保存');
        } catch (e) {
          ADM.toast('图片写入失败：' + e.message, 'bad');
        }
      });
    });

    $$('[data-hdel]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var tr = b.closest('tr');
        var item = list[Number(tr.dataset.hi)];
        if (!item) return;
        if (!confirm('删掉「' + item.name + '」？')) return;
        ADM.snapshot('删除掌机：' + item.name);
        list.splice(Number(tr.dataset.hi), 1);
        renderHh();
      });
    });
    var add = $('#hhAdd');
    if (add) add.addEventListener('click', function () {
      ADM.snapshot('新增掌机');
      list.push({ id: 'hh-' + Date.now(), name: '新掌机', vendor: '', released: '', soc: '', ram: '', screen: '', resolution: '', battery: '', os: '', price: null, url: '', source: '', verified: '' });
      renderHh();
    });
  }

  /* ---------------- 工具数据（data/tools.json） ---------------- */
  /* 2026-11-05（MUSE 执行文件第 0 节 / 第 3 节）：工具定义从 build.js 挪进数据文件，
     这里能直接改。id 必须和 tools/build.js 里的 PAGES / 工具页路由对得上，别乱改。 */
  function toolsData() { return ADM.data.tools || (ADM.data.tools = { tools: [], pro: [] }); }

  function renderTools() {
    var box = $('#dataTools');
    if (!box) return;
    var d = toolsData();
    d.tools = d.tools || [];
    d.pro = d.pro || [];

    var toolRows = d.tools.map(function (t, i) {
      return '<tr data-ti="' + i + '">' +
        '<td><input class="inp mono" data-tf="id" value="' + esc(t.id || '') + '"></td>' +
        '<td><input class="inp" data-tf="name" value="' + esc(t.name || '') + '"></td>' +
        '<td><input class="inp" data-tf="short" value="' + esc(t.short || '') + '"></td>' +
        '<td><input class="inp" data-tf="desc" value="' + esc(t.desc || '') + '"></td>' +
        '<td><select class="inp" data-tf="kind">' +
          ['main', 'side'].map(function (k) {
            return '<option value="' + k + '"' + (t.kind === k ? ' selected' : '') + '>' +
              (k === 'main' ? '主推' : '顺手') + '</option>';
          }).join('') + '</select></td>' +
        '<td><button type="button" class="mini mini--danger" data-tdel>×</button></td></tr>';
    }).join('');

    var proRows = d.pro.map(function (p, i) {
      return '<tr data-pi="' + i + '">' +
        '<td><input class="inp" data-pf="name" value="' + esc(p.name || '') + '"></td>' +
        '<td><input class="inp mono" data-pf="url" value="' + esc(p.url || '') + '"></td>' +
        '<td><input class="inp" data-pf="desc" value="' + esc(p.desc || '') + '"></td>' +
        '<td><button type="button" class="mini mini--danger" data-pdel>×</button></td></tr>';
    }).join('');

    box.innerHTML =
      '<h3 class="adm-sub">站内工具（' + d.tools.length + '）</h3>' +
      '<p class="adm-hint">「主推」五个排前面，「顺手」三个排后面。名字和短名会显示在工具页上。' +
      '<code>id</code> 不能改（生成器靠它找页面文件），改了就生成不出来。</p>' +
      '<table class="adm-table"><thead><tr>' +
      '<th style="width:120px">id</th><th style="width:150px">名字</th><th style="width:110px">短名</th>' +
      '<th>说明</th><th style="width:80px">类型</th><th style="width:36px"></th>' +
      '</tr></thead><tbody>' + toolRows + '</tbody></table>' +
      '<div class="adm-acts"><button type="button" class="px-btn px-frame" id="toolAdd">加工具</button></div>' +

      '<h3 class="adm-sub">外链专业工具（' + d.pro.length + '）</h3>' +
      '<p class="adm-hint">这些是别人的专业工具，本站只做链接，工具页底部「这些事交给更专业的人」那一段。</p>' +
      '<table class="adm-table"><thead><tr>' +
      '<th style="width:180px">名字</th><th style="width:260px">网址</th><th>说明</th><th style="width:36px"></th>' +
      '</tr></thead><tbody>' + proRows + '</tbody></table>' +
      '<div class="adm-acts"><button type="button" class="px-btn px-frame" id="proAdd">加一条外链</button></div>';

    $$('[data-tf]', box).forEach(function (inp) {
      inp.addEventListener('input', function () {
        var tr = inp.closest('tr');
        var item = d.tools[Number(tr.dataset.ti)];
        if (!item) return;
        ADM.dirty = true;
        item[inp.dataset.tf] = inp.value;
      });
    });
    $$('[data-pf]', box).forEach(function (inp) {
      inp.addEventListener('input', function () {
        var tr = inp.closest('tr');
        var item = d.pro[Number(tr.dataset.pi)];
        if (!item) return;
        ADM.dirty = true;
        item[inp.dataset.pf] = inp.value;
      });
    });
    $$('[data-tdel]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var tr = b.closest('tr');
        var item = d.tools[Number(tr.dataset.ti)];
        if (!item) return;
        if (!confirm('删掉工具「' + (item.name || item.id) + '」？')) return;
        ADM.snapshot('删除工具：' + item.name);
        d.tools.splice(Number(tr.dataset.ti), 1);
        renderTools();
      });
    });
    $$('[data-pdel]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var tr = b.closest('tr');
        var item = d.pro[Number(tr.dataset.pi)];
        if (!item) return;
        if (!confirm('删掉外链「' + (item.name || item.url) + '」？')) return;
        ADM.snapshot('删除外链：' + item.name);
        d.pro.splice(Number(tr.dataset.pi), 1);
        renderTools();
      });
    });
    var ta = $('#toolAdd');
    if (ta) ta.addEventListener('click', function () {
      ADM.snapshot('新增工具');
      d.tools.push({ id: 'tool-' + Date.now(), name: '新工具', short: '新工具', desc: '', kind: 'side' });
      renderTools();
    });
    var pa = $('#proAdd');
    if (pa) pa.addEventListener('click', function () {
      ADM.snapshot('新增外链');
      d.pro.push({ name: '新外链', url: 'https://', desc: '' });
      renderTools();
    });
  }

  /* ---------------- 机种表（consoles.json） ---------------- */
  /* 2026-11-05（MUSE 执行文件第 0 节）：机种格以前只能手改 JSON，现在进后台。
     id 被生成器用来找机种页和掌机筛选，别乱改。 */
  function consolesData() { return ADM.data.consoles || (ADM.data.consoles = { consoles: [] }); }

  function renderConsoles() {
    var box = $('#dataConsoles');
    if (!box) return;
    var d = consolesData();
    d.consoles = d.consoles || [];

    var rows = d.consoles.map(function (c, i) {
      return '<tr data-ci="' + i + '">' +
        '<td><input class="inp mono" data-cf="id" value="' + esc(c.id || '') + '"></td>' +
        '<td><input class="inp" data-cf="name" value="' + esc(c.name || '') + '"></td>' +
        '<td><input class="inp mono" data-cf="years" value="' + esc(c.years || '') + '" placeholder="1983–2003"></td>' +
        '<td><select class="inp" data-cf="emoji_orb">' +
          ['yellow', 'coral', 'mint', 'sky', 'violet', 'sand', 'rose', 'lime'].map(function (o) {
            return '<option value="' + o + '"' + (c.emoji_orb === o ? ' selected' : '') + '>' + o + '</option>';
          }).join('') + '</select></td>' +
        '<td><input class="inp mono" data-cf="emulators" value="' + esc((c.emulators || []).join(', ')) + '" placeholder="mesen, retroarch"></td>' +
        '<td><input class="inp mono" data-cf="guide" value="' + esc(c.guide || '') + '"></td>' +
        '<td><input class="inp mono" data-cf="handheldFilter" value="' + esc(c.handheldFilter || '') + '"></td>' +
        '<td><button type="button" class="mini mini--danger" data-cdel>×</button></td></tr>' +
        '<tr><td colspan="8"><textarea class="inp" rows="2" data-cf="intro" placeholder="一句话介绍这个机种">' +
          esc(c.intro || '') + '</textarea></td></tr>';
    }).join('');

    box.innerHTML =
      '<h3 class="adm-sub">机种表（' + d.consoles.length + '）</h3>' +
      '<p class="adm-hint">首页和分类页顶上那排机种格就是这份数据。<code>id</code> 不能改（生成器靠它找页面），' +
      '<code>handheldFilter</code> 要和掌机数据里的字段对得上。模拟器填 id，逗号分隔。</p>' +
      '<table class="adm-table adm-table--wrap"><thead><tr>' +
      '<th style="width:80px">id</th><th style="width:110px">名字</th><th style="width:100px">年份</th>' +
      '<th style="width:90px">底色</th><th style="width:150px">模拟器</th><th style="width:170px">教程搜索词</th>' +
      '<th style="width:110px">掌机筛选</th><th style="width:36px"></th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="adm-acts"><button type="button" class="px-btn px-frame" id="consoleAdd">加一个机种</button></div>';

    $$('[data-cf]', box).forEach(function (inp) {
      inp.addEventListener('input', function () {
        var tr = inp.closest('tr');
        var item = d.consoles[Number(tr.dataset.ci)];
        if (!item) return;
        ADM.dirty = true;
        var k = inp.dataset.cf;
        item[k] = k === 'emulators'
          ? inp.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean)
          : inp.value;
      });
    });
    $$('[data-cdel]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var tr = b.closest('tr');
        var item = d.consoles[Number(tr.dataset.ci)];
        if (!item) return;
        if (!confirm('删掉机种「' + (item.name || item.id) + '」？')) return;
        ADM.snapshot('删除机种：' + item.name);
        d.consoles.splice(Number(tr.dataset.ci), 1);
        renderConsoles();
      });
    });
    var add = $('#consoleAdd');
    if (add) add.addEventListener('click', function () {
      ADM.snapshot('新增机种');
      d.consoles.push({ id: 'new-' + Date.now(), name: '新机种', years: '', emoji_orb: 'yellow', emulators: [], guide: '', handheldFilter: '', intro: '' });
      renderConsoles();
    });
  }

  /* 一个页签里放四段：硬件、掌机、工具、机种。中间给个跳转条，省得从头滚。 */
  function renderData() {
    var box = $('#dataPane');
    if (!box) return;
    box.innerHTML =
      '<div class="adm-anchor">' +
        '<span class="ui">跳到：</span>' +
        '<a class="mini" href="#dataHw">硬件数据</a>' +
        '<a class="mini" href="#dataHh">掌机数据</a>' +
        '<a class="mini" href="#dataTools">工具数据</a>' +
        '<a class="mini" href="#dataConsoles">机种表</a>' +
      '</div>' +
      '<div id="dataHw"></div>' +
      '<div id="dataHh"></div>' +
      '<div id="dataTools"></div>' +
      '<div id="dataConsoles"></div>';
    renderHw();
    renderHh();
    renderTools();
    renderConsoles();
  }

  ADM.onTab('data', renderData);
})(window);
