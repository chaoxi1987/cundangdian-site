# -*- coding: utf-8 -*-
# 2026-11-13 晚：站长指正「我说的是SWITCH游戏馆」→ 全库搜这个博主（只读）
import sys
import sqlite3

for s in (sys.stdout, sys.stderr):
    try:
        s.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

DB = r"C:\Users\chaoxi\AppData\Local\CreatorHub\user-data\data\creatorhub.db"
con = sqlite3.connect("file:%s?mode=ro" % DB.replace("\\", "/"), uri=True)
con.row_factory = sqlite3.Row

tables = [r[0] for r in con.execute(
    "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")]
print("共 %d 张表" % len(tables))

KW = ["游戏馆", "SWITCH", "switch", "Switch"]
for t in tables:
    cols = [r[1] for r in con.execute("PRAGMA table_info(%s)" % t)]
    text_cols = []
    for c in cols:
        try:
            rows = con.execute(
                'SELECT "%s" FROM "%s" LIMIT 200' % (c, t)).fetchall()
        except Exception:
            continue
        # 这个列里有没有目标关键词（只看字符串值）
        found_rows = []
        for r in rows:
            v = r[0]
            if isinstance(v, str):
                for kw in ["游戏馆"]:
                    if kw in v:
                        found_rows.append(v)
                        break
        if found_rows:
            text_cols.append((c, found_rows))
    if text_cols:
        print("=" * 60)
        print("表 %s 命中：" % t)
        for c, vals in text_cols:
            for v in vals[:5]:
                print("  [%s] %s" % (c, v[:160]))

# 再看每张表行数，找有数据的多余表
print("=" * 60)
print("各表行数：")
for t in tables:
    try:
        n = con.execute('SELECT COUNT(*) FROM "%s"' % t).fetchone()[0]
        if n:
            print("  %-40s %d 行" % (t, n))
    except Exception as e:
        print("  %-40s ERR %s" % (t, e))
con.close()
