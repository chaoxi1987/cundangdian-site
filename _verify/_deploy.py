# -*- coding: utf-8 -*-
"""采集数据自动部署器（2026-11-19 · 方案 A）

把「采集腿跑完之后那份待上传的东西」自动传到服务器，人手不用碰。
只做采集数据轮，改版轮一律拒绝——这是站长拍板的红线：

    只做采集的自动更新，改文章之类和改网站出包不推送，手动传。

【白名单即闸门】
不是靠人判断"这是不是改版轮"，而是靠文件清单判断：
  · 主站（deal）只允许 4 个数据页 + 限免封面
  · AI 站（ai）只允许 3 个数据文件
清单一出现白名单外的路径（blog/、assets/css/、index.html …），
立刻判定为改版轮 → 不传、退出码 2、打一句"请手动传包"。

【为什么用 tar 流而不是 scp 一堆文件】
scp 每个文件一次握手，几十个文件就要几秒；tar czf - | ssh "tar xzf -"
一次连接传完，而且能保留相对路径层级，不会有目录不存在的问题。

【为什么校验走 SSH 而不是抓网页】
本机抓 www.cundangdian.com 的 TLS 握手是坏的（SEC_E_NO_CREDENTIALS），
所以改成在服务器上跑 sha256sum，把结果跟本地算的比。比抓网页更准，
而且不依赖公网。

【失败一定回滚】
传之前先在服务器上把那几个将被覆盖的文件打成一个 tar 备份到
/www/backup/cundangdian/；校验不过就把备份解回去，站点回到传之前的样子。

用法：
    py -3 _verify/_deploy.py --leg deal            # 传主站采集数据
    py -3 _verify/_deploy.py --leg ai              # 传 AI 站采集数据
    py -3 _verify/_deploy.py --leg all             # 两条都传
    py -3 _verify/_deploy.py --leg deal --dry-run  # 只看要传什么，不动服务器
    py -3 _verify/_deploy.py --leg ai --init-state # 只记录当前基线，不传
"""
from __future__ import annotations

import argparse
import datetime
import glob
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)                      # 网站项目
VERS = os.path.join(ROOT, "网站版本")

AI_ROOT = r"F:\AI\AI羊毛DEMO"
AI_PKG = os.path.join(AI_ROOT, "_上线包")

SSH_KEY = os.environ.get("DEPLOY_SSH_KEY_PATH") or r"C:\Users\chaoxi\.ssh\cundangdian_deploy"
HOST = "root@39.96.82.205"
REMOTE_ROOT = "/www/wwwroot/www.cundangdian.com"
BACKUP_DIR = "/www/backup/cundangdian"

STATE_DIR = os.path.join(HERE, "_deploy")
STATE_AI = os.path.join(STATE_DIR, "state-ai.json")
STATE_DEAL = os.path.join(STATE_DIR, "state-deal-ids.json")
LOG = os.path.join(STATE_DIR, "deploy.log")

# 【IndexNow：只推「有新东西」的那三个页面】
# 周页每天都在改价，按文件变化推等于天天发通知，引擎会当噪声。
# 判据是 data/deals.json 的条目集合差集，不是文件哈希。
DEAL_DATA = os.path.join(ROOT, "data", "deals.json")
DEAL_PAGES = ("/week/", "/week/pc/", "/c/deals/")

# ── 白名单（白名单即闸门，不在这里的一律当改版轮）────────────────────────
# week/ns/index.html：构建期按北京日期剔除过期 NS 数字版条目，到期日页面会变；
# 纳入白名单让自动链按日重建并上传，避免过期日被闸门拦住 PC 史低也传不了。
DEAL_OK_FILES = {
    "c/deals/index.html",
    "week/index.html",
    "week/ns/index.html",
    "week/pc/index.html",
    "rss.xml",
}
DEAL_OK_PREFIX = ("assets/deal-covers/",)

AI_OK_FILES = {
    "data/items.json",
    "data/items.js",
    "data/gh.js",
}

# 【AI 站下线开关】2026-11-22 站长决定把 /ai/ 整个下线（档位 B）。
# False = --leg all 时跳过 AI 那条腿（主站照常传），日志写一行「已下线」。
# 服务器上的 /ai/ 目录已删、nginx 已 301 到首页（见 docs\AI子站下线影响清单-20261122.md）。
# 哪天想恢复：把这里改回 True，并重新 publish.py 一次把文件传回去。
AI_ENABLED = False


# ── 小工具 ────────────────────────────────────────────────────────────────
def now():
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def stamp():
    return datetime.datetime.now().strftime("%Y%m%d-%H%M%S")


def say(msg=""):
    print(msg, flush=True)


def logline(msg):
    os.makedirs(STATE_DIR, exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write("[%s] %s\n" % (now(), msg))


def stamp_handover(leg, status, detail):
    """采集部署只更新交接里的自动状态，不把服务器内部信息写进文档。"""
    if os.environ.get("GITHUB_ACTIONS") == "true" or os.environ.get("DEPLOY_SKIP_HANDOVER") == "1":
        say("  [CI] 跳过交接文档自动状态更新")
        return
    payload = {
        "kind": "deploy",
        "time": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
        "leg": leg,
        "status": status,
        "detail": detail,
    }
    try:
        p = subprocess.run(
            ["node", os.path.join(HERE, "_stamp_handover.cjs")],
            cwd=ROOT, input=json.dumps(payload, ensure_ascii=False),
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            encoding="utf-8", errors="replace", timeout=15,
        )
        if p.returncode != 0:
            logline("交接自动状态更新失败：" + (p.stdout or "").strip())
    except Exception as e:
        logline("交接自动状态更新失败：" + str(e))


def sha_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def ssh(cmd, timeout=120):
    """在服务器上跑一条命令，返回 (rc, stdout, stderr)。"""
    full = ["ssh", "-i", SSH_KEY,
            "-o", "BatchMode=yes",
            "-o", "StrictHostKeyChecking=accept-new",
            "-o", "ConnectTimeout=15",
            HOST, cmd]
    try:
        p = subprocess.run(full, capture_output=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return -1, "", "超时（%d 秒）" % timeout
    out = p.stdout.decode("utf-8", "replace")
    err = p.stderr.decode("utf-8", "replace")
    return p.returncode, out, err


def ssh_probe():
    rc, out, err = ssh("echo OK && hostname", timeout=30)
    if rc != 0 or "OK" not in out:
        return False, (err or out).strip() or "连不上"
    return True, out.strip().replace("\n", " / ")


# ── 白名单闸门 ────────────────────────────────────────────────────────────
def gate_deal(files, removed):
    """返回 (是否可以自动传, 原因)。"""
    bad = []
    for rel in list(files) + list(removed):
        if rel in DEAL_OK_FILES:
            continue
        if any(rel.startswith(p) and rel.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))
               for p in DEAL_OK_PREFIX):
            continue
        bad.append(rel)
    if bad:
        return False, "出现白名单外的文件 %d 个（例如 %s）→ 判定改版轮" % (
            len(bad), bad[0])
    return True, "全部在采集数据白名单内（%d 个）" % len(files)


def gate_ai(files, index_ok=False):
    """AI 站白名单闸门。

    index_ok=True 表示「index.html 己经单独验过：只换了 ?v=，结构没动」，
    这种情况下放行 index.html（它必须跟着传，否则浏览器缓存跑旧数据）。
    """
    bad = []
    for r in files:
        if r in AI_OK_FILES:
            continue
        if r == "index.html" and index_ok:
            continue
        bad.append(r)
    if bad:
        return False, "出现白名单外的文件 %d 个（例如 %s）→ 判定改版轮" % (
            len(bad), bad[0])
    return True, "全部在采集数据白名单内（%d 个）" % len(files)


# ── AI 站 index.html 的特殊处理 ───────────────────────────────────────────
# publish.py 的 stamp_data_version() 每轮都会把数据版本号 ?v=xxxx 写进
# 包里的 ai/index.html。所以只要数据变了，index.html 的 SHA 必然变——
# 但它变的只是那几个查询串，本质还是数据轮，而且**必须跟着传**：
# 不传的话客户端会沿用旧的 ?v=，浏览器按 12 小时缓存继续跑老数据。
#
# 所以对 index.html 不能只看 SHA，要先剥掉 ?v= 再比：
#   · 剥掉后一致 → 数据轮，允许自动传（并且真的传这个 index.html）
#   · 剥掉后不一致 → 真的改了页面结构，改版轮，拦下
RE_VER = re.compile(r"\?v=[0-9a-zA-Z]+")


def norm_html_sha(path):
    """把 ?v=xxxx 全部抹平后再算 SHA，用来判断 index.html 是否只是换了版本号。"""
    with open(path, "rb") as f:
        raw = f.read()
    text = raw.decode("utf-8", "replace")
    text = RE_VER.sub("?v=", text)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


# ── 主站页脚/日期归一化（2026-11-21 方案 B）──────────────────────────────
# tools/build.js:1277 每页页脚写「更新于 MM-DD」，跨天全站字节都变；
# rss.xml 的 lastBuildDate / sitemap.xml 的 lastmod 同理。
# deal_auto.py 的 fingerprints() 已用同一套规则抹掉这些日期再算指纹，
# 所以这里陈旧检查也要用同一套，否则一边放行一边误报「待上传目录过期」。
RE_UPDATED = re.compile(r"更新于\s*\d{1,2}-\d{1,2}")
RE_LASTMOD = re.compile(r"<(lastmod|lastBuildDate|pubDate)>[^<]*</\1>")


def norm_deal_sha(path):
    """主站 html/xml 抹掉日期后的 SHA；用于陈旧检查。其余文件用原始 SHA。"""
    if not path.lower().endswith((".html", ".xml")):
        return sha_file(path)
    with open(path, "rb") as f:
        raw = f.read()
    text = raw.decode("utf-8", "replace")
    text = RE_UPDATED.sub("更新于 MM-DD", text)
    text = RE_LASTMOD.sub(lambda m: "<%s>DATE</%s>" % (m.group(1), m.group(1)), text)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


# ── 清单解析 ──────────────────────────────────────────────────────────────
RE_UP = re.compile(r"【要上传 / 覆盖的文件】\s*(\d+)\s*个")
RE_DEL = re.compile(r"【服务器上要删掉的旧文件】\s*(\d+)\s*个")


def newest_deal_folder():
    """取最新一个「待上传-<时间戳>」目录（按名字排序，时间戳天然有序）。"""
    cands = sorted(glob.glob(os.path.join(VERS, "待上传-*")))
    cands = [d for d in cands
             if os.path.isdir(d)
             and os.path.isfile(os.path.join(d, "待上传清单.txt"))]
    return cands[-1] if cands else None


def parse_deal(folder):
    """读「待上传清单.txt」，返回 (changed, removed)。"""
    p = os.path.join(folder, "待上传清单.txt")
    with open(p, encoding="utf-8") as f:
        text = f.read()
    lines = text.splitlines()

    m_up = RE_UP.search(text)
    m_del = RE_DEL.search(text)
    if not m_up or not m_del:
        raise RuntimeError("清单格式不认识：找不到「要上传」「要删掉」段落")

    def grab(start_idx, prefix):
        out = []
        for ln in lines[start_idx:]:
            s = ln.strip()
            if s.startswith("【") and not s.startswith("【要上传") and not s.startswith("【服务器"):
                break
            if s.startswith(prefix):
                out.append(s[len(prefix):].strip())
        return out

    i_up = next(i for i, ln in enumerate(lines) if RE_UP.search(ln))
    i_del = next(i for i, ln in enumerate(lines) if RE_DEL.search(ln))
    changed = grab(i_up + 1, "+")
    removed = grab(i_del + 1, "-")
    return changed, removed


def scan_ai_pkg():
    """扫 _上线包/ai 下所有文件，返回 {相对路径: 原始字节 SHA256}。"""
    base = os.path.join(AI_PKG, "ai")
    if not os.path.isdir(base):
        raise RuntimeError("找不到 %s，先跑一次 py -3 publish.py --pkg-only" % base)
    out = {}
    for dirpath, _, names in os.walk(base):
        for n in names:
            full = os.path.join(dirpath, n)
            rel = os.path.relpath(full, base).replace(os.sep, "/")
            out[rel] = sha_file(full)
    return out


def remote_norm_sha(rel):
    """服务器上某个文件抹掉 ?v= 之后的 SHA；拿不到就返回 None。"""
    cmd = ("sed -E 's/\\?v=[A-Za-z0-9]+/?v=/g' '%s' | sha256sum | cut -d' ' -f1"
           % ("ai/" + rel))
    rc, out, err = ssh("cd %s && %s" % (REMOTE_ROOT, cmd), timeout=60)
    if rc != 0:
        return None
    v = out.strip().splitlines()[0].strip() if out.strip() else ""
    return v or None


def load_state(path):
    if not os.path.isfile(path):
        return None
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


def save_state(path, data):
    os.makedirs(STATE_DIR, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2, sort_keys=True)
        f.write("\n")


# ── 部署动作 ──────────────────────────────────────────────────────────────
def remote_backup(files, tag):
    """把将被覆盖的现有文件打包备份到服务器 /www/backup/cundangdian/。"""
    exists = []
    # 只备份服务器上真实存在的（新增文件不用备）
    rc, out, err = ssh("cd %s && for f in %s; do [ -f \"$f\" ] && echo \"$f\"; done; true"
                       % (REMOTE_ROOT, " ".join("'%s'" % f for f in files)), timeout=60)
    if rc != 0:
        return None, "探测现有文件失败：%s" % (err or out).strip()
    exists = [x for x in out.splitlines() if x.strip()]
    if not exists:
        return "（无需备份，全是新文件）", None

    tar_path = "%s/%s-before.tar.gz" % (BACKUP_DIR, tag)
    cmd = ("mkdir -p %s && cd %s && tar czf %s %s && ls -l %s"
           % (BACKUP_DIR, REMOTE_ROOT, tar_path,
              " ".join("'%s'" % f for f in exists), tar_path))
    rc, out, err = ssh(cmd, timeout=180)
    if rc != 0:
        return None, "备份失败：%s" % (err or out).strip()
    return tar_path, None


def remote_verify(files, local_sha):
    """在服务器上算 sha256，与本地比。返回 (是否全一致, 明细列表)。"""
    paths = " ".join("'%s'" % f for f in files)
    rc, out, err = ssh("cd %s && sha256sum %s" % (REMOTE_ROOT, paths), timeout=120)
    if rc != 0:
        return False, ["sha256sum 执行失败：%s" % (err or out).strip()]
    got = {}
    for ln in out.splitlines():
        parts = ln.strip().split(None, 1)
        if len(parts) == 2:
            got[parts[1].strip().lstrip("./")] = parts[0]
    diffs = []
    for f in files:
        if got.get(f) != local_sha.get(f):
            diffs.append("%s：线上 %s… / 本地 %s…"
                         % (f, (got.get(f) or "缺失")[:12], (local_sha.get(f) or "缺失")[:12]))
    return (not diffs), diffs


def upload_stream(src_dir, files, remote_root=None):
    """tar 流一次传完：tar czf - -C src files | ssh 'tar xzf - -C REMOTE_ROOT'。

    files 是相对 src_dir 的路径；remote_root 默认站点根目录，AI 站传 ai/ 时
    仍然解到网站根（因为包里路径本身就是 ai/xxx）。
    """
    remote_root = remote_root or REMOTE_ROOT
    tar_exe = r"C:\Windows\System32\tar.exe" if os.name == "nt" else (shutil.which("tar") or "tar")
    tar_cmd = [tar_exe, "czf", "-", "-C", src_dir] + files

    # 解包后把那几个文件交给 www:www（nginx 以 www 身份读，属主不对会 403）。
    # 注意必须 cd 到站点根再 chown，否则相对路径是相对 root 用户的家目录，
    # chown 会静默失败、文件留在 root:root（2026-11-19 实测踩到）。
    owner_cmd = " && ".join("chown www:www '%s'" % f for f in files[:200])
    remote_cmd = "cd %s && tar xzf - -C %s && %s && echo UPLOADED" % (
        remote_root, remote_root, owner_cmd)

    ssh_cmd = ["ssh", "-i", SSH_KEY,
               "-o", "BatchMode=yes",
               "-o", "StrictHostKeyChecking=accept-new",
               "-o", "ConnectTimeout=15",
               HOST, remote_cmd]

    p_tar = subprocess.Popen(tar_cmd, stdout=subprocess.PIPE,
                             stderr=subprocess.PIPE)
    p_ssh = subprocess.Popen(ssh_cmd, stdin=p_tar.stdout,
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    p_tar.stdout.close()
    try:
        out, err = p_ssh.communicate(timeout=600)
    except subprocess.TimeoutExpired:
        p_ssh.kill()
        p_tar.kill()
        return "上传超时（10 分钟）"
    p_tar.wait(timeout=60)

    tar_err = p_tar.stderr.read().decode("utf-8", "replace")
    if p_tar.returncode not in (0, None):
        return "打包端失败（%d）：%s" % (p_tar.returncode, tar_err[:400])
    if p_ssh.returncode != 0:
        return "服务器解包失败（%d）：%s" % (
            p_ssh.returncode, (err or out).decode("utf-8", "replace")[:400])
    return None


def remote_delete(removed, dry_run=False):
    if not removed:
        return None
    if dry_run:
        return None
    cmd = "cd %s && rm -f %s && echo DONE" % (
        REMOTE_ROOT, " ".join("'%s'" % f for f in removed))
    rc, out, err = ssh(cmd, timeout=120)
    if rc != 0 or "DONE" not in out:
        return "删除失败：%s" % (err or out).strip()
    return None


def rollback(tar_path, files):
    say("  ⚠ 开始回滚：把备份解回站点根目录")
    # 只 chown 恢复的那几个文件，绝不 chown -R 整个站点根：
    # 宝塔会放一个 .user.ini，属主/属性受保护，chown -R 会报
    # 「changing ownership of './.user.ini': Operation not permitted」并让整条命令失败
    # （2026-11-19 实测踩到，文件其实已恢复但被判成回滚失败）。
    owner = " ; ".join("chown www:www '%s'" % f for f in files[:200])
    rc, out, err = ssh("cd %s && tar xzf %s && { %s ; true ; } && echo ROLLED"
                       % (REMOTE_ROOT, tar_path, owner), timeout=300)
    if rc == 0 and "ROLLED" in out:
        say("  回滚完成，线上文件已恢复成传之前的样子")
        logline("回滚完成：" + tar_path)
        return True
    say("  ！回滚失败：%s" % (err or out).strip())
    say("  ！备份还在服务器上：%s，请手动解压" % tar_path)
    logline("回滚失败：%s / %s" % (tar_path, (err or out).strip()[:200]))
    return False


# ── 两条腿 ────────────────────────────────────────────────────────────────
def deal_item_keys():
    """把 deals.json 每条换算成稳定键：优先 url，没有就 name+src。"""
    try:
        with open(DEAL_DATA, "r", encoding="utf-8") as f:
            d = json.load(f)
    except Exception as e:
        return None, "读不到 data/deals.json（%s）" % e
    keys = set()
    for _name, arr in (d.get("sections") or {}).items():
        for it in (arr or []):
            if not isinstance(it, dict):
                continue
            k = (it.get("url") or "").strip()
            if not k:
                k = "%s|%s" % ((it.get("name") or "").strip(), (it.get("src") or "").strip())
            if k and k != "|":
                keys.add(k)
    return keys, None


def save_deal_baseline(keys, pending):
    """保存条目基线；pending=True 表示页面已部署但推送还没完成。"""
    os.makedirs(STATE_DIR, exist_ok=True)
    with open(STATE_DEAL, "w", encoding="utf-8") as f:
        json.dump({"updated": now(), "keys": sorted(keys), "pending": bool(pending)},
                  f, ensure_ascii=False, indent=1)


def mark_deal_push_pending(old):
    """失败时保留旧条目基线，只记下待重试标记。"""
    try:
        save_deal_baseline(old, True)
    except Exception as e:
        logline("IndexNow 待重试标记写入失败：%s" % e)


def push_deal_indexnow(dry_run=False):
    """采集轮部署成功后调。新增了史低条目才推，一条没新增就不吱声。

    为什么不用文件变化判定：week/index.html 与 week/pc/index.html 每天
    价格一动就变，天天推等于给引擎发噪声，真正的新页面反而排在队尾。

    只有本轮页面全部推送成功才推进基线；失败或部分成功保留旧基线，
    下一轮继续重试。没有任何文件要部署时也会重试上次未完成的推送。
    """
    cur, err = deal_item_keys()
    if err:
        logline("IndexNow 跳过：" + err)
        return "IndexNow 跳过：" + err

    old = None
    if os.path.exists(STATE_DEAL):
        try:
            with open(STATE_DEAL, "r", encoding="utf-8") as f:
                old = set(json.load(f).get("keys") or [])
        except Exception:
            old = None
    if old is None:
        if not dry_run:
            save_deal_baseline(cur, False)
        msg = "IndexNow：首次记基线 %d 条，本轮不推" % len(cur)
        say("  " + msg)
        logline(msg)
        return msg

    fresh = cur - old
    if not fresh:
        msg = "IndexNow：没有新增史低条目（共 %d 条未变），不推" % len(cur)
        say("  " + msg)
        logline(msg)
        return msg

    if dry_run:
        msg = "IndexNow[试跑]：新增 %d 条，会推 %d 个页面" % (len(fresh), len(DEAL_PAGES))
        say("  " + msg)
        logline(msg)
        return msg

    ok = 0
    try:
        sys.path.insert(0, HERE)
        import indexnow_push as inw
        base = inw.domain()
        urls = [base + p for p in DEAL_PAGES]
        ok = inw.push(urls, base, False)
        inw.log_line("采集轮：新增 %d 条史低，推 %d 个页面，成功 %d 条"
                     % (len(fresh), len(urls), ok))
    except Exception as e:
        mark_deal_push_pending(old)
        msg = "IndexNow 推送失败（不影响部署，不写基线，下一轮重试）：%s" % e
        say("  ！" + msg)
        logline(msg)
        return msg

    if ok != len(urls):
        mark_deal_push_pending(old)
        msg = "IndexNow 推送未完成（成功 %d/%d 条），不写基线，下一轮重试（不影响部署）" % (ok, len(urls))
        say("  ！" + msg)
        logline(msg)
        return msg

    save_deal_baseline(cur, False)
    msg = "IndexNow：新增 %d 条史低，推 %d 个页面（成功 %d 条）" % (len(fresh), len(DEAL_PAGES), ok)
    say("  " + msg)
    logline(msg)
    return msg


def run_deal_indexnow(dry_run):
    """调用推送入口；意外异常只记日志，绝不让采集部署回滚。"""
    if os.environ.get("DEPLOY_SKIP_INDEXNOW") == "1":
        say("  IndexNow：按 DEPLOY_SKIP_INDEXNOW=1 跳过")
        return ""
    try:
        return push_deal_indexnow(dry_run)
    except Exception as e:
        msg = "IndexNow 异常（已忽略）：%s" % e
        logline(msg)
        return msg


def do_deal(dry_run):
    say("── 主站 · 史低采集数据 ──")
    folder = newest_deal_folder()
    if not folder:
        say("  没有找到「待上传-*」目录（本轮数据没变化，或采集没跑）")
        msg = "无待上传目录"
        # 上一轮可能部署成功但 IndexNow 失败；没有新文件也要重试。
        # 只有 pending 标记才能证明上次页面已部署，避免把未部署的新数据误推。
        state = load_state(STATE_DEAL)
        if state and state.get("pending") is True:
            extra = run_deal_indexnow(dry_run)
            if extra:
                msg += "；" + extra
        return 0, msg

    say("  清单目录：%s" % folder)
    changed, removed = parse_deal(folder)
    say("  要传 %d 个 / 要删 %d 个" % (len(changed), len(removed)))
    for p in changed:
        say("    + " + p)
    for p in removed:
        say("    - " + p)

    ok, why = gate_deal(changed, removed)
    say("  闸门：" + why)
    if not ok:
        say("  → 本轮不自动传。请按老办法手动传包（这些改动不是采集数据）。")
        return 2, why

    if not changed and not removed:
        say("  没有要传的文件")
        # 页面已经在线；若上一轮推送失败，这时正是补推时机。
        extra = run_deal_indexnow(dry_run)
        msg = "无变化"
        if extra:
            msg += "；" + extra
        return 0, msg

    local_sha = {}
    stale = []
    for rel in changed:
        p = os.path.join(folder, rel.replace("/", os.sep))
        if not os.path.isfile(p):
            say("  ！清单里有但目录里没有：%s" % rel)
            return 1, "清单与文件不一致"
        local_sha[rel] = sha_file(p)
        # 陈旧检查：待上传目录里的副本必须与当前 dist 里的一致。
        # 否则说明这个目录是好几轮之前留下的，传上去会把线上回退成旧版本。
        # 方案 B：html/xml 用抹掉日期后的 SHA，避免跨天页脚/时间戳误报过期。
        cur = os.path.join(ROOT, "dist", rel.replace("/", os.sep))
        if os.path.isfile(cur) and norm_deal_sha(cur) != norm_deal_sha(p):
            stale.append(rel)
    if stale:
        say("  ！这个待上传目录已经过期（%d 个文件与当前 dist 不一致）：" % len(stale))
        for s in stale[:6]:
            say("    · " + s)
        say("  → 不传。过期目录传上去会把线上退成旧版本。")
        say("     这不是故障：多半是上一轮的目录留在这儿、而本轮采集没有新数据。")
        return 2, "待上传目录已过期（跳过）"

    if dry_run:
        say("  [dry-run] 不动服务器。正式跑会：备份 → tar 流上传 → 校验 → 删旧文件")
        return 0, "dry-run"

    tag = stamp()
    bk, err = remote_backup(changed, tag)
    if err:
        say("  ！" + err)
        say("  → 没有备份就不传（红线：必须先备份成功）")
        return 1, err
    say("  备份：%s" % bk)

    say("  开始上传 %d 个文件…" % len(changed))
    err = upload_stream(folder, changed)
    if err:
        say("  ！上传失败：" + err)
        if bk and bk.startswith("/"):
            rollback(bk, changed)
        return 1, err

    say("  校验线上 SHA256…")
    same, diffs = remote_verify(changed, local_sha)
    if not same:
        say("  ！校验不一致：")
        for d in diffs[:10]:
            say("    · " + d)
        if bk and bk.startswith("/"):
            rollback(bk, changed)
        return 1, "校验不一致"

    say("  校验通过：%d 个文件线上与本地逐字节一致" % len(changed))

    if removed:
        if os.environ.get("DEPLOY_NO_DELETE") == "1":
            say("  跳过删除 %d 个旧文件（DEPLOY_NO_DELETE=1，保留远端文件）" % len(removed))
        else:
            err = remote_delete(removed)
            if err:
                say("  ！" + err)
                return 1, err
            say("  已删除 %d 个旧文件" % len(removed))

    msg = "主站部署成功：传 %d / 删 %d（备份 %s）" % (len(changed), len(removed), tag)
    say("  " + msg)
    logline(msg)

    # 传成功了才推：推早了引擎抓到的是旧内容。推失败不回滚站点，只记日志。
    extra = run_deal_indexnow(dry_run)
    if extra:
        msg = msg + "；" + extra
    return 0, msg


def do_ai(dry_run, init_state=False):
    say("── 附加采集腿 · 未启用 ──")
    if not AI_ENABLED:
        return 2, "未启用"
    cur = scan_ai_pkg()
    say("  包内文件 %d 个" % len(cur))

    state = load_state(STATE_AI)
    if state is None or init_state:
        if dry_run:
            say("  [dry-run] 还没有基线记录。正式跑会先记基线（本轮不传）。")
            return 0, "无基线(dry-run)"
        save_state(STATE_AI, cur)
        say("  首次运行：已记录当前 %d 个文件为基线，本轮不传。" % len(cur))
        say("  下次采集数据变化后，只传变化的那几个数据文件。")
        logline("AI 基线初始化：%d 个文件" % len(cur))
        return 0, "基线初始化"

    changed = sorted([r for r, h in cur.items() if state.get(r) != h])
    gone = sorted([r for r in state if r not in cur])
    if not changed and not gone:
        say("  与上次部署相比没有变化，不用传")
        return 0, "无变化"

    say("  变化 %d 个 / 包内消失 %d 个" % (len(changed), len(gone)))
    for r in changed:
        say("    + " + r)
    for r in gone:
        say("    - " + r)

    # index.html 特殊处理：publish.py 每轮把 ?v= 版本号写进它，SHA 必变。
    # 只要「抹掉 ?v= 之后」与线上一致，就说明只是换了版本号（数据轮），
    # 可以自动传，而且**必须传**——不传浏览器会按缓存继续跑旧数据。
    # 抹掉 ?v= 后仍不一致，才是真的改了页面结构 → 改版轮，拦下。
    index_ok = False
    if "index.html" in changed:
        local_norm = norm_html_sha(os.path.join(AI_PKG, "ai", "index.html"))
        remote_norm = remote_norm_sha("index.html")
        if dry_run and remote_norm is None:
            say("  index.html：只读探测，拿不到线上内容，按「只换版本号」处理")
            index_ok = True
        elif remote_norm is None:
            say("  index.html：读不到线上现状，保守起见按改版轮处理")
        elif remote_norm == local_norm:
            say("  index.html：抹掉 ?v= 后与线上完全一致 → 只是换了数据版本号，放行")
            index_ok = True
        else:
            say("  index.html：抹掉 ?v= 后仍与线上不同 → 页面结构真改了")

    ok, why = gate_ai(changed + gone, index_ok=index_ok)
    say("  闸门：" + why)
    if not ok:
        say("  → 本轮不自动传（index.html 结构 / css / 图标变了 = 改版轮，请手动传包）。")
        return 2, why

    if index_ok:
        say("  index.html 会一起传——不传的话浏览器会按 12 小时缓存继续跑旧数据（2026-11-17 踩过）。")

    local_sha = {r: cur[r] for r in changed}

    if dry_run:
        say("  [dry-run] 不动服务器。正式跑会：备份 → tar 流上传 → 校验 → 更新基线")
        return 0, "dry-run"

    tag = stamp()
    bk, err = remote_backup(["ai/" + r for r in changed], tag)
    if err:
        say("  ！" + err)
        say("  → 没有备份就不传")
        return 1, err
    say("  备份：%s" % bk)

    say("  开始上传 %d 个文件…" % len(changed))
    # 包内路径是 data/xxx，服务器上要落到 /ai/data/xxx，所以 -C 用 _上线包 根、
    # 文件列表加 ai/ 前缀
    err = upload_stream(AI_PKG, ["ai/" + r for r in changed])
    if err:
        say("  ！上传失败：" + err)
        if bk and bk.startswith("/"):
            rollback(bk, changed)
        return 1, err

    say("  校验线上 SHA256…")
    same, diffs = remote_verify(["ai/" + r for r in changed],
                               {"ai/" + r: h for r, h in local_sha.items()})
    if not same:
        say("  ！校验不一致：")
        for d in diffs[:10]:
            say("    · " + d)
        if bk and bk.startswith("/"):
            rollback(bk, changed)
        return 1, "校验不一致"

    say("  校验通过：%d 个文件线上与本地逐字节一致" % len(changed))

    save_state(STATE_AI, cur)

    msg = "AI 站部署成功：传 %d（备份 %s）" % (len(changed), tag)
    say("  " + msg)
    logline(msg)
    return 0, msg


# ── 入口 ──────────────────────────────────────────────────────────────────
def main():
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass

    ap = argparse.ArgumentParser()
    ap.add_argument("--leg", choices=["deal", "ai", "all"], default="all")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--init-state", action="store_true")
    a = ap.parse_args()

    say("=== 采集数据自动部署 %s%s ===" % (
        now(), "（dry-run 不动服务器）" if a.dry_run else ""))
    say("站点根目录：%s" % REMOTE_ROOT)
    say("")

    ok, info = ssh_probe()
    if not ok:
        say("！SSH 连不上：%s" % info)
        say("  检查私钥 %s、服务器是否在跑、公钥是否还在 authorized_keys 里" % SSH_KEY)
        logline("FAILED：SSH 连不上（%s）" % info)
        if not a.dry_run:
            stamp_handover(a.leg, "failed", "SSH 连接失败，未写入服务器")
        return 1
    say("SSH 正常：%s" % info)
    say("")

    results = []
    if a.leg in ("deal", "all"):
        rc, msg = do_deal(a.dry_run)
        results.append(("主站", rc, msg))
        say("")
    if a.leg == "ai" or (a.leg == "all" and AI_ENABLED):
        rc, msg = do_ai(a.dry_run, a.init_state)
        results.append(("附加采集", rc, msg))
        say("")

    say("=== 汇总 ===")
    worst = 0
    for name, rc, msg in results:
        label = {0: "成功", 1: "失败", 2: "跳过（改版轮）"}.get(rc, "返回码 %d" % rc)
        say("  %s：%s —— %s" % (name, label, msg))
        worst = max(worst, rc)

    if worst == 2:
        say("")
        say("  有改版轮改动被拦下，那是设计如此：改文章/改样式请手动传包。")

    if not a.dry_run:
        status = "success" if worst == 0 else ("skipped" if worst == 2 else "failed")
        detail = "；".join(msg for _, _, msg in results) or "没有执行任何部署腿"
        actual_leg = "deal" if a.leg == "all" and not AI_ENABLED else a.leg
        stamp_handover(actual_leg, status, detail)

    say("")
    say("日志：%s" % LOG)
    return worst


if __name__ == "__main__":
    sys.exit(main())
