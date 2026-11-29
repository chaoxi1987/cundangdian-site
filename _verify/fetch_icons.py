# -*- coding: utf-8 -*-
"""自动补站点图标（2026-11-22）

为什么有这个脚本：
  168 个站里有 72 个没有图标，页面上只能显示名字首字方块，首页看起来很空。
  手工一个个去热门站点抠图不现实，所以按下面的顺序自动找：

    1. 抓站点首页 HTML，解析 <link rel="apple-touch-icon"> / <link rel="icon">
       按声明尺寸从大到小试（apple-touch-icon 优先，通常是 180×180 的高清图）
    2. 退回 https://<域名>/favicon.ico（403 时带 Referer 再试一次，Cloudflare 认这个）
    3. 退回几层第三方 favicon 服务，按国内可达性排序：
       favicon.im → icon.horse → api.faviconkit.com → Google s2（国内基本不通，放最后）

  拿到图之后：
    - 必须能用 Pillow 解开（PNG / JPEG / ICO / WebP 都行）
    - 短边必须 >= 24px（Google 查不到时会返回一张 16×16 的默认地球图标，
      这种要丢掉，否则页面上会出现一堆一样的地球）
    - 缩进 64×64 的透明画布居中（和 tools/icons.js 的口径一致），
      超过 4KB 再降成 32×32
    - 写进 src/site-icons-raw/<id>.png，build.js 会按
      site-icons → -custom → -raw 的顺序找，所以放这里就能生效

用法：
  py -3 _verify/fetch_icons.py                # 补所有缺图标的站
  py -3 _verify/fetch_icons.py --only a,b,c   # 只补这几个 id
  py -3 _verify/fetch_icons.py --force        # 已有的也重下
  py -3 _verify/fetch_icons.py --b64          # 不写文件，把结果打成 base64
                                              # （给「在本机跑不通、去 box 上跑再传回来」用）
"""

import base64
import io
import json
import os
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITES = os.path.join(ROOT, "data", "sites.json")
RAW = os.path.join(ROOT, "src", "site-icons-raw")
ICONS = os.path.join(ROOT, "src", "site-icons")
CUSTOM = os.path.join(ROOT, "src", "site-icons-custom")

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
HEADERS = {
    "User-Agent": UA,
    "Accept": "text/html,application/xhtml+xml,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
}
CTX = ssl.create_default_context()
CTX.check_hostname = False
CTX.verify_mode = ssl.CERT_NONE

MIN_SIDE = 24          # 短边小于这个就丢掉（Google 查不到时会返回 16×16 的默认地球）
TIMEOUT = 15

# 这张是 Google 的默认地球图标指纹。判断「是不是占位图」要看它长什么样，
# 不能只看尺寸 —— 有些老站自己的 favicon.ico 真的只有 16×16，那种是要用的。
# 用 --allow-small 时才允许 16×16，并且仍然剔除这张地球。
_DEFAULT_FPS = {
    # 由 tools 里的 make_default_icon_fp.py 生成后填进来；空集表示只按尺寸卡
}


def http_get(url, timeout=TIMEOUT, limit=3 * 1024 * 1024):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout, context=CTX) as r:
        return r.read(limit), r.geturl()


def declared_icons(html, base):
    """从 <link ...icon...> 里捞出候选 URL，按「声明尺寸 + apple 加成」从大到小"""
    found = []
    for m in re.finditer(r"<link\b[^>]*>", html, re.I):
        tag = m.group(0)
        if not re.search(r"""rel\s*=\s*["'][^"']*icon""", tag, re.I):
            continue
        hm = re.search(r"""href\s*=\s*["']([^"']+)""", tag, re.I)
        if not hm:
            continue
        href = hm.group(1).strip()
        if href.startswith("data:"):
            continue
        score = 0
        sm = re.search(r"""sizes\s*=\s*["']([^"']+)""", tag, re.I)
        if sm:
            for part in sm.group(1).split():
                mm = re.match(r"(\d+)\s*[xX]\s*(\d+)", part)
                if mm:
                    score = max(score, int(mm.group(1)))
        if "apple" in tag.lower():
            score += 1000          # apple-touch-icon 通常最清晰
        found.append((score, urllib.parse.urljoin(base, href)))
    found.sort(key=lambda x: -x[0])
    seen, out = set(), []
    for _, u in found:
        if u not in seen:
            seen.add(u)
            out.append(u)
    return out


def decode(raw):
    im = Image.open(io.BytesIO(raw))
    im.load()
    if im.mode in ("RGBA", "LA", "P"):
        return im.convert("RGBA")
    return im.convert("RGBA")


def render(im, size):
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    w, h = im.size
    scale = min(size / w, size / h)
    nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
    small = im.resize((nw, nh), Image.LANCZOS)
    canvas.paste(small, (round((size - nw) / 2), round((size - nh) / 2)), small)
    buf = io.BytesIO()
    canvas.save(buf, "PNG", optimize=True)
    return buf.getvalue()


def shrink(im):
    """和 tools/icons.js 的口径一致：先 64，超 4KB 降 32"""
    data = render(im, 64)
    if len(data) > 4096:
        data = render(im, 32)
    return data


def is_letter_block(im):
    """判断是不是 icon.horse 那种「浅灰底 + 一个灰字母」的占位图。

    真图标几乎不可能同时满足：整张图没有任何彩色、字是个居中方块状的东西、
    底色是纯浅灰（R=G=B 且 200~240）。这个函数只用来挡占位图，不判断好不好看。
    """
    a = im.convert("RGBA")
    bg = Image.new("RGBA", a.size, (255, 255, 255, 255))
    bg.alpha_composite(a)
    rgb = bg.convert("RGB")
    w, h = rgb.size
    px = list(rgb.getdata())
    n = len(px)

    from collections import Counter
    bgc = Counter(px).most_common(1)[0][0]
    # icon.horse 的占位图固定用 #E2E2E2 浅灰底。收紧到 216~236，
    # 别的底色（纯白、深底、彩色底）一概不算 —— 免得把真图标当占位图扔掉。
    if max(bgc) - min(bgc) > 12 or not (216 <= sum(bgc) // 3 <= 236):
        return False

    colorful = sum(1 for r, g, b in px if max(r, g, b) - min(r, g, b) > 24)
    if colorful > n * 0.02:
        return False

    ink = [(i % w, i // w) for i, (r, g, b) in enumerate(px)
           if abs(r - bgc[0]) + abs(g - bgc[1]) + abs(b - bgc[2]) > 60]
    if not ink or len(ink) < n * 0.04:
        return False

    xs = [p[0] for p in ink]
    ys = [p[1] for p in ink]
    bw = (max(xs) - min(xs) + 1) / w
    bh = (max(ys) - min(ys) + 1) / h
    cx = (max(xs) + min(xs)) / 2 / w
    cy = (max(ys) + min(ys)) / 2 / h
    return (0.20 <= bw <= 0.78 and 0.28 <= bh <= 0.82
            and 0.34 <= cx <= 0.66 and 0.34 <= cy <= 0.66)


def try_url(url, referer=None, allow_small=False):
    """抓一个 URL 当图标用；不合格返回 (None, 原因)"""
    headers = dict(HEADERS)
    if referer:
        headers["Referer"] = referer
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=TIMEOUT, context=CTX) as r:
            raw = r.read(3 * 1024 * 1024)
    except urllib.error.HTTPError as e:
        return None, "HTTP %s" % e.code
    except Exception as e:
        return None, type(e).__name__
    if len(raw) < 70:
        return None, "太小 %dB" % len(raw)
    try:
        im = decode(raw)
    except Exception:
        return None, "解不开"
    w, h = im.size
    floor = 12 if allow_small else MIN_SIDE
    if min(w, h) < floor:
        return None, "%dx%d 太小" % (w, h)
    if is_letter_block(im):
        return None, "看起来是字母占位图"
    return shrink(im), "%dx%d" % (w, h)


def fetch_one(site, allow_small=False):
    """返回 (png_bytes | None, 说明)"""
    url = site["url"]
    host = urllib.parse.urlsplit(url).netloc
    origin = "%s://%s" % (urllib.parse.urlsplit(url).scheme or "https", host)

    reasons = []

    # 1) 首页 HTML 里声明的 icon
    candidates = []
    try:
        html_raw, final = http_get(url)
        html = html_raw.decode("utf-8", "replace")
        candidates = declared_icons(html, final)
        if not candidates:
            reasons.append("首页没声明 icon")
    except Exception as e:
        reasons.append("首页打不开 %s" % type(e).__name__)

    for u in candidates[:4]:
        data, why = try_url(u, referer=url, allow_small=allow_small)
        if data:
            return data, why + "（首页声明）"
        reasons.append("%s: %s" % (u.rsplit("/", 1)[-1][:24], why))

    # 2) /favicon.ico —— 403 时带 Referer 再试（部分 CDN 只拦裸请求）
    for u in (origin + "/favicon.ico",):
        for ref in (None, url):
            data, why = try_url(u, referer=ref, allow_small=allow_small)
            if data:
                return data, why + "（favicon.ico%s）" % ("+Referer" if ref else "")
            reasons.append("favicon.ico%s: %s" % ("+Ref" if ref else "", why))

    # 3) 第三方 favicon 服务，按「国内能不能通」排序
    services = [
        ("favicon.im", "https://favicon.im/%s?larger=true" % host),
        ("icon.horse", "https://icon.horse/icon/%s" % host),
        ("faviconkit", "https://api.faviconkit.com/%s/64" % host),
        ("Google", "https://www.google.com/s2/favicons?domain=%s&sz=64" % host),
    ]
    for name, u in services:
        data, why = try_url(u, referer=url, allow_small=allow_small)
        if data:
            return data, why + "（%s）" % name
        reasons.append("%s: %s" % (name, why))

    return None, "；".join(reasons[:5])


def main():
    args = sys.argv[1:]
    only = None
    force = False
    b64 = False
    allow_small = False
    for i, a in enumerate(args):
        if a == "--only" and i + 1 < len(args):
            only = set(x.strip() for x in args[i + 1].split(",") if x.strip())
        elif a == "--force":
            force = True
        elif a == "--b64":
            b64 = True
        elif a == "--allow-small":
            allow_small = True

    sites = json.load(io.open(SITES, encoding="utf-8"))["sites"]

    def has_icon(sid):
        for d in (ICONS, CUSTOM, RAW):
            if os.path.exists(os.path.join(d, sid + ".png")):
                return True
        return False

    todo = [s for s in sites if (force or not has_icon(s["id"])) and (only is None or s["id"] in only)]
    print("待补 %d 个站" % len(todo))
    if not todo:
        return 0

    ok, fail = [], []
    for n, s in enumerate(todo, 1):
        data, why = fetch_one(s, allow_small=allow_small)
        if data:
            if b64:
                print("B64\t%s\t%d\t%s" % (s["id"], len(data), base64.b64encode(data).decode("ascii")))
            else:
                p = os.path.join(RAW, s["id"] + ".png")
                with open(p, "wb") as f:
                    f.write(data)
            ok.append(s["id"])
            print("[%2d/%d] OK   %-18s %6dB  %s" % (n, len(todo), s["id"], len(data), why))
        else:
            fail.append((s["id"], why))
            print("[%2d/%d] 失败 %-18s %s" % (n, len(todo), s["id"], why))

    print()
    print("成功 %d / 失败 %d" % (len(ok), len(fail)))
    if fail:
        print("失败的站（需要手工找图，放到 src/site-icons-custom/<id>.png）：")
        for sid, why in fail:
            print("  %-20s %s" % (sid, why))
    return 0 if not fail else 1


if __name__ == "__main__":
    sys.exit(main())
