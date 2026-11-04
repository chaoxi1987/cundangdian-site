from PIL import Image, ImageDraw
import json, os
ROOT = r'F:/AI/网站/网站项目'
data = json.load(open(os.path.join(ROOT, 'data', 'handhelds.json'), encoding='utf-8'))
items = data['handhelds']
cols, rows = 5, 8
tw, th = 256, 192
pad = 10
label = 18
W = cols * (tw + pad) + pad
H = rows * (th + pad + label) + pad + 28
sheet = Image.new('RGB', (W, H), (245, 244, 252))
d = ImageDraw.Draw(sheet)
pass
for i, h in enumerate(items[:cols * rows]):
    p = os.path.join(ROOT, 'src', 'img', 'handhelds', h['img'])
    im = Image.open(p).resize((tw, th), Image.NEAREST)
    x = pad + (i % cols) * (tw + pad)
    y = 28 + pad + (i // cols) * (th + pad + label)
    sheet.paste(im, (x, y))
    d.text((x + 2, y + th + 3), h['name'][:26], fill=(40, 36, 70))
sheet.save(r'F:/AI/网站/网站项目/docs/掌机缩略图-40台.png')
print(sheet.size)

