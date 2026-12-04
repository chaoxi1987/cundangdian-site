# -*- coding: utf-8 -*-
"""NS 好价封面复古方向样稿（三选一，先出预览不替换正式图）。

A 像素货架：站内同款浅底网格 + 像素货架，最贴站点现有题图语言。
B 杂志促销页：米黄纸 + 网点 + 爆炸贴 + 锯齿优惠券，90 年代电玩杂志味。
C 便利店 POP：亮黄底 + 黑粗边 + 巨号价签，做小图时最抓眼。

用法：py -3 _verify/cover_deals_retro.py
输出：_verify/_preview/deals-cover-{a,b,c}.png
"""
import os

from PIL import Image, ImageDraw, ImageFont

FONT = r"F:\AI\网站\网站项目\_verify\fusion-pixel-12px-full.ttf"
OUT = r"F:\AI\网站\网站项目\_verify\_preview"
W, H = 1200, 675
BASE = ImageFont.truetype(FONT, 12)


def text_layer(s, scale, color, stroke=0, stroke_fill=(0, 0, 0, 255)):
    tmp = Image.new("RGBA", (12 * max(1, len(s)) + 40, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(tmp)
    d.fontmode = "1"
    d.text((4, 4), s, font=BASE, fill=color + (255,), stroke_width=stroke, stroke_fill=stroke_fill)
    bbox = tmp.getbbox()
    if not bbox:
        return Image.new("RGBA", (1, 1), (0, 0, 0, 0))
    tmp = tmp.crop(bbox)
    return tmp.resize((tmp.width * scale, tmp.height * scale), Image.NEAREST)


def put(im, s, xy, scale, color, stroke=0, stroke_fill=(0, 0, 0, 255)):
    layer = text_layer(s, scale, color, stroke, stroke_fill)
    im.paste(layer, xy, layer.split()[3])
    return layer.size


def tw(s, scale):
    return text_layer(s, scale, (0, 0, 0)).width


def th(s, scale):
    return text_layer(s, scale, (0, 0, 0)).height


# ---------------------------------------------------------------- A 像素货架
def variant_a():
    BG, LINE = (253, 237, 230), (248, 221, 208)
    RED, DARK, NOTE = (196, 78, 38), (146, 52, 24), (150, 110, 92)
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    for x in range(0, W, 8):
        d.line([(x, 0), (x, H)], fill=LINE)
    for y in range(0, H, 8):
        d.line([(0, y), (W, y)], fill=LINE)
    d.rectangle([0, 0, W - 1, H - 1], outline=RED, width=12)
    d.rectangle([12, 12, W - 13, H - 13], outline=(255, 255, 255), width=4)

    put(im, "存档点", (72, 120), 2, NOTE)
    put(im, "NS 好价", (72, 196), 8, RED)
    put(im, "卡带 29 · 数字版 49", (72, 388), 3, DARK)
    d.rectangle([72, 452, 412, 462], fill=RED)
    put(im, "2026.12.04 价格快照", (72, 500), 2, NOTE)

    # 右侧货架：两层板 + 卡带 + 层板价签
    bx, by = 700, 120
    # 柜体
    d.rectangle([bx + 10, by + 10, bx + 450, by + 430], fill=DARK)
    d.rectangle([bx, by, bx + 440, by + 420], fill=RED)
    d.rectangle([bx + 12, by + 12, bx + 428, by + 408], fill=BG)
    # 两层隔板
    for sy in (by + 178, by + 348):
        d.rectangle([bx + 12, sy, bx + 428, sy + 14], fill=RED)
        d.rectangle([bx + 12, sy + 14, bx + 428, sy + 22], fill=DARK)
    # 上层三盒卡带
    for i, (ox, hgt, col) in enumerate(((46, 108, (84, 42, 116)), (150, 96, (36, 112, 108)), (250, 116, (150, 96, 34)))):
        cx = bx + ox
        d.rectangle([cx, by + 178 - hgt, cx + 88, by + 176], fill=col)
        d.rectangle([cx + 10, by + 178 - hgt + 10, cx + 78, by + 178 - hgt + 44], fill=(246, 233, 215))
        d.rectangle([cx + 10, by + 178 - hgt + 54, cx + 60, by + 178 - hgt + 62], fill=(246, 233, 215))
    # 下层一大盒 + 小卡带
    d.rectangle([bx + 46, by + 246, bx + 206, by + 346], fill=(84, 42, 116))
    d.rectangle([bx + 58, by + 258, bx + 194, by + 300], fill=(246, 233, 215))
    d.rectangle([bx + 58, by + 312, bx + 150, by + 322], fill=(246, 233, 215))
    d.rectangle([bx + 236, by + 276, bx + 316, by + 346], fill=(36, 112, 108))
    d.rectangle([bx + 246, by + 286, bx + 306, by + 310], fill=(246, 233, 215))
    # 层板价签
    tag = [(bx + 60, "29"), (bx + 250, "49")]
    for tx, num in tag:
        d.rectangle([tx, by + 356, tx + 120, by + 408], fill=DARK)
        d.rectangle([tx + 6, by + 362, tx + 114, by + 402], fill=(255, 214, 90))
        put(im, num, (tx + 18, by + 360), 3, DARK)
        put(im, "款", (tx + 78, by + 368), 2, DARK)
    path = os.path.join(OUT, "deals-cover-a.png")
    im.save(path)
    return path


# ------------------------------------------------------------ B 杂志促销页
def variant_b():
    PAPER, INK = (243, 230, 202), (43, 27, 18)
    RED, YEL = (196, 62, 28), (245, 196, 82)
    im = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(im)
    # 纸张横纹 + 网点
    for y in range(0, H, 4):
        d.line([(0, y), (W, y)], fill=(238, 222, 190))
    for gy in range(0, H, 16):
        for gx in range(0, W, 16):
            if (gx + gy) % 64 < 16:
                d.ellipse([gx, gy, gx + 3, gy + 3], fill=(232, 208, 168))
    # 底部红色斜条
    d.polygon([(0, H), (0, 566), (W, 476), (W, H)], fill=RED)
    d.polygon([(0, H), (0, 602), (W, 512), (W, H)], fill=INK)

    # 爆炸贴（放右上角，只露大半）
    import math
    cx, cy, r1, r2 = 1058, 132, 118, 86
    pts = []
    for i in range(32):
        a = math.pi * 2 * i / 32
        r = r1 if i % 2 == 0 else r2
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    d.polygon(pts, fill=RED, outline=INK, width=6)
    put(im, "好价", (cx - tw("好价", 4) // 2, cy - 40), 4, (246, 233, 215))
    put(im, "12.04", (cx - tw("12.04", 2) // 2, cy + 18), 2, YEL)

    # 标题
    put(im, "NS", (60, 46), 10, INK)
    put(im, "好价", (60, 156), 10, RED, stroke=1, stroke_fill=INK)
    put(im, "卡带 29 款 · 数字版 49 款", (64, 306), 3, INK)
    put(im, "冬促到期收尾 · 新一批日常折扣", (64, 360), 2, (120, 84, 50))

    # 两张倾斜优惠券：文字先画在券上，再整张旋转，位置可控
    def coupon(num, label, color, angle, center):
        cw, ch = 380, 156
        c = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cd = ImageDraw.Draw(c)
        cd.rectangle([0, 0, cw - 1, ch - 1], fill=(246, 233, 215))
        cd.rectangle([0, 0, cw - 1, ch - 1], outline=color, width=8)
        cd.rectangle([14, 14, cw - 15, ch - 15], outline=color, width=2)
        # 上下齿孔
        for x in range(18, cw - 10, 26):
            cd.ellipse([x - 9, -9, x + 9, 9], fill=(243, 230, 202))
            cd.ellipse([x - 9, ch - 9, x + 9, ch + 9], fill=(243, 230, 202))
        put(c, num, (20, 10), 7, color)
        put(c, label, (214, 50), 3, INK)
        c = c.rotate(angle, expand=True, resample=Image.BICUBIC)
        im.paste(c, (center[0] - c.width // 2, center[1] - c.height // 2), c.split()[3])

    coupon("29", "款卡带", RED, 5, (766, 336))
    coupon("49", "款数字版", INK, -5, (836, 508))

    # 底部信息条
    put(im, "存档点 · 价格快照", (64, 568), 2, (246, 233, 215))
    put(im, "以商品页当时显示为准", (64, 610), 2, YEL)

    path = os.path.join(OUT, "deals-cover-b.png")
    im.save(path)
    return path


# ---------------------------------------------------------- C 便利店 POP 牌
def variant_c():
    YEL, INK, RED, CREAM = (250, 205, 60), (32, 26, 22), (203, 48, 32), (255, 240, 205)
    im = Image.new("RGB", (W, H), YEL)
    d = ImageDraw.Draw(im)
    # 斜纹底
    for i in range(-H, W, 44):
        d.polygon([(i, 0), (i + 18, 0), (i + 18 - H, H), (i - H, H)], fill=(247, 193, 42))
    # 黑白粗边
    d.rectangle([0, 0, W - 1, H - 1], outline=INK, width=18)
    d.rectangle([18, 18, W - 19, H - 19], outline=CREAM, width=6)

    # 顶部红条 + 店名
    d.rectangle([18, 18, W - 19, 96], fill=RED)
    put(im, "存档点", (44, 36), 3, CREAM)
    put(im, "NS 好价 · 12 月 4 日", (W - 40 - tw("NS 好价 · 12 月 4 日", 2), 44), 2, CREAM)

    # 两块价签
    for x, num, label, col in ((60, "29", "款卡带", INK), (620, "49", "款数字版", RED)):
        d.rectangle([x + 12, 156, x + 512, 492], fill=INK)
        d.rectangle([x, 144, x + 500, 480], fill=CREAM)
        d.rectangle([x + 10, 154, x + 490, 470], outline=col, width=5)
        put(im, num, (x + 54, 214), 13, col)
        put(im, label, (x + 70, 388), 4, INK)
        # 红色小标签
        d.rectangle([x + 320, 180, x + 470, 236], fill=col)
        put(im, "好价", (x + 342, 192), 2, CREAM)

    # 底部日期条
    d.rectangle([18, 528, W - 19, 656], fill=INK)
    put(im, "2026.12.04 快照", (46, 554), 3, YEL)
    put(im, "券后价需持券 · 以商品页为准", (490, 562), 2, CREAM)

    path = os.path.join(OUT, "deals-cover-c.png")
    im.save(path)
    return path


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for fn in (variant_a, variant_b, variant_c):
        print(fn.__name__, fn())
