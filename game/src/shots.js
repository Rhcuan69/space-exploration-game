// Astral Drift — the screenshot scenes behind ?shot=start|play|scan|end.
// Each scene plays the real rules forward from a fresh expedition for a fixed
// number of steps, steered by a simple autopilot (thrust toward the nearest
// unsurveyed world, hold the scan when in range, refuel at a station when the
// tank runs low), so every frame is what a short game really looks like and
// the same seed always gives the same frame.

import { WORLD, SHIP, SCAN } from './config.js';
import { createWorld, stepWorld } from './simulation.js';
import { buyFuel } from './economy.js';

const STEP = 1 / 60;
const START_SECONDS = 4;
const PLAY_SECONDS = 46;
const SCAN_SECONDS = 95;
const END_LIMIT_SECONDS = 360;

/**
 * Steer the ship toward `target` with arrival damping: full thrust far away,
 * gentle thrust close in, brake when overshooting. Returns an input object.
 */
function steerTo(world, target) {
  const ship = world.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const want = Math.min(240, dist * 0.9); // desired speed toward the target
  const vx = dist > 0.01 ? (dx / dist) * want : 0;
  const vy = dist > 0.01 ? (dy / dist) * want : 0;
  const dvx = vx - ship.vx;
  const dvy = vy - ship.vy;
  const dead = 6;
  return {
    up: dvy < -dead,
    down: dvy > dead,
    left: dvx < -dead,
    right: dvx > dead,
    scan: false,
    brake: Math.hypot(dvx, dvy) < 4 && dist < 60,
  };
}

/** Nearest station to the ship. */
function nearestStation(world) {
  let best = null;
  let bestDist = Infinity;
  for (const station of world.galaxy.stations) {
    const dist = Math.hypot(station.x - world.ship.x, station.y - world.ship.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = station;
    }
  }
  return { station: best, dist: bestDist };
}

/** Nearest unsurveyed planet to the ship. */
function nearestPlanet(world) {
  let best = null;
  let bestDist = Infinity;
  for (const planet of world.galaxy.planets) {
    if (planet.surveyed) continue;
    const dist = Math.hypot(planet.x - world.ship.x, planet.y - world.ship.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = planet;
    }
  }
  return { planet: best, dist: bestDist };
}

/**
 * One autopilot decision for the current state: refuel when the tank is low,
 * scan when a world is in range, otherwise fly to the nearest unsurveyed
 * world. When docked, it buys fuel and launches again.
 */
export function autopilot(world) {
  const ship = world.ship;
  if (world.docked) {
    buyFuel(world);
    return { up: true, down: false, left: false, right: false, scan: false, brake: false };
  }
  const { planet } = nearestPlanet(world);
  if (planet) {
    const dist = Math.hypot(planet.x - ship.x, planet.y - ship.y) - planet.radius;
    if (dist < SCAN.range * 0.55) {
      return { up: false, down: false, left: false, right: false, scan: true, brake: true };
    }
  }
  if (ship.fuel < 26) {
    const { station } = nearestStation(world);
    const input = steerTo(world, station);
    return { ...input, scan: false };
  }
  if (planet) return { ...steerTo(world, planet), scan: false };
  return { up: false, down: false, left: false, right: false, scan: false, brake: true };
}

/** Run the simulation forward `seconds` under the autopilot. */
function playFor(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.phase !== 'playing') break;
    stepWorld(world, autopilot(world), STEP);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title over the home system. play: mid-flight, two worlds
 * surveyed, scanning a third. scan: a scan beam in progress with a full log.
 * end: the expedition complete, eight worlds surveyed.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'scan' && name !== 'end') {
    // Title: let the home system drift a little so the backdrop is alive.
    for (let i = 0; i < Math.round(START_SECONDS / STEP); i += 1) {
      stepWorld(world, { up: false, down: false, left: false, right: false, scan: false, brake: false }, STEP);
    }
    return 'title';
  }
  if (name === 'end') {
    playFor(world, END_LIMIT_SECONDS);
    return world.phase === 'won' ? 'won' : 'play';
  }
  if (name === 'scan') {
    // Stop mid-scan of the third world: two surveyed, a beam in progress.
    const maxSteps = Math.round(SCAN_SECONDS / STEP);
    for (let i = 0; i < maxSteps; i += 1) {
      if (world.phase !== 'playing') break;
      stepWorld(world, autopilot(world), STEP);
      const target = world.scanning;
      if (world.surveyed >= 2 && target && !target.surveyed && target.scan > 0.25 && target.scan < 0.95) break;
    }
    return 'play';
  }
  playFor(world, PLAY_SECONDS);
  return 'play';
}

/** A fresh world for a screenshot scene (the game's fixed seed). */
export function shotWorld() {
  return createWorld(WORLD.seed);
}
