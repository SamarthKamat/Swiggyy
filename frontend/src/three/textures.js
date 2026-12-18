// Canvas-generated textures for the diorama (signs, windows, strata, glows). Fonts must be loaded first.
import * as THREE from 'three';
import { mulberry32 } from '../lib/rng.js';
export function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
/** rounded sign with big text (and optional small second line) */
export function signTex(text, { bg = '#FF5200', fg = '#FFFFFF', w = 1024, h = 256, size = 120, weight = 800, family = 'Bricolage Grotesque', sub = null, subSize = 54, radius = 48, pad = 0, mark = false, stroke = null } = {}) {
  return canvasTex(w, h, (g) => {
    if (bg) { g.fillStyle = bg; rr(g, pad, pad, w - pad * 2, h - pad * 2, radius); g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 10; rr(g, pad + 5, pad + 5, w - pad * 2 - 10, h - pad * 2 - 10, radius - 4); g.stroke(); }
    let x = w / 2;
    if (mark) { drawMark(g, h * 0.18 + pad, h * 0.2, h * 0.6); x = w / 2 + h * 0.3; }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${weight} ${size}px "${family}"`;
    const ty = sub ? h * 0.42 : h * 0.53;
    fitText(g, text, x, ty, w - (mark ? h * 0.9 : 60) - pad * 2, size, weight, family);
    if (sub) { g.globalAlpha = 0.85; g.font = `700 ${subSize}px "Plus Jakarta Sans"`; g.fillText(sub, x, h * 0.76); g.globalAlpha = 1; }
  });
}
function fitText(g, text, x, y, maxW, size, weight, family) {
  let s = size; g.font = `${weight} ${s}px "${family}"`;
  while (g.measureText(text).width > maxW && s > 10) { s -= 4; g.font = `${weight} ${s}px "${family}"`; }
  g.fillText(text, x, y);
}
/** CampusRun mark: rounded square, white "C" route ending in a dot */
export function drawMark(g, x, y, s, { bg = '#FF5200', fg = '#FFFFFF' } = {}) {
  g.fillStyle = bg; rr(g, x, y, s, s, s * 0.28); g.fill();
  g.strokeStyle = fg; g.lineWidth = s * 0.13; g.lineCap = 'round';
  g.beginPath(); g.arc(x + s * 0.52, y + s * 0.5, s * 0.25, Math.PI * 0.28, Math.PI * 1.72, false); g.stroke();
  g.fillStyle = fg; g.beginPath(); g.arc(x + s * 0.52 + Math.cos(Math.PI * 0.28) * s * 0.25, y + s * 0.5 + Math.sin(Math.PI * 0.28) * s * 0.25, s * 0.1, 0, Math.PI * 2); g.fill();
}
/** emissive window grid: lit windows white (scaled by emissive colour), dark ones near-black */
export function windowsTex(cols, rows, seed, lit = 0.6, { w = 512, h = 256, warm = true } = {}) {
  const r = mulberry32(seed);
  return canvasTex(w, h, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const cw = w / cols, ch = h / rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const on = r() < lit;
      const v = on ? 0.75 + r() * 0.25 : 0.04 + r() * 0.05;
      const tint = warm ? [255, 214 - (on ? r() * 40 : 0), 160 - (on ? r() * 60 : 0)] : [205, 225, 255];
      g.fillStyle = `rgba(${tint[0] * v | 0},${tint[1] * v | 0},${tint[2] * v | 0},1)`;
      g.fillRect(i * cw + cw * 0.22, j * ch + ch * 0.24, cw * 0.56, ch * 0.5);
    }
  });
}
export function strataTex() {
  const r = mulberry32(77);
  return canvasTex(64, 512, (g, w, h) => {
    const cols = ['#8E3A21', '#A4472A', '#B85A33', '#7A301C', '#9C4127', '#C26A3D', '#6E2A18'];
    let y = 0;
    while (y < h) { const bh = 10 + r() * 34; g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(0, y, w, bh + 1); y += bh; }
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.12})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,220,180,${0.05 + r() * 0.08})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1); }
  }, { repeat: true });
}
export function glowTex(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.25)') {
  return canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, inner); gr.addColorStop(0.25, mid); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { srgb: false });
}
export function dashTex() {
  return canvasTex(16, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h * 0.5); }, { repeat: true });
}
export function fieldTex() {
  return canvasTex(256, 384, (g, w, h) => {
    g.fillStyle = '#3f8f3e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'; g.fillRect(0, i * h / 8, w, h / 8); }
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 4; g.strokeRect(12, 12, w - 24, h - 24);
    g.beginPath(); g.moveTo(12, h / 2); g.lineTo(w - 12, h / 2); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, 34, 0, Math.PI * 2); g.stroke();
  });
}
export function labelTex(text, { fg = '#14110F', bg = null, w = 128, h = 128, size = 64 } = {}) {
  return canvasTex(w, h, (g) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = fg; g.font = `800 ${size}px "Bricolage Grotesque"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4); });
}
