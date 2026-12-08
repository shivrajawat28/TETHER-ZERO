/**
 * Official CrazyGames HTML5 SDK v3 Readiness Wrapper.
 * - Safe no-op locally and during Basic Launch (zero external network requests, no fake ads).
 * - Implements documented SDK v3 methods: init, loadingStart/Stop, gameplayStart/Stop,
 *   happytime, settings.muteAudio / addSettingsChangeListener, and requestAd callbacks.
 * - Supports local `?muteAudio=true` testing per CrazyGames documentation.
 */

export class CrazyGamesBridge {
  constructor() {
    this.sdk = null;
    this.initialized = false;
    this.gameplayActive = false;
    this.platformMute = false;
    this._settingsCallbacks = new Set();
    this._settingsListener = null;
  }

  _checkUrlMuteFlag() {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('muteAudio') === 'true';
    } catch {
      return false;
    }
  }

  async init() {
    this.platformMute = this._checkUrlMuteFlag();

    try {
      if (window.CrazyGames && window.CrazyGames.SDK) {
        await window.CrazyGames.SDK.init();
        this.sdk = window.CrazyGames.SDK;
        this.initialized = true;

        if (this.sdk.game?.settings?.muteAudio) {
          this.platformMute = true;
        }

        if (typeof this.sdk.game?.addSettingsChangeListener === 'function') {
          this._settingsListener = (newSettings) => {
            if (typeof newSettings?.muteAudio === 'boolean') {
              this.platformMute = newSettings.muteAudio || this._checkUrlMuteFlag();
              this._notifySettings();
            }
          };
          this.sdk.game.addSettingsChangeListener(this._settingsListener);
        }
      }
    } catch {
      this.sdk = null;
      this.initialized = false;
    }

    this._notifySettings();
  }

  onPlatformMuteChange(cb) {
    this._settingsCallbacks.add(cb);
    cb(this.platformMute);
  }

  _notifySettings() {
    for (const cb of this._settingsCallbacks) {
      try {
        cb(this.platformMute);
      } catch {
        // Ignore callback errors
      }
    }
  }

  loadingStart() {
    try {
      this.sdk?.game?.loadingStart();
    } catch {
      // Safe no-op
    }
  }

  loadingStop() {
    try {
      this.sdk?.game?.loadingStop();
    } catch {
      // Safe no-op
    }
  }

  gameplayStart() {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      this.sdk?.game?.gameplayStart();
    } catch {
      // Safe no-op
    }
  }

  gameplayStop() {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      this.sdk?.game?.gameplayStop();
    } catch {
      // Safe no-op
    }
  }

  happytime() {
    try {
      this.sdk?.game?.happytime();
    } catch {
      // Safe no-op
    }
  }

  /**
   * Ready-to-use Full Launch midgame/rewarded ad lifecycle wrapper.
   * Locally or in Basic Launch (when SDK ad module is absent), safely completes immediately.
   */
  requestAd(type = 'midgame', { onAdStart, onAdComplete } = {}) {
    if (!this.sdk?.ad?.requestAd) {
      onAdComplete?.(false);
      return;
    }
    try {
      this.sdk.ad.requestAd(type, {
        adStarted: () => {
          onAdStart?.();
        },
        adFinished: () => {
          onAdComplete?.(true);
        },
        adError: () => {
          onAdComplete?.(false);
        },
      });
    } catch {
      onAdComplete?.(false);
    }
  }

  destroy() {
    try {
      if (this._settingsListener && this.sdk?.game?.removeSettingsChangeListener) {
        this.sdk.game.removeSettingsChangeListener(this._settingsListener);
      }
    } catch {
      // Safe no-op
    }
    this._settingsCallbacks.clear();
  }
}
