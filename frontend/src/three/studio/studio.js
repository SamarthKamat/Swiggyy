// The home page's photoreal product studio: a three-tier steel tiffin (one tier per run) in a sunlit studio.
// Scroll progress p (0..1) drives hero -> exploded tiers -> ring; the pointer adds parallax and drag-to-spin.
import * as THREE from 'three';
import { studioEnvironment, contactShadowTexture, windowCookie } from './materials.js';
import { buildTiffin, explodeTiffin } from './tiffin.js';
import { buildLetters, buildLime, buildChilli, buildRing } from './props.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const CREAM = new THREE.Color('#e8e1d9'), ORANGE = new THREE.Color('#ff5714');
export const RING_TEXT = '₹15 FLAT RUN FEE  ·  WING PODS  ·  INSTAMART IN THE SAME VAN  ·  OTP DROP SHELF  ·  RUN CAPTAIN AI  ·';

// camera keyframes: [p, position, target]
const CAM = [
  [0.0, [0, 2.0, 12.8], [0, 0.78, -0.6]],
  [0.18, [0.5, 2.5, 11.8], [0, 1.15, -0.3]],
  [0.36, [2.6, 5.7, 15.6], [1.0, 2.95, 0]],
  [0.58, [2.9, 5.9, 15.9], [1.05, 3.0, 0]],
  [0.72, [-1.2, 4.0, 12.9], [-1.0, 1.9, 0]],
  [1.0, [-1.9, 4.4, 12.5], [-1.05, 2.0, 0]],
];
function camAt(p, pos, tgt) {
  let i = 0; while (i < CAM.length - 2 && p > CAM[i + 1][0]) i++;
  const [p0, a0, b0] = CAM[i], [p1, a1, b1] = CAM[i + 1]; const t = easeInOut(clamp((p - p0) / (p1 - p0)));
  pos.set(mix(a0[0], a1[0], t), mix(a0[1], a1[1], t), mix(a0[2], a1[2], t));
  tgt.set(mix(b0[0], b1[0], t), mix(b0[1], b1[1], t), mix(b0[2], b1[2], t));
}

function sweep(color) {
  // seamless studio cyclorama: floor -> quarter-circle cove -> wall
  const pts = []; const R = 4.5, zc = -6.5;
  for (let z = 16; z > zc; z -= 1) pts.push([z, 0]);
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI / 2; pts.push([zc - Math.sin(a) * R, R - Math.cos(a) * R]); }
  for (let y = R + 1; y <= 26; y += 2) pts.push([zc - R, y]);
  const pos = [], uv = [], idx = [];
  pts.forEach(([z, y], i) => { pos.push(-40, y, z, 40, y, z); uv.push(0, i / (pts.length - 1), 1, i / (pts.length - 1)); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0, envMapIntensity: 0.45 })); m.receiveShadow = true; return m;
}

export function createStudio({ canvas, onFrame = () => {}, onTier = () => {}, lowPower = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(lowPower ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene(); scene.background = CREAM.clone();
  scene.environment = studioEnvironment(renderer); scene.environmentIntensity = 0.85; scene.environmentRotation.set(0, -0.6, 0);
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 200);

  const backdrop = sweep(CREAM.clone()); scene.add(backdrop);
  const key = new THREE.SpotLight(0xfff0dc, 1250, 0, 0.62, 0.45, 2);
  key.position.set(-8, 9.5, 9.5); key.target.position.set(1.2, 1.4, -5.5); key.castShadow = true; key.map = windowCookie();
  key.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025; key.shadow.camera.near = 4; key.shadow.camera.far = 40;
  scene.add(key, key.target);
  const rim = new THREE.SpotLight(0xe6eeff, 160, 0, 0.6, 0.9, 2); rim.position.set(7, 7, -5); scene.add(rim, rim.target);
  const bounce = new THREE.HemisphereLight(0xfff6ee, 0xd9c8b8, 0.35); scene.add(bounce);

  const letters = buildLetters('CAMPUSRUN', 1.0, 0.4, 6, 2.6); letters.position.set(0, 0, -3.9); scene.add(letters);
  const tiffin = buildTiffin(); scene.add(tiffin);
  const spin = new THREE.Group(); scene.add(spin); spin.add(tiffin);
  const csTex = contactShadowTexture();
  const shadowDisc = (s, o) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: csTex, transparent: true, depthWrite: false, opacity: o })); m.rotation.x = -Math.PI / 2; m.position.y = 0.003; return m; };
  const cs = shadowDisc(3.0, 0.75); scene.add(cs);

  // garnish props: resting on the floor in the hero, orbiting in the ring section
  const props = [
    { o: buildLime(), rest: [-1.55, 0.18, 0.75], r: 3.2, h: 1.0, ph: 0.2 },
    { o: buildLime(true), rest: [1.3, 0.19, 1.05], r: 3.5, h: 2.6, ph: 2.1, tilt: 0.42 },
    { o: buildLime(), rest: [1.95, 0.18, -0.45], r: 3.0, h: 3.4, ph: 3.9 },
    { o: buildChilli(0.62, 0.55), rest: [-0.9, 0.045, 1.45], r: 3.4, h: 2.0, ph: 1.2, rot: 0.6 },
    { o: buildChilli(0.56, -0.4), rest: [0.55, 0.045, 1.6], r: 3.1, h: 0.6, ph: 4.8, rot: -0.9 },
    { o: buildLime(true), rest: [-2.15, 0.19, -0.6], r: 3.6, h: 3.0, ph: 5.6, tilt: 0.3 },
  ];
  props.forEach((p) => {
    if (p.tilt) p.o.rotation.x = p.tilt;
    p.o.userData.rot0 = p.o.rotation.clone(); p.o.position.set(...p.rest); if (p.rot) p.o.rotation.y = p.rot;
    p.shadow = shadowDisc(0.75, 0.55); p.shadow.position.set(p.rest[0], 0.003, p.rest[2]); scene.add(p.o, p.shadow);
  });
  const ring = buildRing(RING_TEXT); ring.position.y = 1.55; ring.rotation.set(0.34, 0, 0.1); ring.visible = false; scene.add(ring);
  const ringSpin = new THREE.Group(); ring.add(ringSpin);

  // ---- state ----
  const st = { p: 0, target: 0, active: true, w: 1, h: 1, px: 0, py: 0, spx: 0, spy: 0, drag: null, vel: 0, spinY: -0.35, hover: -1, t0: performance.now(), last: performance.now(), immediate: false };
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), v = new THREE.Vector3();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const tiers = tiffin.userData.tiers;

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect(); st.w = Math.max(1, r.width); st.h = Math.max(1, r.height);
    renderer.setSize(st.w, st.h, false); camera.aspect = st.w / st.h;
    camera.fov = st.w / st.h < 1 ? 40 : 28;
    // portrait: lift the scene so the copy at the bottom has clear floor under it
    // short landscape screens (laptops at 720-860 px) also lift the hero frame a little so the letters clear the copy
    st.lift0 = st.w / st.h < 1 ? 0 : clamp((880 - st.h) / 880 * 0.26, 0, 0.05);
    st.liftSet = -1;
    if (st.w / st.h < 1) camera.setViewOffset(st.w, st.h, 0, st.h * 0.13, st.w, st.h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    // the giant CAMPUSRUN letters need a landscape frame to read around the tiffin; portrait phones drop them
    st.portrait = st.w / st.h < 0.85;
    letters.scale.setScalar(st.w / st.h < 1 ? 0.4 : Math.min(0.9, (st.w / st.h) / 1.82));
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas.parentElement); resize();

  // label anchors sit on the camera-facing right rim of each tier, so leader lines don't swing as the tiffin spins
  const camRight = new THREE.Vector3();
  function anchorOf(tr) {
    tr.getWorldPosition(v); camRight.setFromMatrixColumn(camera.matrixWorld, 0); v.addScaledVector(camRight, 0.98); v.y += 0.14; v.project(camera);
    return { x: (v.x * 0.5 + 0.5) * st.w, y: (-v.y * 0.5 + 0.5) * st.h, vis: v.z < 1 };
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - st.last) / 1000); st.last = now; const t = (now - st.t0) / 1000;
    st.p = st.immediate ? st.target : mix(st.p, st.target, 1 - Math.pow(0.0009, dt));
    if (Math.abs(st.p - st.target) < 1e-4) st.p = st.target;
    const p = st.p;
    st.spx = mix(st.spx, st.px, 1 - Math.pow(0.02, dt)); st.spy = mix(st.spy, st.py, 1 - Math.pow(0.02, dt));
    camAt(p, pos, tgt);
    if (st.portrait) {
      // tall screens: pull back while the tiers are apart (they must fit between the heading and the run cards)
      // and for the ring, and drop the stack below the heading
      const ex = smooth(0.18, 0.4, p) * (1 - smooth(0.6, 0.7, p)), rg = smooth(0.66, 0.8, p);
      pos.sub(tgt).multiplyScalar(1 + 0.3 * ex + 0.42 * rg).add(tgt);
      const lift = 1.05 * ex - 0.35 * rg; pos.y += lift; tgt.y += lift;
    }
    pos.x += st.spx * 0.55; pos.y += -st.spy * 0.3;
    camera.position.copy(pos); camera.lookAt(tgt);
    if (st.lift0 > 0) {
      // the hero lift eases out before the tiers open, so the open stack keeps its headroom under the nav
      const lift = Math.round(st.h * st.lift0 * (1 - smooth(0.08, 0.22, p)));
      if (lift !== st.liftSet) { st.liftSet = lift; if (lift > 0) camera.setViewOffset(st.w, st.h, 0, lift, st.w, st.h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); }
    }

    // explode in, then close again before the ring
    const e = smooth(0.2, 0.42, p) * (1 - smooth(0.6, 0.7, p));
    explodeTiffin(tiffin, easeInOut(e));
    const ringK = smooth(0.66, 0.8, p);
    tiffin.position.y = mix(0, 0.55, ringK) + Math.sin(t * 1.3) * 0.03 * ringK;
    if (!st.drag) { st.spinY += st.vel * dt; st.vel *= Math.pow(0.08, dt); st.spinY += dt * (0.05 + 0.25 * ringK); }
    spin.rotation.y = st.spinY;
    cs.material.opacity = 0.75 * (1 - ringK * 0.55); cs.scale.setScalar(1 + ringK * 0.4);

    // letters sink into the floor as the tiers separate
    const sink = smooth(0.14, 0.32, p);
    letters.userData.letters.forEach((m, i) => { m.position.y = -sink * (2.2 + 0.18 * Math.sin(i * 1.7)) ; m.rotation.x = -sink * 0.25; });
    letters.visible = sink < 0.999 && !st.portrait;

    // background: cream studio -> Swiggy orange for the ring
    scene.background.copy(CREAM).lerp(ORANGE, ringK); backdrop.material.color.copy(scene.background);
    bounce.groundColor.setHSL(0.07, 0.3 + ringK * 0.5, 0.75 - ringK * 0.15);

    // props: resting -> orbiting the floating tiffin
    props.forEach((pr, i) => {
      const a = pr.ph + t * (0.32 + i * 0.03);
      const ox = Math.cos(a) * pr.r, oz = Math.sin(a) * pr.r * 0.62, oy = pr.h * 0.62 + Math.sin(t * 0.9 + i) * 0.15;
      pr.o.position.set(mix(pr.rest[0], ox, ringK), mix(pr.rest[1], oy, ringK), mix(pr.rest[2], oz, ringK));
      pr.o.rotation.set(pr.o.userData.rot0.x + ringK * t * 0.6, (pr.rot || 0) + ringK * t * 0.8, pr.o.userData.rot0.z);
      pr.shadow.material.opacity = 0.55 * (1 - ringK);
      pr.o.visible = p < 0.2 || ringK > 0.02;
      pr.shadow.visible = pr.o.visible && ringK < 0.98;
    });
    ring.visible = ringK > 0.01; ring.scale.setScalar(mix(0.6, 1, easeInOut(ringK))); ring.material.opacity = ringK; ring.userData.back.material.opacity = 0.2 * ringK; ring.material.map.offset.x = (t * 0.035) % 1; ring.material.emissiveMap.offset.x = ring.material.map.offset.x;

    renderer.render(scene, camera);

    const labels = e > 0.02 ? tiers.map(anchorOf) : null;
    onFrame({ p, explode: e, ring: ringK, labels, hover: st.hover, w: st.w, h: st.h });
  }
  let raf = 0;
  const loop = (now) => { raf = requestAnimationFrame(loop); if (st.active) frame(now); };
  raf = requestAnimationFrame(loop);

  // ---- interaction ----
  function hit(ev) {
    const r = canvas.getBoundingClientRect(); ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); const hits = ray.intersectObjects(tiers, true);
    if (!hits.length) return -1;
    let o = hits[0].object; while (o && !/^tier\d$/.test(o.name)) o = o.parent;
    return o ? Number(o.name.slice(4)) : -1;
  }
  const onMove = (ev) => {
    const r = canvas.getBoundingClientRect();
    st.px = ((ev.clientX - r.left) / r.width - 0.5) * 2; st.py = ((ev.clientY - r.top) / r.height - 0.5) * 2;
    if (st.drag) { const dx = ev.clientX - st.drag.x; st.drag.x = ev.clientX; st.spinY += dx * 0.008; st.vel = dx * 0.5; }
    else { st.hover = hit(ev); canvas.style.cursor = st.hover >= 0 ? 'pointer' : 'grab'; }
  };
  const onDown = (ev) => { st.drag = { x: ev.clientX, x0: ev.clientX, t: performance.now() }; canvas.setPointerCapture?.(ev.pointerId); canvas.style.cursor = 'grabbing'; };
  const onUp = (ev) => {
    if (st.drag && Math.abs(ev.clientX - st.drag.x0) < 4 && performance.now() - st.drag.t < 350) { const i = hit(ev); if (i >= 0) onTier(i); }
    st.drag = null; canvas.style.cursor = 'grab';
  };
  canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerdown', onDown); window.addEventListener('pointerup', onUp);
  canvas.style.cursor = 'grab'; canvas.style.touchAction = 'pan-y';

  return {
    renderer, scene, camera,
    setProgress(p, immediate = false) { st.target = clamp(p); st.immediate = immediate; },
    setActive(a) { st.active = !!a; if (a) st.last = performance.now(); },
    setPointer(x, y) { st.px = x; st.py = y; },
    get progress() { return st.p; },
    renderOnce() { frame(performance.now()); },
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('pointerup', onUp); renderer.dispose(); },
  };
}
