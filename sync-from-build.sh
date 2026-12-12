#!/bin/bash
# Pull the current published build into this folder and rewrite it to run standalone.
# usage: sync-from-build.sh "<iframe src from the hosted page, with ?lease=...>"
set -e
SRC="$1"
HERE="$(cd "$(dirname "$0")" && pwd)"
BASE=$(python3 -c "import sys,urllib.parse;u=urllib.parse.urlparse(sys.argv[1]);print(u.scheme+'://'+u.netloc)" "$SRC")
L=$(python3 -c "import sys,urllib.parse;u=urllib.parse.urlparse(sys.argv[1]);print(urllib.parse.parse_qs(u.query)['lease'][0])" "$SRC")
echo "base=$BASE"
cd "$HERE"
curl -fsS -o /tmp/platform-index.html "$BASE/index.html?lease=$L"
curl -fsS -o main.css "$BASE/main.css?lease=$L"
curl -fsS -o main.js  "$BASE/main.js?lease=$L"
mkdir -p assets
python3 - "$BASE" "$L" <<'PY'
import re, subprocess, sys, os
base, lease = sys.argv[1], sys.argv[2]
s = open('/tmp/platform-index.html', encoding='utf-8').read()
docs = re.search(r'"documents":\[([^\]]*)\]', s).group(1)
files = [d.strip('"') for d in docs.split(',') if d.strip()]
ok = 0
for f in files:
    out = os.path.join('assets', os.path.basename(f))
    r = subprocess.run(['curl','-fsS','-o',out,'%s/%s?lease=%s' % (base, f, lease)])
    ok += (r.returncode == 0)
print('assets fetched: %d/%d' % (ok, len(files)))
# rewrite the host and lease out of css/js so every path is local
for name in ('main.css','main.js'):
    t = open(name, encoding='utf-8').read()
    t = t.replace(base + '/', '')
    t = re.sub(r'\?lease=eyJ[A-Za-z0-9._\-]+', '', t)
    open(name, 'w', encoding='utf-8').write(t)
    print(name, 'host refs left:', t.count('instinctusercontent'))
PY
python3 build-single.py /downloads/index.html
echo "--- version stamp in build:"
python3 - <<'PY'
import re
s = open('main.js', encoding='utf-8').read()
m = re.search(r'BUILD_STAMP = "((?:\\u[0-9A-Fa-f]{4}|\s|\d)+)"', s)
print(m.group(1).encode().decode('unicode_escape') if m else 'stamp not found')
PY
