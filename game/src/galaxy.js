// Astral Drift — the galaxy. Builds the whole map from one seed: three star
// systems, nine surveyable worlds, two stations and two asteroid belts. Every
// world gets an original name, a look, and a discovery line the log prints when
// it is surveyed. Nothing here changes during play except the surveyed flags.

import { WORLD } from './config.js';
import { makeRandom } from './random.js';

// World kinds: each has a surface palette, a data value and a discovery line.
const KINDS = [
  {
    kind: 'ocean',
    label: 'Ocean World',
    base: '#1d6fb8',
    deep: '#0a2e55',
    glow: '#7fd4ff',
    value: 120,
    finds: [
      'microbial mats blooming in the shallows — a living sea',
      'tidal kelp forests a kilometre tall, swaying in the dark',
      'a warm current carrying spores that glow when disturbed',
    ],
  },
  {
    kind: 'lava',
    label: 'Lava World',
    base: '#c33d12',
    deep: '#4d0d02',
    glow: '#ffb347',
    value: 140,
    finds: [
      'rivers of molten rock feeding a newborn mountain range',
      'obsidian plains cracked open over a glowing mantle',
      'a volcano venting gold-flecked ash into orbit',
    ],
  },
  {
    kind: 'ice',
    label: 'Ice Moon',
    base: '#bcd8e8',
    deep: '#4d6f88',
    glow: '#eaf7ff',
    value: 100,
    finds: [
      'geysers of bright vapour punching through the crust',
      'a frozen ocean with pressure ridges like folded paper',
      'blue ice caves that hum when the wind crosses them',
    ],
  },
  {
    kind: 'desert',
    label: 'Desert World',
    base: '#d9a45b',
    deep: '#7a4a1d',
    glow: '#ffe1a1',
    value: 110,
    finds: [
      'dune seas marching in perfect parallel lines',
      'a ruined causeway half-buried in red sand',
      'glass craters where lightning struck the dunes',
    ],
  },
  {
    kind: 'gas',
    label: 'Gas Giant',
    base: '#c98fd0',
    deep: '#5a2d6e',
    glow: '#f2d5ff',
    ring: true,
    value: 130,
    finds: [
      'storm bands wider than continents, turning for centuries',
      'a lightning superstorm flashing in the cloud decks',
      'helium rain falling through a violet sky',
    ],
  },
  {
    kind: 'jungle',
    label: 'Jungle World',
    base: '#3f9e4d',
    deep: '#0f3d1e',
    glow: '#a5e8a0',
    value: 150,
    finds: [
      'a canopy that sings at dusk — spores, not birds',
      'a river delta shaped like a hand reaching for the sea',
      'trees with silver bark that store starlight',
    ],
  },
  {
    kind: 'derelict',
    label: 'Derelict Station',
    base: '#8a94a6',
    deep: '#2e3542',
    glow: '#ffd76a',
    value: 180,
    finds: [
      'a silent ring station, its log core still warm',
      'an abandoned ore hauler with its cargo bay sealed',
      'a beacon repeating a launch code nobody remembers',
    ],
  },
  {
    kind: 'crystal',
    label: 'Crystal World',
    base: '#7fd4c9',
    deep: '#14524a',
    glow: '#d6fff6',
    value: 160,
    finds: [
      'crystal spires that focus starlight into hard beams',
      'a plain of singing quartz, tuned by the wind',
      'a cave of prisms holding a frozen aurora',
    ],
  },
  {
    kind: 'toxic',
    label: 'Toxic World',
    base: '#a8c13a',
    deep: '#3d4d0d',
    glow: '#e6ff8a',
    value: 90,
    finds: [
      'acid lakes that etch the rock into lace',
      'a green haze that eats unshielded hull paint',
      'spore clouds drifting over a dead sea',
    ],
  },
];

const SYSTEM_NAMES = ['Ember Reach', 'Vireo Deep', 'Hollow Star'];
const PLANET_NAMES = [
  'Thalea Prime', 'Korr', 'Ilyss', 'Varn Hollow', 'Sable', 'Nerys', 'Ostran', 'Pell', 'Yara Minor',
];
const STATIONS = [
  { name: 'Kestrel Anchorage', system: 0 },
  { name: 'Wayfarer Relay', system: 1 },
];

/**
 * Build the galaxy for `seed`. Returns planets, stations and asteroid belts.
 * Systems sit left, centre and right across the map so the route itself is a
 * decision: nearby worlds are cheap to reach, far ones pay more.
 */
export function buildGalaxy(seed) {
  const rng = makeRandom(seed);
  const kinds = rng.shuffle(KINDS);
  const names = rng.shuffle(PLANET_NAMES);
  const centres = [
    { x: WORLD.width * 0.18, y: WORLD.height * 0.5 },
    { x: WORLD.width * 0.52, y: WORLD.height * 0.34 },
    { x: WORLD.width * 0.82, y: WORLD.height * 0.62 },
  ];

  const planets = [];
  for (let s = 0; s < 3; s += 1) {
    for (let i = 0; i < 3; i += 1) {
      const kind = kinds[s * 3 + i];
      const angle = rng.range(0, Math.PI * 2);
      const dist = rng.range(150, 330);
      planets.push({
        id: s * 3 + i,
        system: s,
        systemName: SYSTEM_NAMES[s],
        name: names[s * 3 + i],
        kind: kind.kind,
        label: kind.label,
        x: clamp(centres[s].x + Math.cos(angle) * dist, 120, WORLD.width - 120),
        y: clamp(centres[s].y + Math.sin(angle) * dist, 120, WORLD.height - 120),
        radius: kind.kind === 'gas' ? rng.range(52, 64) : rng.range(28, 46),
        base: kind.base,
        deep: kind.deep,
        glow: kind.glow,
        ring: Boolean(kind.ring),
        value: kind.value,
        find: rng.pick(kind.finds),
        surveyed: false,
        sold: false,
        scan: 0,
      });
    }
  }

  const stations = STATIONS.map((station, index) => {
    const centre = centres[station.system];
    const angle = rng.range(0, Math.PI * 2);
    return {
      id: index,
      name: station.name,
      system: station.system,
      systemName: SYSTEM_NAMES[station.system],
      x: clamp(centre.x + Math.cos(angle) * 190, 120, WORLD.width - 120),
      y: clamp(centre.y + Math.sin(angle) * 190, 120, WORLD.height - 120),
      radius: 34,
    };
  });
  // The expedition starts docked at the first station.
  stations[0].start = true;

  // Two asteroid belts: one between Ember Reach and Vireo Deep, one below Hollow Star.
  const belts = [
    { cx: WORLD.width * 0.35, cy: WORLD.height * 0.62, rx: 320, ry: 150, count: 42 },
    { cx: WORLD.width * 0.68, cy: WORLD.height * 0.86, rx: 300, ry: 130, count: 36 },
  ];
  const asteroids = [];
  for (const belt of belts) {
    for (let i = 0; i < belt.count; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const rr = Math.sqrt(rng.next());
      asteroids.push({
        x: belt.cx + Math.cos(angle) * rr * belt.rx,
        y: belt.cy + Math.sin(angle) * rr * belt.ry,
        radius: rng.range(7, 18),
        vx: rng.range(-6, 6),
        vy: rng.range(-6, 6),
        spin: rng.range(-0.6, 0.6),
        rot: rng.range(0, Math.PI * 2),
        shade: rng.range(0.55, 1),
      });
    }
  }

  // Background stars, three parallax layers, fixed to the seed.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    for (let i = 0; i < 130 - layer * 30; i += 1) {
      stars.push({
        x: rng.range(0, WORLD.width),
        y: rng.range(0, WORLD.height),
        size: rng.range(0.6, 1.4 + layer * 0.5),
        twinkle: rng.range(0, Math.PI * 2),
        layer,
      });
    }
  }

  return { planets, stations, asteroids, stars, systems: SYSTEM_NAMES, centres };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
