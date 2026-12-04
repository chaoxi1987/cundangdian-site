# -*- coding: utf-8 -*-
"""《掌机存储卡怎么选》题图：沿用站内像素封面版式，教学类靛蓝。

调用 make_covers 的 bg/box/paste_text 与主题色，右侧画三张 microSD：
前两张普通卡（系统卡、游戏卡），第三张带 Express 外框，对应三种机器。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make_covers as mc
from PIL import Image, ImageDraw

W, H = 1200, 675
OUT = r"F:\AI\网站\网站项目\content\blog\images\post-sd-cards.webp"


def art_cards(d, x, y):
    """三张竖放的存储卡，依次错开。第三张用深色外框标 Express。"""
    cards = [(0, 0), (136, 40), (272, 80)]
    for i, (dx, dy) in enumerate(cards):
        cx, cy = x + dx, y + dy
        mc.box(d, cx, cy, 118, 158, edge=mc.TEAL)
        # 标签条
        d.rectangle([cx + 16, cy + 16, cx + 102, cy + 50],
                    fill=(mc.TEAL_DARK if i == 2 else mc.TEAL))
        # 两行字条
        d.rectangle([cx + 16, cy + 64, cx + 90, cy + 76], fill=mc.MINT_LINE)
        d.rectangle([cx + 16, cy + 86, cx + 72, cy + 98], fill=mc.MINT_LINE)
        # 底部金手指
        for j in range(4):
            d.rectangle([cx + 18 + j * 22, cy + 124, cx + 32 + j * 22, cy + 146],
                        fill=mc.TEAL_DARK)
        # Express 外框
        if i == 2:
            d.rectangle([cx - 8, cy - 8, cx + 126, cy + 166], outline=mc.TEAL_DARK, width=4)


def main():
    mc.use_theme('guide')
    im = mc.bg()
    d = ImageDraw.Draw(im)
    art_cards(d, 730, 130)
    mc.paste_text(im, '存档点', (72, 132), 2, mc.NOTE)
    mc.paste_text(im, '存储卡', (72, 214), 8, mc.TEAL)
    mc.paste_text(im, '三种机器，三种卡', (72, 392), 3, mc.TEAL_DARK)
    d.rectangle([72, 452, 412, 462], fill=mc.TEAL)
    mc.paste_text(im, '开源掌机 · Switch · Switch 2', (72, 520), 2, mc.NOTE)
    im.save(OUT, 'WEBP', quality=90, method=6)
    print('wrote', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    main()
