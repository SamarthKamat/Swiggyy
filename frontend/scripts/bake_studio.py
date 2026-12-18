#!/usr/bin/env python3
"""Bake studio-scene assets (run once; outputs are committed):
 - letters.json: glyph outlines of CAMPUSRUN in Bricolage Grotesque ExtraBold (SIL OFL), for the extruded 3D letters
 - studio.bin: studio_small_09 HDRI by Poly Haven (CC0), resampled to 512x256 RGBE for image-based lighting
Usage: python3 scripts/bake_studio.py <path/to/studio_small_09_1k.hdr>"""
import json, struct, sys
from pathlib import Path
import numpy as np
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

SITE = Path(__file__).resolve().parent.parent
OUT = SITE / 'src/assets/studio'

class Cmds(BasePen):
    def __init__(self, gs): super().__init__(gs); self.c = []
    def _moveTo(self, p): self.c.append(['M', *map(round, p)])
    def _lineTo(self, p): self.c.append(['L', *map(round, p)])
    def _qCurveToOne(self, p1, p2): self.c.append(['Q', *map(round, p1), *map(round, p2)])
    def _curveToOne(self, p1, p2, p3): self.c.append(['C', *map(round, p1), *map(round, p2), *map(round, p3)])
    def _closePath(self): self.c.append(['Z'])

def letters():
    f = TTFont(SITE.parent / 'deck/out/fonts/BricolageGrotesque-ExtraBold.ttf')
    gs, cmap = f.getGlyphSet(), f.getBestCmap()
    out = {'upm': f['head'].unitsPerEm, 'capHeight': getattr(f['OS/2'], 'sCapHeight', 700), 'glyphs': {}}
    for ch in sorted(set('CAMPUSRUN')):
        g = gs[cmap[ord(ch)]]; pen = Cmds(gs); g.draw(pen)
        out['glyphs'][ch] = {'adv': g.width, 'cmds': pen.c}
    (OUT / 'letters.json').write_text(json.dumps(out, separators=(',', ':')))
    print('letters.json', (OUT / 'letters.json').stat().st_size, 'B')

def read_hdr(path):
    d = Path(path).read_bytes(); i = d.index(b'\n\n') + 2; j = d.index(b'\n', i)
    _, H, _, W = d[i:j].split(); H, W = int(H), int(W); pos = j + 1
    img = np.zeros((H, W, 4), np.uint8)
    for y in range(H):
        if d[pos] == 2 and d[pos + 1] == 2 and d[pos + 2] < 128:
            pos += 4
            for c in range(4):
                x = 0
                while x < W:
                    n = d[pos]; pos += 1
                    if n > 128: n -= 128; img[y, x:x + n, c] = d[pos]; pos += 1
                    else: img[y, x:x + n, c] = np.frombuffer(d, np.uint8, n, pos); pos += n
                    x += n
        else:
            img[y] = np.frombuffer(d, np.uint8, W * 4, pos).reshape(W, 4); pos += W * 4
    e = img[..., 3].astype(np.int32)
    return np.where(e[..., None] > 0, img[..., :3] * np.ldexp(1.0, e - 136)[..., None], 0.0)

def studio(path):
    rgb = read_hdr(path); H, W, _ = rgb.shape
    small = rgb.reshape(H // 2, 2, W // 2, 2, 3).mean(axis=(1, 3))
    m = small.max(axis=2); mant, ex = np.frexp(m); scale = np.where(m > 1e-32, mant * 256 / np.maximum(m, 1e-32), 0)
    rgbe = np.zeros(small.shape[:2] + (4,), np.uint8)
    rgbe[..., :3] = np.clip(small * scale[..., None], 0, 255).astype(np.uint8)
    rgbe[..., 3] = np.where(m > 1e-32, ex + 128, 0).astype(np.uint8)
    with open(OUT / 'studio.bin', 'wb') as f:
        f.write(struct.pack('<2H', W // 2, H // 2)); f.write(rgbe.tobytes())
    print('studio.bin', (OUT / 'studio.bin').stat().st_size, 'B, peak radiance', round(float(m.max()), 1))

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True); letters(); studio(sys.argv[1])
