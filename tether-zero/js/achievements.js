/**
 * Achievement definitions, real-time evaluation, and progress reporting.
 */

export const ACHIEVEMENTS = [
  {
    id: 'first_flight',
    title: 'First Flight',
    description: 'Complete your first tether launch in space.',
    icon: '🚀',
    getProgress: (save, run) => {
      const done = save.stats.totalRuns > 0 || (run?.tetherCount || 0) > 0;
      return { current: done ? 1 : 0, target: 1 };
    },
  },
  {
    id: 'survive_30',
    title: 'Survive 30 Seconds',
    description: 'Stay alive for 30 seconds in a single run.',
    icon: '⏱️',
    getProgress: (save, run) => {
      const val = Math.floor(Math.max(save.stats.bestTime, run?.elapsed || 0));
      return { current: Math.min(30, val), target: 30 };
    },
  },
  {
    id: 'survive_60',
    title: 'Survive 60 Seconds',
    description: 'Navigate the laser sector for 60 seconds.',
    icon: '⚡',
    getProgress: (save, run) => {
      const val = Math.floor(Math.max(save.stats.bestTime, run?.elapsed || 0));
      return { current: Math.min(60, val), target: 60 };
    },
  },
  {
    id: 'survive_120',
    title: 'Survive 120 Seconds',
    description: 'Endure extreme orbital survival for 2 full minutes.',
    icon: '🌌',
    getProgress: (save, run) => {
      const val = Math.floor(Math.max(save.stats.bestTime, run?.elapsed || 0));
      return { current: Math.min(120, val), target: 120 };
    },
  },
  {
    id: 'orbs_50',
    title: 'Collect 50 Energy Orbs',
    description: 'Harvest 50 Energy Orbs across your flights.',
    icon: '💎',
    getProgress: (save) => ({
      current: Math.min(50, save.stats.totalEnergy),
      target: 50,
    }),
  },
  {
    id: 'perfect_10',
    title: 'Complete 10 Perfect Releases',
    description: 'Execute 10 precision golden-arc launches.',
    icon: '🎯',
    getProgress: (save) => ({
      current: Math.min(10, save.stats.totalPerfectReleases),
      target: 10,
    }),
  },
  {
    id: 'combo_10',
    title: 'Achieve a 10x Combo',
    description: 'Chain consecutive launches to reach a 10x multiplier.',
    icon: '🔥',
    getProgress: (save, run) => {
      const val = Math.max(save.stats.bestCombo, run?.bestCombo || 1);
      return { current: Math.min(10, val), target: 10 };
    },
  },
  {
    id: 'near_miss_10',
    title: 'Edge Runner',
    description: 'Trigger 10 Near Misses by grazing hazards.',
    icon: '✨',
    getProgress: (save) => ({
      current: Math.min(10, save.stats.totalNearMisses),
      target: 10,
    }),
  },
  {
    id: 'score_5000',
    title: 'Hyperdrive Ace',
    description: 'Reach a score of 5,000 points in a single run.',
    icon: '🏆',
    getProgress: (save, run) => {
      const val = Math.floor(Math.max(save.bestScore, save.dailyBestScore, run?.score || 0));
      return { current: Math.min(5000, val), target: 5000 };
    },
  },
  {
    id: 'daily_pilot',
    title: 'Daily Contender',
    description: 'Complete a run in Daily Challenge mode.',
    icon: '📅',
    getProgress: (save) => ({
      current: Math.min(1, save.stats.dailyRuns),
      target: 1,
    }),
  },
];

export class AchievementManager {
  constructor(storage) {
    this.storage = storage;
  }

  evaluate(runSnapshot = null) {
    const save = this.storage.getData();
    const unlockedNow = [];

    for (const ach of ACHIEVEMENTS) {
      if (save.unlockedAchievements[ach.id]) continue;
      const { current, target } = ach.getProgress(save, runSnapshot);
      if (current >= target) {
        if (this.storage.unlockAchievement(ach.id)) {
          unlockedNow.push(ach);
        }
      }
    }
    return unlockedNow;
  }

  getList(runSnapshot = null) {
    const save = this.storage.getData();
    return ACHIEVEMENTS.map((ach) => {
      const unlockedAt = save.unlockedAchievements[ach.id] || null;
      const { current, target } = ach.getProgress(save, runSnapshot);
      return {
        ...ach,
        unlocked: Boolean(unlockedAt),
        unlockedAt,
        current: unlockedAt ? target : current,
        target,
      };
    });
  }
}
