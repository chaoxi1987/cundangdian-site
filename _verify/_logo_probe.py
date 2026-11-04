from PIL import Image

SRC = r'F:/AI/网站/网站项目/src/img/logo-source.png'
im = Image.open(SRC).convert('RGBA')
print('src', im.size)

# 统计主要颜色（去掉近透明）
from collections import Counter
c = Counter()
for px in im.getdata():
    if px[3] > 200:
        c[(px[0] // 16 * 16, px[1] // 16 * 16, px[2] // 16 * 16)] += 1
for col, n in c.most_common(8):
    print(col, n)

bbox = im.getbbox()
print('bbox', bbox)
