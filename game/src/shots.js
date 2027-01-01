// Screenshot scenes behind ?shot=cover|aim|takeout|score. Each stages a real
// position from a match — stones placed where earlier shots left them — then
// lets the real physics run, so every frame is the game as it actually plays:
// sheet from above, house, both teams' stones, brush trail, end, hammer, score.
import { SHEET } from './config.js';

// Resting stones are [team, x, y]; team 0 is Ember (red), team 1 is Frost (blue).
export const SHOT_SCENES = {
  // Cover: third end, Ember sweeping a draw toward a contested button.
  cover: {
    phase: 'sliding',
    end: 3, totalEnds: 4, scores: [4, 3], endScores: [[2, 0], [2, 3]], hammer: 0, thrower: 0, ice: 'keen',
    stonesThrown: [6, 6],
    resting: [
      [1, SHEET.teeX + 0.18, -0.30],   // Frost counting, near the button
      [0, SHEET.teeX - 0.55, 0.62],    // Ember second shot
      [1, SHEET.teeX + 1.05, 0.85],
      [0, SHEET.teeX + 0.95, -1.05],
      [0, SHEET.hogX + 1.9, -0.95],    // Ember guard
      [1, SHEET.hogX + 2.7, -0.72],    // Frost guard
      [1, SHEET.teeX - 1.45, -1.35],
      [0, SHEET.teeX - 1.15, 1.55],
    ],
    thrown: { team: 0, x: 10.8, y: 0.95, vx: 4.9, vy: -0.30, spin: 1.4, sweep: true, runFor: 1.35 },
    message: '',
  },
  // Aim: the skip's broom on the button, curl line bending in, weight set.
  aim: {
    phase: 'aim',
    end: 2, totalEnds: 4, scores: [2, 2], endScores: [[2, 2]], hammer: 1, thrower: 0,
    stonesThrown: [5, 5],
    resting: [
      [1, SHEET.teeX + 0.30, 0.42],
      [0, SHEET.teeX - 0.95, 0.85],
      [1, SHEET.hogX + 2.1, 0.62],
      [0, SHEET.teeX + 1.15, -0.95],
      [0, SHEET.hogX + 3.1, 0.95],
      [1, SHEET.teeX - 1.5, 1.25],
    ],
    aim: { targetX: SHEET.teeX, targetY: -0.45, curl: -1, preset: 'draw' },
    message: 'Draw around the guard, curl to the button',
    shotNote: 'Guard up — a roof over the house',
  },
  // Takeout: Ember's stone has just clacked Frost's counter out of the house.
  takeout: {
    phase: 'sliding',
    end: 4, totalEnds: 4, scores: [5, 5], endScores: [[2, 0], [1, 3], [2, 2]], hammer: 0, thrower: 0, ice: 'heavy',
    stonesThrown: [7, 7],
    resting: [
      [0, SHEET.teeX + 0.65, 0.95],
      [1, SHEET.teeX - 0.95, 1.15],
      [0, SHEET.hogX + 2.2, 1.45],
      [1, SHEET.teeX + 1.35, -0.75],
    ],
    thrown: { team: 0, x: 16.6, y: -0.22, vx: 6.6, vy: 0.08, spin: -1.2, sweep: true, runFor: 0.92 },
    struck: { team: 1, x: SHEET.teeX - 0.12, y: -0.05 },
    message: 'Hit and stay!',
  },
  // Score: the end is counted, Ember's two are ringed in gold.
  score: {
    phase: 'endScore',
    end: 3, totalEnds: 4, scores: [6, 3], endScores: [[2, 0], [2, 3], [2, 0]], hammer: 1, thrower: 0,
    stonesThrown: [8, 8],
    resting: [
      [0, SHEET.teeX + 0.12, -0.18],
      [0, SHEET.teeX - 0.62, 0.55],
      [1, SHEET.teeX + 0.85, 0.72],
      [1, SHEET.teeX - 1.25, -0.95],
      [0, SHEET.hogX + 2.0, 0.35],
      [1, SHEET.hogX + 2.9, -0.85],
      [1, SHEET.teeX + 1.45, -1.25],
      [0, SHEET.teeX + 1.55, 1.35],
    ],
    endResult: { team: 0, points: 2 },
    message: 'Ember scores 2',
    subMessage: 'Frost takes the hammer into the last end · Ember 6 — 3 Frost',
  },
};
