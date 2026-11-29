# -*- coding: utf-8 -*-
r"""百度普通收录 · API 推送：把页面链接主动递交给百度爬虫。

背景（2026-11-30 与站长确认）：
  - 站点在百度搜索资源平台已开通「普通收录」API 提交，这是百度侧唯一的自动通道；
  - 「API 提交」和「手动提交」共享当日配额，配额当日有效、不累计；
  - 快速收录没有配额，站长平时也用「手动提交」自己交链接。

和 IndexNow 的关系（两套独立用，别混）：
  - IndexNow 推必应一家；本脚本推百度一家。
  - IndexNow 按 diff 推是为了省抓取预算；百度这里还要顾及**当日配额**，
    所以默认从线上 sitemap 取全部索引页一次递交，配额不够时把没交上的
    留在 `网站版本\待推-百度.txt`，改天用 --file 补交。

安全：准入口令在 `_verify\baidu_push_credentials.txt`（一行，只有 token 本身）。
      该文件名命中 .gitignore 的 `*_credentials*`，绝不入库；
      也绝不要写进 交接 文档或任何公开产物。

用法：
  py -3 _verify\baidu_push.py --dry-run           只看会推哪些链接，不发请求
  py -3 _verify\baidu_push.py --all              按线上 sitemap 全量推一次
  py -3 _verify\baidu_push.py --file 某清单.txt   推清单里的链接（一行一条）
  py -3 _verify\baidu_push.py --all --limit 20   只推前 20 条（省配额试水）

链接要求（百度官方）：
  - 提交最终可达链接：https、www、带尾斜杠的正式地址，跳转中间页不要交；
  - noindex 页、跳转页不交。
"""
import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

SITE = Path(r"F:\AI\网站\网站项目")
OUT = SITE / "网站版本"
TOKEN_FILE = SITE / "_verify" / "baidu_push_credentials.txt"
LOG = OUT / "baidu-推送记录.txt"
REMAIN_FILE = OUT / "待推-百度.txt"

ENDPOINT = "http://data.zz.baidu.com/urls"
SITE_URL = "https://www.cundangdian.com"
TIMEOUT = 30

# 不交的页面：noindex、跳转页（百度要求直接交跳转后的最终链接）
# 注意：要整条地址精确匹配，别用子串——`/blog/c/deals/` 是正常分类页，不能误伤。
EXCLUDE = (
    "https://www.cundangdian.com/c/deals/",   # noindex + 跳转 /c/games/
)


def say(*a):
    print(*a, flush=True)


def load_token():
    if not TOKEN_FILE.exists():
        sys.exit(f"缺凭据文件：{TOKEN_FILE}\n把百度「普通收录」页的推送密钥单独一行放进去。")
    t = TOKEN_FILE.read_text(encoding="utf-8").strip()
    if not t:
        sys.exit(f"凭据文件是空的：{TOKEN_FILE}")
    return t


def sitemap_urls():
    req = urllib.request.Request(f"{SITE_URL}/sitemap.xml",
                                headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        xml = r.read().decode("utf-8", "replace")
    return re.findall(r"<loc>(.*?)</loc>", xml)


def read_list(path):
    lines = Path(path).read_text(encoding="utf-8").splitlines()
    return [l.strip() for l in lines if l.strip() and not l.strip().startswith("#")]


def push(urls, token):
    body = ("\n".join(urls)).encode("utf-8")
    req = urllib.request.Request(
        f"{ENDPOINT}?site={SITE_URL}&token={token}",
        data=body,
        headers={"Content-Type": "text/plain"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return r.status, json.loads(r.read().decode("utf-8", "replace"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--all", action="store_true", help="按线上 sitemap 全量")
    ap.add_argument("--file", help="从文本文件读链接，一行一条")
    ap.add_argument("--limit", type=int, default=0, help="只推前 N 条")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    if args.file:
        urls = read_list(args.file)
    elif args.all:
        urls = sitemap_urls()
    else:
        ap.error("要么 --all，要么 --file 清单")

    seen, clean = set(), []
    for u in urls:
        u = u.strip().rstrip("/") + "/" if u.strip().endswith("cundangdian.com") else u.strip()
        if not u.startswith("https://www.cundangdian.com"):
            say(f"  跳过非正式域名：{u}")
            continue
        if u in EXCLUDE:
            say(f"  跳过 noindex/跳转页：{u}")
            continue
        if u in seen:
            continue
        seen.add(u)
        clean.append(u)

    if args.limit > 0:
        clean = clean[:args.limit]

    say(f"待推 {len(clean)} 条：")
    for u in clean[:10]:
        say("   ", u)
    if len(clean) > 10:
        say(f"    …… 其余 {len(clean)-10} 条省略")

    if args.dry_run:
        say("（dry-run，未发送）")
        return
    if not clean:
        say("没有可推的链接。")
        return

    token = load_token()
    try:
        status, res = push(clean, token)
    except urllib.error.HTTPError as e:
        msg = e.read().decode("utf-8", "replace")[:300]
        if "over quota" in msg:
            REMAIN_FILE.write_text("\n".join(clean) + "\n", encoding="utf-8")
            say(f"HTTP {e.code} over quota：今天的配额用完了（API 和站长手动提交共享配额）。")
            say(f"{len(clean)} 条已全部存进 {REMAIN_FILE.name}，明天用 --file 补交：")
            say(f"  py -3 _verify\\baidu_push.py --file {REMAIN_FILE}")
            stamp = datetime.now().strftime("%Y-%m-%d %H:%M")
            with LOG.open("a", encoding="utf-8") as f:
                f.write(f"{stamp}  over quota，{len(clean)} 条顺延\n")
            return
        say(f"HTTP {e.code}：{msg}")
        sys.exit(1)
    except Exception as e:
        say(f"请求失败：{e!r}")
        sys.exit(1)

    ok = res.get("success", 0)
    remain = res.get("remain", "?")
    say(f"HTTP {status}  成功 {ok} / 提交 {len(clean)}  当日剩余配额 {remain}")
    for key in ("not_same_site", "not_valid"):
        bad = res.get(key) or []
        if bad:
            say(f"  {key}（{len(bad)}）：")
            for u in bad[:10]:
                say("    ", u)

    if ok < len(clean):
        rest = clean[ok:]
        REMAIN_FILE.write_text("\n".join(rest) + "\n", encoding="utf-8")
        say(f"配额不够，剩下 {len(rest)} 条已存 {REMAIN_FILE.name}，改天用 --file 补交")

    stamp = datetime.now().strftime("%Y-%m-%d %H:%M")
    with LOG.open("a", encoding="utf-8") as f:
        f.write(f"{stamp}  提交 {len(clean)} 成功 {ok} 剩余 {remain}\n")


if __name__ == "__main__":
    main()
