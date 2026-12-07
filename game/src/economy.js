// Astral Drift — the station economy. Credits buy fuel and repairs and the three
// upgrades; survey data sells itself the moment the ship docks. Every price is a
// pure function of the ship, so the dock menu and the autopilot agree.

import { ECONOMY, SHIP, SCAN } from './config.js';

/** Credits a full tank costs from the current fuel level. */
export function fuelPrice(world) {
  const ship = world.ship;
  return Math.ceil((ship.maxFuel - ship.fuel) * ECONOMY.fuelUnitPrice);
}

/** Credits a full hull repair costs. */
export function repairPrice(world) {
  return Math.ceil((SHIP.hull - world.ship.hull) * ECONOMY.repairUnitPrice);
}

/** Price of the next level of `kind` ('tank' | 'scanner' | 'engine'). */
export function upgradeCost(world, kind) {
  const level = world.ship.upgrades[kind];
  const base =
    kind === 'tank'
      ? ECONOMY.tankUpgradeCost
      : kind === 'scanner'
        ? ECONOMY.scannerUpgradeCost
        : ECONOMY.engineUpgradeCost;
  return base * (level + 1);
}

/** Current level of an upgrade (0 when unowned). */
export function upgradeLevel(world, kind) {
  return world.ship.upgrades[kind];
}

/** Whether the ship can still improve `kind`. */
export function upgradeMaxed(world, kind) {
  return world.ship.upgrades[kind] >= ECONOMY.maxUpgrades[kind];
}

/**
 * Sell all unsold survey data for credits. Called automatically on docking.
 * Returns the credits gained (0 when nothing was unsold).
 */
export function sellData(world) {
  let unsold = 0;
  for (const planet of world.galaxy.planets) {
    if (planet.surveyed && !planet.sold) {
      unsold += planet.value;
      planet.sold = true;
    }
  }
  if (unsold > 0) {
    world.ship.credits += unsold;
  }
  return unsold;
}

/** Fill the tank as far as the credits reach. Returns fuel bought. */
export function buyFuel(world) {
  const ship = world.ship;
  const missing = ship.maxFuel - ship.fuel;
  if (missing <= 0) return 0;
  const afford = Math.floor(ship.credits / ECONOMY.fuelUnitPrice);
  const bought = Math.min(Math.floor(missing), afford); // whole units only, so credits stay whole
  if (bought <= 0) return 0;
  ship.fuel += bought;
  ship.credits -= bought * ECONOMY.fuelUnitPrice;
  return bought;
}

/** Repair the hull as far as the credits reach. Returns hull restored. */
export function buyRepair(world) {
  const ship = world.ship;
  const missing = SHIP.hull - ship.hull;
  if (missing <= 0) return 0;
  const afford = Math.floor(ship.credits / ECONOMY.repairUnitPrice);
  const fixed = Math.min(missing, afford);
  if (fixed <= 0) return 0;
  ship.hull += fixed;
  ship.credits -= fixed * ECONOMY.repairUnitPrice;
  return fixed;
}

/**
 * Buy one level of `kind`. Returns true when the purchase went through.
 * Tank raises max fuel and fills the new room; scanner shortens scans; engine
 * raises thrust and top speed (see simulation.js).
 */
export function buyUpgrade(world, kind) {
  const ship = world.ship;
  if (upgradeMaxed(world, kind)) return false;
  const price = upgradeCost(world, kind);
  if (ship.credits < price) return false;
  ship.credits -= price;
  ship.upgrades[kind] += 1;
  if (kind === 'tank') {
    ship.maxFuel += ECONOMY.tankUpgradeFuel;
    ship.fuel += ECONOMY.tankUpgradeFuel;
  }
  return true;
}

/** Scan time at the current scanner level, for the dock menu's read-out. */
export function scanTimeNow(world) {
  return SCAN.seconds * Math.pow(ECONOMY.scannerUpgradeFactor, world.ship.upgrades.scanner);
}
