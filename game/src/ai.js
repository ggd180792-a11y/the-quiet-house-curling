// The Frost skip. It reads the house the way a skip does — who is counting,
// where the guards stand, who holds the hammer — names a handful of honest
// candidate shots (guard, draw, freeze, takeout), plays each one out in the
// real physics, and throws the one whose resting house it likes best.
import { SHEET, STONES_PER_END } from './config.js';
import { drawSpeedFor, simulateShot } from './physics.js';
import { distanceToButton, inFreeGuardZone, inHouse, scoreEnd, settleStones } from './rules.js';

function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
}

/** How much a resting house is worth to `team`, in rough points. */
export function evaluatePosition(stones, team, context) {
  const { hammer, stonesLeft } = context;
  const settled = stones.map((s) => ({ ...s }));
  settleStones(settled, -1);
  const score = scoreEnd(settled);
  let value = 0;

  if (score.team === team) value += score.points * 10;
  else if (score.team === 1 - team) value -= score.points * 10;

  // Shot stone and second shot are worth more than the raw count shows.
  const ranked = settled
    .filter(inHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  ranked.forEach((stone, index) => {
    const weight = [4.5, 2.2, 1.1, 0.5][index] || 0.2;
    value += (stone.team === team ? weight : -weight);
    value += (stone.team === team ? 1 : -1) * Math.max(0, 1.6 - distanceToButton(stone)) * 0.7;
  });

  // Stones in the house are the makings of a multiple score, not just counters.
  for (const stone of settled.filter(inHouse)) {
    value += stone.team === team ? 1.1 : -1.1;
  }

  // A guard in front of your counting stone is a roof over it.
  for (const guard of settled.filter(inFreeGuardZone)) {
    const sheltered = ranked.find(
      (s) => s.team === guard.team && Math.abs(s.y - guard.y) < 0.55 && s.x > guard.x,
    );
    const worth = sheltered ? 4.2 : 2.0;
    value += guard.team === team ? worth : -worth;
  }

  // With hammer and stones running out, a blank is better than giving up one;
  // without hammer, stealing is gold and forcing one is a small win.
  if (stonesLeft <= 1 && score.team === -1) value += hammer === team ? 2.5 : -1;
  return value;
}

function candidateTargets(stones, team, context) {
  const targets = [];
  const ranked = stones
    .filter(inHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const opponentBest = ranked.find((s) => s.team !== team);
  const ownBest = ranked.find((s) => s.team === team);
  const delivery = context.deliveryNumber;

  // Without hammer, the first stone is a guard — that is how steals are built.
  if (delivery === 1 && context.hammer !== team) {
    return [
      { kind: 'guard', x: SHEET.hogX + 1.6, y: 0.2, speedFactor: 1 },
      { kind: 'guard', x: SHEET.hogX + 2.4, y: -0.45, speedFactor: 1 },
    ];
  }

  // Early stones: put a roof up, or draw in behind where a roof will be.
  if (delivery <= 4) {
    targets.push({ kind: 'guard', x: SHEET.hogX + 1.5, y: 0.15, speedFactor: 1 });
    targets.push({ kind: 'guard', x: SHEET.hogX + 2.3, y: -0.5, speedFactor: 1 });
    targets.push({ kind: 'draw', x: SHEET.teeX - 0.4, y: 0.45, speedFactor: 1 });
  }

  // The button, and the quiet corners of the house.
  targets.push({ kind: 'draw', x: SHEET.teeX, y: 0, speedFactor: 1 });
  targets.push({ kind: 'draw', x: SHEET.teeX + 0.55, y: 0.75, speedFactor: 1 });
  targets.push({ kind: 'draw', x: SHEET.teeX + 0.55, y: -0.75, speedFactor: 1 });
  targets.push({ kind: 'draw', x: SHEET.teeX - 0.85, y: 0, speedFactor: 1 });

  if (opponentBest) {
    // Freeze onto its shoulder any time. The takeout is rationed: early stones
    // build the house behind guards, and only a counting stone that truly
    // threatens — very close, or one of several, or late in the end — is worth
    // clearing the sheet for. Otherwise every end degenerates into hit-and-stay.
    targets.push({ kind: 'freeze', x: opponentBest.x - 0.48, y: opponentBest.y, speedFactor: 1 });
    const counting = scoreEnd(stones);
    const threatened = distanceToButton(opponentBest) < 0.42
      || (counting.team !== team && counting.points >= 2)
      || context.stonesThrown[team] >= 6;
    if (context.deliveryNumber > 4 && threatened) {
      targets.push({ kind: 'takeout', x: opponentBest.x, y: opponentBest.y, speedFactor: 1.32 });
      targets.push({ kind: 'takeout', x: opponentBest.x, y: opponentBest.y, speedFactor: 1.55 });
    }
  }
  if (ownBest && !opponentBest) {
    targets.push({ kind: 'guard', x: SHEET.hogX + 2.0, y: ownBest.y * 0.7, speedFactor: 1 });
  }
  return targets;
}

/**
 * Choose a shot for `team`. context: { hammer, stonesThrown, deliveryNumber }.
 * Returns { angle, speed, curl, kind } with a human amount of error in it.
 */
export function chooseAiShot(stones, team, context) {
  const difficulty = context.difficulty || 'skip';
  const angleSteps = difficulty === 'champion' ? [-0.012, -0.006, 0, 0.006, 0.012] : [-0.008, 0, 0.008];
  const speedSteps = difficulty === 'champion' ? [0.978, 0.992, 1.008, 1.022] : [0.985, 1.015];
  const stonesLeft = STONES_PER_END - context.stonesThrown[team];
  const evalContext = { hammer: context.hammer, stonesLeft };
  let best = null;

  for (const target of candidateTargets(stones, team, context)) {
    const distance = Math.hypot(target.x - SHEET.hackX, target.y);
    const baseSpeed = drawSpeedFor(distance, context.ice) * target.speedFactor;
    const baseAngle = Math.atan2(target.y, target.x - SHEET.hackX);

    for (const curl of [1, -1]) {
      // Aim off the line by roughly the curl the stone will take, then let
      // the simulation search around that line.
      const curlOffset = curl * (target.kind === 'takeout' ? 0.016 : 0.044) * (context.ice ? context.ice.curlScale : 1);
      for (const angleStep of angleSteps) {
        for (const speedStep of speedSteps) {
          const angle = baseAngle - curlOffset + angleStep;
          const speed = baseSpeed * speedStep;
          const resting = simulateShot(stones, team, angle, speed, curl, null, context.ice);
          const value = evaluatePosition(resting, team, evalContext)
            + (target.kind === 'guard' && context.deliveryNumber <= 4
              ? (context.hammer !== team ? 7.5 : 2.6) // without hammer, guard first and steal later
              : 0);
          if (!best || value > best.value) {
            best = { angle, speed, curl, kind: target.kind, value };
          }
        }
      }
    }
  }

  // Frost is good, not perfect: a breath of error, less on the last stone.
  const pressure = stonesLeft <= 1 ? 0.55 : 1;
  const wobble = best.kind === 'takeout' ? 1.7 : 1; // hit-and-stay is the hard shot
  const skill = difficulty === 'club' ? 2.3 : difficulty === 'champion' ? 0.45 : 1;
  best.angle += gauss() * 0.0021 * pressure * wobble * skill;
  best.speed *= 1 + gauss() * 0.009 * pressure * wobble * skill;
  return best;
}

/** Should the brushes come out for this sliding stone? */
export function aiWantsSweep(stone, stones, team, ice = null) {
  if (stone.x < SHEET.hogX - 2.5) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  const remaining = Math.max(0, SHEET.teeX - stone.x);
  const needed = drawSpeedFor(remaining, ice);
  // Sweep when the stone is dying short of the house, or curling off line.
  return speed < needed * 1.02 && speed > 0.4;
}
