/**
 * Deterministic PRNG utilities for normal runs and Daily Challenge mode.
 */

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getDailyDateKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailySeedCode(dateKey = getDailyDateKey()) {
  return `TZ-${dateKey.replace(/-/g, '')}`;
}

export class SeededRNG {
  constructor(seed) {
    this.seed = (typeof seed === 'string' ? hashString(seed) : seed) >>> 0;
    if (this.seed === 0) this.seed = 0x6d2b79f5;
    this.state = this.seed;
  }

  /** Returns float in [0, 1) using Mulberry32. */
  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min, max) {
    return min + this.next() * (max - min);
  }

  int(min, maxInclusive) {
    return Math.floor(this.range(min, maxInclusive + 1));
  }

  chance(probability) {
    return this.next() < probability;
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }
}
