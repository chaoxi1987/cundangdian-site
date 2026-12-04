# -*- coding: utf-8 -*-
"""NS 好价票签封面（2026-12-02 建）

沿用 11-25 / 11-27 / 11-30 三期的深绿票签样式：深绿底、奶油色大标题、
两张倾斜票签（前绿后奶油，右上角一小块黄色），左下日期加一道橙线。
只给「NS 好价」系列出图，不替换 make_covers.py 里的通用分类封面。

用法：
  python _verify/make_deals_cover.py                 # 按下方默认值出 12-02 这张
  python _verify/make_deals_cover.py 2026-12-09 42 38  # 日期 + 卡带数 + 数字版数
输出：content/blog/images/ns-deals-YYYYMMDD.webp（1200×675）
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

PROJ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(PROJ, 'content', 'blog', 'images')

W, H = 1200, 675
S = 4  # 先按 4 倍画再缩，边缘才干净

BG = (43, 71, 59)
CREAM = (246, 233, 215)
YELLOW = (242, 207, 114)
ORANGE = (200, 131, 79)
INK = (37, 64, 47)

FONT_BOLD = 'C:/Windows/Fonts/msyhbd.ttc'


def font(size):
    return ImageFont.truetype(FONT_BOLD, size * S, index=0)


def rounded_ticket(w, h, fill, radius=22, corner=None):
    """画一张带圆角的票签；corner 给 (leg, color) 时在右上角切一块三角。"""
    w, h = w * S, h * S
    r = radius * S
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=r, fill=fill)
    if corner:
        leg, color = corner
        leg *= S
        tri = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        td = ImageDraw.Draw(tri)
        td.polygon([(w - leg, 0), (w, 0), (w, leg)], fill=color)
        # 裁到圆角内，保持右上角弧线
        mask = Image.new('L', (w, h), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], radius=r, fill=255)
        img = Image.alpha_composite(img, Image.composite(tri, Image.new('RGBA', (w, h)), mask))
        d = ImageDraw.Draw(img)
    return img


def ring(img, x, y, rad=13, width=5):
    d = ImageDraw.Draw(img)
    x, y, rad, width = x * S, y * S, rad * S, width * S
    d.ellipse([x - rad, y - rad, x + rad, y + rad], outline=ORANGE, width=width)


def centered_text(img, box_w, box_h, num, label, color, num_size, label_size):
    """票签里「大数字 + 款xx」一行，整体居中，数字与文字底对齐。"""
    d = ImageDraw.Draw(img)
    fn, fl = font(num_size), font(label_size)
    bn = d.textbbox((0, 0), num, font=fn)
    bl = d.textbbox((0, 0), label, font=fl)
    wn, wl = bn[2] - bn[0], bl[2] - bl[0]
    gap = 26 * S
    total = wn + gap + wl
    x = (box_w - total) / 2 - bn[0]
    baseline = box_h / 2 + (bn[3] - bn[1]) / 2 - 4 * S
    d.text((x, baseline - bn[3]), num, font=fn, fill=color)
    d.text((x + wn + gap, baseline - bl[3]), label, font=fl, fill=color)


def paste_rotated(canvas, img, center, angle, shadow=True):
    rot = img.rotate(angle, resample=Image.BICUBIC, expand=True)
    cx, cy = int(center[0] * S), int(center[1] * S)
    pos = (cx - rot.width // 2, cy - rot.height // 2)
    if shadow:
        sh = Image.new('RGBA', rot.size, (0, 0, 0, 0))
        sh.putalpha(rot.getchannel('A').filter(ImageFilter.GaussianBlur(9 * S)))
        sh = Image.composite(Image.new('RGBA', rot.size, (0, 0, 0, 70)), sh, sh.getchannel('A'))
        canvas.alpha_composite(sh, (pos[0] + 2 * S, pos[1] + 8 * S))
    canvas.alpha_composite(rot, pos)


def main():
    date = sys.argv[1] if len(sys.argv) > 1 else '2026-12-02'
    carts = sys.argv[2] if len(sys.argv) > 2 else '40'
    digits = sys.argv[3] if len(sys.argv) > 3 else '35'

    canvas = Image.new('RGBA', (W * S, H * S), BG + (255,))
    d = ImageDraw.Draw(canvas)

    # 左上大标题
    d.text((48 * S, 62 * S), 'NS 好价', font=font(128), fill=CREAM)

    # 后：奶油票签（卡带）
    back = rounded_ticket(540, 260, CREAM + (255,))
    ring(back, 34, 260 - 34)
    centered_text(back, 540 * S, 260 * S, carts, '款卡带', INK, 108, 52)
    paste_rotated(canvas, back, (838, 498), 7)

    # 前：深绿票签（数字版），右上角黄色切角
    front = rounded_ticket(552, 244, BG + (255,), corner=(106, YELLOW + (255,)))
    ring(front, 34, 34)
    centered_text(front, 552 * S, 244 * S, digits, '款数字版', CREAM, 108, 52)
    paste_rotated(canvas, front, (888, 225), 4)

    # 左下日期 + 橙线
    d = ImageDraw.Draw(canvas)
    text = '%s.%s.%s' % (date[:4], date[5:7], date[8:10])
    d.text((50 * S, 596 * S), text, font=font(38), fill=CREAM)
    d.rectangle([268 * S, 624 * S, 364 * S, 629 * S], fill=ORANGE)

    out = canvas.convert('RGB').resize((W, H), Image.LANCZOS)
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, 'ns-deals-%s.webp' % date.replace('-', ''))
    out.save(path, 'WEBP', quality=92, method=6)
    print('写出', path, os.path.getsize(path), 'B', out.size)


if __name__ == '__main__':
    main()
