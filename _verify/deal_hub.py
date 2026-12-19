# -*- coding: utf-8 -*-
"""
史低聚合采集器（2026-11-13 新建）

为什么要新写一个：原来的 deal_collect.py 只接四条官方线（Epic / Steam / GOG / 日服任天堂），
问题是站长指出的三条 ——
  1. 数量少（PC 只有 10 条、主机 0 条）；
  2. 没有热度权重，只有「折扣降序」，看不出轻重缓急；
  3. 没有「真史低」判断，只有一列「历史最低价 · 待接入」永远空着。

这个工具把几条线并到一个库里：
  A. ITAD（isthereanydeal.com）  —— PC 侧一次 60 款在打折，自带 historyLow（历史最低价）、
     expiry（到期时间）、storeLow、78 家商店名。这是「数量」和「真史低」的来源。
  B. Steam featuredcategories    —— 热门榜（heat 的来源之一）。本机到 Steam 时通时不通，要重试。
  C. 其乐 keylol                  —— 玩家整理的当天史低（「129 款游戏折扣」这类），PS/主机侧也在这。
  D. CreatorHub 本地库            —— 站长已装的开源采集器，抓了三个 UP 的抖音内容。
     注意：只有「笼中雀sama」那条把价格写在了文案里（1103 字结构化文本）；
     另两条（PS5 港币推荐、Switch 史低）价格只存在于视频画面里，需要 OCR，本工具先标记待处理。

用法：
    python _verify/deal_hub.py                 # 只采不写，输出到 _verify/_deals/hub.json + 预览
    python _verify/deal_hub.py --write         # 写进 data/deals.json + data/week-deals.json（写前备份）
    python _verify/deal_hub.py --only itad     # 只跑某一路
    python _verify/deal_hub.py --itad-key XXX  # 用 ITAD 官方 key（推荐，robots 允许，但 key 是官方正路）

红线（跟老采集器一致）：
  - 默认不写盘；--write 才写，写前备份到 _deals/backup-*。
  - 某一路挂了不清空已有数据，沿用上轮并记日志。
  - 四条线全空则整轮不写。
  - 不手改 data/deals.json —— 一切经此工具。
"""
import sys
import io
import os
import re
import json
import time
import sqlite3
import datetime
import argparse
import collections

from deal_links import select_healthy_week_rows

try:
    import urllib.request
    import urllib.error
except Exception:
    pass


# 打印不该有能力弄崩采集（2026-11-13 踩过 'gbk' codec can't encode '\xa5'）
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass


# ---------------------------------------------------------------- 路径

def _proj_root(p):
    """向上找项目根：优先看 tools/build.js + data/config.json，兼容仓库目录改名。"""
    cur = os.path.abspath(p)
    while True:
        if (os.path.isfile(os.path.join(cur, "tools", "build.js"))
                and os.path.isfile(os.path.join(cur, "data", "config.json"))):
            return cur
        if os.path.basename(cur) == "网站项目":
            return cur
        parent = os.path.dirname(cur)
        if parent == cur:
            return os.path.dirname(os.path.abspath(p))
        cur = parent


HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = _proj_root(HERE)
ROOT = os.path.dirname(PROJ)
OUT_DIR = os.path.join(HERE, "_deals")
STAGE = os.path.join(OUT_DIR, "hub.json")
DATA_DIR = os.path.join(PROJ, "data")
DATA_DEALS = os.path.join(DATA_DIR, "deals.json")
DATA_WEEK = os.path.join(DATA_DIR, "week-deals.json")
COVERS_DIR = os.path.join(DATA_DIR, "deal-covers")
COVER_DAYS = 90          # 封面本地留档 90 天（站长 2026-11-13 确认）；线上只发当周用的几张
COVER_MAX = 12           # free 最多 12 条；hero 按截止时间重排，不能只下原顺序前 6 条

# ---- 2026-11-15 方案 C：PC-only 采集 + ITAD KEY + 商店白名单 ----------------
# 站长拍板：只采主流 PC 商店，主机 / 任天堂三条线不再跑。
# key 只从命令行 / 环境变量 / _verify/_deals/itad.key 读，绝不写进 data/、
# 模板或 dist（dist 是公开产物）。文件由站长自己放，仓库里只留 .example。
KEY_FILE = os.path.join(OUT_DIR, "itad.key")
STORE_FILE = os.path.join(OUT_DIR, "pc-stores.json")
PC_SECTIONS = ("free", "steam", "third")
LEGACY_SECTIONS = ("eshop", "cartridge", "ps", "xbox")
# ITAD 实测返回的店名是 "Epic Game Store"（单数）/ "Humble Store"，
# 跟通行叫法差一个词，第一次实测被挡掉了 4 条，这里把别名一起收进来。
# "GamesPlanet US" 这类带地区后缀的靠 store_allowed() 的包含匹配解决。
DEFAULT_STORES = [
    "Steam", "Epic Games Store", "Epic Game Store", "GOG",
    "Humble Bundle", "Humble Store", "Fanatical",
    "GreenManGaming", "Microsoft Store", "GamesPlanet", "GamersGate",
    "GameBillet",
]

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
DELAY = 1.2
TIMEOUT = 30
WEEK_LIMIT = 8


def log(*a):
    print(*a, flush=True)


def load_itad_key(cli=""):
    """KEY 只在本地：命令行 > 环境变量 > _verify/_deals/itad.key。

    绝不打印 key 本身，也绝不把它写进 data/ 或 dist。
    """
    k = (cli or "").strip()
    if not k:
        k = (os.environ.get("ITAD_API_KEY") or os.environ.get("ITAD_KEY") or "").strip()
    if not k and os.path.isfile(KEY_FILE):
        try:
            with open(KEY_FILE, encoding="utf-8") as f:
                k = f.read().strip()
        except Exception as e:
            log("  ! ITAD key 文件读不了（%s），这轮走无 key 退化路径" % e)
            k = ""
    return k


def load_pc_stores():
    """主流 PC 商店白名单。mode=all 表示不筛选，收 ITAD 里全部非 Steam 店。"""
    if not os.path.isfile(STORE_FILE):
        return {"mode": "whitelist", "stores": list(DEFAULT_STORES)}
    try:
        with open(STORE_FILE, encoding="utf-8") as f:
            cfg = json.load(f)
        mode = str(cfg.get("mode") or "whitelist").strip().lower()
        stores = [str(x).strip() for x in (cfg.get("stores") or []) if str(x).strip()]
        if mode not in ("whitelist", "all"):
            mode = "whitelist"
        return {"mode": mode, "stores": stores or list(DEFAULT_STORES)}
    except Exception as e:
        log("  ! 商店白名单读不了（%s），退回内置默认名单" % e)
        return {"mode": "whitelist", "stores": list(DEFAULT_STORES)}


def store_allowed(name, cfg):
    """ITAD 商店名跟白名单对一下（去掉空格/连字符/大小写差异）。"""
    if (cfg or {}).get("mode") == "all":
        return True
    n = re.sub(r"[^a-z0-9]", "", (name or "").lower())
    for s in (cfg or {}).get("stores") or []:
        t = re.sub(r"[^a-z0-9]", "", s.lower())
        if t and (t in n or (n and n in t)):
            return True
    return False


# ---------------------------------------------------------------- 抓取

def http_get(url, tries=3, as_json=False):
    """带重试的 GET。返回 (bytes, status) 或 (None, err)。

    本机到 Steam / GitHub 这类站时通时不通，一次失败不代表站挂（2026-11-13 实测教训）。
    """
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA,
                "Accept": "application/json, text/html, */*",
                "Accept-Language": "zh-CN,zh;q=0.9",
            })
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                return r.read(), r.status
        except urllib.error.HTTPError as e:
            last = "HTTP %s" % e.code
            # 4xx 不重试（除了 429 限流）
            if e.code not in (429,) and 400 <= e.code < 500:
                return None, last
        except Exception as e:
            last = "%s: %s" % (type(e).__name__, e)
        time.sleep(DELAY * (i + 1))
    return None, last


def http_post_json(url, payload, tries=3):
    """带重试的 POST（body 是 JSON 数组/对象）。返回约定同 http_get。

    2026-11-13 新增：ITAD 的 /games/prices/v2、/games/overview/v2 都是
    「POST body = uuid 数组」的批量接口，GET 会直接 405。
    """
    data = json.dumps(payload).encode("utf-8")
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={
                "User-Agent": UA,
                "Content-Type": "application/json",
                "Accept": "application/json",
            }, method="POST")
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                return r.read(), r.status
        except urllib.error.HTTPError as e:
            last = "HTTP %s" % e.code
            if e.code not in (429,) and 400 <= e.code < 500:
                return None, last
        except Exception as e:
            last = "%s: %s" % (type(e).__name__, e)
        time.sleep(DELAY * (i + 1))
    return None, last


# ---------------------------------------------------------------- A. ITAD

def _balance_json(s, start):
    """从 start 起取一个括号配平的 JSON 对象/数组文本。"""
    depth = 0
    instr = False
    esc = False
    for i in range(start, len(s)):
        ch = s[i]
        if esc:
            esc = False
            continue
        if ch == "\\":
            esc = True
            continue
        if ch == '"':
            instr = not instr
            continue
        if instr:
            continue
        if ch in "[{":
            depth += 1
        elif ch in "]}":
            depth -= 1
            if depth == 0:
                return s[start:i + 1]
    return None


def collect_itad_popular(apikey):
    """ITAD 官方「Most Popular」热度榜（2026-11-13 新接）。

    GET /stats/most-popular/v1?key=..&offset=0&limit=500
    文档原文：Popularity for each game is computed as Waitlisted count + Collected count.
    实测：不带 limit 只回 20 条、position 从 21 起 —— 必须显式带 limit=500（上限即 500）。
    返回 {uuid: (position, count)}，给 collect_itad 按 uuid 注入热度。
    """
    url = ("https://api.isthereanydeal.com/stats/most-popular/v1"
           "?key=%s&offset=0&limit=500" % apikey)
    raw, st = http_get(url)
    if not raw:
        log("  ITAD 热度榜取不到（%s），本轮热度全 0" % st)
        return {}
    try:
        j = json.loads(raw.decode("utf-8", "replace"))
    except Exception as e:
        log("  ITAD 热度榜解析失败：%s" % e)
        return {}
    pop = {}
    for it in j:
        gid = it.get("id")
        if gid:
            pop[gid] = (int(it.get("position") or 0), int(it.get("count") or 0),
                        (it.get("title") or "").strip())
    log("  ITAD 热度榜：拉到 %d 名（第 1 名 %s）"
        % (len(pop), (j[0].get("title") or "?") if j else "?"))
    return pop


def collect_itad(apikey=None):
    """ITAD：PC 侧打折 + 历史最低价 + 到期时间 + 商店名。

    两条路：
      1) 有 key -> 官方 API deals/v2（最干净，robots 允许、限速明确）
      2) 无 key -> 抓首页内嵌的 JSON（var g= / var page=），一次性拿 60 条
         这条路依赖它的页面结构，改版就要修；所以能申请 key 就申请 key。
    """
    rows = []
    shops = {}
    hot_ids = []
    err = ""

    if apikey:
        # 官方 API。2026-11-13 用真实 key 实测后定下的抓法（第三版）：
        #
        # 第一版：deals/v2 五页 sort=-cut。结果 24 条全是 -95% 小众游戏，
        #         Cyberpunk 这类热门（就算只 -20%）根本不在返回里 —— 榜前 50 名 0 款在打折。
        # 第二版：-cut 3 页 + trending 2 页混合。打折池 599 款 ∩ 热度榜 500 = 只有 4 款
        #         （_t4.py 实测），热度还是没进节。
        # 第三版（本版）：**反着来 —— 热度榜当主表，prices/v3 批量反查当前价**。
        #         实测热度榜 500 名里正在打折的 = 281 款（_t7.py）：
        #         #6 RDR2 -75%、#7 No Man's Sky -67%、#14 Borderlands 2 -90% 平史低、
        #         #18 Skyrim SE -82%、#21 RimWorld -27%、#28 DOOM -82%、#36 Disco Elysium -80%…
        #         这才是站长要的「有热度、有轻重缓急」的池子。
        #
        # 接口要点（全部实测）：
        #  · /games/prices/v2 和 /games/overview/v2 都是「POST body = uuid 数组」，
        #    GET 405；一次最多 100 个，500 名分 5 批。
        #  · prices/v3 返回 {id, historyLow{all,y1,m3}, deals:[{shop,price,regular,
        #    cut,flag,expiry,url,...}]}，没有 title —— title 从热度榜补。
        #  · historyLow.all 就是全站史低价；isLow 直接 price<=all 判，不靠 flag。
        #  · 一个游戏可能同时挂多家店：取 cut 最大、再比价格的那条（deep first）。
        popular = collect_itad_popular(apikey)
        if not popular:
            return [], {}, {}, "ITAD 热度榜取不到，key 模式没法继续"
        uuids = list(popular.keys())

        # --- prices/v3 批量反查（100 个/批） ---
        priced = {}
        batches = 0
        for bi in range(0, len(uuids), 100):
            chunk = uuids[bi:bi + 100]
            raw, st = http_post_json(
                "https://api.isthereanydeal.com/games/prices/v3?key=%s&country=CN"
                % apikey, chunk)
            if not raw:
                log("  ITAD prices/v3 第 %d 批取不到（%s），跳过这批"
                    % (bi // 100 + 1, st))
                continue
            try:
                for row in json.loads(raw.decode("utf-8", "replace")):
                    if row.get("id"):
                        priced[row["id"]] = row
            except Exception as e:
                log("  ITAD prices/v3 第 %d 批解析失败：%s" % (bi // 100 + 1, e))
            batches += 1
            time.sleep(DELAY)
        log("  ITAD prices/v3：%d 批 → %d 款有报价" % (batches, len(priced)))

        # --- 逐款选最优 deal ---
        n_sale = 0
        for gid, row in priced.items():
            rank, count, title = popular[gid]
            deals = row.get("deals") or []
            best = None
            for dl in deals:
                cut = dl.get("cut") or 0
                if cut <= 0:
                    continue
                pn = new_money(dl.get("price"))
                if pn is None:
                    continue
                # 主排序：折扣大者优先；同折扣取现价低的
                if best is None or cut > best["_cut"] or (cut == best["_cut"] and pn < best["_pn"]):
                    best = dict(_cut=cut, _pn=pn, dl=dl)
            if not best:
                continue                     # 热门但当前没打折：不入池（后面统计里能看到）
            n_sale += 1
            dl = best["dl"]
            shop = dl.get("shop") or {}
            hl = row.get("historyLow") or {}
            hist = new_money(hl.get("all") if isinstance(hl, dict) else hl)
            rows.append(_itad_row(
                title=title,
                cut=best["_cut"],
                price=best["_pn"],
                orig=new_money(dl.get("regular")),
                hist=hist,
                expiry=dl.get("expiry"),
                url=deal_link(dl.get("url")),
                shop_name=shop.get("name") if isinstance(shop, dict) else None,
                currency=(dl.get("price") or {}).get("currency")
                if isinstance(dl.get("price"), dict) else None,
                flag=dl.get("flag"),
                pop_rank=rank,
                pop_count=count,
                gid=gid,
            ))
        log("  ITAD 热度榜 500 名 → 正在打折 %d 款入池（其余 %d 款没打折）"
            % (n_sale, len(uuids) - n_sale))
        # 注：prices/v3 不带 assets（封面），banner 只能从 deals/v2 拿 ——
        # 但 deals/v2 是全量打折池、不是热度榜，这里不强求；
        # free 节（限免兜底线，下面）的每条都带 assets.banner300。

        # 注：prices/v3 不带 assets（封面），banner 只能从 deals/v2 拿。
        # 所以这页 deals/v2 无论 free 池空不空都要跑：
        #   1) cut>=100 的新限免按原逻辑补进池子（去重）；
        #   2) 榜内已有限免（如 Knightica 热度98 自带 ¥0）按 game id 把
        #      banner300 对填进那条的 cover —— hero 卡要图。
        seen_gid = {r["_gid"] for r in rows if r.get("_gid")}
        raw, st = http_get("https://api.isthereanydeal.com/deals/v2"
                           "?key=%s&country=CN&offset=0&limit=120&sort=-cut" % apikey)
        if raw:
            try:
                j = json.loads(raw.decode("utf-8", "replace"))
                added = 0
                filled = 0
                for it in (j.get("list") or []):
                    deal = it.get("deal") or {}
                    iid = it.get("id")
                    banner = ((it.get("assets") or {}).get("banner300") or "")
                    cut_v = deal.get("cut") or 0
                    if iid and cut_v >= 100 and iid not in seen_gid:
                        # 新限免，补进池子
                        seen_gid.add(iid)
                        pop = popular.get(iid)
                        rows.append(_itad_row(
                            title=it.get("title"),
                            cut=deal.get("cut"),
                            price=new_money(deal.get("price")),
                            orig=new_money(deal.get("regular")),
                            hist=new_money(deal.get("historyLow")),
                            expiry=deal.get("expiry"),
                            url=deal.get("url"),
                            shop_name=(deal.get("shop") or {}).get("name")
                            if isinstance(deal.get("shop"), dict) else None,
                            currency=(deal.get("price") or {}).get("currency")
                            if isinstance(deal.get("price"), dict) else None,
                            flag=deal.get("flag"),
                            pop_rank=pop[0] if pop else None,
                            pop_count=pop[1] if pop else None,
                            gid=iid,
                            banner=banner,
                        ))
                        added += 1
                    elif iid and iid in seen_gid and banner:
                        # 榜内已有的（热门榜线的 0 元），把封面补上
                        n = 0
                        for r in rows:
                            if r.get("_gid") == iid and not r.get("cover"):
                                r["cover"] = banner
                                n += 1
                        filled += n
                log("  ITAD 限免兜底：deals/v2 第一页补进 %d 款 100%% off，对号补封面 %d 条"
                    % (added, filled))
            except Exception as e:
                log("  ITAD 限免兜底解析失败：%s" % e)
        else:
            log("  ITAD 限免兜底取不到（%s），限免线可能为空" % st)
    else:
        raw, st = http_get("https://isthereanydeal.com/")
        if not raw:
            return [], {}, [], "ITAD 首页取不到：%s" % st
        text = raw.decode("utf-8", "replace")

        # 商店 id -> 名字
        i = text.find("var g = ")
        if i >= 0:
            blk = _balance_json(text, text.find("{", i))
            if blk:
                try:
                    g = json.loads(blk)
                    for sid, s in (g.get("shops") or {}).items():
                        if isinstance(s, list) and s:
                            shops[str(sid)] = s[0]
                except Exception:
                    pass

        # 主体数据
        i = text.find("var page = ")
        if i < 0:
            return [], shops, [], "ITAD 页面结构变了：找不到 var page="
        blk = _balance_json(text, text.find("[", i))
        if not blk:
            return [], shops, [], "ITAD 页面结构变了：page 配平失败"
        try:
            page = json.loads(blk)
        except Exception as e:
            return [], shops, [], "ITAD page 解析失败：%s" % e

        body = None
        for el in page:
            if isinstance(el, dict) and "games" in el:
                body = el
                break
        if not body:
            return [], shops, [], "ITAD page 里没有 games 段"

        games = body.get("games") or {}
        deals = body.get("deals") or {}
        hot_ids = body.get("hot") or []

        for gid, g in games.items():
            title = (g or {}).get("title")
            # 封面就在同一个 JSON 里：games[gid].assets.banner300（带 ?t= 签名，
            # 裸拼必 403）。hero 卡要图，无 key 模式也从这里拿（2026-11-13 改版 v5）。
            banner = ((g or {}).get("assets") or {}).get("banner300") or ""
            lst = deals.get(gid) or []
            best = None
            for dl in lst:
                if not isinstance(dl, dict):
                    continue
                pn = new_money(dl.get("priceNew"))
                po = new_money(dl.get("priceOld"))
                if pn is None or po is None or po <= 0:
                    continue
                if (dl.get("cut") or 0) <= 0:
                    continue
                # 一个游戏可能挂了多个商店：取现价最低的那条
                if best is None or pn < best["_pn"]:
                    best = dict(_pn=pn, deal=dl)
            if not best:
                continue
            dl = best["deal"]
            sid = str(dl.get("shop"))
            rows.append(_itad_row(
                title=title,
                cut=dl.get("cut"),
                price=best["_pn"],
                orig=new_money(dl.get("priceOld")),
                hist=new_money(dl.get("historyLow")),
                expiry=dl.get("expiry"),
                url=deal_link(dl.get("url")),
                shop_name=shops.get(sid),
                currency="CNY",
                gid=gid,
                flag=dl.get("flag"),
                banner=banner,
            ))
        log("  ITAD 首页：%d 款在打折，商店表 %d 家，热门榜 %d 条"
            % (len(rows), len(shops), len(hot_ids)))

    # --- 封面补齐（两条路共用，2026-11-13 改版 v5）---
    # prices/v3（key 模式）和首页内嵌 JSON（无 key 模式）都不带 assets.banner300，
    # 只有 deals/v2 带，而且必须用带 ?t= 签名的完整 URL（裸拼必 403，实测）。
    # 所以这里统一补一页 deals/v2 sort=-cut：
    #   1) cut>=100 的新限免按原逻辑补进池子（去重）；
    #   2) 池内已有的行按 game id 把 banner300 对填进 cover（只填空的）——
    #      Knightica 这类热度榜里自带的 0 元，hero 卡要图。
    # key 是可选的：没 key 就跳过（cover 全空 → build 字母色块回退，页面不开天窗）。
    if apikey and rows:
        seen_gid = {r["_gid"] for r in rows if r.get("_gid")}
        raw, st = http_get("https://api.isthereanydeal.com/deals/v2"
                           "?key=%s&country=CN&offset=0&limit=120&sort=-cut" % apikey)
        if raw:
            try:
                j = json.loads(raw.decode("utf-8", "replace"))
                added = 0
                filled = 0
                for it in (j.get("list") or []):
                    deal = it.get("deal") or {}
                    iid = it.get("id")
                    banner = ((it.get("assets") or {}).get("banner300") or "")
                    cut_v = deal.get("cut") or 0
                    if iid and cut_v >= 100 and iid not in seen_gid:
                        # 新限免，补进池子
                        seen_gid.add(iid)
                        pop = popular.get(iid) if apikey else None
                        rows.append(_itad_row(
                            title=it.get("title"),
                            cut=deal.get("cut"),
                            price=new_money(deal.get("price")),
                            orig=new_money(deal.get("regular")),
                            hist=new_money(deal.get("historyLow")),
                            expiry=deal.get("expiry"),
                            url=deal.get("url"),
                            shop_name=(deal.get("shop") or {}).get("name")
                            if isinstance(deal.get("shop"), dict) else None,
                            currency=(deal.get("price") or {}).get("currency")
                            if isinstance(deal.get("price"), dict) else None,
                            flag=deal.get("flag"),
                            pop_rank=pop[0] if pop else None,
                            pop_count=pop[1] if pop else None,
                            gid=iid,
                            banner=banner,
                        ))
                        added += 1
                    elif iid and iid in seen_gid and banner:
                        # 榜内已有的，把封面补上
                        for r in rows:
                            if r.get("_gid") == iid and not r.get("cover"):
                                r["cover"] = banner
                                filled += 1
                log("  ITAD 封面/限免补齐：deals/v2 补进 %d 款 100%% off，对号补封面 %d 条"
                    % (added, filled))
            except Exception as e:
                log("  ITAD 封面/限免补齐解析失败：%s" % e)
        else:
            log("  ITAD 封面/限免补齐取不到（%s），封面走字母色块" % st)

    # 热度：ITAD「hot」是一个 60 条的**有序榜单**，不是集合。
    # 第一版把上榜的全给 60 分，60 款全是 60 —— 等于没有轻重缓急，
    # 而站长要的正是「有热度、有轻重缓急」。所以按名次衰减。
    hot_rank = {}
    if hot_ids:
        for rank, gid in enumerate(hot_ids):
            g = games.get(gid) or {}
            t = (g.get("title") or "").strip()
            if t:
                hot_rank[t] = rank
        log("  ITAD 热门榜：%d 个名字（按名次给热度）" % len(hot_rank))
    for r in rows:
        rank = hot_rank.get(r["name"])
        if rank is not None:
            # 榜首位 100 分，榜尾约 10 分；不线性归零，否则尾部等于没热度
            r["heat"] = max(10, int(round(100 - rank * (90.0 / max(1, len(hot_rank) - 1)))))
            r["heatFrom"] = "ITAD 热门榜第 %d" % (rank + 1)

    return rows, shops, hot_rank, err


def new_money(v):
    """把 ITAD 两种价格形状统一成「元」。

    两种来源的单位**不一样**，别混：
      · 首页内嵌 JSON：priceNew 是 [分, "CNY"]，例如 [1771, "CNY"] = ¥17.71
      · 官方 API：是 {"amount": 6.93, "amountInt": 693, "currency": "CNY"}，
        **amount 已经是元**（6.93 就是 ¥6.93），amountInt 才是分。

    2026-11-13 实测踩过：第一版对 dict 也除 100，官方 API 一接就把 ¥6.93 写成 ¥0.07。
    所以这里按「有 amountInt 就用 amountInt/100，否则 amount 直接当元」处理。
    """
    if v is None:
        return None
    if isinstance(v, (list, tuple)) and v:
        try:
            return float(v[0]) / 100.0
        except Exception:
            return None
    if isinstance(v, dict):
        ai = v.get("amountInt")
        if ai is not None:
            try:
                return float(ai) / 100.0
            except Exception:
                pass
        a = v.get("amount")
        try:
            return float(a) if a is not None else None
        except Exception:
            return None
    try:
        return float(v)
    except Exception:
        return None


ISO_RE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})")


def deal_link(u):
    """ITAD 的 itad.link 是跳转链。留原样（它自己就是官方的比价跳转，
    换成商店直链要额外解析，容易指错，违背 URL 铁律）。"""
    return u or ""


def _itad_row(title, cut, price, orig, hist, expiry, url, shop_name, currency="CNY", gid=None,
              flag=None, pop_rank=None, pop_count=None, banner=None):
    off = "-%d%%" % int(cut) if cut else "—"
    # flag 的含义（2026-11-13 用 360 条实测反推，不是猜的）：
    #   N = 新史低      —— 7/7 条满足 price<=historyLow
    #   H = 平了史低    —— 115 条里 109 条满足（其余 6 条差几分钱，是它自己四舍五入的口径差）
    #   S = 只在这家店是史低，没到全站史低 —— 142 条里 0 条满足
    #   空 = 普通折扣   —— 95 条里 0 条满足
    # 所以「史低」认 N 和 H，不认 S —— 把 S 标成史低就是虚报。
    # 2026-11-26：页面要显示真实历史最低价，判定也必须和金额口径一致。
    # H/N 是 API 标记；实测存在现价高于 historyLow.all 仍带 H 的条目，
    # 可能来自舍入或不同历史区间。有金额时一律以 price <= hist 为准，
    # 差额由页面如实显示成「距史低 ¥X」；只有缺历史金额时才退回 N/H 标记。
    if price is not None and hist is not None:
        is_low = price <= hist + 0.001
    else:
        is_low = (flag or "").upper() in ("H", "N")
    # 热度（2026-11-13 新接 /stats/most-popular/v1）：
    #   count = 愿望单 + 收藏（文档原文）。全榜 28674~100435，
    #   直接 count/1000 归一到 0-100（封顶 100）—— #1 83 分、#2 81、#3 73，
    #   榜外 0 分。比按名次衰减诚实：名次相近但 count 差很多的情况是真实存在的。
    heat, heat_from = 0, ""
    if pop_rank:
        heat = int(round(min(100.0, (pop_count or 0) / 1000.0)))
        heat_from = "ITAD 热度榜第 %d" % pop_rank
    return {
        "name": (title or "").strip(),
        "orig": fmt_price(orig, currency),
        "price": fmt_price(price, currency),
        "off": off,
        "until": fmt_expiry(expiry),
        "low": "是" if is_low else "—",       # 兼容老字段：0 元或真史低
        "histLow": fmt_price(hist, currency),
        "isLow": bool(is_low),
        "url": url,
        "src": shop_name or "ITAD",
        "heat": heat,
        "heatFrom": heat_from,
        # 封面：deals/v2 自带的 assets.banner300 完整 URL（带 ?t= 签名）。
        # 2026-11-13 实测：裸拼 assets.isthereanydeal.com/<uuid>/banner300.jpg 是 403
        # （AccessDenied 111B XML），必须用 API 返回的带签名完整 URL 下载。
        # 文件名用 itad.link 里的 deal uuid（build.js dealHeroHtml 按 r.url 的
        # uuid 找图，两边必须同一个 id）。
        "cover": (banner or "").strip(),
        "_cut": int(cut or 0),
        "_price": price,
        "_hist": hist,
        "_gid": gid,
    }


def fmt_price(v, currency="CNY"):
    if v is None:
        return ""
    sym = "¥" if (currency or "CNY").upper() == "CNY" else ""
    return "%s%.2f" % (sym, v)


def fmt_expiry(ts):
    """到期时间 -> 本地 MM-DD HH:MM（build.js 的 dealDeadline 只认这个格式）。

    两种输入都要认，别只认一种：
      · 首页内嵌 JSON：expiry 是 Unix 秒
      · 官方 API：expiry 是带时区的 ISO 字符串，如 "2026-11-14T18:00:00+01:00"

    2026-11-13 实测踩过：第一版只 int() 一下，接上官方 API 后 120 条全落成「见商店页」，
    等于把刚刚补好的截止时间又丢掉一遍。
    """
    if ts is None:
        return "见商店页"
    # ISO 字符串：按它自带的时区解析，再转成本地时间
    if isinstance(ts, str):
        s = ts.strip()
        if not s:
            return "见商店页"
        try:
            dt = datetime.datetime.fromisoformat(s.replace("Z", "+00:00"))
            if dt.tzinfo is not None:
                dt = dt.astimezone()
            return dt.strftime("%m-%d %H:%M")
        except Exception:
            pass
        # 有些字段给的是纯日期
        m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", s)
        if m:
            return "%s-%s 23:59" % (m.group(2), m.group(3))
        return "见商店页"
    try:
        n = int(ts)
    except Exception:
        return "见商店页"
    if n <= 0:
        return "见商店页"
    return datetime.datetime.fromtimestamp(n).strftime("%m-%d %H:%M")


def until_passed(until, now=None):
    """until 写死了「MM-DD HH:MM」时，判断它是否已经过去。

    2026-11-13 实测踩到：ITAD prices/v3 会给 SHOGUN 2 一条 expiry=08-28 的
    过期报价，卡带节也有 UP 早前挂的 11-11/11-12 旧价。build.js 的 dealKept
    本来会在渲染前剔掉，但暂存里留着脏数据会误导对比报告（过期条目出现在
    「新进」名单里）和将来任何直接读暂存的脚本 —— 所以在采集器源头也剔一遍。

    口径与 tools/build.js 的 dealDeadline/dealKept **完全一致**：
      · 只判「MM-DD HH:MM」这种写死截止时间的；「见商店页」/空 不判；
      · 跨年兜底：现在在 11 月以后、条目月份 <= 2 → 算下一年（11-13 拍板的规则）。
    返回 True=已过期  False=未过期  None=无法判断（不动它）。
    """
    t = now or datetime.datetime.now()
    m = re.match(r"^(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})$", str(until or "").strip())
    if not m:
        return None
    mo, dy = int(m.group(1)), int(m.group(2))
    y = t.year
    if t.month >= 11 and mo <= 2:
        y += 1
    try:
        dl = datetime.datetime(y, mo, dy, int(m.group(3)), int(m.group(4)))
    except ValueError:
        return None
    return dl < t


# ---------------------------------------------------------------- B. Steam 热度

def collect_steam_featured():
    """Steam 官方 featuredcategories：拿「热门/特惠推荐位」当热度信号。

    注意：本机到 store.steampowered.com 时通时不通（2026-11-13 实测连 3 次全超时），
    所以这一路允许失败，失败就用 ITAD 的 hot 榜顶上，不影响其它线。
    """
    raw, st = http_get("https://store.steampowered.com/api/featuredcategories?cc=cn&l=schinese",
                       tries=3)
    if not raw:
        return {}, {}, "Steam featuredcategories 取不到：%s" % st
    try:
        j = json.loads(raw.decode("utf-8", "replace"))
    except Exception as e:
        return {}, {}, "Steam 解析失败：%s" % e

    heat = {}
    meta = {}
    for key in ("specials", "top_sellers", "new_releases", "coming_soon"):
        sec = j.get(key) or {}
        items = sec.get("items") or []
        for rank, it in enumerate(items):
            appid = it.get("id")
            if not appid:
                continue
            name = it.get("name") or ""
            # 榜单越靠前热度越高，统一压到 0-100
            h = max(10, 100 - rank * 5)
            if name:
                heat[name] = max(heat.get(name, 0), h)
            meta[str(appid)] = {"name": name, "discount": it.get("discount_percent") or 0}
    log("  Steam 推荐位：%d 个名字拿到热度，%d 个 appid" % (len(heat), len(meta)))
    return heat, meta, ""


# ---------------------------------------------------------------- C. 其乐 keylol

KEYLOL_RSS = "https://keylol.com/forum.php?mod=rss"
# 只认标题里明显是「折扣/史低/免费」的帖子，其它是闲聊（实测 RSS 里 20 条只有 2-3 条是折扣）
DEAL_TITLE = re.compile(r"(史低|折扣|优惠|特惠|限免|免费|好价|促销|(\d{2,4})\s*款)", re.I)
# 形如「￥7.66（-95%）」「-90% ¥10.8」「129款游戏折扣」
PRICE_HINT = re.compile(r"[¥￥]\s*\d+(?:\.\d+)?|-\s*\d{1,3}\s*%|(\d{2,4})\s*款")


# 2026-11-13（站长拍板中文名 A2）：tid → 官方中文名对照表。
# 站长只定了 Overcooked 一款（《胡闹厨房 全都好吃》），クマリオ 查不到官方名
# 不自编保留日文，其余同名同款。表单独放 data/nin-names.json，
# 「不手改 deals.json」的规矩不破（名字来自对照表，价格全来自官方接口）。
NIN_NAMES_FILE = os.path.join(os.path.dirname(HERE), "data", "nin-names.json")

# 2026-11-15（站长拍板「放宽到可核查通行译名」）：PC 三节英文名 → 中文名对照表。
# 键 = data/deals.json 里的英文名原样（含 ®），值 = 可核查的简体中文译名。
# 查不到的不收、保留英文（红线「采不到别编」）；明细与来源见
# 网站版本/通行译名候选名单-20261115.md。改名写 origName=英文、name=中文，
# 机制与日服线一致（build.js 主显 r.name、悬停取 r.origName）。
PC_NAMES_FILE = os.path.join(os.path.dirname(HERE), "data", "pc-names.json")


def _load_name_map(path):
    try:
        with io.open(path, "r", encoding="utf-8") as f:
            m = json.load(f)
        if not isinstance(m, dict):
            return {}
        return {str(k): str(v) for k, v in m.items()
                if k != "_comment" and str(v)}
    except Exception:
        return {}


def load_nin_names():
    return _load_name_map(NIN_NAMES_FILE)


def load_pc_names():
    return _load_name_map(PC_NAMES_FILE)


# ── Steam 官方中文名自动补译（2026-11-22）─────────────────────────────
# 站长反馈「采回来的英文游戏还是很多没翻译」。原来只靠 data/pc-names.json
# 这张手工维护的表（42 条），新上架的游戏永远进不来。
#
# 这里补一条自动通道：拿英文名查 Steam 官方搜索接口，命中后拉两次
# appdetails（l=english / l=schinese），**英文名必须归一化后逐字相同**才认，
# 中文名必须含汉字且和英文名不同才收。认下来的写回 pc-names.json 固化，
# 下次直接命中、不再联网。
#
# 红线没动：查不到就保留英文，不硬翻、不自编。官方自己就没中文名的
# （战神：诸神黄昏、蜘蛛侠2、宣誓、Hi-Fi RUSH…）依旧是英文，
# 那部分只能人工按通行译名补，见 网站版本/通行译名候选名单-20261115.md。
#
# 错配保护（实测踩到的坑，全靠英文名比对挡掉）：
#   Outlast              → 搜到 The Outlast Trials
#   Red Dead Redemption  → 搜到 Red Dead Redemption 2
#   Grounded             → 搜到 Grounded 2
#   CRIMSON DESERT       → 搜到 Crimson Desert Enhanced

STEAM_SEARCH = "https://store.steampowered.com/api/storesearch/?term=%s&l=english&cc=CN"
STEAM_APP = "https://store.steampowered.com/api/appdetails?appids=%s&l=%s&cc=CN"
RE_CJK = re.compile(u"[\u4e00-\u9fff]")


def _norm_name(s):
    """归一化游戏名用于比对：去商标符号、标点折空格、压空白、转小写。"""
    s = (s or "").lower()
    s = re.sub(u"[\u2122\u00ae\u00a9'\u2019]", "", s)
    s = re.sub(u"[^a-z0-9\u4e00-\u9fff]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _has_cjk(s):
    return bool(RE_CJK.search(s or ""))


def _steam_json(url):
    body, err = http_get(url, tries=3, as_json=False)
    if body is None:
        raise RuntimeError(err or "请求失败")
    return json.loads(body.decode("utf-8", "replace"))


def lookup_steam_zh(name):
    """查一个英文名在 Steam 上的官方简体中文名。

    返回 (中文名, 说明)。查不到或不可靠时中文名为空串。
    """
    en_in = (name or "").strip()
    if not en_in:
        return "", "空名字"
    if _has_cjk(en_in):
        return "", "已经是中文"
    try:
        j = _steam_json(STEAM_SEARCH % urllib.parse.quote(en_in))
    except Exception as e:
        return "", "搜索失败 %s" % type(e).__name__
    items = (j or {}).get("items") or []
    if not items:
        return "", "Steam 搜不到"
    # 优先取归一化后完全相同的条目，其次才退回第一条（后面还有英文名复核兜底）
    hit = None
    for it in items:
        if _norm_name(it.get("name")) == _norm_name(en_in):
            hit = it
            break
    if hit is None:
        hit = items[0]
    aid = hit.get("id")
    if not aid:
        return "", "没拿到 appid"
    try:
        je = _steam_json(STEAM_APP % (aid, "english"))
        en = ((je.get(str(aid)) or {}).get("data") or {}).get("name", "").strip()
        if _norm_name(en) != _norm_name(en_in):
            return "", "英文名不符（Steam 上是「%s」）" % en[:40]
        time.sleep(0.25)
        jz = _steam_json(STEAM_APP % (aid, "schinese"))
        cn = ((jz.get(str(aid)) or {}).get("data") or {}).get("name", "").strip()
    except Exception as e:
        return "", "详情失败 %s" % type(e).__name__
    if not cn or not _has_cjk(cn):
        return "", "官方没有中文名"
    if _norm_name(cn) == _norm_name(en_in):
        return "", "官方没有中文名"
    return cn, "Steam 官方中文名（appid %s）" % aid


def auto_translate_steam(sections, limit=40, save=True):
    """把 PC 三节里查不到译名的英文名，用 Steam 官方中文名补上并固化。

    返回 (补到数, 明细列表)。已写进 pc-names.json 的不会重复联网。
    """
    name_map = load_pc_names()
    todo, seen = [], set()
    for k in PC_SECTIONS:
        for r in (sections.get(k) or []):
            if r.get("origName"):
                continue
            en = str(r.get("name") or "").strip()
            if not en or _has_cjk(en) or en in name_map or en in seen:
                continue
            seen.add(en)
            todo.append(en)
    if not todo:
        log("  · Steam 自动补译：没有需要补的英文名")
        return 0, []
    if len(todo) > limit:
        log("  · Steam 自动补译：待补 %d 条，这轮只查前 %d 条" % (len(todo), limit))
        todo = todo[:limit]
    else:
        log("  · Steam 自动补译：待补 %d 条" % len(todo))

    got, miss = {}, []
    for en in todo:
        cn, why = lookup_steam_zh(en)
        if cn:
            got[en] = cn
            log('    ✓ "%s" -> "%s"' % (en, cn))
        else:
            miss.append((en, why))
        time.sleep(0.3)
    for en, why in miss:
        log('    · "%s" 保留英文（%s）' % (en, why))

    if got and save:
        merged = dict(name_map)
        merged.update(got)
        try:
            with io.open(PC_NAMES_FILE, "w", encoding="utf-8", newline="\n") as f:
                f.write(json.dumps(merged, ensure_ascii=False, indent=2, sort_keys=True))
                f.write("\n")
            log("  · 写回 data/pc-names.json：%d -> %d 条" % (len(name_map), len(merged)))
        except Exception as e:
            log("  · ! 写 pc-names.json 失败：%s（本轮改名仍生效，只是下轮要重查）" % e)

    return len(got), ['"%s"->"%s"' % (k, v) for k, v in sorted(got.items())]


def apply_pc_names_to_sections(sections):
    """就地把 PC 三节（free/steam/third）的英文名换成中文名，英文存 origName。

    幂等：已有 origName 的行说明已经改过，跳过（避免把中文名当键再查一次）。
    返回 (改名数, 明细列表)。查不到映射的行原样保留英文。
    """
    name_map = load_pc_names()
    renamed, detail = 0, []
    for k in PC_SECTIONS:
        for r in (sections.get(k) or []):
            if r.get("origName"):
                continue  # 已经改过
            en = str(r.get("name") or "")
            zh = name_map.get(en)
            if zh and zh != en:
                r["origName"] = en
                r["name"] = zh
                renamed += 1
                detail.append('"%s"→"%s"' % (en, zh))
    return renamed, detail


def _apply_names_only():
    """纯改名模式：读现有 data/deals.json，就地把 PC 三节换中文名后写回，
    同步重建 week-deals.json 的 name（简表也显示中文）。不联网、不动价格。
    """
    log("=== 纯改名模式 --apply-names（不联网、不改价格）===")
    if not os.path.exists(DATA_DEALS):
        log("！找不到 %s，没做" % DATA_DEALS)
        sys.exit(1)
    with open(DATA_DEALS, encoding="utf-8") as f:
        payload = json.load(f)
    sections = payload.get("sections") or {}
    before = {k: [r.get("name") for r in (sections.get(k) or [])] for k in PC_SECTIONS}
    renamed, detail = apply_pc_names_to_sections(sections)
    log("PC 三节改名 %d 处：" % renamed)
    for d in detail:
        log("  " + d)
    for p in (DATA_DEALS, DATA_WEEK):
        b = backup(p)
        if b:
            log("  备份 -> %s" % b)
    payload["sections"] = sections
    with open(DATA_DEALS, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    # 重建本周简表：从 PC 三节取，name 用改后的中文名，逻辑与正式写盘一致
    week, seen = [], set()
    pool = (sections.get("free") or []) + (sections.get("steam") or []) + (sections.get("third") or [])
    def wk(r):
        return ((1 if r.get("low") == "是" else 0) * 1000 + (r.get("heat") or 0))
    for r in sorted(pool, key=wk, reverse=True):
        if r["name"] in seen:
            continue
        seen.add(r["name"])
        week.append({"name": r["name"],
                     "price": "%s %s" % (r.get("price", ""), r.get("off", "")),
                     "url": r.get("url", "")})
        if len(week) >= WEEK_LIMIT:
            break
    with open(DATA_WEEK, "w", encoding="utf-8") as f:
        json.dump({"updated": payload.get("updated", ""), "rows": week}, f,
                  ensure_ascii=False, indent=2)
    log("已写盘 data/deals.json / data/week-deals.json（本周简表 %d 条）" % len(week))
    log("（纯改名不改 updated，页面更新时间仍是上一轮采集时间）")
    sys.exit(0)


def collect_eshop():
    """日服 eShop 官方折扣——复用老采集器 `deal_collect.collect_nintendo()`。

    为什么复用而不是重写：那条线是 2026-11-13 刚按站长拍板改好的
    （接了 discount_price.end_datetime 真截止时间），重写一遍没有收益，
    还会分叉出两套要同时维护的解析逻辑。这里只负责把它的输出接进新库。
    """
    try:
        sys.path.insert(0, HERE)
        import deal_collect as dc
    except Exception as e:
        return [], "复用老采集器失败（导入）：%s" % e
    try:
        rows = dc.collect_nintendo() or []
    except Exception as e:
        return [], "日服 eShop 采集失败：%s" % e
    name_map = load_nin_names()
    out = []
    renamed = []
    for r in rows:
        r = dict(r)
        tid = str(r.get("tid") or "")
        zh = name_map.get(tid)
        if zh and zh != r.get("name"):
            renamed.append('"%s"→"%s"' % (r.get("name"), zh))
            r["origName"] = r.get("name")  # 日文原名存悬停/说明用，页面主显中文
            r["name"] = zh
        r.setdefault("heat", 0)
        r.setdefault("heatFrom", "")
        r.setdefault("isLow", False)
        r.setdefault("histLow", "")
        out.append(r)
    if renamed:
        log("  中文名映射：%s" % "、".join(renamed))
    log("  日服 eShop：%d 条（复用 deal_collect.collect_nintendo）" % len(out))
    return out, ""


def collect_keylol():
    """其乐社区：玩家整理的当天史低。

    为什么用它：站长明确说「JUMP 和小黑盒都有当天史低，玩家整理的」。
    小黑盒要签名（hkey/nonce/_time/sign，纯 SPA），JUMP 主站从本机连不上；
    其乐是少数「不用登录、有 RSS、帖子标题就带价格」的，先接这条。
    """
    raw, st = http_get(KEYLOL_RSS, tries=3)
    if not raw:
        return [], "其乐 RSS 取不到：%s" % st
    xml = raw.decode("utf-8", "replace")
    items = re.findall(r"<item>([\s\S]*?)</item>", xml)
    rows = []
    for it in items:
        t = re.search(r"<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?</title>", it)
        l = re.search(r"<link>(.*?)</link>", it)
        p = re.search(r"<pubDate>(.*?)</pubDate>", it)
        if not (t and l):
            continue
        title = re.sub(r"<!\[CDATA\[|\]\]>", "", t.group(1)).strip()
        link = l.group(1).strip()
        if not DEAL_TITLE.search(title):
            continue
        rows.append({
            "name": title,
            "orig": "",
            "price": "",
            "off": (", ".join(PRICE_HINT.findall(title)) if PRICE_HINT.search(title) else "—"),
            "until": "",
            "low": "—",
            "url": link,
            "src": "其乐社区",
            "_kind": "community",     # 标记：这是玩家帖，不是官方价
            "_pub": p.group(1).strip() if p else "",
        })
    log("  其乐 RSS：%d 条，其中折扣帖 %d 条" % (len(items), len(rows)))
    return rows, ""


# ---------------------------------------------------------------- D. CreatorHub 本地库

CREATORHUB_DB = os.path.join(
    os.environ.get("LOCALAPPDATA", ""), "CreatorHub", "user-data", "data", "creatorhub.db")

# 「🔹塞尔达传说时之笛｜🇯🇵268｜史低255」「▪️最终幻想7重生｜🇭🇰39（11.19）」
# 2026-11-13 实测真实文案后重写。第一版用了「整行首尾锚定 + 单一 price 组」的正则，
# 对着 60 行真数据一共错了五处，其中两处会把错的显示到页面上：
#   1) 把「史低255」当折扣塞进 off 列，还把 low 判成「是」——
#      那一行现价 268、史低 255，**现价高于史低，根本不是史低**；
#   2) 「（11.19）」这种截止日期整个丢掉，等于放弃了到期过滤；
#   3) 行尾的 #任天堂 #switch 话题标签混进 off 列；
#   4) 「🔹思维吃2游戏机｜🇰🇷/🇭🇰2500～2600」是**游戏机硬件**，不是卡带，被塞进了卡带节；
#   5) 同一款（潜水员戴夫、逆转裁判123）在不同分区各出现一次，两条都进了表。
# 所以拆成「先剥标签 → 取日期 → 按 ｜ 分段 → 逐段取旗标和数字」，不再一条大正则管到底。
FLAG = {"🇯🇵": "日服", "🇭🇰": "港服", "🇺🇳": "美服", "🇺🇸": "美服",
        "🇰🇷": "韩服", "🇲🇾": "马来", "🐴": "马来"}
FLAG_ALT = "|".join(re.escape(k) for k in FLAG)
# 旗标（可能连着好几个，如 🇭🇰38🇯🇵36）+ 数字（可能是区间 2500～2600）
PAIR = re.compile(r"((?:%s)+)\s*(\d+(?:\.\d+)?(?:\s*[～~]\s*\d+(?:\.\d+)?)?)" % FLAG_ALT)
# （11.19）——UP 用「月.日」写截止，文案里没有具体时刻
MD = re.compile(r"[（(]\s*(\d{1,2})\s*[.．]\s*(\d{1,2})\s*[）)]")
# 行尾话题标签：#任天堂 #switch游戏 …（有的行紧跟在价格后面，没有空格）
TAG = re.compile(r"\s*#[^\s#]+")
MARK = "🔹🔸▪️🔻🔺\u2022"
# 明显是机器不是游戏：「思维吃2游戏机」这种
HARDWARE = re.compile(r"(游戏机|主机本体|手柄|pro ?手柄|joy-?con)", re.I)


def parse_creator_line(line):
    """解析 UP 文案里的一行，返回 dict 或 (None, 原因)。

    结构示例（真实数据）：
        🔹塞尔达传说时之笛｜🇯🇵268｜史低255
        ▪️最终幻想7重生｜🇭🇰39（11.19）
        ▪️最后的篝火｜🇯🇵6🇭🇰8（11.11）#任天堂 #switch
        🔸宝可梦去吧皮卡丘｜🇭🇰208｜-30
    """
    s = line.strip()
    if not s or s[0] not in MARK:
        return None, ""

    until = ""
    m = MD.search(s)
    if m:
        mo, dy = int(m.group(1)), int(m.group(2))
        if 1 <= mo <= 12 and 1 <= dy <= 31:
            until = "%02d-%02d 23:59" % (mo, dy)     # UP 只写日期，补 23:59（宁晚剔不早剔）
        s = MD.sub("", s)

    s = TAG.sub("", s).strip()                       # 剥掉行尾话题标签
    s = s.lstrip(MARK).strip()

    parts = [p.strip() for p in re.split(r"[｜|]", s) if p.strip()]
    if not parts:
        return None, ""
    name = parts[0].strip()
    if not name or len(name) > 24:
        return None, "名字过长/为空：%r" % name
    if HARDWARE.search(name):
        return None, "硬件不是卡带：%s" % name

    region, price, price2, hist, off, extra = "", "", "", None, "", []
    for seg in parts[1:]:
        low = re.search(r"史低\s*(\d+(?:\.\d+)?)", seg)
        pct = re.search(r"-\s*(\d{1,3})\s*%?", seg)
        pm = PAIR.search(seg)
        if low:
            hist = float(low.group(1))
            continue
        if pct and not pm:
            # 只有「-30」这种，没写百分号也没别的 —— 不猜它是折扣还是差价，原样留给站长看
            extra.append(seg)
            continue
        if pm:
            flags = pm.group(1)
            for k, v in FLAG.items():
                if k in flags:
                    region = v
                    break
            nums = pm.group(2).replace(" ", "")
            if "～" in nums or "~" in nums:
                a, b = re.split(r"[～~]", nums)
                price, price2 = a, b
            else:
                price = nums
            rest = seg[pm.end():].strip()
            if rest:
                extra.append(rest)
            continue
        if seg:
            extra.append(seg)

    if not price:
        return None, "找不到价格：%s" % name

    try:
        cur = float(price)
    except Exception:
        cur = None
    # 「史低255」+ 现价 268 —— UP 写的是历史最低价，**现价高于它就不是史低**。
    # 第一版直接标「是」，会在页面上把非史低说成史低。
    is_low = bool(cur is not None and hist is not None and cur <= hist + 0.001)

    # 2026-11-13 站长拍板：卡带默认人民币 → 补 ¥ 前缀。
    # 只给「纯数字」补，已经是「¥xx」或带「~」的保持原样，避免叠成 ¥¥5。
    def _money_cny(s):
        if not s:
            return s
        if "¥" in s or "￥" in s:
            return s
        if "~" in s or "～" in s:
            a, b = re.split(r"[～~]", s)
            return "¥%s~¥%s" % (a, b)
        return "¥" + s

    price_txt = ("%s~%s" % (price, price2)) if price2 else price

    return {
        "name": name,
        "orig": "",
        "price": _money_cny(price_txt),
        "off": ("-%s%%" % pct.group(1)) if (pct and not hist) else "",
        "until": until,
        "low": "是" if is_low else "—",
        "histLow": ("%d" % hist) if hist is not None else "",
        "isLow": is_low,
        "url": "",
        "src": "",
        "heat": 0,
        "heatFrom": "",
        "_region": region,
        "_extra": extra,
        "_cur": cur,
        "_hist": hist,
    }, ""


def collect_creatorhub():
    """站长本机 CreatorHub 采集到的 UP 文案。

    现状（2026-11-13 实测 3 条）：
      - 笼中雀sama「Switch好价卡带」：**文案里有完整结构化价格**（1103 字、60 行），能直接解析；
      - 考拉玩游戏「黑五 50 港币 PS5」：文案只有 85 字，价格在视频画面里 -> 待 OCR；
      - Switch游戏官「Switch 史低」：文案 87 字，价格在视频画面里 -> 待 OCR。
    所以这一路先只解析「文案里就有价」的，其它标记 pending，不猜。

    币种说明（2026-11-13 站长拍板）：卡带分区只写数字、没有币种。站长定「卡带默认人民币」，
    并要求**页面上注明这是网友整理的参考价**（不是官方核过的价）。
    所以这里补上 ¥ 前缀（数据本身能看出币种），页面那节的 note 也写明「网友参考价」。
    这是站长拍板的处理方式，不是从数据里读出来的事实。
    """
    if not os.path.exists(CREATORHUB_DB):
        return [], [], "CreatorHub 库不存在：%s" % CREATORHUB_DB
    rows, pending, dropped = [], [], []
    try:
        con = sqlite3.connect(CREATORHUB_DB)
        con.row_factory = sqlite3.Row
        recs = con.execute(
            "select c.id, c.desc, c.create_time, c.media_type, c.local_path, c.like_count, "
            "m.nickname from contentrecord c left join monitortarget m on m.id = c.target_id"
        ).fetchall()
    except Exception as e:
        return [], [], "CreatorHub 库读取失败：%s" % e

    for r in recs:
        nick = r["nickname"] or "未知UP"
        desc = r["desc"] or ""
        path = r["local_path"] or ""
        group = "UP 推荐"
        got = 0
        for line in desc.splitlines():
            s = line.strip()
            if not s:
                continue
            if s.startswith("——") or s.startswith("──"):
                g = re.sub(r"[—\-\s]", "", s)
                if g:
                    group = g[:18]
                continue
            row, why = parse_creator_line(s)
            if row is None:
                if why:
                    dropped.append("%s：%s" % (nick, why))
                continue
            row["src"] = "%s（%s）" % (nick, row["_region"] or "卡带")
            row["_kind"] = "creator"
            row["_group"] = group
            row["_video"] = path
            row["_up_like"] = r["like_count"] or 0
            rows.append(row)
            got += 1

        if got == 0:
            pending.append({
                "up": nick,
                "desc": desc[:80],
                "media": r["media_type"],
                "path": path,
                "like": r["like_count"] or 0,
                "reason": "价格在画面里，文案没写",
            })

    # 去重：同一款在不同分区各写一次（潜水员戴夫 实时新增175 / 福8-80区120、
    # 逆转裁判123 福8-80区77 / 数字折扣41（11.12））。
    # 挑哪条留，按这个优先级：
    #   1) 有截止日期的优先 —— 截止时间是稀缺信息，丢了就等于放弃过期过滤
    #      （数字折扣那个分区是唯一带日期的，必须优先保住）；
    #   2) 都没日期时留便宜的 —— 后面的分区常是补降价；
    #   3) 再相同就留先出现的（保持 UP 的分区先后）。
    # 输出顺序仍按 UP 的原始顺序，不受这里影响。
    best = {}
    for r in rows:
        old = best.get(r["name"])
        if old is None:
            best[r["name"]] = r
            continue
        old_dt, new_dt = bool(old["until"]), bool(r["until"])
        if new_dt and not old_dt:
            best[r["name"]] = r
        elif new_dt == old_dt and r["_cur"] is not None:
            if old["_cur"] is None or r["_cur"] < old["_cur"]:
                best[r["name"]] = r
    deduped = [r for r in rows if best.get(r["name"]) is r]
    dedupe_note = len(rows) - len(deduped)

    log("  CreatorHub：%d 行解析成功 → 去重后 %d 条，%d 条待 OCR"
        % (len(rows), len(deduped), len(pending)))
    return deduped, pending, dropped


# ---------------------------------------------------------------- 热度合并

def apply_heat(rows, steam_heat, itad_hot):
    """把「热度」压成一个 0-100 的数，给排序用。

    来源优先级：Steam 推荐位排名 > ITAD 热门榜 > 无（0）。
    没有热度的不丢，只是排后面 —— 站长要的是「有轻重缓急」，不是「只看热门」。
    """
    for r in rows:
        h = 0
        from_ = ""
        if steam_heat:
            h2 = steam_heat.get(r["name"])
            if h2:
                h, from_ = h2, "Steam 推荐位"
        if not h and r.get("heat"):
            h, from_ = r["heat"], r.get("heatFrom") or "ITAD 热门榜"
        r["heat"] = h
        r["heatFrom"] = from_


def score(r):
    """排序分：热度 + 折扣强度 + 真史低加成。

    站长说「没有轻重缓急」—— 所以不能只按折扣降序。
    0 元 > 真史低 > 高折扣 > 高热度，四者加权。
    """
    price = r.get("_price")
    s = 0.0
    if price is not None and price <= 0.001:
        s += 1000
    if r.get("isLow"):
        s += 300
    s += (r.get("_cut") or 0) * 2
    s += (r.get("heat") or 0) * 1.5
    return s


def filter_expired(rows, label):
    """剔除截止时间已过去的条目（源头版，2026-11-13 加）。

    背景：试跑实测 ITAD prices/v3 给 SHOGUN 2 一条 expiry=08-28 的过期报价、
    卡带节有 UP 早前挂的 11-11/11-12 旧价。build.js 的 dealKept 会兜底，
    但暂存里留脏数据会误导对比报告（过期条目混进「新进」名单）和任何直接
    读暂存的脚本 —— 在源头剔一遍，两边口径一致，谁也不依赖谁。
    """
    out, n = [], 0
    for r in rows:
        if until_passed(r.get("until")):
            n += 1
            continue
        out.append(r)
    if n:
        log("  · %s：源头剔掉 %d 条截止时间已过去的" % (label, n))
    return out


# ---------------------------------------------------------------- 汇总

SECTIONS = ["free", "steam", "third", "eshop", "cartridge", "ps", "xbox"]
LIMITS = {"free": 12, "steam": 40, "third": 24, "eshop": 20,
          "cartridge": 60, "ps": 20, "xbox": 20}


def build_sections(pc_rows, community_rows, creator_rows, eshop_rows,
                   store_cfg=None, scope="all"):
    """把各路结果分到网站现有的七个节里。

    - free     : 0 元（ITAD 的 100% off）
    - steam    : ITAD 里商店是 Steam 的
    - third    : ITAD 里其它 PC 商店
    - eshop    : 日服官方（复用 deal_collect.collect_nintendo）
    - cartridge: UP 的卡带价（CreatorHub 文案）
    - ps/xbox  : 目前只有社区帖的线索，官方源仍缺（文档第二节已写清为什么）
    """
    # 源头过期过滤（2026-11-13 加）：SHOGUN 2 expiry=08-28、卡带 11-11/11-12 旧价
    # 这类脏数据在 build 前就剔掉，别进暂存误导对比报告。必须排在排序/截断
    # **之前** —— 过期条目不该占节内名额把没过期的挤下去。
    eshop_rows = filter_expired(eshop_rows, "日服 eShop")

    free, steam, third = [], [], []
    skipped_store = []
    skipped_demo = []
    # 2026-11-15 站长「删除不需要的」：ITAD 的 100% off 里会混进 Demo / 试玩版，
    # 那本来就免费、也不是完整游戏，放在「领到就是你的」限免区是误导。
    # 只在采集器里按名字剔，不手改 data/；规则要改就改这一行。
    demo_pat = re.compile(r"(?:\bdemo\b|\btrial\b|试玩版?|体验版|序章)", re.I)
    for r in pc_rows:
        if demo_pat.search(str(r.get("name") or "")):
            skipped_demo.append(str(r.get("name") or "未知"))
            continue
        price = r.get("_price")
        if price is not None and price <= 0.001:
            # 0 元领取不该因为「商店不在白名单」被丢掉：领到就是你的，
            # 而且首页 hero 卡就靠这几条出图。白名单只管收费折扣。
            free.append(r)
        elif (r.get("src") or "").strip().lower() == "steam":
            steam.append(r)
        elif store_allowed(r.get("src"), store_cfg):
            third.append(r)
        else:
            skipped_store.append(str(r.get("src") or "未知商店"))

    if skipped_store:
        cnt = collections.Counter(skipped_store)
        log("  · 商店白名单挡掉 %d 条非主流 PC 商店（%s）"
            % (len(skipped_store), "、".join("%s×%d" % (k, v) for k, v in cnt.most_common(6))))
    if skipped_demo:
        log("  · 剔掉 %d 条 Demo / 试玩（不是完整游戏）：%s"
            % (len(skipped_demo), "、".join(skipped_demo[:5])))

    steam = filter_expired(steam, "Steam")
    third = filter_expired(third, "第三方")
    free = filter_expired(free, "免费")

    for rows in (free, steam, third):
        rows.sort(key=score, reverse=True)
    for k, rows in (("free", free), ("steam", steam), ("third", third)):
        del rows[LIMITS[k]:]

    # 卡带：**保留 UP 自己的分区顺序**（实时新增 → 福8-80区 → 积/v3区 → 数字折扣）。
    # 我一开始按「现价从低到高」排，结果把 ¥6 那批数字折扣顶到第一位 ——
    # 那是分区里最需要看地区说明的一批，UP 故意放在最后。
    # 别人的文案已经带了优先级，不要用我猜的排序覆盖它。
    cartridge = creator_rows[:LIMITS["cartridge"]]
    cartridge = filter_expired(cartridge, "实体卡带")

    ps_like = [c for c in community_rows if re.search(r"PS[45]?|PSN|主机", c["name"], re.I)]
    xb_like = [c for c in community_rows if re.search(r"Xbox|XGP", c["name"], re.I)]

    out = {
        "free": free,
        "steam": steam,
        "third": third,
        "eshop": (eshop_rows or [])[:LIMITS["eshop"]],
        "cartridge": cartridge,
        "ps": ps_like[:LIMITS["ps"]],
        "xbox": xb_like[:LIMITS["xbox"]],
    }
    if scope == "pc":
        # 关键：写盘逻辑是「空节沿用上轮」。光跳过三条线不够 —— 旧的 10 条
        # 日服 eShop、49 条卡带会永远留在 data/deals.json 里假装还在更新。
        # PC-only 必须把这四节显式置空，并且下面 --write 不许再沿用。
        for k in LEGACY_SECTIONS:
            out[k] = []
    return out


def strip_private(rows):
    """把 _ 开头的内部字段去掉，只留网站要的。"""
    out = []
    for r in rows:
        out.append({k: v for k, v in r.items() if not k.startswith("_")})
    return out


def backup(path):
    """写前备份。文件不存在就不备份（首次运行）。"""
    if not os.path.exists(path):
        return None
    d = os.path.join(OUT_DIR, datetime.datetime.now().strftime("backup-%Y%m%d-%H%M"))
    os.makedirs(d, exist_ok=True)
    dst = os.path.join(d, os.path.basename(path))
    with open(path, "rb") as f, open(dst, "wb") as g:
        g.write(f.read())
    return dst


# ---------------------------------------------------------------- 封面下载

def _steam_header_for_deal(deal_url):
    """ITAD 条目没带 banner300 时，顺着 itad.link 找 Steam 商店页并取官方头图。"""
    if not deal_url:
        return "", "没有跳转链接"
    try:
        req = urllib.request.Request(deal_url, headers={
            "User-Agent": UA, "Accept": "text/html, */*",
        })
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            final_url = r.geturl()
    except Exception as e:
        return "", "解析跳转失败 %s" % type(e).__name__
    m = re.search(r"store\.steampowered\.com/app/(\d+)", final_url or "")
    if not m:
        return "", "跳转目标不是 Steam 商店页"
    raw, st = http_get(
        "https://store.steampowered.com/api/appdetails?appids=%s&l=english&cc=CN"
        % m.group(1)
    )
    if not raw:
        return "", "Steam 详情失败 %s" % st
    try:
        j = json.loads(raw.decode("utf-8", "replace"))
        d = ((j.get(m.group(1)) or {}).get("data") or {})
        return (d.get("header_image") or "").strip(), ""
    except Exception as e:
        return "", "Steam 详情解析失败 %s" % type(e).__name__


def fetch_covers(sections):
    """把免费领（free 节）前几条的 banner300 下载进 data/deal-covers/。

    2026-11-13 改版 v5：/week/pc/ 顶部 hero 卡要限免缩略图。图源是 ITAD
    deals/v2 每条自带的 assets.banner300 —— **必须用行里存的带签名完整 URL
    （?t=…），裸拼 uuid 的地址实测 403（AccessDenied 111B XML）**。
    文件名用 itad.link 跳转链里的 deal uuid —— build.js dealHeroHtml 按
    r.url 的 uuid 找图（data/deal-covers/<uuid>.jpg），两边必须同一个 id。
    下载失败/没图的条目不阻塞写盘 —— build 侧有字母色块回退，页面不开天窗。
    90 天清理：mtime 超期的旧图直接删（本地留档，不参与线上）。
    """
    if not os.path.isdir(COVERS_DIR):
        os.makedirs(COVERS_DIR, exist_ok=True)
    cut = time.time() - COVER_DAYS * 86400
    removed = 0
    for fn in os.listdir(COVERS_DIR):
        p = os.path.join(COVERS_DIR, fn)
        try:
            if os.path.getmtime(p) < cut:
                os.remove(p)
                removed += 1
        except OSError:
            pass
    if removed:
        log("  封面清理：删掉 %d 张超过 %d 天的旧图" % (removed, COVER_DAYS))

    rows = (sections.get("free") or [])
    got = 0
    for r in rows:
        if got >= COVER_MAX:
            break
        m = re.search(r"itad\.link/([0-9a-f-]{36})/", r.get("url") or "")
        if not m:
            continue
        uuid = m.group(1)
        dst = os.path.join(COVERS_DIR, uuid + ".jpg")
        if os.path.exists(dst) and os.path.getsize(dst) > 1024:
            got += 1          # 已经有了（重跑/换挡期），不重复下
            continue
        banner = (r.get("cover") or "").strip()
        if not banner:
            banner, why = _steam_header_for_deal(r.get("url") or "")
            if banner:
                log("  封面 %s… ITAD 没带 banner300，改用 Steam 官方头图" % uuid[:8])
            else:
                log("  封面 %s… 这条没带 banner300，Steam 回退也没有（%s），build 会用字母色块"
                    % (uuid[:8], why))
                continue
        raw, st = http_get(banner)
        if not raw or len(raw) < 1024:
            log("  封面 %s… 下载失败（%s，%d 字节），build 会用字母色块"
                % (uuid[:8], st, len(raw) if raw else 0))
            continue
        with open(dst, "wb") as f:
            f.write(raw)
        got += 1
        log("  封面 -> %s.jpg（%d KB）[%s]" % (uuid[:8], len(raw) // 1024,
                                              (r.get("name") or "")[:24]))
    return got


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true", help="写进 data/（默认只采不写）")
    ap.add_argument("--only", default="", help="只跑某一路：itad/steam/keylol/creatorhub")
    ap.add_argument("--itad-key", default="", help="ITAD 官方 key（也可用环境变量或本地文件）")
    ap.add_argument("--scope", choices=["all", "pc"], default="all",
                    help="pc = 只采主流 PC 商店，主机/任天堂四节显式清空（默认 all 保持旧行为）")
    ap.add_argument("--no-auto-names", action="store_true",
                    help="跳过 Steam 官方中文名自动补译（默认会补）")
    ap.add_argument("--apply-names", action="store_true",
                    help="纯改名：只把 data/deals.json 里 PC 三节英文名换成中文名（不联网、不动价格）")
    args = ap.parse_args()

    # --apply-names：幂等改名专用模式。不联网、不改价格/折扣/时间，只按
    # data/pc-names.json 把 PC 三节 name 换中文、原文存 origName，并重建本周简表。
    # 用途：41 条中文名落地时不惊动刚上线的 42 条价格数据；日常采集仍走 --write 自动改名。
    if args.apply_names:
        _apply_names_only()

    os.makedirs(OUT_DIR, exist_ok=True)
    only = (args.only or "").strip().lower()
    scope = args.scope
    apikey = load_itad_key(args.itad_key)
    store_cfg = load_pc_stores()
    log("=== 史低聚合采集 %s ===" % datetime.datetime.now().strftime("%Y-%m-%d %H:%M"))
    log("工作目录：%s" % PROJ)
    log("范围：%s" % ("只采主流 PC 商店（--scope pc）" if scope == "pc" else "全部七节（--scope all）"))
    log("ITAD KEY：%s" % ("已配置（本地文件 / 环境变量，走官方 API）" if apikey
                          else "未配置，这轮走首页退化路径"))
    log("商店口径：%s" % (("白名单 %d 家" % len(store_cfg["stores"]))
                          if store_cfg["mode"] == "whitelist" else "全收 ITAD 非 Steam 店"))
    log("")

    errs = []
    pc_rows, community_rows, creator_rows, pending, dropped = [], [], [], [], []
    eshop_rows = []
    itad_hot, steam_heat = {}, {}
    pc_only = (scope == "pc")

    # --scope pc 只跑 A（ITAD，产条目）+ B（Steam 热度，只给权重）。
    # C/D/E 分别喂 ps+xbox、cartridge、eshop，页面 v5 起根本不出这三节；
    # 日服 eShop 610 个候选词正是无 key 那一轮 4 分钟耗时的大头。
    run_itad = only in ("", "itad")
    run_steam = only in ("", "steam")
    run_keylol = (not pc_only) and only in ("", "keylol")
    run_creatorhub = (not pc_only) and only in ("", "creatorhub")
    run_eshop = (not pc_only) and only in ("", "eshop")
    if pc_only and only in ("keylol", "creatorhub", "eshop"):
        log("  ! --scope pc 下 --only %s 对应的线不跑，本轮可能采不到东西" % only)

    if run_itad:
        log("[A] ITAD（PC 电商比价 / 史低价 / 到期）")
        rows, shops, hot, err = collect_itad(apikey or None)
        pc_rows = rows
        if err:
            errs.append(err)
            log("  ! " + err)
        itad_hot = hot

    if run_steam:
        log("[B] Steam 推荐位（热度）")
        steam_heat, _, err = collect_steam_featured()
        # 2026-12-15：这一路只当热度补充，失败不进 errors。
        # 实测 12-15 那轮 70 行里 heatFrom=Steam 的 0 行（全来自 ITAD 热度榜），
        # 它挂了却让整页挂「部分来源本轮未更新」，等于拿内部告警吓读者。
        # 失败只写日志，站长看日志就知道，页面不再提。
        if err:
            log("  · 忽略（只记日志，不影响页面）：" + err)

    if run_keylol:
        log("[C] 其乐社区（玩家整理的当天史低）")
        rows, err = collect_keylol()
        community_rows = rows
        if err:
            errs.append(err)
            log("  ! " + err)

    if run_creatorhub:
        log("[D] 本地 CreatorHub（UP 的卡带/主机好价）")
        rows, pend, dropped = collect_creatorhub()
        creator_rows = rows
        pending = pend
        if dropped:
            log("  · 跳过 %d 行（不是卡带 / 解析不了）：" % len(dropped))
            for d in dropped[:8]:
                log("      " + d)

    if run_eshop:
        log("[E] 日服 eShop（复用老采集器的官方线）")
        rows, err = collect_eshop()
        eshop_rows = rows
        if err:
            errs.append(err)
            log("  ! " + err)

    if pc_only:
        log("")
        log("  · 本轮跳过：其乐社区 / CreatorHub 卡带 / 日服 eShop；"
            "eshop、cartridge、ps、xbox 四节显式置空")

    log("")
    apply_heat(pc_rows, steam_heat, itad_hot)

    sections = build_sections(pc_rows, community_rows, creator_rows, eshop_rows,
                              store_cfg=store_cfg, scope=scope)

    # --only 只跑一路时，没跑的那几节不能当「本轮采到 0 条」处理，
    # 否则暂存文件会把其它线全部清空（实测：--only creatorhub 跑完，
    # free/steam/third/eshop 全变 0 条，还得重跑一遍四条线才补回来）。
    # 这里按「哪一路喂哪一节」把没跑到的节从上一轮暂存里接回来。
    if only:
        owner = {"free": "itad", "steam": "itad", "third": "itad",
                 "ps": "keylol", "xbox": "keylol",
                 "cartridge": "creatorhub", "eshop": "eshop"}
        prev = {}
        if os.path.exists(STAGE):
            try:
                with open(STAGE, encoding="utf-8") as f:
                    prev = json.load(f).get("sections") or {}
            except Exception:
                prev = {}
        kept = []
        for k in SECTIONS:
            # --scope pc 下四节必须保持空，不能被「沿用上轮」复活
            if pc_only and k not in PC_SECTIONS:
                continue
            if owner.get(k) != only and prev.get(k):
                sections[k] = prev[k]
                kept.append("%s %d 条" % (k, len(prev[k])))
        if kept:
            log("")
            log("  · --only %s：没跑到的节沿用上一轮暂存（%s）" % (only, "、".join(kept)))

    total = sum(len(v) for v in sections.values())
    if total == 0:
        log("！四条线都没采到（网络或页面结构变了），本轮不写，保留 data/ 里原有数据")
        for e in errs:
            log("   - " + e)
        return 1

    sources = ("ITAD 官方 API（主流 PC 商店）/ Steam 推荐位（热度）"
               if pc_only else
               "ITAD 比价 / Steam 推荐位 / 其乐社区 / CreatorHub 本地 UP 采集 / 日服 eShop")
    payload = {
        "updated": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
        "scope": scope,
        "sources": sources,
        "pending": pending,
        "errors": errs,
        "sections": {k: strip_private(v) for k, v in sections.items()},
    }

    with open(STAGE, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    log("暂存 -> %s" % STAGE)
    log("")

    # 封面：暂存写盘后就下（不 --write 也下）。hero 卡做预览/验收都要看图，
    # 等 --write 才下会让「只采不写」的轮次永远出不了图。
    # 下载失败不阻塞 —— build 有字母色块回退，页面不开天窗。
    try:
        n = fetch_covers(sections)
        log("封面就绪 %d 张（免费领 hero 卡用，本地留档 %d 天）" % (n, COVER_DAYS))
        log("")
    except Exception as e:
        log("封面下载出错（不影响数据）：%s: %s" % (type(e).__name__, e))
        log("")

    # 预览
    log("=== 预览 ===")
    if pc_only:
        log("  （主机 / 任天堂四节本轮不采集，写盘时显式清空：%s）"
            % "、".join(LEGACY_SECTIONS))
    for k in (PC_SECTIONS if pc_only else SECTIONS):
        rows = sections[k]
        if not rows:
            log("  %-10s 0 条" % k)
            continue
        lows = sum(1 for r in rows if r.get("isLow"))
        log("  %-10s %d 条（其中真史低 %d）" % (k, len(rows), lows))
        for r in rows[:5]:
            star = "★" if r.get("isLow") else " "
            heat = r.get("heat") or 0
            log("      %s %-28s %6s %9s  %-12s 热度%3d"
                % (star, r["name"][:28], r.get("off", ""), r.get("price", ""),
                   r.get("until", ""), heat))

    if pending:
        log("")
        log("=== 待 OCR（文案里没有价格，价格在视频/图片画面里）===")
        for p in pending:
            log("  · %s（%s，赞 %d）%s" % (p["up"], p["media"], p["like"], p["reason"]))
            log("      %s" % p["path"])

    if errs:
        log("")
        log("=== 失败的线（不影响其它线）===")
        for e in errs:
            log("  - " + e)

    if not args.write:
        log("")
        log("（没加 --write，网站数据没动）")
        return 0

    # 写盘：只覆盖有数据的节，空节沿用上轮
    # （封面已在暂存写盘后下载过，这里不再重复）
    old = {}
    if os.path.exists(DATA_DEALS):
        try:
            with open(DATA_DEALS, encoding="utf-8") as f:
                old = json.load(f).get("sections") or {}
        except Exception:
            old = {}
    final = {}
    carried = []
    cleared = []
    for k in SECTIONS:
        if pc_only and k in LEGACY_SECTIONS:
            # 站长拍板「不采主机和任天堂」：这四节不是「这轮没采到」，
            # 是「以后都不采」，所以不许走下面的「空节沿用上轮」。
            if old.get(k):
                cleared.append("%s %d 条" % (k, len(old[k])))
            final[k] = []
            continue
        new_rows = payload["sections"].get(k) or []
        if new_rows:
            final[k] = new_rows
        elif old.get(k):
            # 断线不清空：PC 三节这轮一条都没采到时，保留上轮数据
            final[k] = old[k]
            carried.append("%s %d 条" % (k, len(old[k])))
        else:
            final[k] = []
    if cleared:
        log("  · --scope pc 清掉旧的主机/任天堂数据：" + "、".join(cleared))
    if carried:
        log("  · 这轮没采到，沿用上轮：" + "、".join(carried))

    # 2026-11-22：先把手工表里没有的英文名，用 Steam 官方中文名自动补一批
    # 并固化进 data/pc-names.json；再走下面那条纯查表的改名。
    if not args.no_auto_names:
        try:
            auto_translate_steam(final)
        except Exception as e:
            log("  · ! Steam 自动补译出错（不影响采集）：%s" % e)

    # 2026-11-15：写盘前把 PC 三节英文名换中文（幂等，日服线同机制）。
    nren, _ = apply_pc_names_to_sections(final)
    if nren:
        log("  · PC 中文名映射：%d 处（对照 data/pc-names.json）" % nren)

    for p in (DATA_DEALS, DATA_WEEK):
        b = backup(p)
        if b:
            log("  备份 -> %s" % b)

    # 本周简表：0 元优先，然后按热度+折扣；失效短链跳过并继续递补。
    pool = (final.get("free") or []) + (final.get("steam") or []) + (final.get("third") or [])
    def wk(r):
        return ((1 if r.get("low") == "是" else 0) * 1000 + (r.get("heat") or 0))
    week = select_healthy_week_rows(sorted(pool, key=wk, reverse=True),
                                    limit=WEEK_LIMIT, log=log)

    out_deals = dict(payload)
    out_deals["sections"] = final
    with open(DATA_DEALS, "w", encoding="utf-8") as f:
        json.dump(out_deals, f, ensure_ascii=False, indent=2)
    with open(DATA_WEEK, "w", encoding="utf-8") as f:
        json.dump({"updated": payload["updated"], "rows": week}, f, ensure_ascii=False, indent=2)
    log("")
    log("已写盘：%s / %s" % (DATA_DEALS, DATA_WEEK))
    return 0


if __name__ == "__main__":
    sys.exit(main())
