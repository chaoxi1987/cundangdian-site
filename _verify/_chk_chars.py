#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""查文章里的字在不在字体子集里。
   用法：python _chk_chars.py posts/xxx.md [更多文件...]
   输出：每个文件缺哪些字、出现在哪几行。"""
import io
import sys
import os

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


ROOT = os.path.join(_ws_root(__file__), '网站项目')
charset = io.open(os.path.join(ROOT, 'src/fonts/charset.txt'), encoding='utf-8').read()
have = set(charset)

def check(path):
    text = io.open(path, encoding='utf-8').read()
    miss = {}
    for ln, line in enumerate(text.split('\n'), 1):
        for ch in line:
            if ch in have or ch.isspace() or ord(ch) < 128:
                continue
            miss.setdefault(ch, []).append(ln)
    return miss

if __name__ == '__main__':
    total = 0
    for p in sys.argv[1:]:
        full = p if os.path.isabs(p) else os.path.join(ROOT, p)
        m = check(full)
        if not m:
            print('%s: 无缺字' % p)
            continue
        total += len(m)
        print('%s: 缺 %d 个字 -> %s' % (p, len(m), ''.join(sorted(m))))
        for ch in sorted(m):
            print('    %s  行 %s' % (ch, ','.join(str(x) for x in sorted(set(m[ch]))[:6])))
    print('合计缺字:', total)
