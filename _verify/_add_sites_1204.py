# -*- coding: utf-8 -*-
"""2026-12-04 收录：ClassicJoy 中文版、怀旧游戏机、80后经典游戏网、机领网掌上游戏机、
灵动游戏（playonline/在线玩老游戏）+ 中文家用游戏博物馆（retro/资讯社区）；
并把足球小将 Web Edition 从首页撤下（home:false，仍留在分类内）。
新条目插在各分组的块内，不追加到数组末尾，保证原始顺序分组不打散。"""
import io, json, re, sys

P = 'data/sites.json'
t = io.open(P, encoding='utf-8', newline='').read()

def obj(id, cat, name, url, desc, order, sub, access, access_date='2026-12-04'):
    lines = [
        '    {',
        '      "id": "%s",' % id,
        '      "cat": "%s",' % cat,
        '      "name": "%s",' % name,
        '      "url": "%s",' % url,
        '      "desc": "%s",' % desc,
        '      "tags": ["external"],',
        '      "icon": "",',
        '      "order": %d,' % order,
        '      "home": false,',
        '      "lang": "zh",',
        '      "access": "%s",' % access,
        '      "accessCheckedAt": "%s",' % access_date,
        '      "added": "2026-12-04",',
        '      "verified": "",',
        '      "status": "review",',
        '      "owner_pick": false,',
        '      "pin": false,',
        '      "pinPromo": false,',
        '      "sub": "%s"' % sub,
        '    }',
    ]
    return '\r\n'.join(lines)

def block_re(id_):
    return re.compile(r'    \{\r?\n      "id": "' + re.escape(id_) + r'",[\s\S]*?\r?\n    \}')

def after(id_, text, additions):
    m = block_re(id_)
    mm = m.search(text)
    if not mm:
        sys.exit('block not found: ' + id_)
    ins = ''.join(',\r\n' + a for a in additions)
    return text[:mm.end()] + ins + text[mm.end():]

new_play = [
    obj('fc-my71', 'playonline', '怀旧游戏机', 'https://fc.my71.top/',
        'FC 在线玩，卡带墙界面，支持存档与金手指', 12, '在线玩老游戏', 'cn-ok'),
    obj('wgame80', 'playonline', '80后经典游戏网', 'https://wgame80.com/',
        'GBA／NDS／SFC 在线玩，补上站内缺的掌机平台', 15, '在线玩老游戏', 'cn-ok'),
    obj('jlwz-xbw', 'playonline', '机领网 掌上游戏机', 'https://game.jlwz.cn/xbw/',
        'GBA／SFC 在线玩，点开即玩无需登录', 18, '在线玩老游戏', 'cn-ok'),
    obj('classicjoy', 'playonline', 'ClassicJoy 中文版', 'https://classicjoy.games/zh',
        '多平台在线复古游戏，支持中文界面', 25, '在线玩老游戏', 'cn-ok'),
    obj('mhhf', 'playonline', '灵动游戏', 'https://www.mhhf.com/',
        '小游戏合集，含复古街机与 FC 玩法', 45, '在线玩老游戏', 'cn-ok'),
]
new_retro = [
    obj('famicn', 'retro', '中文家用游戏博物馆', 'https://famicn.com/',
        '家机与游戏资料库，含机型图鉴与历史整理', 160, '资讯社区', 'unknown'),
]

t = after('yikm', t, new_play)
t = after('whycan', t, new_retro)

# 足球小将：只撤首页，不删条目
m = block_re('panzijie-football').search(t)
if not m:
    sys.exit('panzijie block not found')
b = m.group(0)
nb = b.replace('"home": true', '"home": false')
if nb == b:
    sys.exit('panzijie home already false?')
t = t[:m.start()] + nb + t[m.end():]

d = json.loads(t)
print('sites:', len(d['sites']))

# 原始顺序分组连续性自检（与 check.cjs 同口径）
bad = []
for c in {'playonline', 'retro'}:
    seq = []
    for s in d['sites']:
        if s['cat'] == c:
            k = s.get('sub', '?')
            if not seq or seq[-1] != k:
                seq.append(k)
    dup = sorted({k for k in seq if seq.count(k) > 1})
    if dup:
        bad.append(c + ':' + ','.join(dup))
print('group dup:', bad or 'none')

io.open(P, 'w', encoding='utf-8', newline='').write(t)
print('written')
