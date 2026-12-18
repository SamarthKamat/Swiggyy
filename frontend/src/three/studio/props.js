// Extruded 3D lettering, garnish props (limes, green chillies) and the curved text ring.
import * as THREE from 'three';
import letters from '../../assets/studio/letters.json';
import { plaster, limePeelTexture, limeCutTexture, chilliTexture, bumpNoise, ringTextTexture, rand } from './materials.js';

/** "CAMPUSRUN" in Bricolage Grotesque ExtraBold, extruded and bevelled like cast plaster letters standing on the floor */
export function buildLetters(word = 'CAMPUSRUN', capHeight = 2.5, depth = 0.55, gapAfter = -1, gap = 0) {
  const k = capHeight / letters.capHeight; const mat = plaster();
  const group = new THREE.Group(); group.name = 'letters';
  let x = 0; const metas = []; let gapCenter = null;
  for (const ch of word) {
    const gl = letters.glyphs[ch]; const sp = new THREE.ShapePath();
    for (const c of gl.cmds) {
      if (c[0] === 'M') sp.moveTo(c[1] * k, c[2] * k);
      else if (c[0] === 'L') sp.lineTo(c[1] * k, c[2] * k);
      else if (c[0] === 'Q') sp.quadraticCurveTo(c[1] * k, c[2] * k, c[3] * k, c[4] * k);
      else if (c[0] === 'C') sp.bezierCurveTo(c[1] * k, c[2] * k, c[3] * k, c[4] * k, c[5] * k, c[6] * k);
    }
    const geo = new THREE.ExtrudeGeometry(sp.toShapes(false), { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.035, bevelSegments: 5, curveSegments: 10 });
    geo.translate(0, 0, -depth / 2);
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.position.x = x;
    group.add(m); metas.push(m); x += gl.adv * k * 0.94; if (metas.length === gapAfter) { gapCenter = x + gap / 2 - gl.adv * k * 0.03; x += gap; }
  }
  // centre on the gap (the tiffin stands in it), or on the whole word when there is no gap
  const w = x; const c = gapCenter ?? w / 2; metas.forEach((m) => { m.position.x -= c; m.userData.x0 = m.position.x; });
  group.userData = { width: w, letters: metas };
  return group;
}

export function buildLime(half = false) {
  const r = 0.21;
  const peel = new THREE.MeshPhysicalMaterial({ map: limePeelTexture(), roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.35, bumpMap: bumpNoise(256, 1), bumpScale: 0.7 });
  const g = new THREE.Group();
  if (!half) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), peel); s.scale.set(1, 0.86, 0.88); s.castShadow = true; s.receiveShadow = true; g.add(s);
    const nub = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), peel); nub.position.x = r * 0.98; g.add(nub);
  } else {
    // bottom hemisphere (dome down, open at y=0) with the juicy cut face looking up
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), peel); s.scale.set(1, 0.9, 1); s.castShadow = true; g.add(s);
    const cut = new THREE.Mesh(new THREE.CircleGeometry(r * 0.995, 64), new THREE.MeshPhysicalMaterial({ map: limeCutTexture(), roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.1, sheen: 0.5, sheenColor: new THREE.Color(0xeeffaa), emissive: new THREE.Color(0x2a3a05), emissiveIntensity: 0.25 }));
    cut.rotation.x = -Math.PI / 2; cut.position.y = 0.001; cut.receiveShadow = true; g.add(cut);
  }
  return g;
}

export function buildChilli(len = 0.62, bend = 0.5) {
  const pts = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; const r = 0.042 * Math.pow(Math.sin(Math.min(1, t * 1.15) * Math.PI / 2), 0.55) * (1 - 0.15 * t) * (t < 0.04 ? t / 0.04 : 1); pts.push(new THREE.Vector2(Math.max(0.0005, r), t * len)); }
  pts.push(new THREE.Vector2(0.0005, len));
  const geo = new THREE.LatheGeometry(pts, 24); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / len; p.setX(i, p.getX(i) + bend * 0.18 * Math.pow(1 - y, 2)); }
  geo.computeVertexNormals();
  const g = new THREE.Group();
  const body = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: chilliTexture(), roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.12 })); body.castShadow = true; body.receiveShadow = true; g.add(body);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x5a7a2a, roughness: 0.7 });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), stemMat); cap.position.y = len - 0.01; cap.rotation.x = Math.PI; g.add(cap);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.16, 8), stemMat); stem.position.set(0.03, len + 0.06, 0); stem.rotation.z = -0.5; g.add(stem);
  g.rotation.z = Math.PI / 2;
  return g;
}

/** the rotating band of copy around the tiffin (the ring section) */
// The text band around the floating tiffin. The near half reads normally; the far half (seen from inside, mirrored)
// is drawn faint, so the two layers of lettering never fight where they cross.
export function buildRing(text, radius = 2.55, height = 0.62) {
  const map = ringTextTexture(text);
  const geo = new THREE.CylinderGeometry(radius, radius, height, 160, 1, true);
  const mat = new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.35, side: THREE.FrontSide, roughness: 0.35, metalness: 0, emissive: new THREE.Color(0xffffff), emissiveMap: map, emissiveIntensity: 0.55 });
  const m = new THREE.Mesh(geo, mat);
  const backMat = new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.02, side: THREE.BackSide, opacity: 0.2, depthWrite: false });
  const back = new THREE.Mesh(geo, backMat); back.renderOrder = 1;
  m.add(back); m.userData.back = back;
  m.renderOrder = 2; return m;
}
export { rand };
