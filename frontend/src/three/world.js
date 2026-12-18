// The CampusRun 3D world: a stylised low-poly North Goa diorama at night. Mapusa Run Hub (west) → road through
// paddy, palms, a river crossing and Bicholim village → GIM campus on a laterite plateau (east) with the OTP Drop Shelf.
// One renderer/canvas, re-parented between hosts (microsite background, app panel, phone). Everything animates from
// requestAnimationFrame + performance.now, and every random placement uses a seeded PRNG (deterministic video capture).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../lib/rng.js';
import { makeNoise2D } from './noise.js';
import * as TX from './textures.js';
import { MODEL } from '../lib/model.js';
import { RESTAURANTS } from '../data/goa.js';
import { world as sim } from '../mcp/sim/world.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const col = (hex) => new THREE.Color(hex);
const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

const SLAB_W = 128, SLAB_D = 60, BOTTOM = -7;
const HUB = new V3(-52, 0.32, 0.5);
const PLATEAU_Y = 1.95;
const GATE = new V3(35.6, PLATEAU_Y, -3);
const SHELF = new V3(38.6, PLATEAU_Y, -6.3);
const ROAD_PTS = [[-46.2, 3.6], [-40, 7.4], [-33, 6.9], [-26, 2.4], [-19, -2.6], [-11, -4.3], [-4, -2], [3, 3], [11, 6.4], [19, 5.3], [25.5, 1], [30.5, -2.2], [35.6, -3]];
const RIVER_PTS = [[-15, -32], [-10, -22], [-4.5, -14], [-1.6, -6], [-0.3, 0.6], [-2.6, 8], [1.4, 16], [6, 23], [4, 32]];

/** nearest-sample lookup on a polyline (grid-accelerated) */
function polyIndex(points) {
  const cell = 4; const map = new Map();
  points.forEach((p, i) => { const k = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`; if (!map.has(k)) map.set(k, []); map.get(k).push(i); });
  return (x, z) => {
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell); let best = 1e9, bi = -1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = map.get(`${cx + a},${cz + b}`); if (!l) continue;
      for (const i of l) { const p = points[i]; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; bi = i; } }
    }
    return { d: Math.sqrt(best), i: bi, t: bi < 0 ? 0 : bi / (points.length - 1) };
  };
}

export class World {
  constructor() {
    this.root = document.createElement('div'); this.root.className = 'world-root';
    this.labelsEl = document.createElement('div'); this.labelsEl.className = 'world-labels';
    this.mode = 'overview'; this.story = 0; this.progress = 0; this.cubby = 0; this.cubbyTarget = 0; this.viewShift = 0; this.viewShiftT = 0;
    this.active = true; this.visible = true; this.w = 0; this.h = 0; this.last = 0; this.hooks = new Set();
    this.ready = new Promise((r) => { this._ready = r; });
  }

  async init() {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.domElement.className = 'world-canvas';
    this.root.append(r.domElement, this.labelsEl);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.3, 1600);
    this.camPos = new V3(10, 55, 105); this.camLook = new V3(0, 0, 0); this.tPos = this.camPos.clone(); this.tLook = this.camLook.clone();
    this.camera.position.copy(this.camPos);
    this.rand = mulberry32(31337); this.noise = makeNoise2D(1218);
    this.build();
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.95, 0.55, 0.78);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.root);
    this.io = new IntersectionObserver((es) => { this.visible = es[es.length - 1].isIntersecting; }); this.io.observe(this.root);
    const loop = () => { requestAnimationFrame(loop); this.frame(); };
    requestAnimationFrame(loop);
    return this.ready;
  }

  // ---------------------------------------------------------------- hosts & size
  attach(el) { if (this.root.parentNode !== el) el.appendChild(this.root); this.resize(); }
  detach() { if (this.root.parentNode) this.root.parentNode.removeChild(this.root); }
  resize() {
    const b = this.root.getBoundingClientRect(); const w = Math.round(b.width), h = Math.round(b.height);
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- public API
  setMode(m) { if (m !== this.mode) { this.mode = m; this.snapFrames = 0; } }
  setStory(p) { this.story = clamp(p, 0, 1); }
  setRunProgress(p) { this.progress = clamp(p, 0, 1); }
  setViewShift(s) { this.viewShiftT = s; }
  setActive(a) { this.active = a; }
  openCubby() { this.cubbyTarget = 1; }
  closeCubby() { this.cubbyTarget = 0; }
  reset() { this.progress = 0; this.cubbyTarget = 0; this.cubby = 0; }
  addHook(f) { this.hooks.add(f); return () => this.hooks.delete(f); }
  /** jump the camera to its target (no easing) on the next frames, for scene cuts */
  snap() { this.snapFrames = 2; }

  // ---------------------------------------------------------------- terrain helpers
  roadY(t, bridge = true) {
    let y = lerp(0.34, 0.42, t) + smooth(0.83, 0.985, t) * (PLATEAU_Y - 0.42);
    if (bridge) y += 0.62 * (1 - smooth(0.0, 0.03, Math.abs(t - this.tBridge)));
    return y;
  }
  baseHeight(x, z) {
    const { fbm } = this.noise;
    let h = fbm(x * 0.032, z * 0.032) * 2.6 + Math.max(0, fbm(x * 0.07 + 7, z * 0.07 - 3)) * 2.2;
    h += smooth(9, 27, Math.abs(z)) * (3.2 + 3.4 * (0.5 + 0.5 * fbm(x * 0.05, z * 0.05 + 11)));
    h += smooth(54, 64, -x) * 0.0;
    const dc = Math.hypot((x - 50) / 16.5, (z + 0.5) / 15.5);
    h = lerp(h, PLATEAU_Y + fbm(x * 0.1, z * 0.1) * 0.12, 1 - smooth(0.78, 1.12, dc));
    const dh = Math.hypot((x + 52) / 13, (z - 1.5) / 14);
    h = lerp(h, 0.3, 1 - smooth(0.72, 1.18, dh));
    return Math.max(h, -0.25);
  }
  height(x, z) {
    let h = this.baseHeight(x, z);
    const rv = this.nearRiver(x, z), rd = this.nearRoad(x, z);
    if (rv.d < 4.8) h = lerp(h, -1.05, 1 - smooth(1.4, 4.8, rv.d));
    if (rd.d < 4.4 && rv.d > 2.4) h = lerp(h, this.roadY(rd.t, false) - 0.07, 1 - smooth(1.5, 4.4, rd.d));
    return h;
  }

  // ---------------------------------------------------------------- build
  build() {
    const S = this.scene;
    S.fog = new THREE.Fog('#1b1733', 120, 330);
    S.background = col('#120f26');
    // road & river curves (arc-length sampled)
    this.road = new THREE.CatmullRomCurve3(ROAD_PTS.map(([x, z]) => new V3(x, 0, z)), false, 'centripetal');
    this.river = new THREE.CatmullRomCurve3(RIVER_PTS.map(([x, z]) => new V3(x, 0, z)), false, 'centripetal');
    this.roadPts = this.road.getSpacedPoints(900); this.riverPts = this.river.getSpacedPoints(500);
    this.roadLen = this.road.getLength();
    this.nearRoad = polyIndex(this.roadPts); this.nearRiver = polyIndex(this.riverPts);
    let bd = 1e9; this.tBridge = 0.5;
    this.roadPts.forEach((p, i) => { const d = this.nearRiver(p.x, p.z).d; if (d < bd) { bd = d; this.tBridge = i / (this.roadPts.length - 1); } });

    this.buildSky(); this.buildLights(); this.buildTerrain(); this.buildWater(); this.buildRoad();
    this.buildHub(); this.buildTown(); this.buildCampus(); this.buildShelf(); this.buildVegetation(); this.buildHouses();
    this.buildLamps(); this.buildVan(); this.buildScooters(); this.buildFireflies(); this.buildBeacons(); this.buildLabels();
  }

  buildSky() {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: col('#05081a') }, mid: { value: col('#121941') }, hor: { value: col('#3a2350') }, glow: { value: hdr('#ff6a2a', 0.55) } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec3 vDir; uniform vec3 top, mid, hor, glow;
        void main(){ vec3 d = normalize(vDir); float h = d.y;
          vec3 c = mix(hor, mid, smoothstep(-0.08, 0.22, h)); c = mix(c, top, smoothstep(0.22, 0.8, h));
          float w = pow(max(0.0, dot(normalize(vec2(-1.0, -0.25)), normalize(d.xz + 1e-4))), 5.0) * (1.0 - smoothstep(-0.05, 0.3, h));
          c += glow * w; gl_FragColor = vec4(c, 1.0); }`,
    }));
    sky.renderOrder = -10; this.scene.add(sky); this.sky = sky;
    // stars
    const n = 1600, pos = new Float32Array(n * 3), sz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = this.rand(), v = this.rand(); const th = u * Math.PI * 2; const ph = Math.acos(1 - v * 0.92);
      const R = 800; pos[i * 3] = R * Math.sin(ph) * Math.cos(th); pos[i * 3 + 1] = R * Math.cos(ph) + 40; pos[i * 3 + 2] = R * Math.sin(ph) * Math.sin(th);
      sz[i] = 0.6 + this.rand() ** 3 * 2.2;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
    this.stars = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 }, uPR: { value: 1 } },
      vertexShader: 'attribute float size; uniform float uTime; uniform float uPR; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; float tw = 0.75 + 0.25 * sin(uTime * 1.3 + position.x * 0.37 + position.z * 0.11); vA = tw; gl_PointSize = size * uPR * 1.6; }',
      fragmentShader: 'varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(1.0, 0.97, 0.92) * 1.6, a * vA); }',
    }));
    this.scene.add(this.stars);
    // moon
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowTex('rgba(255,250,235,1)', 'rgba(200,210,255,0.22)'), color: hdr('#fff6e0', 1.6), fog: false, depthWrite: false, transparent: true }));
    moon.position.set(-260, 210, -520); moon.scale.set(120, 120, 1); this.scene.add(moon);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: hdr('#fff3d6', 2.4), fog: false }));
    disc.position.copy(moon.position).multiplyScalar(0.995); disc.lookAt(0, 0, 0); this.scene.add(disc);
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight(col('#8ea4ff'), col('#3b2a20'), 1.25));
    const moon = new THREE.DirectionalLight(col('#cdd8ff'), 1.55); moon.position.set(-70, 90, 45); this.scene.add(moon);
    const warm = new THREE.DirectionalLight(col('#ff9a5a'), 0.35); warm.position.set(-90, 12, -10); this.scene.add(warm);
    this.hubLight = new THREE.PointLight(col('#ff8a3d'), 60, 26, 1.6); this.hubLight.position.set(HUB.x + 5, 4.5, HUB.z + 4); this.scene.add(this.hubLight);
    this.gateLight = new THREE.PointLight(col('#ffd7a0'), 26, 16, 1.6); this.gateLight.position.set(GATE.x + 1.5, PLATEAU_Y + 3.2, GATE.z - 1); this.scene.add(this.gateLight);
  }

  buildTerrain() {
    const nx = 256, nz = 120;
    const geo = new THREE.PlaneGeometry(SLAB_W, SLAB_D, nx, nz); geo.rotateX(-Math.PI / 2);
    const P = geo.attributes.position; const n = P.count;
    for (let i = 0; i < n; i++) P.setY(i, this.height(P.getX(i), P.getZ(i)));
    geo.computeVertexNormals();
    const N = geo.attributes.normal; const colors = new Float32Array(n * 3);
    const C = { grass: col('#3d7a38'), grass2: col('#4e8c3a'), hill: col('#2a5631'), hill2: col('#35663a'), lat: col('#9b4426'), paddy: col('#86b64a'), paddy2: col('#5f9a35'), bund: col('#7d6a3e'), dirt: col('#6e5236'), town: col('#5d5650'), lawn: col('#4f9946'), sand: col('#a08a62') };
    const c = new THREE.Color(); const { fbm, n2 } = this.noise;
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), z = P.getZ(i), y = P.getY(i), ny = N.getY(i);
      const rd = this.nearRoad(x, z).d, rv = this.nearRiver(x, z).d;
      const v = fbm(x * 0.15, z * 0.15, 2);
      c.copy(C.grass).lerp(C.grass2, 0.5 + 0.5 * v);
      if (y > 2.4) c.lerp(C.hill, smooth(2.4, 5.5, y)).lerp(C.hill2, 0.3 + 0.3 * n2(x * 0.3, z * 0.3));
      const base = this.baseHeight(x, z);
      // paddy fields in the lowland between the river and the road
      if (base < 1.0 && rd > 2.6 && rv > 2.3 && x > -38 && x < 29 && Math.abs(z) < 17) {
        const fid = Math.floor((x + 40) / 6.5) * 31 + Math.floor((z + 20) / 4.8) * 17;
        const ang = (fid % 7) * 0.22; const u = x * Math.cos(ang) + z * Math.sin(ang);
        const stripe = 0.5 + 0.5 * Math.sin(u * 3.4);
        const fx = ((x + 40) / 6.5) % 1, fz = ((z + 20) / 4.8) % 1;
        const k = smooth(1.0, 0.6, base) * smooth(2.6, 4.0, rd);
        const pc = C.paddy.clone().lerp(C.paddy2, stripe * 0.6 + (fid % 3) * 0.12);
        if (fx < 0.06 || fz < 0.08) pc.copy(C.bund);
        c.lerp(pc, k);
      }
      if (rd < 2.3) c.lerp(C.dirt, smooth(2.3, 1.2, rd));
      if (rv < 2.4) c.lerp(C.sand, smooth(2.4, 1.3, rv) * 0.7);
      const slope = 1 - ny; if (slope > 0.12) c.lerp(C.lat, smooth(0.12, 0.35, slope) * 0.85);
      if (n2(x * 0.09 + 40, z * 0.09) > 0.55 && y > 1.2) c.lerp(C.lat, 0.55);
      const dh = Math.hypot((x + 52) / 13, (z - 1.5) / 14); if (dh < 1.05) c.lerp(C.town, smooth(1.05, 0.8, dh) * 0.85);
      const dc = Math.hypot((x - 50) / 16.5, (z + 0.5) / 15.5); if (dc < 1.0) c.lerp(C.lawn, smooth(1.0, 0.85, dc) * 0.8);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.scene.add(terrain); this.terrain = terrain;
    // slab sides (laterite strata) from the border vertices
    const idx = (ix, iz) => iz * (nx + 1) + ix;
    const edges = [
      Array.from({ length: nx + 1 }, (_, i) => idx(i, nz)),            // south (z = +D/2)
      Array.from({ length: nz + 1 }, (_, i) => idx(nx, nz - i)),       // east
      Array.from({ length: nx + 1 }, (_, i) => idx(nx - i, 0)),        // north
      Array.from({ length: nz + 1 }, (_, i) => idx(0, i)),             // west
    ];
    const pos = [], uv = [], ind = []; let base = 0;
    for (const e of edges) {
      let dist = 0;
      for (let k = 0; k < e.length; k++) {
        const x = P.getX(e[k]), y = P.getY(e[k]), z = P.getZ(e[k]);
        if (k > 0) dist += Math.hypot(x - P.getX(e[k - 1]), z - P.getZ(e[k - 1]));
        pos.push(x, y, z, x, BOTTOM, z); uv.push(dist * 0.06, y * 0.12, dist * 0.06, BOTTOM * 0.12);
        if (k > 0) { const a = base + (k - 1) * 2, b = base + k * 2; ind.push(a, a + 1, b, b, a + 1, b + 1); }
      }
      base += e.length * 2;
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(ind); sg.computeVertexNormals();
    const sides = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ map: TX.strataTex(), side: THREE.DoubleSide, emissive: col('#2a0d05'), emissiveIntensity: 0.6 }));
    this.scene.add(sides);
    const bottom = new THREE.Mesh(new THREE.PlaneGeometry(SLAB_W, SLAB_D), new THREE.MeshBasicMaterial({ color: col('#170a06') }));
    bottom.rotation.x = Math.PI / 2; bottom.position.y = BOTTOM; this.scene.add(bottom);
  }

  ribbon(curvePts, width, yFn, { u0 = 0, u1 = 1, lift = 0 } = {}) {
    const pos = [], uv = [], ind = []; const n = curvePts.length;
    let dist = 0;
    for (let i = 0; i < n; i++) {
      const p = curvePts[i]; const q = curvePts[Math.min(n - 1, i + 1)], o = curvePts[Math.max(0, i - 1)];
      const tx = q.x - o.x, tz = q.z - o.z; const L = Math.hypot(tx, tz) || 1; const nx = -tz / L, nz = tx / L;
      if (i > 0) dist += Math.hypot(p.x - curvePts[i - 1].x, p.z - curvePts[i - 1].z);
      const t = i / (n - 1); const y = yFn(t, p) + lift;
      pos.push(p.x + nx * width / 2, y, p.z + nz * width / 2, p.x - nx * width / 2, y, p.z - nz * width / 2);
      uv.push(u0, t, u1, t);
      if (i > 0) { const a = (i - 1) * 2; ind.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
    g.userData.length = dist;
    return g;
  }

  buildWater() {
    const g = this.ribbon(this.riverPts, 3.4, () => -0.42);
    this.waterMat = new THREE.ShaderMaterial({
      transparent: true, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, deep: { value: col('#0b2140') }, shallow: { value: col('#1d4f7a') }, spark: { value: hdr('#cfe0ff', 1.3) } }]),
      vertexShader: '#include <fog_pars_vertex>\nvarying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `#include <fog_pars_fragment>
        varying vec2 vUv; uniform float uTime; uniform vec3 deep, shallow, spark;
        void main(){ float e = abs(vUv.x - 0.5) * 2.0; vec3 c = mix(deep, shallow, e * e);
          float w = sin(vUv.y * 420.0 - uTime * 2.2 + sin(vUv.x * 9.0) * 2.0) * sin(vUv.y * 170.0 + uTime * 1.3 + vUv.x * 14.0);
          c += spark * smoothstep(0.82, 1.0, w) * (1.0 - e) * 0.9;
          gl_FragColor = vec4(c, 0.96);
        #include <fog_fragment>
        }`,
    });
    this.scene.add(new THREE.Mesh(g, this.waterMat));
  }

  buildRoad() {
    const S = this.scene;
    const yFn = (t) => this.roadY(t);
    S.add(new THREE.Mesh(this.ribbon(this.roadPts, 3.1, yFn, { lift: -0.02 }), new THREE.MeshLambertMaterial({ color: col('#4d3c2c') })));
    const road = new THREE.Mesh(this.ribbon(this.roadPts, 2.3, yFn, { lift: 0.02 }), new THREE.MeshLambertMaterial({ color: col('#2a2a33') }));
    S.add(road);
    const dt = TX.dashTex(); dt.repeat.set(1, this.roadLen / 2.2);
    S.add(new THREE.Mesh(this.ribbon(this.roadPts, 0.09, yFn, { lift: 0.035 }), new THREE.MeshBasicMaterial({ map: dt, transparent: true, color: col('#d8cdb4'), opacity: 0.75, depthWrite: false })));
    // glowing run line (traveled = bright with a hot head; ahead = faint dashes)
    this.runMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uP: { value: 0 }, uTime: { value: 0 }, uLen: { value: this.roadLen }, uColor: { value: hdr('#ff5a0a', 2.2) }, uAhead: { value: 0.32 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float uP, uTime, uLen, uAhead; uniform vec3 uColor;
        void main(){ float across = abs(vUv.x - 0.5) * 2.0; float core = pow(1.0 - across, 1.6);
          float s = vUv.y; float done = step(s, uP);
          float pulse = 0.72 + 0.28 * sin(s * uLen * 0.9 - uTime * 5.0);
          float head = smoothstep(uP - 0.05, uP, s) * done;
          float dash = step(0.55, fract(s * uLen / 1.6 + uTime * 0.6));
          float a = done * (0.5 * pulse + head * 1.6) + (1.0 - done) * dash * uAhead;
          vec3 c = mix(uColor, vec3(2.2, 1.6, 1.1), head * 0.6);
          gl_FragColor = vec4(c * a * core, a * core); }`,
    });
    this.runLine = new THREE.Mesh(this.ribbon(this.roadPts, 0.55, yFn, { lift: 0.06 }), this.runMat);
    this.runLine.renderOrder = 5; S.add(this.runLine);
    // bridge
    const bt = this.tBridge; const p = this.road.getPointAt(bt); const tan = this.road.getTangentAt(bt);
    const yaw = Math.atan2(tan.x, tan.z); const by = this.roadY(bt);
    const bridge = new THREE.Group(); bridge.position.set(p.x, by, p.z); bridge.rotation.y = yaw;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.35, 7.2), new THREE.MeshLambertMaterial({ color: col('#8c8478') })); deck.position.y = -0.2; bridge.add(deck);
    for (const sx of [-1.45, 1.45]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 7.2), new THREE.MeshLambertMaterial({ color: col('#e9e2d6') })); rail.position.set(sx, 0.2, 0); bridge.add(rail);
      for (const sz of [-3.4, 0, 3.4]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: hdr('#ffd9a0', 4) })); l.position.set(sx, 0.55, sz); bridge.add(l); }
    }
    for (const sz of [-2.2, 2.2]) { const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 0.5), new THREE.MeshLambertMaterial({ color: col('#6f675d') })); pier.position.set(0, -1.1, sz); bridge.add(pier); }
    S.add(bridge);
  }

  shadeBox(w, h, d, wallHex, roofHex, winTex, emissiveHex = '#ffb86b', emissiveK = 1.8) {
    const wall = new THREE.MeshLambertMaterial({ color: col(wallHex), emissive: col(emissiveHex), emissiveMap: winTex || null, emissiveIntensity: winTex ? emissiveK : 0 });
    const roof = new THREE.MeshLambertMaterial({ color: col(roofHex) });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [wall, wall, roof, roof, wall, wall]);
    return m;
  }

  buildHub() {
    const S = this.scene; const g = new THREE.Group(); g.position.copy(HUB); S.add(g);
    const win = TX.windowsTex(10, 2, 5, 0.85);
    const body = this.shadeBox(9, 3.2, 6, '#323947', '#232833', win, '#ffc58a', 1.4); body.position.set(0, 1.6, 0); g.add(body);
    // sawtooth roof
    for (let i = 0; i < 4; i++) {
      const tooth = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 6.1, 3, 1, false, Math.PI / 2), new THREE.MeshLambertMaterial({ color: col('#3e4656') }));
      tooth.rotation.x = Math.PI / 2; tooth.rotation.z = Math.PI / 2; tooth.scale.set(0.8, 1, 0.55); tooth.position.set(-3.4 + i * 2.25, 3.42, 0); g.add(tooth);
    }
    const band = new THREE.Mesh(new THREE.BoxGeometry(9.1, 0.32, 6.1), new THREE.MeshBasicMaterial({ color: hdr('#ff5200', 1.6) })); band.position.y = 2.75; g.add(band);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.5), new THREE.MeshBasicMaterial({ map: TX.signTex('CampusRun Hub', { sub: 'MAPUSA · RUN HUB FOR GIM', mark: true, size: 132, subSize: 50 }), color: hdr('#ffffff', 1.25), transparent: true }));
    sign.position.set(0, 4.45, 3.07); g.add(sign);
    const sign2 = sign.clone(); sign2.position.set(4.57, 4.45, 0); sign2.rotation.y = Math.PI / 2; g.add(sign2);
    // loading bay (east side) with a lit interior and hot-boxes on the apron
    const bay = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), new THREE.MeshBasicMaterial({ color: hdr('#ffd39a', 1.6) })); bay.position.set(4.52, 1.1, 1.2); bay.rotation.y = Math.PI / 2; g.add(bay);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 4.2), new THREE.MeshLambertMaterial({ color: col('#20242c') })); canopy.position.set(5.6, 2.45, 1.2); g.add(canopy);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 0.08), new THREE.MeshBasicMaterial({ color: hdr('#fff1d8', 3) })); strip.position.set(5.6, 2.37, 3.2); g.add(strip);
    const boxMat = new THREE.MeshLambertMaterial({ color: col('#ff5a12'), emissive: col('#ff5200'), emissiveIntensity: 0.25 });
    for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.5, 0.62, 2, 0.06), boxMat); b.position.set(5.2 + (i % 3) * 0.7, 0.25 + Math.floor(i / 3) * 0.5, -0.8 + (i % 2) * 0.2); g.add(b); }
    // restaurant shopfronts on the market street
    const names = RESTAURANTS.slice(0, 8);
    const awnings = ['#ff5200', '#1ba672', '#e5484d', '#f59e0b', '#5b4bf5', '#b4179a', '#0ea5e9', '#e89b0c'];
    names.forEach((r, i) => {
      const x = -7 + (i % 4) * 4.2, z = i < 4 ? 8.6 : -8.2, face = i < 4 ? 1 : -1;
      const shop = this.shadeBox(3.4, 2.2, 2.6, ['#f1e3c8', '#e7c8a0', '#cfe3e8', '#f4d6d6'][i % 4], '#5b4a3c', null); shop.position.set(x, 1.1, z); g.add(shop);
      const aw = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.1, 1.1), new THREE.MeshLambertMaterial({ color: col(awnings[i]) })); aw.position.set(x, 1.85, z + face * 1.75); aw.rotation.x = face * 0.28; g.add(aw);
      const lit = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.0), new THREE.MeshBasicMaterial({ color: hdr('#ffd6a0', 1.5) })); lit.position.set(x, 0.85, z + face * 1.31); if (face < 0) lit.rotation.y = Math.PI; g.add(lit);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.62), new THREE.MeshBasicMaterial({ map: TX.signTex(r.name, { bg: '#14110f', fg: '#fff3e0', size: 96, w: 1024, h: 200, radius: 30, stroke: awnings[i] }), color: hdr('#ffffff', 1.3), transparent: true }));
      sg.position.set(x, 2.55, z + face * 1.32); if (face < 0) sg.rotation.y = Math.PI; g.add(sg);
      this.shops = this.shops || []; this.shops.push(new V3(HUB.x + x, HUB.y, HUB.z + z + face * 2.4));
    });
  }

  buildTown() {
    const r = this.rand; const blocks = [];
    for (let k = 0; k < 120 && blocks.length < 34; k++) {
      const x = -63 + r() * 26, z = -24 + r() * 46;
      if (Math.abs(x - HUB.x) < 10 && Math.abs(z - HUB.z) < 12.5) continue;
      if (this.nearRoad(x, z).d < 3.4) continue;
      if (Math.hypot((x + 52) / 14, (z - 1.5) / 15) > 1.15) continue;
      if (blocks.some((b) => Math.abs(b.x - x) < 3.2 && Math.abs(b.z - z) < 3.2)) continue;
      blocks.push({ x, z, w: 2 + r() * 2.2, d: 2 + r() * 2.2, h: 1.4 + r() * 3.6 * (1 - Math.abs(z) / 30) });
    }
    const win = TX.windowsTex(3, 4, 9, 0.55);
    const wall = new THREE.MeshLambertMaterial({ color: col('#ffffff'), emissive: col('#ffb870'), emissiveMap: win, emissiveIntensity: 1.7 });
    const roof = new THREE.MeshLambertMaterial({ color: col('#6a5b52') });
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    const im = new THREE.InstancedMesh(geo, [wall, wall, roof, roof, wall, wall], blocks.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new V3(), p = new V3();
    const pal = ['#f2c14e', '#e8eef2', '#7fb8d6', '#e98fb0', '#a9d67a', '#f4a261', '#d7c7f0', '#f1e3c8'];
    blocks.forEach((b, i) => { p.set(b.x, this.height(b.x, b.z) - 0.05, b.z); q.setFromAxisAngle(new V3(0, 1, 0), (r() - 0.5) * 0.3); s.set(b.w, b.h, b.d); m.compose(p, q, s); im.setMatrixAt(i, m); im.setColorAt(i, col(pal[i % pal.length])); });
    this.scene.add(im);
  }

  buildCampus() {
    const S = this.scene; const Y = PLATEAU_Y;
    const lat = '#a8462a', trim = '#efe4d6', roof = '#6e2c1c';
    const winC = TX.windowsTex(12, 3, 21, 0.62, { warm: false });
    const winH = TX.windowsTex(10, 3, 22, 0.78);
    const add = (mesh, x, y, z, ry = 0) => { mesh.position.set(x, y, z); mesh.rotation.y = ry; S.add(mesh); return mesh; };
    // academic block + library
    add(this.shadeBox(10, 3.3, 4.2, lat, roof, winC, '#dfe9ff', 1.5), 48, Y + 1.65, -9.5);
    add(this.shadeBox(10.2, 0.18, 4.4, trim, trim, null), 48, Y + 1.1, -9.5);
    add(this.shadeBox(10.2, 0.18, 4.4, trim, trim, null), 48, Y + 2.25, -9.5);
    const roofA = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 10.4, 3, 1, false, Math.PI / 2), new THREE.MeshLambertMaterial({ color: col(roof) }));
    roofA.rotation.z = Math.PI / 2; roofA.scale.set(0.42, 1, 1); add(roofA, 48, Y + 3.3 + 0.5, -9.5);
    add(this.shadeBox(5.4, 4.0, 5.4, lat, roof, winC, '#dfe9ff', 1.3), 57.5, Y + 2.0, -9);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.6, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: col('#c9b8a6') })); add(dome, 57.5, Y + 4.0, -9);
    // hostel blocks
    const hostels = [[44.5, 4.3, 'A'], [53, 4.3, 'B'], [44.5, 9.6, 'C'], [53, 9.6, 'D']];
    for (const [x, z, n] of hostels) {
      add(this.shadeBox(7.2, 2.9, 2.5, lat, '#5a2416', winH, '#ffc27a', 1.9), x, Y + 1.45, z);
      add(this.shadeBox(7.4, 0.14, 2.7, trim, trim, null), x, Y + 2.95, z);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5), new THREE.MeshBasicMaterial({ map: TX.signTex(`Block ${n}`, { bg: '#14110f', fg: '#ffe7cc', w: 512, h: 180, size: 104, radius: 26 }), color: hdr('#ffffff', n === 'C' ? 1.6 : 1.0), transparent: true }));
      add(sg, x - 2.6, Y + 2.45, z + 1.27);
    }
    this.blockC = new V3(44.5, Y + 3.2, 9.6);
    // mess & sports field
    add(this.shadeBox(4.2, 2.3, 4.2, '#c06a3e', roof, TX.windowsTex(5, 2, 23, 0.9), '#ffd39a', 1.6), 60.5, Y + 1.15, 4.5);
    const field = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 9), new THREE.MeshLambertMaterial({ map: TX.fieldTex() })); field.rotation.x = -Math.PI / 2; add(field, 60, Y + 0.04, 13.2);
    // internal roads
    const roadMat = new THREE.MeshLambertMaterial({ color: col('#34343c') });
    const seg = (x1, z1, x2, z2, w = 1.3) => { const L = Math.hypot(x2 - x1, z2 - z1); const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, L), roadMat); m.position.set((x1 + x2) / 2, Y + 0.03, (z1 + z2) / 2); m.rotation.y = Math.atan2(x2 - x1, z2 - z1); S.add(m); };
    seg(35.6, -3, 63, -3, 1.8); seg(48.5, -3, 48.5, 12); seg(40, 7, 58, 7); seg(57.5, -3, 57.5, -6.2); seg(48, -3, 48, -7.2);
    this.campusLights = [];
    for (let x = 39; x <= 62; x += 3.4) this.campusLights.push([x, -4.2], [x, -1.8]);
    for (let z = 0; z <= 12; z += 3) this.campusLights.push([47.4, z], [49.6, z]);
    // gate arch + security booth
    const pil = new THREE.MeshLambertMaterial({ color: col(lat) });
    for (const dz of [-2.3, 2.3]) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.0, 0.8), pil); pl.position.set(GATE.x, Y + 1.5, GATE.z + dz); S.add(pl); const cap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 1.0), new THREE.MeshLambertMaterial({ color: col(trim) })); cap.position.set(GATE.x, Y + 3.05, GATE.z + dz); S.add(cap); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.85, 5.4), pil); beam.position.set(GATE.x, Y + 3.35, GATE.z); S.add(beam);
    const gs = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.62), new THREE.MeshBasicMaterial({ map: TX.signTex('GOA INSTITUTE OF MANAGEMENT', { bg: '#14110f', fg: '#ffe2bf', size: 86, w: 1400, h: 190, radius: 20 }), color: hdr('#ffffff', 1.35), transparent: true }));
    gs.position.set(GATE.x - 0.36, Y + 3.35, GATE.z); gs.rotation.y = -Math.PI / 2; S.add(gs);
    const booth = this.shadeBox(1.4, 1.6, 1.4, '#e7dccb', '#5b4a3c', TX.windowsTex(2, 1, 7, 1), '#ffe0b0', 1.4); booth.position.set(GATE.x + 2.1, Y + 0.8, GATE.z + 3.6); S.add(booth);
  }

  buildShelf() {
    const S = this.scene; const g = new THREE.Group(); g.position.copy(SHELF); S.add(g); this.shelfGroup = g;
    const W = 3.4, H = 2.3, Dp = 0.75, cols = 6, rows = 4;
    const frame = new THREE.Mesh(new RoundedBoxGeometry(W, H, Dp, 3, 0.06), new THREE.MeshLambertMaterial({ color: col('#f4e8d8') })); frame.position.y = H / 2 + 0.12; g.add(frame);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.14, Dp + 0.2), new THREE.MeshLambertMaterial({ color: col('#3a332e') })); plinth.position.y = 0.07; g.add(plinth);
    const header = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, 0.42), new THREE.MeshBasicMaterial({ map: TX.signTex('OTP Drop Shelf', { size: 112, w: 1024, h: 140, radius: 24, mark: true }), color: hdr('#ffffff', 1.5), transparent: true }));
    header.position.set(0, H + 0.02, Dp / 2 + 0.006); g.add(header);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(W + 0.8, 0.12, Dp + 1.0), new THREE.MeshLambertMaterial({ color: col('#24201d') })); canopy.position.set(0, H + 0.62, 0.25); g.add(canopy);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.04, 0.06), new THREE.MeshBasicMaterial({ color: hdr('#fff0d6', 3.2) })); strip.position.set(0, H + 0.54, 0.62); g.add(strip);
    for (const sx of [-W / 2 - 0.3, W / 2 + 0.3]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, H + 0.6, 0.1), new THREE.MeshLambertMaterial({ color: col('#24201d') })); post.position.set(sx, (H + 0.6) / 2, 0.66); g.add(post); }
    // cubby doors with LEDs; C-14 is row 1 (0-indexed from top), column 3
    const cw = (W - 0.3) / cols, ch = (H - 0.5) / rows; const doorMat = new THREE.MeshLambertMaterial({ color: col('#e8d9c4') });
    const ledG = new THREE.MeshBasicMaterial({ color: hdr('#34d399', 2.2) }); const ledO = new THREE.MeshBasicMaterial({ color: hdr('#ff6a1a', 3.2) });
    const inner = new THREE.MeshBasicMaterial({ color: col('#0e0b09') });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = -W / 2 + 0.15 + cw * (c + 0.5), y = 0.32 + ch * (rows - r - 0.5);
      const isMine = r === 1 && c === 3;
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(cw - 0.08, ch - 0.08), inner); hole.position.set(x, y, Dp / 2 + 0.002); g.add(hole);
      const pivot = new THREE.Group(); pivot.position.set(x - cw / 2 + 0.04, y, Dp / 2 + 0.03); g.add(pivot);
      const door = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.08, ch - 0.08, 0.04), isMine ? new THREE.MeshLambertMaterial({ color: col('#fff3e6'), emissive: col('#ff5200'), emissiveIntensity: 0.18 }) : doorMat);
      door.position.x = (cw - 0.08) / 2; pivot.add(door);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), isMine ? ledO : ledG); led.position.set(cw - 0.2, ch / 2 - 0.13, 0.03); pivot.add(led);
      if (isMine) {
        const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshBasicMaterial({ map: TX.labelTex('C-14', { w: 256, h: 150, size: 92 }), transparent: true })); lab.position.set((cw - 0.08) / 2, -0.02, 0.022); pivot.add(lab);
        this.cubbyPivot = pivot; this.cubbyDoor = door;
        const bag = new THREE.Mesh(new RoundedBoxGeometry(cw * 0.6, ch * 0.62, 0.36, 2, 0.04), new THREE.MeshLambertMaterial({ color: col('#ff5a12'), emissive: col('#ff5200'), emissiveIntensity: 0.0 }));
        bag.position.set(x, y - 0.04, Dp / 2 - 0.22); g.add(bag); this.bag = bag;
        this.cubbyGlow = new THREE.PointLight(col('#ff7a2a'), 0, 3.2, 2); this.cubbyGlow.position.set(x, y, Dp / 2 + 0.35); g.add(this.cubbyGlow);
        this.cubbyWorld = new V3(SHELF.x + x, SHELF.y + y, SHELF.z + Dp / 2);
      }
    }
    // tablet kiosk
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.5, 0.06), new THREE.MeshBasicMaterial({ color: hdr('#7c5cff', 1.4) })); kiosk.position.set(W / 2 - 0.25, H - 0.02, Dp / 2 + 0.01); g.add(kiosk);
  }

  buildVegetation() {
    const r = this.rand;
    // palm geometry (trunk + 7 drooping fronds), vertex coloured
    const parts = [];
    const trunk = new THREE.CylinderGeometry(0.07, 0.12, 2.7, 6, 5); trunk.translate(0, 1.35, 0);
    const tp = trunk.attributes.position; for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); tp.setX(i, tp.getX(i) + (y / 2.7) ** 2 * 0.5); }
    parts.push(paint(trunk, '#6b4a2f'));
    for (let k = 0; k < 7; k++) {
      const f = new THREE.PlaneGeometry(0.36, 1.6, 1, 5); f.rotateX(-Math.PI / 2); f.translate(0, 0, 0.8);
      const fp = f.attributes.position; for (let i = 0; i < fp.count; i++) { const z = fp.getZ(i); fp.setX(i, fp.getX(i) * (1 - 0.7 * z / 1.6)); fp.setY(i, -((z / 1.6) ** 2) * 0.75 + z * 0.18); }
      f.rotateY((k / 7) * Math.PI * 2 + 0.3); f.translate(0.5, 2.68, 0);
      parts.push(paint(f, k % 2 ? '#3f8a3a' : '#4d9a40'));
    }
    const palmGeo = mergeGeometries(parts.map((g) => g.toNonIndexed()));
    const palms = [];
    for (let k = 0; k < 4000 && palms.length < 230; k++) {
      const x = -62 + r() * 124, z = -28 + r() * 56;
      const rd = this.nearRoad(x, z).d; const rv = this.nearRiver(x, z).d;
      if (rd < 2.4 || rv < 2.3) continue;
      if (Math.hypot((x + 52) / 12, (z - 1.5) / 13) < 1.0) continue;
      if (Math.hypot((x - 50) / 15.5, (z + 0.5) / 14.5) < 1.0 && !(x < 40 && x > 33)) continue;
      const near = rd < 9 || rv < 7 || r() < 0.25;
      if (!near) continue;
      palms.push([x, z]);
    }
    const pm = new THREE.InstancedMesh(palmGeo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), palms.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new V3(), p = new V3();
    palms.forEach(([x, z], i) => { const sc = 0.75 + r() * 0.6; p.set(x, this.height(x, z) - 0.05, z); q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.1, r() * Math.PI * 2, (r() - 0.5) * 0.1)); s.set(sc, sc * (0.9 + r() * 0.3), sc); m.compose(p, q, s); pm.setMatrixAt(i, m); });
    this.scene.add(pm);
    // round trees on hills and campus
    const tg = mergeGeometries([paint(new THREE.CylinderGeometry(0.06, 0.09, 0.7, 5).translate(0, 0.35, 0), '#5a3d28').toNonIndexed(), paint(new THREE.IcosahedronGeometry(0.62, 0).translate(0, 1.0, 0), '#2f6b35')]);
    const trees = [];
    for (let k = 0; k < 4000 && trees.length < 260; k++) {
      const x = -62 + r() * 124, z = -29 + r() * 58; const y = this.height(x, z);
      if (this.nearRoad(x, z).d < 3 || this.nearRiver(x, z).d < 2.6) continue;
      const campus = Math.hypot((x - 50) / 16, (z + 0.5) / 15) < 1.05;
      if (campus) { if ([[48, -9.5, 6, 3], [57.5, -9, 3.5, 3.5], [44.5, 4.3, 4.5, 2], [53, 4.3, 4.5, 2], [44.5, 9.6, 4.5, 2], [53, 9.6, 4.5, 2], [60.5, 4.5, 3, 3], [60, 13.2, 4, 5.5], [38.6, -6.3, 2.6, 1.4], [37.7, 0.6, 1.5, 1.5]].some(([bx, bz, hw, hd]) => Math.abs(x - bx) < hw && Math.abs(z - bz) < hd)) continue; if (Math.abs(z + 3) < 1.6 || Math.abs(x - 48.5) < 1.2) continue; }
      else if (y < 2.2 && r() < 0.85) continue;
      trees.push([x, y, z]);
    }
    const tm = new THREE.InstancedMesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true }), trees.length);
    trees.forEach(([x, y, z], i) => { const sc = 0.8 + r() * 0.9; p.set(x, y - 0.05, z); q.setFromAxisAngle(new V3(0, 1, 0), r() * 6.28); s.set(sc, sc, sc); m.compose(p, q, s); tm.setMatrixAt(i, m); tm.setColorAt(i, new THREE.Color().setHSL(0.27 + r() * 0.08, 0.35, 0.55 + r() * 0.3)); });
    this.scene.add(tm);
  }

  buildHouses() {
    const r = this.rand; const spots = [];
    const clusters = [[13, 13, 8], [16, -6, 6], [-22, 11, 7], [-14, -13, 6], [24, 9, 5], [-30, -7, 5], [6, -14, 5]];
    for (const [cx, cz, rad] of clusters) for (let k = 0; k < 40; k++) {
      const x = cx + (r() - 0.5) * rad * 2, z = cz + (r() - 0.5) * rad * 2;
      const rd = this.nearRoad(x, z).d; if (rd < 3.0 || this.nearRiver(x, z).d < 3) continue;
      if (spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 2.2)) continue;
      spots.push([x, z, r() * Math.PI * 2]); if (spots.length > 70) break;
    }
    const body = new THREE.BoxGeometry(1.3, 0.85, 1.0); body.translate(0, 0.425, 0);
    const roof = new THREE.CylinderGeometry(0.64, 0.64, 1.5, 3, 1, false, Math.PI / 2); roof.rotateZ(Math.PI / 2); roof.scale(1, 0.62, 1); roof.translate(0, 0.85 + 0.2, 0);
    const winG = mergeGeometries([new THREE.PlaneGeometry(0.22, 0.26).translate(-0.33, 0.45, 0.506), new THREE.PlaneGeometry(0.22, 0.26).translate(0.33, 0.45, 0.506), new THREE.PlaneGeometry(0.22, 0.34).translate(0, 0.32, 0.506)]);
    const bm = new THREE.InstancedMesh(body, new THREE.MeshLambertMaterial({ color: col('#ffffff') }), spots.length);
    const rm = new THREE.InstancedMesh(roof, new THREE.MeshLambertMaterial({ color: col('#b4502b') }), spots.length);
    const wm = new THREE.InstancedMesh(winG, new THREE.MeshBasicMaterial({ color: hdr('#ffc27a', 2.4) }), spots.length);
    const pal = ['#f2c14e', '#eef2f5', '#5ab0d6', '#e98fb0', '#9bd67a', '#f4a261', '#c7b6f2'];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new V3(), p = new V3();
    let w = 0;
    spots.forEach(([x, z, a], i) => {
      const sc = 0.85 + r() * 0.35; p.set(x, this.height(x, z) - 0.04, z); q.setFromAxisAngle(new V3(0, 1, 0), a); s.set(sc, sc, sc); m.compose(p, q, s);
      bm.setMatrixAt(i, m); rm.setMatrixAt(i, m); bm.setColorAt(i, col(pal[i % pal.length]));
      if (r() < 0.8) wm.setMatrixAt(w++, m);
    });
    wm.count = w;
    this.scene.add(bm, rm, wm);
  }

  buildLamps() {
    const pts = [];
    const n = Math.floor(this.roadLen / 4.6);
    for (let i = 1; i < n; i++) {
      const t = i / n; const p = this.road.getPointAt(t); const tan = this.road.getTangentAt(t);
      const side = i % 2 ? 1 : -1; const nx = -tan.z * side, nz = tan.x * side;
      if (Math.abs(t - this.tBridge) < 0.03) continue;
      pts.push([p.x + nx * 1.75, this.roadY(t), p.z + nz * 1.75]);
    }
    for (const [x, z] of this.campusLights) pts.push([x, PLATEAU_Y, z]);
    // keep the shelf close-up clear: no lamp head between the camera and the cubbies
    for (let i = pts.length - 1; i >= 0; i--) { const [x, , z] = pts[i]; if (Math.abs(x - SHELF.x) < 2.4 && z > SHELF.z - 0.6 && z < SHELF.z + 7.5) pts.splice(i, 1); }
    const pole = new THREE.CylinderGeometry(0.035, 0.05, 1.5, 5); pole.translate(0, 0.75, 0);
    const head = new THREE.SphereGeometry(0.11, 8, 6); head.translate(0, 1.55, 0);
    const pm = new THREE.InstancedMesh(pole, new THREE.MeshLambertMaterial({ color: col('#3a3633') }), pts.length);
    const hm = new THREE.InstancedMesh(head, new THREE.MeshBasicMaterial({ color: hdr('#ffd08a', 4.2) }), pts.length);
    const m = new THREE.Matrix4();
    pts.forEach(([x, y, z], i) => { m.makeTranslation(x, y, z); pm.setMatrixAt(i, m); hm.setMatrixAt(i, m); });
    this.scene.add(pm, hm);
    // soft light pools under lamps (additive ground glow)
    const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TX.glowTex('rgba(255,200,130,0.55)', 'rgba(255,190,120,0.12)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: col('#ffc890') }), pts.length);
    pts.forEach(([x, y, z], i) => { m.makeTranslation(x, y + 0.08, z); pool.setMatrixAt(i, m); });
    this.scene.add(pool);
  }

  buildVan() {
    const v = new THREE.Group(); const body = new THREE.Group(); v.add(body);
    const orange = new THREE.MeshLambertMaterial({ color: col('#ff5a10'), emissive: col('#ff3d00'), emissiveIntensity: 0.12 });
    const cargo = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.8, 1.05, 3, 0.07), orange); cargo.position.set(0, 0.62, -0.28); body.add(cargo);
    const cab = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.72, 0.6, 3, 0.16), new THREE.MeshLambertMaterial({ color: col('#f2f0ec') })); cab.position.set(0, 0.56, 0.5); body.add(cab);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.3), new THREE.MeshBasicMaterial({ color: col('#26344a') })); glass.position.set(0, 0.72, 0.805); body.add(glass);
    const decal = TX.signTex('CampusRun', { bg: null, fg: '#ffffff', size: 150, w: 1024, h: 256, mark: true });
    for (const sx of [-1, 1]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.24), new THREE.MeshBasicMaterial({ map: decal, transparent: true, color: hdr('#ffffff', 1.2) })); d.position.set(sx * 0.478, 0.66, -0.28); d.rotation.y = sx * Math.PI / 2; body.add(d); }
    const wheelG = new THREE.CylinderGeometry(0.17, 0.17, 0.12, 14); wheelG.rotateZ(Math.PI / 2);
    const wm = new THREE.MeshLambertMaterial({ color: col('#111111') }); this.wheels = [];
    for (const [x, z] of [[0, 0.62], [-0.42, -0.55], [0.42, -0.55]]) { const w = new THREE.Mesh(wheelG, wm); w.position.set(x, 0.17, z); v.add(w); this.wheels.push(w); }
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: hdr('#fff6d8', 6) })); hl.position.set(0, 0.45, 0.82); body.add(hl);
    for (const sx of [-0.36, 0.36]) { const tl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.03), new THREE.MeshBasicMaterial({ color: hdr('#ff2a2a', 4) })); tl.position.set(sx, 0.32, -0.82); body.add(tl); }
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.14), new THREE.MeshBasicMaterial({ color: hdr('#ff7a1a', 3) })); beacon.position.set(0, 1.07, -0.2); body.add(beacon);
    // headlight beam on the road (additive cone of light) + a real spot for nearby surfaces
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 5).rotateX(-Math.PI / 2).translate(0, 0.05, 3.2), new THREE.MeshBasicMaterial({ map: TX.glowTex('rgba(255,240,200,0.9)', 'rgba(255,230,180,0.25)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: col('#fff0c8') }));
    v.add(beam);
    const spot = new THREE.SpotLight(col('#fff2cf'), 40, 16, 0.55, 0.6, 1.4); spot.position.set(0, 0.6, 0.8); spot.target.position.set(0, 0, 6); v.add(spot, spot.target);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TX.glowTex('rgba(255,110,30,0.7)', 'rgba(255,90,20,0.15)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glow.position.y = 0.04; v.add(glow);
    v.scale.setScalar(1.25);
    this.scene.add(v); this.van = v; this.vanBody = body;
  }

  buildScooters() {
    this.scooters = [];
    const hub = new V3(HUB.x + 6.2, HUB.y, HUB.z + 1.6);
    (this.shops || []).slice(0, 6).forEach((s, i) => {
      const g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.5), new THREE.MeshLambertMaterial({ color: col(i % 2 ? '#ff5a10' : '#f2f0ec') })); b.position.y = 0.2; g.add(b);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: hdr('#fff3d0', 5) })); l.position.set(0, 0.32, 0.27); g.add(l);
      this.scene.add(g); this.scooters.push({ g, a: s.clone(), b: hub.clone().add(new V3(0, 0, (i - 2.5) * 0.4)), ph: i * 1.37 });
    });
  }

  buildFireflies() {
    const n = 160, pos = new Float32Array(n * 3), ph = new Float32Array(n); let k = 0;
    for (let t = 0; t < 3000 && k < n; t++) {
      const x = -38 + this.rand() * 66, z = -16 + this.rand() * 32;
      if (this.nearRoad(x, z).d < 2.5) continue;
      pos[k * 3] = x; pos[k * 3 + 1] = this.height(x, z) + 0.4 + this.rand() * 1.2; pos[k * 3 + 2] = z; ph[k] = this.rand() * 6.28; k++;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
    this.flyMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPR: { value: 1 } },
      vertexShader: 'attribute float phase; uniform float uTime, uPR; varying float vA; void main(){ vec3 p = position; p.x += sin(uTime * 0.5 + phase) * 0.6; p.y += sin(uTime * 0.9 + phase * 2.0) * 0.25; p.z += cos(uTime * 0.4 + phase) * 0.6; vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.2 + phase * 3.0), 3.0); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPR * clamp(140.0 / -mv.z, 1.5, 9.0); }',
      fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; gl_FragColor = vec4(vec3(1.6, 2.0, 0.7) * a, a); }',
    });
    this.scene.add(new THREE.Points(g, this.flyMat));
  }

  buildBeacons() {
    const mk = (h, r0, r1, color) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 24, 1, true).translate(0, h / 2, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uColor: { value: color }, uK: { value: 1 }, uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uK, uTime; void main(){ float a = pow(1.0 - vUv.y, 2.2) * 0.42 * uK; float rim = 0.6 + 0.4 * sin(vUv.x * 6.2831 * 3.0 + uTime * 1.5); gl_FragColor = vec4(uColor * a * rim, a * rim); }',
    }));
    this.hubBeam = mk(30, 0.9, 2.6, hdr('#ff5a0a', 1.6)); this.hubBeam.position.set(HUB.x, HUB.y + 3.6, HUB.z); this.scene.add(this.hubBeam);
    this.shelfBeam = mk(18, 0.5, 1.6, hdr('#ff7a1a', 1.4)); this.shelfBeam.position.set(SHELF.x, SHELF.y + 2.9, SHELF.z); this.scene.add(this.shelfBeam);
  }

  buildLabels() {
    const A = MODEL.assumptions; const mid = this.road.getPointAt(0.52);
    this.labels = [
      { id: 'hub', title: 'Mapusa Run Hub', sub: `${RESTAURANTS.length} Run-Ready kitchens`, pos: new V3(HUB.x, 6.6, HUB.z), tone: 'orange', modes: ['overview', 'story'] },
      { id: 'route', title: `≈${A.route_km_one_way} km · 35-min EV run`, sub: 'one van serves three runs a day', pos: new V3(mid.x, 3.4, mid.z), tone: 'dark', modes: ['hero', 'overview'] },
      { id: 'village', title: 'Bicholim', sub: null, pos: new V3(14, 3.2, 12), tone: 'ghost', modes: ['hero', 'overview', 'track'] },
      { id: 'gim', title: 'GIM campus, Sanquelim', sub: 'outside the on-demand radius', pos: new V3(50, 6.4, -1), tone: 'green', modes: ['hero', 'overview'] },
      { id: 'shelf', title: 'OTP Drop Shelf', sub: 'cubby C-14', pos: new V3(SHELF.x, SHELF.y + 3.4, SHELF.z), tone: 'orange', modes: ['story', 'track', 'shelf'] },
      { id: 'van', title: 'Dinner Run', sub: null, follow: true, pos: new V3(), tone: 'van', modes: ['track', 'story'] },
    ];
    for (const l of this.labels) {
      const el = document.createElement('div'); el.className = `w-label w-${l.tone}`;
      el.innerHTML = `<span class="w-dot"></span><span class="w-txt"><b>${l.title}</b>${l.sub ? `<small>${l.sub}</small>` : ''}</span>`;
      this.labelsEl.appendChild(el); l.el = el; l.sm = el.querySelector('small');
    }
  }

  // ---------------------------------------------------------------- per-frame
  vanAt(p) {
    const t = clamp(p, 0, 1); const pt = this.road.getPointAt(t); const tan = this.road.getTangentAt(t);
    return { pos: new V3(pt.x, this.roadY(t), pt.z), tan: new V3(tan.x, 0, tan.z).normalize() };
  }
  chase(p, off, out = { pos: new V3(), look: new V3() }) {
    const { pos, tan } = this.vanAt(p); const side = new V3(-tan.z, 0, tan.x);
    out.pos.copy(pos).addScaledVector(side, off[0]).add(new V3(0, off[1], 0)).addScaledVector(tan, -off[2]);
    out.look.copy(pos).addScaledVector(tan, off[3] || 2.5).add(new V3(0, 0.6, 0));
    return out;
  }
  fitDistance(width) { const hf = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect); return (width / 2) / Math.tan(hf / 2); }

  frame() {
    const now = performance.now(); const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0.016); this.last = now;
    if (!this.renderer || !this.root.isConnected || !this.active || !this.visible) return;
    if (!this.w || !this.h) { this.resize(); if (!this.w) return; }
    for (const f of this.hooks) f(dt, now);
    this.update(dt, now / 1000);
    this.composer.render(dt);
    this.updateLabels();
    if (!this.firstFrame) { this.firstFrame = true; requestAnimationFrame(() => this._ready()); }
  }

  update(dt, t) {
    const mode = this.mode; let p = this.progress;
    // ambient animation
    this.waterMat.uniforms.uTime.value = t; this.runMat.uniforms.uTime.value = t; this.flyMat.uniforms.uTime.value = t;
    const pr = this.renderer.getPixelRatio(); this.flyMat.uniforms.uPR.value = pr; this.stars.material.uniforms.uPR.value = pr; this.stars.material.uniforms.uTime.value = t;
    this.hubBeam.material.uniforms.uTime.value = t; this.shelfBeam.material.uniforms.uTime.value = t;
    this.hubBeam.material.uniforms.uK.value = 0.85 + 0.15 * Math.sin(t * 2.0);
    for (const s of this.scooters) { const k = 0.5 - 0.5 * Math.cos(t * 0.55 + s.ph); s.g.position.lerpVectors(s.a, s.b, k); const dir = Math.sin(t * 0.55 + s.ph) >= 0 ? 1 : -1; const d = s.b.clone().sub(s.a); s.g.rotation.y = Math.atan2(d.x * dir, d.z * dir); }
    // story keyframes
    let cubT = this.cubbyTarget;
    const A = this.camera.aspect;
    if (mode === 'hero') {
      const cyc = 22; const k = (t % cyc) / cyc; p = smooth(0.06, 0.82, k);
      this.runMat.uniforms.uAhead.value = 0.3;
      const dist = Math.max(70, this.fitDistance(SLAB_W * 1.02)) * (A < 1.2 ? 1.15 : 1);
      const az = 0.1 + Math.sin(t * 0.07) * 0.09; const el = 0.56;
      this.tLook.set(2, -1.5, 0); this.tPos.set(Math.sin(az) * dist * Math.cos(el) + 2, Math.sin(el) * dist, Math.cos(az) * dist * Math.cos(el));
    } else if (mode === 'overview') {
      if (A < 0.95) {
        // portrait panel: turn the route so it runs top (hub) to bottom (campus) and look down more steeply
        const el = 1.08; const vt = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
        const dist = Math.max((SLAB_W * Math.sin(el) * 0.92) / vt, (SLAB_D * 1.08) / (vt * A));
        const az = Math.PI / 2 + Math.sin(t * 0.05) * 0.05;
        this.tLook.set(2, -1, 0); this.tPos.set(Math.sin(az) * dist * Math.cos(el) + 2, Math.sin(el) * dist, Math.cos(az) * dist * Math.cos(el));
      } else {
        const dist = Math.max(62, this.fitDistance(SLAB_W * 0.98)); const az = 0.18 + Math.sin(t * 0.05) * 0.06; const el = 0.62;
        this.tLook.set(0, -1, 0); this.tPos.set(Math.sin(az) * dist * Math.cos(el), Math.sin(el) * dist, Math.cos(az) * dist * Math.cos(el));
      }
      this.runMat.uniforms.uAhead.value = 0.4;
    } else if (mode === 'story') {
      const s = this.story; const K = STORY;
      let i = 0; while (i < K.length - 2 && s > K[i + 1].p) i++;
      const a = K[i], b = K[i + 1]; const lk = clamp((s - a.p) / (b.p - a.p), 0, 1); const e = smooth(0, 1, lk);
      p = lerp(a.prog, b.prog, e);
      const ca = this.storyCam(a, p), cb = this.storyCam(b, p);
      this.tPos.lerpVectors(ca.pos, cb.pos, e); this.tLook.lerpVectors(ca.look, cb.look, e);
      cubT = s > 0.93 ? 1 : 0;
      this.runMat.uniforms.uAhead.value = 0.35;
    } else if (mode === 'track') {
      const off = A < 1 ? [3.2, 7.5, 9.5, 3] : [4, 6, 9, 3];
      const c = this.chase(p, off);
      const g = smooth(0.94, 1.0, p);
      this.tPos.copy(c.pos).lerp(new V3(GATE.x - 6, PLATEAU_Y + 5.5, GATE.z + 7.5), g);
      this.tLook.copy(c.look).lerp(new V3(GATE.x + 1.5, PLATEAU_Y + 0.8, GATE.z - 1.5), g);
      this.runMat.uniforms.uAhead.value = 0.45;
    } else if (mode === 'shelf') {
      p = 1;
      const d = Math.max(4.2, 2.0 / Math.tan(Math.atan(Math.tan(THREE.MathUtils.degToRad(19)) * A)));
      this.tLook.set(SHELF.x, SHELF.y + 1.25, SHELF.z); this.tPos.set(SHELF.x + 0.6, SHELF.y + 1.9, SHELF.z + d);
    }
    // van along the road
    const { pos, tan } = this.vanAt(p);
    const ahead = this.vanAt(Math.min(1, p + 0.004)).pos; const behind = this.vanAt(Math.max(0, p - 0.004)).pos;
    this.van.position.copy(pos);
    this.van.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
    this.vanBody.rotation.x = -Math.atan2(ahead.y - behind.y, ahead.distanceTo(behind) || 1);
    const travel = p * this.roadLen; for (const w of this.wheels) w.rotation.x = travel / 0.21;
    this.runMat.uniforms.uP.value = p;
    // close-ups of the gate shelf: less bloom and no beam, or the lit shelf washes out to white
    const close = mode === 'shelf' ? 1 : mode === 'story' ? smooth(0.8, 0.95, this.story) : mode === 'track' ? smooth(0.92, 1.0, p) : 0;
    this.bloom.strength = 0.95 - 0.7 * close; this.bloom.threshold = 0.78 + 0.16 * close;
    this.shelfBeam.material.uniforms.uK.value = (0.35 + 0.65 * smooth(0.9, 1.0, p)) * (1 - close);
    // cubby door
    this.cubby += (cubT - this.cubby) * (1 - Math.exp(-dt * 4.5));
    if (Math.abs(cubT - this.cubby) < 0.001) this.cubby = cubT;
    this.cubbyPivot.rotation.y = -this.cubby * 1.75;
    this.cubbyGlow.intensity = this.cubby * 2.2; this.bag.material.emissiveIntensity = 0.15 + this.cubby * 1.1;
    // camera damping (+ view shift)
    const k = this.snapFrames > 0 ? 1 : 1 - Math.exp(-dt * (mode === 'track' ? 4.5 : 2.6));
    if (this.snapFrames > 0) this.snapFrames--;
    this.camPos.lerp(this.tPos, k); this.camLook.lerp(this.tLook, k);
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
    this.viewShift += (this.viewShiftT - this.viewShift) * (1 - Math.exp(-dt * 3));
    if (Math.abs(this.viewShift) > 0.002) this.camera.setViewOffset(this.w, this.h, -this.viewShift * this.w, 0, this.w, this.h);
    else if (this.camera.view && this.camera.view.enabled) this.camera.clearViewOffset();
    this.vanP = p;
  }

  storyCam(key, p) {
    if (key.follow) return this.chase(p, key.follow);
    return { pos: new V3(...key.cam), look: new V3(...key.look) };
  }

  updateLabels() {
    const v = new V3(); const w = this.w, h = this.h; const mode = this.mode;
    for (const l of this.labels) {
      let show = l.modes.includes(mode);
      if (l.id === 'van') { v.copy(this.van.position).add(new V3(0, 2.1, 0)); show = show && this.vanP > 0.015 && this.vanP < 0.985; if (l.sm) l.sm.textContent = `${sim.fill.run_dinner} carts · ${sim.run.tempC}°C hot-box`; }
      else v.copy(l.pos);
      if (mode === 'story') { const s = this.story; if (l.id === 'hub') show = s < 0.42; if (l.id === 'shelf') show = s > 0.72; }
      if (mode === 'overview' && l.id === 'hub' && this.camera.aspect < 0.95) show = false; // the panel caption names the hub
      if (show) {
        v.project(this.camera);
        if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) show = false;
        else { const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h; l.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`; const lw = l.wPx || (l.wPx = l.el.offsetWidth || 220); const fl = x > w - lw - 18; if (fl !== l.flip) { l.el.classList.toggle('flip', fl); l.flip = fl; } }
      }
      if (show !== l.shown) { l.el.classList.toggle('on', show); l.shown = show; }
    }
  }
}

// camera storyboard for "How a run works" (scroll 0..1). follow = [side, up, back, lookAhead] relative to the van.
const STORY = [
  { p: 0.0, prog: 0.0, cam: [-36, 15, 26], look: [-49, 1.5, 2] },
  { p: 0.2, prog: 0.0, cam: [-40, 7.5, 15.5], look: [-47.5, 1.4, 2.5] },
  { p: 0.38, prog: 0.07, follow: [5, 4.2, 7, 3] },
  { p: 0.6, prog: 0.52, follow: [10, 11, 6, 2] },
  { p: 0.8, prog: 0.975, follow: [5, 5, 8, 4] },
  { p: 1.0, prog: 1.0, cam: [SHELF.x + 0.9, SHELF.y + 2.0, SHELF.z + 5.2], look: [SHELF.x, SHELF.y + 1.2, SHELF.z] },
];

function paint(geo, hex) {
  const c = new THREE.Color(hex); const n = geo.attributes.position.count; const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

let singleton = null;
export function getWorld() { if (!singleton) singleton = new World(); return singleton; }
