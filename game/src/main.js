// Astral Drift — the game loop. Wires the simulation, the renderer and the
// input together: title, play, pause, dock trading, win and game over, plus a
// tiny synthesized soundscape (WebAudio oscillators, no audio files). With a
// ?shot=name query it stages one deterministic screenshot scene instead of
// playing, so the screenshots are real frames of the real rules.

import { WORLD, VIEW } from './config.js';
import { createWorld, stepWorld, finalScore, undock } from './simulation.js';
import { createRenderer, drawFrame, followCamera } from './render.js';
import { createInput, attachInput, wasPressed, endFrame } from './input.js';
import { stageShot, shotWorld } from './shots.js';
import { buyFuel, buyRepair, buyUpgrade } from './economy.js';

const STEP = 1 / 60;
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : WORLD.seed;

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const renderer = createRenderer(canvas);
const input = createInput();
attachInput(input);

let world = shotName ? shotWorld() : createWorld(seed);
let screen = shotName ? stageShot(shotName, world) : 'title';
let camera = followCamera(world);
let muted = false;
let audio = null;
let lastNow = 0;
let accumulator = 0;

/** Lazily create the audio context on the first user gesture. */
function ensureAudio() {
  if (audio || muted) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    audio = null;
  }
}

/** A short synthesized blip: frequency slide from `from` to `to` Hz. */
function blip(from, to, seconds, gainValue = 0.06) {
  if (!audio || muted) return;
  try {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, audio.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), audio.currentTime + seconds);
    gain.gain.setValueAtTime(gainValue, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + seconds);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + seconds);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

function playEvents(events) {
  for (const event of events) {
    if (event === 'survey') {
      blip(660, 990, 0.18);
      setTimeout(() => blip(990, 1320, 0.22), 120);
    } else if (event === 'hit') {
      blip(160, 60, 0.25, 0.1);
    } else if (event === 'dock' || event === 'buy') {
      blip(520, 780, 0.12);
    } else if (event === 'denied') {
      blip(220, 140, 0.15, 0.05);
    } else if (event === 'win') {
      [523, 659, 784, 1046].forEach((note, i) => setTimeout(() => blip(note, note, 0.25), i * 130));
    } else if (event === 'lose') {
      blip(330, 110, 0.5, 0.08);
    }
  }
}

/** Spend one dock-menu key press: 1 fuel, 2 repair, 3-5 upgrades, 0 launch. */
function dockAction(world, key) {
  let ok = false;
  if (key === 'one') ok = buyFuel(world) > 0;
  else if (key === 'two') ok = buyRepair(world) > 0;
  else if (key === 'three') ok = buyUpgrade(world, 'tank');
  else if (key === 'four') ok = buyUpgrade(world, 'scanner');
  else if (key === 'five') ok = buyUpgrade(world, 'engine');
  else if (key === 'zero' || key === 'escape') {
    undock(world);
    return;
  } else return;
  world.events.push(ok ? 'buy' : 'denied');
}

function frame(nowMs) {
  const now = nowMs / 1000;
  const dt = Math.min(0.1, lastNow === 0 ? STEP : now - lastNow);
  lastNow = now;

  if (wasPressed(input, 'mute')) {
    muted = !muted;
    ensureAudio();
  }

  if (screen === 'title') {
    ensureAudio();
    if (wasPressed(input, 'confirm') || input.mouse.clicked) {
      world = createWorld(seed);
      screen = 'play';
      camera = followCamera(world);
    }
    // The title drifts over the home system: idle the clock, no input.
    stepWorld(world, { up: false, down: false, left: false, right: false, scan: false, brake: false }, dt);
  } else if (screen === 'play') {
    if (wasPressed(input, 'pause')) {
      screen = 'paused';
    } else {
      if (world.docked) {
        for (const key of ['one', 'two', 'three', 'four', 'five', 'zero', 'escape']) {
          if (wasPressed(input, key)) dockAction(world, key);
        }
      }
      accumulator += dt;
      let steps = 0;
      while (accumulator >= STEP && steps < 5) {
        stepWorld(world, input.held, STEP);
        playEvents(world.events);
        accumulator -= STEP;
        steps += 1;
        if (world.phase === 'won') screen = 'won';
        else if (world.phase === 'over') screen = 'over';
      }
      if (steps === 5) accumulator = 0;
      camera = followCamera(world);
    }
  } else if (screen === 'paused') {
    if (wasPressed(input, 'pause') || wasPressed(input, 'confirm')) screen = 'play';
  } else if (screen === 'won' || screen === 'over') {
    if (wasPressed(input, 'confirm')) {
      world = createWorld(seed);
      screen = 'title';
      camera = followCamera(world);
    }
  }

  drawFrame(renderer, world, screen, camera, now);
  endFrame(input);
  requestAnimationFrame(frame);
}

if (shotName) {
  // Screenshot mode: one deterministic frame, then stop. The frame clock is
  // fixed so the same seed always renders the same pixels. The title shot
  // looks at empty sky between the systems, so the briefing reads clean.
  camera = followCamera(world);
  if (shotName === 'start') camera = { x: 2460, y: 200 };
  drawFrame(renderer, world, screen, camera, 12.5);
  document.title = `Astral Drift — ${shotName}`;
} else {
  requestAnimationFrame(frame);
}

// Keep the score handy for the dossier's own checks and for debugging.
window.__astral = {
  get world() {
    return world;
  },
  get screen() {
    return screen;
  },
  score: () => finalScore(world),
};
