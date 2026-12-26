// 50 Long, Handcrafted 3D Adventure Levels across 5 Worlds
// Physics reference (calibrated so every jump is fair & fun):
// Normal gravity = 30, jumpVel = 14.0 -> max height = 3.27u, air time = 0.93s, max jump span ~ 7.0u
// Underwater (world 3): gravity = 14.5, jumpVel = 11.2 -> floaty height ~ 4.3u, span ~ 8.8u

export const WORLDS = [
  {
    id: 1,
    name: 'Enchanted Forest',
    subtitle: 'Levels 1–10',
    icon: '🌳',
    accent: '#63e39a',
    skyTop: '#3e8ee8',
    skyHorizon: '#a8e6ff',
    fogColor: '#98d8f0',
    fogNear: 28,
    fogFar: 95,
    groundColor: '#4fa866',
    groundSide: '#6d4c33',
    gravity: 30,
    jumpVel: 14.0,
    moveSpeed: 7.6,
    desc: 'Sunlit green hills, sparkling rivers, wooden bridges, and hidden forest treasures.'
  },
  {
    id: 2,
    name: 'Mystery Mountains',
    subtitle: 'Levels 11–20',
    icon: '🏔️',
    accent: '#9bd8ff',
    skyTop: '#244675',
    skyHorizon: '#c5e2f5',
    fogColor: '#bcd9ed',
    fogNear: 24,
    fogFar: 88,
    groundColor: '#e6f2ff',
    groundSide: '#607089',
    gravity: 30,
    jumpVel: 14.2,
    moveSpeed: 7.6,
    desc: 'Snowy slopes, steep cliffs, rolling boulders, and icy moving bridges.'
  },
  {
    id: 3,
    name: 'Lost Underwater Kingdom',
    subtitle: 'Levels 21–30',
    icon: '🌊',
    accent: '#5be2ff',
    skyTop: '#063358',
    skyHorizon: '#147a9e',
    fogColor: '#0e6182',
    fogNear: 16,
    fogFar: 72,
    groundColor: '#258796',
    groundSide: '#184b5c',
    gravity: 14.5,
    jumpVel: 11.2,
    moveSpeed: 6.8,
    desc: 'Glowing coral reefs, sunken castles, buoyant currents, and deep-sea puzzles.'
  },
  {
    id: 4,
    name: 'Sky Kingdom',
    subtitle: 'Levels 31–40',
    icon: '☁️',
    accent: '#ffd88a',
    skyTop: '#4c7be8',
    skyHorizon: '#ffd6e8',
    fogColor: '#e5d4f7',
    fogNear: 30,
    fogFar: 105,
    groundColor: '#f6d49f',
    groundSide: '#a58cd1',
    gravity: 29,
    jumpVel: 14.4,
    moveSpeed: 8.0,
    desc: 'Floating golden islands, shimmering sky bridges, wind-carried platforms, and high leaps.'
  },
  {
    id: 5,
    name: 'Final Kingdom',
    subtitle: 'Levels 41–50',
    icon: '🏰',
    accent: '#ff96d1',
    skyTop: '#1f1645',
    skyHorizon: '#874896',
    fogColor: '#4f2c6b',
    fogNear: 28,
    fogFar: 105,
    groundColor: '#7a59a8',
    groundSide: '#3a2b57',
    gravity: 30,
    jumpVel: 14.4,
    moveSpeed: 8.0,
    desc: 'The grand castle finale! Combine teamwork, switches, keys, and courage to unite the Thread.'
  }
];

export function getWorld(worldId) {
  return WORLDS.find(w => w.id === worldId) || WORLDS[0];
}

// Seeded deterministic PRNG for rich consistent level layouts
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildLevel(meta) {
  const { id, worldId, name, subtitle, lengthSegments, difficulty } = meta;
  const rng = makeRng(id * 7919 + worldId * 313);
  const world = getWorld(worldId);

  const solids = [];       // { x, y, w, h, d, kind: 'ground'|'hill'|'bridge'|'platform'|'wall'|'slope', slopeDir?: 1|-1, topY?: number }
  const moving = [];       // { id, x, y, w, h, d, axis: 'x'|'y', range, speed, phase, requiresSwitch?: string }
  const collapsing = [];   // { id, x, y, w, h, d, delay }
  const rocks = [];        // { id, x, y, r, startX, endX, speed }
  const spikes = [];       // { x, y, w, h }
  const ladders = [];      // { x, y, h, w }
  const switches = [];     // { id, x, y, label, kind: 'plate'|'lever', targetDoor?: string, targetPlatform?: string, pairId?: string }
  const doors = [];        // { id, x, y, w, h, requiresSwitches?: string[], requiresKey?: string }
  const keys = [];         // { id, x, y, color }
  const chests = [];       // { id, x, y, coins, hidden }
  const coins = [];        // { id, x, y }
  const stars = [];        // { id, x, y }
  const hearts = [];       // { id, x, y }
  const checkpoints = [];  // { id, x, y }
  const waterZones = [];   // { x, y, w, h }

  let uid = 0;
  const nextId = p => `${p}_${id}_${++uid}`;

  // Starting sanctuary plateau (top surface === cursorY === 0)
  solids.push({ x: -12, y: -2, w: 20, h: 2, d: 10, kind: 'ground' });
  const spawn = { x: -4.5, y: 0.2 };

  let cursorX = 8;
  let cursorY = 0;
  let coinCluster = 0;
  let starPlaced = 0;
  const targetStars = 3;
  const starSegs = [
    Math.floor(lengthSegments * 0.28),
    Math.floor(lengthSegments * 0.62),
    Math.floor(lengthSegments * 0.88)
  ];
  const cpSegs = [
    Math.floor(lengthSegments * 0.34),
    Math.floor(lengthSegments * 0.68)
  ];

  // World-flavored decorative intro line of coins
  for (let i = 0; i < 3; i++) {
    coins.push({ id: nextId('c'), x: 0.5 + i * 1.6, y: 1.4 });
  }

  for (let seg = 0; seg < lengthSegments; seg++) {
    const progress = seg / Math.max(1, lengthSegments - 1);
    const kindRoll = (seg + id + worldId) % 7;

    // Guaranteed checkpoints
    if (cpSegs.includes(seg)) {
      const segW = 9;
      solids.push({ x: cursorX, y: cursorY - 2, w: segW, h: 2, d: 9, kind: 'ground' });
      checkpoints.push({ id: nextId('cp'), x: cursorX + segW * 0.5, y: cursorY });
      hearts.push({ id: nextId('h'), x: cursorX + segW * 0.25, y: cursorY + 1.35 });
      cursorX += segW;
      continue;
    }

    // Star segment with elevated reward ledge
    const placeStarHere = starSegs.includes(seg) && starPlaced < targetStars;

    // Final Kingdom & late-world co-op dual switch gate
    const isCoopGate =
      (worldId === 5 && (seg === 3 || seg === 7)) ||
      (seg === Math.floor(lengthSegments * 0.5) && (id >= 2 || worldId >= 2));

    if (isCoopGate) {
      const segW = 14;
      solids.push({ x: cursorX, y: cursorY - 2, w: segW, h: 2, d: 9.5, kind: 'ground' });
      const swA = nextId('sw');
      const swB = nextId('sw');
      const doorId = nextId('door');
      // Place two cooperative floor switches at different spots (and an elevated ledge for P2!)
      const ledgeY = cursorY + 2.2;
      solids.push({ x: cursorX + 2.2, y: ledgeY - 0.7, w: 4.5, h: 0.7, d: 4.5, kind: 'platform' });
      ladders.push({ x: cursorX + 1.6, y: cursorY, h: 2.5, w: 1.0 });

      switches.push({
        id: swA, x: cursorX + 4.4, y: ledgeY, kind: 'plate',
        targetDoor: doorId, pairId: swB, label: 'Friend Switch A'
      });
      switches.push({
        id: swB, x: cursorX + 6.5, y: cursorY, kind: 'plate',
        targetDoor: doorId, pairId: swA, label: 'Friend Switch B'
      });
      doors.push({
        id: doorId, x: cursorX + 11.4, y: cursorY, w: 1.2, h: 4.8,
        requiresSwitches: [swA, swB]
      });

      // Bonus chest above door ledge
      chests.push({ id: nextId('ch'), x: cursorX + 8.5, y: cursorY, coins: 12, hidden: false });
      coins.push({ id: nextId('c'), x: cursorX + 3.2, y: ledgeY + 1.2 });
      coins.push({ id: nextId('c'), x: cursorX + 5.6, y: ledgeY + 1.2 });

      cursorX += segW;
      continue;
    }

    // Key & Locked Door puzzle segment
    if ((worldId === 5 && seg === 5) || (seg === Math.floor(lengthSegments * 0.78) && id % 2 === 0)) {
      const segW = 14;
      solids.push({ x: cursorX, y: cursorY - 2, w: segW, h: 2, d: 9, kind: 'ground' });
      const keyId = nextId('key');
      const doorId = nextId('kdoor');
      solids.push({ x: cursorX + 3, y: cursorY + 1.9, w: 4.2, h: 0.65, d: 4.2, kind: 'platform' });
      keys.push({ id: keyId, x: cursorX + 5.1, y: cursorY + 3.3, color: '#ffd34f' });
      doors.push({ id: doorId, x: cursorX + 11.6, y: cursorY, w: 1.2, h: 4.8, requiresKey: keyId });
      coins.push({ id: nextId('c'), x: cursorX + 3.8, y: cursorY + 3.1 });
      coins.push({ id: nextId('c'), x: cursorX + 6.4, y: cursorY + 3.1 });
      cursorX += segW;
      continue;
    }

    // Choose obstacle archetype based on world + roll
    if (kindRoll === 0) {
      // Rolling hill / slope plateau + coins arc
      const rise = Math.min(2.4, Math.max(-1.6, (rng() > 0.45 ? 1.5 : -1.0)));
      const nextY = Math.max(-1.5, Math.min(5.0, cursorY + rise));
      solids.push({ x: cursorX, y: cursorY - 2, w: 5.5, h: 2, d: 9, kind: 'ground' });
      solids.push({
        x: cursorX + 5.5, y: Math.min(cursorY, nextY) - 2,
        w: 5.5, h: Math.abs(nextY - cursorY) + 2, d: 9,
        kind: 'slope',
        fromY: cursorY,
        toY: nextY
      });
      solids.push({ x: cursorX + 11, y: nextY - 2, w: 6, h: 2, d: 9, kind: 'ground' });
      for (let i = 0; i < 4; i++) {
        coins.push({ id: nextId('c'), x: cursorX + 3 + i * 2.6, y: Math.max(cursorY, nextY) + 1.3 + Math.sin(i) * 0.5 });
      }
      if (placeStarHere) {
        stars.push({ id: nextId('st'), x: cursorX + 14, y: nextY + 2.4 });
        starPlaced++;
      }
      cursorX += 17;
      cursorY = nextY;
    } else if (kindRoll === 1) {
      // River/Gap with wooden bridge + optional collapsing plank or jump gap
      const gapW = 3.2 + Math.min(1.6, difficulty * 0.14);
      if (worldId === 1 || worldId === 3) {
        waterZones.push({ x: cursorX - 0.5, y: cursorY - 1.5, w: gapW + 1, h: 1.5 });
      }
      // Safe bridge on World 1 level 1, collapsing on higher difficulty
      if (id === 1 && seg < 4) {
        solids.push({ x: cursorX, y: cursorY - 0.7, w: gapW + 0.6, h: 0.7, d: 5, kind: 'bridge' });
      } else {
        const colId = nextId('col');
        collapsing.push({ id: colId, x: cursorX + 0.4, y: cursorY - 0.6, w: Math.max(2.6, gapW - 0.4), h: 0.6, d: 4.4, delay: Math.max(0.55, 1.0 - difficulty * 0.03) });
      }
      coins.push({ id: nextId('c'), x: cursorX + gapW * 0.5, y: cursorY + 1.7 });
      cursorX += gapW + 0.6;
      const landW = 7.5;
      solids.push({ x: cursorX, y: cursorY - 2, w: landW, h: 2, d: 9, kind: 'ground' });
      if (placeStarHere) {
        solids.push({ x: cursorX + 2, y: cursorY + 1.8, w: 3.5, h: 0.6, d: 3.8, kind: 'platform' });
        stars.push({ id: nextId('st'), x: cursorX + 3.75, y: cursorY + 3.5 });
        starPlaced++;
      }
      cursorX += landW;
    } else if (kindRoll === 2) {
      // Moving platform crossing
      const gapSpan = 9.5 + Math.min(3.5, difficulty * 0.2);
      const mpId = nextId('mp');
      const vertical = seg % 2 === 1 && worldId >= 2;
      if (vertical) {
        moving.push({
          id: mpId, x: cursorX + 2.5, y: cursorY + 0.2, w: 4.0, h: 0.65, d: 4.2,
          axis: 'y', range: 2.0, speed: 1.35 + difficulty * 0.06, phase: rng() * 6.28
        });
        solids.push({ x: cursorX + 8.0, y: cursorY - 2, w: 7, h: 2, d: 9, kind: 'ground' });
        coins.push({ id: nextId('c'), x: cursorX + 4.5, y: cursorY + 2.8 });
        if (placeStarHere) {
          stars.push({ id: nextId('st'), x: cursorX + 4.5, y: cursorY + 4.1 });
          starPlaced++;
        }
        cursorX += 15.0;
      } else {
        moving.push({
          id: mpId, x: cursorX + gapSpan * 0.5 - 1.9, y: cursorY - 0.65, w: 3.8, h: 0.65, d: 4.2,
          axis: 'x', range: Math.max(1.8, gapSpan * 0.3), speed: 1.3 + difficulty * 0.06, phase: rng() * 6.28
        });
        coins.push({ id: nextId('c'), x: cursorX + gapSpan * 0.5, y: cursorY + 1.4 });
        cursorX += gapSpan;
        solids.push({ x: cursorX, y: cursorY - 2, w: 7.5, h: 2, d: 9, kind: 'ground' });
        if (placeStarHere) {
          stars.push({ id: nextId('st'), x: cursorX + 3.6, y: cursorY + 2.2 });
          starPlaced++;
        }
        cursorX += 7.5;
      }
    } else if (kindRoll === 3) {
      // Hazards segment: Rolling rock (Mountains/Castle/Mid+) or Spikes with safe upper route
      const segW = 12.5;
      solids.push({ x: cursorX, y: cursorY - 2, w: segW, h: 2, d: 9, kind: 'ground' });
      if (worldId === 2 || worldId === 5 || difficulty >= 5) {
        rocks.push({
          id: nextId('rk'),
          x: cursorX + 8.5, y: cursorY + 0.85, r: 0.85,
          startX: cursorX + 1.5, endX: cursorX + segW - 1.5,
          speed: 3.2 + difficulty * 0.16
        });
      } else {
        spikes.push({ x: cursorX + 4.4, y: cursorY, w: 2.0, h: 0.65 });
      }
      // Safe upper bridge for jumping/teamwork
      solids.push({ x: cursorX + 3.5, y: cursorY + 1.85, w: 5.5, h: 0.55, d: 4.0, kind: 'platform' });
      for (let i = 0; i < 3; i++) {
        coins.push({ id: nextId('c'), x: cursorX + 4.4 + i * 1.8, y: cursorY + 3.3 });
      }
      if (placeStarHere) {
        stars.push({ id: nextId('st'), x: cursorX + 6.2, y: cursorY + 4.0 });
        starPlaced++;
      }
      cursorX += segW;
    } else if (kindRoll === 4) {
      // Vertical cliff climb with ladder & hidden treasure alcove
      const segW = 10.5;
      const topY = Math.min(5.2, cursorY + 2.5);
      solids.push({ x: cursorX, y: cursorY - 2, w: 4.5, h: 2, d: 9, kind: 'ground' });
      ladders.push({ x: cursorX + 3.8, y: cursorY, h: topY - cursorY + 0.4, w: 1.0 });
      solids.push({ x: cursorX + 4.5, y: topY - 2 - (topY - cursorY), w: segW - 4.5, h: 2 + (topY - cursorY), d: 9, kind: 'ground' });
      // Hidden treasure chest on a floating side ledge
      solids.push({ x: cursorX - 0.5, y: topY + 1.5, w: 3.6, h: 0.55, d: 3.8, kind: 'platform' });
      chests.push({ id: nextId('ch'), x: cursorX + 1.3, y: topY + 2.05, coins: 15, hidden: true });
      coins.push({ id: nextId('c'), x: cursorX + 7.2, y: topY + 1.3 });
      if (placeStarHere) {
        stars.push({ id: nextId('st'), x: cursorX + 8.5, y: topY + 2.3 });
        starPlaced++;
      }
      cursorX += segW;
      cursorY = topY;
    } else if (kindRoll === 5) {
      // Multi-platform jumping run (classic adventure rhythm)
      const count = 3;
      let px = cursorX;
      for (let i = 0; i < count; i++) {
        const pw = 3.8;
        const py = cursorY + (i === 1 ? 1.4 : 0.2);
        solids.push({ x: px + 1.4, y: py - 0.8, w: pw, h: 0.8, d: 4.6, kind: 'platform' });
        coins.push({ id: nextId('c'), x: px + 1.4 + pw * 0.5, y: py + 1.3 });
        if (i === 1 && placeStarHere) {
          stars.push({ id: nextId('st'), x: px + 1.4 + pw * 0.5, y: py + 2.4 });
          starPlaced++;
        }
        px += pw + 2.8;
      }
      // Optional heart on valley floor landing
      solids.push({ x: px + 0.8, y: cursorY - 2, w: 6, h: 2, d: 9, kind: 'ground' });
      if (coinCluster % 2 === 0) {
        hearts.push({ id: nextId('h'), x: px + 3.8, y: cursorY + 1.25 });
      }
      coinCluster++;
      cursorX = px + 6.8;
    } else {
      // Valley & spikes / treasure garden
      const segW = 12;
      solids.push({ x: cursorX, y: cursorY - 2, w: segW, h: 2, d: 9, kind: 'ground' });
      if (worldId >= 2 || seg > 2) {
        spikes.push({ x: cursorX + 5.0, y: cursorY, w: 1.8, h: 0.65 });
      }
      chests.push({ id: nextId('ch'), x: cursorX + 8.6, y: cursorY, coins: 10, hidden: false });
      for (let i = 0; i < 3; i++) {
        coins.push({ id: nextId('c'), x: cursorX + 2 + i * 2.0, y: cursorY + 1.35 + (i === 1 ? 0.6 : 0) });
      }
      if (placeStarHere) {
        stars.push({ id: nextId('st'), x: cursorX + 6.0, y: cursorY + 2.9 });
        starPlaced++;
      }
      cursorX += segW;
    }

    // Gently bring high elevations back toward middle to stay framed nicely
    if (cursorY > 3.6 && progress > 0.65) {
      cursorY -= 1.2;
    }
  }

  // Ensure exactly 3 stars always exist
  while (stars.length < 3) {
    stars.push({
      id: nextId('st'),
      x: cursorX - 4 - stars.length * 5,
      y: cursorY + 2.4
    });
  }

  // Grand Finishing Sanctuary & Portal / Final Castle
  const goalPlatW = worldId === 5 ? 20 : 14;
  solids.push({ x: cursorX, y: cursorY - 2, w: goalPlatW, h: 2, d: 12, kind: 'ground' });
  const goal = {
    x: cursorX + (worldId === 5 ? 11.5 : 7.8),
    y: cursorY,
    isFinalCastle: id === 50
  };
  for (let i = 0; i < 3; i++) {
    coins.push({ id: nextId('c'), x: cursorX + 2 + i * 1.6, y: cursorY + 1.3 });
  }

  // Calculate world floor death line
  const killY = -8.5;
  const maxX = cursorX + goalPlatW - 1.5;

  return {
    id,
    worldId,
    worldName: world.name,
    name,
    subtitle,
    difficulty,
    spawn,
    goal,
    maxX,
    minX: -10.5,
    killY,
    solids,
    moving,
    collapsing,
    rocks,
    spikes,
    ladders,
    switches,
    doors,
    keys,
    chests,
    coins,
    stars,
    hearts,
    checkpoints,
    waterZones
  };
}

const LEVEL_DEFS = [
  {
    "id": 1,
    "worldId": 1,
    "name": "Sunlit Trail",
    "subtitle": "Follow the coins. Ignore the suspiciously confident squirrel.",
    "lengthSegments": 14,
    "difficulty": 1
  },
  {
    "id": 2,
    "worldId": 1,
    "name": "Whispering Brook",
    "subtitle": "Two bridges, one friendship, zero guarantees.",
    "lengthSegments": 14,
    "difficulty": 2
  },
  {
    "id": 3,
    "worldId": 1,
    "name": "Emerald Canopy",
    "subtitle": "Find the treasure before the frogs start charging rent.",
    "lengthSegments": 15,
    "difficulty": 3
  },
  {
    "id": 4,
    "worldId": 1,
    "name": "Firefly Hollow",
    "subtitle": "Fireflies ahead. Dignity not included.",
    "lengthSegments": 15,
    "difficulty": 4
  },
  {
    "id": 5,
    "worldId": 1,
    "name": "Elder Waterfall",
    "subtitle": "Big waterfall energy. Tiny survival margin.",
    "lengthSegments": 17,
    "difficulty": 5
  },
  {
    "id": 6,
    "worldId": 1,
    "name": "Mossy Crossing",
    "subtitle": "Slippery moss: nature's banana peel.",
    "lengthSegments": 17,
    "difficulty": 6
  },
  {
    "id": 7,
    "worldId": 1,
    "name": "Moonlit Grove",
    "subtitle": "The moon is watching. Try not to fall.",
    "lengthSegments": 18,
    "difficulty": 7
  },
  {
    "id": 8,
    "worldId": 1,
    "name": "Fernwood Run",
    "subtitle": "Run fast. The ferns are judging you.",
    "lengthSegments": 18,
    "difficulty": 8
  },
  {
    "id": 9,
    "worldId": 1,
    "name": "Whispering Falls",
    "subtitle": "Waterfalls, wild jumps, and questionable decisions.",
    "lengthSegments": 20,
    "difficulty": 9
  },
  {
    "id": 10,
    "worldId": 1,
    "name": "Heartwood Path",
    "subtitle": "Guardian ahead. Excuses behind.",
    "lengthSegments": 20,
    "difficulty": 10
  },
  {
    "id": 11,
    "worldId": 2,
    "name": "Frostbite Path",
    "subtitle": "Welcome to the cold. Your toes have resigned.",
    "lengthSegments": 21,
    "difficulty": 8
  },
  {
    "id": 12,
    "worldId": 2,
    "name": "Avalanche Ridge",
    "subtitle": "Rolling rocks: the mountain's terrible bowling team.",
    "lengthSegments": 21,
    "difficulty": 9
  },
  {
    "id": 13,
    "worldId": 2,
    "name": "Icebridge Pass",
    "subtitle": "Cross the ice. Do not lick the bridge.",
    "lengthSegments": 23,
    "difficulty": 10
  },
  {
    "id": 14,
    "worldId": 2,
    "name": "Echo Caverns",
    "subtitle": "Two switches. One brain cell each.",
    "lengthSegments": 23,
    "difficulty": 11
  },
  {
    "id": 15,
    "worldId": 2,
    "name": "Summit Spire",
    "subtitle": "Reach the summit. Please stop hugging the snowman.",
    "lengthSegments": 24,
    "difficulty": 12
  },
  {
    "id": 16,
    "worldId": 2,
    "name": "Crystal Ravine",
    "subtitle": "Crystal caves: shiny things, dangerous choices.",
    "lengthSegments": 24,
    "difficulty": 13
  },
  {
    "id": 17,
    "worldId": 2,
    "name": "Glacier Run",
    "subtitle": "Glacier sprint. Penguins are not your coaches.",
    "lengthSegments": 26,
    "difficulty": 14
  },
  {
    "id": 18,
    "worldId": 2,
    "name": "Snowfall Keep",
    "subtitle": "Snowfall incoming. Hair styling is now impossible.",
    "lengthSegments": 26,
    "difficulty": 15
  },
  {
    "id": 19,
    "worldId": 2,
    "name": "Frozen Labyrinth",
    "subtitle": "A frozen maze designed by a confused yeti.",
    "lengthSegments": 27,
    "difficulty": 16
  },
  {
    "id": 20,
    "worldId": 2,
    "name": "Crown of Winter",
    "subtitle": "Beat the guardian. No snowball negotiations.",
    "lengthSegments": 27,
    "difficulty": 17
  },
  {
    "id": 21,
    "worldId": 3,
    "name": "Coral Archway",
    "subtitle": "Welcome underwater. Bubbles are not oxygen plans.",
    "lengthSegments": 29,
    "difficulty": 15
  },
  {
    "id": 22,
    "worldId": 3,
    "name": "Pearl Lagoon",
    "subtitle": "Ride the current. Try not to become seaweed.",
    "lengthSegments": 29,
    "difficulty": 16
  },
  {
    "id": 23,
    "worldId": 3,
    "name": "Sunken Plaza",
    "subtitle": "Lost treasure. Found panic.",
    "lengthSegments": 30,
    "difficulty": 17
  },
  {
    "id": 24,
    "worldId": 3,
    "name": "Tidekeeper Gate",
    "subtitle": "The tide is rising. So is your partner's blame.",
    "lengthSegments": 30,
    "difficulty": 18
  },
  {
    "id": 25,
    "worldId": 3,
    "name": "Abyssal Palace",
    "subtitle": "Royal palace rules: no running from giant fish.",
    "lengthSegments": 32,
    "difficulty": 19
  },
  {
    "id": 26,
    "worldId": 3,
    "name": "Kelp Forest",
    "subtitle": "Kelp forest: nature's clingy green spaghetti.",
    "lengthSegments": 32,
    "difficulty": 20
  },
  {
    "id": 27,
    "worldId": 3,
    "name": "Sapphire Trench",
    "subtitle": "The trench is deep. Your excuses are deeper.",
    "lengthSegments": 33,
    "difficulty": 21
  },
  {
    "id": 28,
    "worldId": 3,
    "name": "Mermaid's Maze",
    "subtitle": "A mermaid maze. She did not leave a map.",
    "lengthSegments": 33,
    "difficulty": 22
  },
  {
    "id": 29,
    "worldId": 3,
    "name": "Drowned Observatory",
    "subtitle": "Something is watching. It probably wants snacks.",
    "lengthSegments": 35,
    "difficulty": 23
  },
  {
    "id": 30,
    "worldId": 3,
    "name": "Heart of the Deep",
    "subtitle": "Deep-sea guardian. Please do not challenge it to karaoke.",
    "lengthSegments": 35,
    "difficulty": 24
  },
  {
    "id": 31,
    "worldId": 4,
    "name": "Cloudstep Isles",
    "subtitle": "Clouds below. Common sense also below.",
    "lengthSegments": 36,
    "difficulty": 22
  },
  {
    "id": 32,
    "worldId": 4,
    "name": "Starlight Bridges",
    "subtitle": "Bridge ahead. Confidence may be misplaced.",
    "lengthSegments": 36,
    "difficulty": 23
  },
  {
    "id": 33,
    "worldId": 4,
    "name": "Windmill Citadel",
    "subtitle": "Windmills spin. So will your characters.",
    "lengthSegments": 36,
    "difficulty": 24
  },
  {
    "id": 34,
    "worldId": 4,
    "name": "Rainbow Causeway",
    "subtitle": "Rainbow road. Falling is not a shortcut.",
    "lengthSegments": 36,
    "difficulty": 25
  },
  {
    "id": 35,
    "worldId": 4,
    "name": "Gale's Edge",
    "subtitle": "Strong winds. Weak excuses.",
    "lengthSegments": 36,
    "difficulty": 26
  },
  {
    "id": 36,
    "worldId": 4,
    "name": "Aurora Heights",
    "subtitle": "Aurora lights and aggressively rude platforms.",
    "lengthSegments": 36,
    "difficulty": 27
  },
  {
    "id": 37,
    "worldId": 4,
    "name": "Skyrail Crossing",
    "subtitle": "Skyrail crossing: mind the gap, and your partner.",
    "lengthSegments": 36,
    "difficulty": 28
  },
  {
    "id": 38,
    "worldId": 4,
    "name": "Thunderhead Tower",
    "subtitle": "Thunder ahead. Your hair will understand.",
    "lengthSegments": 36,
    "difficulty": 29
  },
  {
    "id": 39,
    "worldId": 4,
    "name": "Celestial Garden",
    "subtitle": "Celestial garden. The flowers bite. Probably.",
    "lengthSegments": 36,
    "difficulty": 30
  },
  {
    "id": 40,
    "worldId": 4,
    "name": "Crown Above Clouds",
    "subtitle": "Reach the crown. No pushing your teammate.",
    "lengthSegments": 36,
    "difficulty": 31
  },
  {
    "id": 41,
    "worldId": 5,
    "name": "Castle Approach",
    "subtitle": "The castle welcomes you. The floor does not.",
    "lengthSegments": 36,
    "difficulty": 29
  },
  {
    "id": 42,
    "worldId": 5,
    "name": "Golden Courtyard",
    "subtitle": "Golden courtyard. Watch out for royal nonsense.",
    "lengthSegments": 36,
    "difficulty": 30
  },
  {
    "id": 43,
    "worldId": 5,
    "name": "Royal Switchworks",
    "subtitle": "Switchworks: teamwork or a very long argument.",
    "lengthSegments": 36,
    "difficulty": 31
  },
  {
    "id": 44,
    "worldId": 5,
    "name": "Mirror Hall",
    "subtitle": "Mirror hall: twice the heroes, twice the confusion.",
    "lengthSegments": 36,
    "difficulty": 32
  },
  {
    "id": 45,
    "worldId": 5,
    "name": "Twin Flame Bridge",
    "subtitle": "Twin flame bridge. Do not set your friendship on fire.",
    "lengthSegments": 36,
    "difficulty": 33
  },
  {
    "id": 46,
    "worldId": 5,
    "name": "Clockwork Keep",
    "subtitle": "Clockwork keep: time flies when you're falling.",
    "lengthSegments": 36,
    "difficulty": 34
  },
  {
    "id": 47,
    "worldId": 5,
    "name": "Throneway Ascent",
    "subtitle": "Throneway ascent. The stairs have trust issues.",
    "lengthSegments": 36,
    "difficulty": 35
  },
  {
    "id": 48,
    "worldId": 5,
    "name": "The Last Passage",
    "subtitle": "The last passage. Definitely not the last trap.",
    "lengthSegments": 36,
    "difficulty": 35
  },
  {
    "id": 49,
    "worldId": 5,
    "name": "Golden Thread Sanctum",
    "subtitle": "Golden sanctum. Collect treasure, not grudges.",
    "lengthSegments": 36,
    "difficulty": 35
  },
  {
    "id": 50,
    "worldId": 5,
    "name": "Final Kingdom Castle",
    "subtitle": "Final castle: one last test of skill and patience.",
    "lengthSegments": 36,
    "difficulty": 35
  }
];

const _cache = new Map();

export function getLevelMetaList() {
  return LEVEL_DEFS.map(d => ({ ...d, world: getWorld(d.worldId) }));
}

export function getLevelData(levelId) {
  const id = Math.max(1, Math.min(50, Number(levelId) || 1));
  if (!_cache.has(id)) {
    const def = LEVEL_DEFS.find(d => d.id === id) || LEVEL_DEFS[0];
    _cache.set(id, buildLevel(def));
  }
  // Return a shallow-safe fresh clone so runtime mutation never corrupts cache
  return JSON.parse(JSON.stringify(_cache.get(id)));
}
