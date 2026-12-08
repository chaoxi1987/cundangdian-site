# -*- coding: utf-8 -*-
"""NS 好价 2026-12-07 封面（杂志促销页 B 版，参数化一次性脚本）。

沿用 12-02 / 12-04 的版式：米黄纸 + 网点 + 红色斜条 + 爆炸贴 +
两张倾斜齿孔券。只换日期、款数、副标题和输出文件名。
输出：content/blog/images/ns-deals-20261207.webp
"""
import math
import os

from PIL import Image, ImageDraw

import cover_deals_retro as base

W, H = base.W, base.H
put, tw = base.put, base.tw

DATE = "12.07"
CART = "55"
DIGI = "19"
SUB = "三款数字版今天截止 · 多来源并列区间"

PAPER, INK = (243, 230, 202), (43, 27, 18)
RED, YEL = (196, 62, 28), (245, 196, 82)
CREAM = (246, 233, 215)
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                       "content", "blog", "images")


def main():
    im = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(im)
    for y in range(0, H, 4):
        d.line([(0, y), (W, y)], fill=(238, 222, 190))
    for gy in range(0, H, 16):
        for gx in range(0, W, 16):
            if (gx + gy) % 64 < 16:
                d.ellipse([gx, gy, gx + 3, gy + 3], fill=(232, 208, 168))
    d.polygon([(0, H), (0, 566), (W, 476), (W, H)], fill=RED)
    d.polygon([(0, H), (0, 602), (W, 512), (W, H)], fill=INK)

    cx, cy, r1, r2 = 1058, 132, 118, 86
    pts = []
    for i in range(32):
        a = math.pi * 2 * i / 32
        r = r1 if i % 2 == 0 else r2
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    d.polygon(pts, fill=RED, outline=INK, width=6)
    put(im, "好价", (cx - tw("好价", 4) // 2, cy - 40), 4, CREAM)
    put(im, DATE, (cx - tw(DATE, 2) // 2, cy + 18), 2, YEL)

    put(im, "NS", (60, 46), 10, INK)
    put(im, "好价", (60, 156), 10, RED, stroke=1, stroke_fill=INK)
    put(im, "卡带 %s 款 · 数字版 %s 款" % (CART, DIGI), (64, 306), 3, INK)
    put(im, SUB, (64, 360), 2, (120, 84, 50))

    def coupon(num, label, color, angle, center):
        cw, ch = 380, 156
        c = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cd = ImageDraw.Draw(c)
        cd.rectangle([0, 0, cw - 1, ch - 1], fill=CREAM)
        cd.rectangle([0, 0, cw - 1, ch - 1], outline=color, width=8)
        cd.rectangle([14, 14, cw - 15, ch - 15], outline=color, width=2)
        for x in range(18, cw - 10, 26):
            cd.ellipse([x - 9, -9, x + 9, 9], fill=PAPER)
            cd.ellipse([x - 9, ch - 9, x + 9, ch + 9], fill=PAPER)
        put(c, num, (20, 10), 7, color)
        put(c, label, (214, 50), 3, INK)
        c = c.rotate(angle, expand=True, resample=Image.BICUBIC)
        im.paste(c, (center[0] - c.width // 2, center[1] - c.height // 2), c.split()[3])

    coupon(CART, "款卡带", RED, 5, (766, 336))
    coupon(DIGI, "款数字版", INK, -5, (836, 508))

    put(im, "存档点 · 价格快照", (64, 568), 2, CREAM)
    put(im, "以商品页当时显示为准", (64, 610), 2, YEL)

    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, "ns-deals-20261207.webp")
    im.save(path, "WEBP", quality=82, method=6)
    return path


if __name__ == "__main__":
    p = main()
    print(p, os.path.getsize(p), "bytes")
