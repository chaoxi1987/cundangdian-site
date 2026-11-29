# -*- coding: utf-8 -*-
"""V2 第 1 档：sites.json 数据层改动（2026-11-15）。

只做三件事：
  1. 搬 3 站 community/综合论坛 -> hardware/系统与驱动，插到该组末尾并重排 order；
  2. 第三方 3 卡 desc 改成各站一句功能介绍（validate.js 的硬校验同批放开）；
  3. 清单 8 的卡片文案逐条改 desc。
verified 字段保留在后台（只让 build.js 不输出角标），本脚本不碰。
断言：站点数不变、名字集合不变、其余站逐字段一致、分组连续、每类目 order 严格递增。
"""
import json
import copy
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
P = os.path.join(ROOT, 'data', 'sites.json')

with open(P, encoding='utf-8') as f:
    raw = json.load(f)
orig = copy.deepcopy(raw['sites'])
sites = raw['sites']

MOVE = ['远景论坛', 'IT天空', '无忧启动']

DESC = {
    # 第三方资源 3 卡（各写一句功能介绍，不再共用那句口径）
    '单游仓鼠': '单机游戏资源索引，按名称检索',
    '游戏 360': '单机游戏下载页聚合，按分类浏览',
    'gamer520': '游戏资源分享与汉化补丁索引',
    # 清单 8 的卡片文案
    'MC.js': '浏览器里玩 Minecraft 经典版',
    'CnGal 打折中的游戏': '查 Galgame 折扣与低价，按作品筛',
    'RetroHandheldHQ（英文）': '英文站，开源掌机评测与选购指南',
    'TCRF': '考据游戏里没用上的隐藏内容',
    'Powkiddy': '国产掌机厂商，X / RGB 系列机型多',
    'Virtual Consoles': '网页里玩 FC / SFC 等老主机游戏',
    'muOS': '轻量系统，开机快，适配多款掌机',
    'ROCKNIX': 'JELOS 团队续作，适配高性能掌机',
    'Knulli': 'Batocera 系分支，支持机型多',
    'ArkOS': '主打 RG351 系列，刷机教程全',
    'Batocera': '开机即进游戏厅，适合接电视',
    'MinUI': '只留必要功能，界面极简',
    'Onion OS': 'Miyoo 掌机常用，自带模拟器整合',
    '哇酷开发者社区': '全志芯片固件与掌机开发论坛',
}

by_name = {x['name']: x for x in sites}
assert len(by_name) == len(sites), '站名有重复，先别改'
for n in DESC:
    assert n in by_name, '找不到站：' + n
for n in MOVE:
    assert n in by_name, '找不到待搬站：' + n

# 1) 文案
for n, d in DESC.items():
    assert len(d) <= 24, '简介超 24 字：' + n + ' / ' + d
    by_name[n]['desc'] = d

# 2) 搬 3 站
moved = [by_name[n] for n in MOVE]
sites = [x for x in sites if x['name'] not in MOVE]
# 目标组末尾 = 「性能与画面」首条之前
anchor = next(i for i, x in enumerate(sites)
              if x['cat'] == 'hardware' and x['sub'] == '性能与画面')
assert sites[anchor - 1]['sub'] == '系统与驱动', '目标组末尾位置不对'
assert sites[anchor - 1]['order'] == 167, '系统与驱动末条 order 变了'
# 只给 hardware 这一段的后续站 +3；数组后面还跟着 games/游戏辅助 段，不能碰
for x in sites[anchor:]:
    if x['cat'] == 'hardware':
        x['order'] = x['order'] + 3
for i, x in enumerate(moved):
    x['cat'] = 'hardware'
    x['sub'] = '系统与驱动'
    x['order'] = 168 + i
sites[anchor:anchor] = moved
raw['sites'] = sites

# 3) 断言
assert len(sites) == len(orig) == 231, '站点数变了'
assert {x['name'] for x in sites} == {x['name'] for x in orig}, '站名集合变了'
o = {x['name']: x for x in orig}
n = {x['name']: x for x in sites}
assert all(x.get('verified') == o[x['name']].get('verified') for x in sites), 'verified 字段被误改'
for name in o:
    a, b = o[name], n[name]
    for k in set(a) | set(b):
        if k in ('cat', 'sub', 'order', 'desc'):
            continue
        assert a.get(k) == b.get(k), '字段被误改：' + name + '.' + k
    # 目标组之后的 hardware 站统一 +3 让位（不止「性能与画面」一组，后面还有别的组）
    order_shift = a['cat'] == 'hardware' and a['order'] >= 168
    want_order = a['order'] + 3 if order_shift else a['order']
    if name not in DESC and name not in MOVE:
        assert a['desc'] == b['desc'] and a['cat'] == b['cat'] and a['sub'] == b['sub'] \
            and b['order'] == want_order, '不该动的站被动了：' + name
    if name in DESC:
        assert b['desc'] == DESC[name], 'desc 没落地：' + name
for name in MOVE:
    assert n[name]['cat'] == 'hardware' and n[name]['sub'] == '系统与驱动', '没搬到目标组：' + name
    assert n[name]['verified'] == o[name]['verified'], 'verified 字段不该动：' + name
# 分组连续：同一 (cat, sub) 只能出现一段
seen, last = set(), None
for x in sites:
    key = (x['cat'], x['sub'])
    if key != last:
        assert key not in seen, '分组不连续：' + str(key)
        seen.add(key)
        last = key
# 分组段内 order 严格递增（全表并非单一类目单调递增：同一 cat 会分成几段）
seg = []
for x in sites:
    key = (x['cat'], x['sub'])
    if not seg or seg[-1][0] != key:
        seg.append([key, []])
    seg[-1][1].append(x['order'])
for key, arr in seg:
    assert all(a < b for a, b in zip(arr, arr[1:])), '分组内 order 不递增：' + str(key)

with open(P, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(raw, f, ensure_ascii=False, indent=2)
    f.write('\n')

print('OK: 231 站 / 搬 3 站 / 改 %d 条 desc / 分组连续 / order 递增' % len(DESC))
for name in MOVE:
    print('  ', name, '->', n[name]['cat'], '/', n[name]['sub'], 'order', n[name]['order'])
