from fontTools.ttLib import TTFont
import os, sys

src = r"F:\AI\网站\网站项目\src\fonts\fusion-pixel-12px-zh_hans-subset.woff2"
out = r"F:\AI\网站\网站项目\_verify\fusion-pixel-12px.ttf"
f = TTFont(src)
f.flavor = None
f.save(out)
print("saved", out, os.path.getsize(out))

f2 = TTFont(out)
cmap = f2.getBestCmap()
print("glyphs in cmap:", len(cmap))

want = "站内六个工具分别能干什么装机配置一套定下来的顺序十款开源掌机的屏幕怎么挑存档点导航文章分类默认封面换成篇题的图更合适小游戏云"
missing = [c for c in want if ord(c) not in cmap]
print("missing:", "".join(missing) if missing else "none")
