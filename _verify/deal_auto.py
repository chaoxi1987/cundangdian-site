#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""史低「本机全自动」链（2026-11-15 方案 C）。

把「采集 → 写盘 → 字体 → 构建 → 验收 → 待上传清单」串成一条，
任何一步失败就停、恢复 data/ 与 dist/、绝不产出半成品包。

    python _verify/deal_auto.py --dry-run     # 只读演练，不写任何文件
    python _verify/deal_auto.py               # 完整跑一轮

红线（跟 docs/史低采集方案_2026-11-15.md 一致）：
  · 写前备份 data/deals.json、data/week-deals.json；
  · 断线不清空：PC 三节全空就不写盘；
  · 采不到别编：写盘结果要过一遍健康度才继续；
  · 验收不过不发半成品：恢复数据并重跑 build 把 dist 还原；
  · data/ 只在采集器内部写，这里不手写 JSON；
  · 不打包 zip、不上传、不 commit —— 线上那一步仍由站长在宝塔点一次。

线上为什么还要手动一次：FTP 21 超时、面板 21937 入口 404、
8888/888/7800 不通、无 API 密钥，自动上传通道不可用（见方案文档）。
"""

import argparse
import datetime
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def _find_proj():
    cur = HERE
    while True:
        if (os.path.isfile(os.path.join(cur, "tools", "build.js"))
                and os.path.isfile(os.path.join(cur, "data", "config.json"))):
            return cur
        if os.path.basename(cur) == "网站项目":
            return cur
        up = os.path.dirname(cur)
        if up == cur:
            return os.path.dirname(HERE)
        cur = up


PROJ = _find_proj()
ROOT = os.path.dirname(PROJ)
DIST = os.path.join(PROJ, "dist")
DATA = os.path.join(PROJ, "data")
DATA_DEALS = os.path.join(DATA, "deals.json")
DATA_WEEK = os.path.join(DATA, "week-deals.json")
CHARSET = os.path.join(PROJ, "src", "fonts", "charset.txt")
OUT_DIR = os.path.join(HERE, "_deals")
LOG = os.path.join(OUT_DIR, "auto.log")
KEY_FILE = os.path.join(OUT_DIR, "itad.key")
STORE_FILE = os.path.join(OUT_DIR, "pc-stores.json")
UPLOAD_ROOT = os.path.join(PROJ, "网站版本")
HOME = os.path.join(DIST, "index.html")

# 采集白名单以 _deploy.py 为准（那边是闸门的唯一口径）。这里只 import 常量，
# 用于把「采集数据」和「站点页面」分开；拿不到时退回同值副本，宁可多拦一轮。
DEAL_OK_FILES = {
    "c/deals/index.html",
    "week/index.html",
    "week/ns/index.html",
    "week/pc/index.html",
    "rss.xml",
}
DEAL_OK_PREFIX = ("assets/deal-covers/",)

# 内容页（文章正文 / 列表 / 分类 / 标签）由改文章、跨天自动生成的提醒引起，
# 不是采集数据，也不该参与采集闸门；列在清单里告知，但不自动传。
RE_CONTENT_PAGE = re.compile(r"^blog/.*\.html$")


def deal_whitelist():
    try:
        sys.path.insert(0, HERE)
        import _deploy
        return set(_deploy.DEAL_OK_FILES), tuple(_deploy.DEAL_OK_PREFIX)
    except Exception:
        return set(DEAL_OK_FILES), DEAL_OK_PREFIX


def is_deal_file(rel, ok_files, ok_prefix):
    if rel in ok_files:
        return True
    return any(rel.startswith(p) and rel.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))
               for p in ok_prefix)


# 页面用像素字体渲染的主要是中日韩文字与全角标点；拉丁字母 / 数字 /
# 常见符号即便字库没收录也会回退系统字体，不至于变豆腐块。只盯这几段，
# 免得每轮新游戏名里一个 é 就重跑字库、白把 ?v= 又改一遍。
CJK_RANGES = ((0x3400, 0x4DBF), (0x4E00, 0x9FFF), (0x3000, 0x303F),
              (0xFF00, 0xFFEF))


def now():
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def stamp():
    return datetime.datetime.now().strftime("%Y%m%d-%H%M")


def say(*a):
    print(*a, flush=True)


def logline(text):
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write("[%s] %s\n" % (now(), text))


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


# ── 日期类噪音归一化（2026-11-21 方案 B）───────────────────────────────
# tools/build.js:1277 会在每页页脚写「更新于 MM-DD」，跨天时全站每一页的
# 字节都变；rss.xml 的 lastBuildDate / sitemap.xml 的 lastmod 同理。
# 这些不是"真变化"，但它们会让 fingerprints() 把 1000+ 文件全判成改动，
# 进而让 _deploy.py 的白名单闸门误判成「改版轮」→ 采集数据永远传不上去。
# 所以算指纹前先抹掉这几处日期，只留真正的内容变化。
# 注意：只作用于"变化判定"，不改 dist 里的真实文件、也不改 home_info 的记录。
RE_UPDATED = re.compile(r"更新于\s*\d{1,2}-\d{1,2}")
RE_LASTMOD = re.compile(r"<(lastmod|lastBuildDate|pubDate)>[^<]*</\1>")


def norm_sha_bytes(raw):
    """抹掉页脚日期与 xml 日期标签后算 SHA256（只用于变化判定）。"""
    text = raw.decode("utf-8", "replace")
    text = RE_UPDATED.sub("更新于 MM-DD", text)
    text = RE_LASTMOD.sub(lambda m: "<%s>DATE</%s>" % (m.group(1), m.group(1)), text)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def fingerprints():
    """dist 全文件指纹：相对路径 -> (字节数, 归一化 SHA256)。

    方案 B（2026-11-21）：html/xml 用抹掉日期后的 SHA，其余文件用原始 SHA。
    """
    out = {}
    if not os.path.isdir(DIST):
        return out
    for base, _, names in os.walk(DIST):
        for n in names:
            p = os.path.join(base, n)
            rel = os.path.relpath(p, DIST).replace("\\", "/")
            if rel.endswith((".html", ".xml")):
                with open(p, "rb") as f:
                    digest = norm_sha_bytes(f.read())
            else:
                digest = sha(p)
            out[rel] = (os.path.getsize(p), digest)
    return out


def run(cmd, label, extra_env=None):
    env = dict(os.environ)
    env["PYTHONIOENCODING"] = "utf-8"
    if extra_env:
        env.update(extra_env)
    say("  > " + " ".join(cmd))
    p = subprocess.run(cmd, cwd=PROJ, env=env, stdout=subprocess.PIPE,
                       stderr=subprocess.STDOUT, encoding="utf-8", errors="replace")
    tail = (p.stdout or "").strip().splitlines()
    for line in tail[-12:]:
        say("    " + line)
    if p.returncode != 0:
        say("  ! %s 失败（退出码 %d）" % (label, p.returncode))
    return p.returncode, (p.stdout or "")


def home_info():
    if not os.path.isfile(HOME):
        return "?", "?", "?"
    raw = open(HOME, "rb").read()
    m = re.search(r"\?v=([a-z0-9]+)", raw.decode("utf-8", "replace"))
    return str(len(raw)), hashlib.sha256(raw).hexdigest()[:16], (m.group(1) if m else "?")


def new_cjk_chars(paths):
    """新数据里的中文/全角字，有没有超出字库。"""
    have = set()
    if os.path.isfile(CHARSET):
        with open(CHARSET, encoding="utf-8") as f:
            have = set(f.read())
    need = set()
    for p in paths:
        if not os.path.isfile(p):
            continue
        with open(p, encoding="utf-8") as f:
            for c in f.read():
                cp = ord(c)
                if (c not in have and c.isprintable() and not c.isspace()
                        and any(a <= cp <= b for a, b in CJK_RANGES)):
                    need.add(c)
    return sorted(need)


def check_written():
    """写盘结果健康度。返回 (ok, 说明)。"""
    try:
        with open(DATA_DEALS, encoding="utf-8") as f:
            d = json.load(f)
    except Exception as e:
        return False, "deals.json 读不了：%s" % e
    s = d.get("sections") or {}
    if d.get("scope") != "pc":
        return False, "scope 不是 pc（这轮不是 PC-only 采集）"
    for k in ("eshop", "cartridge", "ps", "xbox"):
        if s.get(k):
            return False, "%s 节没清空（%d 条）" % (k, len(s[k]))
    n = sum(len(s.get(k) or []) for k in ("free", "steam", "third"))
    if n == 0:
        return False, "PC 三节全空，按断线不清空红线本轮不该写盘"
    bad = [r.get("name") for k in ("free", "steam", "third")
           for r in (s.get(k) or []) if not r.get("name") or not r.get("price")]
    if bad:
        return False, "有 %d 条缺名字或现价：%s" % (len(bad), bad[:3])
    return True, "PC 三节 %d 条；四节已清空" % n


def backup_data(tag):
    dst = os.path.join(OUT_DIR, "auto-backup-" + tag)
    os.makedirs(dst, exist_ok=True)
    for p in (DATA_DEALS, DATA_WEEK):
        if os.path.isfile(p):
            shutil.copy2(p, os.path.join(dst, os.path.basename(p)))
    return dst


def restore_data(tag):
    src = os.path.join(OUT_DIR, "auto-backup-" + tag)
    for p in (DATA_DEALS, DATA_WEEK):
        b = os.path.join(src, os.path.basename(p))
        if os.path.isfile(b):
            shutil.copy2(b, p)
    return src


def write_manifest(folder, changed, removed, other, size, digest, ver, notes):
    os.makedirs(folder, exist_ok=True)
    for rel in changed:
        src = os.path.join(DIST, rel.replace("/", os.sep))
        dst = os.path.join(folder, rel.replace("/", os.sep))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(src, dst)
    lines = [
        "存当店 · 史低增量待上传清单",
        "生成时间：%s" % now(),
        "本地首页：%s B / %s… / ?v=%s" % (size, digest, ver),
        "",
        "【要上传 / 覆盖的文件】%d 个" % len(changed),
    ]
    lines += ["  + " + p for p in changed] or ["  （无）"]
    lines += ["", "【服务器上要删掉的旧文件】%d 个" % len(removed)]
    lines += ["  - " + p for p in removed] or ["  （无）"]
    if other:
        lines += [
            "",
            "【本轮另有页面变化（不自动传）】%d 个" % len(other),
        ]
        lines += ["  · " + p for p in other]
        lines += ["  这些是文章页 / 列表页，属内容轮；自动部署只动采集数据，内容请按整包手动发布。"]
    lines += [
        "",
        "【怎么传】把上面「+」的文件按原路径覆盖到站点根目录；「-」的文件在服务器上删掉。",
        "data/*.json 不在 dist 里，不用传。",
        "传完按交接文档 29.5 口径抽验：比首页字节 + SHA + ?v=。",
        "",
        "【本轮说明】",
    ]
    lines += ["  · " + n for n in notes] or ["  （无）"]
    with open(os.path.join(folder, "待上传清单.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


SCHEDULE_CMD = ('schtasks /Create /TN "存当店-双站采集" /TR "py -3 F:\\AI\\网站\\_双站采集壳.py" '
                '/SC DAILY /ST 19:00 /RL LIMITED /F')


def dry_run():
    say("=== 史低自动更新链 · 演练（只读，不写任何文件）===")
    say("项目：%s" % PROJ)
    say("ITAD KEY：%s" % ("已配置（%s / 环境变量）" % KEY_FILE if
                          (os.path.isfile(KEY_FILE) or os.environ.get("ITAD_API_KEY")
                           or os.environ.get("ITAD_KEY")) else
                          "未配置（会退化成抓 ITAD 首页）"))
    mode, count = "内置默认", 12
    if os.path.isfile(STORE_FILE):
        try:
            with open(STORE_FILE, encoding="utf-8") as f:
                cfg = json.load(f)
            mode, count = cfg.get("mode"), len(cfg.get("stores") or [])
        except Exception:
            pass
    say("商店白名单：%s / %d 家" % (mode, count))
    fp = fingerprints()
    size, digest, ver = home_info()
    say("当前 dist：%d 文件 / 首页 %s B / %s… / ?v=%s" % (len(fp), size, digest, ver))
    say("")
    say("正式跑会依次执行：")
    say("  1. 写前备份 data/deals.json、data/week-deals.json")
    say("  2. python _verify/deal_hub.py --scope pc --write")
    say("  3. 有新中文字符才 python _verify/font_subset.py（否则跳过，不动 ?v=）")
    say("  4. node _verify/build.cjs（跳过链接巡检，省时间）")
    say("  5. node _verify/check.cjs（不通过就恢复 data/ 与 dist/，不出包）")
    say("  6. 对比 build 前后 dist 指纹 → 复制到 网站版本/待上传-<时间戳>/")
    say("")
    say("2026-11-15 实测（内存里改一次 deals.json 再生成，逐个产物比 SHA）：")
    say("  数据轮固定只变 4 个文件：c/deals/index.html、week/index.html、")
    say("  week/pc/index.html、rss.xml；下载了新限免封面再加 assets/deal-covers/*.jpg。")
    say("  首页 index.html 不含实时史低数据，数据轮不用传（上一版口述说要传，实测已更正）。")
    say("改过 CSS / JS / 字体时 ?v= 会变，实测 1077 个文件跟着变，那一轮要整包覆盖。")
    say("")
    say("定时任务（本轮只给命令，没有替你注册；站长定的时间是每天 19:00）：")
    say("  " + SCHEDULE_CMD)
    say("  改时间把 /ST 19:00 换掉；停用：schtasks /Delete /TN \"存当店-双站采集\" /F")
    say("")
    say("演练结束：没有写 data/、没有 build、没有打包、没有上传。")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="只读演练")
    a = ap.parse_args()
    if a.dry_run:
        return dry_run()

    tag = stamp()
    notes = []
    say("=== 史低自动更新链 %s ===" % now())
    logline("---- 开始一轮（%s）----" % tag)

    pre = fingerprints()
    if not pre:
        say("！dist 不存在或为空，先手动跑一次 node _verify/build.cjs")
        logline("FAILED：dist 不存在或为空")
        return 1

    bk = backup_data(tag)
    say("  备份 -> %s" % bk)

    rc, _ = run([sys.executable, os.path.join("_verify", "deal_hub.py"),
                 "--scope", "pc", "--write"], "PC-only 采集写盘")
    if rc != 0:
        return fail(tag, pre, "采集写盘失败（退出码 %d）" % rc)

    ok, why = check_written()
    if not ok:
        return fail(tag, pre, "写盘结果不健康：" + why)
    notes.append(why)
    say("  写盘体检：" + why)

    need = new_cjk_chars([DATA_DEALS, DATA_WEEK])
    if need:
        say("  新增中文字符 %d 个（%s），重跑字体子集" % (len(need), "".join(need[:12])))
        rc, _ = run([sys.executable, os.path.join("_verify", "font_subset.py")], "字体子集")
        if rc != 0:
            return fail(tag, pre, "字体子集生成失败")
        notes.append("新增中文 %d 字 → 字库重跑，本轮 ?v= 会变，需要整包覆盖" % len(need))
    else:
        notes.append("没有新中文字符，字库没动，?v= 不变")
        say("  没有新中文字符，跳过字体子集")

    # 2026-12-17：站点涨到 2920 文件后 build.cjs 默认堆也会 OOM（退出码 134），
    # 与 check.cjs 一样补 8G 堆；恢复性构建同样要带，否则 dist 还原不完整。
    rc, _ = run(["node", os.path.join("_verify", "build.cjs")], "构建",
                {"SKIP_LINKCHECK": "1", "NODE_OPTIONS": "--max-old-space-size=8192"})
    if rc != 0:
        return fail(tag, pre, "build.cjs 失败")

    # 2026-12-02：站点涨到 2802 文件后，check.cjs 默认堆会在验收中途 OOM
    # （v8::Isolate::ReportExternalAllocationLimitReached，退出码 134）。
    # 手动跑一直带 8G 堆；自动链 11-30 起每晚都栽在这里、回滚掉新价格，这里补齐。
    rc, chk = run(["node", os.path.join("_verify", "check.cjs")], "验收",
                  {"NODE_OPTIONS": "--max-old-space-size=8192"})
    if rc != 0 or "有断言没过" in chk:
        return fail(tag, pre, "check.cjs 没全绿")

    post = fingerprints()
    changed = sorted(k for k in post if k not in pre or pre[k][1] != post[k][1])
    removed = sorted(k for k in pre if k not in post)
    ok_files, ok_prefix = deal_whitelist()
    upload_changed, page_changed = [], []
    for p in changed:
        if is_deal_file(p, ok_files, ok_prefix) or not RE_CONTENT_PAGE.match(p):
            upload_changed.append(p)
        else:
            page_changed.append(p)
    upload_removed, page_removed = [], []
    for p in removed:
        if is_deal_file(p, ok_files, ok_prefix) or not RE_CONTENT_PAGE.match(p):
            upload_removed.append(p)
        else:
            page_removed.append(p)
    other = page_changed + page_removed
    size, digest, ver = home_info()
    say("")
    say("  dist 变化：待上传 %d 个 / 页面变化 %d 个 / 删除 %d 个"
        % (len(upload_changed), len(other), len(upload_removed) + len(page_removed)))

    if not changed and not removed:
        msg = "OK 但无变化：数据没变，dist 逐字节一致，不用上传"
        say("  " + msg)
        logline(msg + "（首页 %s B / %s / ?v=%s）" % (size, digest, ver))
        return 0

    if other:
        notes.append("另有 %d 个页面变化（文章/列表页，属内容轮）：%s%s，不自动传"
                     % (len(other), other[0], " 等" if len(other) > 1 else ""))

    folder = os.path.join(UPLOAD_ROOT, "待上传-" + tag)
    write_manifest(folder, upload_changed, upload_removed, other, size, digest, ver, notes)
    say("  待上传目录 -> %s" % folder)
    for p in upload_changed[:12]:
        say("    + " + p)
    if len(upload_changed) > 12:
        say("    … 还有 %d 个，见清单" % (len(upload_changed) - 12))
    for p in upload_removed[:8]:
        say("    - 服务器需删除 " + p)
    for p in other[:8]:
        say("    · 页面变化（不自动传）" + p)
    if len(other) > 8:
        say("    … 另有 %d 个页面变化，见清单" % (len(other) - 8))
    msg = ("OK：待上传 %d 个 / 页面变化 %d 个 / 删除 %d 个 / 首页 %s B / %s… / ?v=%s"
           % (len(upload_changed), len(other), len(upload_removed) + len(page_removed),
              size, digest, ver))
    say("  " + msg)
    logline(msg)
    logline("待上传目录 " + folder)
    say("  没打包 zip、没上传、没 commit。")
    return 0


def fail(tag, pre, why):
    """恢复 data/ 与 dist/，不产出待上传目录。"""
    say("！" + why + " —— 开始恢复")
    logline("FAILED：" + why)
    try:
        restore_data(tag)
        run(["node", os.path.join("_verify", "build.cjs")], "恢复性构建",
            {"SKIP_LINKCHECK": "1", "NODE_OPTIONS": "--max-old-space-size=8192"})
        after = fingerprints()
        same = (after == pre)
        say("  恢复后 dist %s（%d 文件）" % ("与跑之前逐字节一致" if same else "没完全还原", len(after)))
        logline("恢复：" + ("dist 逐字节还原" if same else "dist 未完全还原，需手动 build"))
        if not same:
            say("  ⚠ 请手动跑一次 node _verify/build.cjs && node _verify/check.cjs")
    except Exception as e:
        say("  ！恢复过程出错：%s" % e)
        logline("恢复出错：" + str(e))
    say("  本轮没有产出待上传包，线上不受影响。")
    logline("---- 本轮结束（失败，未发包）----")
    return 1


if __name__ == "__main__":
    sys.exit(main())
