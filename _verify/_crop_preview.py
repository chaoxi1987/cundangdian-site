from PIL import Image

def trim_bottom(path, out, min_keep=600):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    px = im.load()
    # 从底部往上找第一行“有内容”的行（与背景色不同的像素）
    bg = px[2, h - 2]
    row_has = []
    for y in range(h - 1, -1, -1):
        diff = 0
        for x in range(0, w, 7):
            r, g, b = px[x, y]
            if abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) > 24:
                diff += 1
                if diff > 2:
                    break
        row_has.append((y, diff > 2))
        if diff > 2:
            break
    bottom = row_has[-1][0] + 12
    bottom = max(bottom, min_keep)
    bottom = min(bottom, h)
    im.crop((0, 0, w, bottom)).save(out)
    print(path.split('/')[-1], (w, h), '->', (w, bottom))

trim_bottom(r'F:/AI/网站/_verify/shots/pv-1440b.png', r'F:/AI/网站/_verify/shots/pv-desktop.png')
trim_bottom(r'F:/AI/网站/_verify/shots/pv-390b.png', r'F:/AI/网站/_verify/shots/pv-mobile.png')
