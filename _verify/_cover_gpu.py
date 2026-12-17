# -*- coding: utf-8 -*-
"""2026-12-15 显卡行情稿题图。

配色四层：暖白底 + 深墨边与标题 + 青绿显卡 + 砖红折线。
字号整体放大，副标拆两行撑住中段，插画占满右半，避免四角空。
"""
import os
import sys

sys.path.insert(0, r"F:\AI\网站\网站项目\_verify")
import make_covers as mc
from PIL import Image, ImageDraw

OUT_DIR = r"F:\AI\网站\文章存档"

W, H = 1200, 675
BG = (250, 249, 246)
GRID = (234, 233, 227)
INK = (28, 40, 44)
TEAL = (30, 106, 102)
TEAL_SOFT = (208, 226, 222)
ACCENT = (188, 72, 34)
GRAY = (124, 122, 116)
WHITE = (255, 255, 255)


def bg():
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    for x in range(0, W, 8):
        d.line([(x, 0), (x, H)], fill=GRID)
    for y in range(0, H, 8):
        d.line([(0, y), (W, y)], fill=GRID)
    d.rectangle([0, 0, W - 1, H - 1], outline=INK, width=14)
    d.rectangle([14, 14, W - 15, H - 15], outline=WHITE, width=4)
    return im


def box(d, x, y, w, h, fill=WHITE, edge=INK, t=8):
    d.rectangle([x + 8, y + 8, x + w + 8, y + h + 8], fill=INK)
    d.rectangle([x, y, x + w, y + h], fill=edge)
    d.rectangle([x + t, y + t, x + w - t, y + h - t], fill=fill)


def fan(d, cx, cy, s):
    """八角风扇盘：浅青底盘 + 深青八角环 + 白轴。"""
    n = s // 8
    d.rectangle([cx + n, cy, cx + s - n, cy + s], fill=TEAL_SOFT)
    d.rectangle([cx, cy + n, cx + s, cy + s - n], fill=TEAL_SOFT)
    m, r, c = s // 2, s // 4, s // 9
    d.rectangle([cx + m - r, cy + m - r + c, cx + m + r, cy + m + r - c], fill=TEAL)
    d.rectangle([cx + m - r + c, cy + m - r, cx + m + r - c, cy + m + r], fill=TEAL)
    d.rectangle([cx + m - c, cy + m - c, cx + m + c, cy + m + c], fill=WHITE)


def art_gpu(d, x, y):
    """上扬折线（砖红）+ 三风扇显卡正面（青绿）+ 挡板（深墨）。"""
    # 折线
    pts = [(x + 26, y + 150), (x + 122, y + 128), (x + 218, y + 138),
           (x + 314, y + 98), (x + 414, y + 64)]
    for i in range(len(pts) - 1):
        d.line([pts[i], pts[i + 1]], fill=ACCENT, width=12)
    d.rectangle([x + 16, y + 128, x + 56, y + 168], fill=INK)
    d.rectangle([x + 392, y + 42, x + 432, y + 82], fill=INK)

    # 显卡卡体（440×190，接近三风扇双槽卡的比例）
    box(d, x + 10, y + 200, 440, 190)
    fan(d, x + 18, y + 227, 136)
    fan(d, x + 162, y + 227, 136)
    fan(d, x + 306, y + 227, 136)
    # 挡板
    d.rectangle([x + 456, y + 190, x + 474, y + 400], fill=INK)


def main():
    im = bg()
    d = ImageDraw.Draw(im)
    art_gpu(d, 690, 160)

    d.rectangle([56, 166, 66, 296], fill=ACCENT)
    mc.paste_text(im, "存档点", (88, 108), 3, GRAY)
    mc.paste_text(im, "显卡行情", (88, 170), 10, INK)
    mc.paste_text(im, "半年涨三千", (88, 340), 5, ACCENT)
    mc.paste_text(im, "一天差两千九", (88, 412), 5, ACCENT)
    d.rectangle([88, 508, 428, 518], fill=INK)
    mc.paste_text(im, "15 款在售 · 到手价含券与补贴", (88, 566), 3, GRAY)

    path = os.path.join(OUT_DIR, "post-gpu-market.png")
    im.save(path, optimize=True)
    print("wrote", path, os.path.getsize(path))


if __name__ == "__main__":
    main()
