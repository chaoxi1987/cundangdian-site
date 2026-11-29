# -*- coding: utf-8 -*-
"""文章封面生成（2026-11-12，P1-4）

站长点名：8 篇文章的题图全是同一张通用蓝图占位图，要「每篇配与内容相关的封面」。
这里用同一套版式（存档点现有封面的规格）给每篇画一张，内容按文章主题换：
左边像素标题 + 一行副标题，右边一个 16×16 点阵图标，底纹是网格。

规格和现有封面一致：1080×608，PNG，单张几 KB 到几十 KB。
字体用站点自己的 Fusion Pixel 12px（_verify/_fontsrc 里的 woff2，先转 ttf），
文字按 1:1 点阵渲染再整数倍最近邻放大，不做抗锯齿——放大了还是硬边像素。

用法：
  python _verify/covergen.py            # 按 POSTS 列表生成，写入 网站项目/content/blog/images/
  python _verify/covergen.py --preview  # 只写到 _verify/_covers_preview/ 供确认
"""
import os
import sys
import zipfile

from PIL import Image, ImageDraw, ImageFont

def _ws_root(p):
    """从任意位置的脚本回到工作区根（含 网站项目 的那一层）。"""
    d = os.path.dirname(os.path.abspath(p))
    while True:
        if os.path.basename(d) == '网站项目':
            return os.path.dirname(d)
        up = os.path.dirname(d)
        if up == d:
            return os.path.dirname(os.path.dirname(os.path.abspath(p)))
        d = up


ROOT = _ws_root(__file__)
PROJ = os.path.join(ROOT, '网站项目')
FONTSRC = os.path.join(ROOT, '_verify', '_fontsrc')
OUT = os.path.join(PROJ, 'content', 'blog', 'images')
PREVIEW = os.path.join(ROOT, '_verify', '_covers_preview')
TTF = os.path.join(FONTSRC, '_fp12.ttf')

W, H = 1080, 608
S = 8                      # 外描边 8px
GRID = 16                  # 底纹网格

# 配色：底色、网格线、深色（描边/正文）、浅色（图标内芯）、强调色
THEME = {
    'news':  dict(bg=(232, 242, 243), grid=(214, 231, 232), ink=(23, 78, 82),  soft=(178, 219, 219), accent=(46, 108, 112)),
    'guide': dict(bg=(233, 241, 244), grid=(214, 228, 236), ink=(24, 72, 92),  soft=(176, 212, 226), accent=(41, 106, 132)),
    'deals': dict(bg=(245, 240, 228), grid=(233, 224, 203), ink=(88, 66, 22),  soft=(235, 214, 160), accent=(150, 118, 32)),
}


CN_CAT = {'news': '硬件观察', 'guide': '新手攻略', 'deals': '好价情报'}


def ensure_ttf():
    """woff2 → ttf。PIL 读不了 woff2，转一份到 _fontsrc（只做一次）。"""
    if os.path.exists(TTF):
        return TTF
    from fontTools.ttLib import TTFont
    src = None
    if os.path.exists(os.path.join(FONTSRC, 'fusion-pixel-12px-proportional-zh_hans.ttf.woff2')):
        src = 'fusion-pixel-12px-proportional-zh_hans.ttf.woff2'
    else:
        z = zipfile.ZipFile(os.path.join(FONTSRC, 'fp12.zip'))
        name = [n for n in z.namelist() if n.endswith('zh_hans.ttf.woff2')][0]
        open(os.path.join(FONTSRC, '_tmp.woff2'), 'wb').write(z.read(name))
        src = '_tmp.woff2'
    f = TTFont(os.path.join(FONTSRC, src))
    f.flavor = None
    f.save(TTF)
    if src == '_tmp.woff2':
        os.remove(os.path.join(FONTSRC, src))
    return TTF


# ---------------- 像素文字 ----------------
_font_cache = {}


def pix_text(draw_img, xy, s, color, scale):
    """把字按 12px 点阵画在一张小图上，再整数倍最近邻放大贴回去。
    白字黑底取遮罩（直接拿彩色字求亮度会变成半透明，字看着发灰）。"""
    if not s:
        return 0
    f = _font_cache.get(12)
    if not f:
        f = ImageFont.truetype(ensure_ttf(), 12)
        _font_cache[12] = f
    bbox = f.getbbox(s)
    w = max(1, bbox[2] - bbox[0])
    h = 14
    small = Image.new('L', (w + 2, h), 0)
    d = ImageDraw.Draw(small)
    d.text((0, 0), s, font=f, fill=255)
    mask = small.resize((small.size[0] * scale, small.size[1] * scale), Image.NEAREST)
    solid = Image.new('RGB', mask.size, color)
    draw_img.paste(solid, xy, mask)
    return mask.size[0]


def text_width(s, scale):
    f = _font_cache.get(12) or ImageFont.truetype(ensure_ttf(), 12)
    _font_cache[12] = f
    b = f.getbbox(s)
    return max(1, b[2] - b[0]) * scale


# ---------------- 底纹 ----------------
def base(th):
    img = Image.new('RGB', (W, H), th['bg'])
    d = ImageDraw.Draw(img)
    for x in range(0, W, GRID):
        d.line([(x, 0), (x, H)], fill=th['grid'])
    for y in range(0, H, GRID):
        d.line([(0, y), (W, y)], fill=th['grid'])
    # 每 8 格再压一条略深的线，远看有「纸」的层次，不至于糊成一片
    for x in range(0, W, GRID * 8):
        d.line([(x, 0), (x, H)], fill=th['soft'])
    for y in range(0, H, GRID * 8):
        d.line([(0, y), (W, y)], fill=th['soft'])
    # 外描边
    d.rectangle([0, 0, W - 1, H - 1], outline=th['ink'], width=S)
    return img


# ---------------- 16×16 点阵图标 ----------------
def icon(d, ox, oy, cell, th, blocks):
    """blocks: [(x, y, w, h, kind)]，kind='fill' 实心 / 'soft' 浅色 / 'frame' 空心。"""
    def px(x, y, w, h, color):
        d.rectangle([ox + x * cell, oy + y * cell, ox + (x + w) * cell - 1, oy + (y + h) * cell - 1], fill=color)
    for b in blocks:
        x, y, w, h = b[0], b[1], b[2], b[3]
        kind = b[4] if len(b) > 4 else 'fill'
        if kind == 'fill':
            px(x, y, w, h, th['ink'])
        elif kind == 'soft':
            px(x, y, w, h, th['soft'])
        elif kind == 'accent':
            px(x, y, w, h, th['accent'])
        elif kind == 'frame':
            px(x, y, w, 1, th['ink']); px(x, y + h - 1, w, 1, th['ink'])
            px(x, y, 1, h, th['ink']); px(x + w - 1, y, 1, h, th['ink'])


ICONS = {
    # 掌机：外壳 + 屏幕 + 十字键 + 两颗按钮
    'handheld': [(1, 3, 14, 10, 'frame'), (3, 5, 6, 6, 'soft'),
                 (4, 6, 4, 4, 'frame'), (10, 6, 2, 1, 'fill'), (10, 8, 1, 2, 'fill'),
                 (12, 9, 1, 1, 'accent'), (2, 5, 1, 1, 'fill'), (2, 8, 1, 1, 'fill')],
    # 屏幕组：三块屏并排
    'screens': [(1, 4, 4, 5, 'frame'), (6, 3, 4, 7, 'frame'), (11, 5, 4, 4, 'frame'),
                (2, 11, 2, 1, 'fill'), (7, 11, 2, 1, 'fill'), (12, 11, 2, 1, 'fill'),
                (2, 6, 2, 2, 'soft'), (7, 5, 2, 3, 'soft'), (12, 7, 2, 1, 'soft')],
    # 主机箱
    'case': [(3, 1, 10, 14, 'frame'), (5, 3, 6, 2, 'soft'),
             (6, 3, 1, 1, 'accent'), (5, 6, 6, 1, 'fill'),
             (5, 8, 1, 3, 'soft'), (7, 8, 4, 3, 'frame'),
             (4, 13, 1, 1, 'fill'), (11, 13, 1, 1, 'fill')],
    # 五个工具：2×3 网格
    'tools': [(1, 2, 5, 5, 'fill'), (8, 2, 5, 5, 'frame'),
              (1, 9, 4, 4, 'frame'), (6, 9, 4, 4, 'accent'), (11, 9, 4, 4, 'fill')],
    # 版式重排：一大两小
    'layout': [(1, 2, 14, 3, 'frame'), (1, 6, 6, 7, 'soft'), (8, 6, 7, 3, 'frame'),
               (8, 10, 7, 3, 'soft'), (2, 7, 4, 5, 'frame')],
    # U 盘
    'usb': [(5, 1, 6, 3, 'frame'), (3, 4, 10, 11, 'frame'), (5, 6, 6, 2, 'accent'),
            (5, 9, 6, 4, 'soft'), (6, 10, 1, 1, 'fill'), (8, 10, 1, 1, 'fill')],
    # 芯片
    'chip': [(4, 4, 8, 8, 'frame'), (6, 6, 4, 4, 'soft'),
             (6, 1, 1, 3, 'fill'), (9, 1, 1, 3, 'fill'),
             (6, 12, 1, 3, 'fill'), (9, 12, 1, 3, 'fill'),
             (1, 6, 3, 1, 'fill'), (1, 9, 3, 1, 'fill'),
             (12, 6, 3, 1, 'fill'), (12, 9, 3, 1, 'fill')],
    # 手柄
    'pad': [(2, 5, 12, 6, 'frame'), (4, 7, 2, 2, 'fill'), (10, 6, 1, 1, 'accent'),
            (11, 8, 1, 1, 'accent'), (8, 9, 1, 1, 'accent'),
            (2, 4, 3, 2, 'frame'), (11, 4, 3, 2, 'frame')],
    # 房子（这站是什么）
    'home': [(7, 2, 2, 1, 'fill'), (6, 3, 4, 1, 'fill'), (5, 4, 6, 1, 'fill'), (4, 5, 8, 1, 'accent'),
             (4, 6, 8, 7, 'frame'), (7, 9, 2, 4, 'soft'),
             (5, 8, 1, 1, 'fill'), (10, 8, 1, 1, 'fill')],
}

POSTS = [
    # 输出文件名, 分类, 日期, 标题（两行）, 副标题, 图标
    # 文件名沿用 md 里「题图:」已有的那些，正文一个字都不用改。
    # 2026-11-15：删 5 篇旧文时同步删掉它们的封面定义，补两篇新文。
    ('cover', 'guide', '2026-11-02',
     ['欢迎来到', '存档点'], '游戏导航站 · 站点地图', 'home'),
    ('post-install', 'guide', '2026-11-04',
     ['第一次装系统', 'U 盘 · 镜像 · 驱动'], '三步走完', 'usb'),
    ('post-trend', 'news', '2026-11-04',
     ['开源掌机', '硬件往哪走'], '屏幕 · 芯片 · 体积', 'chip'),
    ('post-tools-manual', 'guide', '2026-11-15',
     ['站内工具', '使用总说明书'], '六个工具 · 一次讲清', 'tools'),
    ('post-install-full', 'guide', '2026-11-15',
     ['完整装系统', '从做盘到装好'], '每一步配站内链接', 'usb'),
]


def render(slug, cat, date, lines, sub, ic):
    th = THEME[cat]
    img = base(th)
    d = ImageDraw.Draw(img)

    # 左上：站名
    pix_text(img, (56, 40), '存档点', th['ink'], 2)

    # 主标题：12px 点阵 × 5 = 60px 视觉字号
    y = 118
    for ln in lines:
        pix_text(img, (56, y), ln, th['ink'], 5)
        y += 14 * 5 + 18
    y_end = y - 18

    # 标题下的短横线，压在文字下面不碰笔画
    d.rectangle([56, y_end + 26, 56 + 96, y_end + 32], fill=th['accent'])

    # 副标题：36px，比日期重一档
    pix_text(img, (56, y_end + 54), sub, th['accent'], 3)

    # 右侧图标：16 格 × cell
    cell = 20
    ox = W - S - 32 - 16 * cell
    oy = (H - 16 * cell) // 2
    d.rectangle([ox - 18, oy - 18, ox + 16 * cell + 18, oy + 16 * cell + 18], fill=(255, 255, 255))
    d.rectangle([ox - 18, oy - 18, ox + 16 * cell + 18, oy + 16 * cell + 18], outline=th['ink'], width=5)
    icon(d, ox, oy, cell, th, ICONS[ic])

    # 底部：分类 + 日期（不写「默认封面」那句）
    pix_text(img, (56, H - S - 44), date + ' · ' + CN_CAT[cat], th['accent'], 2)
    return img


def main():
    preview = '--preview' in sys.argv
    dst = PREVIEW if preview else OUT
    os.makedirs(dst, exist_ok=True)
    for name, cat, date, lines, sub, ic in POSTS:
        img = render(name, cat, date, lines, sub, ic)
        p = os.path.join(dst, name + '.png')
        img.save(p, optimize=True)
        print(os.path.basename(p), '%dx%d' % img.size, '%d KB' % (os.path.getsize(p) // 1024))


if __name__ == '__main__':
    main()
