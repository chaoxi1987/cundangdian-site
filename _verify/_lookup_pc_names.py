# -*- coding: utf-8 -*-
"""用 Steam 官方接口核对英文名的简中名（curl 版，避免 requests 卡住）。
只读：不写任何文件，结果打到 stdout 的 JSON。
"""
import json, re, subprocess, sys, time, urllib.parse

SEARCH = "https://store.steampowered.com/api/storesearch/?term=%s&l=english&cc=CN"
APP = "https://store.steampowered.com/api/appdetails?appids=%s&l=%s&cc=CN"
RE_CJK = re.compile(u"[\u4e00-\u9fff]")


def norm(s):
    s = (s or "").lower()
    s = re.sub(u"[\u2122\u00ae\u00a9'\u2019]", "", s)
    s = re.sub(u"[^a-z0-9\u4e00-\u9fff]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def get(url):
    for _ in range(2):
        try:
            out = subprocess.run(["curl", "-sS", "-m", "25", "-A",
                                  "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
                                  url], capture_output=True, check=False)
            if out.returncode == 0 and out.stdout:
                return json.loads(out.stdout.decode("utf-8", "replace"))
        except Exception:
            pass
        time.sleep(1.2)
    return None


def lookup(en):
    j = get(SEARCH % urllib.parse.quote(en))
    items = (j or {}).get("items") or []
    if not items:
        return "", "Steam 搜不到"
    hit = None
    for it in items:
        if norm(it.get("name")) == norm(en):
            hit = it
            break
    if hit is None:
        return "", "搜索没有同名条目（首条是「%s」）" % items[0].get("name", "")[:40]
    aid = hit.get("id")
    if not aid:
        return "", "没拿到 appid"
    time.sleep(0.35)
    je = get(APP % (aid, "english"))
    data_en = ((je or {}).get(str(aid)) or {}).get("data") or {}
    en2 = (data_en.get("name") or "").strip()
    if norm(en2) != norm(en):
        return "", "英文名不符（Steam 上是「%s」）" % en2[:40]
    time.sleep(0.35)
    jz = get(APP % (aid, "schinese"))
    data_zh = ((jz or {}).get(str(aid)) or {}).get("data") or {}
    cn = (data_zh.get("name") or "").strip()
    if not cn or not RE_CJK.search(cn):
        return "", "官方没有中文名（appid %s）" % aid
    if norm(cn) == norm(en):
        return "", "官方中文名与英文相同（appid %s）" % aid
    return cn, "Steam 官方中文名（appid %s）" % aid


def main():
    payload = json.load(open("data/deals.json", encoding="utf-8"))
    secs = payload.get("sections") or {}
    seen, todo = set(), []
    for k in ("free", "steam", "third"):
        for r in secs.get(k) or []:
            n = (r.get("name") or "").strip()
            if n and not RE_CJK.search(n) and n not in seen:
                seen.add(n)
                todo.append(n)
    got, miss = {}, {}
    for en in todo:
        cn, why = lookup(en)
        if cn:
            got[en] = cn
            print("OK   %s -> %s" % (en, cn), flush=True)
        else:
            miss[en] = why
            print("MISS %s (%s)" % (en, why), flush=True)
        time.sleep(0.4)
    open("_verify/_pc_names_lookup.json", "w", encoding="utf-8").write(
        json.dumps({"got": got, "miss": miss}, ensure_ascii=False, indent=2))
    print("saved _verify/_pc_names_lookup.json")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
