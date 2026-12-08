/**
 * Unified Keyboard + Multitouch/Pointer Input Controller.
 * Binds gameplay touch/pointer input across the entire viewport (including letterbox
 * sidebars on wide phones) while ignoring interactive buttons and UI overlays.
 */

export class InputController {
  constructor(canvas, touchSurface, callbacks) {
    if (callbacks === undefined && touchSurface && typeof touchSurface.addEventListener !== 'function') {
      callbacks = touchSurface;
      touchSurface = document.getElementById('viewport') || canvas;
    }
    this.canvas = canvas;
    this.touchSurface = touchSurface || document.getElementById('viewport') || canvas;
    this.cb = callbacks;
    this.spaceHeld = false;
    this.activePointers = new Set();
    this._bindEvents();
  }

  isHeld() {
    return this.spaceHeld || this.activePointers.size > 0;
  }

  clearAllHolds() {
    const wasHeld = this.isHeld();
    this.spaceHeld = false;
    this.activePointers.clear();
    if (wasHeld && this.cb.onTetherRelease) {
      this.cb.onTetherRelease();
    }
  }

  _emitTetherChange(prevHeld, pointerEvent = null) {
    const nowHeld = this.isHeld();
    if (pointerEvent) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = Math.max(0.03, Math.min(0.97, (pointerEvent.clientX - rect.left) / rect.width));
        const ny = Math.max(0.04, Math.min(0.96, (pointerEvent.clientY - rect.top) / rect.height));
        if (this.cb.onTouchVisual) this.cb.onTouchVisual(nx, ny);
      }
    }
    if (!prevHeld && nowHeld) {
      this.cb.onTetherPress?.();
    } else if (prevHeld && !nowHeld) {
      this.cb.onTetherRelease?.();
    }
  }

  _isInteractiveTarget(target) {
    if (!target || typeof target.closest !== 'function') return false;
    return Boolean(target.closest('button, a, input, .overlay:not(.hidden), .rotate-overlay:not(.hidden)'));
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      this.cb.onUserGesture?.();

      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        const prev = this.isHeld();
        this.spaceHeld = true;
        this._emitTetherChange(prev);
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (!e.repeat) this.cb.onPauseToggle?.();
      } else if (e.code === 'KeyM') {
        if (!e.repeat) this.cb.onMuteToggle?.();
      } else if (e.code === 'Enter') {
        if (!e.repeat && this.cb.onStartOrRestart) {
          e.preventDefault();
          this.cb.onStartOrRestart();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        const prev = this.isHeld();
        this.spaceHeld = false;
        this._emitTetherChange(prev);
      }
    });

    // Pointer Events across the full viewport/stage for zero dead-zone mobile thumbs
    this.touchSurface.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if (this._isInteractiveTarget(e.target)) return;

      e.preventDefault();
      this.cb.onUserGesture?.();
      try {
        this.touchSurface.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
      const prev = this.isHeld();
      this.activePointers.add(e.pointerId);
      this._emitTetherChange(prev, e);
    });

    const handlePointerEnd = (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      const prev = this.isHeld();
      this.activePointers.delete(e.pointerId);
      this._emitTetherChange(prev);
    };

    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    this.touchSurface.addEventListener('lostpointercapture', handlePointerEnd);

    this.touchSurface.addEventListener('contextmenu', (e) => {
      if (!this._isInteractiveTarget(e.target)) e.preventDefault();
    });
    this.touchSurface.addEventListener(
      'touchstart',
      (e) => {
        if (!this._isInteractiveTarget(e.target)) e.preventDefault();
      },
      { passive: false }
    );
    this.touchSurface.addEventListener(
      'touchmove',
      (e) => {
        if (!this._isInteractiveTarget(e.target)) e.preventDefault();
      },
      { passive: false }
    );

    window.addEventListener('blur', () => {
      this.clearAllHolds();
    });
  }
}
