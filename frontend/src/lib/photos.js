// Real food photos (Wikimedia Commons, openly licensed; credits shown in the site's Credits panel).
import { PHOTOS } from '../assets/photos/index.gen.js';
import CREDITS from '../assets/photos/photos.json';
export { PHOTOS, CREDITS };
const IM = { p_chips: 'im_chips', p_coldcoffee: 'im_coldcoffee', p_noodles: 'im_noodles', p_protein: 'im_proteinbar', p_darkchoc: 'im_chocolate', p_peanuts: 'im_peanuts', p_lassi: 'im_lassi', p_cookies: 'im_cookies', p_yogurt: 'im_yogurt', p_partykit: 'im_partykit', p_candles: 'im_candles', p_bananas: 'im_bananas' };
/** photo data URL for a restaurant cover, a menu item id (rr_102_1) or an Instamart productId; null when we have none */
export function photo(key) {
  if (!key) return null;
  return PHOTOS[key] || PHOTOS[`cover_${key}`] || PHOTOS[IM[key]] || null;
}
export const cover = (restaurantId) => PHOTOS[`cover_${restaurantId}`] || null;
const clean = (s) => String(s || '').replace(/&#160;|&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s*Work location.*$/i, '').replace(/\s+/g, ' ').trim();
/** [{key, title, author, license, page, license_url}] for the credits panel */
export function photoCredits() {
  return Object.entries(CREDITS).filter(([k]) => PHOTOS[k]).map(([key, c]) => ({ key, title: clean(c.title).replace(/^File:/, ''), author: clean(c.author) || 'Wikimedia Commons contributor', license: c.license, page: c.page, license_url: c.license_url }));
}
