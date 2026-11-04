# -*- coding: utf-8 -*-
"""给每台开源掌机生成一张像素风缩略图（320x240），写回 handhelds.json 的 img 字段。

画的是「正面示意图」：机身按 form 分横竖，屏幕按分辨率比例，左边十字键、右边四键，
横版加两个摇杆。全部用硬边矩形，跟站内像素风一致，不涉及任何厂商实拍图。
"""
import json, os
from PIL import Image, ImageDraw

ROOT = r'F:/AI/网站/网站项目'
OUT = os.path.join(ROOT, 'src', 'img', 'handhelds')
os.makedirs(OUT, exist_ok=True)

LINE = (74, 63, 160)
INK = (30, 26, 64)
FACE = (251, 250, 255)
GLASS = (214, 211, 238)
BODY = (236, 235, 248)
ACCENT = (91, 71, 214)
MUTED = (160, 156, 198)

VENDOR = {
    'Anbernic': (143, 220, 239),   # teal
    'Retroid': (255, 209, 102),    # yellow
    'AYN': (169, 194, 245),        # sky
    'Powkiddy': (247, 168, 192),   # coral
    'Miyoo': (168, 230, 196),      # mint
    'TrimUI': (185, 170, 255),     # grape
}


def aspect(h):
    try:
        w, hh = [int(x) for x in str(h.get('resolution', '4:3')).replace('×', 'x').split('x')]
        return w / hh
    except Exception:
        return 4 / 3


def box(d, x0, y0, x1, y1, fill, edge=LINE, w=3):
    d.rectangle([x0, y0, x1, y1], fill=fill)
    if edge:
        for i in range(w):
            d.rectangle([x0 + i, y0 + i, x1 - i, y0 + i], fill=edge)
            d.rectangle([x0 + i, y1 - i, x1 - i, y1 - i], fill=edge)
            d.rectangle([x0 + i, y0 + i, x0 + i, y1 - i], fill=edge)
            d.rectangle([x1 - i, y0 + i, x1 - i, y1 - i], fill=edge)


def dpad(d, cx, cy, s, col):
    a = max(6, s // 3)
    d.rectangle([cx - a, cy - s // 2, cx + a, cy + s // 2], fill=col)
    d.rectangle([cx - s // 2, cy - a, cx + s // 2, cy + a], fill=col)


def face_buttons(d, cx, cy, s, col):
    r = max(5, s // 4)
    for dx, dy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        x, y = cx + dx * s // 2, cy + dy * s // 2
        d.rectangle([x - r, y - r, x + r, y + r], fill=col)


def stick(d, cx, cy, r, col):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=FACE, outline=LINE, width=2)
    d.ellipse([cx - r // 2, cy - r // 2, cx + r // 2, cy + r // 2], fill=col)


def draw(h):
    W, H = 320, 240
    im = Image.new('RGB', (W, H), (245, 244, 252))
    d = ImageDraw.Draw(im)
    tint = VENDOR.get(h.get('vendor', ''), (200, 200, 230))
    ar = aspect(h)
    vertical = h.get('form') != 'h'

    if vertical:
        bw, bh = 150, 200
        x0, y0 = (W - bw) // 2, (H - bh) // 2
        box(d, x0, y0, x0 + bw, y0 + bh, BODY)
        # 屏幕：宽固定，高按比例
        sw = bw - 28
        sh = int(sw / ar)
        if sh > 110:
            sh = 110
            sw = int(sh * ar)
        sx = x0 + (bw - sw) // 2
        sy = y0 + 14
        box(d, sx, sy, sx + sw, sy + sh, GLASS, LINE, 3)
        # 十字键 + 四键 + 两颗小键
        cy = sy + sh + 34
        dpad(d, x0 + 38, cy, 26, INK)
        face_buttons(d, x0 + bw - 38, cy, 26, tint)
        d.rectangle([x0 + bw // 2 - 16, cy + 30, x0 + bw // 2 - 6, cy + 36], fill=MUTED)
        d.rectangle([x0 + bw // 2 + 6, cy + 30, x0 + bw // 2 + 16, cy + 36], fill=MUTED)
    else:
        bw, bh = 300, 150
        x0, y0 = (W - bw) // 2, (H - bh) // 2
        box(d, x0, y0, x0 + bw, y0 + bh, BODY)
        sh = bh - 30
        sw = int(sh * ar)
        if sw > 170:
            sw = 170
            sh = int(sw / ar)
        sx = x0 + (bw - sw) // 2
        sy = y0 + (bh - sh) // 2
        box(d, sx, sy, sx + sw, sy + sh, GLASS, LINE, 3)
        left = x0 + 34
        right = x0 + bw - 34
        cy = y0 + bh // 2
        if h.get('vendor') in ('Retroid', 'AYN') or 'Pro' in h.get('name', ''):
            dpad(d, left, cy - 26, 22, INK)
            stick(d, left, cy + 30, 12, tint)
            face_buttons(d, right, cy - 26, 22, tint)
            stick(d, right, cy + 30, 12, tint)
        else:
            dpad(d, left, cy, 26, INK)
            face_buttons(d, right, cy, 26, tint)
        d.rectangle([W // 2 - 18, y0 + bh - 12, W // 2 - 8, y0 + bh - 7], fill=MUTED)
        d.rectangle([W // 2 + 8, y0 + bh - 12, W // 2 + 18, y0 + bh - 7], fill=MUTED)

    # 底部厂商色条，便于一眼区分品牌
    d.rectangle([8, H - 14, 8 + 46, H - 8], fill=tint)
    return im


def main():
    p = os.path.join(ROOT, 'data', 'handhelds.json')
    data = json.load(open(p, encoding='utf-8'))
    for h in data['handhelds']:
        fn = h['id'] + '.png'
        draw(h).save(os.path.join(OUT, fn), optimize=True)
        h['img'] = fn
    json.dump(data, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('生成', len(data['handhelds']), '张，输出到', OUT)


if __name__ == '__main__':
    main()
