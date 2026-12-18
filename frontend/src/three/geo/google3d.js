// Google Photorealistic 3D Tiles (Map Tiles API) inside the km-unit terrain scene. Needs the user's own key;
// tiles stream from tile.googleapis.com in the visitor's browser. Attribution is collected from the tiles.
import * as THREE from 'three';
import { TilesRenderer } from '3d-tiles-renderer';
import { GoogleCloudAuthPlugin, ReorientationPlugin, TileCompressionPlugin, GLTFExtensionsPlugin } from '3d-tiles-renderer/plugins';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

const DEG = Math.PI / 180;
/** geoid undulation near Goa (EGM2008 ≈ −90 m): lifts ellipsoid heights to sea level so tiles meet our y = 0 */
const GEOID_KM = 0.09;

export function createGoogleTiles({ key, lat, lon, camera, renderer, onAttribution = () => {} }) {
  const tiles = new TilesRenderer();
  tiles.registerPlugin(new GoogleCloudAuthPlugin({ apiToken: key, autoRefreshToken: true }));
  const draco = new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: draco }));
  tiles.registerPlugin(new TileCompressionPlugin());
  tiles.registerPlugin(new ReorientationPlugin({ lat: lat * DEG, lon: lon * DEG, height: 0 }));
  tiles.errorTarget = 14;
  // reoriented frame: +Y up, +Z north, +X west. Ours: x east, z south, kilometres.
  const wrap = new THREE.Group(); wrap.rotation.y = Math.PI; wrap.scale.setScalar(0.001); wrap.position.y = GEOID_KM; wrap.add(tiles.group);
  tiles.setCamera(camera); tiles.setResolutionFromRenderer(camera, renderer);
  let firstModel = null, failed = null;
  const ready = new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('no tiles after 25 s (check the key and that Map Tiles API is enabled)')), 25000);
    firstModel = () => { clearTimeout(to); res(); };
    failed = (e) => { clearTimeout(to); rej(e); };
  });
  tiles.addEventListener('load-model', ({ scene }) => {
    scene.traverse((o) => { if (o.material) { o.material.toneMapped = false; o.material.fog = true; } });
    if (firstModel) { firstModel(); firstModel = null; }
  });
  tiles.addEventListener('load-error', (e) => { const err = (e && e.error) || new Error('tile load failed'); if (failed && firstModel) failed(err); });
  let lastAttr = '';
  return {
    group: wrap, ready, tiles,
    update() {
      camera.updateMatrixWorld(); tiles.setResolutionFromRenderer(camera, renderer); tiles.update();
      const a = (tiles.getAttributions ? tiles.getAttributions() : []).map((x) => x.value).filter(Boolean).join(' · ');
      if (a !== lastAttr) { lastAttr = a; onAttribution(a); }
    },
    dispose() { tiles.dispose(); draco.dispose(); },
  };
}
