/**
 * Progressive difficulty curve (0-15s through 120s+) and guaranteed-survivable
 * procedural sector generator supporting deterministic Daily Challenge seeds.
 */

import { ARENA, clamp, pointToSegmentDist } from './physics.js';

export const DIFFICULTY_TIERS = [
  { minTime: 0, id: 1, name: 'SECTOR I: CALIBRATION' },
  { minTime: 15, id: 2, name: 'SECTOR II: ACCELERATION' },
  { minTime: 30, id: 3, name: 'SECTOR III: DRIFT ANCHORS' },
  { minTime: 45, id: 4, name: 'SECTOR IV: LASER GRID' },
  { minTime: 60, id: 5, name: 'SECTOR V: ORBITAL CHAINS' },
  { minTime: 90, id: 6, name: 'SECTOR VI: VOID GAUNTLET' },
  { minTime: 120, id: 7, name: 'SECTOR VII: EVENT HORIZON' },
];

export function getDifficultyProfile(elapsed, multiplier = 1) {
  let tier = DIFFICULTY_TIERS[0];
  for (let i = DIFFICULTY_TIERS.length - 1; i >= 0; i--) {
    if (elapsed >= DIFFICULTY_TIERS[i].minTime) {
      tier = DIFFICULTY_TIERS[i];
      break;
    }
  }

  // Smooth progressive ramp + modest performance pressure from high combos
  const timeFactor = clamp(elapsed / 140, 0, 1.12);
  const perfBonus = clamp((multiplier - 1) * 0.012, 0, 0.12);
  const intensity = clamp(timeFactor + perfBonus * Math.min(1, elapsed / 20), 0, 1.22);

  const cruiseSpeed = 275 + intensity * 205; // 275 px/s -> ~525 px/s at 120s+
  const captureRadius = clamp(286 - intensity * 36, 242, 286);

  return {
    tier,
    intensity,
    cruiseSpeed,
    captureRadius,
    movingAnchorChance: elapsed < 30 ? 0 : clamp((elapsed - 28) / 70, 0.25, 0.65),
    laserChance: elapsed < 45 ? 0 : clamp((elapsed - 43) / 65, 0.28, 0.65),
    multiAnchorChance: elapsed < 60 ? 0 : clamp((elapsed - 58) / 55, 0.25, 0.55),
    asteroidsPerChunk:
      elapsed < 15
        ? 1
        : elapsed < 30
        ? 2
        : elapsed < 60
        ? 3
        : elapsed < 90
        ? 4
        : 5,
    asteroidSpeedScale: elapsed < 15 ? 0.25 : clamp(0.4 + intensity * 0.8, 0.4, 1.35),
    corridorClearance: clamp(106 - intensity * 30, 72, 106),
  };
}

function createPolygonOffsets(rng, vertexCount, minRatio = 0.74, maxRatio = 1.1) {
  const verts = [];
  for (let i = 0; i < vertexCount; i++) {
    const angle = (i / vertexCount) * Math.PI * 2;
    const r = rng.range(minRatio, maxRatio);
    verts.push({ angle, r });
  }
  return verts;
}

export class SectorGenerator {
  constructor(rng) {
    this.rng = rng;
    this.nextId = 1;
    this.frontierX = 420;
    this.prevAnchorX = 160;
    this.prevSafeY = ARENA.HEIGHT * 0.5;
    this.chunkCount = 0;
  }

  reset(rng) {
    this.rng = rng;
    this.nextId = 1;
    this.frontierX = 420;
    this.prevAnchorX = 160;
    this.prevSafeY = ARENA.HEIGHT * 0.5;
    this.chunkCount = 0;
  }

  ensureGenerated(cameraX, elapsed, multiplier, world) {
    const generateUntilX = cameraX + ARENA.WIDTH + 950;
    while (this.frontierX < generateUntilX) {
      this._generateChunk(elapsed, multiplier, world);
    }
  }

  _generateChunk(elapsed, multiplier, world) {
    const profile = getDifficultyProfile(elapsed, multiplier);
    const rng = this.rng;
    this.chunkCount += 1;

    const isIntro = this.chunkCount <= 2;

    // Keep consecutive anchor horizontal spacing fluid and always reachable (300-415px)
    const minAnchorX = Math.max(this.frontierX + 90, this.prevAnchorX + 295);
    const maxAnchorX = Math.max(
      minAnchorX + 45,
      this.prevAnchorX + (isIntro ? 340 : 395 + profile.intensity * 35)
    );
    const anchorX = rng.range(minAnchorX, maxAnchorX);

    const anchorY = isIntro
      ? this.chunkCount === 1
        ? 290
        : 430
      : clamp(this.prevSafeY + rng.range(-165, 165), 145, ARENA.HEIGHT - 145);

    const isMoving = !isIntro && rng.chance(profile.movingAnchorChance);
    const moveAxis = rng.chance(0.8) ? 'y' : 'circle';
    const moveAmp = isMoving ? rng.range(36, 72) : 0;
    const moveSpeed = isMoving ? rng.range(1.35, 2.2) : 0;

    const mainAnchor = {
      id: this.nextId++,
      x: anchorX,
      y: anchorY,
      baseX: anchorX,
      baseY: anchorY,
      captureRadius: profile.captureRadius,
      minRadius: 62,
      maxRadius: 235,
      isMoving,
      moveAxis,
      moveAmp,
      moveSpeed,
      phase: rng.range(0, Math.PI * 2),
      activatedAt: 0,
      releaseCooldown: 0,
      tetherCount: 0,
    };

    const chunkAnchors = [mainAnchor];
    world.anchors.push(mainAnchor);

    let exitAnchor = mainAnchor;
    let chunkEndX = anchorX + rng.range(240, 295) + profile.intensity * 40;

    // Optional chained second anchor in Sector V+ (60s+)
    if (!isIntro && rng.chance(profile.multiAnchorChance)) {
      const chainX = anchorX + rng.range(245, 310);
      const chainY = clamp(
        anchorY + (anchorY > ARENA.HEIGHT * 0.5 ? -rng.range(115, 175) : rng.range(115, 175)),
        145,
        ARENA.HEIGHT - 145
      );
      const chainAnchor = {
        id: this.nextId++,
        x: chainX,
        y: chainY,
        baseX: chainX,
        baseY: chainY,
        captureRadius: profile.captureRadius,
        minRadius: 62,
        maxRadius: 235,
        isMoving: rng.chance(profile.movingAnchorChance * 0.65),
        moveAxis: 'y',
        moveAmp: rng.range(28, 54),
        moveSpeed: rng.range(1.35, 2.05),
        phase: rng.range(0, Math.PI * 2),
        activatedAt: 0,
        releaseCooldown: 0,
        tetherCount: 0,
      };
      world.anchors.push(chainAnchor);
      chunkAnchors.push(chainAnchor);
      exitAnchor = chainAnchor;
      chunkEndX = chainX + rng.range(240, 290);
    }

    // Place Energy Orbs along the natural swing/launch arc
    const orbCount = isIntro ? 2 : rng.int(1, 3);
    for (let i = 0; i < orbCount; i++) {
      const t = (i + 1) / (orbCount + 1);
      const orbX = anchorX + 95 + t * Math.max(90, chunkEndX - anchorX - 115);
      const offsetSign = anchorY < ARENA.HEIGHT * 0.5 ? 1 : -1;
      const orbY = clamp(
        anchorY + offsetSign * rng.range(34, 96) + Math.sin(t * Math.PI) * 24,
        90,
        ARENA.HEIGHT - 90
      );
      world.orbs.push({
        id: this.nextId++,
        x: orbX,
        y: orbY,
        baseY: orbY,
        radius: 12,
        phase: rng.range(0, Math.PI * 2),
        collected: false,
      });
    }

    // Safe spline across chunk
    const safeStartX = this.frontierX - 50;
    const safeStartY = this.prevSafeY;
    const safeMidX = (anchorX + exitAnchor.x) * 0.5;
    const safeMidY = clamp(
      anchorY + (anchorY > ARENA.HEIGHT * 0.5 ? -80 : 80),
      115,
      ARENA.HEIGHT - 115
    );
    const safeEndX = chunkEndX;
    const safeEndY = clamp(
      exitAnchor.y + (exitAnchor.y > ARENA.HEIGHT * 0.5 ? -56 : 56),
      125,
      ARENA.HEIGHT - 125
    );

    // Spawn asteroids strictly outside anchor movement envelopes (using vertical patrol only)
    const asteroidTarget = isIntro ? 1 : profile.asteroidsPerChunk;
    for (let i = 0; i < asteroidTarget; i++) {
      for (let attempt = 0; attempt < 14; attempt++) {
        const ax = rng.range(this.frontierX + 35, chunkEndX - 85);
        const ay = rng.range(78, ARENA.HEIGHT - 78);
        const radius = rng.range(20, 36);
        const patrolAmp = isIntro ? 0 : rng.range(18, 46);
        const minY = clamp(ay - patrolAmp, ARENA.SAFE_TOP + radius + 12, ARENA.HEIGHT - 120);
        const maxY = clamp(ay + patrolAmp, minY, ARENA.SAFE_BOTTOM - radius - 12);

        // Keep entire patrol sweep clear of every nearby anchor's full movement envelope
        let blocked = false;
        for (let k = Math.max(0, world.anchors.length - 5); k < world.anchors.length; k++) {
          const anc = world.anchors[k];
          const horizClear = 115 + (anc.moveAxis === 'circle' ? anc.moveAmp * 0.6 : 0) + radius;
          if (Math.abs(ax - anc.baseX) < horizClear) {
            const ancTop = anc.baseY - anc.moveAmp - 108 - radius;
            const ancBot = anc.baseY + anc.moveAmp + 108 + radius;
            if (!(maxY < ancTop || minY > ancBot)) {
              blocked = true;
              break;
            }
          }
        }
        if (blocked) continue;

        // Keep guaranteed safe corridor clear
        const d1 = pointToSegmentDist(ax, ay, safeStartX, safeStartY, safeMidX, safeMidY);
        const d2 = pointToSegmentDist(ax, ay, safeMidX, safeMidY, safeEndX, safeEndY);
        if (Math.min(d1, d2) < profile.corridorClearance + radius) {
          continue;
        }

        // Avoid overlapping existing asteroids
        for (let j = Math.max(0, world.asteroids.length - 8); j < world.asteroids.length; j++) {
          const other = world.asteroids[j];
          if (Math.hypot(ax - other.x, ay - other.y) < radius + other.radius + 46) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        const vyMag = isIntro ? 0 : rng.range(24, 54) * profile.asteroidSpeedScale;
        world.asteroids.push({
          id: this.nextId++,
          x: ax,
          y: ay,
          vx: 0,
          vy: (rng.chance(0.5) ? 1 : -1) * vyMag,
          minY,
          maxY,
          radius,
          rot: rng.range(0, Math.PI * 2),
          rotSpeed: rng.range(-1.4, 1.4),
          verts: createPolygonOffsets(rng, rng.int(8, 11)),
          nearMissed: false,
        });
        break;
      }
    }

    // Spawn Laser Barriers from 45s+ (Tier 4+), strictly clear of ALL anchors across chunks
    if (!isIntro && rng.chance(profile.laserChance)) {
      const lxMin = exitAnchor.baseX + 145;
      const lxMax = chunkEndX - 85;
      if (lxMax > lxMin + 10) {
        const lx = rng.range(lxMin, lxMax);
        let nearAnchor = false;
        for (const anc of chunkAnchors) {
          if (Math.abs(lx - anc.baseX) < 140) {
            nearAnchor = true;
            break;
          }
        }

        if (!nearAnchor) {
          const safeAtLx =
            safeMidY + ((lx - safeMidX) / Math.max(1, safeEndX - safeMidX)) * (safeEndY - safeMidY);
          const placeTop = safeAtLx > ARENA.HEIGHT * 0.5;
          const y1 = placeTop ? 46 : clamp(safeAtLx + 98, 260, ARENA.HEIGHT - 220);
          const y2 = placeTop ? clamp(safeAtLx - 98, 220, ARENA.HEIGHT - 260) : ARENA.HEIGHT - 46;

          if (y2 - y1 >= 120) {
            world.lasers.push({
              id: this.nextId++,
              x1: lx,
              y1,
              x2: lx + rng.range(-28, 28),
              y2,
              cycleDuration: rng.range(2.5, 3.2),
              activeDuration: rng.range(1.1, 1.45),
              warnDuration: 0.85,
              phase: rng.range(0, 3.0),
              active: false,
              warning: false,
              nearMissed: false,
            });
          }
        }
      }
    }

    this.prevAnchorX = exitAnchor.baseX;
    this.prevSafeY = safeEndY;
    this.frontierX = chunkEndX;
  }
}
