// Facade between the app flows and the 3D world, so flows never depend on three.js being loaded (or on Node in tests).
let impl = null;
const call = (name, ...a) => (impl && impl[name] ? impl[name](...a) : undefined);
export const worldAPI = {
  attach(w) { impl = w; },
  get impl() { return impl; },
  setMode: (m) => call('setMode', m),
  setRunProgress: (p) => call('setRunProgress', p),
  setStory: (p) => call('setStory', p),
  openCubby: () => call('openCubby'),
  closeCubby: () => call('closeCubby'),
  reset: () => call('reset'),
};
