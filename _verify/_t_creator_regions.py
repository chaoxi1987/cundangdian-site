# -*- coding: utf-8 -*-
# 2026-11-13 晚：站长提示「采集到的视频博主里有专门讲任天堂打折商店的」
# 只读：整份重读 CreatorHub contentrecord 的 desc，逐行数地区旗，看 HK/US 覆盖。
import json
import sqlite3
import sys

for s in (sys.stdout, sys.stderr):
    try:
        s.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

DB = r"C:\Users\chaoxi\AppData\Local\CreatorHub\user-data\data\creatorhub.db"
con = sqlite3.connect("file:%s?mode=ro" % DB.replace("\\", "/"), uri=True)
con.row_factory = sqlite3.Row

cols = [r[1] for r in con.execute("PRAGMA table_info(contentrecord)")]
print("contentrecord 列:", cols)

FLAGS = ["🇯🇵", "🇭🇰", "🇺🇸", "🇰🇷", "🐴", "🇬🇧", "🇪🇺"]

rows = con.execute(
    "SELECT * FROM contentrecord ORDER BY target_id").fetchall()
for r in rows:
    rid = r["target_id"]
    desc = r["desc"] or ""
    print("=" * 60)
    print("target_id=%s  desc 长度=%d" % (rid, len(desc)))
    if len(desc) < 300:
        print("desc 全文: %r" % desc)
        continue
    # 长文：整份打印（就 3 行数据，直接看原貌）
    print("---- desc 全文 ----")
    print(desc)
    print("---- 地区旗统计 ----")
    lines = desc.splitlines()
    hits = {f: [] for f in FLAGS}
    for i, ln in enumerate(lines, 1):
        for f in FLAGS:
            if f in ln:
                hits[f].append((i, ln.strip()))
    for f in FLAGS:
        if hits[f]:
            print("[%s] %d 行，例:" % (f, len(hits[f])))
            for i, ln in hits[f][:4]:
                print("   L%d %s" % (i, ln[:110]))
con.close()
