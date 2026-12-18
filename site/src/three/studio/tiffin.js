// A three-tier stainless-steel tiffin (dabba): one tier per CampusRun run. Built from lathe profiles so it
// reads like a real turned and polished vessel, with food you can see when the tiers separate.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { steel, grip, curryTexture, riceTexture, syrupTexture, jamunTexture, bumpNoise, rand } from './materials.js';

const V = (r, y) => new THREE.Vector2(r, y);
export const PITCH = 0.66;           // tier-to-tier stacking pitch (the foot nests inside the rim below)
const TIER_PROFILE = [
  V(0, 0), V(0.8, 0), V(0.835, 0.008), V(0.845, 0.03), V(0.845, 0.055), V(0.86, 0.066), V(0.903, 0.077), V(0.92, 0.097),
  V(0.92, 0.64), V(0.925, 0.655), V(0.935, 0.668), V(0.945, 0.68), V(0.948, 0.692), V(0.944, 0.703), V(0.934, 0.709),
  V(0.922, 0.708), V(0.912, 0.7), V(0.905, 0.688), V(0.902, 0.672), V(0.902, 0.12), V(0.895, 0.101), V(0.875, 0.089), V(0, 0.089),
];
const LID_PROFILE = [
  V(0, 0.115), V(0.3, 0.108), V(0.55, 0.09), V(0.75, 0.062), V(0.88, 0.03), V(0.93, 0.012), V(0.947, 0), V(0.95, -0.018),
  V(0.944, -0.045), V(0.93, -0.05), V(0.915, -0.04), V(0.912, -0.012), V(0.86, 0.018), V(0.6, 0.068), V(0, 0.095),
];

function lathe(profile, mat, segs = 128) {
  const g = new THREE.LatheGeometry(profile, segs);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}
function ear(mat) {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.16, 0.13, 3, 0.015), mat); plate.position.x = 0.025;
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 10, 24, Math.PI), mat); loop.rotation.set(Math.PI / 2, 0, -Math.PI / 2); loop.position.set(0.05, 0.05, 0);
  const loop2 = loop.clone(); loop2.position.y = -0.05;
  for (const x of [plate, loop, loop2]) { x.castShadow = true; g.add(x); }
  return g;
}

function riceFill() {
  const g = new THREE.Group(); const R = 0.895, Y = 0.47, dome = 0.07;
  const disc = new THREE.CircleGeometry(R, 72, 0, Math.PI * 2); disc.rotateX(-Math.PI / 2);
  const p = disc.attributes.position; const h = (x, z) => dome * Math.max(0, 1 - (x * x + z * z) / (R * R)) ** 0.8;
  for (let i = 0; i < p.count; i++) p.setY(i, h(p.getX(i), p.getZ(i)));
  disc.computeVertexNormals();
  const bed = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ map: riceTexture(), roughness: 0.62 })); bed.receiveShadow = true; g.add(bed);
  const grain = new THREE.CapsuleGeometry(0.0115, 0.046, 2, 6);
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, sheen: 0.35, sheenColor: new THREE.Color(0xfff6e0), envMapIntensity: 0.7 });
  const N = 2600; const inst = new THREE.InstancedMesh(grain, mat, N); const o = new THREE.Object3D(); const col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const r = Math.sqrt(rand()) * (R - 0.03), a = rand() * Math.PI * 2; const x = Math.cos(a) * r, z = Math.sin(a) * r;
    o.position.set(x, h(x, z) + 0.006, z);
    o.rotation.set(Math.PI / 2 + (rand() - 0.5) * 0.5, rand() * Math.PI * 2, (rand() - 0.5) * 0.6, 'YXZ');
    o.updateMatrix(); inst.setMatrixAt(i, o.matrix);
    const w = 0.95 + rand() * 0.05; inst.setColorAt(i, col.setRGB(w, w * 0.97, w * 0.9));
  }
  inst.castShadow = true; inst.receiveShadow = true; g.add(inst);
  const cumin = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.004, 0.02, 2, 5), new THREE.MeshStandardMaterial({ color: 0x5a3c1c, roughness: 0.7 }), 90);
  for (let i = 0; i < 90; i++) { const r = Math.sqrt(rand()) * (R - 0.05), a = rand() * 6.283; const x = Math.cos(a) * r, z = Math.sin(a) * r; o.position.set(x, h(x, z) + 0.016, z); o.rotation.set(Math.PI / 2, rand() * 6.3, 0, 'YXZ'); o.updateMatrix(); cumin.setMatrixAt(i, o.matrix); }
  g.add(cumin);
  g.position.y = Y; return g;
}
function curryFill() {
  const g = new THREE.Group(); const R = 0.898, Y = 0.5;
  const disc = new THREE.CircleGeometry(R, 72); disc.rotateX(-Math.PI / 2);
  const p = disc.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, 0.006 * Math.sin(x * 9 + z * 5) * Math.cos(z * 7) + 0.02 * Math.max(0, 1 - (x * x + z * z) / (R * R))); }
  disc.computeVertexNormals();
  const gravy = new THREE.Mesh(disc, new THREE.MeshPhysicalMaterial({ map: curryTexture(), roughness: 0.3, clearcoat: 0.75, clearcoatRoughness: 0.18, normalMap: bumpNoise(256, 0.5), normalScale: new THREE.Vector2(0.12, 0.12) }));
  gravy.receiveShadow = true; g.add(gravy);
  const cube = new RoundedBoxGeometry(0.17, 0.12, 0.17, 3, 0.028);
  const pm = new THREE.MeshPhysicalMaterial({ color: 0xf0d2a4, roughness: 0.62, sheen: 0.2, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const spots = [[0.1, 0.05], [-0.32, 0.18], [0.38, -0.22], [-0.12, -0.42], [0.5, 0.28], [-0.5, -0.12], [0.08, 0.52], [-0.2, 0.55], [0.35, 0.58]];
  for (const [x, z] of spots) {
    const m = new THREE.Mesh(cube, pm); m.position.set(x, 0.035, z); m.rotation.set((rand() - 0.5) * 0.5, rand() * 3, (rand() - 0.5) * 0.4);
    m.castShadow = true; m.receiveShadow = true; g.add(m);
  }
  g.position.y = Y; return g;
}
function jamunFill() {
  const g = new THREE.Group(); const R = 0.898, Y = 0.36;
  const syrup = new THREE.Mesh(new THREE.CircleGeometry(R, 72).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: syrupTexture(), roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.2 }));
  syrup.receiveShadow = true; g.add(syrup);
  const ball = new THREE.SphereGeometry(0.205, 56, 40); ball.scale(1, 0.92, 1);
  const jm = new THREE.MeshPhysicalMaterial({ map: jamunTexture(), roughness: 0.4, clearcoat: 0.9, clearcoatRoughness: 0.2, bumpMap: bumpNoise(256, 1), bumpScale: 0.9, sheen: 0.3, sheenColor: new THREE.Color(0x8a3a10) });
  const pos = [[0, 0]]; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3; pos.push([Math.cos(a) * 0.5, Math.sin(a) * 0.5]); }
  const pista = new THREE.MeshStandardMaterial({ color: 0x8fb45a, roughness: 0.6 }); const saffron = new THREE.MeshStandardMaterial({ color: 0xc4260c, roughness: 0.5 });
  for (const [x, z] of pos) {
    const m = new THREE.Mesh(ball, jm); m.position.set(x, 0.1, z); m.rotation.y = rand() * 6; m.castShadow = true; m.receiveShadow = true; g.add(m);
    for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.008, 0.013), pista); const a = rand() * 6.3, r = rand() * 0.1; s.position.set(x + Math.cos(a) * r, 0.285, z + Math.sin(a) * r); s.rotation.set(rand() * 0.6, rand() * 6, rand() * 0.6); g.add(s); }
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.06, 5), saffron); st.position.set(x + 0.04, 0.28, z); st.rotation.set(Math.PI / 2, 0, rand() * 6); g.add(st);
  }
  g.position.y = Y; return g;
}

/** carrier frame: two flat side rails through the tier ears, a handle arch and an orange silicone grip */
function frame(mat, height) {
  const g = new THREE.Group(); const X = 0.985;
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new RoundedBoxGeometry(0.036, height, 0.085, 3, 0.012), mat);
    rail.position.set(s * X, height / 2, 0); rail.castShadow = true; g.add(rail);
    const clip = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.07, 0.11, 3, 0.02), mat); clip.position.set(s * 0.94, height - 0.36, 0); clip.castShadow = true; g.add(clip);
  }
  const top = height, rise = 0.34, curve = new THREE.CurvePath();
  curve.add(new THREE.CubicBezierCurve3(new THREE.Vector3(-X, top - 0.02, 0), new THREE.Vector3(-X, top + rise * 0.8, 0), new THREE.Vector3(-X * 0.8, top + rise, 0), new THREE.Vector3(-0.55, top + rise, 0)));
  curve.add(new THREE.LineCurve3(new THREE.Vector3(-0.55, top + rise, 0), new THREE.Vector3(0.55, top + rise, 0)));
  curve.add(new THREE.CubicBezierCurve3(new THREE.Vector3(0.55, top + rise, 0), new THREE.Vector3(X * 0.8, top + rise, 0), new THREE.Vector3(X, top + rise * 0.8, 0), new THREE.Vector3(X, top - 0.02, 0)));
  const handle = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.028, 16, false), mat); handle.castShadow = true; g.add(handle);
  const gp = []; for (let i = 0; i <= 40; i++) { const t = i / 40; gp.push(V(0.052 + 0.006 * Math.cos(t * Math.PI * 22) ** 8, (t - 0.5) * 0.86)); }
  gp.unshift(V(0, -0.43)); gp.push(V(0, 0.43));
  const gripMesh = new THREE.Mesh(new THREE.LatheGeometry(gp, 48), grip()); gripMesh.rotation.z = Math.PI / 2; gripMesh.position.y = top + rise; gripMesh.castShadow = true; g.add(gripMesh);
  return g;
}

export function buildTiffin() {
  const mats = steel();
  const root = new THREE.Group(); root.name = 'tiffin';
  const tiers = [];
  const fills = [riceFill, curryFill, jamunFill];
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Group(); t.name = `tier${i}`;
    const shell = lathe(TIER_PROFILE, mats.body); t.add(shell);
    for (const s of [-1, 1]) { const e = ear(mats.polished); e.position.set(s * 0.92, 0.42, 0); if (s < 0) e.rotation.y = Math.PI; t.add(e); }
    const food = fills[i](); t.add(food); t.userData.food = food;
    t.userData.baseY = i * PITCH; t.position.y = t.userData.baseY;
    root.add(t); tiers.push(t);
  }
  const lid = new THREE.Group(); lid.name = 'lid';
  const lidMesh = lathe(LID_PROFILE, mats.polished); lidMesh.position.y = 0.06; lid.add(lidMesh);
  lid.userData.baseY = 2 * PITCH + 0.7; lid.position.y = lid.userData.baseY;
  // the rails run from the bottom tier's ears (y 0.34) to 0.42 above the lid, so the frame lifts off with the lid
  const fr = frame(mats.polished, lid.userData.baseY - 0.34 + 0.42); fr.position.y = -(lid.userData.baseY - 0.34); lid.add(fr);
  root.add(lid);
  root.userData = { tiers, lid, height: lid.userData.baseY + 0.42 + 0.34 };
  return root;
}

/** e: 0 closed .. 1 fully exploded. Tiers lift apart, twist a little and tilt toward the camera to show the food. */
export function explodeTiffin(root, e, tilt = 0.24) {
  const { tiers, lid } = root.userData;
  const lift = [0, 1.0, 2.05];
  tiers.forEach((t, i) => {
    t.position.y = t.userData.baseY + lift[i] * e;
    t.rotation.set(tilt * e, (i - 1) * 0.17 * e, 0);
  });
  lid.position.y = lid.userData.baseY + 3.1 * e;
  lid.rotation.set(tilt * 0.5 * e, 0.22 * e, -0.04 * e);
}
