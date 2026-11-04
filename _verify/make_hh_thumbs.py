from PIL import Image, ImageDraw
import json, os

ROOT = r'F:/AI/网站/网站项目'
OUT = os.path.join(ROOT, 'src', 'img', 'handhelds')

LINE = (74, 63, 160)
INK = (30, 26, 64)
FACE = (251, 250, 255)
GLASS = (206, 203, 234)
BODY = (226, 224, 242)
ACCENT = (91, 71, 214)
MUTED = (150, 145, 190)
SHADE = (222, 220, 240)

VENDOR = {
    'Anbernic': (120, 205, 230),
    'Retroid': (245, 195, 80),
    'AYN': (140, 175, 240),
    'Powkiddy': (240, 150, 180),
    'Miyoo': (140, 215, 175),
    'TrimUI': (170, 155, 250),
}

def aspect(h):
    try:
        w, hh = [int(x) for x in str(h.get('resolution', '4:3')).replace('×', 'x').split('x')]
        return w / hh
    except Exception:
        return 4 / 3

def box(d, x0, y0, x1, y1, fill, edge=LINE, w=3):
    d.rectangle([x0, y0, x1, y1], fill=fill)
    for i in range(w):
        d.rectangle([x0 + i, y0 + i, x1 - i, y0 + i], fill=edge)
        d.rectangle([x0 + i, y1 - i, x1 - i, y1 - i], fill=edge)
        d.rectangle([x0 + i, y0 + i, x0 + i, y1 - i], fill=edge)
        d.rectangle([x1 - i, y0 + i, x1 - i, y1 - i], fill=edge)

def dpad(d, cx, cy, s, col):
    a = max(5, s // 3)
    d.rectangle([cx - a, cy - s // 2, cx + a, cy + s // 2], fill=col)
    d.rectangle([cx - s // 2, cy - a, cx + s // 2, cy + a], fill=col)

def round_btn(d, cx, cy, r, col):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col, outline=LINE, width=2)

def face_buttons(d, cx, cy, s, col):
    r = max(4, s // 5)
    for dx, dy in ((0, -1), (1, 0), (0, 1), (-1, 0)):
        round_btn(d, cx + dx * s // 2, cy + dy * s // 2, r, col)

def stick(d, cx, cy, r, col):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=SHADE, outline=LINE, width=2)
    d.ellipse([cx - r // 2, cy - r // 2, cx + r // 2, cy + r // 2], fill=col, outline=LINE, width=1)

def speaker(d, x0, y0, n=5):
    for i in range(n):
        d.rectangle([x0 + i * 6, y0, x0 + i * 6 + 3, y0 + 3], fill=MUTED)

def draw(h):
    W, H = 320, 240
    im = Image.new('RGB', (W, H), (245, 244, 252))
    d = ImageDraw.Draw(im)
    tint = VENDOR.get(h.get('vendor', ''), (200, 200, 230))
    ar = aspect(h)
    vertical = h.get('form') != 'h'
    if not vertical and ar < 1:
        ar = 1 / ar

    if vertical:
        bw, bh = 150, 204
        x0, y0 = (W - bw) // 2, (H - bh) // 2
        box(d, x0, y0, x0 + bw, y0 + bh, BODY)
        d.rectangle([x0 + 4, y0 + bh - 10, x0 + bw - 4, y0 + bh - 4], fill=SHADE)
        sw = bw - 26
        sh = int(sw / ar)
        if sh > 108:
            sh = 108
            sw = int(sh * ar)
        sx = x0 + (bw - sw) // 2
        sy = y0 + 16
        d.rectangle([sx - 4, sy - 4, sx + sw + 4, sy + sh + 4], fill=FACE, outline=LINE, width=2)
        box(d, sx, sy, sx + sw, sy + sh, GLASS, LINE, 2)
        cy = sy + sh + 40
        dpad(d, x0 + 40, cy, 26, INK)
        face_buttons(d, x0 + bw - 42, cy, 24, tint)
        d.rectangle([x0 + bw // 2 - 17, cy + 34, x0 + bw // 2 - 6, cy + 40], fill=MUTED)
        d.rectangle([x0 + bw // 2 + 6, cy + 34, x0 + bw // 2 + 17, cy + 40], fill=MUTED)
        speaker(d, x0 + bw // 2 - 12, y0 + bh - 22)
    else:
        bw, bh = 302, 152
        x0, y0 = (W - bw) // 2, (H - bh) // 2
        box(d, x0, y0, x0 + bw, y0 + bh, BODY)
        d.rectangle([x0 + 4, y0 + bh - 10, x0 + bw - 4, y0 + bh - 4], fill=SHADE)
        sh = bh - 34
        sw = int(sh * ar)
        if sw > 168:
            sw = 168
            sh = int(sw / ar)
        sx = x0 + (bw - sw) // 2
        sy = y0 + (bh - sh) // 2 - 4
        d.rectangle([sx - 4, sy - 4, sx + sw + 4, sy + sh + 4], fill=FACE, outline=LINE, width=2)
        box(d, sx, sy, sx + sw, sy + sh, GLASS, LINE, 2)
        left = x0 + 36
        right = x0 + bw - 36
        cy = y0 + bh // 2 - 4
        if h.get('vendor') in ('Retroid', 'AYN'):
            dpad(d, left, cy - 24, 22, INK)
            stick(d, left, cy + 30, 13, tint)
            face_buttons(d, right, cy - 24, 22, tint)
            stick(d, right, cy + 30, 13, tint)
        else:
            dpad(d, left, cy, 26, INK)
            face_buttons(d, right, cy, 24, tint)
        d.rectangle([W // 2 - 20, y0 + bh - 20, W // 2 - 9, y0 + bh - 14], fill=MUTED)
        d.rectangle([W // 2 + 9, y0 + bh - 20, W // 2 + 20, y0 + bh - 14], fill=MUTED)
    return im

p = os.path.join(ROOT, 'data', 'handhelds.json')
data = json.load(open(p, encoding='utf-8'))
for h in data['handhelds']:
    fn = h['id'] + '.png'
    draw(h).save(os.path.join(OUT, fn), optimize=True)
    h['img'] = fn
json.dump(data, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print('ok', len(data['handhelds']))



