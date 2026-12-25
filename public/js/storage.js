// Persistent save & settings manager using localStorage

const SAVE_KEY = 'threads_of_us_save_v1';

const DEFAULT_SAVE = {
  playerName: '',
  selectedCharacter: 'Naman',
  selectedOutfit: {
    Naman: 'classic',
    Shizuka: 'classic', Punith:'classic', Gnan:'classic', Reyanshi:'classic', Thanshi:'classic'
  },
  unlockedOutfits: ['classic'],
  unlockedLevel: 1,
  completedLevels: {}, // { [levelId]: { coins, stars, maxStars, time, completedAt } }
  totalCoins: 0,
  totalStars: 0,
  totalChests: 0,
  coopLevels: 0,
  coopRevives: 0,
  coopGuardians: 0,
  lastPlayedLevel: 1,
  settings: {
    masterVolume: 0.75,
    musicVolume: 0.45,
    sfxVolume: 0.85,
    muted: false,
    graphicsQuality: 'high', // 'low' | 'medium' | 'high'
    showControlsOnDesktop: false,
    cameraShake: true
  }
};

export const OUTFITS = [
  { id: 'classic', name: 'Classic Explorer', cost: 0, color: '#58b4ff', accent: '#ffe184', desc: 'Original friendship attire.' },
  { id: 'golden', name: 'Golden Thread Set', cost: 40, color: '#ffd34f', accent: '#fff4c2', desc: 'Golden explorer clothes + floating halo accessory.' },
  { id: 'emerald', name: 'Forest Spirit Set', cost: 80, color: '#45d490', accent: '#b7ffe0', desc: 'Forest-green adventurer clothes + enchanted scarf.' },
  { id: 'crystal', name: 'Frost Crystal Set', cost: 130, color: '#7be8ff', accent: '#e0faff', desc: 'Ice-blue crystal clothes + orbiting frost ring.' },
  { id: 'royal', name: 'Royal Champion Set', cost: 200, color: '#c48bff', accent: '#ffd34f', desc: 'Royal purple-and-gold clothes + a wearable crown.' }
];

function cloneDefault() {
  return JSON.parse(JSON.stringify(DEFAULT_SAVE));
}

function mergeSave(parsed) {
  const base = cloneDefault();
  if (!parsed || typeof parsed !== 'object') return base;
  return {
    ...base,
    ...parsed,
    selectedCharacter: ['Naman','Nobita','Shizuka','Punith','Gnan','Reyanshi','Thanshi'].includes(parsed.selectedCharacter) ? (parsed.selectedCharacter === 'Nobita' ? 'Naman' : parsed.selectedCharacter) : base.selectedCharacter,
    selectedOutfit: { ...base.selectedOutfit, ...(parsed.selectedOutfit || {}), Naman: parsed.selectedOutfit?.Naman || parsed.selectedOutfit?.Nobita || base.selectedOutfit.Naman },
    unlockedOutfits: Array.isArray(parsed.unlockedOutfits) && parsed.unlockedOutfits.length
      ? Array.from(new Set(['classic', ...parsed.unlockedOutfits]))
      : ['classic'],
    completedLevels: parsed.completedLevels && typeof parsed.completedLevels === 'object'
      ? parsed.completedLevels
      : {},
    coopLevels: Math.max(0, Number(parsed.coopLevels) || 0),
    coopRevives: Math.max(0, Number(parsed.coopRevives) || 0),
    coopGuardians: Math.max(0, Number(parsed.coopGuardians) || 0),
    settings: { ...base.settings, ...(parsed.settings || {}) }
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return cloneDefault();
    return mergeSave(JSON.parse(raw));
  } catch {
    return cloneDefault();
  }
}

export function persistSave(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors gracefully
  }
  return save;
}

export function recordLevelComplete(save, levelId, { coins, stars, maxStars, chests, time }) {
  const prev = save.completedLevels[levelId];
  const prevStars = prev ? (prev.stars || 0) : 0;
  const bestStars = Math.max(prevStars, stars);
  const starGain = bestStars - prevStars;

  save.completedLevels[levelId] = {
    coins: Math.max(prev?.coins || 0, coins),
    stars: bestStars,
    maxStars: maxStars || 3,
    time: prev?.time ? Math.min(prev.time, time) : time,
    completedAt: Date.now()
  };

  save.totalCoins += Math.max(0, coins);
  save.totalStars += Math.max(0, starGain);
  save.totalChests += Math.max(0, chests || 0);
  if (levelId >= save.unlockedLevel && levelId < 50) {
    save.unlockedLevel = levelId + 1;
  }
  save.lastPlayedLevel = Math.min(50, levelId + 1);
  return persistSave(save);
}

export function unlockOutfit(save, outfitId) {
  const outfit = OUTFITS.find(o => o.id === outfitId);
  if (!outfit) return { ok: false, reason: 'Outfit not found' };
  if (save.unlockedOutfits.includes(outfitId)) return { ok: true, already: true };
  if (save.totalCoins < outfit.cost) return { ok: false, reason: 'Not enough coins' };
  save.totalCoins -= outfit.cost;
  save.unlockedOutfits.push(outfitId);
  persistSave(save);
  return { ok: true };
}
