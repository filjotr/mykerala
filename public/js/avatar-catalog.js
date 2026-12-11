/**
 * Kerala Ulsavam Avatar & Costume Catalog
 * Shared by the modular 3D avatar builder (avatar.js) and In-Game Wardrobe UI (wardrobe.js).
 */

export const DEFAULT_AVATAR_CONFIG = {
  outfit: 'kasavu_mundu',
  colors: {
    top: '#d97706',
    base: '#fdf6e9',
    border: '#eab308'
  },
  skin: '#c6865c',
  hair: 'short',
  hairColor: '#1a120e',
  accessories: []
};

export const OUTFIT_CATALOG = [
  // Men's Outfits
  {
    id: 'kasavu_mundu',
    group: 'men',
    icon: '🥋',
    nameEn: 'Kasavu Mundu + Shirt',
    nameMl: 'കസവ് മുണ്ടും ഷർട്ടും',
    defaults: { top: '#d97706', base: '#fdf6e9', border: '#eab308' }
  },
  {
    id: 'veshti_angavastram',
    group: 'men',
    icon: '🧣',
    nameEn: 'Veshti + Angavastram',
    nameMl: 'വേഷ്ടിയും അംഗവസ്ത്രവും',
    defaults: { top: '#fdf6e9', base: '#fdf6e9', border: '#eab308' }
  },
  {
    id: 'pattu_mundu',
    group: 'men',
    icon: '✨',
    nameEn: 'Pattu Mundu',
    nameMl: 'പട്ടു മുണ്ട്',
    defaults: { top: '#991b1b', base: '#7f1d1d', border: '#fbbf24' }
  },
  {
    id: 'lungi_tee',
    group: 'men',
    icon: '🌴',
    nameEn: 'Lungi + Tee',
    nameMl: 'ലുങ്കിയും ടീഷർട്ടും',
    defaults: { top: '#1d4ed8', base: '#0f766e', border: '#f8fafc' }
  },
  {
    id: 'kathakali',
    group: 'men',
    icon: '🎭',
    nameEn: 'Kathakali Inspired',
    nameMl: 'കഥകളി വേഷം',
    defaults: { top: '#b91c1c', base: '#fdf6e9', border: '#facc15' }
  },
  {
    id: 'theyyam',
    group: 'men',
    icon: '👺',
    nameEn: 'Theyyam Inspired',
    nameMl: 'തെയ്യം വേഷം',
    defaults: { top: '#dc2626', base: '#991b1b', border: '#fbbf24' }
  },
  {
    id: 'casual_men',
    group: 'men',
    icon: '👕',
    nameEn: 'Casual Tee + Trousers',
    nameMl: 'കാഷ്വൽ വേഷം',
    defaults: { top: '#0284c7', base: '#1e293b', border: '#38bdf8' }
  },

  // Women's Outfits
  {
    id: 'set_saree',
    group: 'women',
    icon: '👘',
    nameEn: 'Kerala Set Saree',
    nameMl: 'കേരള സെറ്റ് സാരി',
    defaults: { top: '#b91c1c', base: '#fdf6e9', border: '#eab308' }
  },
  {
    id: 'pattu_pavada',
    group: 'women',
    icon: '🌸',
    nameEn: 'Pattu Pavada (Half-Saree)',
    nameMl: 'പട്ടുപാവാട',
    defaults: { top: '#15803d', base: '#be185d', border: '#fbbf24' }
  },
  {
    id: 'silk_saree',
    group: 'women',
    icon: '💎',
    nameEn: 'Silk Saree + Zari',
    nameMl: 'പട്ടുസാരിയും കസവും',
    defaults: { top: '#6d28d9', base: '#9333ea', border: '#fde047' }
  },
  {
    id: 'churidar',
    group: 'women',
    icon: '✨',
    nameEn: 'Churidar Festive',
    nameMl: 'ഉത്സവ ചുരിദാർ',
    defaults: { top: '#0f766e', base: '#14b8a6', border: '#fbbf24' }
  },
  {
    id: 'mohiniyattam',
    group: 'women',
    icon: '🪷',
    nameEn: 'Mohiniyattam Costume',
    nameMl: 'മോഹിനിയാട്ടം വേഷം',
    defaults: { top: '#fdf6e9', base: '#fdf6e9', border: '#eab308' }
  },
  {
    id: 'thiruvathira',
    group: 'women',
    icon: '💃',
    nameEn: 'Thiruvathira Attire',
    nameMl: 'തിരുവാതിര വേഷം',
    defaults: { top: '#fdf6e9', base: '#fdf6e9', border: '#d97706' }
  },
  {
    id: 'casual_women',
    group: 'women',
    icon: '👚',
    nameEn: 'Casual Wear',
    nameMl: 'കാഷ്വൽ വേഷം',
    defaults: { top: '#e11d48', base: '#334155', border: '#f43f5e' }
  }
];

export const TOP_COLORS = [
  { hex: '#d97706', label: 'Marigold' },
  { hex: '#b91c1c', label: 'Crimson' },
  { hex: '#0f766e', label: 'Peacock' },
  { hex: '#6d28d9', label: 'Royal' },
  { hex: '#15803d', label: 'Emerald' },
  { hex: '#be185d', label: 'Lotus' },
  { hex: '#1d4ed8', label: 'Neelam' },
  { hex: '#fdf6e9', label: 'Kasavu White' }
];

export const BORDER_COLORS = [
  { hex: '#eab308', label: 'Gold · സ്വർണ്ണം' },
  { hex: '#cbd5e1', label: 'Silver · വെള്ളി' },
  { hex: '#991b1b', label: 'Maroon · മെറൂൺ' },
  { hex: '#15803d', label: 'Green · പച്ച' },
  { hex: '#0f766e', label: 'Teal · നീലപ്പച്ച' },
  { hex: '#7c3aed', label: 'Purple · വയലറ്റ്' }
];

export const BASE_COLORS = [
  { hex: '#fdf6e9', label: 'Cream · ക്രീം' },
  { hex: '#7f1d1d', label: 'Silk Red · ചുവപ്പ്' },
  { hex: '#0f766e', label: 'Teal · ടീൽ' },
  { hex: '#9333ea', label: 'Violet · വയലറ്റ്' },
  { hex: '#be185d', label: 'Magenta · മജന്ത' },
  { hex: '#1e293b', label: 'Slate · കറുപ്പ്' }
];

export const SKIN_TONES = [
  { hex: '#fde2c8', label: 'Porcelain' },
  { hex: '#f3c6a5', label: 'Fair' },
  { hex: '#e0a984', label: 'Wheatish' },
  { hex: '#c6865c', label: 'Medium' },
  { hex: '#a96c45', label: 'Golden Tan' },
  { hex: '#8d5524', label: 'Deep Tan' },
  { hex: '#6d3f1d', label: 'Rich Brown' },
  { hex: '#4b2b15', label: 'Deep Espresso' }
];

export const HAIR_STYLES = [
  { id: 'short', icon: '💇', nameEn: 'Short', nameMl: 'ഷോർട്ട്' },
  { id: 'long', icon: '👱', nameEn: 'Long', nameMl: 'ലോംഗ്' },
  { id: 'braid', icon: '🪢', nameEn: 'Braid (+Mulla)', nameMl: 'പിന്നിയ മുടി' },
  { id: 'kudumi', icon: '🧘', nameEn: 'Kudumi', nameMl: 'കുടുമി' },
  { id: 'bun', icon: '🌺', nameEn: 'Bun', nameMl: 'കൊണ്ട' },
  { id: 'cap', icon: '🧢', nameEn: 'Cap', nameMl: 'തൊപ്പി' }
];

export const HAIR_COLORS = [
  { hex: '#1a120e', label: 'Black · കറുപ്പ്' },
  { hex: '#4a2e1d', label: 'Brown · തവിട്ട്' },
  { hex: '#9ca3af', label: 'Grey · നരച്ചത്' }
];

export const ACCESSORIES_CATALOG = [
  { id: 'thilakam', icon: '🔴', nameEn: 'Thilakam / Chandanam', nameMl: 'തിലകം / ചന്ദനം' },
  { id: 'mulla_poo', icon: '🌼', nameEn: 'Mulla Poo Garland', nameMl: 'മുല്ലപ്പൂ' },
  { id: 'jimikki', icon: '🔔', nameEn: 'Jimikki Kammal', nameMl: 'ജിമിക്കി കമ്മൽ' },
  { id: 'mango_mala', icon: '📿', nameEn: 'Mango Mala Necklace', nameMl: 'മാങ്ങാ മാല' },
  { id: 'vala', icon: '⭕', nameEn: 'Gold Bangles (Vala)', nameMl: 'സ്വർണ്ണ വള' },
  { id: 'oddiyanam', icon: '✨', nameEn: 'Oddiyanam Belt', nameMl: 'ഒഡ്യാണം' },
  { id: 'nettipattam_crown', icon: '👑', nameEn: 'Nettipattam Crown', nameMl: 'നെറ്റിപ്പട്ടം കിരീടം' },
  { id: 'thorthu', icon: '🧣', nameEn: 'Shoulder Thorthu', nameMl: 'തോർത്ത്' },
  { id: 'sunglasses', icon: '🕶️', nameEn: 'Sunglasses', nameMl: 'സൺഗ്ലാസ്' },
  { id: 'garland', icon: '💐', nameEn: 'Festival Garland', nameMl: 'പൂമാല' }
];

export const EMOTES_CATALOG = [
  { id: 'namaste', key: '1', icon: '🙏', nameEn: 'Namaste', nameMl: 'നമസ്തേ' },
  { id: 'wave', key: '2', icon: '👋', nameEn: 'Wave', nameMl: 'കൈ വീശുക' },
  { id: 'chenda', key: '3', icon: '🥁', nameEn: 'Chenda Drum', nameMl: 'ചെണ്ട കൊട്ട്' },
  { id: 'thiruvathira', key: '4', icon: '💃', nameEn: 'Thiruvathira', nameMl: 'തിരുവാതിര' },
  { id: 'kathakali', key: '5', icon: '🎭', nameEn: 'Kathakali Mudra', nameMl: 'കഥകളി മുദ്ര' },
  { id: 'thumbsup', key: '6', icon: '👍', nameEn: 'Thumbs-Up', nameMl: 'തമ്പ്സ് അപ്പ്' }
];

export function cloneAvatarConfig(cfg = DEFAULT_AVATAR_CONFIG) {
  const src = cfg || DEFAULT_AVATAR_CONFIG;
  return {
    outfit: src.outfit || DEFAULT_AVATAR_CONFIG.outfit,
    colors: {
      top: src.colors?.top || DEFAULT_AVATAR_CONFIG.colors.top,
      base: src.colors?.base || DEFAULT_AVATAR_CONFIG.colors.base,
      border: src.colors?.border || DEFAULT_AVATAR_CONFIG.colors.border
    },
    skin: src.skin || DEFAULT_AVATAR_CONFIG.skin,
    hair: src.hair || DEFAULT_AVATAR_CONFIG.hair,
    hairColor: src.hairColor || DEFAULT_AVATAR_CONFIG.hairColor,
    accessories: Array.isArray(src.accessories) ? [...src.accessories] : []
  };
}

export function randomAvatarConfig() {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const outfit = pick(OUTFIT_CATALOG);
  const accCount = 1 + Math.floor(Math.random() * 3);
  const pickedAcc = [];
  for (let i = 0; i < accCount; i++) {
    const a = pick(ACCESSORIES_CATALOG).id;
    if (!pickedAcc.includes(a)) pickedAcc.push(a);
  }
  return {
    outfit: outfit.id,
    colors: {
      top: pick(TOP_COLORS).hex,
      base: outfit.defaults.base,
      border: pick(BORDER_COLORS).hex
    },
    skin: pick(SKIN_TONES).hex,
    hair: pick(HAIR_STYLES).id,
    accessories: pickedAcc
  };
}
