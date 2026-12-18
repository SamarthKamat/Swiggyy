#!/usr/bin/env python3
"""Bake the real-world terrain assets for the CampusRun map (run once; outputs are committed).

Imagery: Sentinel-2 cloudless 2023 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2023), CC BY-NC-SA 4.0.
Elevation: Terrain Tiles on AWS Open Data (Mapzen terrarium; SRTM, GMTED, ETOPO1 and other public sources).
Route and places: OpenStreetMap contributors (ODbL) via OSRM and Nominatim (see site/geo/*.json).

Outputs in src/assets/geo/: sat_inner.webp, sat_outer.webp, dem.bin (Int16 decimetres) and geo.json.
Usage: python3 scripts/bake_geo.py
"""
import io, json, math, struct, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

SITE = Path(__file__).resolve().parent.parent
OUT = SITE / 'src/assets/geo'
UA = {'User-Agent': 'CampusRunPrototype/1.0 (non-commercial student prototype)'}
SAT = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/{z}/{y}/{x}.jpg'
DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
INNER = (73.715, 15.475, 74.085, 15.665)   # west, south, east, north: Mapusa, Bicholim, Sanquelim, GIM, the coast and Panaji
OUTER = (73.35, 15.15, 74.45, 16.00)       # context ring out to the Western Ghats and the sea, fades into fog

def fetch(url):
    for a in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return r.read()
        except Exception:
            if a == 4: raise
            time.sleep(1.5 * (a + 1))

tx = lambda lon, z: (lon + 180) / 360 * 2 ** z
ty = lambda lat, z: (1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * 2 ** z

def mosaic(fmt, z, bbox, mode):
    w, s, e, n = bbox
    x0, x1, y0, y1 = int(tx(w, z)), int(tx(e, z)), int(ty(n, z)), int(ty(s, z))
    img = Image.new(mode, ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
    jobs = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    with ThreadPoolExecutor(8) as ex:
        for (x, y), data in zip(jobs, ex.map(lambda j: fetch(fmt.format(z=z, x=j[0], y=j[1])), jobs)):
            img.paste(Image.open(io.BytesIO(data)).convert(mode), ((x - x0) * 256, (y - y0) * 256))
    print(f'  z{z}: {len(jobs)} tiles -> {img.size}')
    return np.asarray(img).astype(np.float32), x0, y0

def to_equirect(a, x0, y0, z, bbox, ow, oh):
    """Resample a Web Mercator mosaic onto a regular lon/lat grid (bilinear, separable)."""
    w, s, e, n = bbox
    px = np.array([(tx(w + (i + .5) / ow * (e - w), z) - x0) * 256 - .5 for i in range(ow)])
    py = np.array([(ty(n - (j + .5) / oh * (n - s), z) - y0) * 256 - .5 for j in range(oh)])
    iy = np.clip(py.astype(int), 0, a.shape[0] - 2); fy = (py - iy)[:, None, None]
    a = a[iy] * (1 - fy) + a[iy + 1] * fy
    ix = np.clip(px.astype(int), 0, a.shape[1] - 2); fx = (px - ix)[None, :, None]
    return a[:, ix] * (1 - fx) + a[:, ix + 1] * fx

def size_m(bbox):
    w, s, e, n = bbox; lat = math.radians((s + n) / 2)
    return (e - w) * 111320 * math.cos(lat), (n - s) * 110574

def sat(bbox, z, out_w, name, q):
    wm, hm = size_m(bbox); out_h = round(out_w * hm / wm)
    a, x0, y0 = mosaic(SAT, z, bbox, 'RGB')
    native_w = round((tx(bbox[2], z) - tx(bbox[0], z)) * 256)
    eq = to_equirect(a, x0, y0, z, bbox, native_w, round(native_w * hm / wm))
    img = Image.fromarray(np.clip(eq, 0, 255).astype(np.uint8)).resize((out_w, out_h), Image.LANCZOS)
    img.save(OUT / name, 'WEBP', quality=q, method=6)
    print(f'  {name}: {img.size}, {(OUT / name).stat().st_size / 1024:.0f} KB')
    return img.size

def dem(bbox, z, gw):
    wm, hm = size_m(bbox); gh = round(gw * hm / wm)
    a, x0, y0 = mosaic(DEM, z, bbox, 'RGB')
    eq = to_equirect(a, x0, y0, z, bbox, gw, gh)
    h = eq[..., 0] * 256 + eq[..., 1] + eq[..., 2] / 256 - 32768
    h = np.clip(h, -30, 3000)
    print(f'  dem {gw}x{gh}: min {h.min():.0f} m, max {h.max():.0f} m')
    return np.round(h * 10).astype('<i2'), gw, gh

def simplify(pts, tol):
    """Douglas-Peucker on (x, y) metres."""
    if len(pts) < 3: return pts
    a, b = np.array(pts[0]), np.array(pts[-1]); ab = b - a; L = np.hypot(*ab) or 1e-9
    d = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / L for p in pts[1:-1]]
    i = int(np.argmax(d)) + 1
    if d[i - 1] > tol: return simplify(pts[:i + 1], tol)[:-1] + simplify(pts[i:], tol)
    return [pts[0], pts[-1]]

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    print('satellite'); si = sat(INNER, 14, 4096, 'sat_inner.webp', 84); so = sat(OUTER, 12, 2048, 'sat_outer.webp', 80)
    print('elevation'); di, diw, dih = dem(INNER, 12, 512); do_, dow, doh = dem(OUTER, 10, 256)
    with open(OUT / 'dem.bin', 'wb') as f:
        f.write(struct.pack('<4H', diw, dih, dow, doh)); f.write(di.tobytes()); f.write(do_.tobytes())
    print(f'  dem.bin {(OUT / "dem.bin").stat().st_size / 1024:.0f} KB')
    route = json.load(open(SITE / 'geo/route_osrm.json'))
    lat0 = math.radians(15.57); kx, ky = 111320 * math.cos(lat0), 110574
    xy = [(lon * kx, lat * ky) for lon, lat in route['coordinates']]
    keep = simplify(xy, 4.0)
    coords = [[round(x / kx, 6), round(y / ky, 6)] for x, y in keep]
    places = {
        'hub': {'name': 'CampusRun Hub · Mapusa', 'lat': 15.592, 'lng': 73.8105, 'kind': 'hub'},
        'gate': {'name': 'GIM Gate Shelf', 'lat': coords[-1][1], 'lng': coords[-1][0], 'kind': 'gate'},
        'gim': {'name': 'Goa Institute of Management', 'lat': 15.5698374, 'lng': 74.0271058, 'kind': 'campus'},
        'mapusa': {'name': 'Mapusa', 'lat': 15.590853, 'lng': 73.8102146, 'kind': 'town'},
        'bicholim': {'name': 'Bicholim', 'lat': 15.5901839, 'lng': 73.9457801, 'kind': 'town'},
        'sanquelim': {'name': 'Sanquelim', 'lat': 15.5626483, 'lng': 74.0114543, 'kind': 'town'},
        'panaji': {'name': 'Panaji', 'lat': 15.4989946, 'lng': 73.8282141, 'kind': 'city'},
        'sea': {'name': 'Arabian Sea', 'lat': 15.585, 'lng': 73.728, 'kind': 'water'},
    }
    geo = {
        'inner': {'bbox': INNER, 'tex': si, 'dem': [diw, dih]}, 'outer': {'bbox': OUTER, 'tex': so, 'dem': [dow, doh]},
        'route': {'distance_m': round(route['distance_m']), 'duration_s': round(route['duration_s']), 'coords': coords,
                  'roads': ['Duler Ground Road', 'SH1', 'Mapusa–Bicholim Road', 'Bicholim Bypass', 'NH748AA']},
        'places': places,
        'attribution': {
            'imagery': 'Sentinel-2 cloudless 2023 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2023), CC BY-NC-SA 4.0',
            'elevation': 'Terrain Tiles, AWS Open Data (Mapzen terrarium; SRTM, GMTED, ETOPO1)',
            'roads': '© OpenStreetMap contributors (ODbL), routed with OSRM'},
    }
    json.dump(geo, open(OUT / 'geo.json', 'w'), separators=(',', ':'))
    print(f'route: {len(route["coordinates"])} -> {len(coords)} points, {route["distance_m"] / 1000:.2f} km; geo.json written')
