// Google Maps integration. Without a key: the embedded Google Maps directions view and "Open in Google Maps".
// With your own Maps Platform key (kept only in this browser's localStorage, never in the code): Google
// Photorealistic 3D Tiles in the 3D map and the official Maps Embed API.
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { GEO } from '../../three/geo/terrain.js';
import { Icon } from '../common.jsx';

const LS = 'campusrun.gmapsKey';
export function googleKey() {
  try { return (window.CAMPUSRUN_CONFIG && window.CAMPUSRUN_CONFIG.googleMapsKey) || localStorage.getItem(LS) || ''; } catch { return ''; }
}
export function setGoogleKey(k) { try { if (k) localStorage.setItem(LS, k.trim()); else localStorage.removeItem(LS); } catch { /* private mode */ } }
const ll = (p) => `${p.lat},${p.lng}`;
export const gmapsDirUrl = () => `https://www.google.com/maps/dir/?api=1&origin=${ll(GEO.places.hub)}&destination=${ll(GEO.places.gim)}&travelmode=driving`;
export function gmapsEmbedUrl() {
  const k = googleKey(); const o = ll(GEO.places.hub), d = ll(GEO.places.gim);
  return k ? `https://www.google.com/maps/embed/v1/directions?key=${encodeURIComponent(k)}&origin=${o}&destination=${d}&mode=driving&maptype=satellite`
    : `https://www.google.com/maps?saddr=${o}&daddr=${d}&dirflg=d&t=k&output=embed`;
}

export function GoogleKeyDialog({ onClose }) {
  const [v, setV] = useState(googleKey());
  return (
    <div class="dlg-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(false); }}>
      <div class="dlg" role="dialog" aria-modal="true" aria-label="Google Maps API key">
        <button class="dlg-x" onClick={() => onClose(false)} aria-label="Close"><Icon name="x" size={18} /></button>
        <div class="kicker">Google Photorealistic 3D Tiles</div>
        <h3>Use your own Google Maps key</h3>
        <p>Photorealistic 3D Tiles need a Google Maps Platform key with the <b>Map Tiles API</b> enabled (add the <b>Maps Embed API</b> for the official embed). The key stays in this browser only: it is never added to the site's code or sent anywhere except Google.</p>
        <input class="dlg-in" type="password" placeholder="AIza…" value={v} onInput={(e) => setV(e.currentTarget.value)} spellcheck={false} autocomplete="off" />
        <div class="dlg-row">
          <button class="btn btn-ink" onClick={() => { setGoogleKey(v); onClose(!!v.trim()); }} disabled={!v.trim()}>Save and load 3D tiles</button>
          {googleKey() && <button class="btn btn-ghost" onClick={() => { setGoogleKey(''); setV(''); }}>Forget key</button>}
        </div>
        <small>Tip: restrict the key to your domain or localhost in Google Cloud Console. Usage is billed to your Google Cloud project under Google's terms.</small>
      </div>
    </div>
  );
}
