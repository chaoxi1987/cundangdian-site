# -*- coding: utf-8 -*-
"""2026-12-19 NS 好价判断指南稿题图 v2（B 方案：商店页裁剪，去掉价格与按钮栏）。

底图：_cover_tmp/nin-top.png（nintendo.com 商品页无头 Chrome 截图）。
右侧只保留：商品主视觉 + 版本/档位选择块；价格、下载按钮、券链接一律裁掉。
输出预览：_cover_tmp/ns-judge-preview.png（定稿后再落 content/blog/images/）。
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = os.path.join(ROOT, "_verify", "_cover_tmp")
SRC = os.path.join(TMP, "nin-top.png")
OUT_PREVIEW = os.path.join(TMP, "ns-judge-preview.png")

W, H = 1200, 675
FONT = os.path.join(ROOT, "_verify", "fusion-pixel-12px-full.ttf")

PANEL = (40, 46, 120)
WHITE = (255, 255, 255)
ACCENT = (126, 138, 226)
NOTE = (176, 182, 218)
CARD_BG = (255, 255, 255)

BASE_FONT = ImageFont.truetype(FONT, 12)

# 右侧区域
RX, RY, RW, RH = 500, 80, 660, 515


def text_layer(s, scale, stroke=0):
    tmp = Image.new("RGBA", (12 * max(1, len(s)) + 24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(tmp)
    d.fontmode = "1"
    d.text((2, 2), s, font=BASE_FONT, fill=(0, 0, 0, 255),
           stroke_width=stroke, stroke_fill=(0, 0, 0, 0))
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


def cover_crop(im, tw, th):
    sw, sh = im.size
    target = tw / th
    r = sw / sh
    if r > target:
        nw = int(sh * target)
        x0 = (sw - nw) // 2
        im = im.crop((x0, 0, x0 + nw, sh))
    else:
        nh = int(sw / target)
        y0 = (sh - nh) // 2
        im = im.crop((0, y0, sw, y0 + nh))
    return im.resize((tw, th), Image.LANCZOS)


def main():
    page = Image.open(SRC).convert("RGB")

    im = Image.new("RGB", (W, H), PANEL)
    d = ImageDraw.Draw(im)

    # 右侧白卡
    d.rectangle([RX - 14, RY - 14, RX + RW + 14, RY + RH + 14], fill=CARD_BG)

    # 商品主视觉（左上大图块）
    hero = page.crop((118, 214, 778, 586))
    hero = cover_crop(hero, RW, 280)
    im.paste(hero, (RX, RY))

    # 版本选择块（右下，只留三条机种选项；不含价格、按钮、档位下拉）
    ver = page.crop((826, 272, 1232, 455))
    ver = cover_crop(ver, RW, 190)
    im.paste(ver, (RX, RY + 295))

    # 卡片外框
    d.rectangle([RX - 14, RY - 14, RX + RW + 14, RY + RH + 14],
                outline=ACCENT, width=6)

    # 左栏文字
    paste(im, "存档点", (72, 100), 2, NOTE)
    paste(im, "好价判断", (72, 190), 8, WHITE)
    paste(im, "卡带 · 券档 · 后封", (72, 350), 3, ACCENT)
    d.rectangle([72, 410, 380, 420], fill=ACCENT)
    paste(im, "Switch 购买判断 · 以结算页为准", (72, 465), 2, NOTE)
    paste(im, "12.19 · 选购指南", (72, 535), 3, ACCENT)

    im.save(OUT_PREVIEW, optimize=True)
    print("wrote", OUT_PREVIEW, os.path.getsize(OUT_PREVIEW))


if __name__ == "__main__":
    main()
