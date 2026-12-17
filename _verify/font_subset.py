#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""像素字体子集生成器（2026-11-11 建）

背景：项目里的 FusionPixel 子集是别人给的 woff2，源字体一直没进仓库，
所以「新文案缺字只能改写」卡了很久。图鉴的宝可梦名、招式名没法改写，
必须重跑子集。

用法：
    python _verify/font_subset.py            # 扫描 + 生成（覆盖仓库里的子集）
    python _verify/font_subset.py --dry      # 只统计，不写文件

源字体：Fusion Pixel 12px proportional / zh_hans（OFL，TakWolf/fusion-pixel-font）
下载后放 _verify/_fontsrc/fusion-pixel-12px-proportional-zh_hans.ttf.woff2。
这个目录不进仓库、不进 dist（_verify 本来就不在产物里）。

字体只覆盖用到过的字，没用到的字不会被打进去，所以体积可控。
"""

import argparse
import glob
import json
import os
import re
import subprocess
import sys

def _find_proj(p):
    """从脚本位置向上找项目根，优先看项目标记文件，兼容 checkout 目录改名。"""
    cur = os.path.dirname(os.path.abspath(p))
    while True:
        if (os.path.isfile(os.path.join(cur, 'tools', 'build.js'))
                and os.path.isfile(os.path.join(cur, 'data', 'config.json'))):
            return cur
        if os.path.basename(cur) == '网站项目':
            return cur
        up = os.path.dirname(cur)
        if up == cur:
            return os.path.dirname(os.path.dirname(os.path.abspath(p)))
        cur = up


PROJ = _find_proj(__file__)
ROOT = os.path.dirname(PROJ)
SRC_FONT = os.path.join(PROJ, '_verify', '_fontsrc', 'fusion-pixel-12px-proportional-zh_hans.ttf.woff2')
OUT_FONT = os.path.join(PROJ, 'src', 'fonts', 'fusion-pixel-12px-zh_hans-subset.woff2')
OUT_CHARS = os.path.join(PROJ, 'src', 'fonts', 'charset.txt')

# 扫描范围：模板、页面正文、数据、脚本里的中文文案
SCAN_GLOBS = [
    'src/templates/*.html',
    # 工具页有独立 HTML 文案；漏扫会让装机教程里的「均匀 / 揭掉」等字缺字
    'src/tools/*.html',
    'src/js/*.js',
    'src/js/**/*.js',
    # 很多文案是在构建时拼出来的（分类介绍、工具提示），只扫模板会漏
    'tools/*.js',
    'pages/*.md',
    'content/**/*.md',
    'data/*.json',
    # 2026-11-11：data/dex/ 下面直接放的 generations.json（世代名「卡洛斯 / 帕底亚」）
    # 是 build.js 读出来的，漏掉这一条会缺「洛帕亚」
    'data/dex/*.json',
    'data/dex/pokemon/*.json',
    'data/dex/ref/*.json',
    # 2026-11-19：/pokemon/ 专区页不经模板，是 _生成宝可梦正式版.py 直出到 src/pokemon.html。
    # 漏这一条就缺「棋」（「战棋玩法」那句），打包后那一个字显示成方框。
    'src/pokemon.html',
]

SKIP_DIRS = ('dist', 'node_modules', '.git')


def add_chars(buf, obj):
    """把 JSON / 字符串里出现的所有字符丢进集合。"""
    if isinstance(obj, str):
        buf.update(obj)
    elif isinstance(obj, dict):
        for v in obj.values():
            add_chars(buf, v)
    elif isinstance(obj, list):
        for v in obj:
            add_chars(buf, v)


def collect():
    chars = set()
    # 1) 现有 charset.txt —— 它是历史累积的白名单，先全部保住
    if os.path.exists(OUT_CHARS):
        with open(OUT_CHARS, encoding='utf-8') as f:
            chars.update(f.read())
    # 2) 数据文件（图鉴 151 只的中文名/分类/特性/招式/图鉴说明都在这里）
    for pat in SCAN_GLOBS:
        for p in glob.glob(os.path.join(PROJ, pat), recursive=True):
            if any(('/' + d + '/') in p.replace('\\', '/') for d in SKIP_DIRS):
                continue
            if p.endswith('.json'):
                try:
                    with open(p, encoding='utf-8') as f:
                        add_chars(chars, json.load(f))
                except Exception:
                    continue
            else:
                with open(p, encoding='utf-8') as f:
                    chars.update(f.read())
    # 3) 控制字符、空白、被正则过滤掉的一律不留
    chars = {c for c in chars
             if c.isprintable() and not c.isspace()}
    return chars


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry', action='store_true', help='只统计，不写文件')
    a = ap.parse_args()

    if not os.path.exists(SRC_FONT):
        sys.exit('缺源字体：%s\n从 https://github.com/TakWolf/fusion-pixel-font/releases '
                 '下 fusion-pixel-font-12px-proportional-ttf.woff2-*.zip，'
                 '解出 fusion-pixel-12px-proportional-zh_hans.ttf.woff2 放进去。' % SRC_FONT)

    chars = collect()
    # 常用标点/数字保底，避免以后写文案时漏字
    chars.update('0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
                 ' .:;,!?()[]{}<>+-*/=%#@&"\'·—…、。；：！？（）【】《》“”‘’')
    text = ''.join(sorted(chars))
    print('收集字符 %d 个' % len(text))

    if a.dry:
        return

    # 临时字符文件给 pyftsubset 用（它只认文件，不认参数）
    tmpdir = os.path.join(PROJ, '_verify', '_fontsrc')
    os.makedirs(tmpdir, exist_ok=True)
    tmp = os.path.join(tmpdir, '_chars.tmp.txt')
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)

    before = os.path.getsize(SRC_FONT)
    cmd = [
        sys.executable, '-m', 'fontTools.subset', SRC_FONT,
        '--text-file=' + tmp,
        '--flavor=woff2',
        '--output-file=' + OUT_FONT,
        '--layout-features=*',
        '--no-hinting',
        '--drop-tables+=DSIG',
        '--desubroutinize',
    ]
    subprocess.run(cmd, check=True)

    with open(OUT_CHARS, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)

    after = os.path.getsize(OUT_FONT)
    print('源字体 %.0f KB → 子集 %.0f KB（%d 字）' % (before / 1024, after / 1024, len(text)))
    print('已写入：')
    print('  ' + os.path.relpath(OUT_FONT, ROOT))
    print('  ' + os.path.relpath(OUT_CHARS, ROOT))


if __name__ == '__main__':
    main()
