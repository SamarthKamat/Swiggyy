import { getTerrain } from '../../src/three/geo/terrain.js';
const t = getTerrain(); window.terrain = t;
t.init().then(() => { window.ready_ = true; });
t.attach(document.getElementById('host')); t.setActive(true); t.setMode('story'); t.setStory(0);
