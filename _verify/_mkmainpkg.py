"""主站出包后的校验与清单生成：zip CRC、条目数、逐个 SHA256 比对 dist，并写出
文件清单-主站-<stamp>.txt 与 抽验基线-主站-<stamp>.txt（格式与旧包一致）。
用法：cd 网站项目 && py -3 _verify/_mkmainpkg.py 20261201-2054
zip 需先自行用 Compress-Archive 生成在 网站版本/ 下。"""
import zipfile, os, hashlib, sys

stamp = sys.argv[1] if len(sys.argv) > 1 else '20261201-2054'
zpath = '网站版本/dist-主站-%s.zip' % stamp
z = zipfile.ZipFile(zpath)
bad = z.testzip()
print('ZIP CRC:', 'ok' if bad is None else 'BAD %s' % bad)

entries = [i for i in z.infolist() if not i.is_dir()]
print('zip entries:', len(entries))

dist_files = []
for root, dirs, files in os.walk('dist'):
    for fn in files:
        full = os.path.join(root, fn)
        rel = os.path.relpath(full, 'dist').replace(os.sep, '/')
        dist_files.append((rel, full))
dist_files.sort()

zn = set(i.filename for i in entries)
dn = set(r for r, _ in dist_files)
print('dist files:', len(dn))
print('only zip:', sorted(zn - dn)[:5])
print('only dist:', sorted(dn - zn)[:5])

hashes = {}
mismatch = []
for rel, full in dist_files:
    data = open(full, 'rb').read()
    h = hashlib.sha256(data).hexdigest()
    hashes[rel] = (len(data), h)
    if hashlib.sha256(z.read(rel)).hexdigest() != h:
        mismatch.append(rel)
print('per-entry sha256 mismatches:', len(mismatch), mismatch[:5])

lines = ['相对路径\t字节\tSHA256']
for rel in sorted(hashes):
    size, h = hashes[rel]
    lines.append('%s\t%d\t%s' % (rel, size, h))
open('网站版本/文件清单-主站-%s.txt' % stamp, 'wb').write('\r\n'.join(lines).encode('utf-8'))
print('manifest rows:', len(lines) - 1)

key = ['index.html', 'sitemap.xml', 'rss.xml', 'search-index.json',
       'c/deals/index.html', 'week/index.html', 'week/pc/index.html',
       'blog/c/site/index.html', 'tools/index.html']
bl = ['路径\t字节\tSHA256（上传后逐字节比对）']
for p in key:
    size, h = hashes[p]
    bl.append('%s\t%d\t%s' % (p, size, h))
open('网站版本/抽验基线-主站-%s.txt' % stamp, 'wb').write(('\r\n'.join(bl) + '\r\n').encode('utf-8'))
print('baseline rows:', len(bl) - 1)

zh = hashlib.sha256(open(zpath, 'rb').read()).hexdigest()
print('zip bytes:', os.path.getsize(zpath))
print('zip sha256:', zh)
