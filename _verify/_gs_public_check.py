# -*- coding: utf-8 -*-
import hashlib
import io
import json
import urllib.request
import xml.etree.ElementTree as ET
from PIL import Image

BASE = "https://www.cundangdian.com"
paths = [
    "/blog/2026-11-30-pokemon-gs-cut/index.html",
    "/blog/c/cartridge/index.html",
    "/blog/index.html",
    "/index.html",
    "/blog/tag/pokemon/index.html",
    "/blog/tag/game-history/index.html",
    "/sitemap.xml",
]
for i in range(1, 5):
    paths.append("/assets/posts-images/post-gs-cut-%d.webp" % i)
paths.append("/assets/posts-images/post-gs-cut-cover.webp")
texts = {}
images = []
for path in paths:
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=45) as r:
        body = r.read()
        status = r.status
    if path.endswith(".webp"):
        im = Image.open(io.BytesIO(body))
        images.append({"path": path, "status": status, "size": list(im.size), "format": im.format, "bytes": len(body)})
    else:
        texts[path] = body.decode("utf-8", "replace")
article = texts[paths[0]]
checks = {
    "article_title": "宝可梦金银废案：1997 年试玩版里的 100 只新兽，后来去哪了" in article,
    "article_sections": all(x in article for x in ["1997 年的试玩版是什么", "100 只新兽，最后分成了三份", "这批内容是怎么被翻出来的"]),
    "no_old_brand": "老登像素迷" not in article,
    "no_rom_download": "本文不提供游戏本体与 ROM 下载" in article,
    "category_entry": "/blog/2026-11-30-pokemon-gs-cut/" in texts["/blog/c/cartridge/index.html"],
    "blog_entry": "/blog/2026-11-30-pokemon-gs-cut/" in texts["/blog/index.html"],
    "home_entry": "blog/2026-11-30-pokemon-gs-cut/index.html" in texts["/index.html"],
    "sitemap_entry": "https://www.cundangdian.com/blog/2026-11-30-pokemon-gs-cut/" in texts["/sitemap.xml"],
    "pokemon_tag_seo": "宝可梦" in texts["/blog/tag/pokemon/index.html"],
    "history_tag_seo": "游戏历史" in texts["/blog/tag/game-history/index.html"],
}
print(json.dumps({"http_200": [p for p in paths], "checks": checks, "images": images, "all_pass": all(checks.values())}, ensure_ascii=False, indent=2))
