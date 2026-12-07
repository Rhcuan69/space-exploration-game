// Astral Drift — everything the eye sees. One canvas, one camera, drawn from the
// simulation state each frame: nebula and parallax stars, planets with seeded
// surfaces, the ship, the scan beam, then the HUD (fuel, hull, credits, data,
// clock), the expedition log, the minimap, and the title, dock, win and
// game-over screens. No game logic lives here.

import { WORLD, SHIP, SCAN, MISSION, VIEW } from './config.js';
import { makeRandom, hashString } from './random.js';
import { finalScore, clockStamp } from './simulation.js';
import { fuelPrice, repairPrice, upgradeCost, upgradeMaxed, scanTimeNow } from './economy.js';

const FONT = 'ui-monospace, Menlo, Consolas, monospace';
const CYAN = '#5fe8ff';
const AMBER = '#ffc95e';
const PANEL = 'rgba(7, 16, 34, 0.82)';
const PANEL_EDGE = 'rgba(95, 232, 255, 0.45)';

/** Build the renderer for a canvas: pre-renders the nebula once. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const nebula = document.createElement('canvas');
  nebula.width = 1600;
  nebula.height = 1000;
  paintNebula(nebula.getContext('2d'), nebula.width, nebula.height);
  return { canvas, ctx, nebula };
}

function paintNebula(ctx, width, height) {
  const rng = makeRandom(99);
  const blobs = [
    ['#3b2d8f', 0.5], ['#0f5f7a', 0.45], ['#7a2d5f', 0.4], ['#1d4d3a', 0.4],
    ['#8f5a1d', 0.35], ['#2d3a8f', 0.4], ['#0f7a5f', 0.35],
  ];
  for (let i = 0; i < 16; i += 1) {
    const [color, alpha] = blobs[i % blobs.length];
    const x = rng.range(0, width);
    const y = rng.range(0, height);
    const r = rng.range(180, 460);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, hexA(color, alpha));
    grad.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function hexA(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Camera top-left in world coordinates, following the ship and clamped. */
export function followCamera(world) {
  const ship = world.ship;
  const x = clamp(ship.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
  const y = clamp(ship.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
  return { x, y };
}

/**
 * Draw one frame. `screen` is 'title' | 'play' | 'paused' | 'won' | 'over';
 * the dock menu draws over 'play' when world.docked is set. `now` is seconds
 * for twinkle and rotation animation.
 */
export function drawFrame(renderer, world, screen, camera, now) {
  const { ctx } = renderer;
  const W = VIEW.width;
  const H = VIEW.height;
  ctx.save();
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, W, H);

  // Nebula backdrop, drifting slightly against the camera: a screen-sized
  // source rect, so the backdrop always covers the whole frame.
  const nx = Math.floor((camera.x * 0.05) % 320);
  const ny = Math.floor((camera.y * 0.05) % 200);
  ctx.globalAlpha = 0.9;
  ctx.drawImage(renderer.nebula, nx, ny, VIEW.width, VIEW.height, 0, 0, VIEW.width, VIEW.height);
  ctx.globalAlpha = 1;

  drawStars(ctx, world, camera, now);
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  drawPlanets(ctx, world, now);
  drawStations(ctx, world, now);
  drawAsteroids(ctx, world);
  if (screen !== 'title') drawScanBeam(ctx, world, now);
  if (screen !== 'title') drawShip(ctx, world, now);
  ctx.restore();

  if (screen === 'title') {
    drawTitle(ctx, world, now);
  } else {
    drawHud(ctx, world);
    drawLog(ctx, world);
    drawMinimap(ctx, world, camera);
    drawHint(ctx, world, screen);
    if (world.docked && world.phase === 'playing' && screen === 'play') drawDockMenu(ctx, world);
    if (screen === 'paused') drawPaused(ctx);
    if (screen === 'won') drawEnd(ctx, world, true, now);
    if (screen === 'over') drawEnd(ctx, world, false, now);
  }
  ctx.restore();
}

function drawStars(ctx, world, camera, now) {
  for (const star of world.galaxy.stars) {
    const par = 0.3 + star.layer * 0.35;
    let x = (star.x - camera.x * par) % VIEW.width;
    let y = (star.y - camera.y * par) % VIEW.height;
    if (x < 0) x += VIEW.width;
    if (y < 0) y += VIEW.height;
    const tw = 0.55 + 0.45 * Math.sin(now * 1.7 + star.twinkle);
    ctx.globalAlpha = tw * (0.5 + star.layer * 0.25);
    ctx.fillStyle = star.layer === 2 ? '#cfe9ff' : '#8fb8d8';
    ctx.fillRect(x, y, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

function drawPlanets(ctx, world, now) {
  for (const planet of world.galaxy.planets) {
    const { x, y, radius } = planet;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(x, y, radius * 0.7, x, y, radius * 1.7);
    glow.addColorStop(0, hexA(planet.glow, 0.16));
    glow.addColorStop(1, hexA(planet.glow, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.7, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    const body = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.1, x, y, radius);
    body.addColorStop(0, planet.base);
    body.addColorStop(1, planet.deep);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    // Seeded surface marks (craters or bands), clipped to the disc.
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.clip();
    const rng = makeRandom(hashString(planet.name));
    if (planet.kind === 'gas') {
      for (let i = 0; i < 5; i += 1) {
        ctx.fillStyle = hexA(planet.glow, 0.14 + rng.next() * 0.12);
        const bandY = y - radius + ((i + 0.5) / 5) * radius * 2;
        ctx.fillRect(x - radius, bandY - radius * 0.09, radius * 2, radius * 0.18);
      }
    } else {
      for (let i = 0; i < 6; i += 1) {
        const cx = x + rng.range(-radius * 0.7, radius * 0.7);
        const cy = y + rng.range(-radius * 0.7, radius * 0.7);
        const cr = rng.range(radius * 0.08, radius * 0.2);
        ctx.fillStyle = hexA(planet.deep, 0.5);
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hexA(planet.glow, 0.25);
        ctx.beginPath();
        ctx.arc(cx - cr * 0.25, cy - cr * 0.25, cr * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Night side.
    const night = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
    night.addColorStop(0, 'rgba(0,0,0,0)');
    night.addColorStop(1, 'rgba(0,0,10,0.5)');
    ctx.fillStyle = night;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
    // Ring for gas giants.
    if (planet.ring) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.42);
      ctx.strokeStyle = hexA(planet.glow, 0.55);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.7, radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Scan ring while scanning, checkmark when surveyed.
    if (planet.scan > 0 && !planet.surveyed) {
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, radius + 12, -Math.PI / 2, -Math.PI / 2 + planet.scan * Math.PI * 2);
      ctx.stroke();
    }
    if (planet.surveyed) {
      ctx.strokeStyle = '#7dffa8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#7dffa8';
      ctx.font = `bold ${Math.round(radius * 0.7)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', x, y - radius - 16);
    }
    // Name label.
    ctx.fillStyle = planet.surveyed ? '#9fe8b4' : '#e8f2ff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(planet.name.toUpperCase(), x, y + radius + 8);
    ctx.fillStyle = 'rgba(232, 242, 255, 0.6)';
    ctx.font = `11px ${FONT}`;
    ctx.fillText(planet.label, x, y + radius + 25);
  }
}

function drawStations(ctx, world, now) {
  for (const station of world.galaxy.stations) {
    const { x, y, radius } = station;
    ctx.strokeStyle = hexA(AMBER, 0.35);
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(x, y, radius + 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Rotating ring.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(now * 0.25);
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * radius, Math.sin(a) * radius, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#0b1526';
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 201, 94, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(station.name.toUpperCase(), x, y + radius + 32);
    ctx.fillStyle = 'rgba(232, 242, 255, 0.6)';
    ctx.font = `11px ${FONT}`;
    ctx.fillText('STATION — DOCK TO TRADE', x, y + radius + 49);
  }
}

function drawAsteroids(ctx, world) {
  for (const rock of world.galaxy.asteroids) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.rot);
    ctx.fillStyle = `rgba(${Math.round(150 * rock.shade)}, ${Math.round(150 * rock.shade)}, ${Math.round(160 * rock.shade)}, 0.95)`;
    ctx.beginPath();
    const points = 7;
    for (let i = 0; i < points; i += 1) {
      const a = (i / points) * Math.PI * 2;
      const r = rock.radius * (0.75 + 0.25 * Math.sin(i * 2.7 + rock.rot));
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawShip(ctx, world, now) {
  const ship = world.ship;
  if (ship.invulnerable > 0 && Math.floor(now * 12) % 2 === 0) return; // blink while hit
  ctx.save();
  ctx.translate(ship.x, ship.y);
  // Engine flame while thrusting.
  const moving = Math.hypot(ship.vx, ship.vy) > 20;
  ctx.rotate(ship.angle);
  if (moving) {
    const flick = 10 + 6 * Math.sin(now * 31);
    ctx.fillStyle = 'rgba(255, 170, 60, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-12, 5);
    ctx.lineTo(-12 - flick, 0);
    ctx.lineTo(-12, -5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a swept dart with a cyan canopy.
  ctx.fillStyle = '#dfe9f5';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-12, 10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, -10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CYAN;
  ctx.beginPath();
  ctx.arc(4, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Soft glow.
  ctx.fillStyle = 'rgba(95, 232, 255, 0.10)';
  ctx.beginPath();
  ctx.arc(ship.x, ship.y, 30, 0, Math.PI * 2);
  ctx.fill();
}

function drawScanBeam(ctx, world, now) {
  const target = world.scanning;
  if (!target || target.surveyed) return;
  const ship = world.ship;
  const pulse = 0.5 + 0.3 * Math.sin(now * 11);
  ctx.strokeStyle = `rgba(95, 232, 255, ${pulse})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = CYAN;
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`SCANNING ${Math.round(target.scan * 100)}% — HOLD E`, target.x, target.y - target.radius - 34);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function drawHud(ctx, world) {
  const ship = world.ship;
  panel(ctx, 12, 12, 640, 54);
  // Fuel.
  ctx.fillStyle = '#e8f2ff';
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('FUEL', 24, 28);
  bar(ctx, 70, 20, 150, 14, ship.fuel / ship.maxFuel, '#ffb347');
  ctx.fillText(`${Math.ceil(ship.fuel)} / ${ship.maxFuel}`, 228, 28);
  // Hull.
  ctx.fillText('HULL', 24, 50);
  bar(ctx, 70, 42, 150, 14, ship.hull / SHIP.hull, ship.hull > 30 ? '#7dffa8' : '#ff5e5e');
  ctx.fillText(`${Math.ceil(ship.hull)}%`, 228, 50);
  // Credits and data.
  ctx.fillStyle = AMBER;
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText(`◈ ${ship.credits} CR`, 320, 28);
  ctx.fillStyle = '#e8f2ff';
  ctx.fillText(`DATA ${world.surveyed}/${SCAN.goal}`, 320, 50);
  ctx.fillStyle = '#9fb4d8';
  ctx.font = `11px ${FONT}`;
  ctx.fillText(`UPG TANK ${ship.upgrades.tank} · SCAN ${ship.upgrades.scanner} · ENG ${ship.upgrades.engine}`, 460, 28);
  ctx.fillText(`SCORE ${world.ship.earned + world.surveyed * 150}`, 460, 50);

  // Mission clock, top right.
  const left = Math.max(0, Math.ceil(world.timeLeft));
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  const urgent = left <= 60 && world.phase === 'playing';
  panel(ctx, VIEW.width - 212, 12, 200, 54);
  ctx.fillStyle = urgent ? '#ff5e5e' : '#e8f2ff';
  ctx.font = `bold 20px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`T-${mm}:${ss}`, VIEW.width - 112, 30);
  ctx.fillStyle = '#9fb4d8';
  ctx.font = `11px ${FONT}`;
  ctx.fillText(world.phase === 'won' ? 'EXPEDITION COMPLETE' : 'WINDOW CLOSES', VIEW.width - 112, 52);
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
}

function drawLog(ctx, world) {
  const x = 12;
  const y = 78;
  const w = 360;
  const lines = world.log.slice(-6);
  const h = 26 + lines.length * 20;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = CYAN;
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('— EXPEDITION LOG —', x + 12, y + 15);
  ctx.font = `12px ${FONT}`;
  lines.forEach((entry, i) => {
    ctx.fillStyle = i === lines.length - 1 ? '#ffffff' : 'rgba(232, 242, 255, 0.75)';
    ctx.fillText(`${entry.at}  ${truncate(entry.text, 52)}`, x + 12, y + 38 + i * 20);
  });
  if (lines.length === 0) {
    ctx.fillStyle = 'rgba(232, 242, 255, 0.6)';
    ctx.fillText('No surveys yet. Fly to a world, hold E.', x + 12, y + 38);
  }
}

function drawMinimap(ctx, world, camera) {
  const w = VIEW.minimapWidth;
  const h = VIEW.minimapHeight;
  const x = VIEW.width - w - 12;
  const y = VIEW.height - h - 12;
  panel(ctx, x, y, w, h);
  const sx = w / WORLD.width;
  const sy = h / WORLD.height;
  ctx.fillStyle = 'rgba(95, 232, 255, 0.25)';
  for (const planet of world.galaxy.planets) {
    ctx.beginPath();
    ctx.arc(x + planet.x * sx, y + planet.y * sy, planet.surveyed ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fillStyle = planet.surveyed ? '#7dffa8' : AMBER;
    ctx.fill();
  }
  for (const station of world.galaxy.stations) {
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(x + station.x * sx - 3, y + station.y * sy - 3, 6, 6);
  }
  // Viewport.
  ctx.strokeStyle = 'rgba(232, 242, 255, 0.5)';
  ctx.strokeRect(x + camera.x * sx, y + camera.y * sy, VIEW.width * sx, VIEW.height * sy);
  // Ship arrow.
  const ship = world.ship;
  ctx.save();
  ctx.translate(x + ship.x * sx, y + ship.y * sy);
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, 4);
  ctx.lineTo(-4, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#9fb4d8';
  ctx.font = `10px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('CHART — KESTREL SECTOR', x + 6, y - 8 < 12 ? y + 12 : y - 8);
}

function drawHint(ctx, world, screen) {
  if (screen !== 'play') return;
  let hint = 'WASD / ARROWS thrust · SPACE brake · E scan · M sound · P pause';
  if (world.docked) hint = 'DOCKED — press 1 fuel · 2 repair · 3 tank · 4 scanner · 5 engine · 0 launch';
  else if (world.scanning && !world.scanning.surveyed && world.phase === 'playing') hint = `HOLD E — scanning ${world.scanning.name} (${Math.round(world.scanning.scan * 100)}%)`;
  else if (world.ship.fuel <= 20) hint = '⚠ FUEL LOW — reach a station (gold squares on the chart) or the run ends adrift';
  ctx.font = `13px ${FONT}`;
  const w = ctx.measureText(hint).width + 24;
  const x = (VIEW.width - w) / 2;
  const y = VIEW.height - 34;
  panel(ctx, x, y, w, 26);
  ctx.fillStyle = '#e8f2ff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(hint, VIEW.width / 2, y + 13);
}

function drawTitle(ctx, world, now) {
  // Dim the galaxy behind the briefing.
  ctx.fillStyle = 'rgba(4, 6, 15, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = CYAN;
  ctx.font = `bold 64px ${FONT}`;
  ctx.fillText('ASTRAL DRIFT', VIEW.width / 2, 170);
  ctx.fillStyle = AMBER;
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText('— THE KESTREL EXPEDITION —', VIEW.width / 2, 208);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = `16px ${FONT}`;
  const lines = [
    'Five minutes on the clock. Nine worlds. One small survey ship.',
    'Fly the Kestrel across the sector, hold E to scan a world,',
    'sell the data at a station, and keep the tank full —',
    'survey 8 worlds before the window closes to bring her home.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 268 + i * 26));
  ctx.fillStyle = '#9fb4d8';
  ctx.font = `14px ${FONT}`;
  ctx.fillText('WASD / ARROWS — thrust      SPACE — brake      E — scan (hold)      M — sound      P — pause', VIEW.width / 2, 420);
  ctx.fillText('Dock at a gold station to sell data, refuel, repair and upgrade.', VIEW.width / 2, 448);
  const blink = Math.floor(now / 0.6) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('PRESS ENTER TO LAUNCH', VIEW.width / 2, 520);
  }
  ctx.fillStyle = 'rgba(232, 242, 255, 0.55)';
  ctx.font = `12px ${FONT}`;
  ctx.fillText('A complete game in one file set — no network, no downloads, just the void.', VIEW.width / 2, 580);
}

function drawDockMenu(ctx, world) {
  const station = world.docked;
  const ship = world.ship;
  const w = 520;
  const h = 330;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = AMBER;
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillText(station.name.toUpperCase(), x + 24, y + 30);
  ctx.fillStyle = '#9fb4d8';
  ctx.font = `12px ${FONT}`;
  ctx.fillText('Survey data sold on arrival. The window keeps running — trade fast.', x + 24, y + 54);
  const rows = [
    ['1', `Refuel — fill tank (${fuelPrice(world)} cr)`, `fuel ${Math.ceil(ship.fuel)}/${ship.maxFuel}`],
    ['2', `Repair hull (${repairPrice(world)} cr)`, `hull ${Math.ceil(ship.hull)}%`],
    ['3', `Tank +50 max fuel (${upgradeCost(world, 'tank')} cr)`, upgradeMaxed(world, 'tank') ? 'MAXED' : `level ${ship.upgrades.tank}`],
    ['4', `Scanner — faster scans (${upgradeCost(world, 'scanner')} cr)`, upgradeMaxed(world, 'scanner') ? 'MAXED' : `${scanTimeNow(world).toFixed(1)}s / scan`],
    ['5', `Engine +18% thrust (${upgradeCost(world, 'engine')} cr)`, upgradeMaxed(world, 'engine') ? 'MAXED' : `level ${ship.upgrades.engine}`],
  ];
  rows.forEach((row, i) => {
    const ry = y + 92 + i * 40;
    ctx.fillStyle = CYAN;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(`[${row[0]}]`, x + 24, ry);
    ctx.fillStyle = '#e8f2ff';
    ctx.font = `15px ${FONT}`;
    ctx.fillText(row[1], x + 66, ry);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(row[2], x + w - 24, ry);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillText('[0]  LAUNCH  —  back to the void', x + 24, y + h - 28);
  ctx.fillStyle = AMBER;
  ctx.font = `bold 14px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`◈ ${ship.credits} CR`, x + w - 24, y + 30);
  ctx.textAlign = 'left';
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4, 6, 15, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 36px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
  ctx.fillStyle = '#9fb4d8';
  ctx.font = `15px ${FONT}`;
  ctx.fillText('Press P to keep flying', VIEW.width / 2, VIEW.height / 2 + 36);
}

function drawEnd(ctx, world, won, now) {
  ctx.fillStyle = 'rgba(4, 6, 15, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7dffa8' : '#ff5e5e';
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillText(won ? 'EXPEDITION COMPLETE' : 'MISSION ENDED', VIEW.width / 2, 220);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = `17px ${FONT}`;
  const reason =
    won ? 'Eight worlds surveyed. The Kestrel flies home with a full hold.'
    : world.overReason === 'wrecked'
      ? 'Hull destroyed in the asteroid belt.'
      : world.overReason === 'adrift'
        ? 'Out of fuel, adrift in the dark.'
        : 'The expedition window closed.';
  ctx.fillText(reason, VIEW.width / 2, 262);
  const stats = [
    `Worlds surveyed  ${world.surveyed} / ${SCAN.goal}`,
    `Survey data sold  ${world.ship.earned} cr`,
    `Credits held  ${world.ship.credits} cr`,
    `Time left  ${clockStamp(world.timeLeft)}`,
    `Hull  ${Math.ceil(world.ship.hull)}%`,
    `FINAL SCORE  ${finalScore(world)}`,
  ];
  stats.forEach((line, i) => {
    ctx.fillStyle = i === stats.length - 1 ? AMBER : '#e8f2ff';
    ctx.font = i === stats.length - 1 ? `bold 20px ${FONT}` : `16px ${FONT}`;
    ctx.fillText(line, VIEW.width / 2, 320 + i * 30);
  });
  const blink = Math.floor(now / 0.6) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('PRESS ENTER TO FLY AGAIN', VIEW.width / 2, 540);
  }
}

function truncate(text, max) {
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
