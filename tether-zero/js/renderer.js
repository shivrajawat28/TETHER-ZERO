/**
 * Canvas 2D renderer for TETHER ZERO.
 * Maintains fixed 1280x720 logical coordinates with capped DPR scaling.
 */

import { ARENA } from './physics.js';
import { drawShipGeometry } from './skins.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dpr = 1;
    this.stars = this._createStarfield();
    this.touchRipples = [];
    this.sprites = this._bakeGlowSprites();
    this.resize();
  }

  _bakeGlowSprites() {
    const makeGlow = (radius, stops) => {
      const c = document.createElement('canvas');
      c.width = radius * 2;
      c.height = radius * 2;
      const gctx = c.getContext('2d');
      const g = gctx.createRadialGradient(radius, radius, 2, radius, radius, radius);
      for (const [offset, color] of stops) {
        g.addColorStop(offset, color);
      }
      gctx.fillStyle = g;
      gctx.fillRect(0, 0, c.width, c.height);
      return c;
    };

    return {
      nebulaCyan: makeGlow(360, [
        [0, 'rgba(34, 211, 238, 0.11)'],
        [0.5, 'rgba(37, 99, 235, 0.05)'],
        [1, 'rgba(0, 0, 0, 0)'],
      ]),
      nebulaMagenta: makeGlow(340, [
        [0, 'rgba(192, 38, 211, 0.10)'],
        [0.55, 'rgba(88, 28, 135, 0.04)'],
        [1, 'rgba(0, 0, 0, 0)'],
      ]),
      anchorCyan: makeGlow(46, [
        [0, 'rgba(0, 240, 255, 0.9)'],
        [0.45, 'rgba(0, 240, 255, 0.32)'],
        [1, 'rgba(0, 0, 0, 0)'],
      ]),
      anchorMagenta: makeGlow(46, [
        [0, 'rgba(232, 121, 249, 0.9)'],
        [0.45, 'rgba(232, 121, 249, 0.32)'],
        [1, 'rgba(0, 0, 0, 0)'],
      ]),
      anchorWhite: makeGlow(46, [
        [0, 'rgba(255, 255, 255, 0.95)'],
        [0.45, 'rgba(0, 240, 255, 0.38)'],
        [1, 'rgba(0, 0, 0, 0)'],
      ]),
      orb: makeGlow(26, [
        [0, 'rgba(255, 255, 255, 0.95)'],
        [0.35, 'rgba(56, 189, 248, 0.58)'],
        [1, 'rgba(56, 189, 248, 0)'],
      ]),
      shipHalo: makeGlow(32, [
        [0, 'rgba(0, 240, 255, 0.24)'],
        [1, 'rgba(0, 0, 0, 0)'],
      ]),
    };
  }

  _createStarfield() {
    const layers = [
      { count: 55, speed: 0.08, minSize: 0.8, maxSize: 1.5, alpha: 0.38 },
      { count: 40, speed: 0.2, minSize: 1.2, maxSize: 2.2, alpha: 0.62 },
      { count: 24, speed: 0.42, minSize: 1.8, maxSize: 2.8, alpha: 0.88 },
    ];
    const all = [];
    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        const tintRoll = Math.random();
        const color =
          tintRoll < 0.68 ? '#e2f1ff' : tintRoll < 0.86 ? '#67e8f9' : '#e879f9';
        all.push({
          x: Math.random() * ARENA.WIDTH,
          y: Math.random() * ARENA.HEIGHT,
          size: layer.minSize + Math.random() * (layer.maxSize - layer.minSize),
          speed: layer.speed,
          alpha: layer.alpha * (0.6 + Math.random() * 0.4),
          twinklePhase: Math.random() * Math.PI * 2,
          color,
        });
      }
    }
    return all;
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(ARENA.WIDTH * this.dpr);
    this.canvas.height = Math.round(ARENA.HEIGHT * this.dpr);
  }

  addTouchRipple(normX, normY) {
    if (this.touchRipples.length > 8) this.touchRipples.shift();
    this.touchRipples.push({
      x: normX * ARENA.WIDTH,
      y: normY * ARENA.HEIGHT,
      life: 0.45,
      maxLife: 0.45,
    });
  }

  render(state) {
    const ctx = this.ctx;
    const {
      world,
      ship,
      skin,
      cameraX,
      time,
      shakeX,
      shakeY,
      targetAnchor,
      particles,
      showTutorial,
      tetherCount,
      inputHeld,
      mode,
    } = state;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Deep-space background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, ARENA.HEIGHT);
    bgGrad.addColorStop(0, '#04060d');
    bgGrad.addColorStop(0.5, '#070b1a');
    bgGrad.addColorStop(1, '#04050b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, ARENA.WIDTH, ARENA.HEIGHT);

    // Subtle drifting nebula glows (parallax)
    this._renderNebulae(ctx, cameraX, time);

    // 2. Parallax Starfield
    this._renderStars(ctx, cameraX, time);

    // Apply camera & screen shake for world entities
    ctx.save();
    ctx.translate(-cameraX + shakeX, shakeY);

    // 3. Containment plasma rails (top & bottom boundaries)
    this._renderBoundaries(ctx, cameraX, ship, time);

    // 4. Anchors & capture rings
    this._renderAnchors(ctx, world.anchors, ship, targetAnchor, cameraX, time);

    // 5. Laser barriers
    this._renderLasers(ctx, world.lasers, cameraX, time);

    // 6. Energy orbs
    this._renderOrbs(ctx, world.orbs, cameraX, time);

    // 7. Asteroids
    this._renderAsteroids(ctx, world.asteroids, cameraX);

    // 8. Active Tether beam
    if (ship.alive && ship.tetheredAnchor) {
      this._renderTetherLine(ctx, ship, ship.tetheredAnchor, time);
    }

    // 9. Particles, trails, rings, and score popups
    particles.render(ctx, cameraX);

    // 10. Player Ship
    if (ship.alive) {
      this._renderShip(ctx, ship, skin, time, state.outOfRangeTimer || 0);
    }

    // 11. In-world onboarding hint for first 10 seconds
    if (mode === 'playing' && showTutorial && tetherCount < 2) {
      this._renderTutorialPrompt(ctx, cameraX, ship, targetAnchor, inputHeld, time);
    }

    ctx.restore();

    // 12. Screen-space touch feedback ripples
    this._renderTouchRipples(ctx, state.dt || 0.016);

    ctx.restore();
  }

  _renderNebulae(ctx, cameraX, time) {
    const offset1 = -((cameraX * 0.04) % (ARENA.WIDTH + 600));
    const offset2 = -((cameraX * 0.07) % (ARENA.WIDTH + 700));

    const cx1 = ARENA.WIDTH * 0.65 + offset1 * 0.2;
    const cy1 = ARENA.HEIGHT * 0.28;
    ctx.drawImage(this.sprites.nebulaCyan, cx1 - 360, cy1 - 360);

    const cx2 = ARENA.WIDTH * 0.32 + offset2 * 0.15;
    const cy2 = ARENA.HEIGHT * 0.74;
    ctx.save();
    ctx.globalAlpha = 0.85 + Math.sin(time * 0.6) * 0.15;
    ctx.drawImage(this.sprites.nebulaMagenta, cx2 - 340, cy2 - 340);
    ctx.restore();
  }

  _renderStars(ctx, cameraX, time) {
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      let sx = (s.x - cameraX * s.speed) % ARENA.WIDTH;
      if (sx < 0) sx += ARENA.WIDTH;
      const twinkle = 0.72 + 0.28 * Math.sin(time * 2.4 + s.twinklePhase);
      ctx.globalAlpha = s.alpha * twinkle;
      ctx.fillStyle = s.color;
      ctx.fillRect(sx, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  _renderBoundaries(ctx, cameraX, ship, time) {
    const startX = cameraX - 20;
    const endX = cameraX + ARENA.WIDTH + 20;
    const nearTop = ship.y < 110 ? (110 - ship.y) / 76 : 0;
    const nearBot = ship.y > ARENA.HEIGHT - 110 ? (ship.y - (ARENA.HEIGHT - 110)) / 76 : 0;

    const drawRail = (y, proximity, flip) => {
      const grad = ctx.createLinearGradient(0, y, 0, y + (flip ? -26 : 26));
      grad.addColorStop(0, `rgba(244, 63, 94, ${0.28 + proximity * 0.45})`);
      grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(startX, flip ? y - 26 : y, ARENA.WIDTH + 40, 26);

      ctx.strokeStyle = `rgba(251, 113, 133, ${0.48 + proximity * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
      ctx.stroke();

      // Scrolling chevron markers
      ctx.strokeStyle = `rgba(251, 113, 133, ${0.25 + 0.12 * Math.sin(time * 5)})`;
      ctx.lineWidth = 1.5;
      const step = 90;
      const firstTick = Math.floor(startX / step) * step;
      ctx.beginPath();
      for (let tx = firstTick; tx < endX; tx += step) {
        ctx.moveTo(tx, y);
        ctx.lineTo(tx + 16, y + (flip ? 7 : -7));
      }
      ctx.stroke();
    };

    drawRail(ARENA.SAFE_TOP - 8, nearTop, false);
    drawRail(ARENA.SAFE_BOTTOM + 8, nearBot, true);
  }

  _renderAnchors(ctx, anchors, ship, targetAnchor, cameraX, time) {
    const minX = cameraX - 320;
    const maxX = cameraX + ARENA.WIDTH + 320;

    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      if (a.x < minX || a.x > maxX) continue;

      const isTethered = ship.tetheredAnchor && ship.tetheredAnchor.id === a.id;
      const isTarget = !isTethered && targetAnchor && targetAnchor.id === a.id;
      const baseColor = a.isMoving ? '#e879f9' : '#00f0ff';

      // Moving anchor rail track
      if (a.isMoving) {
        ctx.save();
        ctx.strokeStyle = 'rgba(232, 121, 249, 0.22)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        if (a.moveAxis === 'circle') {
          ctx.arc(a.baseX, a.baseY, a.moveAmp, 0, Math.PI * 2);
        } else {
          ctx.moveTo(a.baseX, a.baseY - a.moveAmp);
          ctx.lineTo(a.baseX, a.baseY + a.moveAmp);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Outer capture radius indicator
      ctx.save();
      ctx.strokeStyle = isTethered
        ? 'rgba(0, 240, 255, 0.42)'
        : isTarget
        ? 'rgba(103, 232, 249, 0.5)'
        : 'rgba(148, 163, 184, 0.19)';
      ctx.lineWidth = isTarget || isTethered ? 2 : 1.2;
      if (!isTethered) ctx.setLineDash([7, 9]);
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.captureRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Perfect release guide arc while tethered
      if (isTethered) {
        const arcAngle = ship.orbitDir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        ctx.save();
        ctx.strokeStyle = ship.perfectWindow
          ? 'rgba(250, 204, 21, 0.9)'
          : 'rgba(250, 204, 21, 0.34)';
        ctx.lineWidth = ship.perfectWindow ? 4.5 : 2.5;
        ctx.beginPath();
        ctx.arc(a.x, a.y, ship.orbitRadius, arcAngle - 0.44, arcAngle + 0.44);
        ctx.stroke();
        ctx.restore();
      }

      // Target lock-on rotating brackets
      if (isTarget) {
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(time * 2.2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        for (let q = 0; q < 4; q++) {
          ctx.rotate(Math.PI * 0.5);
          ctx.beginPath();
          ctx.arc(0, 0, 28, -0.35, 0.35);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Anchor core glow & geometric pylon (cached sprite)
      ctx.save();
      ctx.translate(a.x, a.y);
      const glowRadius = isTethered ? 46 : 34;
      const glowSprite = isTethered
        ? this.sprites.anchorWhite
        : a.isMoving
        ? this.sprites.anchorMagenta
        : this.sprites.anchorCyan;
      ctx.drawImage(glowSprite, -glowRadius, -glowRadius, glowRadius * 2, glowRadius * 2);

      ctx.rotate(time * (isTethered ? 3.5 : 1.4));
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const r = k % 2 === 0 ? 15 : 11;
        if (k === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fillStyle = '#071324';
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isTethered ? '#ffffff' : baseColor;
      ctx.beginPath();
      ctx.arc(0, 0, isTethered ? 5.5 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _renderTetherLine(ctx, ship, anchor, time) {
    ctx.save();
    const beamColor = ship.perfectWindow ? '#fde047' : '#00f0ff';

    // Outer energy glow
    ctx.strokeStyle = ship.perfectWindow ? 'rgba(250, 204, 21, 0.35)' : 'rgba(0, 240, 255, 0.32)';
    ctx.lineWidth = 9 + Math.sin(time * 30) * 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(ship.x, ship.y);
    ctx.stroke();

    // Inner bright core
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(ship.x, ship.y);
    ctx.stroke();

    // Subtle sinusoidal energy wave along tether
    const dx = ship.x - anchor.x;
    const dy = ship.y - anchor.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.strokeStyle = beamColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const segs = 14;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const env = Math.sin(t * Math.PI);
      const wave = Math.sin(t * 14 - time * 26) * 5 * env;
      const px = anchor.x + dx * t + nx * wave;
      const py = anchor.y + dy * t + ny * wave;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  _renderOrbs(ctx, orbs, cameraX, time) {
    const minX = cameraX - 80;
    const maxX = cameraX + ARENA.WIDTH + 80;

    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      if (o.collected || o.x < minX || o.x > maxX) continue;

      ctx.save();
      ctx.translate(o.x, o.y);

      const pulse = 1 + Math.sin(time * 5 + o.phase) * 0.14;
      const glowR = 24 * pulse;
      ctx.drawImage(this.sprites.orb, -glowR, -glowR, glowR * 2, glowR * 2);

      ctx.rotate(time * 2.5 + o.phase);
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(8, 0);
      ctx.lineTo(0, 10);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  _renderAsteroids(ctx, asteroids, cameraX) {
    const minX = cameraX - 100;
    const maxX = cameraX + ARENA.WIDTH + 100;

    for (let i = 0; i < asteroids.length; i++) {
      const ast = asteroids[i];
      if (ast.x < minX || ast.x > maxX) continue;

      ctx.save();
      ctx.translate(ast.x, ast.y);
      ctx.rotate(ast.rot);

      ctx.fillStyle = '#252d46';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let v = 0; v < ast.verts.length; v++) {
        const pt = ast.verts[v];
        const px = Math.cos(pt.angle) * ast.radius * pt.r;
        const py = Math.sin(pt.angle) * ast.radius * pt.r;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // High-contrast neon hazard rim highlight for instant readability
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let v = 0; v < Math.ceil(ast.verts.length * 0.55); v++) {
        const pt = ast.verts[v];
        const px = Math.cos(pt.angle) * ast.radius * pt.r * 0.92;
        const py = Math.sin(pt.angle) * ast.radius * pt.r * 0.92;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Inner crater & facet ridge
      ctx.fillStyle = 'rgba(11, 16, 30, 0.88)';
      ctx.beginPath();
      ctx.arc(-ast.radius * 0.22, ast.radius * 0.14, ast.radius * 0.24, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  _renderLasers(ctx, lasers, cameraX, time) {
    const minX = cameraX - 100;
    const maxX = cameraX + ARENA.WIDTH + 100;

    for (let i = 0; i < lasers.length; i++) {
      const l = lasers[i];
      if (Math.max(l.x1, l.x2) < minX || Math.min(l.x1, l.x2) > maxX) continue;

      ctx.save();
      if (l.active) {
        // Lethal plasma beam
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.36)';
        ctx.lineWidth = 18 + Math.sin(time * 40) * 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();

        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();
      } else if (l.warning) {
        // Telegraph charge-up beam
        const blink = 0.35 + 0.5 * Math.abs(Math.sin(time * 22));
        ctx.strokeStyle = `rgba(251, 146, 60, ${blink})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Standby emitter faint guide
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 10]);
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Emitter nodes
      for (const [ex, ey] of [
        [l.x1, l.y1],
        [l.x2, l.y2],
      ]) {
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = l.active ? '#f43f5e' : l.warning ? '#fb923c' : '#64748b';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(ex, ey, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = l.active ? '#ffffff' : l.warning ? '#fb923c' : '#475569';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _renderShip(ctx, ship, skin, time, outOfRangeTimer = 0) {
    ctx.save();
    ctx.translate(ship.x, ship.y);

    // Subtle invulnerability flicker after boundary shock
    if (ship.invulnTimer > 0 && Math.floor(time * 18) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    // Out-of-range tether attempt sonar cue
    if (outOfRangeTimer > 0) {
      const prog = 1 - outOfRangeTimer / 0.36;
      ctx.save();
      ctx.globalAlpha = (1 - prog) * 0.72;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 22 + prog * 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ambient ship halo (cached sprite)
    ctx.drawImage(this.sprites.shipHalo, -32, -32);

    // Perfect Release speed-streak flare
    if (ship.boostTimer > 0) {
      const bAlpha = Math.min(1, ship.boostTimer / 0.42);
      ctx.save();
      ctx.rotate(ship.angle);
      ctx.globalAlpha = bAlpha * 0.78;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, -10);
      ctx.lineTo(-42 - bAlpha * 24, -10);
      ctx.moveTo(-14, 10);
      ctx.lineTo(-42 - bAlpha * 24, 10);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(ship.angle);
    drawShipGeometry(ctx, skin, time, 1, Boolean(ship.tetheredAnchor));
    ctx.restore();
  }

  _renderTutorialPrompt(ctx, cameraX, ship, targetAnchor, inputHeld, time) {
    const text = ship.tetheredAnchor
      ? 'RELEASE TO LAUNCH FORWARD!'
      : targetAnchor
      ? 'HOLD SPACE OR TOUCH TO TETHER'
      : 'APPROACH AN ORBITAL ANCHOR...';

    const alpha = 0.8 + Math.sin(time * 6) * 0.16;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 14px ui-sans-serif, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const px = cameraX + ARENA.WIDTH * 0.5;
    const py = 136;
    const width = ctx.measureText(text).width + 32;
    ctx.fillStyle = 'rgba(6, 12, 26, 0.78)';
    ctx.strokeStyle = ship.tetheredAnchor ? '#fde047' : inputHeld ? '#00f0ff' : '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px - width / 2, py - 16, width, 32, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.fillText(text, px, py + 5);
    ctx.restore();
  }

  _renderTouchRipples(ctx, dt) {
    for (let i = this.touchRipples.length - 1; i >= 0; i--) {
      const r = this.touchRipples[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.touchRipples.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.7;
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 12 + p * 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}
