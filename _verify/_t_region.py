# -*- coding: utf-8 -*-
# 2026-11-13 晚：站长问「只接了日服，港服/美服呢？」
# 只读探测：官方查价接口 api.ec.nintendo.com/v1/price 对 country=HK/TW/US 的支持性。
# 不改任何代码、不写任何数据。
import os
import re
import sys
import urllib.error
import urllib.request

for s in (sys.stdout, sys.stderr):
    try:
        s.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
JP_ID = "70010000056315"   # 日服池真实 id（DQ怪物仙境3，deal_collect 采到过）


def fetch(url, timeout=15):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")[:300]
    except Exception as e:
        return None, str(e)


# 上午探测缓存在不在；在的话抽港服真实 id
hk_ids = []
cache = os.path.join(os.environ.get("TEMP", ""), "sp_probe", "nin_hk_list.txt")
if os.path.exists(cache):
    txt = open(cache, "r", encoding="utf-8", errors="replace").read()
    hk_ids = []
    seen = set()
    for m in re.findall(r"\b(7001\d{10})\b", txt):
        if m not in seen:
            seen.add(m)
            hk_ids.append(m)
    print("缓存存在：%s（抽 %d 个港服 id）" % (cache, len(hk_ids[:3])))
else:
    print("上午的港服探测缓存已不在：" + cache)

tests = [("HK", JP_ID), ("TW", JP_ID), ("US", JP_ID)]
for hid in hk_ids[:3]:
    tests.append(("HK", hid))
    tests.append(("US", hid))

for country, tid in tests:
    lang = "zh-Hant" if country in ("HK", "TW") else "en"
    u = "https://api.ec.nintendo.com/v1/price?country=%s&lang=%s&ids=%s" % (country, lang, tid)
    st, body = fetch(u)
    head = body[:200].replace("\n", " ")
    region = "港服id" if tid in hk_ids else "日服id"
    print("%-2s %s(%s) -> HTTP %s | %s" % (country, tid, region, st, head))
