# -*- coding: utf-8 -*-
"""按用户提供的原始封面工程参数，精确移除网站封面左下角身份角标。

只修补角标所占的矩形区域：先恢复工程中的深蓝底色，再恢复 36px 网格。
标题、副标题、40 周年徽章及其余像素不重绘。
"""
from pathlib import Path
from PIL import Image, ImageDraw
import hashlib

ROOT = Path(r"F:\AI\网站\网站项目")
SRC = ROOT / "content" / "blog" / "images" / "post-dq-cover.png"
BACKUP = ROOT / "backup" / "dq-images-before-webp-20261124" / SRC.name
OUTPUTS = Path(r"F:\AI\网站\outputs")
OUTPUTS.mkdir(parents=True, exist_ok=True)
CLEAN_PNG = OUTPUTS / "post-dq-cover-clean.png"
FINAL_WEBP = ROOT / "content" / "blog" / "images" / "post-dq-cover.webp"

BG = (9, 26, 62)
GRID = (16, 38, 78)
original = Image.open(SRC).convert("RGB")
assert original.size == (1200, 675), original.size
clean = original.copy()
draw = ImageDraw.Draw(clean)

# 与原始工程 _make_images.py 的 cover(1200, 675) 完全一致。
w, h = original.size
tx = int(w * 0.055)
bw, bh = int(w * 0.30), int(h * 0.085)
by = h - int(h * 0.15)
box = (tx - 3, by - 3, tx + bw + 3, by + bh + 3)
draw.rectangle(box, fill=BG)
for x in range(0, w, 36):
    if box[0] <= x <= box[2]:
        draw.line([(x, box[1]), (x, box[3])], fill=GRID, width=1)
for y in range(0, h, 36):
    if box[1] <= y <= box[3]:
        draw.line([(box[0], y), (box[2], y)], fill=GRID, width=1)

# 角标之外必须逐像素一致。
a, b = original.load(), clean.load()
changed_outside = 0
for y in range(h):
    for x in range(w):
        if not (box[0] <= x <= box[2] and box[1] <= y <= box[3]) and a[x, y] != b[x, y]:
            changed_outside += 1
assert changed_outside == 0, changed_outside
clean.save(CLEAN_PNG, optimize=True)
clean.save(FINAL_WEBP, "WEBP", quality=82, method=6, near_lossless=False)

if not BACKUP.exists():
    BACKUP.parent.mkdir(parents=True, exist_ok=True)
    BACKUP.write_bytes(SRC.read_bytes())
print("修补区域:", box)
print("角标外改动像素:", changed_outside)
print("原封面:", SRC.stat().st_size, "B")
print("干净 PNG:", CLEAN_PNG, CLEAN_PNG.stat().st_size, "B")
print("发布 WebP:", FINAL_WEBP.name, FINAL_WEBP.stat().st_size, "B, 1200x675, q82, method6")
print("原封面 SHA256:", hashlib.sha256(SRC.read_bytes()).hexdigest())
print("WebP SHA256:", hashlib.sha256(FINAL_WEBP.read_bytes()).hexdigest())
