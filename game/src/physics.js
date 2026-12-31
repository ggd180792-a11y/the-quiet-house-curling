// Stone physics: sliding friction, curl from rotation, sweeping that warms the
// ice, and elastic stone-on-stone collisions. Pure functions over plain stone
// objects, so the AI and the aim preview run the exact physics the game plays.
import { ICE, SHEET, STONE_RADIUS } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x, y,
    vx: 0, vy: 0,
    spin: 0,          // signed rotation; its sign is the curl direction
    angle: Math.random() * Math.PI * 2, // handle orientation, purely visual
    active: true,     // still in play (not removed by hog line / bounds)
    delivered: false, // the stone currently being thrown
    touchedStone: false,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function anyMoving(stones) {
  return stones.some((s) => s.active && stoneSpeed(s) > 0);
}

/** Speed a stone needs at the hack to slide `distance` and stop, unswept. */
export function drawSpeedFor(distance, ice = null) {
  const friction = ICE.friction * (ice ? ice.frictionScale : 1);
  return Math.sqrt(2 * friction * Math.max(0, distance));
}

/**
 * Advance every active stone by dt seconds.
 * `sweep` is { stoneId, intensity 0..1 } while brushes are on that stone's ice.
 * `onCollide(a, b, impactSpeed)` fires for each fresh stone contact.
 * Returns true while anything is still moving.
 */
export function stepPhysics(stones, dt, sweep = null, onCollide = null, ice = null) {
  for (const stone of stones) {
    if (!stone.active) continue;
    const speed = stoneSpeed(stone);
    if (speed <= 0) continue;

    const swept = sweep && sweep.stoneId === stone.id && sweep.intensity > 0;
    const warmth = swept ? Math.min(1, sweep.intensity) : 0;

    // Curl: rotation drags the stone sideways, harder as it slows — which is
    // why a draw bends late, near the house, and why sweeping straightens it.
    if (stone.spin !== 0) {
      const lateBend = Math.min(1.15, Math.max(0.35, 1.3 - speed / 8));
      const curl = ICE.curlAccel * (ice ? ice.curlScale : 1) * lateBend * (1 - warmth * (1 - ICE.sweptCurlFactor));
      const px = -stone.vy / speed;
      const py = stone.vx / speed;
      stone.vx += px * curl * Math.sign(stone.spin) * dt;
      stone.vy += py * curl * Math.sign(stone.spin) * dt;
    }

    // Directional sweeping: brushes worked on one side of the line can
    // coax the stone a whisper that way. A/D while sweeping chooses a side.
    if (warmth > 0 && sweep.bias) {
      stone.vy += sweep.bias * 0.035 * warmth * dt;
    }

    // Friction: a steady deceleration along the direction of travel.
    const baseFriction = ICE.friction * (ice ? ice.frictionScale : 1);
    const sweptFriction = ICE.sweptFriction * (ice ? ice.frictionScale : 1);
    const friction = baseFriction - warmth * (baseFriction - sweptFriction);
    const newSpeed = Math.max(0, speed - friction * dt);
    if (newSpeed < ICE.stopSpeed && speed < 0.35) {
      stone.vx = 0;
      stone.vy = 0;
    } else {
      const scale = newSpeed / speed;
      stone.vx *= scale;
      stone.vy *= scale;
    }

    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    // A stone driven well clear of the sheet is out of the story: stop it at
    // the boards instead of letting it slide across the arena floor.
    if (stone.x > SHEET.right + 0.7 || stone.x < SHEET.left - 1
      || Math.abs(stone.y) > SHEET.halfWidth + 0.8) {
      stone.active = false;
      stone.vx = 0;
      stone.vy = 0;
    }
    stone.angle += stone.spin * dt * 0.9;
    stone.spin *= Math.max(0, 1 - 0.06 * dt);
  }

  collideStones(stones, onCollide);
  return anyMoving(stones);
}

/** Equal-mass elastic collisions with a little energy lost to the clack. */
export function collideStones(stones, onCollide = null) {
  const minDist = STONE_RADIUS * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.active) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.active) continue;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dist = Math.hypot(dx, dy);
      if (dist >= minDist) continue;
      if (dist < 1e-6) { dx = 1; dy = 0; dist = 1; }
      const nx = dx / dist;
      const ny = dy / dist;

      // Separate overlapping stones so they never rest inside each other.
      const push = (minDist - dist) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;

      const relNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relNormal >= 0) continue; // already parting

      const impulse = -(1 + ICE.restitution) * relNormal / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;

      // A struck stone picks up a whisper of the striker's rotation.
      b.spin += a.spin * 0.18;
      a.spin *= 0.82;
      a.touchedStone = true;
      b.touchedStone = true;
      if (onCollide) onCollide(a, b, Math.abs(relNormal));
    }
  }
}

/** Launch a fresh stone from the hack along `angle` at `speed`, curling `curl` (-1|1). */
export function deliverStone(team, angle, speed, curl) {
  const stone = makeStone(team, SHEET.hackX, 0);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = curl * 1.6;
  stone.angle = angle;
  stone.delivered = true;
  return stone;
}

/**
 * Simulate a whole shot on a clone of `stones` and return the resting stones.
 * The AI searches with this; the player's preview uses previewPath instead.
 */
export function simulateShot(stones, team, angle, speed, curl, sweepPlan = null, ice = null) {
  const sim = cloneStones(stones);
  const thrown = deliverStone(team, angle, speed, curl);
  thrown.id = -1;
  sim.push(thrown);
  const dt = 1 / 45;
  for (let t = 0; t < 14; t += dt) {
    const sweep = sweepPlan && sweepPlan(thrown, t)
      ? { stoneId: thrown.id, intensity: 1 }
      : null;
    if (!stepPhysics(sim, dt, sweep, null, ice)) break;
  }
  return sim;
}

/** Dotted aim line: where this shot would travel with no stones in the way. */
export function previewPath(angle, speed, curl, ice = null) {
  const ghost = deliverStone(0, angle, speed, curl);
  const points = [{ x: ghost.x, y: ghost.y }];
  const dt = 1 / 30;
  for (let t = 0; t < 14; t += dt) {
    const moving = stepPhysics([ghost], dt, null, null, ice);
    if (points.length === 0 || Math.hypot(ghost.x - points[points.length - 1].x, ghost.y - points[points.length - 1].y) > 0.55) {
      points.push({ x: ghost.x, y: ghost.y });
    }
    if (!moving) break;
  }
  return { points, rest: { x: ghost.x, y: ghost.y } };
}
