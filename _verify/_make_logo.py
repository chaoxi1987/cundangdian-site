from PIL import Image

SRC = r'F:/AI/网站/网站项目/src/art/logo-source.png'
OUT_LIGHT = r'F:/AI/网站/网站项目/src/img/logo-header.png'
OUT_DARK = r'F:/AI/网站/网站项目/src/img/logo-header-dark.png'

im = Image.open(SRC).convert('RGBA')
a = im.split()[3]

# 只用“比较实”的像素算 bbox，避免半透明噪点把画布撑满
mask = a.point(lambda v: 255 if v >= 160 else 0)
bb = mask.getbbox()
print('strict bbox', bb, 'canvas', im.size)

x0, y0, x1, y1 = bb
im = im.crop((x0, y0, x1, y1))
print('cropped', im.size, 'ratio', round(im.width / im.height, 3))

H = 120
W = round(im.width * H / im.height)
light = im.resize((W, H), Image.LANCZOS)
light.save(OUT_LIGHT)
print('light', light.size)

dark = im.resize((W, H), Image.LANCZOS)
px = dark.load()
LIGHT = (0xEA, 0xE9, 0xFA)
n = 0
for y in range(H):
    for x in range(W):
        r, g, b, al = px[x, y]
        if al < 8:
            continue
        if b > r + 20 and b > g + 12 and (0.299 * r + 0.587 * g + 0.114 * b) < 120:
            px[x, y] = (LIGHT[0], LIGHT[1], LIGHT[2], al)
            n += 1
dark.save(OUT_DARK)
print('dark', dark.size, 'recolored', n)
