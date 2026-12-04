# -*- coding: utf-8 -*-
"""《掌机存储卡怎么选》正文插图：卡面小字标注。

沿用题图的靛蓝像素语言：浅底 + 8px 网格 + 12px 边框。
画布用 960×640（不是题图的 1200×675），是为了在手机上缩到
320px 左右时，图里的说明字还能保持 15px 上下，不用放大看。
左边一张 microSD 示意卡，右边四条说明；不画实物、不写品牌。
"""
import os
import make_covers as mc

mc.use_theme('guide')
mc.W, mc.H = 960, 640
im = mc.bg()
d = mc.ImageDraw.Draw(im)

# ---- 标题 ----
mc.paste_text(im, '卡面小字，各管什么', (56, 80), 4, mc.TEAL)

# ---- 卡体 ----
mc.box(d, 64, 170, 360, 300, fill=mc.WHITE, edge=mc.TEAL_DARK, t=8)

# 顶部金手指
for i in range(8):
    x = 94 + i * 40
    d.rectangle([x, 200, x + 30, 240], fill=mc.TEAL)
d.rectangle([100, 252, 400, 258], fill=mc.TEAL)

# 卡面印刷：容量 + 三个等级标记
mc.paste_text(im, '128GB', (100, 268), 3, mc.TEAL_DARK)
for x, w, label in ((100, 52, 'A2'), (168, 52, 'U3'), (236, 76, 'V30')):
    d.rectangle([x, 350, x + w, 394], outline=mc.TEAL, width=4)
    mc.paste_text(im, label, (x + 10, 358), 2, mc.TEAL)
mc.paste_text(im, 'microSDXC', (100, 418), 2, mc.NOTE)

# ---- 右侧说明 ----
ROWS = [
    ('容量', '128GB，不是 128Gb'),
    ('A1 / A2', '小文件随机读写'),
    ('U1 / U3', '连续写入最低速度'),
    ('V30', '视频持续写入'),
]
y = 150
for key, detail in ROWS:
    d.rectangle([470, y, 478, y + 86], fill=mc.TEAL)
    mc.paste_text(im, key, (495, y), 4, mc.TEAL_DARK)
    mc.paste_text(im, detail, (495, y + 56), 4, mc.NOTE)
    y += 105

# ---- 底部说明 ----
mc.paste_text(im, '示意图：位置因品牌而异，认字不认位置', (56, 592), 2, mc.NOTE)

path = os.path.join(mc.OUT, 'post-sd-cards-markings.webp')
im.save(path, 'WEBP', quality=90, method=6)
print('wrote', path, os.path.getsize(path))
