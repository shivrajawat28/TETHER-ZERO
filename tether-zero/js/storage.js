/**
 * LocalStorage persistence layer with defensive parsing and fallback memory store.
 */

const STORAGE_KEY = 'tether_zero_save_v1';

const DEFAULT_SAVE = {
  version: 1,
  bestScore: 0,
  dailyBestScore: 0,
  dailyBestDate: '',
  selectedSkin: 'vanguard',
  unlockedSkins: ['vanguard'],
  unlockedAchievements: {},
  soundEnabled: true,
  stats: {
    totalRuns: 0,
    bestTime: 0,
    bestCombo: 1,
    totalEnergy: 0,
    totalPerfectReleases: 0,
    totalNearMisses: 0,
    dailyRuns: 0,
  },
};

let memoryFallback = structuredClone(DEFAULT_SAVE);

function mergeSave(raw) {
  const base = structuredClone(DEFAULT_SAVE);
  if (!raw || typeof raw !== 'object') return base;

  base.bestScore = Number.isFinite(raw.bestScore) ? Math.max(0, Math.floor(raw.bestScore)) : 0;
  base.dailyBestScore = Number.isFinite(raw.dailyBestScore)
    ? Math.max(0, Math.floor(raw.dailyBestScore))
    : 0;
  base.dailyBestDate = typeof raw.dailyBestDate === 'string' ? raw.dailyBestDate : '';
  base.selectedSkin = typeof raw.selectedSkin === 'string' ? raw.selectedSkin : 'vanguard';
  base.soundEnabled = typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : true;

  if (Array.isArray(raw.unlockedSkins)) {
    const set = new Set(['vanguard', ...raw.unlockedSkins.filter((s) => typeof s === 'string')]);
    base.unlockedSkins = Array.from(set);
  }
  if (!base.unlockedSkins.includes(base.selectedSkin)) {
    base.selectedSkin = 'vanguard';
  }

  if (raw.unlockedAchievements && typeof raw.unlockedAchievements === 'object') {
    for (const [k, v] of Object.entries(raw.unlockedAchievements)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        base.unlockedAchievements[k] = v;
      }
    }
  }

  if (raw.stats && typeof raw.stats === 'object') {
    for (const key of Object.keys(base.stats)) {
      const val = raw.stats[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        base.stats[key] = Math.max(0, val);
      }
    }
  }

  return base;
}

export class StorageManager {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      const serialized = window.localStorage.getItem(STORAGE_KEY);
      if (!serialized) return structuredClone(DEFAULT_SAVE);
      return mergeSave(JSON.parse(serialized));
    } catch {
      return mergeSave(memoryFallback);
    }
  }

  save() {
    memoryFallback = structuredClone(this.data);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  }

  getData() {
    return this.data;
  }

  getDailyBest(todayKey) {
    if (this.data.dailyBestDate !== todayKey) {
      return 0;
    }
    return this.data.dailyBestScore;
  }

  setSoundEnabled(enabled) {
    this.data.soundEnabled = Boolean(enabled);
    this.save();
  }

  setSelectedSkin(skinId) {
    if (this.data.unlockedSkins.includes(skinId)) {
      this.data.selectedSkin = skinId;
      this.save();
      return true;
    }
    return false;
  }

  unlockSkin(skinId) {
    if (!this.data.unlockedSkins.includes(skinId)) {
      this.data.unlockedSkins.push(skinId);
      this.save();
      return true;
    }
    return false;
  }

  unlockAchievement(achId) {
    if (!this.data.unlockedAchievements[achId]) {
      this.data.unlockedAchievements[achId] = Date.now();
      this.save();
      return true;
    }
    return false;
  }
}
