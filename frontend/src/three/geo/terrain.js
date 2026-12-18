// Real-world 3D map of North Goa: Sentinel-2 imagery draped on real elevation, the real road route from the
// Mapusa Run Hub to GIM (OpenStreetMap/OSRM), golden-hour sky, sea and an EV van that drives the route.
// Units: kilometres. x = east, z = south (north is -z), y = up (elevation x EXAG).
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import geo from '../../assets/geo/geo.json';
import satInnerUrl from '../../assets/geo/sat_inner.webp';
import satOuterUrl from '../../assets/geo/sat_outer.webp';
import demBin from '../../assets/geo/dem.bin';
import { createGoogleTiles } from './google3d.js';
import mapPosterUrl from '../../assets/posters/map.webp';
import { glOK, glFailed } from '../../lib/gl.js';

export const GEO = geo;
export const LAT0 = 15.575, LON0 = 73.92, EXAG = 1.3;
const KX = 111.32 * Math.cos((LAT0 * Math.PI) / 180), KY = 110.574;
export const toXZ = (lon, lat) => [(lon - LON0) * KX, -(lat - LAT0) * KY];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---------- elevation ----------
const hdr = new DataView(demBin.buffer, demBin.byteOffset, 8);
const IW = hdr.getUint16(0, true), IH = hdr.getUint16(2, true), OW = hdr.getUint16(4, true), OH = hdr.getUint16(6, true);
const o0 = demBin.byteOffset + 8;
const demI = new Int16Array(demBin.buffer.slice(o0, o0 + IW * IH * 2));
const demO = new Int16Array(demBin.buffer.slice(o0 + IW * IH * 2, o0 + IW * IH * 2 + OW * OH * 2));
function sample(grid, gw, gh, [w, s, e, n], lon, lat) {
  const fx = ((lon - w) / (e - w)) * gw - 0.5, fy = ((n - lat) / (n - s)) * gh - 0.5;
  const x0 = clamp(Math.floor(fx), 0, gw - 2), y0 = clamp(Math.floor(fy), 0, gh - 2), tx = clamp(fx - x0), ty = clamp(fy - y0), i = y0 * gw + x0;
  return (grid[i] * (1 - tx) * (1 - ty) + grid[i + 1] * tx * (1 - ty) + grid[i + gw] * (1 - tx) * ty + grid[i + gw + 1] * tx * ty) / 10;
}
const inBox = ([w, s, e, n], lon, lat) => lon > w && lon < e && lat > s && lat < n;
export function elevationM(lon, lat) { return inBox(geo.inner.bbox, lon, lat) ? sample(demI, IW, IH, geo.inner.bbox, lon, lat) : sample(demO, OW, OH, geo.outer.bbox, lon, lat); }
export const yAt = (lon, lat) => (Math.max(0, elevationM(lon, lat)) / 1000) * EXAG;
const xzToLonLat = (x, z) => [x / KX + LON0, -z / KY + LAT0];
export const yAtXZ = (x, z) => yAt(...xzToLonLat(x, z));

// ---------- route ----------
const R = geo.route.coords.map(([lon, lat]) => { const [x, z] = toXZ(lon, lat); return new THREE.Vector3(x, yAt(lon, lat), z); });
const cum = [0]; for (let i = 1; i < R.length; i++) cum.push(cum[i - 1] + R[i].distanceTo(R[i - 1]));
export const ROUTE_KM = geo.route.distance_m / 1000;
/** point and heading at fraction f (0..1) of the road distance */
export function routeAt(f, out = new THREE.Vector3()) {
  const d = clamp(f) * cum[cum.length - 1]; let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
  const t = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); out.lerpVectors(R[i - 1], R[i], t);
  const dir = new THREE.Vector3().subVectors(R[Math.min(R.length - 1, i + 2)], R[Math.max(0, i - 2)]).setY(0).normalize();
  return { p: out, dir, i };
}
const P = Object.fromEntries(Object.entries(geo.places).map(([k, v]) => { const [x, z] = toXZ(v.lng, v.lat); return [k, { ...v, x, z, y: yAt(v.lng, v.lat) }]; }));
export const PLACES = P;

// ---------- textures ----------
function loadTex(url) {
  const t = new THREE.Texture(); const img = new Image();
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  const ready = new Promise((res) => { img.onload = () => { t.image = img; t.needsUpdate = true; res(t); }; img.onerror = () => res(t); });
  img.src = url; t.userData.ready = ready; return t;
}
// ---------- terrain ----------
// aerial perspective: haze is warm toward the low sun and cool away from it (fog is mixed in output space)
const FOG = {
  uSunDir: { value: new THREE.Vector3(0, 0.1, -1) }, uFogWarm: { value: new THREE.Vector3(0.98, 0.76, 0.58) }, uFogCool: { value: new THREE.Vector3(0.66, 0.71, 0.78) },
};
const FOG_PARS = 'uniform vec3 uSunDir, uFogWarm, uFogCool;';
const FOG_FRAG = `#ifdef USE_FOG
  { vec3 vd = normalize(vWp - cameraPosition); float sa = pow(max(dot(vd, uSunDir), 0.0), 5.0);
    vec3 fc = mix(uFogCool, uFogWarm, 0.35 + 0.65 * sa); float ff = smoothstep(fogNear, fogFar, vFogDepth);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, ff * 0.92); }
#endif`;
const U = {
  uHub: { value: new THREE.Vector2(P.hub.x, P.hub.z) }, uRadius: { value: 9.0 }, uRadiusK: { value: 0 },
  uGim: { value: new THREE.Vector2(P.gim.x, P.gim.z) }, uGimK: { value: 0 }, uInner: { value: new THREE.Vector4() }, uNight: { value: 0 },
};
function terrainMaterial(map, discard) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.97, metalness: 0, envMapIntensity: 0.55 });
  if (discard) { m.polygonOffset = true; m.polygonOffsetFactor = 2; m.polygonOffsetUnits = 2; }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, FOG); sh.uniforms.uDiscard = { value: discard ? 1 : 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform vec2 uHub, uGim; uniform float uRadius, uRadiusK, uGimK, uDiscard, uNight; uniform vec4 uInner;' + FOG_PARS)
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (uDiscard > 0.5 && vWp.x > uInner.x && vWp.x < uInner.z && vWp.z > uInner.y && vWp.z < uInner.w) discard;
        float lum0 = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float waterM = smoothstep(0.0, -0.012, diffuseColor.r - diffuseColor.b) * smoothstep(0.12, 0.05, lum0) * (1.0 - smoothstep(0.0008, 0.0016, vWp.y));
        { vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.1); diffuseColor.rgb = max(c * vec3(1.03, 1.0, 0.96), 0.0); }
        float dHub = distance(vWp.xz, uHub);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.36, 0.06), (1.0 - smoothstep(uRadius - 0.3, uRadius, dHub)) * uRadiusK * 0.07);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n        roughnessFactor = mix(roughnessFactor, 0.2, waterM);')
      .replace('#include <fog_fragment>', FOG_FRAG)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float ring = (1.0 - smoothstep(0.0, 0.06, abs(dHub - uRadius))) * uRadiusK;
        totalEmissiveRadiance += vec3(1.0, 0.4, 0.08) * ring * 1.15;
        float dG = distance(vWp.xz, uGim);
        totalEmissiveRadiance += vec3(0.2, 1.0, 0.6) * ((1.0 - smoothstep(0.0, 0.028, abs(dG - 0.42))) * 0.75 + (1.0 - smoothstep(0.0, 0.42, dG)) * 0.035) * uGimK;`);
  };
  return m;
}
function terrainMesh(level, tex, gw, gh, grid, discard) {
  const [w, s, e, n] = geo[level].bbox; const [x0, z0] = toXZ(w, n), [x1, z1] = toXZ(e, s);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, gw - 1, gh - 1); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let y = (Math.max(-30, grid[i]) / 10000) * EXAG;
    if (discard) { const gx = (i % gw) / (gw - 1), gy = Math.floor(i / gw) / (gh - 1); const e = Math.min(gx, 1 - gx, gy, 1 - gy); y = mix(-0.02, y, smooth(0.0, 0.07, e)); }
    pos.setY(i, y);
  }
  g.computeVertexNormals(); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const m = new THREE.Mesh(g, terrainMaterial(tex, discard)); m.receiveShadow = false; return m;
}

function buildVan() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf6f6f3, roughness: 0.35, metalness: 0.15 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff5200, roughness: 0.4, emissive: 0xff5200, emissiveIntensity: 0.25 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0d1116, roughness: 0.1, metalness: 0.6 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.8 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(4.9, 2.05, 2.0, 4, 0.22), white); body.position.y = 1.4; g.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.92, 0.3, 2.02), orange); stripe.position.y = 1.05; g.add(stripe);
  const ws = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.85, 1.92, 3, 0.1), glass); ws.position.set(2.1, 1.85, 0); g.add(ws);
  const roof = new THREE.Mesh(new RoundedBoxGeometry(3.4, 0.12, 1.7, 2, 0.05), orange); roof.position.set(-0.5, 2.47, 0); g.add(roof);
  for (const [x, z] of [[1.55, 0.92], [1.55, -0.92], [-1.5, 0.92], [-1.5, -0.92]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 20), tyre); w.rotation.x = Math.PI / 2; w.position.set(x, 0.4, z); g.add(w); }
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff4d6 });
  for (const z of [0.7, -0.7]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.36), lamp); l.position.set(2.46, 1.25, z); g.add(l); }
  return g;
}
function glowSprite(color, size) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, color); gr.addColorStop(0.4, color.replace('1)', '0.35)')); gr.addColorStop(1, color.replace('1)', '0)'));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size); s.renderOrder = 5; return s;
}

const LABELS = [
  { k: 'hub', cls: 'hub', name: 'CampusRun Hub', sub: 'Mapusa · restaurants load here', lift: 0.05 },
  { k: 'gim', cls: 'gim', name: 'GIM campus', sub: 'OTP Drop Shelf at the gate', lift: 0.05 },
  { k: 'bicholim', cls: 'town', name: 'Bicholim', sub: '', lift: 0.02 },
  { k: 'sanquelim', cls: 'town', name: 'Sanquelim', sub: '', lift: 0.02 },
  { k: 'panaji', cls: 'town', name: 'Panaji', sub: '', lift: 0.02 },
  { k: 'sea', cls: 'water', name: 'Arabian Sea', sub: '', lift: 0 },
];

function createTerrain() {
  const root = document.createElement('div'); root.className = 'geo-root';
  const canvas = document.createElement('canvas'); canvas.className = 'geo-canvas'; root.append(canvas);
  const overlay = document.createElement('div'); overlay.className = 'geo-overlay'; root.append(overlay);
  const attrib = document.createElement('div'); attrib.className = 'geo-attrib';
  attrib.innerHTML = `<span class="ga-long">Imagery: Sentinel-2 cloudless 2023 by EOX (Copernicus data) · Elevation: AWS Terrain Tiles · Roads: © OpenStreetMap contributors</span><span class="ga-short">Imagery © EOX Sentinel-2 (Copernicus) · Terrain © AWS · © OpenStreetMap</span>`;
  root.append(attrib);

  let renderer, scene, camera, controls, sky, sun, hemi, water, van, vanGlow, route, routeDone, routeGlow, gimGlow, hubGlow, g3 = null;
  const lands = [];
  const BASE_ATTRIB = attrib.innerHTML;
  const st = { mode: 'overview', story: 0, run: 0, runShown: 0, active: false, w: 1, h: 1, user: -1e9, t0: 0, last: 0, host: null, ready: null, radiusK: 0, gimK: 0, snap: true, explore: false };
  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantTgt = new THREE.Vector3(), v = new THREE.Vector3();
  const labelEls = [];

  // No WebGL: show a still render of this same scene (the route, the delivery radius and the labels), slowly drifting.
  function fallback(err) {
    if (err) console.warn('3D map unavailable, showing a still render', err);
    glFailed(); st.failed = true; renderer = null;
    root.classList.add('geo-static'); canvas.remove(); overlay.remove();
    const img = document.createElement('div'); img.className = 'geo-still'; img.style.backgroundImage = `url(${mapPosterUrl})`;
    const note = document.createElement('div'); note.className = 'geo-note'; note.textContent = 'Still image · 3D needs WebGL, which this browser has turned off';
    root.prepend(img); root.append(note);
    st.ready = Promise.resolve(); return st.ready;
  }
  function init() {
    if (st.ready) return st.ready;
    if (!glOK()) return fallback();
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: false }); }
    catch (e) { return fallback(e); }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.66;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.12, 2600);

    sky = new Sky(); sky.scale.setScalar(2000); scene.add(sky);
    const su = sky.material.uniforms; Object.assign(sky.material.uniforms, FOG);
    sky.material.fragmentShader = sky.material.fragmentShader.replace('void main()', FOG_PARS + '\nvoid main()').replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
      { float hz = 1.0 - smoothstep(-0.01, 0.09, direction.y); float sa = pow(max(dot(normalize(vec3(direction.x, 0.0, direction.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 5.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(uFogCool, uFogWarm, 0.35 + 0.65 * sa), hz * 0.92); }`);
    su.turbidity.value = 4.2; su.rayleigh.value = 1.7; su.mieCoefficient.value = 0.005; su.mieDirectionalG.value = 0.86;
    sun = new THREE.DirectionalLight(0xffd6a8, 3.2); scene.add(sun, sun.target);
    hemi = new THREE.HemisphereLight(0xc4d8ff, 0x6b5536, 0.9); scene.add(hemi);
    setSun(9);

    const inner = loadTex(satInnerUrl), outer = loadTex(satOuterUrl);
    const [iw, is, ie, inn] = geo.inner.bbox; const [ax, az] = toXZ(iw + 0.004, inn - 0.004), [bx, bz] = toXZ(ie - 0.004, is + 0.004);
    U.uInner.value.set(ax, az, bx, bz);
    lands.push(terrainMesh('outer', outer, OW, OH, demO, true), terrainMesh('inner', inner, IW, IH, demI, false)); lands.forEach((m) => scene.add(m));
    scene.fog = new THREE.Fog(0xd9c6b4, 22, 150);

    // far skirt beyond the data: sea west of the (approximate) Konkan coastline, land east of it; fog carries it to the horizon
    const skirtM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
    skirtM.polygonOffset = true; skirtM.polygonOffsetFactor = 6; skirtM.polygonOffsetUnits = 6;
    skirtM.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, FOG);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;' + FOG_PARS)
        .replace('#include <map_fragment>', `float coast = -50.4 + (vWp.z + 47.0) * 0.65; float land = smoothstep(-1.5, 1.5, vWp.x - coast);
          diffuseColor.rgb = mix(vec3(0.010, 0.030, 0.042), vec3(0.055, 0.068, 0.036), land);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.22, 0.95, land);')
        .replace('#include <fog_fragment>', FOG_FRAG);
    };
    water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), skirtM); water.position.y = -0.021; scene.add(water);
    const pm = new THREE.PMREMGenerator(renderer); const envScene = new THREE.Scene(); const skyEnv = new Sky(); skyEnv.material.uniforms.sunPosition.value.copy(sky.material.uniforms.sunPosition.value);
    Object.assign(skyEnv.material.uniforms.turbidity, { value: 6.5 }); skyEnv.scale.setScalar(100); envScene.add(skyEnv);
    scene.environment = pm.fromScene(envScene, 0, 0.1, 400).texture; pm.dispose();

    // route: remaining (dashed white) + travelled (glowing orange)
    const flat = []; R.forEach((p) => flat.push(p.x, p.y + 0.03, p.z));
    const lg = () => { const g = new LineGeometry(); g.setPositions(flat); return g; };
    route = new Line2(lg(), new LineMaterial({ color: 0xffffff, linewidth: 2.2, dashed: true, dashSize: 0.35, gapSize: 0.22, transparent: true, opacity: 0.9, depthTest: false }));
    route.computeLineDistances(); route.renderOrder = 3; scene.add(route);
    routeGlow = new Line2(lg(), new LineMaterial({ color: 0xff7a2e, linewidth: 11, transparent: true, opacity: 0.28, depthTest: false })); routeGlow.renderOrder = 3; scene.add(routeGlow);
    routeDone = new Line2(lg(), new LineMaterial({ color: 0xff5200, linewidth: 4.5, transparent: true, depthTest: false })); routeDone.renderOrder = 4; scene.add(routeDone);

    van = buildVan(); van.scale.setScalar(0.028); scene.add(van);
    vanGlow = glowSprite('rgba(255,110,30,1)', 1.1); scene.add(vanGlow);
    hubGlow = glowSprite('rgba(255,90,20,1)', 1.6); hubGlow.position.set(P.hub.x, P.hub.y + 0.06, P.hub.z); scene.add(hubGlow);
    gimGlow = glowSprite('rgba(60,240,150,1)', 1.6); gimGlow.position.set(P.gim.x, P.gim.y + 0.06, P.gim.z); scene.add(gimGlow);

    // labels
    for (const L of LABELS) {
      const el = document.createElement('div'); el.className = `geo-label ${L.cls}`;
      el.innerHTML = L.cls === 'water' ? `<b>${L.name}</b>` : `<i></i><div class="tag"><b>${L.name}</b>${L.sub ? `<small>${L.sub}</small>` : ''}</div>`;
      overlay.append(el); labelEls.push({ el, L, pos: new THREE.Vector3(P[L.k].x, P[L.k].y + L.lift, P[L.k].z) });
    }
    const chip = document.createElement('div'); chip.className = 'geo-label chip'; chip.innerHTML = `<div class="tag"><b>${ROUTE_KM.toFixed(1)} km</b><small>real road · ~35 min by EV van</small></div>`;
    overlay.append(chip); const mid = routeAt(0.5).p.clone(); labelEls.push({ el: chip, L: { cls: 'chip' }, pos: mid.setY(mid.y + 0.05) });
    const ringLbl = document.createElement('div'); ringLbl.className = 'geo-label ringlbl'; ringLbl.innerHTML = '<div class="tag"><b>On-demand delivery radius</b></div>';
    overlay.append(ringLbl); labelEls.push({ el: ringLbl, L: { cls: 'ringlbl' }, pos: new THREE.Vector3(P.hub.x + 6.4, 0.08, P.hub.z - 6.4), ring: true });
    // declutter order: the hub and the campus always win, towns and the sea give way
    const PRI = { hub: 0, gim: 1, chip: 2, ringlbl: 3, town: 4, water: 5 };
    labelEls.sort((a, b) => (PRI[a.L.cls] ?? 9) - (PRI[b.L.cls] ?? 9));
    for (const l of labelEls) { l.tag = l.el.querySelector('.tag') || l.el.querySelector('b'); l.k = 0; l.dx = 0; l.sz = null; }

    controls = new OrbitControls(camera, canvas); controls.enabled = false; controls.enableDamping = true; controls.dampingFactor = 0.08;
    controls.minDistance = 0.8; controls.maxDistance = 90; controls.maxPolarAngle = Math.PI * 0.47; controls.screenSpacePanning = false;
    canvas.addEventListener('pointerdown', () => { if (st.explore) return; st.user = performance.now(); });
    controls.addEventListener('start', () => { st.user = performance.now(); });

    const ro = new ResizeObserver(resize); ro.observe(root);
    st.t0 = st.last = performance.now();
    const loop = (now) => { requestAnimationFrame(loop); if (st.active && st.host) frame(now); };
    requestAnimationFrame(loop);
    st.ready = Promise.all([inner.userData.ready, outer.userData.ready]).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    return st.ready;
  }
  function setSun(elevDeg, azDeg = 247) {
    const phi = THREE.MathUtils.degToRad(90 - elevDeg), az = THREE.MathUtils.degToRad(azDeg);
    const dir = new THREE.Vector3(Math.sin(az), 0, -Math.cos(az)); // azimuth from north, clockwise; north = -z
    const s = new THREE.Vector3().setFromSphericalCoords(1, phi, Math.atan2(dir.x, dir.z));
    sky.material.uniforms.sunPosition.value.copy(s);
    sun.position.copy(s).multiplyScalar(100); sun.target.position.set(0, 0, 0); FOG.uSunDir.value.copy(s).setY(Math.max(0.05, s.y)).normalize();
  }
  function resize() {
    const r = root.getBoundingClientRect(); st.w = Math.max(1, r.width); st.h = Math.max(1, r.height);
    if (!renderer) return;
    renderer.setSize(st.w, st.h, false); camera.aspect = st.w / st.h; camera.updateProjectionMatrix();
    for (const l of [route, routeDone, routeGlow]) l && l.material.resolution.set(st.w, st.h);
    for (const l of labelEls) l.sz = null;
    st.blk = null;
  }

  // ---------- camera choreography ----------
  const hubV = new THREE.Vector3(P.hub.x, P.hub.y, P.hub.z), gimV = new THREE.Vector3(P.gim.x, P.gim.y, P.gim.z);
  const midV = routeAt(0.5).p.clone();
  function chase(f, outPos, outTgt, back = 3.6, up = 1.35, side = 1.3) {
    const { p, dir } = routeAt(f, new THREE.Vector3()); const sideV = new THREE.Vector3(-dir.z, 0, dir.x);
    outPos.copy(p).addScaledVector(dir, -back).addScaledVector(sideV, side); outPos.y = Math.max(p.y + up, yAtXZ(outPos.x, outPos.z) + 0.5);
    outTgt.copy(p).addScaledVector(dir, 3.2); outTgt.y = p.y + 0.25;
  }
  const KF = [
    [0.0, () => [new THREE.Vector3(hubV.x - 24, 6.5, hubV.z + 17), new THREE.Vector3(midV.x - 4, 0.6, midV.z - 2)]],
    [0.16, () => [new THREE.Vector3(hubV.x - 4.6, 3.0, hubV.z + 5.6), hubV.clone()]],
    [0.3, () => [new THREE.Vector3(midV.x - 9, 17, midV.z + 21), new THREE.Vector3(midV.x + 1.5, 0, midV.z - 1)]],
    [0.4, () => { const a = new THREE.Vector3(), b = new THREE.Vector3(); chase(0.0, a, b); return [a, b]; }],
  ];
  function storyCam(p, pos, tgt) {
    if (p <= 0.4) {
      let i = 0; while (i < KF.length - 2 && p > KF[i + 1][0]) i++;
      const [p0, f0] = KF[i], [p1, f1] = KF[i + 1]; const t = ease(clamp((p - p0) / (p1 - p0)));
      const [a0, b0] = f0(), [a1, b1] = f1(); pos.lerpVectors(a0, a1, t); tgt.lerpVectors(b0, b1, t); return;
    }
    const f = smooth(0.42, 0.9, p);
    if (p < 0.9) { chase(f, pos, tgt); return; }
    const a = new THREE.Vector3(), b = new THREE.Vector3(); chase(1, a, b);
    const k = ease(smooth(0.9, 1.0, p)); const ang = 2.2 + k * 0.9;
    const orbit = new THREE.Vector3(gimV.x + Math.cos(ang) * 4.4, gimV.y + 2.3, gimV.z + Math.sin(ang) * 4.4);
    pos.lerpVectors(a, orbit, k); tgt.lerpVectors(b, gimV, k);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - st.last) / 1000); st.last = now; const t = (now - st.t0) / 1000;
    let runF = st.run, radiusK = st.radiusK, gimK = st.gimK, sunElev = 11;
    if (st.mode === 'story') {
      const p = st.story; runF = smooth(0.42, 0.9, p);
      radiusK = smooth(0.1, 0.2, p) * (1 - smooth(0.4, 0.48, p)); gimK = smooth(0.24, 0.34, p);
      storyCam(p, wantPos, wantTgt); sunElev = mix(13, 6, p);
    } else if (st.mode === 'shelf') {
      const a = 2.4 + t * 0.05; const g = P.gate || P.gim; wantTgt.set(g.x, g.y, g.z); wantPos.set(g.x + Math.cos(a) * 3.2, g.y + 1.9, g.z + Math.sin(a) * 3.2); gimK = 1; radiusK = 0; runF = 1;
    } else if (st.mode === 'track' || (st.mode === 'overview' && st.run > 0.001 && st.run < 0.999)) {
      st.runShown = st.run; chase(clamp(st.run), wantPos, wantTgt, 2.6, 1.25, 0.9); gimK = 1; radiusK = 0;
    } else {
      // slow overview orbit around the corridor
      const a = -0.9 + t * 0.035; wantTgt.copy(midV).setY(0); wantPos.set(midV.x + Math.cos(a) * 19, 15, midV.z + Math.sin(a) * 19 + 6); gimK = 1; radiusK = st.radiusK;
    }
    U.uRadiusK.value = radiusK; U.uGimK.value = gimK; setSun(sunElev);
    const userActive = st.explore || now - st.user < 9000;
    controls.enabled = userActive; controls.enableZoom = st.explore;
    if (g3) g3.update();
    if (userActive) { controls.update(); }
    else {
      const k = st.snap ? 1 : 1 - Math.pow(0.004, dt); st.labelSnap = st.snap; st.snap = false;
      camPos.lerp(wantPos, k); camTgt.lerp(wantTgt, k); camera.position.copy(camPos); camera.lookAt(camTgt); controls.target.copy(camTgt);
    }

    // route progress + van
    const nSeg = R.length - 1; const fv = clamp(runF); const { p: vp, dir, i } = routeAt(fv, new THREE.Vector3());
    routeDone.geometry.instanceCount = Math.max(0, Math.min(nSeg, i - 1)); routeGlow.geometry.instanceCount = routeDone.geometry.instanceCount;
    route.visible = true;
    van.position.copy(vp).setY(vp.y + 0.004); van.rotation.y = Math.atan2(-dir.z, dir.x);
    const camD = camera.position.distanceTo(vp); van.scale.setScalar(clamp(camD * 0.006, 0.012, 0.09));
    van.visible = fv > 0.0005 || st.mode !== 'story';
    vanGlow.position.copy(vp).setY(vp.y + 0.02); vanGlow.scale.setScalar(clamp(camD * 0.07, 0.4, 4) * (1 + 0.12 * Math.sin(t * 4))); vanGlow.visible = van.visible;
    hubGlow.scale.setScalar(clamp(camera.position.distanceTo(hubV) * 0.045, 0.3, 3)); gimGlow.scale.setScalar(clamp(camera.position.distanceTo(gimV) * 0.028, 0.25, 2)); gimGlow.material.opacity = 0.12 + gimK * 0.2; hubGlow.material.opacity = 0.55;

    renderer.render(scene, camera);

    // labels follow their ground points. Reads first (panel rects, tag sizes), then writes, so there is one layout.
    // A label fades out when its tag would hit a higher-priority tag, a panel laid over the map ([data-geo-block])
    // or the top/bottom edge; at the side edges the tag slides inward along its stem instead of being cut.
    st.blkN = (st.blkN || 0) + 1;
    if (!st.blk || st.blkN % 6 === 0) {
      const rr = root.getBoundingClientRect(); const blk = [];
      const scope = st.host && st.host.parentElement;
      const els = scope ? [...scope.querySelectorAll('[data-geo-block]'), attrib] : [attrib];
      for (const b of els) { const r = b.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && getComputedStyle(b).visibility !== 'hidden') blk.push([r.left - rr.left, r.top - rr.top, r.right - rr.left, r.bottom - rr.top]); }
      st.blk = blk;
    }
    const placed = [], hit = (a, b, pad) => a[0] < b[2] + pad && a[2] > b[0] - pad && a[1] < b[3] + pad && a[3] > b[1] - pad;
    const ease = st.labelSnap ? 1 : 1 - Math.pow(0.002, dt); st.labelSnap = false;
    for (const l of labelEls) {
      const { el, L, pos, ring, tag } = l;
      v.copy(pos).project(camera);
      const on = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
      const d = camera.position.distanceTo(pos);
      let o = on ? clamp(1.4 - d / 70) : 0;
      if (ring) o *= radiusK; if (L.cls === 'chip') o *= st.mode === 'story' ? smooth(0.28, 0.34, st.story) * (1 - smooth(0.6, 0.7, st.story)) : 0.9;
      const x = (v.x * 0.5 + 0.5) * st.w, y = (-v.y * 0.5 + 0.5) * st.h;
      let want = o > 0.01 ? 1 : 0, dx = l.dx;
      if (want && tag) {
        if (!l.sz) { const stem = el.querySelector('i'); l.sz = [tag.offsetWidth, tag.offsetHeight, stem ? stem.offsetHeight : 0]; }
        const [tw, th, sh] = l.sz; const centred = !sh;
        dx = Math.max(0, 8 - (x - tw / 2)) + Math.min(0, st.w - 8 - (x + tw / 2));
        const top = centred ? y - th / 2 : y - sh - th;
        const r = [x - tw / 2 + dx, top, x + tw / 2 + dx, top + th];
        if (r[1] < 6 || r[3] > st.h - 6) want = 0;
        else if (placed.some((q) => hit(r, q, 6)) || st.blk.some((q) => hit(r, q, 4))) want = 0;
        if (want) placed.push(r);
      }
      l.k += (want - l.k) * ease;
      const op = o * l.k;
      el.style.opacity = op.toFixed(3);
      if (op > 0.01) {
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        if (tag && Math.abs(dx - l.dx) > 0.5) { tag.style.marginLeft = `${dx.toFixed(1)}px`; l.dx = dx; }
      }
    }
  }

  return {
    root, init,
    get ready() { return st.ready || Promise.resolve(); },
    attach(el) { if (st.host === el) return; el.append(root); st.host = el; resize(); st.snap = true; },
    detach() { if (root.parentNode) root.parentNode.removeChild(root); st.host = null; },
    setActive(a) { st.active = !!a; if (a) st.last = performance.now(); },
    setMode(m) { if (m !== st.mode) { st.mode = m; st.snap = m === 'story'; } },
    setStory(p) { st.story = clamp(p); },
    setRunProgress(p) { st.run = clamp(p); },
    setRadius(k) { st.radiusK = clamp(k); },
    setExplore(on) { st.explore = !!on && !st.failed; if (st.explore && controls) { controls.target.copy(camTgt); } },
    snap() { st.snap = true; },
    reset() { st.run = 0; st.story = 0; st.snap = true; },
    openCubby() {}, closeCubby() {},
    setViewShift() {},
    /** Google Photorealistic 3D Tiles on (key) or off (null); resolves when the first tiles arrive */
    async setGoogle(key) {
      if (g3) { scene.remove(g3.group); g3.dispose(); g3 = null; }
      lands.forEach((m) => { m.visible = true; }); attrib.innerHTML = BASE_ATTRIB; root.classList.remove('google');
      if (!key) return;
      await init();
      if (st.failed) throw new Error('3D tiles need WebGL, which this browser has turned off');
      const g = createGoogleTiles({ key, lat: LAT0, lon: LON0, camera, renderer, onAttribution: (a) => { attrib.innerHTML = `<b>Google</b> · Map data ${a ? a.replace(/[<>]/g, '') : '©Google'} · Roads: © OpenStreetMap contributors`; } });
      g3 = g; scene.add(g.group);
      try { await g.ready; } catch (e) { if (g3 === g) { scene.remove(g.group); g.dispose(); g3 = null; } throw e; }
      if (g3 === g) { lands.forEach((m) => { m.visible = false; }); root.classList.add('google'); }
    },
    get camera() { return camera; }, get renderer() { return renderer; }, get failed() { return !!st.failed; },
  };
}

let _t = null;
export function getTerrain() { if (!_t) _t = createTerrain(); return _t; }
