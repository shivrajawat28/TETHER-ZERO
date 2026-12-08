/**
 * Main TETHER ZERO Game Orchestrator.
 * Coordinates simulation, entity updates, collision, daily seed runs, demo background AI,
 * short-term per-run goals, progression unlocks, and UI synchronization.
 */

import {
  ARENA,
  attachTether,
  createShipState,
  findBestAnchor,
  pointToSegmentDist,
  releaseTether,
  stepShipPhysics,
} from './physics.js';
import { getDifficultyProfile, SectorGenerator } from './difficulty.js';
import { ParticleSystem } from './particles.js';
import { ScoreSystem } from './scoring.js';
import { getDailyDateKey, SeededRNG } from './rng.js';
import { evaluateSkinUnlocks, getSkinById } from './skins.js';

const RUN_MISSIONS = [
  { id: 'orbs_4', label: 'Collect 4 Orbs', target: 4, value: (s) => s.energyCollected, reward: 200 },
  { id: 'perfect_2', label: '2 Perfect Launches', target: 2, value: (s) => s.perfectReleases, reward: 250 },
  { id: 'combo_5', label: 'Reach 5x Combo', target: 5, value: (s) => s.bestCombo, reward: 300 },
  { id: 'nearmiss_2', label: '2 Near Misses', target: 2, value: (s) => s.nearMisses, reward: 350 },
  { id: 'survive_30', label: 'Survive 30s', target: 30, value: (s) => Math.floor(s.elapsed), reward: 400 },
  { id: 'combo_8', label: 'Reach 8x Combo', target: 8, value: (s) => s.bestCombo, reward: 500 },
  { id: 'survive_60', label: 'Survive 60s', target: 60, value: (s) => Math.floor(s.elapsed), reward: 750 },
  { id: 'orbs_18', label: 'Collect 18 Orbs', target: 18, value: (s) => s.energyCollected, reward: 900 },
];

export class TetherZeroGame {
  constructor({ renderer, audio, storage, achievements, ui, sdkBridge }) {
    this.renderer = renderer;
    this.audio = audio;
    this.storage = storage;
    this.achievements = achievements;
    this.ui = ui;
    this.sdkBridge = sdkBridge;

    this.particles = new ParticleSystem();
    this.scoring = new ScoreSystem();
    this.generator = new SectorGenerator(new SeededRNG(Date.now()));

    this.mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'dying' | 'gameover'
    this.runType = 'normal'; // 'normal' | 'daily'
    this.dailyDateKey = getDailyDateKey();

    this.ship = createShipState();
    this.world = { anchors: [], orbs: [], asteroids: [], lasers: [] };
    this.cameraX = 0;
    this.elapsed = 0;
    this.globalTime = 0;
    this.lastTierId = 1;
    this.dyingTimer = 0;
    this.trailAccum = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.targetAnchor = null;
    this.inputHeld = false;
    this.pendingHold = false;
    this.hudSyncAccum = 0;
    this.demoReleaseTimer = 0;
    this.outOfRangeTimer = 0;
    this.deathCause = 'HULL BREACH';
    this.missionIndex = 0;
    this.missionsCompleted = 0;

    this._rafId = null;
    this._lastFrameTime = performance.now();

    this._setupMenuDemo();
    this._bindVisibility();
  }

  startLoop() {
    this._lastFrameTime = performance.now();
    const tick = (now) => {
      const rawDt = (now - this._lastFrameTime) / 1000;
      this._lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      this.update(dt);
      this.render(dt);
      this._rafId = window.requestAnimationFrame(tick);
    };
    this._rafId = window.requestAnimationFrame(tick);
  }

  _bindVisibility() {
    document.addEventListener('visibilitychange', () => {
      this.audio.suspendForBackground(document.hidden);
      if (document.hidden && this.mode === 'playing') {
        this.pauseGame();
      }
    });
    window.addEventListener('blur', () => {
      if (this.mode === 'playing') {
        this.pauseGame();
      }
    });
  }

  _resetWorld(rng) {
    this.ship = createShipState();
    this.world = { anchors: [], orbs: [], asteroids: [], lasers: [] };
    this.particles.clear();
    this.scoring.reset();
    this.generator.reset(rng);
    this.cameraX = this.ship.x - ARENA.CAMERA_LEAD_X;
    this.elapsed = 0;
    this.lastTierId = 1;
    this.targetAnchor = null;
    this.pendingHold = false;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.outOfRangeTimer = 0;
    this.deathCause = 'HULL BREACH';
    this.missionIndex = 0;
    this.missionsCompleted = 0;
    this.generator.ensureGenerated(this.cameraX, 0, 1, this.world);
  }

  _setupMenuDemo() {
    this.mode = 'menu';
    this._resetWorld(new SeededRNG(424242));
    this.demoReleaseTimer = 0;
  }

  startRun(runType = this.runType) {
    this.runType = runType;
    this.dailyDateKey = getDailyDateKey();
    const rng =
      runType === 'daily'
        ? new SeededRNG(`tether-zero-daily-${this.dailyDateKey}`)
        : new SeededRNG(`${Date.now()}-${Math.random()}`);

    this._resetWorld(rng);
    this.mode = 'playing';
    this.inputHeld = false;
    this.pendingHold = false;
    this.audio.setPaused(false);
    this.ui.showGameplay(this.runType, this.dailyDateKey);
    this._syncHud(true);
    this.render(0);
    this.sdkBridge.gameplayStart();
  }

  restartRun() {
    this.startRun(this.runType);
  }

  returnToMenu() {
    this.sdkBridge.gameplayStop();
    this.audio.setPaused(false);
    this._setupMenuDemo();
    this.ui.showMenu();
  }

  pauseGame() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.inputHeld = false;
    this.pendingHold = false;
    this.audio.setPaused(true);
    this.sdkBridge.gameplayStop();
    this.ui.showPause();
  }

  resumeGame() {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this._lastFrameTime = performance.now();
    this.audio.setPaused(false);
    this.sdkBridge.gameplayStart();
    this.ui.hidePause();
  }

  onTetherPress() {
    this.inputHeld = true;
    if (this.mode !== 'playing') return;

    this.pendingHold = true;
    const attached = this._tryAttachTether();
    if (!attached && !this.ship.tetheredAnchor && this.outOfRangeTimer <= 0) {
      this.outOfRangeTimer = 0.36;
    }
  }

  onTetherRelease() {
    this.inputHeld = false;
    this.pendingHold = false;
    if (this.mode !== 'playing') return;

    if (this.ship.tetheredAnchor) {
      const profile = getDifficultyProfile(this.elapsed, this.scoring.multiplier);
      const res = releaseTether(this.ship, profile.cruiseSpeed);
      if (res.released) {
        const outcome = this.scoring.onTetherRelease(res);
        this.audio.playRelease(res.perfect);

        if (res.perfect) {
          this.particles.emitRing(res.x, res.y, 12, 86, '#fde047', 0.36, 3);
          this.particles.emitBurst(res.x, res.y, 14, '#fde047', 75, 220, 3.2, 0.45);
          this.particles.emitPopup(res.x, res.y - 26, `PERFECT! +${outcome.pts}`, '#fde047', 1.15);
        } else if (outcome.comboReset) {
          this.particles.emitPopup(res.x, res.y - 24, 'STALL - COMBO LOST', '#fb7185', 0.95);
          this.audio.playShock();
        } else {
          this.particles.emitRing(res.x, res.y, 8, 52, '#00f0ff', 0.25, 2);
          this.particles.emitPopup(
            res.x,
            res.y - 22,
            `+${outcome.pts}  x${outcome.multiplier}`,
            '#67e8f9',
            0.95
          );
        }

        this._checkLiveUnlocks();
        this._syncHud(true);
      }
    }
  }

  _tryAttachTether() {
    if (!this.pendingHold || this.ship.tetheredAnchor || !this.ship.alive) return false;
    const candidate = findBestAnchor(this.ship, this.world.anchors);
    if (!candidate) return false;

    const profile = getDifficultyProfile(this.elapsed, this.scoring.multiplier);
    attachTether(this.ship, candidate, profile.cruiseSpeed);
    this.pendingHold = false;
    this.outOfRangeTimer = 0;
    this.audio.playAttach();
    this.particles.emitRing(candidate.x, candidate.y, 14, 62, '#00f0ff', 0.3, 2.6);
    this.particles.emitBurst(this.ship.x, this.ship.y, 10, '#67e8f9', 45, 145, 2.5, 0.35);
    return true;
  }

  _updateWorldEntities(dt, time) {
    // Update moving anchors & release cooldowns
    for (let i = 0; i < this.world.anchors.length; i++) {
      const a = this.world.anchors[i];
      if (a.releaseCooldown > 0) {
        a.releaseCooldown = Math.max(0, a.releaseCooldown - dt);
      }
      if (!a.isMoving) continue;
      const angle = time * a.moveSpeed + a.phase;
      if (a.moveAxis === 'circle') {
        a.x = a.baseX + Math.cos(angle) * a.moveAmp * 0.6;
        a.y = a.baseY + Math.sin(angle) * a.moveAmp;
      } else {
        a.y = a.baseY + Math.sin(angle) * a.moveAmp;
      }
    }

    // Update drifting asteroids strictly within their safe patrol envelope
    for (let i = 0; i < this.world.asteroids.length; i++) {
      const ast = this.world.asteroids[i];
      ast.x += ast.vx * dt;
      ast.y += ast.vy * dt;
      ast.rot += ast.rotSpeed * dt;

      const minBound = ast.minY ?? ARENA.SAFE_TOP + ast.radius + 10;
      const maxBound = ast.maxY ?? ARENA.SAFE_BOTTOM - ast.radius - 10;
      if (ast.y < minBound) {
        ast.y = minBound;
        ast.vy = Math.abs(ast.vy);
      } else if (ast.y > maxBound) {
        ast.y = maxBound;
        ast.vy = -Math.abs(ast.vy);
      }
    }

    // Update laser cycle states
    for (let i = 0; i < this.world.lasers.length; i++) {
      const l = this.world.lasers[i];
      const t = (time + l.phase) % l.cycleDuration;
      l.active = t < l.activeDuration;
      l.warning = !l.active && t > l.cycleDuration - l.warnDuration;
    }
  }

  _pruneEntities() {
    const cutoff = this.cameraX - 420;
    this.world.anchors = this.world.anchors.filter((a) => a.x > cutoff);
    this.world.orbs = this.world.orbs.filter((o) => !o.collected && o.x > cutoff);
    this.world.asteroids = this.world.asteroids.filter((a) => a.x > cutoff);
    this.world.lasers = this.world.lasers.filter((l) => Math.max(l.x1, l.x2) > cutoff);
  }

  _stepMenuDemo(dt) {
    this.elapsed += dt;
    const profile = getDifficultyProfile(18, 1);
    this._updateWorldEntities(dt, this.globalTime);

    // Simple autonomous pilot for attractive animated background
    if (!this.ship.tetheredAnchor) {
      const best = findBestAnchor(this.ship, this.world.anchors);
      if (best && Math.hypot(best.x - this.ship.x, best.y - this.ship.y) < best.captureRadius * 0.85) {
        if (this.demoReleaseTimer <= 0) {
          attachTether(this.ship, best, profile.cruiseSpeed);
        }
      }
      this.demoReleaseTimer = Math.max(0, this.demoReleaseTimer - dt);
    } else if (this.ship.perfectWindow || this.ship.tetherTime > 0.65) {
      releaseTether(this.ship, profile.cruiseSpeed);
      this.demoReleaseTimer = 0.25;
    }

    stepShipPhysics(this.ship, dt, profile.cruiseSpeed);
    this.cameraX = this.ship.x - ARENA.CAMERA_LEAD_X;
    this.generator.ensureGenerated(this.cameraX, 18, 1, this.world);
    this._pruneEntities();
    this._emitEngineTrail(dt);
    this.particles.update(dt);
  }

  update(dt) {
    this.globalTime += dt;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.outOfRangeTimer > 0) {
      this.outOfRangeTimer = Math.max(0, this.outOfRangeTimer - dt);
    }

    if (this.mode === 'menu') {
      this._stepMenuDemo(dt);
      return;
    }

    if (this.mode === 'paused' || this.mode === 'gameover') {
      return;
    }

    if (this.mode === 'dying') {
      this.dyingTimer -= dt;
      this.particles.update(dt * 0.65);
      if (this.dyingTimer <= 0) {
        this._finalizeGameOver();
      }
      return;
    }

    // Active gameplay step
    this.elapsed += dt;
    const profile = getDifficultyProfile(this.elapsed, this.scoring.multiplier);

    if (profile.tier.id > this.lastTierId) {
      this.lastTierId = profile.tier.id;
      this.ui.showSectorBanner(profile.tier.name);
    }

    this._updateWorldEntities(dt, this.globalTime);

    // Auto-attach if player is holding input as they enter an anchor's range
    if (this.inputHeld && !this.ship.tetheredAnchor) {
      this._tryAttachTether();
    }

    const physEvents = stepShipPhysics(this.ship, dt, profile.cruiseSpeed);
    if (physEvents.boundaryShock) {
      const lostCombo = this.scoring.resetCombo();
      this.triggerShake(7, 0.22);
      this.audio.playShock();
      this.particles.emitBurst(this.ship.x, this.ship.y, 14, '#fb7185', 60, 190, 3, 0.4);
      this.particles.emitPopup(
        this.ship.x,
        this.ship.y + (this.ship.y < 360 ? 28 : -28),
        lostCombo ? 'RAIL SHOCK! COMBO RESET' : 'CONTAINMENT SHOCK!',
        '#fb7185',
        1
      );
    }

    this.cameraX = this.ship.x - ARENA.CAMERA_LEAD_X;
    this.generator.ensureGenerated(this.cameraX, this.elapsed, this.scoring.multiplier, this.world);
    this._pruneEntities();

    this.targetAnchor = this.ship.tetheredAnchor
      ? null
      : findBestAnchor(this.ship, this.world.anchors);

    this.scoring.addSurvival(dt);
    this._handleInteractions(dt);
    this._emitEngineTrail(dt);
    this.particles.update(dt);

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.08) {
      this.hudSyncAccum = 0;
      this._checkLiveUnlocks();
      this._syncHud(false);
    }
  }

  _emitEngineTrail(dt) {
    if (!this.ship.alive) return;
    this.trailAccum += dt;
    if (this.trailAccum >= 0.018) {
      this.trailAccum = 0;
      const skin = getSkinById(this.storage.getData().selectedSkin);
      const backX = this.ship.x - Math.cos(this.ship.angle) * 14;
      const backY = this.ship.y - Math.sin(this.ship.angle) * 14;
      this.particles.pushTrail(backX, backY, this.ship.vx, this.ship.vy, skin.trail);
    }
  }

  _handleInteractions(dt) {
    const sx = this.ship.x;
    const sy = this.ship.y;

    // 1. Energy Orbs (gentle magnetic pull + collect)
    for (let i = 0; i < this.world.orbs.length; i++) {
      const o = this.world.orbs[i];
      if (o.collected) continue;
      o.y = o.baseY + Math.sin(this.globalTime * 3.5 + o.phase) * 7;

      const dx = sx - o.x;
      const dy = sy - o.y;
      const d = Math.hypot(dx, dy);

      if (d < 62 && d > 1) {
        const pull = 280 * dt;
        o.x += (dx / d) * pull;
        o.y += (dy / d) * pull;
        o.baseY += (dy / d) * pull;
      }

      if (d < ARENA.SHIP_RADIUS + o.radius + 4) {
        o.collected = true;
        const pts = this.scoring.onOrbCollected();
        this.audio.playOrb(this.scoring.multiplier);
        this.particles.emitBurst(o.x, o.y, 12, '#38bdf8', 50, 170, 2.8, 0.42);
        this.particles.emitRing(o.x, o.y, 6, 36, '#ffffff', 0.24, 2);
        this.particles.emitPopup(o.x, o.y - 18, `+${pts}`, '#38bdf8', 0.95);
        this._syncHud(true);
      }
    }

    // 2. Asteroids (collision + near miss)
    for (let i = 0; i < this.world.asteroids.length; i++) {
      const ast = this.world.asteroids[i];
      const d = Math.hypot(sx - ast.x, sy - ast.y);
      const hitDist = ARENA.SHIP_RADIUS * 0.84 + ast.radius * 0.84;

      if (d <= hitDist) {
        this._triggerCrash('ASTEROID IMPACT');
        return;
      }

      if (!ast.nearMissed && d <= hitDist + 34) {
        ast.nearMissed = true;
        const pts = this.scoring.onNearMiss();
        this.audio.playNearMiss();
        this.particles.emitBurst(sx, sy, 8, '#f0abfc', 65, 165, 2.4, 0.35);
        this.particles.emitPopup(sx, sy - 26, `NEAR MISS! +${pts}`, '#f0abfc', 1.05);
        this._syncHud(true);
      }
    }

    // 3. Active Laser Barriers (collision + near miss)
    for (let i = 0; i < this.world.lasers.length; i++) {
      const l = this.world.lasers[i];
      if (!l.active) continue;

      const d = pointToSegmentDist(sx, sy, l.x1, l.y1, l.x2, l.y2);
      const hitDist = ARENA.SHIP_RADIUS * 0.82 + 5;

      if (d <= hitDist) {
        this._triggerCrash('LASER BARRIER');
        return;
      }

      if (!l.nearMissed && d <= hitDist + 30) {
        l.nearMissed = true;
        const pts = this.scoring.onNearMiss();
        this.audio.playNearMiss();
        this.particles.emitPopup(sx, sy - 26, `LASER GRAZE! +${pts}`, '#f472b6', 1.05);
        this._syncHud(true);
      }
    }
  }

  _triggerCrash(cause = 'HULL BREACH') {
    if (this.mode !== 'playing') return;
    this.mode = 'dying';
    this.dyingTimer = 0.72;
    this.deathCause = cause;
    this.ship.alive = false;
    this.ship.tetheredAnchor = null;
    this.inputHeld = false;
    this.pendingHold = false;

    const skin = getSkinById(this.storage.getData().selectedSkin);
    this.particles.emitExplosion(this.ship.x, this.ship.y, skin.primary);
    this.triggerShake(16, 0.45);
    this.audio.playCollision();
    this.sdkBridge.gameplayStop();
  }

  _finalizeGameOver() {
    this.mode = 'gameover';
    const finalScore = this.scoring.getDisplayScore();
    const save = this.storage.getData();

    let isNewRecord = false;
    if (this.runType === 'daily') {
      const prevDailyBest = this.storage.getDailyBest(this.dailyDateKey);
      if (finalScore > prevDailyBest) {
        save.dailyBestScore = finalScore;
        save.dailyBestDate = this.dailyDateKey;
        isNewRecord = true;
      }
      save.stats.dailyRuns += 1;
    }

    if (finalScore > save.bestScore) {
      save.bestScore = finalScore;
      isNewRecord = true;
    }

    save.stats.totalRuns += 1;
    save.stats.bestTime = Math.max(save.stats.bestTime, this.elapsed);
    save.stats.bestCombo = Math.max(save.stats.bestCombo, this.scoring.bestCombo);
    save.stats.totalEnergy += this.scoring.energyCollected;
    save.stats.totalPerfectReleases += this.scoring.perfectReleases;
    save.stats.totalNearMisses += this.scoring.nearMisses;
    this.storage.save();

    const runSummary = this._getRunSnapshot();
    const newAchievements = this.achievements.evaluate(runSummary);
    const newSkins = evaluateSkinUnlocks(this.storage, runSummary);

    if (newAchievements.length > 0 || newSkins.length > 0) {
      this.audio.playAchievement();
      for (const a of newAchievements) {
        this.ui.pushToast(`Achievement Unlocked: ${a.title}`, a.icon);
      }
      for (const s of newSkins) {
        this.ui.pushToast(`Ship Unlocked: ${s.name}`, '🛸');
      }
    }

    if (isNewRecord) {
      this.sdkBridge.happytime();
    }

    const activeBest =
      this.runType === 'daily'
        ? this.storage.getDailyBest(this.dailyDateKey)
        : save.bestScore;

    let insight = '';
    if (!isNewRecord && activeBest > finalScore) {
      const gap = activeBest - finalScore;
      insight =
        gap <= 500
          ? `Only ${gap.toLocaleString()} pts away from a New Record!`
          : this.missionsCompleted > 0
          ? `Run Goals Completed: ${this.missionsCompleted}`
          : 'Tip: Release inside the golden arc for 2x combo speed!';
    } else if (this.missionsCompleted > 0) {
      insight = `Run Goals Completed: ${this.missionsCompleted}`;
    }

    this.ui.showGameOver({
      score: finalScore,
      bestScore: activeBest,
      elapsed: this.elapsed,
      energy: this.scoring.energyCollected,
      bestCombo: this.scoring.bestCombo,
      perfectReleases: this.scoring.perfectReleases,
      nearMisses: this.scoring.nearMisses,
      isNewRecord,
      deathCause: this.deathCause,
      insight,
      runType: this.runType,
      dailyDateKey: this.dailyDateKey,
      newAchievements,
      newSkins,
    });
  }

  _getRunSnapshot() {
    return {
      score: this.scoring.getDisplayScore(),
      elapsed: this.elapsed,
      bestCombo: this.scoring.bestCombo,
      tetherCount: this.scoring.tetherCount,
      energyCollected: this.scoring.energyCollected,
      perfectReleases: this.scoring.perfectReleases,
      nearMisses: this.scoring.nearMisses,
    };
  }

  _evaluateMission(snap) {
    if (this.missionIndex >= RUN_MISSIONS.length) {
      return { text: `All ${RUN_MISSIONS.length} Goals Cleared!`, done: true };
    }
    const m = RUN_MISSIONS[this.missionIndex];
    const val = Math.min(m.target, m.value(snap));
    if (val >= m.target) {
      this.missionsCompleted += 1;
      this.missionIndex += 1;
      const bonus = m.reward;
      this.scoring.bonusPoints += bonus;
      this.scoring.score += bonus;
      this.audio.playAchievement();
      this.ui.pushToast(`Goal Complete: ${m.label} (+${bonus})`, '🎯');
      this.particles.emitPopup(this.ship.x, this.ship.y - 38, `GOAL! +${bonus}`, '#34d399', 1.1);
      return this._evaluateMission(snap);
    }
    return { text: `${m.label} (${val}/${m.target})`, done: false };
  }

  _checkLiveUnlocks() {
    const snap = this._getRunSnapshot();
    const save = this.storage.getData();

    this._evaluateMission(snap);

    // Temporarily reflect current-run progress for instant live achievement feedback
    const liveSaveProxy = {
      ...save,
      stats: {
        ...save.stats,
        bestTime: Math.max(save.stats.bestTime, snap.elapsed),
        bestCombo: Math.max(save.stats.bestCombo, snap.bestCombo),
        totalEnergy: save.stats.totalEnergy + snap.energyCollected,
        totalPerfectReleases: save.stats.totalPerfectReleases + snap.perfectReleases,
        totalNearMisses: save.stats.totalNearMisses + snap.nearMisses,
      },
    };

    const newly = [];
    for (const ach of this.achievements.getList(snap)) {
      if (ach.unlocked) continue;
      const prog = ach.getProgress(liveSaveProxy, snap);
      if (prog.current >= prog.target && this.storage.unlockAchievement(ach.id)) {
        newly.push(ach);
      }
    }

    if (newly.length > 0) {
      this.audio.playAchievement();
      for (const a of newly) {
        this.ui.pushToast(`Achievement: ${a.title}`, a.icon);
      }
    }
  }

  _syncHud(animatePop) {
    const save = this.storage.getData();
    const best =
      this.runType === 'daily'
        ? Math.max(this.storage.getDailyBest(this.dailyDateKey), this.scoring.getDisplayScore())
        : Math.max(save.bestScore, this.scoring.getDisplayScore());

    const snap = this._getRunSnapshot();
    const mission =
      this.missionIndex < RUN_MISSIONS.length
        ? {
            text: `${RUN_MISSIONS[this.missionIndex].label} (${Math.min(
              RUN_MISSIONS[this.missionIndex].target,
              RUN_MISSIONS[this.missionIndex].value(snap)
            )}/${RUN_MISSIONS[this.missionIndex].target})`,
            done: false,
          }
        : { text: `All ${RUN_MISSIONS.length} Goals Cleared!`, done: true };

    this.ui.updateHud({
      score: this.scoring.getDisplayScore(),
      best,
      elapsed: this.elapsed,
      multiplier: this.scoring.multiplier,
      energy: this.scoring.energyCollected,
      missionText: mission.text,
      missionDone: mission.done,
      animatePop,
    });
  }

  triggerShake(intensity, duration) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  render(dt) {
    const shakeMag = this.shakeTimer > 0 ? this.shakeIntensity * (this.shakeTimer / 0.45) : 0;
    const shakeX = shakeMag > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const shakeY = shakeMag > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;

    const skin = getSkinById(this.storage.getData().selectedSkin);
    this.renderer.render({
      world: this.world,
      ship: this.ship,
      skin,
      cameraX: this.cameraX,
      time: this.globalTime,
      dt,
      shakeX,
      shakeY,
      targetAnchor: this.targetAnchor,
      particles: this.particles,
      outOfRangeTimer: this.outOfRangeTimer,
      showTutorial: this.elapsed < 12,
      tetherCount: this.scoring.tetherCount,
      inputHeld: this.inputHeld,
      mode: this.mode,
    });
  }
}
