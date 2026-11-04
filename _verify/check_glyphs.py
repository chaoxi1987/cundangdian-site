from fontTools.ttLib import TTFont
f = TTFont(r"F:\AI\网站\网站项目\_verify\fusion-pixel-12px.ttf")
cmap = f.getBestCmap()
lines = []
for s in ["正版 Key 商城，常年有折扣", "Switch 折扣与史低追踪", "经常打折", "打折多", "史低提醒", "价格历史", "常打折"]:
    miss = [c for c in s if ord(c) > 127 and ord(c) not in cmap]
    lines.append(s + "  缺: " + ("".join(miss) or "无"))
open(r"F:\AI\网站\_verify\glyphs.txt","w",encoding="utf-8").write("\n".join(lines))
