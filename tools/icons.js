/* 站点图标处理（浏览器端）
   把 src/site-icons-raw/ 和 src/site-icons-custom/ 里的原图，缩成 64×64 的 PNG，
   写回源文件字典的 src/site-icons/{id}.png，剩下的交给 build.js 输出到 dist。
   浏览器本地读文件不受跨域限制，这是选这个方案的原因。 */
(function (global) {
  'use strict';

  var EXT = /\.(png|jpe?g|webp|ico|gif|svg)$/i;
  var CUSTOM = /^src\/site-icons-custom\/([a-z0-9-]+)\.(png|jpe?g|webp|ico|gif|svg)$/i;
  var RAW = /^src\/site-icons-raw\/([a-z0-9-]+)\.(png|jpe?g|webp|ico|gif|svg)$/i;

  var MIME = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    webp: 'image/webp', gif: 'image/gif', ico: 'image/x-icon', svg: 'image/svg+xml'
  };

  function mimeOf(name) {
    var m = /\.([a-z0-9]+)$/i.exec(name);
    return (m && MIME[m[1].toLowerCase()]) || 'application/octet-stream';
  }

  function blobOf(v, name) {
    if (v && v.byteLength != null) return new Blob([v], { type: mimeOf(name) });
    return new Blob([String(v)], { type: mimeOf(name) });
  }

  function loadImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('解码失败')); };
      img.src = url;
    });
  }

  /* 等比缩放到 size×size 的透明画布，居中 */
  function render(img, size, smooth) {
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = !!smooth;
    if (smooth) ctx.imageSmoothingQuality = 'high';
    var sw = img.naturalWidth || img.width || size;
    var sh = img.naturalHeight || img.height || size;
    if (!sw || !sh) { sw = size; sh = size; }
    var scale = Math.min(size / sw, size / sh);
    var w = Math.max(1, Math.round(sw * scale));
    var h = Math.max(1, Math.round(sh * scale));
    ctx.drawImage(img, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
    return c;
  }

  function toBytes(canvas) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) {
        if (!b) { reject(new Error('导出失败')); return; }
        b.arrayBuffer().then(function (ab) { resolve(new Uint8Array(ab)); }, reject);
      }, 'image/png');
    });
  }

  /**
   * @param {Object} src 源文件字典（会被就地修改，加上 src/site-icons/*.png）
   * @param {Function} onProgress (done, total)
   * @param {Object} [meta] 每个源文件的「大小:修改时间」，用来判断原图换没换
   * @param {Object} [cache] id → {m: 原图指纹, b: 上次缩好的 PNG}，调用方负责持久化
   * @returns {Promise<{ok:number, fail:number, failed:string[], custom:number, total:number, reused:number}>}
   */
  async function process(src, onProgress, meta, cache) {
    meta = meta || {};
    cache = cache || {};
    var custom = {}, raw = {};
    Object.keys(src).forEach(function (k) {
      var m = CUSTOM.exec(k);
      if (m) { custom[m[1]] = k; return; }
      m = RAW.exec(k);
      if (m && m[1].charAt(0) !== '_') raw[m[1]] = k;
    });

    var ids = Object.keys(custom).concat(Object.keys(raw).filter(function (id) {
      return !custom[id];
    }));

    var ok = 0, fail = 0, failed = [], customN = 0, reused = 0;
    var total = ids.length;

    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var key = custom[id] || raw[id];
      var isCustom = !!custom[id];
      var stamp = meta[key] || '';

      /* 原图没换过：直接用上次缩好的结果，省掉解码 + 缩放 + 重新编码 */
      var hit = cache[id];
      if (stamp && hit && hit.m === stamp && hit.b && hit.b.length) {
        src['src/site-icons/' + id + '.png'] = hit.b;
        ok++; reused++;
        if (isCustom) customN++;
        if (onProgress) onProgress(i + 1, total);
        continue;
      }

      try {
        var img = await loadImage(blobOf(src[key], key));
        var small = Math.min(img.naturalWidth || 999, img.naturalHeight || 999) <= 32;
        var canvas = render(img, 64, !small);
        var bytes = await toBytes(canvas);
        /* 超过 4KB 就降到 32×32 再编一次，图标本来也不需要那么大 */
        if (bytes.length > 4096) {
          bytes = await toBytes(render(img, 32, !small));
        }
        src['src/site-icons/' + id + '.png'] = bytes;
        cache[id] = { m: stamp, b: bytes };
        ok++;
        if (isCustom) customN++;
      } catch (e) {
        fail++;
        failed.push(id);
        delete cache[id];
      }
      if (onProgress) onProgress(i + 1, total);
    }

    /* 已经删掉的图标别一直留在缓存里 */
    Object.keys(cache).forEach(function (id) {
      if (ids.indexOf(id) < 0) delete cache[id];
    });

    return { ok: ok, fail: fail, failed: failed, custom: customN, total: total, reused: reused };
  }

  /* 单个文件 → 64×64 PNG（后台「上传图标」用） */
  async function toPng(fileOrBlob, size) {
    var img = await loadImage(fileOrBlob);
    var small = Math.min(img.naturalWidth || 999, img.naturalHeight || 999) <= 32;
    var bytes = await toBytes(render(img, size || 64, !small));
    if (bytes.length > 8192) bytes = await toBytes(render(img, 32, !small));
    return bytes;
  }

  global.SiteIcons = { process: process, toPng: toPng };
})(window);
