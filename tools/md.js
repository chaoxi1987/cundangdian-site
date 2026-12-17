/* 极简 Markdown 解析器（零依赖）
   支持：标题、段落、粗体、斜体、行内代码、链接、图片、有序 / 无序列表（可嵌套）、
        引用、代码块、分隔线、表格、自动链接。
   接口：MD.parse(text) -> { meta, body }   MD.toHtml(text, opts) -> string */
(function (global) {
  'use strict';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---------- 头部信息（--- 包起来的「键: 值」） ---------- */
  var META_ALIAS = {
    '标题': 'title', 'title': 'title',
    '日期': 'date', 'date': 'date',
    '摘要': 'summary', 'summary': 'summary', '描述': 'summary',
    '题图': 'cover', 'cover': 'cover', 'image': 'cover',
    '标签': 'tags', 'tags': 'tags',
    '分类': 'category', 'category': 'category',
    '草稿': 'draft', 'draft': 'draft',
    '广告': 'ads', 'ads': 'ads',
    /* 2026-11-28：单篇阅读版式，compact = 小封面 + 宽目录 */
    '版式': 'layout', 'layout': 'layout',
    /* 2026-11-05（MUSE 执行文件 5.1）：文章顺序号，可以手动调，不只按日期排 */
    '顺序': 'order', 'order': 'order',
    /* 2026-11-22：文章改过正文时填「更新: YYYY-MM-DD」，sitemap 的 lastmod 和 dateModified 用它 */
    '更新': 'updated', 'updated': 'updated'
  };

  function parse(text) {
    text = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    var meta = {}, body = text;
    var m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
    if (m) {
      body = text.slice(m[0].length);
      m[1].split('\n').forEach(function (line) {
        var i = line.indexOf(':');
        if (i < 1) return;
        var k = line.slice(0, i).trim();
        var v = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
        var key = META_ALIAS[k];
        if (key) meta[key] = v;
      });
    }
    return { meta: meta, body: body };
  }

  /* ---------- 行内 ---------- */
  function inline(text, opts) {
    var store = [];
    function keep(html) { store.push(html); return '\u0000' + (store.length - 1) + '\u0000'; }

    var s = esc(text);

    // 行内代码先抽出来，避免里面的符号被当成语法
    s = s.replace(/`([^`]+)`/g, function (_, code) {
      return keep('<code>' + code + '</code>');
    });

    // 图片
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, function (_, alt, src, title) {
      src = fixSrc(src, opts);
      /* 2026-11-21（SEO A2）：补 width/height，否则图片加载完页面会往下跳（CLS）。
         尺寸不写在 markdown 里 —— 由 build 传入「文件名 → [宽, 高]」表，
         构建时从 content/blog/images/ 里读真实尺寸。缺尺寸的图只出 src，不瞎填。 */
      var size = imgSize(src, opts);
      return keep('<img src="' + src + '" alt="' + alt + '"' +
        (size ? ' width="' + size[0] + '" height="' + size[1] + '"' : '') +
        (title ? ' title="' + title + '"' : '') + ' loading="lazy" decoding="async">');
    });

    // 链接
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, function (_, txt, href, title) {
      var ext = /^https?:\/\//i.test(href);
      return keep('<a href="' + href + '"' + (title ? ' title="' + title + '"' : '') +
        (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + txt + '</a>');
    });

    // 自动链接
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, function (_, pre, url) {
      return pre + keep('<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + url + '</a>');
    });

    // 粗体 / 斜体
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^_\w])_([^_\n]+)_(?=[^\w]|$)/g, '$1<em>$2</em>');

    // 还原行内代码 / 图片 / 链接
    s = s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return store[+i]; });
    return s;
  }

  function fixSrc(src, opts) {
    if (!opts || !opts.imagePrefix) return src;
    if (/^(https?:|data:|\/)/i.test(src)) return src;
    var p = src.replace(/^\.?\//, '').replace(/^images\//, '');
    return opts.imagePrefix + p;
  }

  /* 2026-11-21（SEO A2）：查这张图在 opts.imgSize 表里的真实尺寸。
     表是构建时从 content/blog/images/ 现场读出来的，key 用文件名（不带目录）。
     外链图 / data URI 不查（外部的量不到，也不该猜）。 */
  function imgSize(src, opts) {
    if (!opts || !opts.imgSize) return null;
    if (/^(https?:|data:)/i.test(src)) return null;
    var name = src.split('/').pop().split('?')[0];
    var hit = opts.imgSize[name];
    return (hit && hit.length === 2) ? hit : null;
  }

  /* ---------- 段落内的软换行：中文之间不加空格 ---------- */
  function joinLines(lines) {
    var out = '';
    for (var i = 0; i < lines.length; i++) {
      var cur = lines[i].trim();
      if (i === 0) { out = cur; continue; }
      var prevCh = out.slice(-1), nextCh = cur.charAt(0);
      var cjk = /[\u3000-\u9fff\uff00-\uffef]/;
      out += (cjk.test(prevCh) && cjk.test(nextCh)) ? cur : ' ' + cur;
    }
    return out;
  }

  var RE_UL = /^(\s*)([-*+])\s+(.*)$/;
  var RE_OL = /^(\s*)(\d+)[.)]\s+(.*)$/;
  var RE_HR = /^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/;

  /* ---------- 推广框 ---------- */
  function productsBox(code, opts) {
    if (opts && opts.products === false) {
      return '<p class="spec-note">（这篇文章不允许放推广框，生成时已跳过。）</p>';
    }
    var rows = code.map(function (l) { return l.trim(); }).filter(Boolean).slice(0, 4);
    var h = '<div class="products px-frame"><p class="products__title"><span aria-hidden="true">★</span> 广告 · 推广链接</p><ul class="products__list">';
    rows.forEach(function (row) {
      var c = row.split('|').map(function (x) { return x.trim(); });
      var name = esc(c[0] || ''), url = c[1] || '', note = esc(c[2] || '');
      var href = /^https?:\/\//i.test(url) ? url : '#';
      h += '<li><a href="' + esc(href) + '" target="_blank" rel="sponsored nofollow noopener noreferrer" data-promo="1">' + name +
        '</a>' + (note ? '<span class="products__note">' + note + '</span>' : '') + '</li>';
    });
    return h + '</ul><p class="products__tip">推广链接，点开前会提示一次。</p></div>';
  }

  /* ---------- 2026-12-04：装机长文的步骤卡 / 三路线 / 折叠说明 ----------
     正文里手写 HTML 会被转义，所以开三个专供文章的围栏：
       ```steps   每张卡：`# 01 | 目标一句话`，动作 `1. 做什么 | 做完该看到`（3～4 条），
                 可选 `@image 图 | 图注`、`@see 链接`、`@help 卡住了怎么办`
       ```route   一行一条：`你的情况 | 走哪条路 | 补一句 | #锚点（可省）`
       ```detail  第一行是折叠标题，空行之后按正常 Markdown 渲染
     样式在 site.css（.step-cards / .route-cards / .step-detail），只进文章模板子集。 */
  function splitPipes(line) {
    return String(line).split('|').map(function (x) { return x.trim(); });
  }

  function stepsBox(code, opts) {
    var cards = [], cur = null;
    code.forEach(function (raw) {
      var line = raw.trim();
      if (!line) return;
      if (line.charAt(0) === '#') {
        var head = splitPipes(line.replace(/^#\s*/, ''));
        cur = { no: head[0] || '', goal: head[1] || '', acts: [], fig: null, see: '', help: '' };
        cards.push(cur);
        return;
      }
      if (!cur) return;
      var act = /^\d+[.)]\s+(.+)$/.exec(line);
      if (act) {
        var a = splitPipes(act[1]);
        cur.acts.push({ main: a[0] || '', see: a[1] || '' });
        return;
      }
      if (/^@image\s+/.test(line)) {
        var f = splitPipes(line.replace(/^@image\s+/, ''));
        cur.fig = { src: fixSrc(f[0] || '', opts), caption: f[1] || '' };
        return;
      }
      if (/^@see\s+/.test(line)) { cur.see = line.replace(/^@see\s+/, ''); return; }
      if (/^@help\s+/.test(line)) { cur.help = line.replace(/^@help\s+/, ''); return; }
      /* 没标号的续行接到上一条动作后面，长句子可以换行写 */
      if (cur.acts.length) cur.acts[cur.acts.length - 1].main += line;
    });

    var out = '<div class="step-cards">';
    cards.forEach(function (c) {
      out += '<div class="step-card">';
      out += '<p class="step-card__head"><span class="step-card__no" aria-hidden="true">' + esc(c.no) +
        '</span><span class="step-card__goal">' + inline(c.goal, opts) + '</span></p>';
      if (c.acts.length) {
        out += '<ol class="step-card__acts">';
        c.acts.forEach(function (a) {
          out += '<li class="step-card__act"><span class="step-card__act-main">' + inline(a.main, opts) +
            '</span>' + (a.see ? '<span class="step-card__act-see">' + inline(a.see, opts) + '</span>' : '') +
            '</li>';
        });
        out += '</ol>';
      }
      if (c.fig && c.fig.src) {
        var size = imgSize(c.fig.src, opts);
        out += '<figure class="step-card__fig"><img src="' + esc(c.fig.src) + '" alt="' +
          esc(c.fig.caption || c.goal) + '"' +
          (size ? ' width="' + size[0] + '" height="' + size[1] + '"' : '') +
          ' loading="lazy" decoding="async">' +
          (c.fig.caption ? '<figcaption>' + inline(c.fig.caption, opts) + '</figcaption>' : '') +
          '</figure>';
      }
      if (c.help || c.see) {
        out += '<div class="step-card__foot">';
        if (c.help) out += '<p class="step-card__help"><b>卡住了？</b>' + inline(c.help, opts) + '</p>';
        if (c.see) out += '<p class="step-card__see">' + inline(c.see, opts) + '</p>';
        out += '</div>';
      }
      out += '</div>';
    });
    return out + '</div>';
  }

  function routeBox(code, opts) {
    var out = '<div class="route-cards">';
    code.forEach(function (row) {
      var c = splitPipes(row);
      if (!c[1]) return;
      var href = (c[3] || '').replace(/^#/, '');
      var tag = href ? 'a' : 'div';
      out += '<' + tag + ' class="route-card"' + (href ? ' href="#' + esc(href) + '"' : '') + '>' +
        '<span class="route-card__q">' + inline(c[0] || '', opts) + '</span>' +
        '<span class="route-card__a">' + inline(c[1] || '', opts) + '</span>' +
        '<span class="route-card__d">' + inline(c[2] || '', opts) + '</span>' +
        '</' + tag + '>';
    });
    return out + '</div>';
  }

  function detailBox(code, opts) {
    var summary = '', rest = [], seen = false;
    code.forEach(function (line) {
      if (!seen) { if (line.trim()) { summary = line.trim(); seen = true; } return; }
      rest.push(line);
    });
    return '<details class="step-detail"><summary>' + inline(summary, opts) + '</summary>' +
      '<div class="step-detail__body">' + blocks(rest, opts) + '</div></details>';
  }

  function isTableSep(line) {
    return /^\s*\|?[\s:-]*-[\s|:-]*\|?\s*$/.test(line) && line.indexOf('-') > -1 && /\|/.test(line);
  }

  function splitRow(line) {
    var s = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return s.split('|').map(function (c) { return c.trim(); });
  }

  /* 标题锚点：长文要在正文里写目录，目录项得能跳。
     id 用标题原文（中文保留，英文统一小写，方便手写链接），重复的加 -2、-3。 */
  function slug(s) {
    return String(s).replace(/[`*_~]/g, '').replace(/\s+/g, '-')
      .replace(/[^\w\u4e00-\u9fff\-]/g, '')
      .replace(/[A-Z]/g, function (c) { return c.toLowerCase(); })
      .replace(/^-+|-+$/g, '');
  }
  var usedIds = {};
  function uniqueId(base) {
    if (!base) return '';
    var id = base, n = 1;
    while (usedIds[id]) { n++; id = base + '-' + n; }
    usedIds[id] = 1;
    return id;
  }

  /* ---------- 史低 / 好价文章表格 ----------
     只按表头语义增强，不拿 nth-child 猜列：其他文章表格仍沿用原样式。
     状态、价格层级和手机端辅助信息都在构建期静态输出，不依赖 JS。 */
  var TABLE_COLUMN_CLASS = {
    '#': 'col-index', '游戏': 'col-name', '版本': 'col-version', '区服': 'col-region',
    '到手价': 'col-price', '折后价': 'col-price', '参照价': 'col-price', '截止': 'col-deadline', '备注': 'col-note'
  };
  var TABLE_TAG_CLASS = {
    '新史低': 'tag--new', '非史低': 'tag--normal', '平史低': 'tag--low',
    '史低': 'tag--low', '已截止': 'tag--expired', '当日截止': 'tag--ending'
  };

  function tableTags(html) {
    return String(html).replace(/(当日截止|已截止|新史低|非史低|平史低|史低)/g, function (term) {
      return '<span class="tag ' + TABLE_TAG_CLASS[term] + '">' + term + '</span>';
    });
  }

  function tableCell(raw, columnClass, opts) {
    var text = String(raw || '').trim();
    var html;
    if (columnClass === 'col-price') {
      var split = text.indexOf('（');
      if (split > 0) {
        html = '<span class="price-main">' + inline(text.slice(0, split), opts) + '</span>' +
          '<span class="price-sub">' + tableTags(inline(text.slice(split), opts)) + '</span>';
      } else {
        html = '<span class="price-main">' + inline(text, opts) + '</span>';
      }
    } else {
      html = tableTags(inline(text, opts));
    }
    return html;
  }

  /* 2026-12-17：Steam 冬促稿的两张专用表，构建期输出语义结构，不依赖 JS。
     细目表 = 游戏 / 折后价 / 截止 / 玩法与备注；榜单表 = 游戏 / 史低参考价 / 类型备注。
     都按表头文字找列，不按第几列猜；其余表格继续走下面的通用 / 好价分支。 */
  function columnIndex(head, label) {
    return head.findIndex(function (c) {
      return String(c).replace(/\*\*/g, '').trim() === label;
    });
  }
  function guideTableHtml(head, rows, opts) {
    var ni = columnIndex(head, '游戏'), pi = columnIndex(head, '折后价');
    var di = columnIndex(head, '截止'), ti = columnIndex(head, '玩法与备注');
    if (ni < 0 || pi < 0 || di < 0 || ti < 0) return '';
    var out = '<div class="table-wrap guide-table-wrap"><table class="guide-table"><thead><tr>' +
      '<th class="gd-name" scope="col">' + inline(head[ni], opts) + '</th>' +
      '<th class="gd-price" scope="col">' + inline(head[pi], opts) + '</th>' +
      '<th class="gd-deadline" scope="col">' + inline(head[di], opts) + '</th>' +
      '<th class="gd-note-col" scope="col">' + inline(head[ti], opts) + '</th>' +
      '</tr></thead><tbody>';
    rows.forEach(function (r) {
      var name = String(r[ni] || '').trim();
      var price = String(r[pi] || '').trim();
      var deadline = String(r[di] || '').trim();
      var notes = String(r[ti] || '').trim();
      var priceHtml;
      var split = price.indexOf('（');
      if (split < 0) split = price.indexOf('(');
      if (split > 0) {
        var subText = price.slice(split).replace(/^[（(]/, '').replace(/[）)]\s*$/, '');
        priceHtml = '<span class="price-main">' + inline(price.slice(0, split), opts) + '</span>' +
          '<span class="price-sub">' + tableTags(inline(subText, opts)) + '</span>';
      } else {
        priceHtml = '<span class="price-main">' + inline(price, opts) + '</span>';
      }
      var metaHtml = '', noteHtml = '';
      var dot = notes.indexOf('。');
      if (dot > -1) {
        var meta = notes.slice(0, dot).trim();
        var body = notes.slice(dot + 1).trim();
        var tokens = meta ? meta.split('；').map(function (t) { return t.trim(); }).filter(Boolean) : [];
        if (tokens.length) {
          metaHtml = '<div class="gd-meta">' + tokens.map(function (t) {
            return '<span class="gd-tag">' + inline(t, opts) + '</span>';
          }).join('') + '</div>';
        }
        if (body) noteHtml = '<p class="gd-note">' + inline(body, opts) + '</p>';
      } else if (notes) {
        noteHtml = '<p class="gd-note">' + inline(notes, opts) + '</p>';
      }
      out += '<tr>' +
        '<td class="gd-name">' + inline(name, opts) + '</td>' +
        '<td class="gd-price">' + priceHtml + '</td>' +
        '<td class="gd-deadline">' + inline(deadline, opts) + '</td>' +
        '<td class="gd-notes">' + metaHtml + noteHtml + '</td>' +
        '</tr>';
    });
    return out + '</tbody></table></div>';
  }
  function rankTableHtml(head, rows, opts) {
    var ni = columnIndex(head, '游戏'), pi = columnIndex(head, '史低参考价');
    var ti = columnIndex(head, '类型备注');
    if (ni < 0 || pi < 0 || ti < 0) return '';
    var out = '<div class="table-wrap rank-table-wrap"><table class="rank-table"><thead><tr>' +
      '<th class="rk-name" scope="col">' + inline(head[ni], opts) + '</th>' +
      '<th class="rk-price" scope="col">' + inline(head[pi], opts) + '</th>' +
      '<th class="rk-type" scope="col">' + inline(head[ti], opts) + '</th>' +
      '</tr></thead><tbody>';
    rows.forEach(function (r) {
      out += '<tr>' +
        '<td class="rk-name">' + inline(String(r[ni] || '').trim(), opts) + '</td>' +
        '<td class="rk-price">' + inline(String(r[pi] || '').trim(), opts) + '</td>' +
        '<td class="rk-type">' + inline(String(r[ti] || '').trim(), opts) + '</td>' +
        '</tr>';
    });
    return out + '</tbody></table></div>';
  }

  /* ---------- 块级 ---------- */
  function blocks(lines, opts) {
    var html = [], i = 0;

    function flushParagraph(buf) {
      if (!buf.length) return;
      html.push('<p>' + inline(joinLines(buf), opts) + '</p>');
      buf.length = 0;
    }

    var pbuf = [];
    while (i < lines.length) {
      var line = lines[i];

      // 空行
      if (!line.trim()) { flushParagraph(pbuf); i++; continue; }

      // 代码块
      var fence = /^\s*```(\S*)\s*$/.exec(line);
      if (fence) {
        flushParagraph(pbuf);
        var lang = fence[1], code = [];
        i++;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) { code.push(lines[i]); i++; }
        i++;
        // 推广框：```products 名称 | 链接 | 备注```
        if (lang === 'products') { html.push(productsBox(code, opts)); continue; }
        if (lang === 'steps') { html.push(stepsBox(code, opts)); continue; }
        if (lang === 'route') { html.push(routeBox(code, opts)); continue; }
        if (lang === 'detail') { html.push(detailBox(code, opts)); continue; }
        html.push('<pre><code' + (lang ? ' class="lang-' + esc(lang) + '"' : '') + '>' +
          esc(code.join('\n')) + '</code></pre>');
        continue;
      }

      // 分隔线
      if (RE_HR.test(line)) { flushParagraph(pbuf); html.push('<hr>'); i++; continue; }

      // 标题
      var h = /^\s*(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (h) {
        flushParagraph(pbuf);
        var lv = h[1].length;
        var id = uniqueId(slug(h[2]));
        html.push('<h' + lv + (id ? ' id="' + id + '"' : '') + '>' + inline(h[2], opts) + '</h' + lv + '>');
        i++;
        continue;
      }

      // 表格
      if (line.indexOf('|') > -1 && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        flushParagraph(pbuf);
        var head = splitRow(line);
        var headClasses = head.map(function (c) {
          return TABLE_COLUMN_CLASS[String(c).replace(/\*\*/g, '').trim()] || '';
        });
        var isDealTable = headClasses.indexOf('col-name') > -1 && headClasses.indexOf('col-price') > -1;
        i += 2;
        var rows = [];
        while (i < lines.length && lines[i].indexOf('|') > -1 && lines[i].trim()) {
          rows.push(splitRow(lines[i])); i++;
        }
        var headTexts = head.map(function (c) { return String(c).replace(/\*\*/g, '').trim(); });
        var guideHtml = headTexts.indexOf('玩法与备注') > -1 ? guideTableHtml(head, rows, opts) : '';
        if (guideHtml) { html.push(guideHtml); continue; }
        var rankHtml = headTexts.indexOf('史低参考价') > -1 && headTexts.indexOf('游戏') > -1 ?
          rankTableHtml(head, rows, opts) : '';
        if (rankHtml) { html.push(rankHtml); continue; }
        if (isDealTable) html.push('<p class="table-swipe-hint">← 左右滑动查看完整表格 →</p>');
        /* 2026-12-01：四列以上的普通文章表格在手机上容易被压成逐字折行，
           加横滑类和提示；桌上的普通两列表格仍按原样式完整显示。 */
        var isWideTable = !isDealTable && head.length >= 4;
        if (isWideTable) html.push('<p class="table-swipe-hint">← 左右滑动查看完整表格 →</p>');
        /* 普通文章里的纯数字列加语义类，避免手机上把 153、36.4 这类数字逐字折行。
           只在该列所有数据单元格都是数字时启用，不影响型号、说明等文字列。 */
        var numericCols = head.map(function (_, n) {
          return rows.length > 0 && rows.every(function (r) {
            return /^\d+(?:\.\d+)?$/.test(String(r[n] || '').replace(/\*\*/g, '').trim());
          });
        });
        function cellClass(n) {
          return numericCols[n] ? ((headClasses[n] ? headClasses[n] + ' ' : '') + 'col-num') : headClasses[n];
        }
        var dealTableClass = 'deal-table' + (headClasses.indexOf('col-deadline') > -1 ? ' deal-table--dated' : '');
        var tableWrapClass = isDealTable ? ' deal-table-wrap' : (isWideTable ? ' table-wide' : '');
        var tableTagClass = isDealTable ? ' class="' + dealTableClass + '"' :
          (isWideTable ? ' class="table-wide"' : '');
        var t = '<div class="table-wrap' + tableWrapClass + '"><table' + tableTagClass + '>' +
          (isDealTable ? '<colgroup>' + headClasses.map(function (name) {
            return '<col' + (name ? ' class="' + name + '"' : '') + '>';
          }).join('') + '</colgroup>' : '') + '<thead><tr>';
        head.forEach(function (c, n) {
          t += '<th' + (cellClass(n) ? ' class="' + cellClass(n) + '"' : '') +
            ' scope="col">' + inline(c, opts) + '</th>';
        });
        t += '</tr></thead><tbody>';
        rows.forEach(function (r) {
          var nameIndex = headClasses.indexOf('col-name');
          var metaIndex = headClasses.findIndex(function (name) {
            return name === 'col-version' || name === 'col-region';
          });
          var deadlineIndex = headClasses.indexOf('col-deadline');
          var deadline = deadlineIndex > -1 ? String(r[deadlineIndex] || '') : '';
          var rowClass = deadline.indexOf('已截止') > -1 ? ' class="is-expired"' :
            (deadline.indexOf('当日截止') > -1 ? ' class="is-ending"' : '');
          t += '<tr' + rowClass + '>';
          for (var k = 0; k < head.length; k++) {
            var raw = r[k] || '';
            var cellHtml = tableCell(raw, headClasses[k], opts);
            if (nameIndex === k && metaIndex > -1) {
              var meta = String(r[metaIndex] || '').trim();
              if (meta && meta !== '—') cellHtml += '<span class="mobile-subline">' + inline(meta, opts) + '</span>';
            }
            t += '<td' + (cellClass(k) ? ' class="' + cellClass(k) + '"' : '') + '>' + cellHtml + '</td>';
          }
          t += '</tr>';
        });
        html.push(t + '</tbody></table></div>');
        continue;
      }

      // 引用
      if (/^\s*>/.test(line)) {
        flushParagraph(pbuf);
        var quote = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) {
          quote.push(lines[i].replace(/^\s*>\s?/, '')); i++;
        }
        html.push('<blockquote>' + blocks(quote, opts) + '</blockquote>');
        continue;
      }

      // 列表
      if (RE_UL.test(line) || RE_OL.test(line)) {
        flushParagraph(pbuf);
        var listHtml = buildList(lines, i, opts);
        html.push(listHtml.html);
        i = listHtml.next;
        continue;
      }

      // 段落
      pbuf.push(line);
      i++;
    }
    flushParagraph(pbuf);
    return html.join('\n');
  }

  function buildList(lines, start, opts) {
    var first = RE_UL.exec(lines[start]) || RE_OL.exec(lines[start]);
    var baseIndent = first[1].length;
    var ordered = !RE_UL.test(lines[start]);
    var items = [], i = start;

    while (i < lines.length) {
      var line = lines[i];
      if (!line.trim()) {
        // 空行后若仍是同级列表项则继续，否则结束
        var j = i + 1;
        while (j < lines.length && !lines[j].trim()) j++;
        if (j >= lines.length) break;
        var nxt = RE_UL.exec(lines[j]) || RE_OL.exec(lines[j]);
        if (!nxt || nxt[1].length < baseIndent) break;
        if (nxt[1].length > baseIndent) { items[items.length - 1].block.push(''); i = j; continue; }
        i = j; continue;
      }
      var m = RE_UL.exec(line) || RE_OL.exec(line);
      if (m && m[1].length === baseIndent) {
        items.push({ text: m[3], block: [] });
        i++;
        continue;
      }
      if (m && m[1].length < baseIndent) break;
      if (m && m[1].length > baseIndent) { items[items.length - 1].block.push(line); i++; continue; }
      // 续行
      if (items.length) { items[items.length - 1].block.push('   ' + line.trim()); i++; continue; }
      break;
    }

    var tag = ordered ? 'ol' : 'ul';
    var out = '<' + tag + '>';
    items.forEach(function (it) {
      var inner = inline(it.text, opts);
      if (it.block.length) {
        var sub = blocks(it.block, opts);
        // 去掉续行被包成段落时的 <p>（保持紧凑）
        sub = sub.replace(/^<p>([\s\S]*?)<\/p>/, '$1');
        inner += sub;
      }
      out += '<li>' + inner + '</li>';
    });
    out += '</' + tag + '>';
    return { html: out, next: i };
  }

  function toHtml(text, opts) {
    var parsed = parse(text);
    usedIds = {};   /* 每个文件单独解析，锚点编号从头来 */
    return blocks(parsed.body.split('\n'), opts || {});
  }

  var API = { parse: parse, toHtml: toHtml, inline: inline, esc: esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.MD = API;
})(typeof window !== 'undefined' ? window : globalThis);
