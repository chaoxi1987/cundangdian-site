# -*- coding: utf-8 -*-
"""必应站长 API 一键体检（只读，不消耗提交额度）。

用法：
    py -3 _verify\bing_check.py
    py -3 _verify\bing_check.py --url /pokemon/ /ai/ /dex/001/

只调 GET 接口：GetUserSites / GetUrlSubmissionQuota / GetFeeds / GetUrlInfo。
每个请求之间强制 sleep 5 秒，避开 ThrottleHost（实测连查 4-5 次就会被限流）。

KEY 来源（按优先级）：
    1) 环境变量 BING_API_KEY
    2) 本文件里的 API_KEY 常量（交接文档 2.3.1 记的就是它）
"""
import io
import json
import sys
import time
import urllib.parse
import urllib.request

API_KEY = "8d210ed4dbf046b580cc73099e07bfd9"
SITE = "https://www.cundangdian.com/"
BASE = "https://ssl.bing.com/webmaster/api.svc/json/"
SLEEP = 5.0  # 每次请求之间必须隔开，否则 ThrottleHost


def get(method, **params):
    q = {"apikey": API_KEY}
    q.update(params)
    url = BASE + method + "?" + urllib.parse.urlencode(q)
    req = urllib.request.Request(url, headers={"User-Agent": "cundangdian-bing-check/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")[:200]
        return {"_error": "HTTP %s: %s" % (e.code, body)}
    except Exception as e:  # noqa: BLE001
        return {"_error": "%s: %s" % (type(e).__name__, e)}


def ms2str(ms):
    """必应返回 /Date(1795081725000)/ 这种 .NET 时间（字符串），也可能是 int，转成本地可读。"""
    if isinstance(ms, str):
        s = ms.strip()
        if s.startswith("/Date(") and s.endswith(")/"):
            s = s[6:-2]
        # 可能带时区后缀，如 1795081725000+0800
        for ch in "+-":
            idx = s.find(ch, 1)
            if idx > 0:
                s = s[:idx]
                break
        try:
            ms = float(s)
        except ValueError:
            return "（无）"
    if not isinstance(ms, (int, float)):
        return "（无）"
    # -62135596800000 是 .NET 的 DateTime.MinValue，等于"从未发现"
    if ms <= 0 or ms < -62135000000000:
        return "（无）"
    return time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(ms / 1000.0))


def main():
    global API_KEY
    import os
    API_KEY = os.environ.get("BING_API_KEY") or API_KEY

    do_urls = []
    if "--url" in sys.argv:
        i = sys.argv.index("--url")
        for a in sys.argv[i + 1:]:
            if a.startswith("-"):
                break
            do_urls.append(a)

    print("=" * 66)
    print("必应站长 API 体检  ·  key 尾号 %s  ·  站点 %s" % (API_KEY[-6:], SITE))
    print("=" * 66)

    # 1) key 是否有效、站是否已验证
    print("\n[1/3] GetUserSites  确认 key 有效 & 站点已验证")
    r = get("GetUserSites")
    if "_error" in r:
        print("   ✗ %s" % r["_error"])
        print("   → key 可能已失效或被重置，去后台重新生成")
        return 1
    sites = r.get("d") or []
    if not sites:
        print("   ✗ 这个 key 一个站都管不了")
        return 1
    target_ok = False
    for s in sites:
        mark = "✓" if s.get("IsVerified") else "✗"
        print("   %s %-40s IsVerified=%s" % (mark, s.get("Url"), s.get("IsVerified")))
        if s.get("Url") == SITE and s.get("IsVerified"):
            target_ok = True
    if not target_ok:
        print("   ✗ 目标站 %s 未验证，后面的接口会拒绝" % SITE)
        return 1

    time.sleep(SLEEP)

    # 2) 今日额度
    print("\n[2/3] GetUrlSubmissionQuota  今日还剩多少 API 提交额度")
    r = get("GetUrlSubmissionQuota", siteUrl=SITE)
    if "_error" in r:
        print("   ✗ %s" % r["_error"])
    else:
        d = r.get("d") or {}
        print("   DailyQuota   = %s   （今天还能用 API 提交这么多条）" % d.get("DailyQuota"))
        print("   MonthlyQuota = %s" % d.get("MonthlyQuota"))
        print("   注意：额度按 UTC 午夜重置（= 北京时间早上 8 点）。IndexNow 不占这个额度。")

    time.sleep(SLEEP)

    # 3) sitemap 状态
    print("\n[3/3] GetFeeds  必应读到的 sitemap 条数与状态")
    r = get("GetFeeds", siteUrl=SITE)
    if "_error" in r:
        print("   ✗ %s" % r["_error"])
    else:
        feeds = r.get("d") or []
        if not feeds:
            print("   还没有提交过 sitemap")
        for f in feeds:
            print("   URL       : %s" % f.get("Url"))
            print("   UrlCount  : %s" % f.get("UrlCount"))
            print("   Status    : %s" % f.get("Status"))
            print("   LastCrawled: %s" % ms2str(f.get("LastCrawled")))
            print("   → 本地 sitemap 条数应与之基本一致；差几条是它的旧快照，不用管")

    # 4) 可选：逐页收录状态
    if do_urls:
        print("\n[附加] GetUrlInfo  逐页收录状态（每查一条睡 %d 秒）" % int(SLEEP))
        for p in do_urls:
            full = p if p.startswith("http") else SITE.rstrip("/") + "/" + p.lstrip("/")
            if not full.endswith("/") and "." not in full.split("/")[-1]:
                full += "/"
            r = get("GetUrlInfo", siteUrl=SITE, url=full)
            if "_error" in r:
                print("   ✗ %-46s %s" % (full, r["_error"]))
            else:
                d = r.get("d") or {}
                disc = ms2str(d.get("DiscoveryDate"))
                crawl = ms2str(d.get("LastCrawledDate"))
                size = d.get("DocumentSize") or d.get("Size") or 0
                flag = "已发现" if disc != "（无）" else "未发现"
                print("   %-6s %-44s 发现=%s  抓取=%s  %s B" % (flag, full, disc, crawl, size))
            time.sleep(SLEEP)
        print("\n   未发现 ≠ 页面有问题。sitemap 有 + 页面 200 + canonical 对，就等它排队抓。")

    print("\n" + "=" * 66)
    print("完。要推 URL 用 IndexNow（不占额度），见交接文档 2.3.4。")
    return 0


if __name__ == "__main__":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.exit(main())
