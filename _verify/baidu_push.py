# -*- coding: utf-8 -*-
r"""百度普通收录 · API 推送：把页面链接主动递交给百度爬虫。

背景（2026-11-30 与站长确认，2026-12-01 复核）：
  - 站点在百度搜索资源平台已开通「普通收录」API 提交，这是百度侧唯一的自动通道；
  - 「API 提交」和「手动提交」共享当日配额，配额当日有效、不累计；
  - 本站额度只有几条／天，且目前只收录了首页，**不能一次推 61 条**：
    推不进去的会占掉额度，第二天也未必补得上。
  - 因此默认行为改为「每日按优先级推 3 条」，推过的记进 `baidu-已推.txt`，
    14 天内不再重复推（百度重新抓取靠 sitemap 和页面更新，不靠反复提交）。

和 IndexNow 的关系（两套独立用，别混）：
  - IndexNow 推必应一家；本脚本推百度一家。
  - IndexNow 按 diff 推是为了省抓取预算；百度这里还要顾及**当日配额**。

安全：准入口令在 `_verify\baidu_push_credentials.txt`（一行，只有 token 本身）。
      该文件名命中 .gitignore 的 `*_credentials*`，绝不入库；
      也绝不要写进 交接 文档或任何公开产物。

用法：
  py -3 _verify\baidu_push.py                   每日模式：按优先级推 3 条（默认）
  py -3 _verify\baidu_push.py --limit 2         每日模式，只推 2 条
  py -3 _verify\baidu_push.py --dry-run         只看今天会推哪几条，不发请求
  py -3 _verify\baidu_push.py --force           忽略 14 天去重，仍按优先级推 3 条
  py -3 _verify\baidu_push.py --all             按线上 sitemap 全量推（超过 10 条会被拦下）
  py -3 _verify\baidu_push.py --all --yes       确认全量推（会撞配额，基本不要用）
  py -3 _verify\baidu_push.py --all --limit 20  只推前 20 条（省配额试水）
  py -3 _verify\baidu_push.py --file 某清单.txt   推清单里的链接（一行一条）

链接要求（百度官方）：
  - 提交最终可达链接：https、www、带尾斜杠的正式地址，跳转中间页不要交；
  - noindex 页、跳转页不交。
"""
import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path

SITE = Path(r"F:\AI\网站\网站项目")
OUT = SITE / "网站版本"
TOKEN_FILE = SITE / "_verify" / "baidu_push_credentials.txt"
LOG = OUT / "baidu-推送记录.txt"
REMAIN_FILE = OUT / "待推-百度.txt"
PUSHED_FILE = OUT / "baidu-已推.txt"

ENDPOINT = "http://data.zz.baidu.com/urls"
SITE_URL = "https://www.cundangdian.com"
TIMEOUT = 30

DAILY_DEFAULT = 3
REPUSH_DAYS = 14

# 不交的页面：noindex、跳转页（百度要求直接交跳转后的最终链接）
# 注意：要整条地址精确匹配，别用子串——`/blog/c/deals/` 是正常分类页，不能误伤。
EXCLUDE = (
    "https://www.cundangdian.com/c/deals/",   # noindex + 跳转 /c/games/
)

# 每日模式的固定优先名单（顺序即优先级）。首页已收录，不再占额度。
TOP = [
    "https://www.cundangdian.com/blog/2026-11-30-retro-news-01/",
    "https://www.cundangdian.com/blog/2026-11-30-pokemon-gs-cut/",
    "https://www.cundangdian.com/tools/handheld/",
    "https://www.cundangdian.com/emulators/",
    "https://www.cundangdian.com/blog/2026-11-26-h700-system-map/",
    "https://www.cundangdian.com/blog/2026-11-30-ns-deals/",
]

# 每日模式里排在中段的常青页
HUBS = [
    "/blog/",
    "/week/",
    "/start/",
    "/pokemon/",
    "/dex/",
    "/tools/",
]

# 每日模式默认不推：首页已收录；标签页是薄内容，推了也难收录
SKIP_DAILY = {
    "https://www.cundangdian.com/",
}
SKIP_PREFIX = (
    "/blog/tag/",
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
    try:
        req = urllib.request.Request(f"{SITE_URL}/sitemap.xml",
                                    headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            xml = r.read().decode("utf-8", "replace")
    except Exception as e:
        local = SITE / "dist" / "sitemap.xml"
        if not local.exists():
            sys.exit(f"取线上 sitemap 失败（{e!r}），本地也没有 {local}")
        say(f"取线上 sitemap 失败，改用本地 {local}")
        xml = local.read_text(encoding="utf-8", errors="replace")
    return re.findall(r"<loc>(.*?)</loc>", xml)


def read_list(path):
    lines = Path(path).read_text(encoding="utf-8").splitlines()
    return [l.strip() for l in lines if l.strip() and not l.strip().startswith("#")]


def load_pushed():
    """读 baidu-已推.txt，返回 {url: 最近一次推送的 date}。"""
    if not PUSHED_FILE.exists():
        return {}
    seen = {}
    for line in PUSHED_FILE.read_text(encoding="utf-8").splitlines():
        parts = line.strip().split(None, 1)
        if len(parts) != 2:
            continue
        day, url = parts
        try:
            datetime.strptime(day, "%Y-%m-%d")
        except ValueError:
            continue
        if url not in seen or day > seen[url]:
            seen[url] = day
    return seen


def record_pushed(urls):
    """成功递交的链接追加到已推清单，按天记录，保留文件原有行。"""
    if not urls:
        return
    today = datetime.now().strftime("%Y-%m-%d")
    with PUSHED_FILE.open("a", encoding="utf-8") as f:
        for u in urls:
            f.write(f"{today} {u}\n")


def rank(url):
    """每日模式的排序键：数字越小越先推。"""
    path = url.replace(SITE_URL, "")
    if url in TOP:
        return (0, TOP.index(url))
    m = re.search(r"/blog/(\d{4}-\d{2}-\d{2})-", path)
    if m:
        # 新文章优先；同日按路径字母序，保证结果稳定可复现
        return (1, -int(m.group(1).replace("-", "")), path)
    if path.startswith("/tools/"):
        return (2, path)
    if path in HUBS:
        return (3, HUBS.index(path))
    if path.startswith("/c/"):
        return (4, path)
    if path.startswith("/blog/c/"):
        return (5, path)
    return (6, path)


def daily_pick(urls, limit, force):
    """从全部索引页里挑今天要推的：跳过首页／标签页，按优先级，去过重。"""
    pushed = load_pushed()
    cutoff = datetime.now() - timedelta(days=REPUSH_DAYS)
    picked, skipped_recent = [], 0

    for u in sorted(urls, key=rank):
        path = u.replace(SITE_URL, "")
        if u in SKIP_DAILY or path.startswith(SKIP_PREFIX):
            continue
        if not force:
            last = pushed.get(u)
            if last:
                try:
                    if datetime.strptime(last, "%Y-%m-%d") >= cutoff:
                        skipped_recent += 1
                        continue
                except ValueError:
                    pass
        picked.append(u)
        if len(picked) >= limit:
            break

    if skipped_recent:
        say(f"（近 {REPUSH_DAYS} 天推过 {skipped_recent} 条，已跳过；要重推加 --force）")
    return picked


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
    ap.add_argument("--force", action="store_true", help="每日模式忽略 14 天去重")
    ap.add_argument("--yes", action="store_true", help="--all 全量时的确认开关")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    if args.file:
        mode = "file"
        urls = read_list(args.file)
    elif args.all:
        mode = "all"
        urls = sitemap_urls()
    else:
        mode = "daily"
        urls = sitemap_urls()

    seen, clean = set(), []
    for u in urls:
        u = u.strip()
        if u.endswith("cundangdian.com"):
            u += "/"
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

    if mode == "daily":
        limit = args.limit if args.limit > 0 else DAILY_DEFAULT
        clean = daily_pick(clean, limit, args.force)
        if not clean:
            say("没有可推的链接：名单里的页面近 14 天都推过了。")
            say(f"要重推用 --force，或往 {PUSHED_FILE.name} 里删掉对应行。")
            return
    elif args.limit > 0:
        clean = clean[:args.limit]

    say(f"待推 {len(clean)} 条：")
    for u in clean:
        say("   ", u)

    if args.dry_run:
        say("（dry-run，未发送）")
        return

    if mode == "all" and args.limit == 0 and len(clean) > 10 and not args.yes:
        say(f"拦下：--all 一次会推 {len(clean)} 条，百度配额只有几条／天，推不进去也白占额度。")
        say("改用每日模式（不带参数）或加 --limit N 控制条数；确实要全量再加 --yes。")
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
            say(f"这 {len(clean)} 条没交上，已存进 {REMAIN_FILE.name}；今天先停，明天再跑。")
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

    bad = set()
    for key in ("not_same_site", "not_valid"):
        items = res.get(key) or []
        if items:
            bad.update(items)
            say(f"  {key}（{len(items)}）：")
            for u in items[:10]:
                say("    ", u)

    # 百度按提交顺序处理，成功的前 ok 条视为已递交；被明确拒绝的不记
    accepted = [u for u in clean if u not in bad][:ok]
    record_pushed(accepted)

    if ok < len(clean):
        rest = [u for u in clean if u not in accepted]
        REMAIN_FILE.write_text("\n".join(rest) + "\n", encoding="utf-8")
        say(f"配额不够，剩下 {len(rest)} 条已存 {REMAIN_FILE.name}，改天再跑同一条命令")

    stamp = datetime.now().strftime("%Y-%m-%d %H:%M")
    with LOG.open("a", encoding="utf-8") as f:
        f.write(f"{stamp}  [{mode}] 提交 {len(clean)} 成功 {ok} 剩余 {remain}\n")

    if mode == "daily":
        say("明天再跑一次 `py -3 _verify\\baidu_push.py` 即可，会接着推下一条优先页。")


if __name__ == "__main__":
    main()
