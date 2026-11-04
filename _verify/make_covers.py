# -*- coding: utf-8 -*-
"""生成文章题图（与站点现有封面同一套像素语言）。

现有 src/img/covers/*.png 是「浅薄荷底 + 8px 网格 + 深青 12px 边框 +
左侧像素字标题 + 右侧一台设备」的版式。这个脚本按同一套参数重画，
只换标题文字和右侧那台设备，避免四篇文章共用一张类目默认图。
"""
import os
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 675
TEAL = (36, 112, 108)
TEAL_DARK = (24, 82, 79)
MINT = (230, 244, 240)
MINT_LINE = (214, 233, 227)
WHITE = (255, 255, 255)
NOTE = (107, 103, 144)

FONT = r"F:\AI\网站\网站项目\_verify\fusion-pixel-12px.ttf"
OUT = r"F:\AI\网站\网站项目\src\img\covers"

BASE = ImageFont.truetype(FONT, 12)


def text_layer(s, scale, stroke=0):
    """先用 12px 点阵字体画出 1:1 的字，再整数倍放大，得到硬边像素字。
    stroke 给标题加一圈 1px 描边，放大后笔画厚度接近现有封面的粗度。"""
    tmp = Image.new("RGBA", (12 * max(1, len(s)) + 24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(tmp)
    d.fontmode = "1"                      # 关抗锯齿，笔画只有开/关两态
    d.text((2, 2), s, font=BASE, fill=(0, 0, 0, 255), stroke_width=stroke, stroke_fill=(0, 0, 0, 255))
    bbox = tmp.getbbox()
    if not bbox:
        return tmp.resize((1, 1), Image.NEAREST), 0, 0
    tmp = tmp.crop(bbox)
    return tmp.resize((tmp.width * scale, tmp.height * scale), Image.NEAREST), tmp.width, tmp.height


def paste_text(im, s, xy, scale, color, stroke=0):
    layer, _, _ = text_layer(s, scale, stroke)
    px = layer.split()[3].point(lambda a: 255 if a > 0 else 0)
    solid = Image.new("RGBA", layer.size, color + (255,))
    im.paste(solid, xy, px)
    return layer.width, layer.height


def bg():
    im = Image.new("RGB", (W, H), MINT)
    d = ImageDraw.Draw(im)
    for x in range(0, W, 8):
        d.line([(x, 0), (x, H)], fill=MINT_LINE)
    for y in range(0, H, 8):
        d.line([(0, y), (W, y)], fill=MINT_LINE)
    d.rectangle([0, 0, W - 1, H - 1], outline=TEAL, width=12)
    d.rectangle([12, 12, W - 13, H - 13], outline=WHITE, width=4)
    return im


def box(d, x, y, w, h, fill=WHITE, edge=TEAL, t=8):
    """像素方块：右下 8px 硬阴影 + 粗边 + 实心，坐标对齐 4px。"""
    d.rectangle([x + 8, y + 8, x + w + 8, y + h + 8], fill=TEAL_DARK)
    d.rectangle([x, y, x + w, y + h], fill=edge)
    d.rectangle([x + t, y + t, x + w - t, y + h - t], fill=fill)


def art_tools(d, x, y):
    """六个小屏 = 六个工具。"""
    for i in range(6):
        cx = x + (i % 2) * 150
        cy = y + (i // 2) * 118
        box(d, cx, cy, 120, 90)
        d.rectangle([cx + 20, cy + 24, cx + 100, cy + 30], fill=TEAL)
        d.rectangle([cx + 20, cy + 40, cx + 84, cy + 46], fill=MINT_LINE)
        d.rectangle([cx + 20, cy + 56, cx + 64, cy + 62], fill=MINT_LINE)
        d.rectangle([cx + 24, cy + 74, cx + 44, cy + 80], fill=TEAL_DARK)


def art_build(d, x, y):
    """机箱 + 显示器 + 键盘。"""
    box(d, x + 210, y + 20, 150, 250)
    for i in range(4):
        d.rectangle([x + 232, y + 48 + i * 46, x + 338, y + 56 + i * 46], fill=MINT_LINE)
    d.rectangle([x + 232, y + 236, x + 260, y + 244], fill=TEAL)
    box(d, x, y + 90, 190, 140)
    d.rectangle([x + 24, y + 114, x + 166, y + 176], fill=MINT_LINE)
    d.rectangle([x + 24, y + 190, x + 166, y + 196], fill=TEAL)
    box(d, x + 20, y + 280, 200, 54)
    for i in range(7):
        d.rectangle([x + 38 + i * 26, y + 300, x + 52 + i * 26, y + 316], fill=MINT_LINE)


def art_handheld(d, x, y):
    """三台掌机，屏幕从小到大——对应「十一款开源掌机的屏幕怎么挑」。"""
    layout = [(0, 168, 96), (46, 196, 112), (104, 228, 128)]
    for i, (dx, w, h) in enumerate(layout):
        cx = x + dx
        cy = y + 40 + i * 128
        box(d, cx, cy, w, h)
        # 屏幕
        d.rectangle([cx + 34, cy + 18, cx + w - 30, cy + h - 34], fill=MINT_LINE)
        d.rectangle([cx + 34, cy + 18, cx + w - 30, cy + 22], fill=TEAL_DARK)
        # 十字键
        mx, my = cx + 20, cy + h - 26
        d.rectangle([mx - 8, my - 4, mx + 12, my + 4], fill=TEAL)
        d.rectangle([mx - 4, my - 8, mx + 4, my + 12], fill=TEAL)
        # 两颗按钮
        d.rectangle([cx + w - 34, cy + h - 34, cx + w - 22, cy + h - 22], fill=TEAL)
        d.rectangle([cx + w - 18, cy + h - 40, cx + w - 6, cy + h - 28], fill=TEAL)


def cover(name, title, sub, note, art):
    im = bg()
    d = ImageDraw.Draw(im)
    art(d, 760, 100)
    paste_text(im, "存档点", (72, 132), 2, NOTE)
    paste_text(im, title, (72, 214), 8, TEAL)
    paste_text(im, sub, (72, 392), 3, TEAL_DARK)
    d.rectangle([72, 452, 412, 462], fill=TEAL)
    paste_text(im, note, (72, 520), 2, NOTE)
    path = os.path.join(OUT, name)
    im.save(path, optimize=True)
    print("wrote", path, os.path.getsize(path))


OUT_POST = r"F:\AI\网站\网站项目\posts\images"


def art_pick(d, x, y):
    """三张卡叠着放 = 挑游戏时逐条看的地方。"""
    for i in range(3):
        cx = x + i * 40
        cy = y + i * 70
        box(d, cx, cy, 210, 150)
        d.rectangle([cx + 24, cy + 28, cx + 150, cy + 36], fill=TEAL)
        d.rectangle([cx + 24, cy + 52, cx + 186, cy + 58], fill=MINT_LINE)
        d.rectangle([cx + 24, cy + 70, cx + 160, cy + 76], fill=MINT_LINE)
        d.rectangle([cx + 24, cy + 100, cx + 70, cy + 122], fill=TEAL)


def art_trend(d, x, y):
    """两台掌机 + 向上的箭头 = 硬件在换代。"""
    box(d, x, y + 40, 210, 120)
    d.rectangle([x + 26, y + 56, x + 176, y + 124], fill=MINT_LINE)
    box(d, x + 60, y + 180, 230, 132)
    d.rectangle([x + 86, y + 198, x + 264, y + 286], fill=MINT_LINE)
    for i in range(3):
        d.rectangle([x + 300, y + 250 - i * 60, x + 330, y + 268 - i * 60], fill=TEAL)
    d.polygon([(x + 315, y + 90), (x + 290, y + 140), (x + 340, y + 140)], fill=TEAL_DARK)


def art_install(d, x, y):
    """U 盘 + 安装窗口 = 装系统三步。"""
    box(d, x, y + 40, 110, 250)
    d.rectangle([x + 30, y + 70, x + 80, y + 210], fill=MINT_LINE)
    d.rectangle([x + 30, y + 226, x + 80, y + 240], fill=TEAL)
    box(d, x + 150, y + 60, 260, 200)
    d.rectangle([x + 174, y + 84, x + 386, y + 100], fill=TEAL)
    for i in range(3):
        d.rectangle([x + 174, y + 120 + i * 34, x + 300, y + 132 + i * 34], fill=MINT_LINE)
    d.rectangle([x + 174, y + 226, x + 250, y + 246], fill=TEAL)


def art_grid(d, x, y):
    """六格重排 = 类目从十二个并成六个。"""
    for i in range(6):
        cx = x + (i % 3) * 130
        cy = y + (i // 3) * 130
        box(d, cx, cy, 110, 110)
        d.rectangle([cx + 22, cy + 22, cx + 88, cy + 30], fill=TEAL)
        d.rectangle([cx + 22, cy + 46, cx + 70, cy + 52], fill=MINT_LINE)
        d.rectangle([cx + 22, cy + 82, cx + 52, cy + 96], fill=TEAL_DARK)


def cover_post(name, title, sub, note, art):
    im = bg()
    d = ImageDraw.Draw(im)
    art(d, 730, 90)
    paste_text(im, "存档点", (72, 132), 2, NOTE)
    paste_text(im, title, (72, 214), 8, TEAL)
    paste_text(im, sub, (72, 392), 3, TEAL_DARK)
    d.rectangle([72, 452, 412, 462], fill=TEAL)
    paste_text(im, note, (72, 520), 2, NOTE)
    path = os.path.join(OUT_POST, name)
    im.save(path, optimize=True)
    print("wrote", path, os.path.getsize(path))


if __name__ == "__main__":
    cover("post-tools.png", "六个工具", "预算 · 配置 · 功耗 · 天梯",
          "六个本地计算器，各管一段", art_tools)
    cover("post-build.png", "装机配置", "先定用途，再定顺序",
          "一套配置单是怎么定下来的", art_build)
    cover("post-handheld.png", "掌机屏幕", "十一款开源掌机怎么挑",
          "尺寸 · 分辨率 · 面板", art_handheld)
    cover_post("post-indie.png", "独立游戏", "先看四个地方再决定买",
               "商店页 · 试玩 · 更新 · 讨论", art_pick)
    cover_post("post-trend.png", "掌机新机", "这一年硬件在往哪走",
               "屏幕 · 芯片 · 体积", art_trend)
    cover_post("post-install.png", "装系统", "U 盘、镜像、驱动三步",
               "做错了会怎样也写清楚", art_install)
    cover_post("post-changelog.png", "改版记录", "六个类目和八个工具",
               "这一版改了什么、还差什么", art_grid)
