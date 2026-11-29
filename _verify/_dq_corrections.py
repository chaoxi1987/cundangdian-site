# -*- coding: utf-8 -*-
from pathlib import Path
import hashlib
import shutil
from PIL import Image

ROOT = Path(r"F:\AI\网站\网站项目")
IMAGES = ROOT / "content" / "blog" / "images"
BACKUP = ROOT / "backup" / "dq-images-before-webp-20261124"
BACKUP.mkdir(parents=True, exist_ok=True)

for name in ("post-dq-1.jpg", "post-dq-2.png", "post-dq-cover.png"):
    target = BACKUP / name
    if not target.exists():
        shutil.copy2(IMAGES / name, target)

for source, dest, quality in (
    ("post-dq-1.jpg", "post-dq-1.webp", 88),
    ("post-dq-2.png", "post-dq-2.webp", 88),
):
    src = IMAGES / source
    dst = IMAGES / dest
    with Image.open(src) as image:
        size = image.size
        mode = image.mode
        image.save(dst, "WEBP", quality=quality, method=6)
    with Image.open(dst) as check:
        assert check.size == size, (source, size, check.size)
    print(f"{source}: {size} {mode}, {src.stat().st_size} B -> {dest}: {dst.stat().st_size} B, q={quality}, method=6")

check_path = ROOT / "_verify" / "check.cjs"
backup_check = ROOT / "_verify" / "check.cjs.bak-20261124-dq-fix"
if not backup_check.exists():
    shutil.copy2(check_path, backup_check)
raw = check_path.read_bytes()
newline = b"\r\n" if raw.count(b"\r\n") > raw.count(b"\n") / 2 else b"\n"
insert = """/* 2026-11-24：DQ 文章修正回归。作者字段不再输出，公开页面不出现公众号名。 */
{
  const forbidden = '老登像素迷';
  const leaks = Object.keys(out).filter(p => /\\.html$/.test(p) && typeof out[p] === 'string' && out[p].includes(forbidden));
  console.log('公开 HTML 不出现公众号名:', leaks.length ? ('还有：' + leaks.join('、')) : '通过（0 个页面）');

  const postPages = Object.keys(out).filter(p => /^blog\\/[^/]+\\/index\\.html$/.test(p) && !/http-equiv=\"refresh\"/.test(out[p] || ''));
  const withAuthor = postPages.filter(p => {
    const scripts = out[p].match(/<script type=\"application\\/ld\\+json\">([\\s\\S]*?)<\\/script>/g) || [];
    return scripts.some(s => {
      try {
        const data = JSON.parse(s.replace(/^<script[^>]*>/, '').replace(/<\\/script>$/, ''));
        return data && data['@type'] === 'Article' && Object.prototype.hasOwnProperty.call(data, 'author');
      } catch (_) { return false; }
    });
  });
  console.log('文章结构化数据不输出 author:', withAuthor.length ? ('还有：' + withAuthor.join('、')) : '通过（' + postPages.length + ' 篇）');

  const sitesData = withCats(src['data/sites.json']);
  const jidi = sitesData.sites.find(s => s.id === 'jidiyouxi');
  const games = out['c/games/index.html'] || '';
  const thirdAt = games.indexOf('第三方资源');
  const jidiAt = games.indexOf('jidiyouxi.com');
  const grouped = jidi && jidi.sub === '第三方资源' && thirdAt >= 0 && jidiAt > thirdAt
    && !/<h3 class=\"sub-head\">单机大站<\\/h3>[\\s\\S]*?jidiyouxi\\.com/.test(games);
  console.log('机地归入第三方资源:', grouped ? '通过（分组与页面位置一致）' : '失败：机地仍在单机大站或页面位置不对');
}
"""
marker = "console.log('验收汇总:".encode("utf-8")
pos = raw.find(marker)
if pos < 0:
    raise RuntimeError("找不到验收汇总位置，未修改检查脚本")
prefix = insert.encode("utf-8").replace(b"\n", newline)
if "DQ 文章修正回归".encode("utf-8") not in raw:
    raw = raw[:pos] + prefix + raw[pos:]
    check_path.write_bytes(raw)
    print("check.cjs: 已加入 3 条回归断言并保留原有换行")
else:
    print("check.cjs: 回归断言已存在，跳过")

for name in ("post-dq-1.jpg", "post-dq-2.png"):
    src = IMAGES / name
    if src.exists():
        moved = BACKUP / name
        if moved.exists() and hashlib.sha256(src.read_bytes()).digest() == hashlib.sha256(moved.read_bytes()).digest():
            src.unlink()
            print(f"{name}: 原图已移入备份，发布目录只保留 WebP")
