# -*- coding: utf-8 -*-
"""生成文章题图（与站点现有封面同一套像素语言）。

现有 src/img/covers/*.png 是「浅薄荷底 + 8px 网格 + 深青 12px 边框 +
左侧像素字标题 + 右侧一台设备」的版式。这个脚本按同一套参数重画，
只换标题文字和右侧那台设备，避免四篇文章共用一张类目默认图。
"""
import os
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 675
WHITE = (255, 255, 255)

# 2026-11-17：原来全站题图共用一套薄荷绿，6 张放一起看不出类别。
# 改成按文章分类换配色：底色、网格线、边框、标题色、说明文字色一起换，
# 版式（浅底 + 8px 网格 + 12px 边框 + 左侧像素标题 + 右侧插画）保持不变。
# 站长那张手绘史低封面（post-ns-deals-v3.webp）不在此脚本内，不受影响。
THEMES = {
    # 热门资讯：青绿（沿用原来的主色，作为基准色）
    'news': dict(bg=(230, 244, 240), line=(214, 233, 227), accent=(36, 112, 108),
                 dark=(24, 82, 79), note=(107, 103, 144)),
    # 教学类：靛蓝
    'guide': dict(bg=(232, 236, 250), line=(216, 222, 244), accent=(58, 66, 160),
                  dark=(40, 46, 120), note=(110, 108, 152)),
    # 史低类：橙红
    'deals': dict(bg=(253, 237, 230), line=(248, 221, 208), accent=(196, 78, 38),
                  dark=(146, 52, 24), note=(150, 110, 92)),
    # 站务：灰蓝
    'site': dict(bg=(236, 240, 244), line=(220, 227, 234), accent=(70, 92, 118),
                 dark=(46, 62, 82), note=(110, 118, 130)),
    # 卡带拾录：紫（老游戏 / 情怀）
    'cartridge': dict(bg=(242, 234, 250), line=(228, 216, 242), accent=(126, 68, 168),
                      dark=(84, 42, 116), note=(124, 104, 148)),
    # 掌机与复刻情报：琥珀棕（新机 / 复刻 / 模拟器 / 同人）
    'retro-news': dict(bg=(248, 240, 226), line=(238, 226, 204), accent=(150, 96, 34),
                       dark=(104, 62, 20), note=(128, 108, 92)),
}

# 当前绘制用的一组颜色，由 use_theme() 切换（保持老函数签名不变）
TEAL = THEMES['news']['accent']
TEAL_DARK = THEMES['news']['dark']
MINT = THEMES['news']['bg']
MINT_LINE = THEMES['news']['line']
NOTE = THEMES['news']['note']


def use_theme(name):
    """切换当前配色；返回主题名，便于日志。"""
    global TEAL, TEAL_DARK, MINT, MINT_LINE, NOTE
    th = THEMES.get(name) or THEMES['news']
    TEAL, TEAL_DARK, MINT, MINT_LINE, NOTE = th['accent'], th['dark'], th['bg'], th['line'], th['note']
    return name if name in THEMES else 'news'


def theme_of(cat):
    return cat if cat in THEMES else 'news'

# 2026-11-17：原来用 fusion-pixel-12px.ttf（1229 字形），「拾/年/聊」缺字会画成空心方块。
# 换成同一套字体的完整版（38213 字形，从 _fontsrc 的 woff2 转出），风格一致、不再缺字。
FONT = r"F:\AI\网站\网站项目\_verify\fusion-pixel-12px-full.ttf"
OUT = r"F:\AI\网站\网站项目\content\blog\images"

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
    """六个小屏 = 站内六个工具（3 上 3 下）。"""
    layout = [(0, 0), (140, 0), (280, 0), (0, 118), (140, 118), (280, 118)]
    for ox, oy in layout:
        cx = x + ox
        cy = y + oy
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


OUT_POST = OUT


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
    """五格站点卡网格 = 五个类目（3 上 2 下）。"""
    layout = [(0, 0), (130, 0), (260, 0), (65, 130), (195, 130)]
    for ox, oy in layout:
        cx = x + ox
        cy = y + oy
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


def art_cartridge(d, x, y):
    """竖插的卡带 + 旁边一小摞 = 老游戏卡带拾录。"""
    # 主体卡带（竖）
    box(d, x + 40, y + 10, 170, 300)
    d.rectangle([x + 70, y + 44, x + 180, y + 96], fill=MINT_LINE)
    d.rectangle([x + 70, y + 112, x + 150, y + 122], fill=TEAL)
    d.rectangle([x + 70, y + 140, x + 168, y + 148], fill=MINT_LINE)
    d.rectangle([x + 70, y + 166, x + 132, y + 174], fill=MINT_LINE)
    # 底部金手指
    for i in range(6):
        d.rectangle([x + 62 + i * 22, y + 262, x + 76 + i * 22, y + 296], fill=TEAL_DARK)
    # 右边一摞横放的卡带
    for i in range(3):
        box(d, x + 250, y + 190 + i * 46, 180, 34)
        d.rectangle([x + 268, y + 206 + i * 46, x + 380, y + 212 + i * 46], fill=MINT_LINE)


def art_switch(d, x, y):
    """一台掌机主体 + 左右两个可拆手柄 + 一枚价签 = Switch 好价。
    整体宽度控制在 420px 以内：调用处 x=730，730+420=1150 < 1187 的内边框，
    不会像第一版那样把右手柄裁到边框外面。"""
    # 机身
    box(d, x + 108, y + 40, 220, 170)
    d.rectangle([x + 140, y + 72, x + 296, y + 178], fill=MINT_LINE)
    d.rectangle([x + 148, y + 80, x + 236, y + 170], fill=TEAL)
    # 左手柄
    box(d, x + 24, y + 40, 76, 170)
    d.rectangle([x + 32, y + 48, x + 92, y + 202], fill=MINT_LINE)
    d.rectangle([x + 46, y + 100, x + 78, y + 132], fill=WHITE)
    d.rectangle([x + 50, y + 104, x + 74, y + 128], fill=TEAL_DARK)
    # 右手柄（内部填浅色块 + 四个白色按键，否则白底白柄糊成一片）
    box(d, x + 336, y + 40, 76, 170)
    d.rectangle([x + 344, y + 48, x + 404, y + 202], fill=MINT_LINE)
    for i in range(4):
        d.rectangle([x + 360, y + 74 + i * 32, x + 388, y + 90 + i * 32], fill=WHITE)
    # 价签（下方，带一个向下的箭头）
    box(d, x + 168, y + 250, 190, 74)
    d.rectangle([x + 192, y + 278, x + 272, y + 298], fill=TEAL)
    d.polygon([(x + 296, y + 272), (x + 330, y + 306), (x + 296, y + 340)], fill=TEAL_DARK)
    d.rectangle([x + 276, y + 300, x + 300, y + 312], fill=MINT)


def art_redalert(d, x, y):
    """一台老式 CRT 显示器 + 右侧指挥面板 = 红警 2 在 Win11 上跑。
    整体宽度控制在 420px 以内（调用处 x=730，730+420=1150 < 1187 内边框）。
    CRT 屏幕里画一张地图：几块长方形代表基地、两条斜线代表坦克，不写字。"""
    # CRT 外壳
    box(d, x + 20, y + 30, 300, 240)
    # 屏幕（内凹）
    d.rectangle([x + 52, y + 62, x + 288, y + 214], fill=WHITE)
    d.rectangle([x + 60, y + 70, x + 280, y + 206], fill=MINT_LINE)
    # 屏幕里的「地图」：左上基地、右下矿场、中间两块地
    d.rectangle([x + 74, y + 84, x + 132, y + 122], fill=TEAL)
    d.rectangle([x + 82, y + 92, x + 124, y + 114], fill=MINT)
    d.rectangle([x + 208, y + 154, x + 266, y + 192], fill=TEAL_DARK)
    d.rectangle([x + 216, y + 162, x + 258, y + 184], fill=MINT)
    d.rectangle([x + 148, y + 118, x + 196, y + 146], fill=MINT)
    d.rectangle([x + 148, y + 118, x + 196, y + 146], outline=TEAL, width=4)
    # 两台小坦克（方块 + 炮管）
    for ox, oy in ((112, 152), (168, 168)):
        d.rectangle([x + ox, y + oy, x + ox + 26, y + oy + 20], fill=TEAL_DARK)
        d.rectangle([x + ox + 26, y + oy + 7, x + ox + 44, y + oy + 13], fill=TEAL_DARK)
    # 显示器底座
    d.rectangle([x + 132, y + 270, x + 208, y + 286], fill=TEAL_DARK)
    d.rectangle([x + 108, y + 286, x + 232, y + 298], fill=TEAL)
    # 右侧指挥面板：三个按钮 + 一条进度条（代表联机大厅 / 补丁）
    box(d, x + 330, y + 66, 88, 200)
    for i in range(3):
        d.rectangle([x + 346, y + 88 + i * 46, x + 402, y + 116 + i * 46], fill=MINT_LINE)
        d.rectangle([x + 352, y + 94 + i * 46, x + 366, y + 110 + i * 46], fill=TEAL)
    # 底部一条进度条（第 4 个槽位）
    d.rectangle([x + 346, y + 226, x + 402, y + 240], fill=MINT_LINE)
    d.rectangle([x + 346, y + 226, x + 386, y + 240], fill=TEAL)


def art_news(d, x, y):
    """新闻窗口 + 三条标题 = 资讯/公告。"""
    box(d, x + 20, y + 30, 380, 260)
    d.rectangle([x + 44, y + 54, x + 376, y + 78], fill=TEAL)
    for i in range(3):
        d.rectangle([x + 44, y + 104 + i * 54, x + 300 - i * 40, y + 118 + i * 54], fill=MINT_LINE)
        d.rectangle([x + 44, y + 128 + i * 54, x + 200 - i * 20, y + 136 + i * 54], fill=LIGHT_ACCENT)
    d.rectangle([x + 44, y + 264, x + 150, y + 288], fill=TEAL_DARK)


def art_guide(d, x, y):
    """分步清单：勾选框 + 步骤条 = 教学/教程。"""
    box(d, x + 30, y + 20, 360, 280)
    for i in range(4):
        cy = y + 52 + i * 62
        d.rectangle([x + 56, cy, x + 76, cy + 20], fill=WHITE, outline=TEAL, width=4)
        if i < 3:
            d.rectangle([x + 60, cy + 4, x + 72, cy + 16], fill=TEAL)
        d.rectangle([x + 96, cy + 2, x + 96 + (200 - i * 30), cy + 18], fill=MINT_LINE)
    d.rectangle([x + 56, y + 264, x + 240, y + 284], fill=TEAL)


def art_deals(d, x, y):
    """价格牌 + 向下箭头 = 打折/史低。"""
    box(d, x + 40, y + 30, 300, 180)
    d.rectangle([x + 64, y + 54, x + 200, y + 78], fill=MINT_LINE)
    d.rectangle([x + 64, y + 100, x + 316, y + 112], fill=LIGHT_ACCENT)
    d.rectangle([x + 64, y + 130, x + 250, y + 140], fill=MINT_LINE)
    # 向下箭头
    d.polygon([(x + 190, y + 246), (x + 130, y + 316), (x + 250, y + 316)], fill=TEAL_DARK)
    d.rectangle([x + 168, y + 236, x + 212, y + 268], fill=TEAL_DARK)


def art_gift(d, x, y):
    """礼物盒 + 日历格 = 年底每天送一款（2026-12-04 Epic 神秘喜加一）。"""
    # 日历：3×3 格，中间一格高亮成「当天那款」
    box(d, x, y + 40, 140, 150)
    d.rectangle([x + 16, y + 56, x + 124, y + 74], fill=TEAL)
    for i in range(3):
        for j in range(3):
            cx, cy = x + 16 + j * 38, y + 84 + i * 34
            d.rectangle([cx, cy, cx + 26, cy + 22],
                        fill=TEAL if (i == 1 and j == 1) else MINT_LINE)
    # 礼物盒 + 丝带 + 蝴蝶结
    gx, gy = x + 180, y + 110
    box(d, gx, gy, 170, 160)
    d.rectangle([gx + 78, gy + 8, gx + 92, gy + 152], fill=TEAL_DARK)
    d.rectangle([gx + 8, gy + 66, gx + 162, gy + 80], fill=TEAL_DARK)
    d.polygon([(gx + 85, gy + 5), (gx + 46, gy - 26), (gx + 36, gy + 5), (gx + 72, gy + 10)], fill=TEAL)
    d.polygon([(gx + 85, gy + 5), (gx + 124, gy - 26), (gx + 134, gy + 5), (gx + 98, gy + 10)], fill=TEAL)


def art_freeclaim(d, x, y):
    """免费领取规则：一张游戏卡 + 免费角标 + 领取按钮对勾 = 领了入库。
    右缘停在 x+394：调用处 x=730，730+394=1124 < 1187 内边框。"""
    # 主游戏卡（竖）
    box(d, x + 20, y + 30, 210, 230)
    d.rectangle([x + 44, y + 58, x + 120, y + 70], fill=TEAL)
    d.rectangle([x + 44, y + 92, x + 186, y + 100], fill=MINT_LINE)
    d.rectangle([x + 44, y + 116, x + 160, y + 124], fill=MINT_LINE)
    d.rectangle([x + 44, y + 150, x + 96, y + 176], fill=TEAL_DARK)
    # 右上角「免费」角标（小方块 + 一条标签）
    box(d, x + 250, y + 50, 130, 64)
    d.rectangle([x + 272, y + 74, x + 358, y + 90], fill=TEAL)
    # 下方领取按钮（长条 + 对勾）
    box(d, x + 20, y + 290, 300, 64)
    d.rectangle([x + 44, y + 312, x + 200, y + 328], fill=TEAL)
    d.rectangle([x + 252, y + 308, x + 264, y + 330], fill=TEAL_DARK)
    d.rectangle([x + 264, y + 316, x + 292, y + 338], fill=TEAL_DARK)


def art_site(d, x, y):
    """页面 + 齿轮 = 站务/维护。"""
    box(d, x + 30, y + 30, 260, 230)
    d.rectangle([x + 54, y + 54, x + 266, y + 70], fill=TEAL)
    for i in range(3):
        d.rectangle([x + 54, y + 92 + i * 40, x + 240 - i * 36, y + 104 + i * 40], fill=MINT_LINE)
    # 齿轮（方块拼）
    gx, gy = x + 300, y + 250
    d.rectangle([gx + 24, gy, gx + 96, gy + 120], fill=TEAL_DARK)
    d.rectangle([gx, gy + 24, gx + 120, gy + 96], fill=TEAL_DARK)
    d.rectangle([gx + 24, gy + 24, gx + 96, gy + 96], fill=WHITE)
    d.rectangle([gx + 42, gy + 42, gx + 78, gy + 78], fill=TEAL)


# LIGHT_ACCENT：介于主色和底色之间的一档，用来画次要线条
def _light_accent():
    return tuple((a * 2 + b) // 3 for a, b in zip(TEAL, MINT))


def art_h700(d, x, y):
    """一台掌机 + 右侧四块：Linux 终端、前端列表、安卓方格、移植芯片。
    右缘停在 x+394：调用处 x=730，730+394=1124，小于 1187 的内边框。"""
    box(d, x + 8, y + 78, 168, 200)
    d.rectangle([x + 28, y + 98, x + 156, y + 186], fill=MINT_LINE)
    d.rectangle([x + 36, y + 106, x + 148, y + 178], fill=TEAL)
    d.rectangle([x + 52, y + 202, x + 88, y + 214], fill=TEAL_DARK)
    d.rectangle([x + 64, y + 190, x + 76, y + 226], fill=TEAL_DARK)
    d.rectangle([x + 116, y + 198, x + 132, y + 214], fill=WHITE)
    d.rectangle([x + 138, y + 212, x + 154, y + 228], fill=WHITE)
    box(d, x + 210, y + 8, 176, 58)
    d.rectangle([x + 226, y + 24, x + 366, y + 34], fill=TEAL_DARK)
    d.rectangle([x + 226, y + 42, x + 300, y + 52], fill=MINT_LINE)
    box(d, x + 210, y + 82, 176, 58)
    for i in range(3):
        d.rectangle([x + 226, y + 96 + i * 14, x + 360 - i * 28, y + 104 + i * 14], fill=MINT_LINE)
    box(d, x + 210, y + 156, 176, 58)
    for i in range(4):
        d.rectangle([x + 228 + i * 36, y + 172, x + 252 + i * 36, y + 196], fill=TEAL)
    box(d, x + 210, y + 230, 176, 58)
    d.rectangle([x + 228, y + 246, x + 268, y + 272], fill=TEAL_DARK)
    for i in range(4):
        d.rectangle([x + 234 + i * 8, y + 264, x + 238 + i * 8, y + 276], fill=MINT)
    d.rectangle([x + 284, y + 254, x + 360, y + 266], fill=MINT_LINE)


def art_retro(d, x, y):
    """卡带 + 掌机 + 小窗口 = 复刻情报：老卡带、新机、模拟器同人。
    右缘停在 x+410：调用处 x=730，730+410=1140 < 1187 内边框。"""
    # 左：竖插卡带
    box(d, x + 0, y + 50, 120, 200)
    d.rectangle([x + 20, y + 78, x + 100, y + 126], fill=MINT_LINE)
    d.rectangle([x + 20, y + 142, x + 84, y + 150], fill=TEAL)
    d.rectangle([x + 20, y + 162, x + 70, y + 168], fill=MINT_LINE)
    for i in range(5):
        d.rectangle([x + 14 + i * 20, y + 216, x + 26 + i * 20, y + 242], fill=TEAL_DARK)
    # 中：掌机
    box(d, x + 156, y + 80, 170, 140)
    d.rectangle([x + 180, y + 104, x + 302, y + 176], fill=MINT_LINE)
    d.rectangle([x + 188, y + 112, x + 294, y + 168], fill=TEAL)
    # 十字键
    d.rectangle([x + 170, y + 186, x + 198, y + 196], fill=TEAL)
    d.rectangle([x + 178, y + 178, x + 190, y + 204], fill=TEAL)
    # 两颗按键
    d.rectangle([x + 286, y + 182, x + 298, y + 194], fill=TEAL)
    d.rectangle([x + 300, y + 174, x + 312, y + 186], fill=TEAL)
    # 右：模拟器小窗口（三条标题栏）
    box(d, x + 346, y + 60, 64, 150)
    for i in range(3):
        d.rectangle([x + 360, y + 84 + i * 34, x + 396 - i * 12, y + 94 + i * 34], fill=MINT_LINE)
    d.rectangle([x + 360, y + 178, x + 384, y + 198], fill=TEAL_DARK)


if __name__ == "__main__":
    """按分类主题色重画全部题图。

    python make_covers.py            重画全部
    python make_covers.py deals      只重画好价情报（分类 id 对应 THEMES 的键）
    """
    import sys
    LIGHT_ACCENT = _light_accent()

    # (分类, 文件名, 标题, 副标题, 底部说明, 插画)
    # 分类决定配色；插画可以跨分类复用。
    JOBS = [
        ('site',      'cover.png',              '欢迎来到',   '一个手写的游戏导航站',
         '人工收录 · 不提供游戏文件 · 无广告', art_grid),
        ('guide',     'post-install.png',       '装系统',     'U 盘、镜像、驱动三步',
         '做错了会怎样也写清楚', art_install),
        ('news',      'post-trend.png',         '掌机新机',   '这一年硬件在往哪走',
         '屏幕 · 芯片 · 体积', art_trend),
        # 2026-11-22：这篇讲装系统，原标题「完整装机」容易和硬件组装那篇混
        ('guide',     'post-install-full.png',  '装系统',     '从做启动盘到装好驱动',
         '每一步都能回退', art_install),
        ('guide',     'post-tools-manual.png',  '工具手册',   '站内工具怎么用',
         '六个工具，全部本地运行', art_tools),
        # 卡带拾录目前是空分类，先按紫主题备一张兜底图，有文章就能直接用
        ('cartridge', 'post-cartridge.png',     '卡带拾录',   '老游戏与它们的年代',
         '翻卡带 · 记通关 · 聊情怀', art_cartridge),
        ('deals',     'post-switch-deals.png',   'NS 好价',   '卡带 50 款 · 数字版 18 款',
         '2026 年 11 月 21 日价格核对', art_switch),
        # 2026-11-21 晚：《红警 2 在 Win11 上怎么玩》，归教学类（guide）
        ('guide',     'post-redalert-win11.png', '红警 2',    'Win10 / Win11 怎么跑',
         '正版 · 补丁 · 开源重制三条路', art_redalert),
        ('news',      'post-h700-system-map.png', 'H700',    '四条路线怎么选',
         'Linux · 安卓 · 移植', art_h700),
        # 2026-11-30：《掌机与复刻情报 01》，归 retro-news（琥珀棕）
        ('retro-news', 'post-2026-11-30-retro-news-01.png', '复刻情报', '掌机 · 复刻 · 模拟器 · 同人',
         '2026 年 11 月 30 日 · 共 24 条', art_retro),
        # 2026-12-04：《掌机与复刻情报 02》，同一套像素语言，只换日期与条数
        ('retro-news', 'post-2026-12-04-retro-news-02.png', '复刻情报', '掌机 · 复刻 · 模拟器 · 同人',
         '2026 年 12 月 4 日 · 共 23 条', art_retro),
        # 2026-12-04：《Epic 年底神秘喜加一》，归好价情报（deals）
        ('deals',     'post-epic-giveaway.png',  '神秘喜加一', 'Epic 年底每天一款',
         '北京时间 12 月 11 日 0 点开始', art_gift),
        # 2026-12-14：《Epic 喜加一怎么领》规则常青稿，归新手攻略（guide）
        ('guide',     'post-epic-free-games-guide.png', '喜加一规则', '周免 · 会免 · 试玩 · 网游',
         '领一次入库 · 永久在自己库里', art_freeclaim),
    ]

    only = sys.argv[1] if len(sys.argv) > 1 else None
    for cat, name, title, sub, note, art in JOBS:
        if only and cat != only:
            continue
        t = use_theme(cat)
        cover_post(name, title, sub, note, art)
        print('   主题 =', t)
