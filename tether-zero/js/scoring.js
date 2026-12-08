/**
 * Scoring, multiplier/combo logic, and run statistics tracking.
 */

export const MAX_MULTIPLIER = 20;

export class ScoreSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.score = 0;
    this.survivalPoints = 0;
    this.bonusPoints = 0;
    this.multiplier = 1;
    this.bestCombo = 1;
    this.energyCollected = 0;
    this.perfectReleases = 0;
    this.nearMisses = 0;
    this.tetherCount = 0;
  }

  addSurvival(dt) {
    const pts = 18 * dt * this.multiplier;
    this.survivalPoints += pts;
    this.score += pts;
  }

  onOrbCollected() {
    this.energyCollected += 1;
    const pts = 25 * this.multiplier;
    this.bonusPoints += pts;
    this.score += pts;
    return pts;
  }

  onNearMiss() {
    this.nearMisses += 1;
    const pts = 40 * this.multiplier;
    this.bonusPoints += pts;
    this.score += pts;
    return pts;
  }

  onTetherRelease({ perfect, badRelease }) {
    this.tetherCount += 1;

    if (badRelease) {
      const lostCombo = this.multiplier > 1;
      this.multiplier = 1;
      return { pts: 0, comboReset: lostCombo, multiplier: this.multiplier };
    }

    const comboGain = perfect ? 2 : 1;
    this.multiplier = Math.min(MAX_MULTIPLIER, this.multiplier + comboGain);
    if (this.multiplier > this.bestCombo) {
      this.bestCombo = this.multiplier;
    }

    let pts = 15 * this.multiplier;
    if (perfect) {
      this.perfectReleases += 1;
      pts += 60 * this.multiplier;
    }

    this.bonusPoints += pts;
    this.score += pts;
    return { pts, comboReset: false, multiplier: this.multiplier };
  }

  resetCombo() {
    const hadCombo = this.multiplier > 1;
    this.multiplier = 1;
    return hadCombo;
  }

  getDisplayScore() {
    return Math.floor(this.score);
  }
}
