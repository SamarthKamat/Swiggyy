#!/usr/bin/env python3
"""Fetch openly licensed food photos from Wikimedia Commons for the prototype (run once; outputs are committed).
Only CC0, public-domain, CC BY and CC BY-SA files are used; every photo's author and licence go to photos.json
and are shown on the site's credits panel.  Usage: python3 scripts/fetch_photos.py [key ...]"""
import io, json, re, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image, ImageOps

SITE = Path(__file__).resolve().parent.parent
OUT = SITE / 'src/assets/photos'
UA = {'User-Agent': 'CampusRunPrototype/1.0 (non-commercial student prototype)'}
API = 'https://commons.wikimedia.org/w/api.php?'
OK_LIC = re.compile(r'^(CC0|Public domain|PD|CC BY(-SA)? \d\.\d|CC BY(-SA)? \d\.\d [A-Za-z]+|CC-BY(-SA)?-\d\.\d)', re.I)

Q = {  # key: [queries in order of preference]
  # restaurant covers
  'cover_rr_102': ['North Indian thali'], 'cover_rr_101': ['Goan fish thali', 'Goan fish curry rice'],
  'cover_rr_103': ['Hyderabadi chicken biryani'], 'cover_rr_107': ['Hakka noodles'], 'cover_rr_106': ['chicken salad bowl'],
  'cover_rr_105': ['chocolate truffle cake'], 'cover_rr_108': ['Ros omelette', 'pav bhaji'], 'cover_rr_109': ['South Indian meals banana leaf', 'South Indian thali'],
  'cover_rr_110': ['ramen bowl'], 'cover_rr_111': ['Margherita pizza'], 'cover_rr_112': ['kathi roll', 'chicken tikka roll'],
  'cover_rr_113': ['Buddha bowl'], 'cover_rr_114': ['Masala dosa'], 'cover_rr_115': ['chicken burger with fries', 'hamburger fries'],
  'cover_rr_116': ['Vada pav', 'masala chai'], 'cover_rr_117': ['Serradura', 'Bebinca'], 'cover_rr_118': ['Chicken cafreal', 'tandoori chicken'],
  'cover_rr_104': ['Prawn rava fry', 'fried prawns'],
  # Mapusa Masala House
  'rr_102_1': ['vegetarian thali'], 'rr_102_2': ['paneer thali', 'paneer butter masala thali'], 'rr_102_3': ['chicken thali'],
  'rr_102_4': ['fish curry rice', 'Goan fish curry'], 'rr_102_5': ['Paneer butter masala'], 'rr_102_6': ['Dal makhani'],
  'rr_102_7': ['Butter chicken'], 'rr_102_8': ['butter naan', 'naan bread'], 'rr_102_9': ['Jeera rice'],
  'rr_102_10': ['Gulab jamun'], 'rr_102_11': ['Phirni', 'kheer'], 'rr_102_12': ['chaas buttermilk', 'masala chaas'],
  # Xacuti & Co.
  'rr_101_1': ['Goan fish thali'], 'rr_101_2': ['prawn curry rice', 'prawn curry'], 'rr_101_3': ['Chicken xacuti', 'xacuti'],
  'rr_101_4': ['vegetable curry Goa', 'mixed vegetable curry'], 'rr_101_5': ['mushroom curry'], 'rr_101_6': ['Goan poi bread', 'poi bread'],
  'rr_101_7': ['Bebinca'], 'rr_101_8': ['Sol kadhi', 'kokum'],
  # Bicholim Biryani Bros
  'rr_103_1': ['chicken dum biryani'], 'rr_103_2': ['mutton biryani'], 'rr_103_3': ['egg biryani'], 'rr_103_4': ['vegetable biryani'],
  'rr_103_5': ['paneer biryani', 'paneer tikka'], 'rr_103_6': ['boondi raita', 'raita'], 'rr_103_7': ['mirchi ka salan'], 'rr_103_8': ['double ka meetha', 'bread pudding Indian'],
  # Instamart
  'im_chips': ['potato chips bowl'], 'im_coldcoffee': ['iced coffee glass', 'cold coffee'], 'im_noodles': ['instant noodles'],
  'im_proteinbar': ['protein bar', 'granola bar'], 'im_chocolate': ['dark chocolate bar'], 'im_peanuts': ['salted peanuts'],
  'im_lassi': ['mango lassi'], 'im_cookies': ['chocolate chip cookies'], 'im_yogurt': ['greek yogurt bowl', 'yogurt bowl'],
  'im_partykit': ['paper plates cups party', 'paper cups'], 'im_candles': ['birthday candles'], 'im_bananas': ['bananas bunch'],
  'cap_sweet': ['gulab jamun bowl', 'gulab jamun'],
}

def fetch(url, tries=8):
    """GET with polite backoff: Wikimedia rate-limits shared IPs and says how long to wait in Retry-After."""
    for a in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or a == tries - 1: raise
            time.sleep(max(int(e.headers.get('retry-after') or 0), 45 * (a + 1)))
        except Exception:
            if a == tries - 1: raise
            time.sleep(3 * (a + 1))

def api(**p):
    p.update(format='json', formatversion=2)
    for a in range(8):
        r = json.loads(fetch(API + urllib.parse.urlencode(p)))
        if (r.get('error') or {}).get('code') != 'cirrussearch-too-busy-error': return r
        time.sleep(6 + 4 * a)
    return r

def strip(html): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', re.sub(r'<(style|script)\b.*?</\1>', '', html or '', flags=re.S))).strip()

WIKI = 'https://commons.wikimedia.org/w/index.php?'

def file_info(title):
    """Licence, author, size and original URL from the file's description page (HTML pages are cached; api.php is
    heavily rate-limited for shared cloud IPs)."""
    b = fetch('https://commons.wikimedia.org/wiki/' + urllib.parse.quote(title.replace(' ', '_'))).decode('utf8', 'ignore').replace('&#95;', '_')
    lic = strip((re.search(r'class="licensetpl_short"[^>]*>(.*?)</span>', b, re.S) or [None, ''])[1])
    url = re.search(r'class="fullMedia".*?href="(https://upload\.wikimedia\.org/wikipedia/commons/[^"?]+)', b, re.S)
    size = re.search(r'class="fileInfo">\(([\d,]+) × ([\d,]+) pixels', b)
    mime = (re.search(r'mime-type">([^<]+)<', b) or [None, ''])[1]
    aut = re.search(r'id="fileinfotpl_aut".*?</td>\s*<td[^>]*>(.*?)</td>', b, re.S)
    if not (url and size): return None
    w, h = (int(x.replace(',', '')) for x in size.groups())
    o = url.group(1); name = o.rsplit('/', 1)[1]
    thumb = o.replace('/wikipedia/commons/', '/wikipedia/commons/thumb/') + '/1280px-' + name   # a standard cached size
    return {'title': title, 'thumb': thumb, 'page': 'https://commons.wikimedia.org/wiki/' + urllib.parse.quote(title.replace(' ', '_')),
            'license': lic, 'license_url': strip((re.search(r'class="licensetpl_link"[^>]*>(.*?)</span>', b, re.S) or [None, ''])[1]),
            'author': strip(aut.group(1))[:120] if aut else '', 'w': w, 'h': h, 'mime': mime}

CATS = {'cover_rr_102': ['Thali', 'North Indian cuisine'], 'cover_rr_101': ['Goan cuisine', 'Fish curry'], 'cover_rr_103': ['Hyderabadi biryani', 'Biryani'], 'cover_rr_107': ['Hakka noodles', 'Chow mein'], 'cover_rr_106': ['Chicken salads', 'Salads'], 'cover_rr_105': ['Chocolate cakes', 'Chocolate truffle cake'], 'cover_rr_108': ['Pav bhaji', 'Ros omelette'], 'cover_rr_109': ['Banana leaf meals', 'South Indian cuisine'], 'cover_rr_110': ['Ramen'], 'cover_rr_111': ['Pizza Margherita', 'Pizzas'], 'cover_rr_112': ['Kati rolls', 'Kathi rolls'], 'cover_rr_113': ['Buddha bowls', 'Grain bowls'], 'cover_rr_114': ['Masala dosa', 'Dosa'], 'cover_rr_115': ['Hamburgers with french fries', 'Hamburgers'], 'cover_rr_116': ['Vada pav'], 'cover_rr_117': ['Serradura', 'Bebinca'], 'cover_rr_118': ['Cafreal', 'Tandoori chicken'], 'cover_rr_104': ['Prawn dishes', 'Fried prawns'], 'rr_102_1': ['Thali'], 'rr_102_2': ['Paneer dishes', 'Thali'], 'rr_102_3': ['Chicken curry', 'Thali'], 'rr_102_4': ['Fish curry'], 'rr_102_5': ['Paneer butter masala', 'Shahi paneer', 'Paneer dishes'], 'rr_102_6': ['Dal makhani', 'Dal'], 'rr_102_7': ['Butter chicken', 'Chicken tikka masala'], 'rr_102_8': ['Naan'], 'rr_102_9': ['Jeera rice', 'Pulao'], 'rr_102_10': ['Gulab jamun'], 'rr_102_11': ['Phirni', 'Kheer'], 'rr_102_12': ['Chaas', 'Buttermilk'], 'rr_101_1': ['Goan cuisine', 'Fish curry'], 'rr_101_2': ['Prawn curry', 'Prawn dishes'], 'rr_101_3': ['Xacuti'], 'rr_101_4': ['Vegetable curries', 'Curries'], 'rr_101_5': ['Mushroom dishes'], 'rr_101_6': ['Poi (bread)', 'Pão'], 'rr_101_7': ['Bebinca'], 'rr_101_8': ['Sol kadhi', 'Kokum'], 'rr_103_1': ['Chicken biryani', 'Biryani'], 'rr_103_2': ['Mutton biryani', 'Biryani'], 'rr_103_3': ['Egg biryani', 'Biryani'], 'rr_103_4': ['Vegetable biryani', 'Pulao'], 'rr_103_5': ['Paneer tikka', 'Paneer dishes'], 'rr_103_6': ['Raita'], 'rr_103_7': ['Mirchi ka salan', 'Curries'], 'rr_103_8': ['Double ka meetha', 'Bread pudding'], 'im_chips': ['Potato chips'], 'im_coldcoffee': ['Iced coffee'], 'im_noodles': ['Instant noodles'], 'im_proteinbar': ['Protein bars', 'Granola bars'], 'im_chocolate': ['Dark chocolate', 'Chocolate bars'], 'im_peanuts': ['Peanuts as food', 'Peanuts'], 'im_lassi': ['Lassi', 'Mango lassi'], 'im_cookies': ['Chocolate chip cookies'], 'im_yogurt': ['Yogurt', 'Strained yogurt'], 'im_partykit': ['Disposable tableware', 'Paper cups'], 'im_candles': ['Birthday candles', 'Birthday cakes'], 'im_bananas': ['Bananas'], 'cap_dal': ['Dal tadka', 'Dal'], 'cap_rice': ['Basmati rice', 'Cooked rice'], 'cap_curry': ['Paneer butter masala', 'Paneer dishes'], 'cap_sweet': ['Gulab jamun']}

def from_category(cat):
    """File titles listed on a category page (cached HTML; CirrusSearch refuses busy shared IPs)."""
    try: b = fetch('https://commons.wikimedia.org/wiki/Category:' + urllib.parse.quote(cat.replace(' ', '_')), tries=2).decode('utf8', 'ignore')
    except Exception: return []
    return list(dict.fromkeys(urllib.parse.unquote(t).replace('_', ' ') for t in re.findall(r'href="/wiki/(File:[^"#?]+\.(?:jpe?g|JPE?G|png|PNG|webp))"', b)))

def candidates(q, key=None):
    titles = []
    for cat in CATS.get(key, []):
        titles += [t for t in from_category(cat) if t not in titles]
        if len(titles) >= 24: break
    for t in titles[:24]:
        time.sleep(0.8)
        try: c = file_info(t)
        except Exception as e: print('  skip', t[:60], e, flush=True); continue
        if not c or c['mime'] not in ('image/jpeg', 'image/png', 'image/webp'): continue
        if not OK_LIC.match(c['license']) or c['w'] < 1000 or c['h'] < 600 or not (1.05 < c['w'] / max(c['h'], 1) < 1.9): continue
        yield c

get = fetch

def download(thumb):
    """Try the standard (cached) thumbnail widths; Wikimedia refuses to render uncached sizes for busy shared IPs."""
    base, name = thumb.rsplit('/', 1)
    name = name.split('px-', 1)[1] if 'px-' in name else name
    for w in (1280, 960, 640, 500):
        try: return fetch(f'{base}/{w}px-{name}', tries=1)
        except Exception: time.sleep(1.5)
    raise RuntimeError('no cached thumbnail size available')

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    meta_p = OUT / 'photos.json'; meta = json.load(open(meta_p)) if meta_p.exists() else {}
    skip = {k: int(v) for k, v in (a.split('=') for a in sys.argv[1:] if '=' in a)}   # key=N skips the first N good candidates
    keys = [a.split('=')[0] for a in sys.argv[1:]] or [k for k in Q if not (OUT / f'{k}.webp').exists()]
    used = {m['title'] for m in meta.values()}
    for k in keys:
        done = False; n = skip.get(k, 0); tried = 0
        for c in candidates(Q[k][0], k):
            if c['title'] in used: continue
            if n > 0: n -= 1; continue
            tried += 1
            try: raw = download(c['thumb'])
            except Exception as e:
                print(f'  {k}: {c["title"][5:60]} unavailable', flush=True)
                if tried >= 6: break
                continue
            im = ImageOps.fit(Image.open(io.BytesIO(raw)).convert('RGB'), (560, 560) if not k.startswith('cover_') else (900, 560), Image.LANCZOS, centering=(0.5, 0.5))
            im.save(OUT / f'{k}.webp', 'WEBP', quality=74, method=6)
            meta[k] = {kk: c[kk] for kk in ('title', 'page', 'license', 'license_url', 'author')}; used.add(c['title'])
            json.dump(meta, open(meta_p, 'w'), indent=1, ensure_ascii=False)
            print(f"{k}: {c['title'][5:70]} | {c['license']} | {(OUT / f'{k}.webp').stat().st_size // 1024} KB", flush=True)
            done = True; time.sleep(2); break
        if not done: print(f'{k}: NO MATCH', flush=True)
