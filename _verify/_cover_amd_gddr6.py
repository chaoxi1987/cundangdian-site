# -*- coding: utf-8 -*-
"""2026-12-22 GDDR6 / AMD 调价稿题图（站长选定 A 方案）。

底图：F:/AI/网站/vibe_images/cover-amd-gddr6-base-a_*.png（AI 生成，右置玻璃板+GDDR6 颗粒，左侧留白）
处理：去「AI生成」水印 → 左侧延展 120px → 裁 16:9 → 1200×675 → 叠站点像素字。
输出：content/blog/images/post-amd-gddr6-hike.webp
预览：_verify/_cover_tmp/gddr6-cover-A-preview.png
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = r"F:\AI\网站\vibe_images\cover-amd-gddr6-base-a_1797941342481_daf4d632.png"
OUT = os.path.join(ROOT, "content", "blog", "images", "post-amd-gddr6-hike.webp")
PREVIEW = os.path.join(ROOT, "_verify", "_cover_tmp", "gddr6-cover-A-preview.png")

W, H = 1200, 675
FONT = os.path.join(ROOT, "_verify", "fusion-pixel-12px-full.ttf")
BASE_FONT = ImageFont.truetype(FONT, 12)

INK = (26, 42, 38)
GREEN = (22, 96, 78)
RED = (188, 72, 34)
MUTED = (104, 118, 112)


def text_layer(s, scale, stroke=0):
    tmp = Image.new("RGBA", (12 * max(1, len(s)) + 24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(tmp)
    d.fontmode = "1"
    d.text((2, 2), s, font=BASE_FONT, fill=(0, 0, 0, 255), stroke_width=stroke, stroke_fill=(0, 0, 0, 255))
    bbox = tmp.getbbox()
    if not bbox:
        return Image.new("RGBA", (1, 1), (0, 0, 0, 0))
    tmp = tmp.crop(bbox)
    return tmp.resize((tmp.width * scale, tmp.height * scale), Image.NEAREST)


def paste(im, s, xy, scale, color, max_w=None):
    layer = text_layer(s, scale)
    if max_w is not None:
        while layer.width > max_w and scale > 1:
            scale -= 1
            layer = text_layer(s, scale)
    px = layer.split()[3].point(lambda a: 255 if a > 0 else 0)
    solid = Image.new("RGBA", layer.size, color + (255,))
    im.paste(solid, xy, px)
    print("  %-28s scale=%d size=%dx%d at %s" % (s, scale, layer.width, layer.height, xy))
    return layer.width, layer.height


def build_base():
    im = Image.open(BASE).convert("RGB")
    # 1) 去右下角「AI生成」水印：区域内逐行用左右两侧地板色线性插值填平
    wm = (1640, 948, 1788, 1016)
    w, h = wm[2] - wm[0], wm[3] - wm[1]
    px = im.load()
    for y in range(wm[1], wm[3]):
        ls = [px[wm[0] - 1 - k, y] for k in range(6)]
        rs = [px[wm[2] + k, y] for k in range(4)]
        L = tuple(sum(c[i] for c in ls) / 6.0 for i in range(3))
        R = tuple(sum(c[i] for c in rs) / 4.0 for i in range(3))
        for x in range(wm[0], wm[2]):
            t = (x - wm[0]) / float(w - 1)
            px[x, y] = tuple(int(round(L[i] + (R[i] - L[i]) * t)) for i in range(3))
    # 上、下沿各 8px 与原图做渐混，去掉硬接缝
    for i in range(8):
        a = (i + 1) / 9.0
        for x in range(wm[0], wm[2]):
            top_out = px[x, wm[1] - 1]
            bot_out = px[x, wm[3]]
            cur_t = px[x, wm[1] + i]
            cur_b = px[x, wm[3] - 1 - i]
            px[x, wm[1] + i] = tuple(int(round(top_out[k] * (1 - a) + cur_t[k] * a)) for k in range(3))
            px[x, wm[3] - 1 - i] = tuple(int(round(bot_out[k] * (1 - a) + cur_b[k] * a)) for k in range(3))

    # 2) 左侧延展 120px（拉最左 6 列渐变），再裁到 16:9（保 1024 高，宽 1820）
    pad = 120
    strip = im.crop((0, 0, 6, im.height)).resize((pad, im.height), Image.BILINEAR)
    canvas = Image.new("RGB", (im.width + pad, im.height))
    canvas.paste(strip, (0, 0))
    canvas.paste(im, (pad, 0))
    cw = 1820
    canvas = canvas.crop((0, 0, cw, canvas.height))
    return canvas.resize((W, H), Image.LANCZOS)


def main():
    im = build_base().convert("RGBA")
    d = ImageDraw.Draw(im)
    MAXW = 470

    paste(im, "存档点", (72, 104), 2, MUTED, MAXW)
    paste(im, "GDDR6", (72, 152), 12, INK, MAXW)
    paste(im, "显存涨两成", (72, 330), 6, RED, MAXW)
    paste(im, "AMD 显卡 1 月再调价", (72, 420), 3, INK, MAXW)
    d.rectangle([72, 482, 72 + 340, 492], fill=GREEN)
    paste(im, "华擎 12 月已调五档 +50 到 +600 元", (72, 514), 2, MUTED, MAXW)
    paste(im, "2026 年 12 月 22 日 · 硬件观察", (72, 604), 2, MUTED, MAXW)

    rgb = im.convert("RGB")
    rgb.save(PREVIEW, optimize=True)
    print("preview:", PREVIEW, os.path.getsize(PREVIEW))
    rgb.save(OUT, "WEBP", quality=90, optimize=True)
    print("final:", OUT, os.path.getsize(OUT))


if __name__ == "__main__":
    main()
