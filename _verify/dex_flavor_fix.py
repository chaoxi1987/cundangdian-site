"""补中文图鉴说明：PokéAPI 只给 GEN 1 录了 zh-hans，GEN 2/3 整代没有。

数据源：https://github.com/42arch/pokemon-dataset-zh （MIT，数据抓自神奇宝贝百科）
  data/pokemon/<四位编号>-<中文名>.json 里的 pokedex_entries
  = 按世代分组的官方图鉴文本，结构与 PokéAPI 的 flavor_text_entries 对等。

规则
  · 只补 flavor_zh 为空的；已有的一律不动（GEN 1 的 PokéAPI 原文保持原样）。
  · 文本只取百科里已有的，不编、不改写、不翻译。
  · 展平所有世代的版本 → 去重 → 保持原始先后（第一条 = 初版登场那一代的说明）。
  · 写回时加 flavor_src 字段留痕，其余字段一字不改。
  · 原子写（先 .tmp 再 replace），中途断掉不会留半个 JSON。
  · 串行 + 0.4s 间隔，raw.githubusercontent.com 常 RemoteDisconnected，要重试。

用法
  python _verify/dex_flavor_fix.py            # 补空的
  python _verify/dex_flavor_fix.py --dry      # 只看报告，不写
  python _verify/dex_flavor_fix.py --limit 8  # 先跑几只试
  python _verify/dex_flavor_fix.py --force    # 连已有说明的也重查（默认不动）
"""

import argparse
import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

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
PK_DIR = os.path.join(ROOT, '网站项目', 'data', 'dex', 'pokemon')
IDX_CACHE = os.path.join(ROOT, '_verify', '_dexzh_index.json')

UA = 'Mozilla/5.0 (compatible; savepoint-dex/0.1; +https://cundangdian.com)'
HEADERS = {'User-Agent': UA}
REPO = 'https://raw.githubusercontent.com/42arch/pokemon-dataset-zh/main'
API_LIST = 'https://api.github.com/repos/42arch/pokemon-dataset-zh/contents/data/pokemon'
SRC_TAG = 'pokemon-dataset-zh(MIT) / 神奇宝贝百科'


def get(url, tries=6, timeout=30):
    last = None
    for i in range(tries):
        try:
            rq = urllib.request.Request(url, headers=HEADERS)
            return urllib.request.urlopen(rq, timeout=timeout).read().decode('utf-8', 'replace')
        except Exception as e:                      # noqa: BLE001
            last = e
            time.sleep(1.5 * (i + 1))
    print('   ! 请求失败', url[:80], type(last).__name__)
    return None


def build_index(force=False):
    """id -> 文件名。GitHub 目录接口一次给 1000 项，够 1–1025 用（多的按名字拼）。"""
    if not force and os.path.exists(IDX_CACHE):
        try:
            with io.open(IDX_CACHE, encoding='utf-8') as f:
                data = json.load(f)
            if data.get('files'):
                print('索引缓存命中：%d 个文件' % len(data['files']))
                # JSON 的键只存字符串，读回来必须转回 int，否则 idx.get(pid) 永远落空
                return {int(k): v for k, v in data['files'].items()}
        except Exception:                            # noqa: BLE001
            pass
    print('拉数据集目录索引 ...')
    txt = get(API_LIST)
    if not txt:
        return {}
    arr = json.loads(txt)
    files = {}
    for it in arr:
        m = re.match(r'^(\d{4})-', it.get('name', ''))
        if m:
            files.setdefault(int(m.group(1)), it['name'])
    with io.open(IDX_CACHE, 'w', encoding='utf-8', newline='\n') as f:
        json.dump({'files': files, 'note': 'id -> 文件名，来自 GitHub contents API'}, f,
                  ensure_ascii=False, indent=1)
    print('索引已缓存：%d 个' % len(files))
    return files


def clean(t):
    if not t:
        return ''
    t = t.replace('\r', ' ').replace('\n', ' ')
    t = t.replace('\u00a0', ' ').replace('\u3000', ' ')
    t = re.sub(r'\s+', ' ', t).strip()
    if not t or t in ('-', '—', '无'):
        return ''
    if '{{' in t or '}}' in t or '[[文件' in t:
        return ''
    return t


def entries_of(doc):
    """pokedex_entries -> 去重后的中文说明列表（保持世代/版本顺序）。"""
    out, seen = [], set()
    for grp in doc.get('pokedex_entries') or []:
        for v in grp.get('versions') or []:
            t = clean(v.get('text'))
            if t and t not in seen:
                seen.add(t)
                out.append(t)
    return out


def profile_of(doc):
    """pokedex_entries 是空的（417/496/651/652 就是这种）时，退一步用 profile。

    同一份 MIT 数据集里的另一块中文正文，来自神奇宝贝百科的「外形 / 习性」段，
    不是图鉴文本，所以写回时会换一个 flavor_src 标记，页面上一眼能看出出处不同。
    仍然是百科已有的原文，不编、不改写、不翻译。
    """
    t = clean(doc.get('profile'))
    if not t:
        return []
    # 百科的这一段通常中间用空格分了「外形」和「习性」，按句号切成 1-2 条，
    # 免得整段 300 字一股脑塞进详情页的那个小框里。
    parts = [x.strip() for x in re.split(r'(?<=。)', t) if x.strip()]
    if len(parts) <= 2:
        return [t]
    return [''.join(parts[:len(parts) // 2]), ''.join(parts[len(parts) // 2:])]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry', action='store_true', help='只报告，不写文件')
    ap.add_argument('--limit', type=int, default=0, help='只处理前 N 只（试跑用）')
    ap.add_argument('--force', action='store_true', help='已有说明的也重新查')
    args = ap.parse_args()

    files = sorted(f for f in os.listdir(PK_DIR) if f.endswith('.json'))
    targets = []
    for f in files:
        p = os.path.join(PK_DIR, f)
        with io.open(p, encoding='utf-8') as fh:
            d = json.load(fh)
        if args.force or not d.get('flavor_zh'):
            targets.append((p, d))
    print('图鉴 %d 只，需要补说明 %d 只%s' % (len(files), len(targets), '（dry run）' if args.dry else ''))
    if args.limit:
        targets = targets[:args.limit]
        print('本次只跑前 %d 只' % len(targets))

    idx = build_index()
    ok = fail = 0
    fails = []
    for i, (path, doc) in enumerate(targets, 1):
        pid = doc.get('id')
        name = idx.get(pid)
        if not name and pid > 1000:
            # 2026-11-13 更正：这里原来直接跳过，理由是「数据集止于 No.1000」——错了。
            # 真实原因不是数据集没有，而是 GitHub contents API 一次只返回 1000 项，
            # 索引就停在第 1000 个文件。实际 data/pokemon/ 里有 1001-1025 的完整文件
            # （实测 1001-古简蜗.json、1025-桃歹郎.json 都是 200 且有 pokedex_entries）。
            # 所以 1000 以后照常按「四位编号-中文名.json」拼 URL 去取，别用索引。
            name = '%04d-%s.json' % (pid, doc.get('name_zh') or '')
        if not name:
            name = '%04d-%s.json' % (pid, doc.get('name_zh') or '')
        url = REPO + '/data/pokemon/' + urllib.parse.quote(name)
        txt = get(url)
        got = []
        src_tag = SRC_TAG
        if txt:
            try:
                j = json.loads(txt)
                got = entries_of(j)
                if not got:
                    # 没有图鉴文本（417 帕奇利兹 / 496 青藤蛇 / 651 胖胖哈力 / 652 布里卡隆
                    # 这四个源站就是空的），退一步用同一份数据集里的「外形 / 习性」段。
                    got = profile_of(j)
                    if got:
                        src_tag = SRC_TAG + ' / 外形习性段'
            except Exception as e:                   # noqa: BLE001
                print('   ! 解析失败', name, e)
        if got:
            ok += 1
            print('[%d/%d] %s %s  %d 条：%s' % (i, len(targets), pid, doc['name_zh'], len(got), got[0][:40]))
            if not args.dry:
                doc['flavor_zh'] = got
                doc['flavor_src'] = src_tag
                tmp = path + '.tmp'
                with io.open(tmp, 'w', encoding='utf-8', newline='\n') as fh:
                    json.dump(doc, fh, ensure_ascii=False, indent=1)
                    fh.write('\n')
                os.replace(tmp, path)
        else:
            fail += 1
            fails.append('%d %s' % (pid, doc.get('name_zh')))
            print('[%d/%d] %s %s  没拿到' % (i, len(targets), pid, doc.get('name_zh')))
        time.sleep(0.4)

    print('-' * 56)
    print('成功 %d / 失败 %d%s' % (ok, fail, '（未写盘）' if args.dry else ''))
    if fails:
        print('失败清单：', '、'.join(fails))
    return 0 if not fail else 1


if __name__ == '__main__':
    sys.exit(main())
