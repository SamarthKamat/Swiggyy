import { createStudio } from '../../src/three/studio/studio.js';
const host = document.getElementById('host'); const canvas = document.createElement('canvas'); host.append(canvas);
canvas.style.cssText = 'width:100%;height:100%;display:block';
window.frames_ = 0;
window.studio = createStudio({ canvas, onFrame: (s) => { window.frames_++; window.lastState = s; } });
