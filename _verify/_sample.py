from PIL import Image
im = Image.open(r"F:\AI\网站\网站项目\src\img\covers\guide.png").convert("RGB")
pts = {
    "bg_mid": (600, 640),
    "bg_top": (600, 30),
    "frame": (6, 300),
    "frame2": (1200 - 8, 300),
    "title": (120, 300),
    "label": (90, 168),
    "subtitle": (100, 432),
    "note": (100, 566),
    "art_frame": (830, 110),
    "art_inner": (930, 260),
}
for k, (x, y) in pts.items():
    print(k, im.getpixel((x, y)))
print("size", im.size)
# 找边框厚度：沿 y=300 从左往右
row = [im.getpixel((x, 300)) for x in range(0, 30)]
print("left edge colors:", row[:16])
