# -*- coding: utf-8 -*-
"""采集史低页的价格（PC 三线 + 任天堂日服），写进 data/deals.json 与 data/week-deals.json。

抓什么、为什么这么抓（都是免 key 的公开源）：
  1. Epic 免费 / 限免 —— 官方静态接口 `freeGamesPromotions`。
     商店页是 JS 渲染 + Cloudflare（纯 HTTP 抓到 403），官方接口本来就是给前端用的公开数据，
     不用硬爬 HTML。
  2. Steam 特惠 —— `store.steampowered.com/search/?specials=1` 的服务端渲染 HTML，
     用 Scrapling 的 CSS 选择器解析（这才是 Scrapling 的用处）。
     查过 robots.txt：只 Disallow /share/、/login/ 等路径，`/search/` 允许抓。
  3. Steam 0 元领取 —— 同一个搜索页加 `maxprice=free`，只收 -100% 的行，并进「免费 / 限免」那节。
     Steam 的「免费周末」只给玩几天、领不到，不收。
  4. GOG 折扣 —— `catalog.gog.com/v1/catalog` 官方目录接口（商店前端自己在用），
     带 `currencyCode=CNY` 直接拿人民币价，**不需要 key**。
     按热度取前 40 个打折商品，取前 8 条，避开「¥1 的垃圾包」刷屏。
  5. 任天堂日服 eShop —— `search.nintendo.jp` 找 nsuid + `api.ec.nintendo.com/v1/price` 查价，
     两个接口都免 key。见 collect_nintendo() 里的注释，两个坑：sort/fq 参数是死的、
     search 里的价格是缓存旧值。所以「热门」靠系列关键词圈池子，价格只认 price 接口。

不抓什么、以及为什么：
  - 杉果：站点做了 SSRF/跳转拦截（curl 直接报 redirect to internal IP），Scrapling 抓不到。
  - 港服 / 美服 / 欧服 eShop：港服商店站 `store.nintendo.com.hk` 是 AWS WAF 挑战页（202），
    价格接口对港服 nsuid 返回 not_found；日服接口稳定，就先只做日服。
  - PSN / Xbox：没有稳定的免 key 数据源（商店前端要签名 token / GraphQL），本轮留空。
  - SteamDB / 第三方历史价库：ToS 明确禁止自动抓取，还有 Cloudflare。
  - 小黑盒等社区帖：页面是空壳 SPA、接口要私有签名 + 腾讯验证码，**绕不过也不该绕**，
    而且别人整理的数字不能当我站「自测」口径。
    **所以「史低」这一列不能瞎标**：0 元（Epic 限免 / Steam 领取）标「是」，其余标「—」（没有价格历史）。

礼貌：每请求间隔 1.2 秒、失败重试 2 次、UA 如实说明用途、单页只取一条列表页。

输出：
  _verify/_deals/deals.json        暂存（默认只写这里，不动网站数据）
  网站项目/data/deals.json          加 --write 才写，写前先备份到 _verify/_deals/backup-<时间>/
  网站项目/data/week-deals.json     同上，取折扣最大的 8 条给 /week/ 页

跑法：
  python _verify/deal_collect.py            # 只采集，打印摘要
  python _verify/deal_collect.py --write    # 采集并合并进网站数据（先备份）
"""
import json
import os
import re
import sys
import time
import random
import shutil
from datetime import datetime, timezone
from urllib.parse import quote

from scrapling.fetchers import Fetcher

from deal_links import select_healthy_week_rows

# Windows 控制台默认是 GBK，编不出价格里的 ¥ 和日文名里的某些字符。
# 2026-11-13 踩过：采集全跑通、暂存也写完了，却在最后那行预览打印上
# UnicodeEncodeError: 'gbk' codec can't encode character '\xa5' 整轮退出码 1。
# 打印只是给人看的，不该有能力弄崩采集 —— 所以统一改成 UTF-8，
# 再给编不出的字符留个替换兜底。
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass


def _ws_root(p):
    """从任意位置的脚本回到工作区根（含 网站项目 的那一层）。"""
    d = os.path.dirname(os.path.abspath(p))
    while True:
        if os.path.basename(d) == '网站项目':
            return os.path.dirname(d)
        up = os.path.dirname(d)
        if up == d:
            return os.path.dirname(os.path.dirname(os.path.abspath(p)))
        d = up


ROOT = _ws_root(__file__)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "_deals")
STAGE = os.path.join(OUT_DIR, "deals.json")
DATA_DIR = os.path.join(ROOT, "网站项目", "data")
DATA_DEALS = os.path.join(DATA_DIR, "deals.json")
DATA_WEEK = os.path.join(DATA_DIR, "week-deals.json")

DELAY = 1.2
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
EPIC_API = ("https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions"
            "?locale=zh-CN&country=CN&allowCountries=CN")
# 2026-11-13（B2）站长拍板换源：原来抓 /search/?specials=1 的 HTML，那张页面不给截止时间，
# 只能写「见商店页」，于是过期折扣一直挂在站上（Dying Light 早恢复原价了还写着 -90%）。
# 官方 featuredcategories 接口给中文名 + 人民币价 + discount_expiration（Unix 秒），免 key。
# 代价：这是 Valve 自己的特惠推荐位，跟原来的热销榜不是同一批，站长已同意换。
STEAM_FEATURED = "https://store.steampowered.com/api/featuredcategories?cc=cn&l=schinese"
STEAM_FREE = "https://store.steampowered.com/search/?specials=1&maxprice=free&cc=cn&l=schinese&filter=topsellers"
GOG_CATALOG = ("https://catalog.gog.com/v1/catalog?limit=40&order=desc:popularity"
               "&countryCode=CN&locale=zh-Hans&currencyCode=CNY&productType=in:game&price=discounted")
NIN_SEARCH = "https://search.nintendo.jp/nintendo_soft/search.json"
NIN_PRICE = "https://api.ec.nintendo.com/v1/price?country=JP&lang=ja&ids="
# 构建候选池用的系列关键词（按玩家真会搜的系列/厂商挑，不是销量榜）
NIN_SERIES = [
    "ゼルダ", "マリオ", "ポケモン", "スプラトゥーン", "カービィ", "ドンキーコング",
    "メトロイド", "ゼノブレイド", "ファイアーエムブレム", "どうぶつの森", "ヨッシー",
    "ピクミン", "マリオパーティ", "モンスターハンター", "ドラゴンクエスト",
    "ファイナルファンタジー", "バイオハザード", "ペルソナ", "テイルズ オブ",
    "メタルギア", "ダークソウル", "エルデンリング", "マインクラフト", "スターデュー",
    "ホロウナイト", "ハデス", "テラリア", "オーバークック", "桃太郎電鉄",
    "信長の野望", "三國志", "太鼓の達人", "マリオカート", "スーパーマリオ",
    "龍が如く", "キングダムハーツ", "ストリートファイター", "ソニック", "ロックマン",
    "アサシン", "ウィッチャー",
]
# 同一款游戏的普通版 / 豪华版会各占一行，名字截断后长得一模一样（站长看不出差别）。
# 比较前先把这些版本后缀去掉，同名的只留折扣最大的那条。
NIN_VER = re.compile(r"(デジタルデラックス|デラックスエディション|コレクターズエディション|"
                     r"アルティメットエディション|スペシャルエディション|マスターズエディション|"
                     r"マスターズ版|デラックスキット|デラックス|エディション|完全版|"
                     r"セット|パック|DX|Vol\.?\s*\d*)", re.I)

STEAM_LIMIT = 10
EPIC_LIMIT = 10
STEAM_FREE_LIMIT = 6
GOG_LIMIT = 8
NIN_LIMIT = 10
NIN_MAX_POOL = 900      # 候选池上限，超过就不再收（控制查价批次数）
WEEK_LIMIT = 8


def log(*a):
    print(*a, flush=True)


def fetch(url, tries=3):
    for i in range(tries):
        try:
            r = Fetcher.get(url, headers={"User-Agent": UA}, timeout=30)
            if r.status == 200:
                time.sleep(DELAY + random.uniform(0, 0.4))
                return r
            log("  ! %s 返回 %s（第 %d 次）" % (url[:70], r.status, i + 1))
        except Exception as e:  # 网络抖动就重试，别把整轮采集中断
            log("  ! %s 异常 %s（第 %d 次）" % (url[:70], e.__class__.__name__, i + 1))
        time.sleep(DELAY * (i + 1))
    return None


def text(sel, css):
    """Scrapling 0.5 的取文本写法：css('::text') 返回 Selectors，取第一个转字符串。"""
    got = sel.css(css)
    if not len(got):
        return ""
    return str(got[0]).strip()


def clean_name(s):
    s = re.sub(r"\s+", " ", (s or "")).strip()
    return s.strip("《》「」\"' ").strip()


def local(iso):
    """UTC ISO → 本地 MM-DD HH:MM。"""
    if not iso:
        return ""
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return dt.astimezone().strftime("%m-%d %H:%M")
    except Exception:
        return ""


def local_ts(ts):
    """Unix 秒 → 本地 MM-DD HH:MM（Steam 的 discount_expiration 用这个）。"""
    try:
        n = int(ts)
    except (TypeError, ValueError):
        return ""
    if n <= 0:
        return ""
    try:
        return datetime.fromtimestamp(n).strftime("%m-%d %H:%M")
    except (OverflowError, OSError, ValueError):
        return ""


def local_date(d):
    """'2026-11-16' → '11-16 23:59'。
    GOG 商品页的 priceValidUntil 只给到「日」，不给时刻。补成当天 23:59：
    宁可晚剔一天，也不要把还在打折的提前判成过期（站长要看的是能买的价）。"""
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", str(d or "").strip())
    if not m:
        return ""
    return "%s-%s 23:59" % (m.group(2), m.group(3))


def money(s):
    """'¥75.00' / '0' → 75.0 / 0.0；取不到数字返回 None。"""
    t = re.sub(r"[^\d.]", "", str(s or ""))
    try:
        return float(t) if t else None
    except ValueError:
        return None


def norm_price(s):
    """'¥29' → '¥29.00'，跟 Epic / Steam 的两位小数对齐，别一张表里两种写法。"""
    t = (s or "").strip()
    if re.match(r"^[^\d]*\d+$", t):
        return t + ".00"
    return t


# ---------------------------------------------------------------- Epic 免费
def collect_epic():
    r = fetch(EPIC_API)
    if not r:
        return []
    try:
        d = r.json()
        els = d["data"]["Catalog"]["searchStore"]["elements"]
    except Exception as e:
        log("  ! Epic 返回不是预期结构：%s" % e)
        return []

    now = datetime.now(timezone.utc)
    out = []
    for e in els:
        promos = ((e.get("promotions") or {}).get("promotionalOffers") or [])
        if not promos:
            continue
        offer = (promos[0].get("promotionalOffers") or [None])[0]
        if not offer:
            continue
        try:
            end = datetime.fromisoformat(offer["endDate"].replace("Z", "+00:00"))
        except Exception:
            continue
        if end < now:  # 已经结束的档期不要
            continue
        fmt = (e.get("price", {}).get("totalPrice", {}) or {}).get("fmtPrice", {}) or {}
        orig = (fmt.get("originalPrice") or "").strip()
        price = (fmt.get("discountPrice") or "").strip()
        setting = (offer.get("discountSetting") or {}).get("discountPercentage", 0) or 0
        if not orig or money(orig) in (None, 0):  # 本体本来就免费的（F2P）不算限免
            continue
        # discountSetting 对「限时免费」给的是 0，要用价格反推，否则 100% 白送会显示成「0%」
        o, p = money(orig), money(price)
        # 2026-11-13 站长拍板：「免费 / 限免」这一节只收真的 0 元。
        # 原来只判了「档期没结束」和「原价不是 0」，从来没判现价，
        # 于是 Epic 的付费折扣（LISA: Definitive Edition -40%）也被塞进免费节，
        # 摆在「0 元领」旁边像是能白拿。付费折扣这一节不要（站长：只做近期折扣 + 限免，
        # 付费折扣有 Steam / GOG 两节专门放）。现价取不到数字的也一律不收，宁缺勿错。
        if p != 0:
            continue
        if o and p is not None and 0 <= p <= o:
            pct = int(round((1 - p / o) * 100))
        else:
            pct = int(setting)
        pct = max(0, min(100, pct))
        if p == 0:
            price = "¥0.00"
        slug = e.get("productSlug") or ""
        if slug.endswith("/home"):
            slug = slug[:-5]
        if not slug:
            maps = ((e.get("catalogNs") or {}).get("mappings") or [])
            slug = (maps[0].get("pageSlug") if maps else "") or ""
        if not slug:
            continue
        out.append({
            "name": clean_name(e.get("title")),
            "orig": orig,
            "price": price or "¥0.00",
            "off": "-%d%%" % pct if pct else "0%",
            "until": local(offer.get("endDate")),
            "low": "是" if pct >= 100 else "—",
            "url": "https://store.epicgames.com/zh-CN/p/" + slug,
            "src": "Epic",
        })
        if len(out) >= EPIC_LIMIT:
            break
    return out


# ---------------------------------------------------------------- Steam 特惠
def collect_steam():
    """Steam 官方特惠接口 featuredcategories（免 key，站长 2026-11-13 拍板换源）。
    比原来的 /search/ HTML 多给了两样东西：中文游戏名、折扣截止时间。
    价格单位是「分」（2800 = ¥28.00），currency 必须是 CNY 才收，
    别的币种混进来会和日元那张表一样让人看错。"""
    r = fetch(STEAM_FEATURED)
    if not r:
        return []
    try:
        items = ((r.json().get("specials") or {}).get("items")) or []
    except Exception as e:
        log("  ! Steam 返回不是预期结构：%s" % e)
        return []
    out = []
    for it in items:
        name = clean_name(it.get("name"))
        appid = it.get("id")
        pct = it.get("discount_percent")
        orig = it.get("original_price")
        price = it.get("final_price")
        if not (name and appid and it.get("discounted")):
            continue
        if (it.get("currency") or "").upper() != "CNY":
            continue                      # 只收人民币价，别把外币当 ¥ 写进表
        try:
            pct, orig, price = int(pct), int(orig), int(price)
        except (TypeError, ValueError):
            continue
        if pct <= 0 or orig <= 0 or price < 0 or price >= orig:
            continue                      # 0 元领取归 collect_steam_free，这里只要真折扣
        out.append({
            "name": name,
            "orig": "¥%.2f" % (orig / 100.0),
            "price": "¥%.2f" % (price / 100.0),
            "off": "-%d%%" % pct,
            # 接口给了截止时间就写真的；万一没给，仍回退「见商店页」（不参与过期判断）
            "until": local_ts(it.get("discount_expiration")) or "见商店页",
            "low": "—",
            "url": "https://store.steampowered.com/app/%s/" % appid,
            "src": "Steam",
        })
        if len(out) >= STEAM_LIMIT:
            break
    return out


# ---------------------------------------------------------------- Steam 0 元领取
def collect_steam_free():
    """Steam 偶尔也有 0 元领取（限时免费保留）。只认 -100% 且原价非 0 的行。
    免费周末不行——那只是能玩几天，领不到，所以不收。"""
    r = fetch(STEAM_FREE)
    if not r:
        return []
    rows = r.css("#search_resultsRows a.search_result_row")
    if not rows:
        # 2026-11-13：命中 0 行有两种情况，必须分清 —— 否则页面改版会被当成「今天真没限免」，
        # 静悄悄地把免费节清空。① 真的没有：页面自己写「0 个匹配的搜索结果。」（11-13 实测就是这种，
        # 浮游世界 00:00 到期后 Steam 确实没有限免）；② 改版：连结果容器和计数都不在了，这时要出声。
        raw = ""
        for attr in ("body", "html_content"):
            v = getattr(r, attr, None)
            if v is None:
                continue
            try:
                raw = v.decode("utf-8", "replace") if isinstance(v, (bytes, bytearray)) else str(v)
            except Exception:
                raw = ""
            if raw:
                break
        if "匹配的搜索结果" in raw or "search_resultsRows" in raw:
            log("  Steam 0 元：本轮没有可领的限免（商店页自报 0 条）")
        else:
            log("  ! Steam 0 元页没找到结果容器，可能改版了；本轮按空处理，不等于真没有限免")
        return []
    out = []
    for a in rows:
        name = clean_name(text(a, ".title::text"))
        off = text(a, ".discount_pct::text")
        orig = text(a, ".discount_original_price::text")
        url = (a.attrib.get("href") or "").split("?")[0]
        if off != "-100%" or not (name and orig and url.startswith("https://")):
            continue
        if money(orig) in (None, 0):
            continue
        out.append({
            "name": name,
            "orig": orig,
            "price": "¥0.00",
            "off": "-100%",
            "until": "见商店页",
            "low": "是",          # 0 元就是底价
            "url": url,
            "src": "Steam",
        })
        if len(out) >= STEAM_FREE_LIMIT:
            break
    return out


# ---------------------------------------------------------------- GOG 折扣
GOG_LD = re.compile(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', re.S)


def gog_deadline(url):
    """GOG 商品页里的 JSON-LD 带 priceValidUntil（只到「日」）。
    2026-11-13（B3）站长拍板要抓：目录接口 catalog / prices 都不给截止时间，
    只有商品页的结构化数据里有，所以每条要多发一个请求（8 条 ≈ 10 秒）。
    取不到就返回空，让调用方回退「见商店页」——不许猜一个日期填上去。
    注意：同一份 JSON-LD 里的 lowestPriceBeforeDiscount 是「近 30 天最低价」，
    不是历史最低价，**不能**拿去填「历史最低价」那一列。"""
    r = fetch(url)
    if not r:
        return ""
    # 2026-11-13 踩坑：Scrapling 的 .text 是「抽掉标签后的纯文本」，不是原始 HTML。
    # GOG 商品页的正文全靠 JS 渲染，.text 长度为 0，于是 JSON-LD 一个也找不到，
    # 8 个页面全 200 却一条截止日都没抓到。原始 HTML 在 .body（bytes）/.html_content。
    html = ""
    for attr in ("body", "html_content"):
        try:
            v = getattr(r, attr, None)
            if v is None:
                continue
            html = v.decode("utf-8", "replace") if isinstance(v, (bytes, bytearray)) else str(v)
            if "ld+json" in html:
                break
        except Exception:
            html = ""
    if not html:
        return ""
    for block in GOG_LD.findall(html or ""):
        try:
            d = json.loads(block)
        except Exception:
            continue
        offers = d.get("offers") if isinstance(d, dict) else None
        if isinstance(offers, dict):
            offers = [offers]
        for o in offers or []:
            if isinstance(o, dict) and o.get("priceValidUntil"):
                return local_date(o["priceValidUntil"])
    return ""


def collect_gog():
    """GOG 官方目录接口：带 currencyCode=CNY 直接给人民币价，不用 key。
    按热度排序后只留「真的在打折」的（有些商品折扣字段是 null，比如异星工厂常年原价）。"""
    r = fetch(GOG_CATALOG)
    if not r:
        return []
    try:
        prods = r.json().get("products") or []
    except Exception as e:
        log("  ! GOG 返回不是预期结构：%s" % e)
        return []
    out = []
    for p in prods:
        pr = p.get("price") or {}
        title = clean_name(p.get("title"))
        orig = (pr.get("base") or "").strip()
        price = (pr.get("final") or "").strip()
        disc = (pr.get("discount") or "").strip()
        url = (p.get("storeLink") or "").strip()
        if not (title and orig and price and url.startswith("https://")):
            continue
        m = re.match(r"^-(\d+)%$", disc)
        if not m or int(m.group(1)) <= 0:   # 没折扣 / 0% 的不要（GOG 目录里有一堆常年原价的）
            continue
        out.append({
            "name": title,
            "orig": norm_price(orig),
            "price": norm_price(price),
            "off": disc,
            # 2026-11-13（B3）：去商品页拿真的截止日；拿不到仍写「见商店页」
            "until": gog_deadline(url) or "见商店页",
            "low": "—",
            "url": url,
            "src": "GOG",
        })
        if len(out) >= GOG_LIMIT:
            break
    return out


# ---------------------------------------------------------------- 任天堂 eShop（日服）
def nin_yen(v):
    """7678 → '7,678 円'。日元必须带「円」，别和人民币的 ¥ 混在一张表里。"""
    try:
        return "%s 円" % format(int(round(float(v))), ",")
    except Exception:
        return ""


def nin_base(title):
    """去掉版本后缀用于去重：'…エルフの旅 デジタルデラックス' → '…エルフの旅'。
    只用于比较，不改显示名。"""
    t = NIN_VER.sub("", title or "")
    return re.sub(r"[\s　]+", "", t).lower()


def collect_nintendo():
    """任天堂日服 eShop，两个官方接口都不用 key：
      1) search.nintendo.jp/nintendo_soft/search.json —— 按系列关键词找 nsuid。
         这个接口的 sort / fq 参数是死的（fq 一律 500，sort 传什么都一样），
         返回里的 score 也不是热度、是内部 ID 序，所以「热门」只能靠
         「玩家会去搜的系列词」来圈，不能指望它排序。
      2) api.ec.nintendo.com/v1/price —— 50 个 nsuid 一批，真价在 discount_price 里。
         **search 返回的 price / drate / sale_flg 是缓存旧值**（在售打折游戏的
         drate 仍是 '0'），价格一律以 price 接口为准。
    排序：折扣降序 → 原价降序；同一系列最多 2 条，
    不然卡普空一促销整张表全是モンスターハンター。"""
    pool = {}
    for kw in NIN_SERIES:
        r = fetch(NIN_SEARCH + "?q=%s&limit=50&page=1" % quote(kw))
        if not r:
            continue
        try:
            items = r.json().get("result", {}).get("items") or []
        except Exception:
            log("  ! 任天堂搜索返回不是预期结构（%s）" % kw)
            continue
        for it in items:
            nsuid = str(it.get("nsuid") or "")
            if not nsuid or it.get("hard") not in ("1_HAC", "05_BEE"):
                continue
            if not it.get("price"):          # 免费 / 没定价的（体验版、DLC 皮肤包）跳过
                continue
            if nsuid in pool:
                continue
            pool[nsuid] = {"name": clean_name(it.get("title")), "kw": kw}
            if len(pool) >= NIN_MAX_POOL:
                break
        if len(pool) >= NIN_MAX_POOL:
            break
    log("  · 候选池 %d 个（%d 个系列词）" % (len(pool), len(NIN_SERIES)))
    if not pool:
        return []

    ids = list(pool.keys())
    found = []
    for i in range(0, len(ids), 50):
        batch = ids[i:i + 50]
        r = fetch(NIN_PRICE + ",".join(batch))
        if not r:
            continue
        try:
            prices = r.json().get("prices") or []
        except Exception:
            log("  ! 任天堂价格返回不是预期结构（第 %d 批）" % (i // 50 + 1))
            continue
        for p in prices:
            dp = p.get("discount_price") or {}
            rp = p.get("regular_price") or {}
            if not dp.get("raw_value") or not rp.get("raw_value"):
                continue
            tid = str(p.get("title_id") or "")
            if tid not in pool:
                continue
            orig = float(rp["raw_value"])
            now = float(dp["raw_value"])
            if orig <= 0 or now <= 0 or now >= orig:
                continue
            found.append({
                "name": pool[tid]["name"],
                "kw": pool[tid]["kw"],
                # 2026-11-13（站长拍板）：带出 title id，hub 层拿它查
                # data/nin-names.json 做中文名映射（对照表来源见 docs/reports/）。
                "tid": tid,
                "num": int(round((1 - now / orig) * 100)),
                "orig": orig,
                "now": now,
                # 2026-11-13（B1）：折扣截止时间接口本来就给了，一直被我丢掉写成「见商店页」。
                # 实测 discount_price 里带 start_datetime / end_datetime（UTC，如
                # "2026-11-20T14:59:59Z"），不是每条都有，所以取不到时留空、后面回退。
                # 不用多发一个请求，就是原来那批 price 响应里的字段。
                "end": dp.get("end_datetime"),
                "url": "https://store-jp.nintendo.com/item/software/D" + tid,
            })
    log("  · 正在打折的 %d 个" % len(found))
    if not found:
        return []

    found.sort(key=lambda x: (-x["num"], -x["orig"]))
    out, per_kw, per_title = [], {}, set()
    for f in found:
        k = f["kw"]
        if per_kw.get(k, 0) >= 2:
            continue
        base = nin_base(f["name"])
        if base in per_title:      # 同一游戏的豪华版 / 普通版，留折扣大的那条
            continue
        per_kw[k] = per_kw.get(k, 0) + 1
        per_title.add(base)
        out.append({
            "name": f["name"],
            "tid": f.get("tid", ""),
            "orig": nin_yen(f["orig"]),
            "price": nin_yen(f["now"]),
            "off": "-%d%%" % f["num"],
            # local() 把 UTC 转成本地 MM-DD HH:MM，正好是 build.js 的 dealDeadline 认的格式，
            # 于是过期折扣能被自动剔掉；接口没给时间的仍写「见商店页」（那种不参与过期判断）。
            "until": local(f.get("end")) or "见商店页",
            "low": "—",
            "url": f["url"],
            "src": "日服 eShop",
        })
        if len(out) >= NIN_LIMIT:
            break
    return out


# ---------------------------------------------------------------- 校验与落盘
OFF_RE = re.compile(r"^(-\d+%|0%)$")


def check(sections):
    """写盘前的自检：名字、链接、价格、折扣格式。有问题就整轮不写。"""
    bad = []
    seen = set()
    for key, rows in sections.items():
        clean = []
        for r in rows:
            if not r.get("name") or len(r["name"]) > 90:
                bad.append("%s：游戏名不合法 %r" % (key, r.get("name")))
                continue
            if not str(r.get("url", "")).startswith("https://"):
                bad.append("%s：链接不是 https %r" % (key, r.get("url")))
                continue
            if not r.get("price"):
                bad.append("%s：没有现价 %r" % (key, r.get("name")))
                continue
            if not OFF_RE.match(str(r.get("off", ""))):
                bad.append("%s：折扣格式不对 %r" % (key, r.get("off")))
                continue
            if r["url"] in seen:
                continue
            seen.add(r["url"])
            clean.append(r)
        sections[key] = clean[:20]
    return bad


def discount_num(r):
    m = re.match(r"^-(\d+)%$", str(r.get("off", "")))
    return int(m.group(1)) if m else 0


def backup(path):
    if not os.path.exists(path):
        return ""
    stamp = datetime.now().strftime("%Y%m%d-%H%M")
    dst_dir = os.path.join(OUT_DIR, "backup-" + stamp)
    os.makedirs(dst_dir, exist_ok=True)
    dst = os.path.join(dst_dir, os.path.basename(path))
    shutil.copy2(path, dst)
    return dst


def main():
    write = "--write" in sys.argv
    os.makedirs(OUT_DIR, exist_ok=True)

    log("采集 Epic 免费 …")
    epic = collect_epic()
    log("  拿到 %d 条" % len(epic))
    log("采集 Steam 0 元领取 …")
    steam_free = collect_steam_free()
    log("  拿到 %d 条" % len(steam_free))
    log("采集 Steam 特惠 …")
    steam = collect_steam()
    log("  拿到 %d 条" % len(steam))
    log("采集 GOG 折扣 …")
    gog = collect_gog()
    log("  拿到 %d 条" % len(gog))
    log("采集任天堂日服 eShop …")
    nintendo = collect_nintendo()
    log("  拿到 %d 条" % len(nintendo))

    # Steam 的 0 元那一行已经在「免费 / 限免」里，特惠表里别重复出现
    free_urls = set(r["url"] for r in steam_free)
    steam = [r for r in steam if r["url"] not in free_urls]

    sections = {"free": epic + steam_free, "steam": steam, "third": gog,
                "eshop": nintendo, "cartridge": [], "ps": [], "xbox": []}
    # 某条线这轮没采到（本地代理断了 / 被限流 / 页面改版）时，别把上轮的价格清空。
    # 2026-11-09 21:44 踩过：Steam 那次 CONNECT tunnel 502，一跑就把 10 条清成空表。
    old = {}
    if os.path.exists(DATA_DEALS):
        try:
            with open(DATA_DEALS, encoding="utf-8") as f:
                old = (json.load(f) or {}).get("sections") or {}
        except Exception:
            old = {}
    carried = []
    for k in ("free", "steam", "third", "eshop"):
        if not sections.get(k) and old.get(k):
            sections[k] = old[k]
            carried.append("%s %d 条" % (k, len(old[k])))
    if carried:
        log("  · 这轮没采到，沿用上轮：" + "、".join(carried))
    # 全都空（断网 / 页面改版 / 被限流）时绝不写盘：不然一次网络抖动就把已采到的价格清空
    if not any(sections.get(k) for k in ("free", "steam", "third", "eshop")):
        log("！四条线都没采到（网络或页面结构变了），本轮不写，保留 data/ 里原有数据")
        return 1
    bad = check(sections)
    if bad:
        log("！自检没过，本轮不写：")
        for b in bad[:10]:
            log("  -", b)
        return 1

    payload = {
        "updated": datetime.now().strftime("%Y-%m-%d %H:%M"),
        "sources": "Epic 官方接口 / Steam 特惠页 / GOG 官方目录 / 任天堂官方搜索与价格接口（Scrapling）",
        "sections": sections,
    }
    with open(STAGE, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    log("暂存 → %s" % os.path.relpath(STAGE, HERE))

    for key in ("free", "steam", "third", "eshop"):
        for r in sections[key]:
            log("  %-6s %-28s %-8s %-6s %s" % (key, r["name"][:26], r["price"], r["off"], r["until"]))

    if not write:
        log("（没加 --write，网站数据没动）")
        return 0

    # 本周清单：折扣最大的 8 条；失效短链跳过并继续递补。
    flat = sorted(sections["free"] + sections["steam"] + sections["third"],
                  key=discount_num, reverse=True)
    week = {"rows": select_healthy_week_rows(flat, limit=WEEK_LIMIT, log=log)}

    b1 = backup(DATA_DEALS)
    b2 = backup(DATA_WEEK)
    with open(DATA_DEALS, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    with open(DATA_WEEK, "w", encoding="utf-8") as f:
        json.dump(week, f, ensure_ascii=False, indent=2)
    log("已写入 data/deals.json（免费 %d + Steam %d + GOG %d 条）与 data/week-deals.json（%d 条）"
        % (len(sections["free"]), len(sections["steam"]), len(sections["third"]), len(week["rows"])))
    if b1:
        log("备份 → %s" % os.path.relpath(b1, HERE))
    if b2:
        log("备份 → %s" % os.path.relpath(b2, HERE))
    return 0


if __name__ == "__main__":
    sys.exit(main())
