# -*- coding: utf-8 -*-
"""改文章 / 改页面后 → 重新生成 + 验收 + 打两个发布包 + 通知搜索引擎。

双击「改文章后发布.bat」即可。做五件事：
  1) node _verify/build.cjs   重新生成 dist（读当前最新的 data/，含最新采集数据）
  2) node _verify/check.cjs   验收，没全绿就停
  3) 打两个包，都放进「网站版本\\」：
       dist-主站-<时间>.zip      ← dist 全部内容，解压到网站根目录
       dist-AI子站-<时间>.zip    ← AI 子站，解压到网站根目录（内含 ai/ 前缀）
  4) 写文件清单 + 抽验基线
  5) IndexNow 推「相对上一版包真的变了」的页面（见下面「为什么按 diff 推」）

为什么主站包不含 /ai/、AI 子站要单独一个包：
  /ai/ 是独立二级站，走自己的增量包更新。主站发布包如果带上旧 ai/，
  反而可能把服务器上较新的 ai 数据覆盖倒退。所以主站包里绝不放 ai/，
  + 上传时「覆盖同名、不删多余」→ 服务器上的 /ai/ 原封不动。
  AI 子站单独打一个包（内含 ai/ 前缀，解压到网站根目录即落到 /ai/），
  这样两个包都在「网站版本」里，站长不用再去 AI 项目目录翻。

  ★ 两个包互相独立：主站包永远不含 ai/，AI 包永远不含主站文件。
    只改主站就只传主站包，AI 的采集数据不会被冲掉；反之亦然。

为什么按 diff 推 IndexNow：
  全量推 1070 条等于让引擎重抓一堆没变的页，浪费抓取预算，真更新反而排队。
  这里先记下打包前最新的那版 zip 当基线，打完包让 indexnow_push.py
  用「正文签名」比对（页脚站数、?v= 版本号这类全站每天都变的都排掉），
  只推正文真变了的页和引用到新图的页。图片优先于推送——key 文件早在线上。

任何一步失败都不产出 zip，线上不受影响。不上传、不 commit。
推送失败不影响包（包已经打好了），只提示手动补推。
加 --no-push 参数可跳过推送（只想出包时用）。
"""
import datetime
import hashlib
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

SITE = Path(r"F:\AI\网站\网站项目")
DIST = SITE / "dist"
OUT = SITE / "网站版本"

# AI 子站的「上线包」目录（由 AI 项目 publish.py --pkg-only 组装出来）
# 里面有 index.html / data/ / assets/，没有 ai/ 前缀，压缩时要自己加上。
AI_PKG = Path(r"F:\AI\AI羊毛DEMO\_上线包\ai")

# AI 子站的线上落点与 SSH（跟 _verify\_deploy.py 用同一把钥匙、同一个目录）
SSH_KEY = r"C:\Users\chaoxi\.ssh\cundangdian_deploy"
SSH_HOST = "root@39.96.82.205"
REMOTE_ROOT = "/www/wwwroot/www.cundangdian.com"
REMOTE_AI = REMOTE_ROOT + "/ai"


def say(*a):
    print(*a, flush=True)


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def run(cmd, cwd, env=None):
    e = dict(os.environ)
    e["PYTHONIOENCODING"] = "utf-8"
    if env:
        e.update(env)
    say("  > " + " ".join(str(c) for c in cmd))
    p = subprocess.run(cmd, cwd=str(cwd), env=e, stdout=subprocess.PIPE,
                       stderr=subprocess.STDOUT, encoding="utf-8", errors="replace")
    for line in (p.stdout or "").splitlines()[-15:]:
        say("    " + line)
    return p.returncode, (p.stdout or "")


def newest_package():
    """打包之前先抓「当前最新的那版包」当 IndexNow 的对比基线。"""
    cands = sorted(OUT.glob("dist-主站-*.zip"), key=lambda p: p.name)
    return cands[-1] if cands else None


def ai_fingerprint():
    """把 AI 上线包目录算成一整串内容指纹，用来判断这一轮 AI 站到底变没变。

    为什么要这个（2026-11-21 站长原话「以后AI没改就不用打包AI包」）：
      build.js 只生成主站，AI 站走自己的 publish.py，两边完全独立。
      改一篇主站文章也会把 AI 目录原样再压一遍，产出与上一版一模一样的 zip，
      站长白下载一次、还要判断该不该传。所以先比指纹，没变直接跳过。
    指纹口径：相对路径 + 字节数 + 内容 sha256，按路径排序拼成一串再哈希。
    """
    if not AI_PKG.is_dir():
        return None
    parts = []
    for p in sorted(AI_PKG.rglob("*")):
        if p.is_file():
            parts.append("%s\t%d\t%s" % (p.relative_to(AI_PKG).as_posix(),
                                         p.stat().st_size, sha256(p)))
    return hashlib.sha256("\n".join(parts).encode("utf-8")).hexdigest() if parts else None


def ssh(cmd, timeout=60):
    """在服务器上跑一条命令，返回 (退出码, stdout)。连不上就 (255, "")。"""
    p = subprocess.run(
        ["ssh", "-i", SSH_KEY,
         "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new",
         "-o", "ConnectTimeout=15", SSH_HOST, cmd],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        encoding="utf-8", errors="replace", timeout=timeout)
    return p.returncode, p.stdout or ""


def remote_ai_shas():
    """服务器上 /ai/ 每个文件的 SHA256，{相对路径: sha}。拿不到就返回 None。

    为什么拿线上比、而不是拿「上一次打的包」比（2026-11-21 站长要求「一样就不生成」）：
      AI 站前面两条腿（publish.py / deal_hub）每天 19:00 会自己采数据、自己 SSH 传到线上，
      所以线上 /ai/data/* 经常比上一版 zip 新。拿「上一次打的包」当基准，每天都会判出变化、
      打出一个线上早就有了的包，等于没解决问题。**跟线上比才是真口径。**
    """
    rc, out = ssh("cd %s && find . -type f -print0 | sort -z | xargs -0 sha256sum "
                  "| sed 's|  \\./|  |'" % REMOTE_AI)
    if rc != 0:
        return None
    m = {}
    for line in out.splitlines():
        parts = line.strip().split("  ", 1)
        if len(parts) == 2 and len(parts[0]) == 64:
            m[parts[1].strip()] = parts[0]
    return m or None


def stamp_ai_pkg(stamp, force=False):
    # 2026-11-22 站长拍板 /ai/ 整站下线（线上目录已删、nginx 301 到首页），
    # 主站轮不再打 AI 包；与 _verify/_deploy.py 的 AI_ENABLED=False 同口径。
    say("[跳过] AI 子站已下线，本轮不出 AI 包。")
    return None
    """把 AI 子站的上线包压成 dist-AI子站-<stamp>.zip 放进 网站版本\\。

    目录结构：AI_PKG/index.html、AI_PKG/data/*、AI_PKG/assets/*，
    压进 zip 时统一加 ai/ 前缀 —— 站长解压到网站根目录，就正好落到 /ai/。
    没装 AI 包（目录不存在）不算错误，只提示跳过。
    AI 目录与上次打包时一模一样（指纹相同）也跳过，不产生空跑包。
    """
    if not AI_PKG.is_dir():
        say("[跳过] 没找到 AI 上线包目录：%s" % AI_PKG)
        say("       只出主站包。要出 AI 包：cd F:\\AI\\AI羊毛DEMO && py -3 publish.py --pkg-only")
        return None

    fp = ai_fingerprint()
    if not fp:
        say("[跳过] AI 上线包目录是空的：%s" % AI_PKG)
        return None

    # 跟服务器上 /ai/ 现在的内容比：一模一样就不打（站长 2026-11-21 要求）
    local = {}
    for p in sorted(AI_PKG.rglob("*")):
        if p.is_file():
            local[p.relative_to(AI_PKG).as_posix()] = sha256(p)
    remote = None if force else remote_ai_shas()
    if remote:
        only_local = sorted(set(local) - set(remote))
        only_remote = sorted(set(remote) - set(local))
        diff = sorted(k for k in set(local) & set(remote) if local[k] != remote[k])
        if not only_local and not only_remote and not diff:
            say("[跳过] 线上 /ai/ 跟这一轮的 AI 目录逐字节一样，不打 AI 包（省得白传一次）")
            say("       只改主站时这是正常的；要强制出包加 --force-ai")
            return None
        say("[i] AI 站相对线上有变化：改动 %d 个、新增 %d 个、线上多出 %d 个" %
            (len(diff), len(only_local), len(only_remote)))
    elif force:
        say("[i] --force-ai：跳过与线上的比对，直接出包")
    else:
        say("[i] 连不上服务器，没法确认线上 /ai/ 是否已是最新，照常出包（宁可多给一个包）")

    files = []
    for p in sorted(AI_PKG.rglob("*")):
        if p.is_file():
            files.append((p, "ai/" + p.relative_to(AI_PKG).as_posix()))

    zpath = OUT / ("dist-AI子站-%s.zip" % stamp)
    manifest = []
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p, arc in files:
            z.write(p, arc)
            manifest.append("%s\t%d\t%s" % (arc, p.stat().st_size, sha256(p)))
    (OUT / ("文件清单-AI子站-%s.txt" % stamp)).write_text(
        "相对路径\t字节\tSHA256\n" + "\n".join(manifest), encoding="utf-8")

    m = {l.split("\t")[0]: l.split("\t") for l in manifest if len(l.split("\t")) == 3}
    keys = ["ai/index.html", "ai/data/items.json", "ai/data/items.js", "ai/data/gh.js"]
    baseline = ["路径\t字节\tSHA256（上传后逐字节比对）"]
    for k in keys:
        baseline.append("\t".join(m[k]) if k in m else "%s\t缺失" % k)
    (OUT / ("抽验基线-AI子站-%s.txt" % stamp)).write_text(
        "\n".join(baseline) + "\n", encoding="utf-8")

    idx = AI_PKG / "index.html"
    say("[ok] AI 包已生成：%s" % zpath)
    say("[ok] %d 个文件 / %.2f MB / ai/index.html %s B" %
        (len(files), zpath.stat().st_size / 1048576,
         idx.stat().st_size if idx.is_file() else "缺失"))
    return zpath


def main():
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass

    no_push = "--no-push" in sys.argv[1:]

    # --force-ai：连不上服务器、或者线上确实一样但你就是想再出一个包时用
    force_ai = "--force-ai" in sys.argv[1:]

    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M")
    say("=" * 60)
    say("改文章 / 改页面 → 重新生成 + 验收 + 打主站发布包 + 推送")
    say("项目：%s" % SITE)
    say("时间：%s" % datetime.datetime.now().isoformat(timespec="seconds"))
    say("=" * 60)

    if not (SITE / "_verify" / "build.cjs").is_file():
        say("[停] 找不到 _verify/build.cjs")
        return 1

    # 0) 记下基线包（必须在打包之前抓，否则会拿新包自己跟自己比）
    prev_zip = newest_package()
    if prev_zip:
        say("\n[0/4] IndexNow 对比基线：%s" % prev_zip.name)
    else:
        say("\n[0/4] 没有历史包，本次跳过 IndexNow 推送（可之后手动 --all 全量推）")

    # 1) build
    say("\n[1/4] 重新生成 dist（读当前最新 data，含最新采集数据）")
    rc, out = run(["node", "_verify/build.cjs"], SITE, {"SKIP_LINKCHECK": "1"})
    m = re.search(r"错误\s+(\d+)", out)
    errs = int(m.group(1)) if m else -1
    if errs != 0:
        say("[停] build 报告 %d 个错误（或没读到错误数），未打包。" % errs)
        say("     请按上面报错处理后重试；dist 可能未更新，线上不受影响。")
        return 1
    if not (DIST / "index.html").is_file():
        say("[停] build 后没找到 dist/index.html，未打包。")
        return 1
    say("[ok] build 完成，dist 已更新")

    # 2) check
    say("\n[2/4] 验收（check.cjs 全绿才继续）")
    rc, chk = run(["node", "_verify/check.cjs"], SITE)
    if rc != 0 or "有断言没过" in chk:
        say("[停] 验收没全绿，未打包。请按上面失败项处理后重试。")
        return 1
    say("[ok] 验收全绿")

    # 3) pack — 主站包 + AI 子站包，两个都放进「网站版本」
    say("\n[3/4] 打发布包（主站包不含 /ai/；AI 子站单独一个包）")
    files = []
    for p in sorted(DIST.rglob("*")):
        if p.is_file():
            files.append((p, p.relative_to(DIST).as_posix()))
    if not files:
        say("[停] dist 里没有文件，未打包。")
        return 1

    manifest = []
    zpath = OUT / ("dist-主站-%s.zip" % stamp)
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p, arc in files:
            z.write(p, arc)
            manifest.append("%s\t%d\t%s" % (arc, p.stat().st_size, sha256(p)))
    (OUT / ("文件清单-主站-%s.txt" % stamp)).write_text(
        "相对路径\t字节\tSHA256\n" + "\n".join(manifest), encoding="utf-8")

    keys = ["index.html", "sitemap.xml", "rss.xml", "search-index.json",
            "c/deals/index.html", "week/index.html", "week/pc/index.html",
            "blog/c/site/index.html", "tools/index.html"]
    m = {}
    for line in manifest:
        parts = line.split("\t")
        if len(parts) == 3:
            m[parts[0]] = (parts[1], parts[2])
    baseline = ["路径\t字节\tSHA256（上传后逐字节比对）"]
    for k in keys:
        baseline.append("%s\t%s" % (k, "\t".join(m[k])) if k in m else "%s\t缺失" % k)
    (OUT / ("抽验基线-主站-%s.txt" % stamp)).write_text(
        "\n".join(baseline) + "\n", encoding="utf-8")

    size = (DIST / "index.html").stat().st_size
    say("[ok] 包已生成：%s" % zpath)
    say("[ok] %d 个文件 / %.2f MB / 首页 %d B" %
        (len(files), zpath.stat().st_size / 1048576, size))

    # 3b) 顺带把 AI 子站也打一个包（没有 AI 包、或 AI 目录这一轮没变，就只出主站包，不算失败）
    ai_zip = stamp_ai_pkg(stamp, force=force_ai)

    # 4) IndexNow
    say("\n[4/4] IndexNow 推送（只推相对上一版真的变了的页面）")
    if no_push:
        say("[跳过] 参数 --no-push，只出包不推送。")
    elif not prev_zip:
        say("[跳过] 没有基线包可比。要全量推：py -3 _verify\\indexnow_push.py --all")
    else:
        rc, _ = run([sys.executable, "_verify/indexnow_push.py",
                     "--prev", str(prev_zip)], SITE)
        if rc != 0:
            say("[提示] 推送没成功，但包已经打好了、不受影响。")
            say("       可稍后手动重试：py -3 _verify\\indexnow_push.py --prev \"%s\"" % prev_zip)
            say("       或全量：py -3 _verify\\indexnow_push.py --all")

    say("")
    say("=" * 60)
    say("接下来手动上传（包在 网站版本\\ 里）：")
    say("")
    say("【1】主站包  %s" % zpath.name)
    say("     解压 → 全部内容覆盖到网站根目录（就是放 index.html 那层）")
    say("     里面没有 ai/，服务器上的 AI 子站原封不动")
    say("")
    if ai_zip:
        say("【2】AI 子站包  %s" % ai_zip.name)
        say("     解压 → 同样覆盖到网站根目录（包内自带 ai/ 前缀，会自动落到 /ai/）")
        say("     AI 站这次有改动，要单独传一次")
    else:
        say("【2】AI 子站包  这次没有（线上 /ai/ 已经是最新的，不用传）")
        say("     只改主站时正常就是这样：AI 站自己的采集每天 19:00 已经传过一遍了。")
        say("     真要重新出一个 AI 包：加参数 --force-ai 再跑一次")
    say("")
    say("上传都记住：覆盖同名、不删多余文件（千万别先清空根目录）")
    say("传完浏览器 Ctrl+F5 强刷")
    say("")
    pending = OUT / "待推IndexNow.txt"
    if pending.is_file():
        say("传完、确认新页面能打开之后，再双击：")
        say("  F:\\AI\\网站\\上传后推送IndexNow.bat")
        say("  这一版新加的页面打包时线上还没有，刚才故意没推（推了引擎抓到 404）。")
        say("  清单在：网站版本\\待推IndexNow.txt")
        say("")
    say("IndexNow 记录：网站版本\\indexnow-推送记录.txt")
    say("=" * 60)
    return 0


if __name__ == "__main__":
    sys.exit(main())
