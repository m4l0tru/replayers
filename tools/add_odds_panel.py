#!/usr/bin/env python3
"""Ajoute le panneau « Cote du pot / équité » (odds.css + odds.js) aux replayers.
Usage : python3 tools/add_odds_panel.py   (depuis la racine du dépôt ; idempotent)
Patche les pages mainXX.html et le modèle embarqué dans app/index.html."""
import glob, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = open(os.path.join(ROOT, 'tools', 'odds.css'), encoding='utf8').read()
JS = open(os.path.join(ROOT, 'tools', 'odds.js'), encoding='utf8').read()
ASIDE = '  <aside id="odds" aria-live="polite"></aside>\n'
HOOK_OLD = "document.getElementById('next').disabled = cur === steps.length - 1;\n"
HOOK_NEW = HOOK_OLD + "    if (window.__odds) { try { window.__odds(steps, cur, D, amt); } catch (e) {} }\n"
CTRL_END = '<span class="cnt" id="cnt"></span>\n  </div>\n'

def patch_page(h):
    if 'id="odds"' in h:   # déjà installé : on met à jour le CSS et le script
        h2 = re.sub(r'<script id="odds-js">.*?</script>', lambda m: '<script id="odds-js">\n' + JS + '</script>', h, count=1, flags=re.S)
        h2 = re.sub(r'/\* odds-panel.*?(?=</style>)', lambda m: CSS, h2, count=1, flags=re.S)
        return None if h2 == h else h2
    assert h.count('</style>') >= 1 and CTRL_END in h and HOOK_OLD in h and re.search(r'<script>\s*var DATA', h)
    h = h.replace('</style>', CSS + '</style>', 1)
    h = h.replace(CTRL_END, CTRL_END + ASIDE, 1)
    h = re.sub(r'<script>(\s*var DATA)', lambda m: '<script id="odds-js">\n' + JS + '</script>\n<script>' + m.group(1), h, count=1)
    h = h.replace(HOOK_OLD, HOOK_NEW, 1)
    return h

n = 0
for f in sorted(glob.glob(os.path.join(ROOT, '*.html'))):
    h = open(f, encoding='utf8').read()
    if 'var DATA' not in h:
        continue
    out = patch_page(h)
    if out is None:
        continue
    open(f, 'w', encoding='utf8').write(out); n += 1
print('pages patchées :', n)

# modèle embarqué dans l'outil en libre-service
app = os.path.join(ROOT, 'app', 'index.html')
h = open(app, encoding='utf8').read()
m = re.search(r'^(  var T = )(\{.*\});$', h, re.M)
if m and 'id=\\"odds\\"' not in m.group(2) and 'id="odds"' not in json.loads(m.group(2))['body']:
    T = json.loads(m.group(2))
    assert '</style>' in T['head'] and CTRL_END in T['body'] and HOOK_OLD in T['js']
    T['head'] = T['head'].replace('</style>', CSS + '</style>', 1)
    T['body'] = T['body'].replace(CTRL_END, CTRL_END + ASIDE, 1).rstrip('\n') + '\n<script id=\"odds-js\">\n' + JS + '</script>\n'
    T['js'] = T['js'].replace(HOOK_OLD, HOOK_NEW, 1)
    s = json.dumps(T, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    h = h[:m.start()] + m.group(1) + s + ';' + h[m.end():]
    open(app, 'w', encoding='utf8').write(h)
    print('app/index.html : modèle patché')
