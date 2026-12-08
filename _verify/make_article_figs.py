# -*- coding: utf-8 -*-
"""文章内配图生成器（示意图）。

和 make_covers.py 同一套像素风：浅底 + 8px 网格 + 12px 边框 + 像素字体。
只画「文字说不清的位置和方向」——三角标在哪、内存插哪两条、跳线怎么认。
真实界面截图不由这个脚本产出。

用法：
    python make_article_figs.py            重绘全部
    python make_article_figs.py cpu        只重绘某一张
"""
import os
import sys
import importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))

_spec = importlib.util.spec_from_file_location("mc", os.path.join(HERE, "make_covers.py"))
mc = importlib.util.module_from_spec(_spec)
# make_covers 的 __main__ 段不会执行（不是以 __main__ 导入），可以直接复用画布工具
_spec.loader.exec_module(mc)

from PIL import Image, ImageDraw

W, H = 1200, 640
OUT_FIG = os.path.join(HERE, "..", "content", "blog", "images")

WHITE = mc.WHITE
# 示意图里唯一的「警告色」：设备管理器的黄色感叹号。主题色只有青/靛蓝，看不出是警告。
AMBER = (222, 154, 34)


def canvas(cat="guide"):
    """换到指定配色，画一张带网格的底。"""
    mc.use_theme(cat)
    return mc.bg()


def title(im, text, note=""):
    """图左上角的主标题与右下角的小注释。"""
    mc.paste_text(im, text, (72, 56), 3, mc.TEAL_DARK)
    if note:
        mc.paste_text(im, note, (72, H - 92), 2, mc.NOTE)


def label(im, text, xy, scale=2, color=None):
    mc.paste_text(im, text, xy, scale, color or mc.TEAL_DARK)


def arrow_h(d, x, y, length=90):
    """水平箭头，从左指向右。"""
    d.rectangle([x, y - 4, x + length - 22, y + 4], fill=mc.TEAL)
    d.polygon([
        (x + length - 26, y - 20),
        (x + length, y),
        (x + length - 26, y + 20),
    ], fill=mc.TEAL)


def arrow_v(d, x, y, length=70):
    """竖直箭头，从上指向下。"""
    d.rectangle([x - 4, y, x + 4, y + length - 22], fill=mc.TEAL)
    d.polygon([
        (x - 20, y + length - 26),
        (x, y + length),
        (x + 20, y + length - 26),
    ], fill=mc.TEAL)


def tri(d, x, y, size=34, color=None):
    """实心三角标（CPU 防呆用的那个角标）。"""
    d.polygon([(x, y + size), (x + size, y + size), (x, y)], fill=color or mc.TEAL)


# ---------------- 装机文 ----------------

def fig_cpu(name):
    """CPU 三角标与插槽三角标怎么对。"""
    im = canvas("guide")
    d = ImageDraw.Draw(im)
    title(im, "装 CPU：三角对三角", "方向反了硬塞会弯针，弯了基本救不回来")

    # 左边：CPU 底面
    mc.box(d, 96, 150, 380, 300)
    label(im, "CPU 底面", (120, 176), 2, mc.TEAL)
    tri(d, 150, 250)
    label(im, "三角标", (196, 268), 2, mc.TEAL)
    # 两个半圆缺口（画成内凹的圆）
    d.ellipse([300, 210, 340, 250], fill=WHITE, outline=mc.TEAL, width=6)
    d.ellipse([300, 350, 340, 390], fill=WHITE, outline=mc.TEAL, width=6)
    label(im, "半圆缺口", (252, 410), 2, mc.NOTE)

    arrow_h(d, 512, 300, 130)

    # 右边：主板插槽
    mc.box(d, 676, 150, 380, 300)
    label(im, "主板插槽", (700, 176), 2, mc.TEAL)
    tri(d, 730, 250)
    label(im, "三角标", (776, 268), 2, mc.TEAL)
    d.rectangle([880, 220, 906, 246], fill=mc.TEAL_DARK)
    d.rectangle([880, 360, 906, 386], fill=mc.TEAL_DARK)
    label(im, "两个凸起", (832, 410), 2, mc.NOTE)

    mc.paste_text(im, "对准后垂直放下，不要推、不要压", (96, H - 156), 2, mc.TEAL)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


def fig_ram(name):
    """内存插哪两条：从 CPU 往外第 2 和第 4 槽。"""
    im = canvas("guide")
    d = ImageDraw.Draw(im)
    title(im, "内存插哪两条：第 2 和第 4 槽", "")

    slots = [("A1", False), ("A2", True), ("B1", False), ("B2", True)]
    x0, y0 = 210, 200
    centers = []
    for i, (nm, on) in enumerate(slots):
        x = x0 + i * 205
        mc.box(d, x, y0, 86, 244,
               fill=mc.TEAL if on else WHITE,
               edge=mc.TEAL_DARK if on else mc.TEAL)
        label(im, nm, (x + 8, y0 + 262), 2, mc.TEAL_DARK if on else mc.NOTE)
        centers.append(x + 43)
        # 插槽两头的卡扣
        d.rectangle([x + 26, y0 + 34, x + 60, y0 + 48], fill=mc.MINT_LINE)
        d.rectangle([x + 26, y0 + 196, x + 60, y0 + 210], fill=mc.MINT_LINE)

    # 在 A2 与 B2 上方画一道括号，指明这两条
    top = y0 - 34
    d.rectangle([centers[1], top, centers[3], top + 6], fill=mc.TEAL)
    for cx in (centers[1], centers[3]):
        d.rectangle([cx - 3, top, cx + 3, top + 22], fill=mc.TEAL)
    label(im, "装这两条（A2 / B2）", (centers[1] - 10, top - 42), 2, mc.TEAL)

    arrow_h(d, 96, 322, 96)
    label(im, "CPU 侧", (96, 366), 2, mc.NOTE)

    mc.paste_text(im, "两头都要听到「咔」，一头翘着就是没到底", (210, H - 118), 2, mc.TEAL)
    mc.paste_text(im, "插错槽位双通道开不成，跑分能看出明显差距", (210, H - 76), 2, mc.NOTE)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


def fig_frontpanel(name):
    """前面板跳线怎么认：哪些分正负，哪些不分。"""
    im = canvas("guide")
    d = ImageDraw.Draw(im)
    title(im, "前面板跳线：谁分正负", "")

    rows = [
        ("POWER SW", "开机", False),
        ("RESET SW", "重启", False),
        ("POWER LED", "电源灯", True),
        ("HDD LED", "硬盘灯", True),
    ]
    y = 138
    for code, cn, pol in rows:
        mc.box(d, 96, y, 640, 76, fill=WHITE)
        label(im, code, (120, y + 24), 2, mc.TEAL_DARK)
        label(im, cn, (420, y + 24), 2, mc.NOTE)
        if pol:
            d.rectangle([780, y + 22, 806, y + 48], fill=mc.TEAL)
            label(im, "+", (816, y + 24), 2, mc.TEAL_DARK)
            d.rectangle([872, y + 22, 898, y + 48], fill=WHITE, outline=mc.TEAL, width=6)
            label(im, "-", (908, y + 24), 2, mc.NOTE)
            label(im, "分正负", (948, y + 24), 2, mc.TEAL)
        else:
            label(im, "随便插", (780, y + 24), 2, mc.TEAL)
        y += 88

    mc.paste_text(im, "看不清正负就翻主板说明书，插反了灯不亮，不会烧", (96, 512), 2, mc.TEAL)
    mc.paste_text(im, "POWER SW / RESET SW 不分正负，LED 分正负", (96, 552), 2, mc.NOTE)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


def fig_debug(name):
    """点不亮先看 Debug 灯：哪颗亮，问题就在哪一环。"""
    im = canvas("guide")
    d = ImageDraw.Draw(im)
    title(im, "点不亮先看 Debug 灯", "")

    leds = [
        ("CPU", "CPU 没装好", False),
        ("DRAM", "内存没插到底", True),
        ("VGA", "显卡没插好", False),
        ("BOOT", "找不到启动盘", False),
    ]
    x = 96
    for code, tip, on in leds:
        mc.box(d, x, 150, 250, 96, fill=WHITE)
        d.ellipse([x + 28, 172, x + 72, 216],
                  fill=mc.TEAL if not on else mc.TEAL_DARK,
                  outline=mc.TEAL_DARK, width=6)
        label(im, code, (x + 90, 178), 2, mc.TEAL_DARK)
        label(im, tip, (x, 268), 2, mc.NOTE)
        x += 268

    mc.paste_text(im, "亮着的那颗 = 卡住的环节；全不亮 = 电源或 CPU 8pin 没插", (96, 400), 2, mc.TEAL)
    mc.paste_text(im, "四颗灯按 CPU → DRAM → VGA → BOOT 顺序自检", (96, 442), 2, mc.NOTE)
    mc.paste_text(im, "查的顺序：电源物理开关 → CPU 8pin → 内存重插 → 显卡重插", (96, 484), 2, mc.NOTE)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


# ---------------- 装系统文 ----------------

def fig_boot(name):
    """BIOS 启动顺序：U 盘排第一。"""
    im = canvas("site")
    d = ImageDraw.Draw(im)
    title(im, "BIOS 启动顺序：U 盘排第一", "")

    rows = [
        ("1", "UEFI: 你的 U 盘", True),
        ("2", "Windows Boot Manager", False),
        ("3", "内置硬盘", False),
    ]
    y = 148
    for no, nm, on in rows:
        mc.box(d, 120, y, 640, 84,
               fill=mc.TEAL if on else WHITE,
               edge=mc.TEAL_DARK if on else mc.TEAL)
        label(im, no, (148, y + 28), 2, WHITE if on else mc.NOTE)
        label(im, nm, (200, y + 26), 2, WHITE if on else mc.TEAL_DARK)
        if on:
            label(im, "装系统时排第一", (600, y + 28), 2, WHITE)
        y += 104

    arrow_v(d, 830, 168, 84)
    label(im, "装完系统", (856, 176), 2, mc.NOTE)
    label(im, "调回硬盘", (856, 212), 2, mc.NOTE)

    mc.paste_text(im, "找不到 U 盘：确认是 UEFI 模式启动，U 盘插机箱后面的 USB 口", (120, 480), 2, mc.TEAL)
    mc.paste_text(im, "改完按 F10 保存，直接按重启按钮等于没改", (120, 520), 2, mc.NOTE)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


def fig_partition(name):
    """分区结构：系统盘最少三个区。"""
    im = canvas("site")
    d = ImageDraw.Draw(im)
    title(im, "系统盘最少三个区", "自己装就别手动分区，让安装程序自己建")

    parts = [
        ("EFI 引导", "100–300 MB", 0.22),
        ("MSR", "16 MB", 0.16),
        ("系统盘 C:", "剩下的全给它", 0.62),
    ]
    x = 110
    total = 980
    for nm, size, ratio in parts:
        w = int(total * ratio)
        mc.box(d, x, 200, w, 150, fill=WHITE if nm.startswith("系统") else mc.TEAL)
        label(im, nm, (x + 24, 240), 2, mc.TEAL_DARK if nm.startswith("系统") else WHITE)
        label(im, size, (x + 24, 282), 2, mc.TEAL_DARK if nm.startswith("系统") else WHITE)
        x += w + 12

    label(im, "EFI 是引导用的，删了开不了机；MSR 是系统保留，16 MB，不用管", (110, 400), 2, mc.NOTE)
    label(im, "重装时选「自定义安装」，只删 C: 和它前面的小分区，别动别的盘", (110, H - 190), 2, mc.TEAL)
    label(im, "不确定就只格 C:，数据盘保持原样", (110, H - 152), 2, mc.NOTE)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


def fig_driver(name):
    """驱动安装顺序：芯片组 → 显卡 → 网卡。"""
    im = canvas("site")
    d = ImageDraw.Draw(im)
    title(im, "驱动顺序：芯片组 → 显卡 → 网卡", "")

    steps = ["芯片组", "显卡", "网卡"]
    x = 130
    for i, nm in enumerate(steps):
        mc.box(d, x, 150, 240, 130, fill=mc.TEAL if i == 0 else WHITE)
        label(im, nm, (x + 28, 186), 3, WHITE if i == 0 else mc.TEAL_DARK)
        label(im, str(i + 1), (x + 28, 240), 2, WHITE if i == 0 else mc.NOTE)
        if i < len(steps) - 1:
            arrow_h(d, x + 258, 215, 82)
        x += 340

    label(im, "为什么这个顺序", (130, 330), 2, mc.TEAL_DARK)
    tips = [
        "芯片组先装：它是其他驱动的地基",
        "显卡装官方版，别用系统自动推送的",
        "网卡放最后：装完立刻能上网",
    ]
    y = 372
    for t in tips:
        d.rectangle([132, y + 8, 148, y + 24], fill=mc.TEAL)
        label(im, t, (168, y), 2, mc.NOTE)
        y += 40

    mc.paste_text(im, "装完去设备管理器看一遍，没有黄色感叹号才算齐", (130, 512), 2, mc.TEAL)
    mc.paste_text(im, "顺序反了会出现装完没反应、设备反复掉线", (130, 552), 2, mc.NOTE)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


# ---------------- 重装系统文（2026-12-04 起配套步骤卡） ----------------

def fig_reset(name):
    """重置电脑：两个二选一，选完就不用 U 盘。"""
    im = canvas("site")
    d = ImageDraw.Draw(im)
    title(im, "重置电脑：先选保留什么", "")
    label(im, "设置 > 系统 > 恢复 > 重置电脑", (72, 116), 2, mc.NOTE)

    cards = [
        (96, 156, "① 保留我的文件", "文档照片留着，软件和设置清掉", "多数人选这个"),
        (634, 156, "① 删除所有内容", "全部清空，等于新机", "卖电脑、送人时选"),
        (96, 326, "② 云下载", "装上最新版，要联网下载", "网速还行就选它"),
        (634, 326, "② 本地重新安装", "用本机已有的安装文件", "网慢时选它"),
    ]
    for x, y, head, sub, tip in cards:
        mc.box(d, x, y, 470, 140, fill=WHITE)
        label(im, head, (x + 28, y + 22), 2, mc.TEAL_DARK)
        label(im, sub, (x + 28, y + 64), 2, mc.NOTE)
        label(im, tip, (x + 28, y + 102), 2, mc.TEAL)

    mc.paste_text(im, "选完点「下一步」就开始，中途会重启几次", (96, 508), 2, mc.TEAL)
    mc.paste_text(im, "黑屏可能持续十几分钟，别手动关机，否则会失败", (96, 554), 2, mc.NOTE)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


def fig_tpm(name):
    """查 TPM 2.0 与安全启动：过了是什么样，没过去哪开。"""
    im = canvas("site")
    d = ImageDraw.Draw(im)
    title(im, "Win11 两个硬门槛：TPM 2.0 + 安全启动", "")
    label(im, "Win + R 输入 tpm.msc；安全启动去 msinfo32 看", (72, 116), 2, mc.NOTE)

    mc.box(d, 96, 156, 470, 220, fill=WHITE)
    label(im, "tpm.msc", (124, 180), 2, mc.NOTE)
    label(im, "TPM 已就绪", (124, 218), 3, mc.TEAL)
    label(im, "版本 2.0 → 这项过了", (124, 290), 2, mc.TEAL_DARK)
    d.line([(128, 340), (146, 358), (180, 318)], fill=mc.TEAL, width=8)

    mc.box(d, 634, 156, 470, 220, fill=WHITE)
    label(im, "tpm.msc", (662, 180), 2, mc.NOTE)
    label(im, "找不到兼容的 TPM", (662, 218), 2, mc.TEAL_DARK)
    label(im, "进 BIOS 打开再查", (662, 258), 2, mc.NOTE)
    d.line([(662, 324), (688, 350)], fill=mc.NOTE, width=8)
    d.line([(688, 324), (662, 350)], fill=mc.NOTE, width=8)

    mc.paste_text(im, "Intel 平台找 PTT，AMD 平台找 fTPM", (96, 426), 2, mc.TEAL)
    mc.paste_text(im, "都改成 Enabled，按 F10 保存重启，再看一遍", (96, 468), 2, mc.NOTE)
    mc.paste_text(im, "处理器太老就别硬装，绕过检测的系统后续没保证", (96, 520), 2, mc.NOTE)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


def fig_usb_tool(name):
    """微软媒体创建工具三步。"""
    im = canvas("site")
    d = ImageDraw.Draw(im)
    title(im, "做启动 U 盘：微软官方工具三步", "")
    label(im, "8GB 以上 U 盘，里面的东西会被全部清空", (72, 116), 2, mc.NOTE)

    steps = [
        ("1", "下工具", "打开微软官网下载页", "下「安装媒体」工具"),
        ("2", "选介质", "为另一台电脑", "创建安装介质"),
        ("3", "选 U 盘", "选中你插的那只 U 盘", "等下载和写入完成"),
    ]
    x = 96
    for no, head, l1, l2 in steps:
        mc.box(d, x, 162, 320, 240, fill=WHITE)
        label(im, no, (x + 22, 184), 3, mc.TEAL)
        label(im, head, (x + 22, 240), 3, mc.TEAL_DARK)
        label(im, l1, (x + 22, 302), 2, mc.NOTE)
        label(im, l2, (x + 22, 344), 2, mc.NOTE)
        if x < 500:
            arrow_h(d, x + 328, 272, 44)
        x += 380

    mc.paste_text(im, "做完该看到：U 盘里多了 setup.exe 和 sources 文件夹", (96, 460), 2, mc.TEAL)
    mc.paste_text(im, "需要管理员权限，弹窗问「是否允许」点「是」", (96, 506), 2, mc.NOTE)
    mc.paste_text(im, "镜像只从微软官网拿，别用「精简版」「优化版」", (96, 552), 2, mc.NOTE)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


def fig_firstboot(name):
    """第一次开机三屏：地区、网络、账户。"""
    im = canvas("site")
    d = ImageDraw.Draw(im)
    title(im, "第一次开机：三屏走完", "")
    label(im, "Win11 家庭版、专业版都要联网并登录微软账户", (72, 116), 2, mc.NOTE)

    panes = [
        ("1", "选地区", "中国 → 是", "键盘布局：默认"),
        ("2", "连网络", "Wi-Fi 或网线", "没驱动就用手机共享"),
        ("3", "登录账户", "原来那个微软账户", "激活也跟着回来"),
    ]
    x = 110
    for no, head, l1, l2 in panes:
        mc.box(d, x, 168, 300, 216, fill=WHITE)
        label(im, no, (x + 22, 190), 3, mc.TEAL)
        label(im, head, (x + 22, 244), 3, mc.TEAL_DARK)
        label(im, l1, (x + 22, 302), 2, mc.NOTE)
        label(im, l2, (x + 22, 336), 2, mc.NOTE)
        if x < 800:
            arrow_h(d, x + 314, 272, 60)
        x += 380

    mc.paste_text(im, "连不上网：插网线，或手机数据线连电脑开「USB 网络共享」", (96, 444), 2, mc.TEAL)
    mc.paste_text(im, "账户别新注册：激活状态和云盘文件都挂在原来那个账户上", (96, 488), 2, mc.NOTE)
    mc.paste_text(im, "进桌面后先跑 Windows 更新，再装驱动（第八步）", (96, 538), 2, mc.NOTE)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


def fig_devmgr(name):
    """设备管理器：黄色感叹号 = 这个硬件缺驱动。"""
    im = canvas("site")
    d = ImageDraw.Draw(im)
    title(im, "设备管理器：黄色感叹号 = 缺驱动", "")
    label(im, "右键「开始」按钮就能打开", (72, 116), 2, mc.NOTE)

    mc.box(d, 96, 156, 520, 296, fill=WHITE)
    rows = [
        ("显示适配器", False),
        ("　　你的显卡", True),
        ("网络适配器", False),
        ("　　无线网卡", False),
        ("音频输入和输出", False),
        ("　　扬声器", True),
    ]
    y = 168
    for nm, warn in rows:
        label(im, nm, (120, y), 2, mc.TEAL_DARK)
        if warn:
            d.polygon([(520, y), (546, y), (533, y + 26)], fill=AMBER)
            d.rectangle([531, y + 6, 535, y + 15], fill=WHITE)
            d.rectangle([531, y + 18, 535, y + 21], fill=WHITE)
        y += 40

    label(im, "带感叹号的，就是还没驱动的硬件", (120, 404), 2, mc.NOTE)

    mc.box(d, 676, 156, 428, 296, fill=WHITE)
    label(im, "缺的怎么补", (702, 180), 3, mc.TEAL_DARK)
    tips = ["① 先跑 Windows 更新", "② 按型号去官网下", "③ 显卡去 NVIDIA / AMD"]
    y = 244
    for t in tips:
        label(im, t, (702, y), 2, mc.NOTE)
        y += 52

    mc.paste_text(im, "别用「驱动精灵」这类工具：版本旧，还爱捆绑软件", (96, 494), 2, mc.TEAL)
    mc.paste_text(im, "全部没有感叹号，有声音、能上网，这一步才算完", (96, 542), 2, mc.NOTE)
    im.save(os.path.join(OUT_FIG, name), optimize=True)
    print("wrote", name, os.path.getsize(os.path.join(OUT_FIG, name)))


JOBS = {
    "cpu": (fig_cpu, "fig-cpu-align.png"),
    "ram": (fig_ram, "fig-ram-slots.png"),
    "frontpanel": (fig_frontpanel, "fig-front-panel.png"),
    "debug": (fig_debug, "fig-debug-led.png"),
    "boot": (fig_boot, "fig-boot-order.png"),
    "partition": (fig_partition, "fig-partition.png"),
    "driver": (fig_driver, "fig-driver-order.png"),
    "reset": (fig_reset, "fig-reset-choice.png"),
    "tpm": (fig_tpm, "fig-tpm-check.png"),
    "usbtool": (fig_usb_tool, "fig-usb-tool.png"),
    "firstboot": (fig_firstboot, "fig-first-boot.png"),
    "devmgr": (fig_devmgr, "fig-devmgr.png"),
}


if __name__ == "__main__":
    only = sys.argv[1] if len(sys.argv) > 1 else None
    os.makedirs(OUT_FIG, exist_ok=True)
    for key, (fn, fname) in JOBS.items():
        if only and only != key:
            continue
        fn(fname)
    print("done")
