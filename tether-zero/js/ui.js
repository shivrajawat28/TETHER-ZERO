/**
 * UI & Screen Manager for TETHER ZERO.
 * Handles Start Screen, Gameplay HUD, Pause Overlay, Game Over breakdown,
 * Hangar (Ship Skins), Achievements, How to Play, Toasts, and Portrait hint.
 */

import { drawShipGeometry, SHIP_SKINS } from './skins.js';
import { getDailyDateKey, getDailySeedCode } from './rng.js';

export function formatTime(seconds) {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const tenths = Math.floor((s % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export class UIManager {
  constructor({ storage, achievements, audio }) {
    this.storage = storage;
    this.achievements = achievements;
    this.audio = audio;
    this.handlers = {};
    this.selectedMode = 'normal';
    this.activeModal = null;
    this.toastTimer = null;
    this.sectorTimer = null;
    this.portraitDismissed = false;

    this._cacheElements();
    this._bindUIEvents();
  }

  setHandlers(handlers) {
    this.handlers = handlers;
  }

  _cacheElements() {
    this.el = {
      screenStart: document.getElementById('screen-start'),
      screenHud: document.getElementById('screen-hud'),
      screenPause: document.getElementById('screen-pause'),
      screenGameover: document.getElementById('screen-gameover'),

      modeNormalBtn: document.getElementById('btn-mode-normal'),
      modeDailyBtn: document.getElementById('btn-mode-daily'),
      dailySeedLabel: document.getElementById('daily-seed-label'),
      menuBestScore: document.getElementById('menu-best-score'),
      menuDailyBest: document.getElementById('menu-daily-best'),

      btnPlay: document.getElementById('btn-play'),
      btnHangar: document.getElementById('btn-hangar'),
      btnAchievements: document.getElementById('btn-achievements'),
      btnHowTo: document.getElementById('btn-howto'),
      btnMenuSound: document.getElementById('btn-menu-sound'),

      hudScore: document.getElementById('hud-score'),
      hudTime: document.getElementById('hud-time'),
      hudMultiplier: document.getElementById('hud-multiplier'),
      hudEnergy: document.getElementById('hud-energy'),
      hudBest: document.getElementById('hud-best'),
      hudMission: document.getElementById('hud-mission'),
      hudMissionText: document.getElementById('hud-mission-text'),
      hudModeBadge: document.getElementById('hud-mode-badge'),
      btnHudPause: document.getElementById('btn-hud-pause'),
      btnHudSound: document.getElementById('btn-hud-sound'),

      btnResume: document.getElementById('btn-resume'),
      btnPauseRestart: document.getElementById('btn-pause-restart'),
      btnPauseSound: document.getElementById('btn-pause-sound'),
      btnPauseMenu: document.getElementById('btn-pause-menu'),

      goRecordBadge: document.getElementById('go-record-badge'),
      goModeLabel: document.getElementById('go-mode-label'),
      goCause: document.getElementById('go-cause'),
      goFinalScore: document.getElementById('go-final-score'),
      goInsight: document.getElementById('go-insight'),
      goBestScore: document.getElementById('go-best-score'),
      goTime: document.getElementById('go-time'),
      goEnergy: document.getElementById('go-energy'),
      goCombo: document.getElementById('go-combo'),
      goPerfect: document.getElementById('go-perfect'),
      goNearMiss: document.getElementById('go-nearmiss'),
      goUnlocks: document.getElementById('go-unlocks'),
      btnRestart: document.getElementById('btn-restart'),
      btnGoMenu: document.getElementById('btn-go-menu'),

      modalBackdrop: document.getElementById('modal-backdrop'),
      modalHangar: document.getElementById('modal-hangar'),
      modalAchievements: document.getElementById('modal-achievements'),
      modalHowto: document.getElementById('modal-howto'),
      hangarGrid: document.getElementById('hangar-grid'),
      achievementsList: document.getElementById('achievements-list'),
      achievementsCount: document.getElementById('achievements-count'),

      sectorBanner: document.getElementById('sector-banner'),
      toastContainer: document.getElementById('toast-container'),
      rotateOverlay: document.getElementById('rotate-overlay'),
      btnDismissRotate: document.getElementById('btn-dismiss-rotate'),
    };
  }

  _bindUIEvents() {
    const click = (btn, fn) => {
      if (!btn) return;
      btn.addEventListener('click', () => {
        btn.blur();
        this.audio.unlock();
        this.audio.playClick();
        fn();
      });
    };

    click(this.el.modeNormalBtn, () => this.setMode('normal'));
    click(this.el.modeDailyBtn, () => this.setMode('daily'));

    click(this.el.btnPlay, () => this.handlers.onStart?.(this.selectedMode));
    click(this.el.btnHangar, () => this.openModal('hangar'));
    click(this.el.btnAchievements, () => this.openModal('achievements'));
    click(this.el.btnHowTo, () => this.openModal('howto'));

    click(this.el.btnMenuSound, () => this.handlers.onToggleSound?.());
    click(this.el.btnHudSound, () => this.handlers.onToggleSound?.());
    click(this.el.btnPauseSound, () => this.handlers.onToggleSound?.());

    click(this.el.btnHudPause, () => this.handlers.onPause?.());
    click(this.el.btnResume, () => this.handlers.onResume?.());
    click(this.el.btnPauseRestart, () => this.handlers.onRestart?.());
    click(this.el.btnPauseMenu, () => this.handlers.onMenu?.());

    click(this.el.btnRestart, () => this.handlers.onRestart?.());
    click(this.el.btnGoMenu, () => this.handlers.onMenu?.());

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playClick();
        this.closeModal();
      });
    });

    this.el.modalBackdrop?.addEventListener('click', (e) => {
      if (e.target === this.el.modalBackdrop) {
        this.closeModal();
      }
    });

    click(this.el.btnDismissRotate, () => {
      this.portraitDismissed = true;
      this.updateOrientationHint();
    });

    window.addEventListener('resize', () => this.updateOrientationHint());
    window.addEventListener('orientationchange', () => this.updateOrientationHint());
  }

  setMode(mode) {
    this.selectedMode = mode === 'daily' ? 'daily' : 'normal';
    this.el.modeNormalBtn.classList.toggle('active', this.selectedMode === 'normal');
    this.el.modeDailyBtn.classList.toggle('active', this.selectedMode === 'daily');
  }

  syncSoundButtons(enabled, platformMuted = false) {
    const effective = enabled && !platformMuted;
    const label = platformMuted ? 'MUTED (SDK)' : effective ? 'SOUND: ON' : 'SOUND: OFF';
    const icon = effective ? '🔊' : '🔇';
    if (this.el.btnMenuSound) this.el.btnMenuSound.textContent = `${icon} ${label}`;
    if (this.el.btnPauseSound) this.el.btnPauseSound.textContent = `${icon} ${label}`;
    if (this.el.btnHudSound) {
      this.el.btnHudSound.textContent = icon;
      this.el.btnHudSound.setAttribute('aria-label', label);
      this.el.btnHudSound.title = `${label} (M)`;
    }
  }

  showMenu() {
    this.closeModal();
    clearTimeout(this.sectorTimer);
    this.el.sectorBanner?.classList.remove('visible');
    this.el.screenStart.classList.remove('hidden');
    this.el.screenHud.classList.add('hidden');
    this.el.screenPause.classList.add('hidden');
    this.el.screenGameover.classList.add('hidden');

    const save = this.storage.getData();
    const today = getDailyDateKey();
    this.el.menuBestScore.textContent = save.bestScore.toLocaleString();
    this.el.menuDailyBest.textContent = this.storage.getDailyBest(today).toLocaleString();
    this.el.dailySeedLabel.textContent = `#${getDailySeedCode(today)}`;
    this.syncSoundButtons(save.soundEnabled, this.audio.forcedMute);
    this.updateOrientationHint();
  }

  showGameplay(runType, dailyDateKey) {
    this.closeModal();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.el.screenStart.classList.add('hidden');
    this.el.screenHud.classList.remove('hidden');
    this.el.screenPause.classList.add('hidden');
    this.el.screenGameover.classList.add('hidden');

    if (runType === 'daily') {
      this.el.hudModeBadge.textContent = `DAILY #${getDailySeedCode(dailyDateKey)}`;
      this.el.hudModeBadge.classList.remove('hidden');
    } else {
      this.el.hudModeBadge.classList.add('hidden');
    }
    this.showSectorBanner('SECTOR I: CALIBRATION');
  }

  showPause() {
    this.el.screenPause.classList.remove('hidden');
  }

  hidePause() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.el.screenPause.classList.add('hidden');
  }

  showGameOver(summary) {
    this.el.screenHud.classList.add('hidden');
    this.el.screenPause.classList.add('hidden');
    this.el.screenGameover.classList.remove('hidden');

    this.el.goRecordBadge.classList.toggle('hidden', !summary.isNewRecord);
    this.el.goModeLabel.textContent =
      summary.runType === 'daily'
        ? `DAILY CHALLENGE • #${getDailySeedCode(summary.dailyDateKey)}`
        : 'STANDARD SURVIVAL RUN';

    this.el.goFinalScore.textContent = summary.score.toLocaleString();
    if (this.el.goCause) {
      this.el.goCause.textContent = summary.deathCause || 'HULL DESTROYED';
    }
    if (this.el.goInsight) {
      this.el.goInsight.textContent = summary.insight || '';
      this.el.goInsight.classList.toggle('hidden', !summary.insight);
    }
    this.el.goBestScore.textContent = summary.bestScore.toLocaleString();
    this.el.goTime.textContent = formatTime(summary.elapsed);
    this.el.goEnergy.textContent = String(summary.energy);
    this.el.goCombo.textContent = `${summary.bestCombo}x`;
    this.el.goPerfect.textContent = String(summary.perfectReleases);
    this.el.goNearMiss.textContent = String(summary.nearMisses);

    const unlockBadges = [];
    for (const skin of summary.newSkins) {
      unlockBadges.push(`<span class="unlock-pill skin">🛸 New Ship: ${skin.name}</span>`);
    }
    for (const ach of summary.newAchievements) {
      unlockBadges.push(`<span class="unlock-pill ach">${ach.icon} ${ach.title}</span>`);
    }
    this.el.goUnlocks.innerHTML = unlockBadges.join('');
    this.el.goUnlocks.classList.toggle('hidden', unlockBadges.length === 0);
  }

  updateHud({ score, best, elapsed, multiplier, energy, missionText, missionDone, animatePop }) {
    this.el.hudScore.textContent = score.toLocaleString();
    this.el.hudBest.textContent = best.toLocaleString();
    this.el.hudTime.textContent = formatTime(elapsed);
    this.el.hudEnergy.textContent = String(energy);
    this.el.hudMultiplier.textContent = `x${multiplier}`;
    this.el.hudMultiplier.classList.toggle('hot', multiplier >= 5);
    this.el.hudMultiplier.classList.toggle('blaze', multiplier >= 10);

    if (this.el.hudMission && missionText) {
      this.el.hudMissionText.textContent = missionText;
      this.el.hudMission.classList.toggle('done', Boolean(missionDone));
    }

    if (animatePop) {
      this.el.hudScore.classList.remove('pop');
      void this.el.hudScore.offsetWidth;
      this.el.hudScore.classList.add('pop');
    }
  }

  showSectorBanner(text) {
    if (!this.el.sectorBanner) return;
    this.el.sectorBanner.textContent = text;
    this.el.sectorBanner.classList.remove('visible');
    void this.el.sectorBanner.offsetWidth;
    this.el.sectorBanner.classList.add('visible');
    clearTimeout(this.sectorTimer);
    this.sectorTimer = setTimeout(() => {
      this.el.sectorBanner.classList.remove('visible');
    }, 2400);
  }

  pushToast(message, icon = '✨') {
    if (!this.el.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = 'toast-item';
    toast.innerHTML = `<span class="toast-icon">${icon}</span><span>${message}</span>`;
    this.el.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('fade-out');
      setTimeout(() => toast.remove(), 350);
    }, 3200);
  }

  openModal(type) {
    this.activeModal = type;
    this.el.modalBackdrop.classList.remove('hidden');
    this.el.modalHangar.classList.toggle('hidden', type !== 'hangar');
    this.el.modalAchievements.classList.toggle('hidden', type !== 'achievements');
    this.el.modalHowto.classList.toggle('hidden', type !== 'howto');

    if (type === 'hangar') this._renderHangar();
    if (type === 'achievements') this._renderAchievements();
  }

  closeModal() {
    this.activeModal = null;
    this.el.modalBackdrop.classList.add('hidden');
  }

  _renderHangar() {
    const save = this.storage.getData();
    this.el.hangarGrid.innerHTML = '';

    for (const skin of SHIP_SKINS) {
      const unlocked = save.unlockedSkins.includes(skin.id);
      const selected = save.selectedSkin === skin.id;
      const prog = skin.checkUnlock(save);
      const pct = Math.min(100, Math.round((prog.progress / Math.max(1, prog.target)) * 100));

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `skin-card ${unlocked ? 'unlocked' : 'locked'} ${selected ? 'selected' : ''}`;
      card.innerHTML = `
        <canvas class="skin-preview" width="120" height="64"></canvas>
        <div class="skin-meta">
          <div class="skin-title-row">
            <strong>${skin.name}</strong>
            <span class="skin-status">${selected ? 'EQUIPPED' : unlocked ? 'SELECT' : 'LOCKED'}</span>
          </div>
          <p class="skin-tagline">${skin.tagline}</p>
          ${
            unlocked
              ? ''
              : `<div class="skin-unlock-req">${skin.unlockText} (${
                  prog.isPercent ? `${prog.progress}%` : `${prog.progress}/${prog.target}`
                })</div>
                 <div class="mini-progress"><span style="width:${pct}%"></span></div>`
          }
        </div>
      `;

      const previewCanvas = card.querySelector('.skin-preview');
      const pctx = previewCanvas.getContext('2d');
      pctx.save();
      pctx.translate(66, 32);
      drawShipGeometry(pctx, skin, 1.2, 1.35, false);
      pctx.restore();

      card.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playClick();
        if (unlocked) {
          this.storage.setSelectedSkin(skin.id);
          this._renderHangar();
        }
      });

      this.el.hangarGrid.appendChild(card);
    }
  }

  _renderAchievements() {
    const list = this.achievements.getList();
    const unlockedCount = list.filter((a) => a.unlocked).length;
    this.el.achievementsCount.textContent = `${unlockedCount} / ${list.length} Unlocked`;
    this.el.achievementsList.innerHTML = '';

    for (const ach of list) {
      const pct = Math.min(100, Math.round((ach.current / Math.max(1, ach.target)) * 100));
      const row = document.createElement('div');
      row.className = `ach-row ${ach.unlocked ? 'unlocked' : 'locked'}`;
      row.innerHTML = `
        <div class="ach-icon">${ach.icon}</div>
        <div class="ach-body">
          <div class="ach-top">
            <strong>${ach.title}</strong>
            <span class="ach-badge">${ach.unlocked ? 'UNLOCKED' : `${ach.current}/${ach.target}`}</span>
          </div>
          <p>${ach.description}</p>
          <div class="mini-progress"><span style="width:${pct}%"></span></div>
        </div>
      `;
      this.el.achievementsList.appendChild(row);
    }
  }

  updateOrientationHint() {
    if (!this.el.rotateOverlay) return;
    const isNarrowPortrait =
      window.innerHeight > window.innerWidth &&
      window.innerWidth < 760 &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    const shouldShow = isNarrowPortrait && !this.portraitDismissed;
    this.el.rotateOverlay.classList.toggle('hidden', !shouldShow);
  }
}
