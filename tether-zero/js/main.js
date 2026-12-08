/**
 * Entry point for TETHER ZERO.
 * Wires storage, audio, renderer, input, achievements, UI, and game loop.
 */

import { StorageManager } from './storage.js';
import { AchievementManager } from './achievements.js';
import { AudioEngine } from './audio.js';
import { Renderer } from './renderer.js';
import { InputController } from './input.js';
import { UIManager } from './ui.js';
import { TetherZeroGame } from './game.js';
import { CrazyGamesBridge } from './crazygames-sdk-stub.js';
import { evaluateSkinUnlocks } from './skins.js';

async function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  const stage = document.getElementById('game-stage');

  const storage = new StorageManager();
  const achievements = new AchievementManager(storage);
  const audio = new AudioEngine(storage.getData().soundEnabled);
  const renderer = new Renderer(canvas);
  const ui = new UIManager({ storage, achievements, audio });
  const sdkBridge = new CrazyGamesBridge();

  sdkBridge.loadingStart();
  await sdkBridge.init();
  sdkBridge.onPlatformMuteChange((muted) => {
    audio.setForcedMute(muted);
    ui.syncSoundButtons(audio.isEffectivelyEnabled(), muted);
  });

  // Ensure any pre-earned skins are unlocked consistently on boot
  evaluateSkinUnlocks(storage);

  const game = new TetherZeroGame({
    renderer,
    audio,
    storage,
    achievements,
    ui,
    sdkBridge,
  });

  const toggleSound = () => {
    if (sdkBridge.platformMute) {
      ui.syncSoundButtons(false, true);
      ui.pushToast('Audio muted by platform settings', '🔇');
      return;
    }
    const next = !storage.getData().soundEnabled;
    storage.setSoundEnabled(next);
    audio.setEnabled(next);
    ui.syncSoundButtons(next, false);
  };

  ui.setHandlers({
    onStart: (mode) => game.startRun(mode),
    onRestart: () => game.restartRun(),
    onPause: () => game.pauseGame(),
    onResume: () => game.resumeGame(),
    onMenu: () => game.returnToMenu(),
    onToggleSound: toggleSound,
  });

  const viewport = document.getElementById('viewport') || stage;
  new InputController(canvas, viewport, {
    onUserGesture: () => audio.unlock(),
    onTetherPress: () => game.onTetherPress(),
    onTetherRelease: () => game.onTetherRelease(),
    onTouchVisual: (nx, ny) => renderer.addTouchRipple(nx, ny),
    onPauseToggle: () => {
      if (game.mode === 'playing') game.pauseGame();
      else if (game.mode === 'paused') game.resumeGame();
      else if (ui.activeModal) ui.closeModal();
    },
    onMuteToggle: toggleSound,
    onStartOrRestart: () => {
      if (ui.activeModal) {
        ui.closeModal();
        return;
      }
      if (game.mode === 'menu') game.startRun(ui.selectedMode);
      else if (game.mode === 'gameover') game.restartRun();
      else if (game.mode === 'paused') game.resumeGame();
    },
  });

  // Maintain strict 16:9 aspect ratio inside any viewport without stretching
  const fitStage = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const targetRatio = 16 / 9;
    let width = vw;
    let height = width / targetRatio;

    if (height > vh) {
      height = vh;
      width = height * targetRatio;
    }

    stage.style.width = `${Math.floor(width)}px`;
    stage.style.height = `${Math.floor(height)}px`;
    renderer.resize();
  };

  window.addEventListener('resize', fitStage);
  fitStage();

  ui.showMenu();
  sdkBridge.loadingStop();
  game.startLoop();

  // Expose lightweight read-only debug hook for automated QA verification
  window.__TETHER_ZERO__ = {
    getState: () => ({
      mode: game.mode,
      runType: game.runType,
      score: game.scoring.getDisplayScore(),
      elapsed: game.elapsed,
      multiplier: game.scoring.multiplier,
      energy: game.scoring.energyCollected,
      tethered: Boolean(game.ship.tetheredAnchor),
      ship: { x: game.ship.x, y: game.ship.y, vx: game.ship.vx, vy: game.ship.vy },
      anchorsCount: game.world.anchors.length,
      asteroidsCount: game.world.asteroids.length,
      lasersCount: game.world.lasers.length,
      soundEnabled: storage.getData().soundEnabled,
      bestScore: storage.getData().bestScore,
    }),
  };
}

bootstrap();
