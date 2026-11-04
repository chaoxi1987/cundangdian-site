from PIL import Image

shot = Image.open(r'F:/AI/网站/_verify/shots/logo-1440.png').convert('RGB')
w, h = shot.size
px = shot.load()
# 找顶栏左侧 0..500 x 0..90 内的“深色像素”范围（logo 是深蓝）
xs, ys = [], []
for y in range(0, 120):
    for x in range(0, 500):
        r, g, b = px[x, y]
        if r < 90 and g < 90 and b > 60:  # 深蓝
            xs.append(x); ys.append(y)
if xs:
    print('bbox', min(xs), min(ys), max(xs), max(ys), '->', max(xs)-min(xs)+1, 'x', max(ys)-min(ys)+1)
else:
    print('none')
