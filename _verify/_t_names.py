# -*- coding: utf-8 -*-
import sys, io, os
sys.path.insert(0, r"F:\AI\网站\网站项目\_verify")
for s in (sys.stdout, sys.stderr):
    try: s.reconfigure(encoding="utf-8", errors="replace")
    except Exception: pass
import deal_hub as dh
m = dh.load_nin_names()
print("映射表:", m)
print("路径:", dh.NIN_NAMES_FILE, "存在:", os.path.exists(dh.NIN_NAMES_FILE))
# 模拟改名
row = {"name": "Overcooked!® - オーバークック 王国のフルコース", "tid": "70010000038868"}
zh = m.get(row["tid"])
if zh:
    row["origName"] = row["name"]; row["name"] = zh
print("改名后:", row["name"], "/", row["origName"])
