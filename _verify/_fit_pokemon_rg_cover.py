# -*- coding: utf-8 -*-
"""站内题图：直接采用公众号头图（1080x460），按 16:9 画布等比放入，不裁切、不改设计。"""
from PIL import Image
from pathlib import Path

SRC = Path(r"F:\AI\其他项目\IdeaBoard\work\2026-12-07_pokemon-redgreen-cut\配图\封面_公众号_头图_1080x460.png")
OUT = Path(r"F:\AI\网站\网站项目\content\blog\images\post-rg-cut-cover.webp")

W, H = 1200, 675
src = Image.open(SRC).convert("RGB")
top_col = src.getpixel((600, 20))     # 头图顶部标签条底色（避开左侧文字）
bot_col = src.getpixel((100, src.height - 10))  # 头图底部橙色条

canvas = Image.new("RGB", (W, H), top_col)
scale = W / src.width
sh = round(src.height * scale)
im = src.resize((W, sh), Image.LANCZOS)
y0 = (H - sh) // 2
canvas.paste(im, (0, y0))
# 上下留白用头图自身的标签条底色与底栏橙色补满，保持原设计延伸感
if y0 > 0:
    canvas.paste(Image.new("RGB", (W, y0), top_col), (0, 0))
    canvas.paste(Image.new("RGB", (W, H - y0 - sh), bot_col), (0, y0 + sh))
canvas.save(OUT, "WEBP", quality=90, method=6)
print("saved", OUT.stat().st_size, "bytes", canvas.size, "inner", im.size, "top", top_col, "bottom", bot_col)
