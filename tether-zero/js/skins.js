/**
 * Cosmetic spaceship skins (9 distinct designs) with procedural Canvas 2D rendering
 * and milestone-based unlock checks.
 */

export const SHIP_SKINS = [
  {
    id: 'vanguard',
    name: 'Vanguard Mk-I',
    tagline: 'Standard orbital interceptor',
    unlockText: 'Unlocked by default',
    primary: '#00f0ff',
    secondary: '#e8fbff',
    accent: '#2f7bff',
    trail: '#00e5ff',
    checkUnlock: () => ({ unlocked: true, progress: 1, target: 1 }),
  },
  {
    id: 'cobalt',
    name: 'Cobalt Dart',
    tagline: 'High-speed delta wedge frame',
    unlockText: 'Collect 15 total Energy Orbs',
    primary: '#3b82f6',
    secondary: '#dbeafe',
    accent: '#60a5fa',
    trail: '#38bdf8',
    checkUnlock: (save) => ({
      unlocked: save.stats.totalEnergy >= 15,
      progress: Math.min(15, save.stats.totalEnergy),
      target: 15,
    }),
  },
  {
    id: 'nebula',
    name: 'Nebula Viper',
    tagline: 'Forward-swept deep space hull',
    unlockText: 'Survive 30 seconds in one run',
    primary: '#c026d3',
    secondary: '#fae8ff',
    accent: '#7c3aed',
    trail: '#e879f9',
    checkUnlock: (save, run) => {
      const best = Math.max(save.stats.bestTime, run?.elapsed || 0);
      return { unlocked: best >= 30, progress: Math.min(30, Math.floor(best)), target: 30 };
    },
  },
  {
    id: 'solar',
    name: 'Solaris Prime',
    tagline: 'Twin-prong solar flare skimmer',
    unlockText: 'Reach a 5x Combo in one run',
    primary: '#fbbf24',
    secondary: '#fffbeb',
    accent: '#f97316',
    trail: '#fde047',
    checkUnlock: (save, run) => {
      const best = Math.max(save.stats.bestCombo, run?.bestCombo || 1);
      return { unlocked: best >= 5, progress: Math.min(5, best), target: 5 };
    },
  },
  {
    id: 'phantom',
    name: 'Phantom X',
    tagline: 'Split-wing stealth recon craft',
    unlockText: 'Complete 5 Perfect Releases',
    primary: '#34d399',
    secondary: '#ecfdf5',
    accent: '#06b6d4',
    trail: '#2dd4bf',
    checkUnlock: (save) => ({
      unlocked: save.stats.totalPerfectReleases >= 5,
      progress: Math.min(5, save.stats.totalPerfectReleases),
      target: 5,
    }),
  },
  {
    id: 'crimson',
    name: 'Nova Striker',
    tagline: 'Triple-thruster heavy interceptor',
    unlockText: 'Survive 60 seconds in one run',
    primary: '#f43f5e',
    secondary: '#fff1f2',
    accent: '#a855f7',
    trail: '#fb7185',
    checkUnlock: (save, run) => {
      const best = Math.max(save.stats.bestTime, run?.elapsed || 0);
      return { unlocked: best >= 60, progress: Math.min(60, Math.floor(best)), target: 60 };
    },
  },
  {
    id: 'prism',
    name: 'Prism Drifter',
    tagline: 'Chromatic diamond resonance hull',
    unlockText: 'Score 10 total Near Misses',
    primary: '#22d3ee',
    secondary: '#ffffff',
    accent: '#f472b6',
    trail: '#a78bfa',
    checkUnlock: (save) => ({
      unlocked: save.stats.totalNearMisses >= 10,
      progress: Math.min(10, save.stats.totalNearMisses),
      target: 10,
    }),
  },
  {
    id: 'singularity',
    name: 'Singularity Zero',
    tagline: 'Halo-core experimental grav-craft',
    unlockText: 'Survive 120s or reach 10x Combo',
    primary: '#818cf8',
    secondary: '#eef2ff',
    accent: '#00f0ff',
    trail: '#38bdf8',
    checkUnlock: (save, run) => {
      const time = Math.max(save.stats.bestTime, run?.elapsed || 0);
      const combo = Math.max(save.stats.bestCombo, run?.bestCombo || 1);
      const unlocked = time >= 120 || combo >= 10;
      return {
        unlocked,
        isPercent: true,
        progress: unlocked ? 100 : Math.min(99, Math.floor(Math.max((time / 120) * 100, (combo / 10) * 100))),
        target: 100,
      };
    },
  },
  {
    id: 'apex',
    name: 'Apex Eclipse',
    tagline: 'Prestige obsidian & white-gold ace',
    unlockText: 'Collect 150 total Energy Orbs',
    primary: '#f8fafc',
    secondary: '#38bdf8',
    accent: '#facc15',
    trail: '#f0abfc',
    checkUnlock: (save) => ({
      unlocked: save.stats.totalEnergy >= 150,
      progress: Math.min(150, save.stats.totalEnergy),
      target: 150,
    }),
  },
];

export function getSkinById(id) {
  return SHIP_SKINS.find((s) => s.id === id) || SHIP_SKINS[0];
}

export function evaluateSkinUnlocks(storage, runSummary = null) {
  const save = storage.getData();
  const newlyUnlocked = [];
  for (const skin of SHIP_SKINS) {
    if (save.unlockedSkins.includes(skin.id)) continue;
    const res = skin.checkUnlock(save, runSummary);
    if (res.unlocked && storage.unlockSkin(skin.id)) {
      newlyUnlocked.push(skin);
    }
  }
  return newlyUnlocked;
}

/**
 * Draw any skin centered at (0, 0) facing +X (right).
 */
export function drawShipGeometry(ctx, skin, time, scale = 1, tethered = false) {
  ctx.save();
  ctx.scale(scale, scale);

  const primary = skin.id === 'prism' ? `hsl(${(time * 90) % 360}, 95%, 65%)` : skin.primary;
  const accent = skin.id === 'prism' ? `hsl(${(time * 90 + 120) % 360}, 90%, 62%)` : skin.accent;

  // Thruster flame cone
  const flameLen = (tethered ? 18 : 23) + Math.sin(time * 42) * 4;
  const grad = ctx.createLinearGradient(-12, 0, -12 - flameLen, 0);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, primary);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;

  if (skin.id === 'crimson' || skin.id === 'solar') {
    for (const oy of [-6.5, 6.5]) {
      ctx.beginPath();
      ctx.moveTo(-10, oy - 3.2);
      ctx.lineTo(-10 - flameLen * 0.85, oy);
      ctx.lineTo(-10, oy + 3.2);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.moveTo(-11, -4.5);
  ctx.lineTo(-11 - flameLen, 0);
  ctx.lineTo(-11, 4.5);
  ctx.closePath();
  ctx.fill();

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Skin-specific hull silhouettes
  if (skin.id === 'singularity') {
    // Rotating outer grav-ring
    ctx.save();
    ctx.rotate(time * 3.2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0.35, Math.PI - 0.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 17, Math.PI + 0.35, Math.PI * 2 - 0.35);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-4, -12);
    ctx.lineTo(-12, -5);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, 5);
    ctx.lineTo(-4, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (skin.id === 'nebula') {
    // Forward-swept wings
    ctx.fillStyle = '#190b2e';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(21, 0);
    ctx.lineTo(5, -6);
    ctx.lineTo(13, -15);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-14, 0);
    ctx.lineTo(-10, 11);
    ctx.lineTo(13, 15);
    ctx.lineTo(5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (skin.id === 'solar') {
    // Twin forward prongs
    ctx.fillStyle = '#1f1607';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(22, -4);
    ctx.lineTo(12, -11);
    ctx.lineTo(-14, -12);
    ctx.lineTo(-9, -4);
    ctx.lineTo(-9, 4);
    ctx.lineTo(-14, 12);
    ctx.lineTo(12, 11);
    ctx.lineTo(22, 4);
    ctx.lineTo(8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (skin.id === 'phantom') {
    // Split ghost wings
    ctx.fillStyle = 'rgba(6, 28, 30, 0.85)';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-6, -15);
    ctx.lineTo(-14, -8);
    ctx.lineTo(-4, -2);
    ctx.lineTo(-4, 2);
    ctx.lineTo(-14, 8);
    ctx.lineTo(-6, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (skin.id === 'crimson') {
    // Heavy angular interceptor
    ctx.fillStyle = '#250919';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(21, 0);
    ctx.lineTo(6, -8);
    ctx.lineTo(-4, -15);
    ctx.lineTo(-14, -12);
    ctx.lineTo(-11, 0);
    ctx.lineTo(-14, 12);
    ctx.lineTo(-4, 15);
    ctx.lineTo(6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (skin.id === 'prism') {
    // Diamond starfighter
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(23, 0);
    ctx.lineTo(2, -13);
    ctx.lineTo(-14, -6);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-14, 6);
    ctx.lineTo(2, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (skin.id === 'cobalt') {
    // Sleek delta dart
    ctx.fillStyle = '#0b1836';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(-12, -13);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (skin.id === 'apex') {
    // Prestige winged obsidian hull
    ctx.fillStyle = '#090d16';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(23, 0);
    ctx.lineTo(7, -7);
    ctx.lineTo(-8, -16);
    ctx.lineTo(-15, -9);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-15, 9);
    ctx.lineTo(-8, 16);
    ctx.lineTo(7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Vanguard Mk-I
    ctx.fillStyle = '#091929';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(21, 0);
    ctx.lineTo(2, -7);
    ctx.lineTo(-11, -13);
    ctx.lineTo(-14, -6);
    ctx.lineTo(-9, 0);
    ctx.lineTo(-14, 6);
    ctx.lineTo(-11, 13);
    ctx.lineTo(2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Accent wing stripes
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(6, -4);
  ctx.lineTo(-6, -8);
  ctx.moveTo(6, 4);
  ctx.lineTo(-6, 8);
  ctx.stroke();

  // Glowing cockpit canopy
  ctx.fillStyle = skin.secondary;
  ctx.beginPath();
  ctx.ellipse(6, 0, 6.2, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tether emitter core dot when active
  if (tethered) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
