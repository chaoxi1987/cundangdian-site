# -*- coding: utf-8 -*-
import sys, sqlite3
for s in (sys.stdout, sys.stderr):
    try: s.reconfigure(encoding="utf-8", errors="replace")
    except Exception: pass
DB = r"C:\Users\chaoxi\AppData\Local\CreatorHub\user-data\data\creatorhub.db"
con = sqlite3.connect("file:%s?mode=ro" % DB.replace("\\","/"), uri=True)
con.row_factory = sqlite3.Row
for t in ("monitortarget","monitoridreservation","contentrecord"):
    print("="*50)
    print("表", t)
    for r in con.execute('SELECT * FROM "%s"' % t):
        d = dict(r)
        print({k: (str(v)[:80] if v is not None else None) for k,v in d.items()})
con.close()
