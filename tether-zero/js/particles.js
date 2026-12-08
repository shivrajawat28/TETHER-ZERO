/**
 * Lightweight, bounded-memory particle, shockwave, trail, and floating text system.
 */

const MAX_PARTICLES = 360;
const MAX_RINGS = 32;
const MAX_POPUPS = 32;
const MAX_TRAIL = 34;

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.trail = [];
  }

  clear() {
    this.particles.length = 0;
    this.rings.length = 0;
    this.popups.length = 0;
    this.trail.length = 0;
  }

  pushTrail(x, y, vx, vy, color) {
    if (this.trail.length >= MAX_TRAIL) {
      this.trail.shift();
    }
    this.trail.push({
      x,
      y,
      vx,
      vy,
      color,
      life: 0.34,
      maxLife: 0.34,
    });
  }

  emitBurst(x, y, count, color, minSpeed = 55, maxSpeed = 210, size = 3, life = 0.45) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: size * (0.7 + Math.random() * 0.65),
        color,
        life: life * (0.75 + Math.random() * 0.45),
        maxLife: life,
        drag: 2.8,
      });
    }
  }

  emitExplosion(x, y, primaryColor = '#00f0ff') {
    this.emitBurst(x, y, 36, '#ffffff', 90, 380, 3.6, 0.7);
    this.emitBurst(x, y, 30, primaryColor, 70, 320, 4.4, 0.85);
    this.emitBurst(x, y, 22, '#f43f5e', 50, 260, 4.8, 0.9);
    this.emitRing(x, y, 14, 145, '#ffffff', 0.45, 4);
    this.emitRing(x, y, 10, 195, primaryColor, 0.6, 3);
  }

  emitRing(x, y, startRadius, endRadius, color, life = 0.38, lineWidth = 2.5) {
    if (this.rings.length >= MAX_RINGS) {
      this.rings.shift();
    }
    this.rings.push({
      x,
      y,
      startRadius,
      endRadius,
      color,
      life,
      maxLife: life,
      lineWidth,
    });
  }

  emitPopup(x, y, text, color = '#00f0ff', scale = 1) {
    if (this.popups.length >= MAX_POPUPS) {
      this.popups.shift();
    }
    this.popups.push({
      x,
      y,
      vy: -56,
      text,
      color,
      scale,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  update(dt) {
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const t = this.trail[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.trail.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= Math.exp(-1.8 * dt);
    }
  }

  render(ctx, cameraX = 0) {
    // Engine ribbon trail
    if (this.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < this.trail.length; i++) {
        const a = this.trail[i - 1];
        const b = this.trail[i];
        const alpha = Math.max(0, b.life / b.maxLife) * 0.65;
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(1.2, (b.life / b.maxLife) * 5.2);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Shockwave rings
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      const progress = 1 - r.life / r.maxLife;
      const radius = r.startRadius + (r.endRadius - r.startRadius) * (1 - Math.pow(1 - progress, 2));
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth * (1 - progress * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating score popups (clamped inside visible safe HUD bounds so they never clip)
    const minPopX = cameraX + 108;
    const maxPopX = cameraX + 1280 - 108;
    for (let i = 0; i < this.popups.length; i++) {
      const pop = this.popups[i];
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      const drawX = Math.max(minPopX, Math.min(maxPopX, pop.x));
      const drawY = Math.max(96, Math.min(676, pop.y));
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `800 ${Math.round(16 * pop.scale)}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4, 8, 18, 0.88)';
      ctx.strokeText(pop.text, drawX, drawY);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, drawX, drawY);
      ctx.restore();
    }
  }
}
