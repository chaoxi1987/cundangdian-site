# -*- coding: utf-8 -*-
"""2026-12-17 Steam 冬促抢跑稿题图：AI 底图 + 站点像素字叠加。

底图：_cover_tmp/steam-base.png（左侧留白米黄，右侧冬日书桌 PC 场景）。
输出：content/blog/images/post-steam-winter-deals.webp（1200×675）。
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = ROOT
BASE = os.path.join(ROOT, "_verify", "_cover_tmp", "steam-base.png")
OUT = os.path.join(PROJ, "content", "blog", "images", "post-steam-winter-deals.webp")

W, H = 1200, 675
FONT = os.path.join(ROOT, "_verify", "fusion-pixel-12px-full.ttf")

NAVY = (27, 42, 74)
RED = (196, 78, 38)
DARK = (146, 52, 24)
NOTE = (150, 110, 92)

BASE_FONT = ImageFont.truetype(FONT, 12)


def text_layer(s, scale, stroke=0):
    tmp = Image.new("RGBA", (12 * max(1, len(s)) + 24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(tmp)
    d.fontmode = "1"
    d.text((2, 2), s, font=BASE_FONT, fill=(0, 0, 0, 255), stroke_width=stroke, stroke_fill=(0, 0, 0, 255))
    bbox = tmp.getbbox()
    if not bbox:
        return Image.new("RGBA", (1, 1), (0, 0, 0, 0)), 0
    tmp = tmp.crop(bbox)
    return tmp.resize((tmp.width * scale, tmp.height * scale), Image.NEAREST), tmp.width * scale


def paste(im, s, xy, scale, color):
    layer, w = text_layer(s, scale)
    px = layer.split()[3].point(lambda a: 255 if a > 0 else 0)
    solid = Image.new("RGBA", layer.size, color + (255,))
    im.paste(solid, xy, px)
    return w


def main():
    base = Image.open(BASE).convert("RGB").resize((W, H), Image.LANCZOS)
    im = base.convert("RGBA")
    d = ImageDraw.Draw(im)

    paste(im, "存档点", (72, 118), 2, NOTE)

    w_pc = paste(im, "冬促", (72, 196), 8, NAVY)
    paste(im, "抢跑", (72 + w_pc + 24, 196), 8, RED)

    paste(im, "Steam 史低清单", (72, 330), 2, NOTE)
    paste(im, "14 款细目 · 64 款清单", (72, 396), 3, DARK)
    d.rectangle([72, 456, 412, 466], fill=RED)
    paste(im, "价格快照 · 以商店页为准", (72, 500), 2, NOTE)

    # 日期放左侧留白区底部，避免压住桌上的杯子
    paste(im, "12.17", (72, 560), 3, RED)

    im.convert("RGB").save(OUT, "WEBP", quality=88, optimize=True)
    print("wrote", OUT, os.path.getsize(OUT))


if __name__ == "__main__":
    main()
