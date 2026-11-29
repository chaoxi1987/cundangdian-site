# -*- coding: utf-8 -*-
r"""IndexNow 推送：把「这次相对上一版发布包真的变了」的页面通知搜索引擎。

为什么按 diff 推，而不是每次都全量：
  - IndexNow 没有每日额度限制，但一次推 1000 条会让引擎重抓一堆没变的页，
    浪费抓取预算，也让真正的更新排在队尾。
  - 只推变化的页，引擎看到的几乎都是「有新东西」的信号。

用法（平时由 F:\AI\网站\_改文章后发布.py 自动调用，也可以手动跑）：
  py -3 _verify\indexnow_push.py --dry-run
  py -3 _verify\indexnow_push.py --prev 网站版本\dist-主站-20261119-1909.zip
  py -3 _verify\indexnow_push.py --all          无视 diff，按 sitemap 全量推一次
  py -3 _verify\indexnow_push.py --pending      推「等上传后再推」的那些页

为什么分两次推（重点）：
  出包和上传之间有时间差。**改动页**线上早就存在，出包后立刻推是安全的
  （最坏是引擎先抓到旧内容，之后还会再来）。但**新增页**线上还不存在，
  这时候推过去，引擎抓到的就是 404，对收录是负分。
  所以：出包时只推「改动页」，新增页记进 `网站版本\待推IndexNow.txt`，
  等站长传完宝塔，双击 `上传后推送IndexNow.bat` 再推那一批。

判定规则（关键：页脚、版本号这类「全站每天都在变」的东西要排掉，否则等于全量推）：
  - 页面比对的是「去掉页脚 + 去掉 ?v= 版本号」之后的正文签名，不是原始字节
  - 正文真变了 / 新增 → 推该页
  - 文章配图这类「只被少数页引用」的资源变了 → 推引用它的那几页
  - 全站共用的 css/js 变了 → 不推（只报数，页面本身没变内容）
  - 页面被删、noindex、0 秒跳转页 → 不推

安全：key 是站点根目录里公开的那串（不是必应站长 API key），可以放代码里。
"""
import argparse
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request
import zipfile
from datetime import datetime
from pathlib import Path

SITE = Path(r"F:\AI\网站\网站项目")
DIST = SITE / "dist"
OUT = SITE / "网站版本"
CONFIG = SITE / "data" / "config.json"
LOG = OUT / "indexnow-推送记录.txt"
PENDING = OUT / "待推IndexNow.txt"

ENDPOINT = "https://api.indexnow.org/indexnow"
KEY = "98ad25623517694158bdac6a239f8524"
BATCH = 10000
TIMEOUT = 30

# 引用页数超过这个数，就算「全站共用资源」，变了也不逐页推
SHARED_REF_LIMIT = 20

RES_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".ico",
           ".css", ".js", ".json", ".woff", ".woff2", ".ttf"}


def say(*a):
    print(*a, flush=True)


def domain():
    try:
        c = json.loads(CONFIG.read_text(encoding="utf-8"))
        d = (c.get("domain") or "").strip().rstrip("/")
        if d.startswith("http"):
            return d
    except Exception:
        pass
    return "https://www.cundangdian.com"


def sha_bytes(b):
    return hashlib.sha256(b).hexdigest()


def sha_file(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


# 页脚整块（含站数、更新日期——全站每天都会变，跟内容无关）
RE_PAGEFOOT = re.compile(r'<div class="pagefoot">.*?</div>\s*</div>', re.S)
RE_BOTTOMBAR = re.compile(r'<!--\s*手机端底部栏\s*-->.*?</nav>', re.S)
RE_QUERY = re.compile(r'\?v=[0-9a-zA-Z]+')
RE_BLANK = re.compile(r'\s+')


def page_sig(html):
    """页面正文签名：排掉页脚、手机底栏、静态资源版本号、空白差异。"""
    s = RE_PAGEFOOT.sub('', html)
    s = RE_BOTTOMBAR.sub('', s)
    s = RE_QUERY.sub('', s)
    s = RE_BLANK.sub(' ', s)
    return sha_bytes(s.encode("utf-8", "replace"))


def page_flags(html):
    redir = bool(re.search(r'http-equiv=["\']refresh', html, re.I))
    noindex = bool(re.search(r'name=["\']robots["\'][^>]*content=["\'][^"\']*noindex', html, re.I))
    return redir, noindex


def scan_dist():
    """扫描 dist，返回 (页面签名表, 资源哈希表, 资源→引用页 索引)。"""
    pages = {}      # arc -> (sig, redirect, noindex)
    res = {}        # arc -> sha256
    refs = {}       # 资源文件名 -> {引用它的页面 arc}

    for p in sorted(DIST.rglob("*")):
        if not p.is_file():
            continue
        arc = p.relative_to(DIST).as_posix()
        ext = p.suffix.lower()
        if ext == ".html":
            try:
                h = p.read_text(encoding="utf-8", errors="replace")
            except Exception:
                continue
            redir, noindex = page_flags(h)
            pages[arc] = (page_sig(h), redir, noindex)
            for m in re.finditer(r'(?:src|href)=["\']([^"\']+)["\']', h):
                name = m.group(1).split("?")[0].split("#")[0].rsplit("/", 1)[-1]
                if name:
                    refs.setdefault(name, set()).add(arc)
        elif ext in RES_EXT:
            res[arc] = sha_file(p)
    return pages, res, refs


def scan_zip(zpath):
    """从上一版发布包里取同样口径的页面签名与资源哈希。"""
    pages, res = {}, {}
    with zipfile.ZipFile(zpath) as z:
        for info in z.infolist():
            if info.is_dir():
                continue
            name = info.filename
            ext = ("." + name.rsplit(".", 1)[-1].lower()) if "." in name else ""
            if ext == ".html":
                raw = z.read(name).decode("utf-8", "replace")
                redir, noindex = page_flags(raw)
                pages[name] = (page_sig(raw), redir, noindex)
            elif ext in RES_EXT:
                res[name] = sha_bytes(z.read(name))
    return pages, res


def url_of(arc, base):
    if arc == "index.html":
        return base + "/"
    if arc.endswith("/index.html"):
        return base + "/" + arc[: -len("index.html")]
    return None


def collect(prev_pages, prev_res, pages, res, refs, base):
    """返回 (改动页 URL, 新增页 URL)，都按 url 排序。"""
    now_urls = {}       # url -> 理由（线上已存在，可以立刻推）
    new_urls = {}       # url -> 理由（线上还没有，等上传完再推）

    changed_pages = [a for a, v in pages.items() if prev_pages.get(a) != v]
    added = [a for a in changed_pages if a not in prev_pages]
    notes = []
    for arc in changed_pages:
        sig, redir, noindex = pages[arc]
        u = url_of(arc, base)
        if not u:
            continue
        if redir:
            notes.append("跳转页不推 " + arc)
            continue
        if noindex:
            notes.append("noindex 不推 " + arc)
            continue
        if arc in added:
            new_urls[u] = "新增页"
        else:
            now_urls[u] = "正文改动"

    changed_res = [a for a, h in res.items() if prev_res.get(a) != h]
    shared = []
    for arc in changed_res:
        name = arc.rsplit("/", 1)[-1]
        owners = [o for o in refs.get(name, ()) if o in pages]
        if not owners:
            continue
        if len(owners) > SHARED_REF_LIMIT:
            shared.append((arc, len(owners)))
            continue
        for o in owners:
            u = url_of(o, base)
            if not u:
                continue
            sig, redir, noindex = pages[o]
            if redir or noindex:
                continue
            # 引用它的页如果本身也是新增页，跟着新增那一批走
            if o in added:
                new_urls.setdefault(u, "配图/资源变动 " + name)
            else:
                now_urls.setdefault(u, "配图/资源变动 " + name)

    deleted = [a for a in prev_pages if a not in pages]

    say("  页面 %d 个（变化 %d / 新增 %d / 删除 %d）"
        % (len(pages), len(changed_pages), len(added), len(deleted)))
    say("  资源 %d 个（变化 %d）" % (len(res), len(changed_res)))
    if shared:
        say("  全站共用资源变化，不逐页推：")
        for arc, n in shared[:6]:
            say("    %s（%d 页引用）" % (arc, n))
    if notes:
        for n in notes[:8]:
            say("  " + n)
        if len(notes) > 8:
            say("  …另有 %d 条不推" % (len(notes) - 8))
    return sorted(now_urls), sorted(new_urls)


def sitemap_urls(base):
    p = DIST / "sitemap.xml"
    if not p.is_file():
        return []
    t = p.read_text(encoding="utf-8", errors="replace")
    return re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", t)


def pick_prev():
    cands = sorted(OUT.glob("dist-主站-*.zip"), key=lambda p: p.name)
    if not cands:
        return None
    return cands[-1]


def push(urls, base, dry):
    if not urls:
        say("  没有需要推送的 URL。")
        return 0
    say("  待推 %d 条：" % len(urls))
    for u in urls[:8]:
        say("    " + u)
    if len(urls) > 8:
        say("    …")
    if dry:
        say("  [dry-run] 不发请求。")
        return 0

    base_payload = {
        "host": re.sub(r"^https?://", "", base),
        "key": KEY,
        "keyLocation": base + "/" + KEY + ".txt",
    }
    ok = 0
    for i in range(0, len(urls), BATCH):
        chunk = urls[i:i + BATCH]
        body = dict(base_payload)
        body["urlList"] = chunk
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(
            ENDPOINT, data=data,
            headers={"Content-Type": "application/json; charset=utf-8"})
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                    code = r.status
                    r.read()
                say("  第 %d 批 %d 条 → HTTP %d" % (i // BATCH + 1, len(chunk), code))
                if code in (200, 202):
                    ok += len(chunk)
                break
            except urllib.error.HTTPError as e:
                detail = ""
                try:
                    detail = e.read().decode("utf-8", "replace")[:300]
                except Exception:
                    pass
                say("  第 %d 批 → HTTP %d %s" % (i // BATCH + 1, e.code, detail))
                if e.code in (400, 403, 422):
                    break
                time.sleep(3 * (attempt + 1))
            except Exception as e:
                say("  第 %d 批 → %s（第 %d 次）" % (i // BATCH + 1, e, attempt + 1))
                time.sleep(3 * (attempt + 1))
    return ok


def log_line(text):
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(text + "\n")
    except Exception:
        pass


def read_pending():
    if not PENDING.is_file():
        return []
    out = []
    for line in PENDING.read_text(encoding="utf-8", errors="replace").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        out.append(line)
    return out


def write_pending(urls):
    """把「等上传后再推」的 URL 记下来。空列表就删掉这个文件，免得误导。"""
    try:
        if not urls:
            if PENDING.is_file():
                PENDING.unlink()
            return
        lines = [
            "# 这些页面是这一版「新加」的，打包时线上还不存在，所以没推。",
            "# 传完宝塔、确认线上能打开之后，双击 F:\\AI\\网站\\上传后推送IndexNow.bat 再推。",
            "# 生成时间：" + datetime.now().isoformat(timespec="seconds"),
        ] + urls
        PENDING.write_text("\n".join(lines) + "\n", encoding="utf-8")
    except Exception as e:
        say("  [提示] 写待推清单失败：%s" % e)


def main():
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass

    ap = argparse.ArgumentParser()
    ap.add_argument("--prev", help="上一版发布包 zip；不给就自动找最新的一版")
    ap.add_argument("--all", action="store_true", help="按 sitemap 全量推")
    ap.add_argument("--pending", action="store_true",
                    help="推「等上传后再推」清单里的那些页（传完宝塔后跑）")
    ap.add_argument("--dry-run", action="store_true", help="只列出，不发请求")
    args = ap.parse_args()

    base = domain()
    say("IndexNow 推送  目标站 %s" % base)

    if not (DIST / "index.html").is_file():
        say("[停] 没有 dist/index.html，先跑 build。")
        return 1
    if not (DIST / (KEY + ".txt")).is_file():
        say("[停] dist 里没有 IndexNow key 文件，先跑 build。")
        return 1

    new_urls = []
    if args.pending:
        urls = read_pending()
        say("待推清单：%d 条（来自 %s）" % (len(urls), PENDING.name))
        if not urls:
            say("  清单是空的，没有要推的。")
            return 0
    elif args.all:
        urls = sitemap_urls(base)
        say("全量模式：sitemap %d 条" % len(urls))
    else:
        prev_path = Path(args.prev) if args.prev else pick_prev()
        if not prev_path or not prev_path.is_file():
            say("[停] 找不到上一版 zip（%s）。用 --prev 指定，或加 --all 全量推。"
                % (prev_path or "无"))
            return 1
        say("对比基线：%s" % prev_path.name)
        prev_pages, prev_res = scan_zip(prev_path)
        pages, res, refs = scan_dist()
        urls, new_urls = collect(prev_pages, prev_res, pages, res, refs, base)
        if new_urls:
            say("  新增页 %d 条先不推（线上还没有，推了引擎会抓到 404）：" % len(new_urls))
            for u in new_urls[:6]:
                say("    " + u)
            if len(new_urls) > 6:
                say("    …")

    ok = push(urls, base, args.dry_run)

    stamp = datetime.now().isoformat(timespec="seconds")
    if args.dry_run:
        log_line("%s  dry-run  待推 %d 条（新增待上传 %d 条）"
                 % (stamp, len(urls), len(new_urls)))
    else:
        mode = "待推清单" if args.pending else ("全量" if args.all else "diff")
        log_line("%s  推送 %d 条，成功 %d 条（%s）"
                 % (stamp, len(urls), ok, mode))

    if args.pending:
        # 推成功了就把清单清掉，避免下次重复推
        if ok or args.dry_run:
            if not args.dry_run:
                write_pending([])
                say("  待推清单已清空。")
    else:
        if not args.dry_run:
            write_pending(new_urls)
        if new_urls:
            say("  新增页%s已记进 %s，传完宝塔后跑「上传后推送IndexNow.bat」。"
                % ("" if not args.dry_run else "（dry-run 不写清单）", PENDING.name))

    if urls and not args.dry_run and ok == 0:
        say("[警告] 一条都没推成功，看上面的 HTTP 状态码。")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
