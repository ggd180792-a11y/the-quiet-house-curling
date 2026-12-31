// The laws of the sheet: what stays in play, the free-guard zone, how an end
// is scored, and who holds the hammer next.
import { SHEET, STONE_RADIUS } from './config.js';

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y);
}

export function inHouse(stone) {
  return stone.active && distanceToButton(stone) <= SHEET.houseRadius + STONE_RADIUS;
}

/** A guard sits between hog line and house, in front of the rings. */
export function inFreeGuardZone(stone) {
  return stone.active
    && stone.x > SHEET.hogX
    && stone.x < SHEET.teeX
    && !inHouse(stone)
    && Math.abs(stone.y) < SHEET.houseRadius + STONE_RADIUS;
}

/**
 * Remove stones the sheet itself rejects once everything rests: out the side,
 * fully past the back line, or a delivered stone that never crossed the hog
 * line without touching another stone. Returns human-readable removals.
 */
export function settleStones(stones, deliveredId) {
  const removed = [];
  for (const stone of stones) {
    if (!stone.active) continue;
    if (Math.abs(stone.y) > SHEET.halfWidth - STONE_RADIUS * 0.4) {
      stone.active = false;
      removed.push({ stone, reason: 'out the side' });
    } else if (stone.x - STONE_RADIUS > SHEET.backX) {
      stone.active = false;
      removed.push({ stone, reason: 'through the house' });
    } else if (stone.id === deliveredId && stone.x < SHEET.hogX && !stone.touchedStone) {
      stone.active = false;
      removed.push({ stone, reason: 'short of the hog line' });
    }
  }
  return removed;
}

/**
 * Free-guard rule, for the first four stones of an end: the other team's
 * guards may not be removed from play. Returns the offending guard, or null.
 */
export function freeGuardViolation(before, after, throwingTeam, deliveryNumber) {
  if (deliveryNumber > 4) return null;
  for (const was of before) {
    if (was.team === throwingTeam || !inFreeGuardZone(was)) continue;
    const now = after.find((s) => s.id === was.id);
    if (!now || !now.active) return was;
  }
  return null;
}

/**
 * Score a finished end. The team with the stone closest to the button counts
 * one for each of its stones closer than the opponent's best. Only stones
 * touching the house can count. Returns { team, points, countingIds } with
 * team -1 for a blank end.
 */
export function scoreEnd(stones) {
  const inPlay = stones
    .filter(inHouse)
    .map((s) => ({ stone: s, dist: distanceToButton(s) }))
    .sort((a, b) => a.dist - b.dist);
  if (inPlay.length === 0) return { team: -1, points: 0, countingIds: [] };

  const team = inPlay[0].stone.team;
  const countingIds = [];
  for (const entry of inPlay) {
    if (entry.stone.team !== team) break;
    countingIds.push(entry.stone.id);
  }
  return { team, points: countingIds.length, countingIds };
}

/** Who is counting right now, mid-end — the skip's running read of the house. */
export function countingNow(stones) {
  const result = scoreEnd(stones);
  return result;
}

/**
 * Hammer for the next end: the team that did not score throws last. A blank
 * end keeps the hammer where it was, which is why blanks are a tactic.
 */
export function nextHammer(currentHammer, scoringTeam) {
  if (scoringTeam === -1) return currentHammer;
  return 1 - scoringTeam;
}

/** The team to throw next: the hammer team always throws the last stone. */
export function throwerForStone(hammer, stonesThrown) {
  const first = 1 - hammer;
  return stonesThrown[first] <= stonesThrown[hammer] ? first : hammer;
}
