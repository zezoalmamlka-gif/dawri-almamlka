"""Build the single-file index.html (all CSS, JS and assets inlined) from the site folder."""
import base64, os, re, sys
MIMES = {'.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.otf':'font/otf',
         '.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'}
here = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(here), 'index.html')
def datauri(name):
    ext = os.path.splitext(name)[1].lower()
    with open(os.path.join(here, name), 'rb') as f:
        return 'data:%s;base64,%s' % (MIMES.get(ext, 'application/octet-stream'), base64.b64encode(f.read()).decode())
css = open(os.path.join(here,'main.css'), encoding='utf-8').read()
js  = open(os.path.join(here,'main.js'), encoding='utf-8').read()
refs = sorted(set(re.findall(r'assets/[A-Za-z0-9._-]+', css)) | set(re.findall(r'assets/[A-Za-z0-9._-]+', js)))
missing = [r for r in refs if not os.path.exists(os.path.join(here, r))]
if missing:
    sys.exit('missing assets: %s' % missing)
for a in refs:
    u = datauri(a)
    # the bundle writes './assets/x.jpg' in places and 'assets/x.jpg' in others: replace the
    # './' form first so a stray './' never lands in front of the data URI.
    for text in (css, js):
        pass
    css = css.replace('./' + a, u).replace(a, u)
    js = js.replace('./' + a, u).replace(a, u)
html = open(os.path.join(here,'index.html'), encoding='utf-8').read()
html = html.replace('<link rel="stylesheet" href="main.css">', '<style>\n'+css+'\n</style>')
html = html.replace('<script src="main.js"></script>', '<script>\n'+js+'\n</script>')
open(out, 'w', encoding='utf-8').write(html)
print('wrote %s (%d bytes, %d assets inlined)' % (out, os.path.getsize(out), len(refs)))
