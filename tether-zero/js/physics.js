/**
 * Core orbital tether physics, momentum launching, collision & near-miss detection.
 */

export const ARENA = {
  WIDTH: 1280,
  HEIGHT: 720,
  SAFE_TOP: 34,
  SAFE_BOTTOM: 686,
  SHIP_RADIUS: 12,
  CAMERA_LEAD_X: 280,
};

export function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

export function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Shortest distance from point (px, py) to segment (x1, y1)-(x2, y2). */
export function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
  const projX = x1 + t * vx;
  const projY = y1 + t * vy;
  return Math.hypot(px - projX, py - projY);
}

export function createShipState() {
  return {
    x: 200,
    y: ARENA.HEIGHT * 0.5,
    vx: 270,
    vy: 0,
    angle: 0,
    tetheredAnchor: null,
    orbitAngle: 0,
    orbitRadius: 120,
    orbitDir: 1,
    orbitSpeed: 360,
    tetherTime: 0,
    invulnTimer: 0,
    boostTimer: 0,
    perfectWindow: false,
    alive: true,
  };
}

/**
 * Find the best in-range anchor for locking on.
 * Prioritizes anchors ahead of the ship and close to optimal swing distance.
 */
export function findBestAnchor(ship, anchors) {
  let best = null;
  let bestScore = Infinity;

  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    if (a.releaseCooldown > 0) continue; // Prevent immediate re-snagging of just-released anchor
    const dx = a.x - ship.x;
    if (dx < -110) continue; // Behind ship beyond grace zone

    const dy = a.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d > a.captureRadius) continue;

    // Slight preference for anchors ahead of the ship
    const aheadBonus = dx >= -10 ? 0 : 95;
    const score = d + aheadBonus;
    if (score < bestScore) {
      bestScore = score;
      best = a;
    }
  }

  return best;
}

export function attachTether(ship, anchor, cruiseSpeed) {
  const dx = ship.x - anchor.x;
  const dy = ship.y - anchor.y;
  const rawDist = Math.hypot(dx, dy);
  const orbitAngle = Math.atan2(dy, dx);

  // Unit tangent vector (clockwise in screen space when orbitDir = +1)
  const tx = -Math.sin(orbitAngle);
  const ty = Math.cos(orbitAngle);
  const vTan = ship.vx * tx + ship.vy * ty;

  // Determine swing direction naturally from tangential velocity or side of anchor
  let orbitDir = 1;
  if (Math.abs(vTan) > 25) {
    orbitDir = vTan >= 0 ? 1 : -1;
  } else {
    orbitDir = dy <= 0 ? 1 : -1;
  }

  const minOrbitSpeed = cruiseSpeed * 1.38;
  const maxOrbitSpeed = cruiseSpeed * 2.05;
  const orbitSpeed = clamp(Math.max(Math.abs(vTan) * 1.08, minOrbitSpeed), minOrbitSpeed, maxOrbitSpeed);

  ship.tetheredAnchor = anchor;
  ship.orbitAngle = orbitAngle;
  ship.orbitRadius = clamp(rawDist, anchor.minRadius, anchor.maxRadius);
  ship.targetOrbitRadius = clamp(rawDist, anchor.minRadius, Math.min(anchor.maxRadius, 178));
  ship.orbitDir = orbitDir;
  ship.orbitSpeed = orbitSpeed;
  ship.tetherTime = 0;
  anchor.activatedAt = performance.now();
  anchor.tetherCount = (anchor.tetherCount || 0) + 1;
}

/**
 * Returns release metadata: { released, perfect, badRelease, speed }
 */
export function releaseTether(ship, cruiseSpeed) {
  if (!ship.tetheredAnchor) {
    return { released: false, perfect: false, badRelease: false, speed: 0 };
  }

  const anchor = ship.tetheredAnchor;
  ship.tetheredAnchor = null;

  const tx = -Math.sin(ship.orbitAngle) * ship.orbitDir;
  const ty = Math.cos(ship.orbitAngle) * ship.orbitDir;

  const heading = Math.atan2(ty, tx);
  const forwardDelta = Math.abs(normalizeAngle(heading));

  // Perfect release: pointing cleanly forward within ±26 degrees after swinging briefly
  const perfect = ship.tetherTime >= 0.08 && tx > 0.4 && forwardDelta <= 0.455;
  const badRelease = tx < 0.12; // Launched backwards or straight vertical stall

  const boostMult = perfect ? 1.34 : badRelease ? 0.92 : 1.15;
  const launchSpeed = clamp(
    Math.max(ship.orbitSpeed, cruiseSpeed * 1.18) * boostMult,
    cruiseSpeed * 0.85,
    cruiseSpeed * 2.35
  );

  ship.vx = tx * launchSpeed;
  ship.vy = ty * launchSpeed;
  ship.angle = Math.atan2(ship.vy, ship.vx);
  if (perfect) {
    ship.boostTimer = 0.42;
  }

  // Brief cooldown so releasing doesn't immediately re-grab the same anchor on quick re-tap
  anchor.releaseCooldown = 0.48;

  return {
    released: true,
    perfect,
    badRelease,
    speed: launchSpeed,
    x: ship.x,
    y: ship.y,
  };
}

/**
 * Advances ship physics for one clamped timestep dt.
 * Returns events: { boundaryShock: boolean }
 */
export function stepShipPhysics(ship, dt, cruiseSpeed) {
  const events = { boundaryShock: false };

  if (ship.invulnTimer > 0) {
    ship.invulnTimer = Math.max(0, ship.invulnTimer - dt);
  }
  if (ship.boostTimer > 0) {
    ship.boostTimer = Math.max(0, ship.boostTimer - dt);
  }
  if (ship.boostTimer > 0) {
    ship.boostTimer = Math.max(0, ship.boostTimer - dt);
  }

  if (ship.tetheredAnchor) {
    const anchor = ship.tetheredAnchor;
    ship.tetherTime += dt;

    // Gently settle very wide tethers into a responsive orbit radius
    if (ship.orbitRadius > ship.targetOrbitRadius) {
      ship.orbitRadius = Math.max(ship.targetOrbitRadius, ship.orbitRadius - 65 * dt);
    }

    const angularVel = (ship.orbitSpeed / Math.max(48, ship.orbitRadius)) * ship.orbitDir;
    ship.orbitAngle = normalizeAngle(ship.orbitAngle + angularVel * dt);

    ship.x = anchor.x + Math.cos(ship.orbitAngle) * ship.orbitRadius;
    ship.y = anchor.y + Math.sin(ship.orbitAngle) * ship.orbitRadius;

    const tx = -Math.sin(ship.orbitAngle) * ship.orbitDir;
    const ty = Math.cos(ship.orbitAngle) * ship.orbitDir;

    ship.vx = tx * ship.orbitSpeed;
    ship.vy = ty * ship.orbitSpeed;
    ship.angle = Math.atan2(ty, tx);

    // Check if ship is currently inside the golden Perfect Release cone
    const forwardDelta = Math.abs(normalizeAngle(ship.angle));
    ship.perfectWindow = ship.tetherTime >= 0.08 && tx > 0.4 && forwardDelta <= 0.455;
  } else {
    ship.perfectWindow = false;

    // Automatic forward propulsion: decay boost back toward cruiseSpeed, or accelerate up if slow
    if (ship.vx > cruiseSpeed) {
      ship.vx = cruiseSpeed + (ship.vx - cruiseSpeed) * Math.exp(-1.25 * dt);
    } else {
      const accel = ship.vx < cruiseSpeed * 0.65 ? 540 : 280;
      ship.vx = Math.min(cruiseSpeed, ship.vx + accel * dt);
    }

    // Subtle vertical stabilizer damping so ship holds clean glide arcs without infinite drift
    ship.vy *= Math.exp(-0.55 * dt);

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.angle = Math.atan2(ship.vy, Math.max(40, ship.vx));
  }

  // Containment rail check (top/bottom arena borders)
  if (ship.y < ARENA.SAFE_TOP) {
    ship.y = ARENA.SAFE_TOP + 2;
    if (ship.tetheredAnchor) {
      // Bounce orbit direction cleanly or release inward
      ship.tetheredAnchor = null;
      ship.vx = Math.max(cruiseSpeed * 0.9, Math.abs(ship.vx));
    }
    ship.vy = Math.max(150, Math.abs(ship.vy) * 0.72);
    if (ship.invulnTimer <= 0) {
      ship.invulnTimer = 0.65;
      events.boundaryShock = true;
    }
  } else if (ship.y > ARENA.SAFE_BOTTOM) {
    ship.y = ARENA.SAFE_BOTTOM - 2;
    if (ship.tetheredAnchor) {
      ship.tetheredAnchor = null;
      ship.vx = Math.max(cruiseSpeed * 0.9, Math.abs(ship.vx));
    }
    ship.vy = -Math.max(150, Math.abs(ship.vy) * 0.72);
    if (ship.invulnTimer <= 0) {
      ship.invulnTimer = 0.65;
      events.boundaryShock = true;
    }
  }

  return events;
}
