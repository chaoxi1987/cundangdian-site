# -*- coding: utf-8 -*-
"""站内题图：宝可梦红绿废案 1200x675，沿用公众号「卡带橙黄」视觉。"""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

SPR = Path(r"F:\AI\其他项目\IdeaBoard\work\2026-12-07_pokemon-redgreen-cut\配图\_sprites")
OUT = Path(r"F:\AI\网站\网站项目\content\blog\images")

BG = (30, 23, 16)
PANEL = (44, 33, 22)
ORANGE = (209, 98, 26)
CREAM = (253, 249, 239)
MUTED = (168, 150, 120)
GOLD = (236, 208, 168)

FB = r"C:\Windows\Fonts\msyhbd.ttc"
FR = r"C:\Windows\Fonts\msyh.ttc"


def font(sz, bold=False):
    return ImageFont.truetype(FB if bold else FR, sz)


def text(d, xy, s, sz, fill, bold=False, anchor=None):
    d.text(xy, s, font=font(sz, bold), fill=fill, anchor=anchor)


def spr(name, target_h):
    im = Image.open(SPR / f"{name}.png").convert("RGBA")
    scale = max(1, round(target_h / im.height))
    return im.resize((im.width * scale, im.height * scale), Image.NEAREST)


def paste(canvas, image, cx, cy):
    canvas.alpha_composite(image, (int(cx - image.width / 2), int(cy - image.height / 2)))


def qmark(size):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([2, 2, size - 2, size - 2], radius=16, fill=(52, 38, 26, 255), outline=MUTED, width=5)
    text(d, (size // 2, size // 2 - 8), "?", int(size * 0.62), ORANGE, True, anchor="mm")
    return im


def hp_bar(d, x, y, w, filled=0.72):
    d.rectangle([x, y, x + w, y + 10], fill=(52, 38, 26, 255), outline=MUTED, width=2)
    d.rectangle([x + 2, y + 2, x + int(w * filled) - 2, y + 8], fill=ORANGE)


W, H = 1200, 675
im = Image.new("RGBA", (W, H), BG + (255,))
d = ImageDraw.Draw(im)
d.rectangle([0, 0, W - 1, H - 1], outline=ORANGE, width=8)
d.rectangle([0, 0, W - 1, 76], fill=PANEL)
d.line([0, 76, W, 76], fill=ORANGE, width=3)
text(d, (44, 40), "存档点  ·  卡带拾录  ·  宝可梦 红 / 绿", 26, GOLD, True, anchor="lm")
for i in range(10):
    col = ORANGE if i < 7 else GOLD
    d.rectangle([W - 190 + i * 17, 32, W - 178 + i * 17, 43], fill=col)

text(d, (60, 208), "宝可梦红绿废案", 104, CREAM, True, anchor="lm")
text(d, (62, 316), "39 个空位，和偷塞进去的梦幻", 40, GOLD, False, anchor="lm")
d.rectangle([62, 352, 470, 358], fill=ORANGE)
hp_bar(d, 62, 392, 430)
text(d, (62, 424), "图鉴 151  ·  内部编号 190  ·  被砍 39", 22, MUTED, False, anchor="lm")

paste(im, spr("pikachu", 160), 735, 468)
paste(im, spr("raichu", 168), 915, 462)
paste(im, qmark(150), 1090, 458)
d = ImageDraw.Draw(im)
text(d, (735, 578), "皮卡丘", 20, CREAM, False, anchor="mm")
text(d, (915, 578), "雷丘", 20, CREAM, False, anchor="mm")
text(d, (1090, 578), "被砍的进化型", 18, ORANGE, True, anchor="mm")

d.rectangle([0, H - 50, W - 1, H - 1], fill=ORANGE)
text(d, (40, H - 26), "考据 · 废案 · 数据空位", 20, (30, 23, 16), True, anchor="lm")

im.convert("RGB").save(OUT / "post-rg-cut-cover.webp", "WEBP", quality=86, method=6)
print("saved", (OUT / "post-rg-cut-cover.webp").stat().st_size, "bytes")
