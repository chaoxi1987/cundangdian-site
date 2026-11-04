from PIL import Image
for p in [r'F:/AI/网站/网站项目/src/img/logo-header.png', r'F:/AI/网站/网站项目/dist/assets/img/logo-header.png']:
    im = Image.open(p).convert('RGBA')
    print(p.split('/')[-2:], im.size, 'alpha bbox', im.split()[3].getbbox())
