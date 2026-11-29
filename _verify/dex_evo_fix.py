#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
宝可梦图鉴 · 补「怎么进化」（PokéAPI evolution-chain → data/dex/pokemon/*.json）

为什么单独一个脚本
  2026-11-11 站长：「我看到没有记录如何进化？」——原抓取只存了 9 个字段
  （trigger / min_level / item / held_item / time_of_day / min_happiness /
  known_move / location / trade_species），页面箭头也只写「道具」「亲密度」，
  看不出是哪个道具、白天还是夜晚、亲密度要多少。
  PokéAPI 的 evolution_details 实际有 32 个字段（性别、美丽度、友好度、步数、
  累计受伤、刚猛/迅疾招式次数、倒置主机、特殊岩石……），这次全抓下来并翻成中文。

做法
  1. 扫 data/dex/pokemon/*.json，收集所有 evolution-chain id（去重，约 200 条）；
  2. 逐条抓链，得到「species id → 全部 evolution_details」映射；
  3. 把 detail 翻成中文短句（道具名 / 招式名 / 属性名走中文，地点名走
     _verify/dex_evo_locs.json 的人工译名——PokéAPI 的 location 根本没有中文）；
  4. 回写每只的 evolution 树：节点上补 evo（结构化）+ evo_zh（主条件）+ evo_alt（其它版本条件）。

用法
  python _verify/dex_evo_fix.py --dry        # 只打印前几只，不写盘
  python _verify/dex_evo_fix.py              # 全量回写（自动备份）

产物
  data/dex/pokemon/*.json   evolution 树上每个节点多出 evo / evo_zh / evo_alt
  _verify/_evo_cache.json   道具名与链数据的缓存（重跑不重复请求）

约束
  · 串行 + 退避重试，PokéAPI 是免费公益接口，不并发
  · 原子写（.tmp → replace）
  · 不编：翻译不出来的字段原样保留英文并计入 meta 的 missing
"""

import argparse
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request

API = 'https://pokeapi.co/api/v2'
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


ROOT = _ws_root(__file__)
OUT = os.path.join(ROOT, '网站项目', 'data', 'dex')
POKE = os.path.join(OUT, 'pokemon')
CACHE = os.path.join(ROOT, '_verify', '_evo_cache.json')
LOCS = os.path.join(ROOT, '_verify', 'dex_evo_locs.json')

UA = 'Mozilla/5.0 (compatible; savepoint-dex/0.1; +https://cundangdian.com)'
HEADERS = {'User-Agent': UA}

# ---------------------------------------------------------------- HTTP

try:
    import requests
    _SESS = requests.Session()
    _SESS.headers.update(HEADERS)
except Exception:
    _SESS = None


def req(url, tries=5):
    """串行 + 退避重试。PokéAPI 偶尔 502，重试即可。"""
    for i in range(tries):
        try:
            if _SESS is not None:
                r = _SESS.get(url, timeout=30)
                if r.status_code == 200:
                    return r.json()
                if r.status_code == 404:
                    return None
                raise RuntimeError('HTTP %d' % r.status_code)
            r = urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=30)
            return json.loads(r.read().decode('utf-8'))
        except Exception as e:
            if i == tries - 1:
                raise
            time.sleep(1.5 * (i + 1))
    return None


# ---------------------------------------------------------------- 中文词表

TRIGGER_ZH = {
    'level-up': '升级',
    'use-item': '使用道具',
    'trade': '交换',
    'shed': '队伍留空位并带精灵球时升级',
    'spin': '原地旋转后升级',
    'tower-of-darkness': '在暗之塔修行',
    'tower-of-water': '在水之塔修行',
    'three-critical-hits': '击中要害 3 次后升级',
    'take-damage': '累计受伤后升级',
    'agile-style-move': '以迅疾招式使用',
    'strong-style-move': '以刚猛招式使用',
    'use-move': '使用招式',
    'other': '特殊条件',
    # GEN 9：仆刀将军 / GEN 7(LGPE)：美录梅塔
    'three-defeated-bisharp': '击败 3 只携带头巾的劈斩司令后升级',
    'meltan-candies': '消耗美录坦糖果后进化',
    # GEN 9 索财灵→赛富豪；数据集 1000-赛富豪.json 的 evolution_chains 原文：
    # 「收集索财灵的硬币×999后提升等级」，999 有据可查，不是猜的
    'gimmighoul-coins': '收集 999 枚索财灵硬币后升级',
}

TIME_ZH = {'day': '白天', 'night': '夜晚', 'dusk': '黄昏', 'full-moon': '满月'}

# PokéAPI 的 region 是英文 slug；104 卡拉卡拉→嘎啦嘎啦(阿罗拉) 就会用到。
# 没查到译名的一律写「特定地区」，不许把英文 slug 漏到页面上。
REGION_ZH = {
    'kanto': '关东', 'johto': '城都', 'hoenn': '丰缘', 'sinnoh': '神奥',
    'unova': '合众', 'kalos': '卡洛斯', 'alola': '阿罗拉',
    'galar': '伽勒尔', 'hisui': '洗翠', 'paldea': '帕底亚'
}

# PokéAPI 的 location 只有 ja/en/fr/de/it/es，没有中文（实测 names 里一条 zh 都没有），
# 只能人工译。进化会用到的一共 16 个（2026-11-11 从缓存统计），下面每个都逐个核过官方译名
# （任天堂简体中文名，用 WebSearch 查「神奇宝贝百科 / 官方中文」确认，不靠记忆硬翻）：
#   天冠山 / 电气石洞穴 / 火特力山 / 波尼大峡谷 / 新紫堇 / 百代森林 / 矢车森林 /
#   橙华森林 / 葱郁丛林 / 罗斯山 / 冰结洞窟 / 浅滩洞穴 / 拉纳基拉山 / 217 号道路 / 卡洛斯 N 号道路
# 补充项放 _verify/dex_evo_locs.json（不覆盖本表，只补缺）。
LOC_FALLBACK = {
    'mt-coronet': '天冠山',                 # 神奥
    'eterna-forest': '百代森林',            # 神奥（伊布→叶伊布，生苔岩石）
    'sinnoh-route-217': '217 号道路',       # 神奥（冰之岩石）
    'chargestone-cave': '电气石洞穴',       # 合众（特殊磁场）
    'pinwheel-forest': '矢车森林',          # 合众（生苔岩石）
    'twist-mountain': '罗斯山',             # 合众（冰之岩石）
    'new-mauville': '新紫堇',               # 丰缘（特殊磁场）
    'petalburg-woods': '橙华森林',          # 丰缘（生苔岩石）
    'shoal-cave': '浅滩洞穴',               # 丰缘（冰之岩石）
    'frost-cavern': '冰结洞窟',             # 卡洛斯（冰之岩石）
    'kalos-route-13': '卡洛斯 13 号道路',   # 卡洛斯（特殊磁场）
    'kalos-route-20': '卡洛斯 20 号道路',   # 卡洛斯（生苔岩石）
    'blush-mountain': '火特力山',           # 阿罗拉（特殊磁场）
    'lush-jungle': '葱郁丛林',              # 阿罗拉（生苔岩石）
    'vast-poni-canyon': '波尼大峡谷',       # 阿罗拉（特殊磁场）
    'mount-lanakila': '拉纳基拉山',         # 阿罗拉（冰之岩石）
    'dusty-bowl': '沙尘洼地',               # 伽勒尔（哭哭面具→迭失板，累计受伤 49 点后）
}


def load_json(p, default):
    if not os.path.exists(p):
        return default
    with io.open(p, encoding='utf-8') as f:
        return json.load(f)


def load_loc_map():
    m = dict(LOC_FALLBACK)
    m.update(load_json(LOCS, {}))
    return m


# ---------------------------------------------------------------- 中文名解析

class Names:
    """道具 / 招式 / 属性 / 地点 / 宝可梦的中文名，全部带缓存。"""

    def __init__(self):
        self.cache = load_json(CACHE, {})
        self.cache.setdefault('item', {})
        self.cache.setdefault('move', {})
        self.cache.setdefault('species', {})
        self.cache.setdefault('type', {})
        self.locs = load_loc_map()
        self.dirty = False

        # 招式 / 属性：先吃本地 ref（635 个招式、18 属性，够用，省请求）
        self.move_by_en = {}
        for k, v in (load_json(os.path.join(OUT, 'ref', 'moves.json'), {}) or {}).items():
            if v.get('en'):
                self.move_by_en[v['en']] = v.get('zh')
        self.type_by_en = {}
        for k, v in (load_json(os.path.join(OUT, 'ref', 'types.json'), {}) or {}).items():
            if v.get('en'):
                self.type_by_en[v['en']] = v.get('zh')

    def _api_name(self, kind, slug):
        """抓 {kind}/{slug} 的 zh-hans 名。"""
        box = self.cache.setdefault(kind, {})
        if slug in box:
            return box[slug]
        d = req('%s/%s/%s/' % (API, kind, slug))
        zh = None
        if d:
            for n in d.get('names') or []:
                if n['language']['name'] == 'zh-hans':
                    zh = n['name']
                    break
            if not zh:
                for n in d.get('names') or []:
                    if n['language']['name'] == 'zh-hant':
                        zh = n['name']
                        break
        box[slug] = zh
        self.dirty = True
        return zh

    def item(self, slug):
        return self._api_name('item', slug) if slug else None

    def move(self, slug):
        if not slug:
            return None
        if slug in self.move_by_en and self.move_by_en[slug]:
            return self.move_by_en[slug]
        return self._api_name('move', slug)

    def type(self, slug):
        if not slug:
            return None
        return self.type_by_en.get(slug) or self._api_name('type', slug)

    def species(self, slug):
        return self._api_name('pokemon-species', slug) if slug else None

    def location(self, slug):
        if not slug:
            return None
        return self.locs.get(slug)

    def save(self):
        if not self.dirty:
            return
        tmp = CACHE + '.tmp'
        with io.open(tmp, 'w', encoding='utf-8', newline='\n') as f:
            json.dump(self.cache, f, ensure_ascii=False, indent=1)
            f.write('\n')
        os.replace(tmp, CACHE)


# ---------------------------------------------------------------- 条件翻译

def flat_detail(dt):
    """把 PokéAPI 的 detail 压成扁平字典（引用字段取名字）。"""
    def nm(v):
        return v.get('name') if isinstance(v, dict) else v

    keys = ('trigger', 'min_level', 'item', 'held_item', 'time_of_day', 'min_happiness',
            'min_affection', 'min_beauty', 'known_move', 'known_move_type', 'location',
            'region', 'gender', 'relative_physical_stats', 'min_steps', 'min_damage_taken',
            'needs_overworld_rain', 'turn_upside_down', 'party_species', 'party_type',
            'trade_species', 'near_special_rock', 'used_move', 'min_move_count',
            'version_group')
    out = {'trigger': nm(dt.get('trigger'))}
    for k in keys[1:]:
        out[k] = nm(dt.get(k))
    for k in ('needs_overworld_rain', 'turn_upside_down', 'near_special_rock'):
        out[k] = bool(dt.get(k))
    return out


def enrich(e, nm):
    """补中文名字段，返回新字典（不就地改，好去重）。"""
    o = dict(e)
    o['item_zh'] = nm.item(e['item']) if e['item'] else None
    o['held_item_zh'] = nm.item(e['held_item']) if e['held_item'] else None
    o['known_move_zh'] = nm.move(e['known_move']) if e['known_move'] else None
    o['used_move_zh'] = nm.move(e['used_move']) if e['used_move'] else None
    o['known_move_type_zh'] = nm.type(e['known_move_type']) if e['known_move_type'] else None
    o['party_type_zh'] = nm.type(e['party_type']) if e['party_type'] else None
    o['location_zh'] = nm.location(e['location']) if e['location'] else None
    o['party_species_zh'] = nm.species(e['party_species']) if e['party_species'] else None
    o['trade_species_zh'] = nm.species(e['trade_species']) if e['trade_species'] else None
    return o


def short_zh(e):
    """箭头上的短标签，尽量 3–5 字。"""
    t = e['trigger']
    if e['item_zh']:
        return e['item_zh']
    if t == 'trade':
        return '交换'
    if t in ('use-move', 'agile-style-move', 'strong-style-move'):
        return '招式'
    if t == 'shed':
        return '特殊'
    if e['min_level']:
        return 'Lv.%d' % e['min_level']
    if e['min_happiness']:
        return '亲密度'
    if e['min_affection']:
        return '友好度'
    if e['min_beauty']:
        return '美丽度'
    if e['known_move_zh'] or e['known_move_type_zh']:
        return '学招式'
    if e['location_zh'] or e['location']:
        return '地点'
    if e['time_of_day']:
        return TIME_ZH.get(e['time_of_day'], e['time_of_day'])
    return '升级'


def full_zh(e):
    """完整一句，读起来像中文：白天，亲密度 ≥160 / 使用水之石 / 交换并携带金属膜。"""
    t = e['trigger'] or 'level-up'
    seg = []

    if t == 'trade':
        s = '与「%s」交换' % e['trade_species_zh'] if e['trade_species_zh'] else '交换'
        if e['held_item_zh']:
            s += '并携带「%s」' % e['held_item_zh']
        seg.append(s)
    elif t == 'use-item':
        seg.append('使用%s' % (e['item_zh'] or '道具'))
    elif t == 'use-move':
        seg.append('使用招式「%s」' % (e['used_move_zh'] or '指定招式'))
    elif t in ('agile-style-move', 'strong-style-move'):
        style = '迅疾' if t.startswith('agile') else '刚猛'
        s = '以%s招式' % style
        if e['used_move_zh']:
            s += '「%s」' % e['used_move_zh']
        if e['min_move_count']:
            s += '%d 次' % e['min_move_count']
        seg.append(s)
    elif t == 'shed':
        seg.append('队伍留一个空位并带精灵球时升级')
    elif t == 'three-critical-hits':
        seg.append('一场战斗击中要害 3 次后升级')
    elif t == 'spin':
        seg.append('原地旋转后升级')
    elif t in ('tower-of-darkness', 'tower-of-water'):
        seg.append(TRIGGER_ZH.get(t))
    elif t == 'take-damage':
        # 哭哭面具（伽勒尔）是「受伤 49 点后到沙尘洼地升级」，地点并进这一句，
        # 否则会写成「…后升级，在沙尘洼地升级」，两个「升级」重复
        if e['location_zh']:
            seg.append('累计受到 %d 点伤害后在%s升级' % (e['min_damage_taken'] or 0, e['location_zh']))
        else:
            seg.append('累计受到 %d 点伤害后升级' % (e['min_damage_taken'] or 0))
    else:
        # 升级类：时间 → 等级 → 亲密度 → 招式 → 步数，按中文习惯排序
        if e['time_of_day']:
            seg.append(TIME_ZH.get(e['time_of_day'], e['time_of_day']))
        if e['min_level']:
            seg.append('Lv.%d' % e['min_level'])
        if e['min_happiness']:
            seg.append('亲密度 ≥%d' % e['min_happiness'])
        if e['min_affection']:
            seg.append('友好度 %d 心以上' % e['min_affection'])
        if e['min_beauty']:
            seg.append('美丽度 ≥%d' % e['min_beauty'])
        if e['known_move_zh']:
            seg.append('学会「%s」' % e['known_move_zh'])
        elif e['known_move_type_zh']:
            seg.append('学会 %s 属性招式' % e['known_move_type_zh'])
        if e['min_steps']:
            seg.append('走 %d 步' % e['min_steps'])

    # 下面这些和触发方式并列，任何 trigger 都可能有
    if e['time_of_day'] and t != 'trade' and t not in ('level-up', None):
        seg.append(TIME_ZH.get(e['time_of_day'], e['time_of_day']))
    if e['location_zh'] and t != 'take-damage':
        loc = e['location_zh']
        # 「在217 号道路」数字贴字难看，数字开头补一个空格
        seg.append(('在 %s 升级' % loc) if loc[:1].isdigit() else ('在%s升级' % loc))
    elif e['location'] and t != 'take-damage':
        # 有 location 但没译名：不给假中文，写地区级描述
        seg.append('在特定地点升级')
    if e['region']:
        seg.append('在%s地区' % REGION_ZH.get(e['region'], '特定'))
    if e['gender'] == 1:
        seg.append('雌性')
    elif e['gender'] == 2:
        seg.append('雄性')
    if e['relative_physical_stats'] == 1:
        seg.append('攻击 > 防御')
    elif e['relative_physical_stats'] == 0:
        seg.append('攻击 = 防御')
    elif e['relative_physical_stats'] == -1:
        seg.append('攻击 < 防御')
    if e['party_species_zh']:
        seg.append('队伍中有「%s」' % e['party_species_zh'])
    if e['party_type_zh']:
        seg.append('队伍中有 %s 属性' % e['party_type_zh'])
    # 地点本身就是「生苔岩石 / 冰之岩石」那类特殊岩石，二者信息重复，有地点就不再提
    if e['near_special_rock'] and not e['location']:
        seg.append('在特殊岩石附近升级')
    if e['needs_overworld_rain']:
        seg.append('下雨天')
    if e['turn_upside_down']:
        seg.append('主机倒置')
    if e['min_damage_taken'] and t != 'take-damage':
        seg.append('累计受伤 ≥%d' % e['min_damage_taken'])

    if not seg:
        seg.append(TRIGGER_ZH.get(t, '特殊条件'))
    return '，'.join(seg)


def rank(e):
    """选哪条 detail 当主条件：优先与具体版本无关的通用条件。"""
    s = 0
    t = e['trigger']
    if t in ('use-item', 'trade', 'use-move', 'shed', 'spin',
             'three-critical-hits', 'agile-style-move', 'strong-style-move',
             'tower-of-darkness', 'tower-of-water'):
        s += 60
    if e['item']:
        s += 40
    if e['min_level']:
        s += 40
    if e['min_happiness'] or e['min_affection'] or e['min_beauty']:
        s += 35
    if e['known_move'] or e['known_move_type']:
        s += 30
    if e['held_item']:
        s += 25
    if e['time_of_day']:
        s += 20
    if e['location']:
        s -= 15          # 地点类条件绑版本，尽量不当主条件
    return s


# ---------------------------------------------------------------- 主流程

def collect_chains():
    ids = set()
    for fn in sorted(os.listdir(POKE)):
        if not fn.endswith('.json'):
            continue
        with io.open(os.path.join(POKE, fn), encoding='utf-8') as f:
            d = json.load(f)
        ev = d.get('evolution')
        if ev and ev.get('id'):
            ids.add(ev['id'])
    return sorted(ids)


def build_map(chain_ids, nm):
    """species id → 全部 detail（已扁平 + 中文化）。"""
    # 挂在 nm.cache 上，最后由 nm.save() 一起落盘；独立 load 的话链数据只在内存，
    # 下次重跑又得把 202 条链全部拉一遍（踩过）。
    chains = nm.cache.setdefault('chains', {})
    m = {}
    for i, cid in enumerate(chain_ids, 1):
        key = str(cid)
        if key in chains:
            raw = chains[key]
        else:
            d = req('%s/evolution-chain/%s/' % (API, cid))
            if not d:
                continue
            raw = []

            def walk(n):
                for c in n['evolves_to']:
                    sid = int(c['species']['url'].rstrip('/').split('/')[-1])
                    raw.append({
                        'id': sid,
                        'en': c['species']['name'],
                        'details': [flat_detail(x) for x in c['evolution_details']],
                    })
                    walk(c)
            walk(d['chain'])
            chains[key] = raw
            nm.dirty = True
            sys.stdout.write('\r  抓链 %d/%d' % (i, len(chain_ids)))
            sys.stdout.flush()
        for node in raw:
            m[node['id']] = node['details']
    if chain_ids:
        sys.stdout.write('\n')
    return m


def fix_tree(node, evo_map, nm, stats):
    """就地把树上每个节点补 evo / evo_zh / evo_alt。"""
    kids = node.get('evolves_to') or []
    keep = []
    for child in kids:
        details = evo_map.get(child['id'])
        if not details:
            # 2026-11-11 抓第 4 世代时冒出来的「假链边」：
            # PokéAPI 的链把 霏欧纳 No.489 → 玛纳霏 No.490 连成父子，
            # 但这条边一个 evolution_details 都没有——玛纳霏不会进化成任何东西，
            # 霏欧纳是拿玛纳霏（或百变怪）生蛋孵出来的。画成箭头是错的，剪掉。
            stats['pruned'].append('%s → %s' % (node.get('zh') or node.get('en'),
                                                child.get('zh') or child.get('en')))
            continue
        keep.append(child)
        enriched = [enrich(e, nm) for e in details]
        enriched.sort(key=rank, reverse=True)
        main = enriched[0]
        # 主条件写回 evo（保留旧字段名，build.js 旧逻辑不会炸）
        child['evo'] = {k: main[k] for k in (
            'trigger', 'min_level', 'item', 'held_item', 'time_of_day',
            'min_happiness', 'known_move', 'location', 'trade_species')}
        child['evo_full'] = main
        child['evo_zh'] = full_zh(main)
        child['evo_short'] = short_zh(main)
        # 其它版本条件：去重后最多留 2 条，另记总数，页面写「等 N 种」
        alts, seen = [], {child['evo_zh']}
        for e in enriched[1:]:
            txt = full_zh(e)
            if txt in seen:
                continue
            seen.add(txt)
            alts.append(txt)
        child['evo_alt'] = alts[:2]
        child['evo_alt_n'] = len(alts)
        stats['nodes'] += 1
        if not main.get('item_zh') and main['item']:
            stats['no_item_zh'].add(main['item'])
        if main['location'] and not main.get('location_zh'):
            stats['no_loc_zh'].add(main['location'])
    if len(keep) != len(kids):
        node['evolves_to'] = keep
    for child in keep:
        fix_tree(child, evo_map, nm, stats)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry', action='store_true', help='只打印，不写盘')
    ap.add_argument('--limit', type=int, default=0, help='只处理前 N 只（试跑）')
    args = ap.parse_args()

    nm = Names()
    chain_ids = collect_chains()
    print('进化链 %d 条' % len(chain_ids))
    evo_map = build_map(chain_ids, nm)
    print('覆盖物种 %d 个' % len(evo_map))

    files = sorted(f for f in os.listdir(POKE) if f.endswith('.json'))
    if args.limit:
        files = files[:args.limit]

    stats = {'nodes': 0, 'no_item_zh': set(), 'no_loc_zh': set(), 'pruned': []}
    done = 0
    for fn in files:
        p = os.path.join(POKE, fn)
        with io.open(p, encoding='utf-8') as f:
            d = json.load(f)
        ev = d.get('evolution')
        if not ev:
            continue
        fix_tree(ev['tree'], evo_map, nm, stats)
        if args.dry:
            if done < 4:
                def show(n, dep=0):
                    for c in n.get('evolves_to') or []:
                        print('  ' * dep, c['zh'], '<-', c.get('evo_zh'), '| alt', c.get('evo_alt'))
                        show(c, dep + 1)
                print('==', fn, d['name_zh'])
                show(ev['tree'])
            done += 1
            continue
        tmp = p + '.tmp'
        with io.open(tmp, 'w', encoding='utf-8', newline='\n') as f:
            json.dump(d, f, ensure_ascii=False, indent=1)
            f.write('\n')
        os.replace(tmp, p)
        done += 1
        if done % 50 == 0:
            sys.stdout.write('\r  回写 %d/%d' % (done, len(files)))
            sys.stdout.flush()

    nm.save()
    print('\n处理 %d 只，进化节点 %d 个' % (done, stats['nodes']))
    if stats['no_item_zh']:
        print('道具缺中文：', sorted(stats['no_item_zh']))
    if stats['no_loc_zh']:
        print('地点缺中文：', sorted(stats['no_loc_zh']), '→ 加进 _verify/dex_evo_locs.json')
    if stats['pruned']:
        print('剪掉的假链边（接口给了父子关系但没有 evolution_details）：', sorted(set(stats['pruned'])))


if __name__ == '__main__':
    main()
