// Astral Drift — tuning constants. One place for every number the rules use, so
// balancing the game means editing this file and nothing else.
export const WORLD = {
  width: 4200,
  height: 2600,
  seed: 20261207,
};

export const SHIP = {
  radius: 14,
  thrust: 220, // px per second squared
  drag: 0.35, // velocity lost per second while coasting
  brake: 420, // px per second squared while braking
  maxSpeed: 360,
  thrustFuelPerSecond: 2.6,
  brakeFuelPerSecond: 0.9,
  idleFuelPerSecond: 0.05,
  hull: 100,
  fuel: 100,
  startCredits: 40,
};

export const SCAN = {
  range: 150, // px from a planet's centre (outside its surface) where a scan works
  seconds: 3.5, // hold-to-scan time at scanner level 1
  fuelCost: 4, // fuel spent when a survey completes
  goal: 8, // planets to survey to complete the expedition
};

export const MISSION = {
  windowSeconds: 300, // the expedition window: 5 minutes on the clock
  adriftSeconds: 8, // out of fuel and barely moving this long ends the run
  asteroidDamage: 6,
  asteroidBounce: 260, // px/s push away from an asteroid on impact
};

export const ECONOMY = {
  fuelUnitPrice: 2, // credits per unit of fuel
  repairUnitPrice: 1, // credits per hull point
  tankUpgradeCost: 60, // +50 max fuel, up to 3 times
  tankUpgradeFuel: 50,
  scannerUpgradeCost: 50, // scan time x0.6, up to 2 times
  scannerUpgradeFactor: 0.6,
  engineUpgradeCost: 70, // +18% thrust and top speed, up to 2 times
  engineUpgradeFactor: 1.18,
  maxUpgrades: { tank: 3, scanner: 2, engine: 2 },
};

export const VIEW = {
  width: 1280,
  height: 800,
  minimapWidth: 230,
  minimapHeight: 143,
};
