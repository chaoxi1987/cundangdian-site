# -*- coding: utf-8 -*-
"""One-off full-package release helper: backup, overwrite, and SHA256 verify.
Never deletes remote files. The SSH key is referenced by path only.
"""
import argparse
import base64
import hashlib
import json
import subprocess
import zipfile
from pathlib import Path

SITE = Path(r"F:\AI\网站\网站项目")
KEY = r"C:\Users\chaoxi\.ssh\cundangdian_deploy"
HOST = "root@39.96.82.205"
ROOT = "/www/wwwroot/www.cundangdian.com"
BACKUP_DIR = "/www/backup/cundangdian"


def remote_python(source, data, timeout=600):
    encoded = base64.b64encode(json.dumps(data, ensure_ascii=False).encode("utf-8")).decode()
    wrapped = (
        "import json,base64\n"
        "data=json.loads(base64.b64decode('%s').decode('utf-8'))\n" % encoded
    ) + source
    cmd = "python3 -"
    p = subprocess.run(
        ["ssh", "-i", KEY, "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new",
         "-o", "ConnectTimeout=15", HOST, cmd],
        input=wrapped,
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8", errors="replace", timeout=timeout)
    if p.returncode:
        raise RuntimeError(p.stdout)
    return json.loads(p.stdout.strip().splitlines()[-1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("zip", type=Path)
    ap.add_argument("mode", choices=["backup", "upload", "verify"])
    args = ap.parse_args()
    stamp = args.zip.stem.replace("dist-主站-", "")
    with zipfile.ZipFile(args.zip) as z:
        bad = z.testzip()
        if bad:
            raise RuntimeError("CRC failed: " + bad)
        expected = {n: hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist() if not n.endswith("/")}
    print("zip_crc_ok files=%d" % len(expected), flush=True)

    if args.mode == "backup":
        result = remote_python(r'''
import hashlib,json,os,subprocess
root=data['root']; backup_dir=data['backup_dir']; expected=data['expected']; backup=data['backup']
existing=[]
for rel in sorted(expected):
    p=os.path.join(root,rel)
    if os.path.isfile(p): existing.append(rel)
os.makedirs(backup_dir,exist_ok=True)
if existing:
    payload='\n'.join(existing)+'\n'
    p=subprocess.run(['tar','czf',backup,'-C',root,'-T','-'],input=payload,universal_newlines=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    if p.returncode: raise RuntimeError(p.stderr)
print(json.dumps({'backup':backup,'existing':len(existing),'package_files':len(expected),'bytes':os.path.getsize(backup)},ensure_ascii=False))
''', {"root": ROOT, "backup_dir": BACKUP_DIR, "expected": expected,
      "backup": BACKUP_DIR + "/dist-main-%s-before.tar.gz" % stamp})
    elif args.mode == "upload":
        tar = subprocess.Popen(["tar", "czf", "-", "-C", str(SITE / "dist"), "."], stdout=subprocess.PIPE)
        ssh = subprocess.Popen(
            ["ssh", "-i", KEY, "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new",
             "-o", "ConnectTimeout=15", HOST, "cd %s && tar xzf - --owner=www --group=www" % ROOT],
            stdin=tar.stdout)
        tar.stdout.close()
        rc = ssh.wait()
        trc = tar.wait()
        if rc or trc:
            raise RuntimeError("upload failed ssh=%s tar=%s" % (rc, trc))
        result = {"uploaded": len(expected)}
    else:
        result = remote_python(r'''
import hashlib,json,os
root=data['root']; expected=data['expected']; missing=[]; different=[]; checked=0
for rel in sorted(expected):
    p=os.path.join(root,rel)
    if not os.path.isfile(p): missing.append(rel); continue
    h=hashlib.sha256()
    with open(p,'rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''): h.update(chunk)
    checked+=1
    if h.hexdigest()!=expected[rel]: different.append(rel)
print(json.dumps({'checked':checked,'different':different,'missing':missing},ensure_ascii=False))
''', {"root": ROOT, "expected": expected}, timeout=600)
    print(json.dumps(result, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
