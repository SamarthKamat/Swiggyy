// Physically based materials and procedural textures for the studio scene (no external images needed).
import * as THREE from 'three';
import studioBin from '../../assets/studio/studio.bin';

const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const rnd = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const tex = (c, srgb = true, repeat = false) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
};

/** Studio HDRI (Poly Haven studio_small_09, CC0) baked to 512x256 RGBE -> PMREM environment */
export function studioEnvironment(renderer) {
  const dv = new DataView(studioBin.buffer, studioBin.byteOffset, 4);
  const w = dv.getUint16(0, true), h = dv.getUint16(2, true);
  const px = new Uint8Array(studioBin.buffer, studioBin.byteOffset + 4, w * h * 4);
  const out = new Uint16Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const e = px[i * 4 + 3]; const f = e ? Math.pow(2, e - 136) : 0;
    out[i * 4] = THREE.DataUtils.toHalfFloat(px[i * 4] * f);
    out[i * 4 + 1] = THREE.DataUtils.toHalfFloat(px[i * 4 + 1] * f);
    out[i * 4 + 2] = THREE.DataUtils.toHalfFloat(px[i * 4 + 2] * f);
    out[i * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.flipY = true; t.needsUpdate = true;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(t).texture; t.dispose(); pm.dispose();
  return env;
}

/** fine circumferential brushing for lathe-turned steel (u runs around the vessel) */
function brushedRoughness() {
  const [c, g] = canvas(64, 1024);
  g.fillStyle = '#5c5c5c'; g.fillRect(0, 0, 64, 1024);
  for (let y = 0; y < 1024; y++) { const v = 84 + rnd() * 16; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 64, 1); }
  const t = tex(c, false, true); t.repeat.set(1, 1); return t;
}
let _steel;
export function steel() {
  if (_steel) return _steel;
  const roughnessMap = brushedRoughness();
  _steel = {
    body: new THREE.MeshPhysicalMaterial({ color: 0xf3f5f7, metalness: 1, roughness: 0.42, roughnessMap, envMapIntensity: 1.2, anisotropy: 0.35, anisotropyRotation: Math.PI / 2 }),
    polished: new THREE.MeshPhysicalMaterial({ color: 0xf6f7f9, metalness: 1, roughness: 0.09, envMapIntensity: 1.25 }),
    inner: new THREE.MeshPhysicalMaterial({ color: 0xe9ecef, metalness: 1, roughness: 0.22, roughnessMap, envMapIntensity: 0.9 }),
  };
  return _steel;
}
export const plaster = () => new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.72, metalness: 0, envMapIntensity: 0.38 });
export const grip = () => new THREE.MeshPhysicalMaterial({ color: 0xff5200, roughness: 0.55, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.4, sheenColor: new THREE.Color(0xffb27a) });

/** soft radial contact shadow (multiply-ish, for objects resting on the floor) */
export function contactShadowTexture() {
  const [c, g] = canvas(256);
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(30,22,16,0.62)'); gr.addColorStop(0.35, 'rgba(30,22,16,0.32)'); gr.addColorStop(0.7, 'rgba(30,22,16,0.08)'); gr.addColorStop(1, 'rgba(30,22,16,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return tex(c, true);
}

/** light cookie: a window with mullions and a hint of foliage, blurred like a real soft window shadow */
export function windowCookie() {
  const [c, g] = canvas(512);
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
  g.filter = 'blur(10px)';
  g.fillStyle = '#fff';
  const pane = (x, y, w, h) => g.fillRect(x, y, w, h);
  pane(70, 60, 170, 180); pane(262, 60, 170, 180); pane(70, 262, 170, 190); pane(262, 262, 170, 190);
  g.filter = 'blur(18px)'; g.fillStyle = 'rgba(0,0,0,0.55)';
  for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(330 + rnd() * 160, 40 + rnd() * 220, 18 + rnd() * 30, 8 + rnd() * 14, rnd() * 3, 0, Math.PI * 2); g.fill(); }
  g.filter = 'none';
  return tex(c, true);
}

// ---------- food surfaces (top-down, drawn like real food: base colour, mottling, oil, garnish) ----------
function noiseBlobs(g, n, size, colors, alpha) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * size, y = rnd() * size, r = 4 + rnd() * size * 0.05;
    const col = colors[(rnd() * colors.length) | 0];
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col.replace('A', alpha)); gr.addColorStop(1, col.replace('A', 0));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
}
function leaf(g, x, y, s, rot) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = '#3f7a2a';
  g.beginPath(); for (let i = 0; i < 3; i++) { g.rotate(Math.PI * 2 / 3); g.ellipse(0, -s * 0.55, s * 0.42, s * 0.55, 0, 0, Math.PI * 2); } g.fill();
  g.strokeStyle = 'rgba(160,210,120,0.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -s); g.stroke();
  g.restore();
}
/** paneer butter masala: glossy orange gravy with a cream swirl and specks of kasuri methi */
export function curryTexture() {
  const S = 1024; const [c, g] = canvas(S);
  const base = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  base.addColorStop(0, '#e2581a'); base.addColorStop(0.7, '#cf410b'); base.addColorStop(1, '#9a2e06');
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  noiseBlobs(g, 520, S, ['rgba(238,120,40,A)', 'rgba(170,52,10,A)', 'rgba(255,150,60,A)'], 0.35);
  g.strokeStyle = 'rgba(255,236,210,0.85)'; g.lineCap = 'round'; g.filter = 'blur(2px)';
  g.lineWidth = 16; g.beginPath();
  for (let a = 0; a < Math.PI * 5.2; a += 0.05) { const r = 40 + a * 26; g.lineTo(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r * 0.92); }
  g.stroke(); g.filter = 'none';
  for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(60,90,30,${0.5 + rnd() * 0.4})`; g.fillRect(rnd() * S, rnd() * S, 3 + rnd() * 4, 2 + rnd() * 3); }
  for (let i = 0; i < 70; i++) { const x = rnd() * S, y = rnd() * S, r = 3 + rnd() * 9; g.fillStyle = 'rgba(255,190,80,0.55)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = 'rgba(255,240,200,0.7)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.3, 0, 7); g.fill(); }
  for (let i = 0; i < 9; i++) leaf(g, 160 + rnd() * 700, 160 + rnd() * 700, 18 + rnd() * 10, rnd() * 6);
  return tex(c);
}
/** jeera rice bed under the instanced grains */
export function riceTexture() {
  const S = 1024; const [c, g] = canvas(S);
  g.fillStyle = '#f6eedd'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * S, y = rnd() * S, a = rnd() * Math.PI, l = 14 + rnd() * 10;
    g.strokeStyle = rnd() < 0.6 ? 'rgba(255,253,246,0.95)' : 'rgba(222,208,180,0.7)'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  for (let i = 0; i < 150; i++) { const x = rnd() * S, y = rnd() * S, a = rnd() * 3; g.strokeStyle = 'rgba(92,62,30,0.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); g.stroke(); }
  return tex(c);
}
/** sugar syrup with rose and cardamom: deep amber, glossy */
export function syrupTexture() {
  const S = 512; const [c, g] = canvas(S);
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, '#c87a24'); gr.addColorStop(0.75, '#a6571a'); gr.addColorStop(1, '#6e3510');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  noiseBlobs(g, 160, S, ['rgba(230,150,60,A)', 'rgba(120,60,15,A)'], 0.25);
  return tex(c);
}
/** gulab jamun crust: deep brown, porous, darker where it fried longest */
export function jamunTexture() {
  const S = 512; const [c, g] = canvas(S);
  g.fillStyle = '#5a230c'; g.fillRect(0, 0, S, S);
  noiseBlobs(g, 900, S, ['rgba(120,52,18,A)', 'rgba(40,14,5,A)', 'rgba(150,70,25,A)'], 0.45);
  for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(20,6,2,${0.25 + rnd() * 0.35})`; g.fillRect(rnd() * S, rnd() * S, 2, 2); }
  return tex(c, true, true);
}
export function bumpNoise(size = 256, scale = 1) {
  const [c, g] = canvas(size); const im = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) { const v = 128 + (rnd() - 0.5) * 120 * scale; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); g.filter = 'blur(1px)'; g.drawImage(c, 0, 0); g.filter = 'none';
  return tex(c, false, true);
}
/** lime peel: deep green with oil glands; cut face: pale segments radiating from the pith */
export function limePeelTexture() {
  const S = 512; const [c, g] = canvas(S);
  g.fillStyle = '#4c8f1e'; g.fillRect(0, 0, S, S);
  noiseBlobs(g, 700, S, ['rgba(110,170,40,A)', 'rgba(40,100,20,A)', 'rgba(150,190,60,A)'], 0.35);
  for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(190,220,110,${0.15 + rnd() * 0.25})`; g.beginPath(); g.arc(rnd() * S, rnd() * S, 1 + rnd() * 1.6, 0, 7); g.fill(); }
  return tex(c, true, true);
}
export function limeCutTexture() {
  const S = 512; const [c, g] = canvas(S); const C = S / 2;
  g.fillStyle = '#3f7d18'; g.beginPath(); g.arc(C, C, C, 0, 7); g.fill();
  g.fillStyle = '#e9f2c8'; g.beginPath(); g.arc(C, C, C * 0.93, 0, 7); g.fill();
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2 + 0.04, a1 = ((i + 1) / n) * Math.PI * 2 - 0.04;
    const gr = g.createRadialGradient(C, C, C * 0.1, C, C, C * 0.86);
    gr.addColorStop(0, '#d7e98a'); gr.addColorStop(0.6, '#b9d955'); gr.addColorStop(1, '#a6cc3e');
    g.fillStyle = gr; g.beginPath(); g.moveTo(C + Math.cos((a0 + a1) / 2) * C * 0.1, C + Math.sin((a0 + a1) / 2) * C * 0.1);
    g.arc(C, C, C * 0.86, a0, a1); g.closePath(); g.fill();
    for (let k = 0; k < 40; k++) { const a = a0 + rnd() * (a1 - a0), r = C * (0.2 + rnd() * 0.62); g.fillStyle = 'rgba(245,255,200,0.35)'; g.beginPath(); g.ellipse(C + Math.cos(a) * r, C + Math.sin(a) * r, 5, 2, a, 0, 7); g.fill(); }
  }
  g.fillStyle = '#eef5d3'; g.beginPath(); g.arc(C, C, C * 0.09, 0, 7); g.fill();
  return tex(c);
}
export function chilliTexture() {
  const [c, g] = canvas(64, 512);
  const gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, '#1f5c12'); gr.addColorStop(0.5, '#3f8f1d'); gr.addColorStop(1, '#1f5c12');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 512);
  for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(120,190,60,0.18)'; g.fillRect(rnd() * 64, rnd() * 512, 2, 20 + rnd() * 40); }
  return tex(c);
}
/** the curved text band of the ring section */
export function ringTextTexture(text, color = '#ffffff') {
  const W = 4096, H = 256; const [c, g] = canvas(W, H);
  g.clearRect(0, 0, W, H);
  g.font = '800 168px "Bricolage Grotesque", "Plus Jakarta Sans", system-ui, sans-serif';
  g.textBaseline = 'middle'; g.fillStyle = color;
  const unit = `${text}   `; let x = 0; const w = g.measureText(unit).width;
  while (x < W) { g.fillText(unit, x, H / 2 + 8); x += w; }
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(1, 1); return t;
}
export const rand = rnd;
