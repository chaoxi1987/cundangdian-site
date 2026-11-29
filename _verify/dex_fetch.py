#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
宝可梦图鉴 · 数据抓取（PokéAPI → 网站项目/data/dex/）

只做一件事：把 PokéAPI 的原始 JSON 整理成本站自己的本地数据库，不做页面。
页面由 tools/build.js 读这些 JSON 静态生成。

用法
  python _verify/dex_fetch.py                    # 默认抓 1-151（关东）
  python _verify/dex_fetch.py --range 1-151
  python _verify/dex_fetch.py --limit 5          # 只抓前 5 只，试跑
  python _verify/dex_fetch.py --force            # 已有文件也重抓
  python _verify/dex_fetch.py --sprites          # 顺带下载精灵图（小图 96x96）
  python _verify/dex_fetch.py --no-moves         # 跳过招式明细，先跑通主流程

产出
  网站项目/data/dex/pokemon/0001.json …     一只一个文件（diff 友好，可增量）
  网站项目/data/dex/ref/types.json          属性（中文名 + 相克关系）
  网站项目/data/dex/ref/stats.json          种族值六项的中文标签
  网站项目/data/dex/ref/abilities.json      特性（中文名 + 效果原文）
  网站项目/data/dex/ref/moves.json          招式（中文名 + 威力/命中/PP/分类）
  网站项目/data/dex/meta.json               抓取时间、范围、字段缺口统计

数据缺口（已在 meta.json 里如实记录，不补、不猜）
  · 招式 / 特性的「效果说明」PokéAPI 没有中文，只有英文 → effect_zh = null
  · 图鉴说明（flavor_text）有 zh-hans，但只覆盖部分版本，条数不等

设计约束
  · 串行请求 + 退避重试，PokéAPI 是免费公益接口，不并发轰炸
  · 原子写（先写 .tmp 再 replace），中途断掉不会留半个 JSON
  · ref 类数据缓存复用，重跑时只补缺的，不重复请求
"""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request

try:
    import requests
    from requests.adapters import HTTPAdapter
    _HAS_REQUESTS = True
except Exception:
    _HAS_REQUESTS = False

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
SPRITE_DIR = os.path.join(ROOT, '网站项目', 'src', 'img', 'dex')
SPRITE_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon'

UA = 'Mozilla/5.0 (compatible; savepoint-dex/0.1; +https://cundangdian.com)'
HEADERS = {'User-Agent': UA}

# 2026-11-11：先用 urllib 抓，实测单次 2 秒（每次重新握手），151 只加招式要跑半小时；
# raw.githubusercontent.com 还会间歇性 RemoteDisconnected。改用 requests 连接池复用它。
SESSION = None
if _HAS_REQUESTS:
    SESSION = requests.Session()
    SESSION.headers.update(HEADERS)
    _ad = HTTPAdapter(pool_connections=4, pool_maxsize=8, max_retries=0)
    SESSION.mount('https://', _ad)

REQ_COUNT = 0
CACHE = {}          # url -> json，进程内去重
MISSING = []        # (context, field) 记录字段缺口

# 招式学习方式优先级：升级 > 蛋 > 教学 > 学习器
METHOD_RANK = {'level-up': 0, 'egg': 1, 'tutor': 2, 'machine': 3}


# ---------------------------------------------------------------- 基础工具

def log(msg):
    """进度一律走 ASCII，避免 Windows 控制台 GBK 编码炸掉。"""
    print(msg, flush=True)


def req(url, tries=4):
    """带退避重试的 GET。429 / 5xx / 超时 / 断连都重试，其它 4xx 直接抛。"""
    global REQ_COUNT
    if url in CACHE:
        return CACHE[url]
    last = None
    for i in range(tries):
        try:
            if SESSION is not None:
                r = SESSION.get(url, timeout=25)
                if r.status_code in (429, 500, 502, 503, 504, 520):
                    raise urllib.error.HTTPError(url, r.status_code, 'retry', None, None)
                if r.status_code >= 400:
                    raise urllib.error.HTTPError(url, r.status_code, r.reason, None, None)
                data = r.json()
            else:
                rq = urllib.request.Request(url, headers=HEADERS)
                with urllib.request.urlopen(rq, timeout=25) as f:
                    data = json.load(f)
            REQ_COUNT += 1
            CACHE[url] = data
            return data
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (429, 500, 502, 503, 504, 520):
                time.sleep(2.0 * (i + 1))
                continue
            raise
        except Exception as e:          # 超时 / 连接重置
            last = e
            time.sleep(1.5 * (i + 1))
    raise last


def pick_zh(entries, key, want='zh-hans'):
    """从 names / genera / flavor_text_entries 里取简体中文那一条。
    PokéAPI 的语言标签是小写 'zh-hans'，不是 'zh-Hans' —— 踩过一次。"""
    for e in entries or []:
        if (e.get('language') or {}).get('name', '').lower() == want:
            return e.get(key)
    return None


def pick_any(entries, key, order=('zh-hans', 'zh-hant', 'en', 'ja-hrkt')):
    for lang in order:
        for e in entries or []:
            if (e.get('language') or {}).get('name', '').lower() == lang:
                return e.get(key)
    return None


def clean_text(s):
    """图鉴说明里有换行符和 \\f 分页符。这些换行只是排版折行，
    中文里保留会变成「营养， 所以」这种多余空格，直接去掉再压空白。"""
    if not s:
        return s
    s = s.replace('\f', ' ').replace('\u0000', ' ').replace('\r', '').replace('\n', '')
    return ' '.join(s.split())


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1, sort_keys=False)
        f.write('\n')
    os.replace(tmp, path)


def id_of(url):
    return int(url.rstrip('/').split('/')[-1])


# ---------------------------------------------------------------- ref 数据

def load_ref(name, default):
    p = os.path.join(OUT, 'ref', name + '.json')
    if os.path.exists(p):
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    return default


def build_types():
    ref = load_ref('types', {})
    if len(ref) >= 18:
        return ref
    for tid in range(1, 19):
        d = req(f'{API}/type/{tid}')
        name = d['name']
        rel = d['damage_relations']
        ref[name] = {
            'id': tid,
            'zh': pick_zh(d['names'], 'name'),
            'double_to': [x['name'] for x in rel['double_damage_to']],
            'half_to': [x['name'] for x in rel['half_damage_to']],
            'no_to': [x['name'] for x in rel['no_damage_to']],
            'double_from': [x['name'] for x in rel['double_damage_from']],
            'half_from': [x['name'] for x in rel['half_damage_from']],
            'no_from': [x['name'] for x in rel['no_damage_from']],
        }
        log('  ref type %-9s %s' % (name, ref[name]['zh']))
    write_json(os.path.join(OUT, 'ref', 'types.json'), ref)
    return ref


def build_stats():
    ref = load_ref('stats', {})
    if len(ref) >= 8:
        return ref
    for sid in range(1, 9):
        d = req(f'{API}/stat/{sid}')
        ref[d['name']] = {'id': sid, 'zh': pick_zh(d['names'], 'name'), 'en': d['names'] and pick_any(d['names'], 'name')}
    write_json(os.path.join(OUT, 'ref', 'stats.json'), ref)
    return ref


def build_ability(url, ref):
    name = url.rstrip('/').split('/')[-1]
    if name in ref:
        return ref[name]
    d = req(url)
    item = {
        'en': d['name'],
        'zh': pick_zh(d['names'], 'name'),
        'gen': id_of(d['generation']['url']) if d.get('generation') else None,
        'effect_en': pick_any(d.get('effect_entries') or [], 'short_effect', ('en',)),
        'effect_zh': pick_any(d.get('effect_entries') or [], 'short_effect', ('zh-hans', 'zh-hant')),
    }
    if not item['zh']:
        MISSING.append(('ability ' + name, 'zh'))
    if not item['effect_zh']:
        MISSING.append(('ability ' + name, 'effect_zh'))
    ref[name] = item
    return item


def build_move(url, ref, types):
    name = url.rstrip('/').split('/')[-1]
    if name in ref:
        return ref[name]
    d = req(url)
    tname = d['type']['name']
    item = {
        'en': d['name'],
        'zh': pick_zh(d['names'], 'name'),
        'type': tname,
        'type_zh': (types.get(tname) or {}).get('zh'),
        'class': (d.get('damage_class') or {}).get('name'),   # physical / special / status
        'power': d.get('power'),
        'accuracy': d.get('accuracy'),
        'pp': d.get('pp'),
        'effect_en': pick_any(d.get('effect_entries') or [], 'short_effect', ('en',)),
        'effect_zh': pick_any(d.get('effect_entries') or [], 'short_effect', ('zh-hans', 'zh-hant')),
    }
    if not item['zh']:
        MISSING.append(('move ' + name, 'zh'))
    if not item['effect_zh']:
        MISSING.append(('move ' + name, 'effect_zh'))
    ref[name] = item
    return item


# ---------------------------------------------------------------- 进化链

SPECIES_NAME = {}   # id -> 中文名，跨批次复用


def species_name(pid):
    """取某只宝可梦的简体中文名。
    进化链会牵到本次范围之外的种类（伊布→太阳伊布），这些也要有中文名，
    否则页面上是一排空白格子；只是不给链接（in_scope=false）。"""
    if pid in SPECIES_NAME:
        return SPECIES_NAME[pid]
    try:
        d = req(f'{API}/pokemon-species/{pid}')
        SPECIES_NAME[pid] = pick_zh(d['names'], 'name') or ''
    except Exception:
        SPECIES_NAME[pid] = ''
    return SPECIES_NAME[pid]


def build_chain(url, species_zh):
    """把进化链拍成一棵树。物种中文名统一走 species_name()，超出范围的也能显示名字。"""
    d = req(url)
    chain_id = d['id']

    def node(n):
        sid = id_of(n['species']['url'])
        detail = n['evolution_details'][0] if n['evolution_details'] else {}
        zh = species_zh.get(sid) or species_name(sid)
        out = {
            'id': sid,
            'en': n['species']['name'],
            'zh': zh,
            'in_scope': sid in species_zh,
            'evo': {
                'trigger': (detail.get('trigger') or {}).get('name'),
                'min_level': detail.get('min_level'),
                'item': (detail.get('item') or {}).get('name'),
                'held_item': (detail.get('held_item') or {}).get('name'),
                'time_of_day': detail.get('time_of_day') or None,
                'min_happiness': detail.get('min_happiness'),
                'known_move': (detail.get('known_move') or {}).get('name'),
                'location': (detail.get('location') or {}).get('name'),
                'trade_species': (detail.get('trade_species') or {}).get('name'),
            } if n['evolution_details'] else None,
            'evolves_to': [node(c) for c in n['evolves_to']],
        }
        return out

    return chain_id, node(d['chain'])


def fix_chains():
    """补历史数据：已抓好的文件里，进化链上超出范围的节点中文名是空的。
    这里把缺的名字补齐，并按「有没有数据文件」重算 in_scope。
    以后每次扩大抓取范围，跑一次这个就行，不用重抓整批。"""
    files = sorted(f for f in os.listdir(os.path.join(OUT, 'pokemon')) if f.endswith('.json'))
    missing = set()

    def collect(n):
        if not n.get('zh'):
            missing.add(n['id'])
        for c in n['evolves_to']:
            collect(c)

    docs = {}
    for f in files:
        p = os.path.join(OUT, 'pokemon', f)
        with open(p, encoding='utf-8') as fh:
            d = json.load(fh)
        docs[f] = d
        if d.get('evolution'):
            collect(d['evolution']['tree'])

    log('补齐 %d 个圈外物种中文名 ...' % len(missing))
    for pid in sorted(missing):
        species_name(pid)

    def patch(n):
        n['zh'] = n.get('zh') or SPECIES_NAME.get(n['id']) or ''
        n['in_scope'] = os.path.exists(os.path.join(OUT, 'pokemon', '%04d.json' % n['id']))
        for c in n['evolves_to']:
            patch(c)

    n_fix = 0
    for f, d in docs.items():
        if not d.get('evolution'):
            continue
        before = json.dumps(d['evolution'], ensure_ascii=False, sort_keys=True)
        patch(d['evolution']['tree'])
        after = json.dumps(d['evolution'], ensure_ascii=False, sort_keys=True)
        if before != after:
            write_json(os.path.join(OUT, 'pokemon', f), d)
            n_fix += 1
    log('更新 %d 个文件' % n_fix)


# ---------------------------------------------------------------- 单只

def fetch_one(pid, types, stats_ref, abilities, moves, species_zh, chains, want_moves=True):
    sp = req(f'{API}/pokemon-species/{pid}')
    pk = req(f'{API}/pokemon/{pid}')

    name_zh = pick_zh(sp['names'], 'name')
    if not name_zh:
        MISSING.append(('pokemon %d' % pid, 'name_zh'))

    flavor = []
    for e in sp.get('flavor_text_entries') or []:
        if (e.get('language') or {}).get('name', '').lower() == 'zh-hans':
            t = clean_text(e.get('flavor_text'))
            if t and t not in flavor:
                flavor.append(t)
    if not flavor:
        MISSING.append(('pokemon %d' % pid, 'flavor_zh'))

    # 属性
    ty = []
    for t in sorted(pk['types'], key=lambda x: x['slot']):
        n = t['type']['name']
        ty.append({'en': n, 'zh': (types.get(n) or {}).get('zh'), 'slot': t['slot']})

    # 种族值
    st = []
    total = 0
    for s in pk['stats']:
        n = s['stat']['name']
        total += s['base_stat']
        st.append({'en': n, 'zh': (stats_ref.get(n) or {}).get('zh'), 'base': s['base_stat'], 'effort': s['effort']})

    # 特性
    ab = []
    for a in sorted(pk['abilities'], key=lambda x: x['slot']):
        meta = build_ability(a['ability']['url'], abilities)
        ab.append({'en': meta['en'], 'zh': meta['zh'], 'hidden': a['is_hidden'], 'slot': a['slot'],
                   'effect_en': meta['effect_en'], 'effect_zh': meta['effect_zh']})

    # 招式：同一招式可能出现在多个版本组里，按「升级 > 蛋 > 教学 > 学习器」取一条
    mv = []
    if want_moves:
        picked = {}
        for m in pk['moves']:
            best = None
            for v in m['version_group_details']:
                meth = v['move_learn_method']['name']
                lv = v.get('level_learned_at') or 0
                key = (METHOD_RANK.get(meth, 9), lv if meth == 'level-up' else 0)
                if best is None or key < best[0]:
                    best = (key, meth, lv)
            if not best:
                continue
            _, meth, lv = best
            picked[m['move']['name']] = (m['move']['url'], meth, lv)
        for mname, (murl, meth, lv) in sorted(picked.items()):
            meta = build_move(murl, moves, types)
            mv.append({
                'en': meta['en'], 'zh': meta['zh'], 'type': meta['type'], 'type_zh': meta['type_zh'],
                'class': meta['class'], 'power': meta['power'], 'accuracy': meta['accuracy'], 'pp': meta['pp'],
                'method': meth, 'level': lv,
            })
        # 页面要按「升级 → 蛋 → 教学 → 学习器」排，升级招再按等级升序。
        # 否则默认按英文名字母序，升级招会变成「撒娇 1 / 放电 32 / 二连踢 9」这种乱序。
        mv.sort(key=lambda x: (METHOD_RANK.get(x['method'], 9),
                               x['level'] if x['method'] == 'level-up' else 0,
                               x['en']))

    # 进化链
    chain = None
    if sp.get('evolution_chain'):
        curl = sp['evolution_chain']['url']
        cid = id_of(curl)
        if cid not in chains:
            chains[cid] = build_chain(curl, species_zh)
        chain = {'id': cid, 'tree': chains[cid][1]}

    sprite = pk['sprites'].get('front_default')
    doc = {
        'id': pid,
        'name_en': pk['name'],
        'name_zh': name_zh,
        'name_ja': pick_any(sp['names'], 'name', ('ja-hrkt', 'ja')),
        'genus_zh': pick_zh(sp.get('genera') or [], 'genus'),
        'gen': id_of(sp['generation']['url']),
        'is_legendary': sp.get('is_legendary', False),
        'is_mythical': sp.get('is_mythical', False),
        'color': (sp.get('color') or {}).get('name'),
        'habitat': (sp.get('habitat') or {}).get('name'),
        'height_dm': pk.get('height'),
        'weight_hg': pk.get('weight'),
        'base_exp': pk.get('base_experience'),
        'capture_rate': sp.get('capture_rate'),
        'gender_rate': sp.get('gender_rate'),
        'growth_rate': (sp.get('growth_rate') or {}).get('name'),
        'types': ty,
        'stats': st,
        'stats_total': total,
        'abilities': ab,
        'moves': mv,
        'evolution': chain,
        'flavor_zh': flavor,
        'sprite_src': sprite,
        'sprite': '/assets/img/dex/%04d.png' % pid,
        'source': 'pokeapi.co',
    }
    return doc


# ---------------------------------------------------------------- 精灵图

def fetch_sprite(pid, force=False):
    os.makedirs(SPRITE_DIR, exist_ok=True)
    dst = os.path.join(SPRITE_DIR, '%04d.png' % pid)
    if os.path.exists(dst) and not force and os.path.getsize(dst) > 0:
        return os.path.getsize(dst)
    url = '%s/%d.png' % (SPRITE_BASE, pid)
    for i in range(4):
        try:
            if SESSION is not None:
                r = SESSION.get(url, timeout=30)
                r.raise_for_status()
                data = r.content
            else:
                rq = urllib.request.Request(url, headers=HEADERS)
                with urllib.request.urlopen(rq, timeout=30) as f:
                    data = f.read()
            if not data or not data.startswith(b'\x89PNG'):
                raise ValueError('not png (%d bytes)' % len(data))
            tmp = dst + '.tmp'
            with open(tmp, 'wb') as f:
                f.write(data)
            os.replace(tmp, dst)
            return len(data)
        except Exception:
            time.sleep(1.2 * (i + 1))
    return 0


def trim_sprites():
    """把精灵图四周的透明留白裁掉，再补 2px 边。
    官方 96×96 原图里，小只的宝可梦只占中间一半，直接放进 72px 格子里几乎看不见。
    裁完是紧贴图形的小图，CSS 用 object-fit:contain 放进固定方框，大的小的视觉上就一样大了。
    反复跑结果一样：透明像素不进 bbox，补的边下次会被再裁掉。"""
    from PIL import Image
    n = 0
    for f in sorted(os.listdir(SPRITE_DIR)):
        if not f.endswith('.png'):
            continue
        p = os.path.join(SPRITE_DIR, f)
        im = Image.open(p).convert('RGBA')
        bb = im.getbbox()
        if not bb:
            continue
        im = im.crop(bb)
        w, h = im.size
        canvas = Image.new('RGBA', (w + 4, h + 4), (0, 0, 0, 0))
        canvas.paste(im, (2, 2))
        canvas.save(p, optimize=True)
        n += 1
    return n


# ---------------------------------------------------------------- 主流程

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--range', default='1-151')
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--sprites', action='store_true')
    ap.add_argument('--no-moves', action='store_true')
    ap.add_argument('--fix-chains', action='store_true', help='只补进化链里圈外物种的中文名，不抓新数据')
    a = ap.parse_args()

    if a.fix_chains:
        os.makedirs(os.path.join(OUT, 'pokemon'), exist_ok=True)
        fix_chains()
        return

    lo, _, hi = a.range.partition('-')
    ids = list(range(int(lo), int(hi or lo) + 1))
    if a.limit:
        ids = ids[:a.limit]

    t0 = time.time()
    os.makedirs(os.path.join(OUT, 'pokemon'), exist_ok=True)
    os.makedirs(os.path.join(OUT, 'ref'), exist_ok=True)

    log('ref: types / stats ...')
    types = build_types()
    stats_ref = build_stats()
    abilities = load_ref('abilities', {})
    moves = load_ref('moves', {})
    chains = {}

    # 先把本批的中文名全部拿到：进化链是在抓单只的过程中构建的，
    # 如果这时 species_zh 还没装满，妙蛙种子那条链会把妙蛙草/妙蛙花标成「未收录」。
    species_zh = {}
    todo = []
    for pid in ids:
        p = os.path.join(OUT, 'pokemon', '%04d.json' % pid)
        if os.path.exists(p) and not a.force:
            with open(p, encoding='utf-8') as f:
                d = json.load(f)
            species_zh[pid] = d['name_zh']
        else:
            todo.append(pid)

    log('预载中文名 %d 只 ...' % len(todo))
    for pid in todo:
        try:
            sp = req(f'{API}/pokemon-species/{pid}')
            species_zh[pid] = pick_zh(sp['names'], 'name') or ''
        except Exception as e:
            log('  #%04d 预载失败 %s' % (pid, e))
            species_zh[pid] = ''

    log('待抓 %d 只（已有 %d 只，跳过）' % (len(todo), len(ids) - len(todo)))

    ok = fail = 0
    for n, pid in enumerate(todo, 1):
        try:
            doc = fetch_one(pid, types, stats_ref, abilities, moves, species_zh, chains, not a.no_moves)
            write_json(os.path.join(OUT, 'pokemon', '%04d.json' % pid), doc)
            ok += 1
            log('[%3d/%3d] #%04d %-14s %s  types=%d moves=%d' % (
                n, len(todo), pid, doc['name_en'], doc['name_zh'] or '-', len(doc['types']), len(doc['moves'])))
        except Exception as e:
            fail += 1
            log('[%3d/%3d] #%04d FAILED %s' % (n, len(todo), pid, e))
        time.sleep(0.08)

    if a.sprites:
        log('sprites ...')
        total = 0
        for n, pid in enumerate(ids, 1):
            sz = fetch_sprite(pid, a.force)
            total += sz
            if n % 20 == 0:
                log('  %d/%d  %.1f MB' % (n, len(ids), total / 1048576.0))
        log('  sprites 合计 %.2f MB' % (total / 1048576.0))

    # ref 落盘
    write_json(os.path.join(OUT, 'ref', 'abilities.json'), abilities)
    write_json(os.path.join(OUT, 'ref', 'moves.json'), moves)

    # 统计
    files = [f for f in sorted(os.listdir(os.path.join(OUT, 'pokemon'))) if f.endswith('.json')]
    size = sum(os.path.getsize(os.path.join(OUT, 'pokemon', f)) for f in files)
    miss_kind = {}
    for ctx, field in MISSING:
        miss_kind[field] = miss_kind.get(field, 0) + 1
    meta = {
        'source': 'https://pokeapi.co/api/v2',
        'fetched_at': time.strftime('%Y-%m-%dT%H:%M:%S%z'),
        'range': a.range,
        'count': len(files),
        'bytes': size,
        'ref': {'types': len(types), 'stats': len(stats_ref), 'abilities': len(abilities), 'moves': len(moves)},
        'missing': miss_kind,
        'notes': [
            '招式 / 特性的效果说明 PokéAPI 无中文，effect_zh 为 null，effect_en 保留原文。',
            '精灵图为 96x96 像素（sprites/pokemon/{id}.png），已下载到 src/img/dex/。',
            '进化链里 in_scope=false 的表示不在本次抓取范围，页面显示「未收录」。',
        ],
    }
    write_json(os.path.join(OUT, 'meta.json'), meta)

    log('-' * 56)
    log('done  ok=%d fail=%d  files=%d  %.2f MB  %.0fs  请求 %d 次' % (
        ok, fail, len(files), size / 1048576.0, time.time() - t0, REQ_COUNT))
    log('ref: type %d / stat %d / ability %d / move %d' % (len(types), len(stats_ref), len(abilities), len(moves)))
    if miss_kind:
        log('missing: ' + ', '.join('%s=%d' % kv for kv in sorted(miss_kind.items())))
    if fail:
        sys.exit(1)


if __name__ == '__main__':
    main()
