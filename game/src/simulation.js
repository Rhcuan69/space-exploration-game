// Astral Drift — the rules. One step advances the whole expedition: thrust and
// drift, fuel and hull, scanning and surveying, docking and trading, the mission
// clock, and the win and loss conditions. The renderer only draws this state;
// nothing here touches the canvas or the keyboard.

import { WORLD, SHIP, SCAN, MISSION, ECONOMY } from './config.js';
import { buildGalaxy } from './galaxy.js';
import { sellData, upgradeCost, upgradeLevel } from './economy.js';

/** A fresh expedition, docked at Kestrel Anchorage with a full tank. */
export function createWorld(seed = WORLD.seed) {
  const galaxy = buildGalaxy(seed);
  const home = galaxy.stations[0];
  return {
    galaxy,
    time: 0,
    timeLeft: MISSION.windowSeconds,
    phase: 'playing', // 'playing' | 'won' | 'over'
    overReason: null, // 'window' | 'wrecked' | 'adrift'
    ship: {
      x: home.x,
      y: home.y + home.radius + 26,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      fuel: SHIP.fuel,
      maxFuel: SHIP.fuel,
      hull: SHIP.hull,
      credits: SHIP.startCredits,
      earned: 0, // credits earned from sold survey data, all run
      upgrades: { tank: 0, scanner: 0, engine: 0 },
      invulnerable: 0,
    },
    surveyed: 0,
    scanning: null, // the planet being scanned, or null
    docked: home, // starts docked at the home station
    undockGrace: 0, // seconds during which the ship cannot re-dock
    adrift: 0,
    log: [],
    events: [], // one-frame notices for sounds and flashes: 'scan' | 'survey' | 'hit' | 'buy' | 'denied' | 'dock' | 'win' | 'lose'
  };
}

/** Mission-clock stamp for a log line, e.g. "T+02:41". */
export function clockStamp(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = String(Math.floor(total / 60)).padStart(2, '0');
  const secs = String(total % 60).padStart(2, '0');
  return `T+${minutes}:${secs}`;
}

export function addLog(world, text) {
  world.log.push({ at: clockStamp(world.time), text });
  if (world.log.length > 40) world.log.splice(0, world.log.length - 40);
}

/** Current thrust multiplier from engine upgrades. */
function engineFactor(world) {
  return Math.pow(ECONOMY.engineUpgradeFactor, world.ship.upgrades.engine);
}

/** Seconds a full scan takes at the current scanner level. */
export function scanSeconds(world) {
  return SCAN.seconds * Math.pow(ECONOMY.scannerUpgradeFactor, world.ship.upgrades.scanner);
}

/**
 * Advance the expedition by `dt` seconds under `input`
 * ({up, down, left, right, scan, brake}). Pure rules: no drawing, no keys.
 */
export function stepWorld(world, input, dt) {
  const ship = world.ship;
  world.events.length = 0;
  if (world.phase !== 'playing') return;

  world.time += dt;
  world.timeLeft -= dt;
  if (ship.invulnerable > 0) ship.invulnerable -= dt;

  // Asteroids always drift, even while docked.
  for (const rock of world.galaxy.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
  }

  if (world.docked) {
    // Docked: the ship sits still and the clock keeps running. Undock with thrust.
    if (input.up || input.down || input.left || input.right) {
      undock(world);
    } else {
      return;
    }
  }

  // --- Thrust, drag and braking -------------------------------------------
  let tx = 0;
  let ty = 0;
  if (input.left) tx -= 1;
  if (input.right) tx += 1;
  if (input.up) ty -= 1;
  if (input.down) ty += 1;
  const thrusting = (tx !== 0 || ty !== 0) && ship.fuel > 0;
  if (thrusting) {
    const len = Math.hypot(tx, ty);
    const accel = SHIP.thrust * engineFactor(world);
    ship.vx += (tx / len) * accel * dt;
    ship.vy += (ty / len) * accel * dt;
    ship.angle = Math.atan2(ty, tx);
    ship.fuel = Math.max(0, ship.fuel - SHIP.thrustFuelPerSecond * dt);
  } else if (input.brake && ship.fuel > 0) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 1) {
      const cut = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
    }
    ship.fuel = Math.max(0, ship.fuel - SHIP.brakeFuelPerSecond * dt);
  } else {
    ship.fuel = Math.max(0, ship.fuel - SHIP.idleFuelPerSecond * dt);
  }
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  const maxSpeed = SHIP.maxSpeed * engineFactor(world);
  if (speed > maxSpeed) {
    ship.vx = (ship.vx / speed) * maxSpeed;
    ship.vy = (ship.vy / speed) * maxSpeed;
  }
  ship.x = clamp(ship.x + ship.vx * dt, SHIP.radius, WORLD.width - SHIP.radius);
  ship.y = clamp(ship.y + ship.vy * dt, SHIP.radius, WORLD.height - SHIP.radius);
  if ((ship.x === SHIP.radius || ship.x === WORLD.width - SHIP.radius) && Math.abs(ship.vx) > 0) ship.vx *= -0.4;
  if ((ship.y === SHIP.radius || ship.y === WORLD.height - SHIP.radius) && Math.abs(ship.vy) > 0) ship.vy *= -0.4;

  // --- Asteroid collisions --------------------------------------------------
  if (ship.invulnerable <= 0) {
    for (const rock of world.galaxy.asteroids) {
      const dx = ship.x - rock.x;
      const dy = ship.y - rock.y;
      const dist = Math.hypot(dx, dy);
      if (dist < rock.radius + SHIP.radius - 2) {
        ship.hull -= MISSION.asteroidDamage;
        ship.invulnerable = 0.9;
        const push = MISSION.asteroidBounce;
        const nx = dist > 0.01 ? dx / dist : 1;
        const ny = dist > 0.01 ? dy / dist : 0;
        ship.vx = nx * push;
        ship.vy = ny * push;
        world.events.push('hit');
        addLog(world, `Hull strike in the belt — ${MISSION.asteroidDamage} hull lost.`);
        if (ship.hull <= 0) {
          ship.hull = 0;
          endRun(world, 'wrecked');
          return;
        }
        break;
      }
    }
  }

  // --- Docking ---------------------------------------------------------------
  world.docked = null;
  if (world.undockGrace > 0) world.undockGrace -= dt;
  for (const station of world.galaxy.stations) {
    const dist = Math.hypot(ship.x - station.x, ship.y - station.y);
    if (world.undockGrace <= 0 && dist < station.radius + 26 && speed < 90) {
      world.docked = station;
      ship.vx = 0;
      ship.vy = 0;
      const sold = sellData(world);
      if (sold > 0) {
        world.events.push('buy');
        addLog(world, `Docked at ${station.name} — sold survey data for ${sold} cr.`);
      } else {
        world.events.push('dock');
      }
      break;
    }
  }
  if (world.docked) return;

  // --- Scanning ---------------------------------------------------------------
  let target = null;
  let best = Infinity;
  for (const planet of world.galaxy.planets) {
    if (planet.surveyed) continue;
    const dist = Math.hypot(ship.x - planet.x, ship.y - planet.y) - planet.radius;
    if (dist < SCAN.range && dist < best) {
      best = dist;
      target = planet;
    }
  }
  world.scanning = target;
  if (target && input.scan && ship.fuel > 0) {
    target.scan += dt / scanSeconds(world);
    if (target.scan >= 1) {
      target.scan = 1;
      target.surveyed = true;
      world.surveyed += 1;
      ship.fuel = Math.max(0, ship.fuel - SCAN.fuelCost);
      ship.earned += target.value;
      world.events.push('survey');
      addLog(world, `Surveyed ${target.name} (${target.label}): ${target.find} (+${target.value} cr data).`);
      if (world.surveyed >= SCAN.goal) {
        endRun(world, 'won');
        return;
      }
    }
  } else {
    for (const planet of world.galaxy.planets) {
      if (!planet.surveyed && planet.scan > 0) planet.scan = Math.max(0, planet.scan - dt * 0.5);
    }
  }

  // --- Out of fuel -------------------------------------------------------------
  const moving = Math.hypot(ship.vx, ship.vy);
  if (ship.fuel <= 0 && moving < 12) {
    world.adrift += dt;
    if (world.adrift >= MISSION.adriftSeconds) {
      endRun(world, 'adrift');
      return;
    }
  } else {
    world.adrift = 0;
  }

  // --- Mission window ------------------------------------------------------------
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    endRun(world, 'window');
  }
}

/** Final score: data earned, surveys, and a bonus for finishing with time and hull. */
export function finalScore(world) {
  let score = world.ship.earned + world.surveyed * 150;
  if (world.phase === 'won') score += Math.round(world.timeLeft) * 2 + Math.round(world.ship.hull);
  return score;
}

/**
 * Launch from a station: clear the dock, give the ship a push clear of the
 * ring, and grant a short grace period so it does not dock again at once.
 */
export function undock(world) {
  const station = world.docked;
  world.docked = null;
  world.undockGrace = 1.5;
  world.events.push('undock');
  if (!station) return;
  const ship = world.ship;
  const dx = ship.x - station.x;
  const dy = ship.y - station.y;
  const dist = Math.hypot(dx, dy) || 1;
  ship.vx = (dx / dist) * 150;
  ship.vy = (dy / dist) * 150;
}

function endRun(world, reason) {
  world.scanning = null;
  if (reason === 'won') {
    world.phase = 'won';
    world.events.push('win');
    addLog(world, `Expedition complete — ${world.surveyed} worlds surveyed. The Kestrel flies home.`);
  } else {
    world.phase = 'over';
    world.overReason = reason;
    world.events.push('lose');
    const why =
      reason === 'wrecked'
        ? 'Hull destroyed in the belt.'
        : reason === 'adrift'
          ? 'Out of fuel, adrift in the dark.'
          : 'The expedition window closed.';
    addLog(world, `Mission ended — ${why}`);
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Re-exported for the dock menu in main.js.
export { upgradeCost, upgradeLevel };
