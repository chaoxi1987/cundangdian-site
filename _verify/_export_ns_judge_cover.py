# -*- coding: utf-8 -*-
"""把 v2 预览转成上站 webp，落到文章存档暂存位（不写网站 content 目录）。"""
import os
from PIL import Image

SRC = r'F:\AI\网站\网站项目\_verify\_cover_tmp\ns-judge-preview.png'
OUT = r'F:\AI\网站\文章存档\post-ns-deals-judge.webp'

im = Image.open(SRC).convert('RGB')
assert im.size == (1200, 675), im.size
im.save(OUT, 'WEBP', quality=88, optimize=True)
print('wrote', OUT, im.size, os.path.getsize(OUT))
