// WebGL capability check, done once. Some college and office laptops ship with WebGL blocked (old GPU drivers,
// remote desktops, locked-down browsers); the 3D scenes then fall back to still renders instead of breaking the page.
// Add "nogl" to the URL (#/app?nogl) to preview the fallback on any machine.
let ok = null;
export function glOK() {
  if (ok !== null) return ok;
  if (typeof document === 'undefined') return (ok = false);
  if (/[?&#]nogl\b/.test(location.search + location.hash)) return (ok = false);
  try {
    const c = document.createElement('canvas');
    const g = c.getContext('webgl2') || c.getContext('webgl');
    ok = !!g;
    const lose = g && g.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
  } catch (e) { ok = false; }
  return ok;
}
/** mark WebGL as unusable after a renderer failed to start, so later scenes skip straight to their fallback */
export function glFailed() { ok = false; }
