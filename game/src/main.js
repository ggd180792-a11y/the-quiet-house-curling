// The Quiet House — match flow. Menu, aiming with a curl preview, delivery,
// sweeping on warmed ice, free-guard and hog-line rulings, end scoring with
// the hammer passing to the team that did not score, and Frost, an AI skip
// that searches real simulated shots. ?shot=cover|aim|takeout|score stages
// the screenshot scenes from shots.js instead of running the match.
import { DEFAULT_ENDS, ICE, ICE_CONDITIONS, SHEET, STONES_PER_END, TEAMS, UI, VIEW, insideRect, stageToWorld } from './config.js';
import { anyMoving, cloneStones, deliverStone, drawSpeedFor, makeStone, previewPath, simulateShot, stepPhysics, stoneSpeed } from './physics.js';
import { countingNow, distanceToButton, freeGuardViolation, inFreeGuardZone, inHouse, nextHammer, scoreEnd, settleStones, throwerForStone } from './rules.js';
import { aiWantsSweep, chooseAiShot } from './ai.js';
import { createInput, ACTION } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { SHOT_SCENES } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();
const params = new URLSearchParams(window.location.search);

const game = {
  phase: 'menu',
  mode: 'ai',
  difficulty: 'skip', // club | skip | champion — how steady Frost's hand is
  ice: ICE_CONDITIONS[0],
  totalEnds: DEFAULT_ENDS,
  end: 1,
  scores: [0, 0],
  endScores: [],
  hammer: 0,
  thrower: 1,
  stonesThrown: [0, 0],
  stones: [],
  aim: { angle: 0, speed: 6, curl: 1, preset: 'draw', weightFactor: 1, target: { x: SHEET.teeX, y: 0 }, preview: null },
  sweep: { intensity: 0, stoneId: null },
  trail: [],
  lastPath: [],
  particles: [],
  message: '',
  subMessage: '',
  shotNote: '',
  projection: '',
  slideTime: 0,
  stats: { steals: [0, 0], blanks: 0, bestEnd: [0, 0] },
  countingIds: [],
  endResult: null,
  help: false,
  paused: false,
  time: 0,
  frozenShot: false,
  banner: null,
  snowLevel: 1,
};

let snapshotBeforeShot = null;
let deliveryNumber = 0;
let slidingFor = 0;
let restFor = 0;
let aiStage = 0;
let aiTimer = 0;
let trailTimer = 0;
let lastAimMouse = { x: -999, y: -999 };

// Ice spray and collision sparks: tiny, honest feedback that the stone
// is really moving through a real sheet.
function spawnParticles(x, y, count, speed, life, size, color) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    game.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      age: 0, life: life * (0.6 + Math.random() * 0.7),
      size: size * (0.6 + Math.random() * 0.9), color,
    });
  }
  if (game.particles.length > 420) game.particles.splice(0, game.particles.length - 420);
}

function announce(message) {
  status.textContent = message;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Point the aim at a target: angle compensated for curl, weight from distance. */
function aimAt(targetX, targetY, weightFactor = game.aim.weightFactor, preset = game.aim.preset) {
  const target = {
    x: clamp(targetX, SHEET.hogX - 4, SHEET.right - 0.4),
    y: clamp(targetY, -SHEET.halfWidth + 0.3, SHEET.halfWidth - 0.3),
  };
  const distance = Math.hypot(target.x - SHEET.hackX, target.y);
  const speed = clamp(drawSpeedFor(distance, game.ice) * weightFactor, ICE.minSpeed, ICE.maxSpeed);
  const curlOffset = game.aim.curl * 0.046 * game.ice.curlScale * (drawSpeedFor(distance, game.ice) / speed);
  game.aim.target = target;
  game.aim.weightFactor = weightFactor;
  game.aim.preset = preset;
  game.aim.speed = speed;
  game.aim.angle = Math.atan2(target.y, target.x - SHEET.hackX) - curlOffset;
  game.aim.preview = previewPath(game.aim.angle, game.aim.speed, game.aim.curl, game.ice);
  game.projection = projectShot();
}

/** Play the aimed shot out in the real physics (no sweeping) and name the result. */
function projectShot() {
  if (game.phase !== 'aim') return '';
  const resting = simulateShot(game.stones, game.thrower, game.aim.angle, game.aim.speed, game.aim.curl, null, game.ice);
  const thrown = resting[resting.length - 1];
  const removed = settleStones(resting, thrown ? thrown.id : -1);
  const counting = scoreEnd(resting);
  const team = TEAMS[game.thrower].short;
  if (thrown && removed.some((r) => r.stone.id === thrown.id)) {
    const reason = removed.find((r) => r.stone.id === thrown.id).reason;
    return `Projected: ${reason}`;
  }
  if (thrown && inFreeGuardZone(thrown)) return 'Projected: guard up';
  if (counting.team === game.thrower) return `Projected: ${team} counting ${counting.points}`;
  if (counting.team !== -1) return `Projected: ${TEAMS[counting.team].short} still counting ${counting.points}`;
  return 'Projected: blank house';
}

function opponentBestStone(team) {
  return game.stones
    .filter((s) => s.active && s.team !== team && inHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))[0] || null;
}

function applyPreset(preset) {
  const team = game.thrower;
  const target = opponentBestStone(team);
  if (preset === 'guard') {
    const shelterY = target ? 0 : (countingNow(game.stones).team === team ? 0.1 : 0.25);
    aimAt(SHEET.hogX + 1.9, shelterY, 1, 'guard');
    game.message = 'Guard: a roof in front of the house';
  } else if (preset === 'freeze') {
    if (target) {
      aimAt(target.x - 0.5, target.y, 1.01, 'freeze');
      game.message = 'Freeze: come to rest against their stone';
    } else {
      aimAt(SHEET.teeX - 0.5, 0, 1, 'freeze');
      game.message = 'Freeze: nothing to freeze to — draw short of the button';
    }
  } else if (preset === 'takeout') {
    if (target) {
      aimAt(target.x, target.y, 1.38, 'takeout');
      game.message = 'Takeout: hit it and stay in the house';
    } else {
      aimAt(SHEET.teeX, 0, 1.38, 'takeout');
      game.message = 'Takeout weight, but nothing counting to hit';
    }
  } else {
    aimAt(SHEET.teeX, target && Math.abs(target.y) < 0.5 ? (target.y > 0 ? -0.55 : 0.55) : 0, 1, 'draw');
    game.message = 'Draw: curl in and settle near the button';
  }
}

function refreshCounting() {
  game.countingIds = countingNow(game.stones).countingIds;
}

function startEnd() {
  // First end is true ice while everyone learns the sheet; after that the
  // evening changes it a little, and the skip has to read it.
  game.ice = game.end === 1 ? ICE_CONDITIONS[0]
    : ICE_CONDITIONS[Math.floor(Math.random() * ICE_CONDITIONS.length)];
  game.stones = [];
  game.stonesThrown = [0, 0];
  game.trail = [];
  game.lastPath = [];
  game.countingIds = [];
  game.endResult = null;
  game.thrower = throwerForStone(game.hammer, game.stonesThrown);
  game.phase = 'aim';
  game.message = game.end > game.totalEnds
    ? `Extra end — next score wins · ${game.ice.label.toLowerCase()}`
    : `${game.ice.label} — ${game.ice.note}`;
  game.aim.curl = 1;
  game.snowLevel = 0.5 + Math.random() * 1.1; // the evening's weather, per end
  game.banner = {
    title: game.end > game.totalEnds ? 'EXTRA END' : `END ${game.end}`,
    sub: `${TEAMS[game.hammer].short} holds the hammer · ${game.ice.label.toLowerCase()} ice`,
    born: game.time,
  };
  applyPreset('draw');
  aiStage = 0;
  aiTimer = 0;
  announce(`End ${game.end}. ${TEAMS[game.thrower].short} to throw.`);
}

function startMatch(mode) {
  game.mode = mode;
  game.end = 1;
  game.scores = [0, 0];
  game.endScores = [];
  game.shotNote = '';
  game.stats = { steals: [0, 0], blanks: 0, bestEnd: [0, 0] };
  game.hammer = 0; // Ember, the player, holds the first hammer
  audio.unlock();
  startEnd();
}

function deliver() {
  if (game.phase !== 'aim') return;
  snapshotBeforeShot = cloneStones(game.stones);
  deliveryNumber = game.stonesThrown[0] + game.stonesThrown[1] + 1;
  const stone = deliverStone(game.thrower, game.aim.angle, game.aim.speed, game.aim.curl);
  game.stones.push(stone);
  game.stonesThrown[game.thrower] += 1;
  game.phase = 'sliding';
  game.lastShotKind = game.aim.preset;
  game.sweep = { intensity: 0, stoneId: stone.id };
  slidingFor = 0;
  game.slideTime = 0;
  restFor = 0;
  trailTimer = 0;
  game.lastPath = [];
  game.message = '';
  audio.unlock();
  announce(`${TEAMS[stone.team].short} stone away.`);
}

function gradeShot(delivered, removed, violation) {
  const team = TEAMS[game.thrower].short;
  if (violation) return 'Free guard — the guard goes back, the stone comes off';
  if (!delivered) return '';
  const gone = removed.find((r) => r.stone.id === delivered.id);
  const hitSomething = (snapshotBeforeShot || []).some((before) => {
    const now = game.stones.find((s) => s.id === before.id);
    return !now || !now.active || Math.hypot(now.x - before.x, now.y - before.y) > 0.3;
  });
  if (gone) {
    if (hitSomething && game.lastShotKind === 'takeout') return `${team} hit it, but rolled out too`;
    return `${team} stone ${gone.reason}`;
  }
  const counting = countingNow(game.stones);
  const distCm = Math.round(distanceToButton(delivered) * 100);
  if (inHouse(delivered) && counting.countingIds.includes(delivered.id)) {
    if (distCm <= 25) return `Button stone — ${distCm}cm from the pin`;
    return hitSomething ? `Hit and stayed — counting, ${distCm}cm out` : `Counting — ${distCm}cm from the pin`;
  }
  if (inHouse(delivered)) return `In the house, ${distCm}cm out — not counting yet`;
  if (inFreeGuardZone(delivered)) return 'Guard up — a roof over the house';
  if (delivered.x < SHEET.hogX) return 'Light — it never really threatened';
  return 'Wide of the house';
}

function finishShot() {
  const delivered = game.stones.find((s) => s.delivered);
  const removed = settleStones(game.stones, delivered ? delivered.id : -1);

  // Free-guard ruling: replace everything, remove only the delivered stone.
  const violation = freeGuardViolation(snapshotBeforeShot || [], game.stones, game.thrower, deliveryNumber);
  if (violation) {
    game.stones = snapshotBeforeShot;
    game.message = 'Free guard — their guard is replaced, your stone comes off';
    announce(game.message);
  } else if (removed.length > 0) {
    const names = removed.map((r) => `${TEAMS[r.stone.team].short} ${r.reason}`).join(', ');
    game.message = names;
  }
  game.shotNote = gradeShot(delivered, removed, violation);
  for (const stone of game.stones) stone.delivered = false;
  game.sweep.intensity = 0;
  refreshCounting();

  const endDone = game.stonesThrown[0] >= STONES_PER_END && game.stonesThrown[1] >= STONES_PER_END;
  if (endDone) {
    scoreTheEnd();
    return;
  }
  game.thrower = throwerForStone(game.hammer, game.stonesThrown);
  game.phase = 'aim';
  if (game.stonesThrown[0] + game.stonesThrown[1] === 15) {
    game.message = `Last stone — the hammer decides the end · ${game.message}`;
  }
  aiStage = 0;
  aiTimer = 0;
  const counting = countingNow(game.stones);
  if (!violation && counting.team !== -1) {
    game.message = `${TEAMS[counting.team].short} counting ${counting.points}`;
  }
  applyPreset('draw'); // the takeout is there on 4, but building the end is the default
  if (counting.team !== -1) {
    game.message = `${TEAMS[counting.team].short} counting ${counting.points} · ${game.message}`;
  }
}

function scoreTheEnd() {
  const result = scoreEnd(game.stones);
  game.endResult = result;
  game.countingIds = result.countingIds;
  const previousHammer = game.hammer;
  if (result.team !== -1) game.scores[result.team] += result.points;
  game.endScores[game.end - 1] = result.team === -1 ? [0, 0]
    : result.team === 0 ? [result.points, 0] : [0, result.points];
  if (result.team === -1) game.stats.blanks += 1;
  else {
    if (result.team !== previousHammer) game.stats.steals[result.team] += 1;
    game.stats.bestEnd[result.team] = Math.max(game.stats.bestEnd[result.team], result.points);
  }
  game.hammer = nextHammer(game.hammer, result.team);
  if (result.team !== -1) {
    // A quiet burst over the house: gold for a score, brighter for a steal.
    const color = result.team === 0 ? '255,179,163' : '169,212,255';
    spawnParticles(SHEET.teeX, 0, 40 + result.points * 22, 1.6, 1.15, 3, color);
    spawnParticles(SHEET.teeX, 0, 26, 1.1, 1.3, 2.6, '242,193,78');
  }

  const tied = game.scores[0] === game.scores[1];
  const matchDone = game.end >= game.totalEnds && !tied;
  const scoreLine = `Ember ${game.scores[0]} — ${game.scores[1]} Frost`;

  if (result.team === -1) {
    game.message = 'Blank end — no score';
    game.subMessage = `${TEAMS[previousHammer].short} keeps the hammer · ${scoreLine}`;
  } else {
    const verb = result.team === previousHammer ? 'scores' : 'steals';
    game.message = `${TEAMS[result.team].short} ${verb} ${result.points}`;
    game.subMessage = matchDone
      ? scoreLine
      : `${TEAMS[game.hammer].short} takes the hammer · ${scoreLine}`;
  }
  audio.chime(result.points);
    if (result.team !== -1) audio.applause(result.points >= 2 || result.team !== previousHammer);
  announce(`${game.message}. ${scoreLine}.`);
  game.phase = matchDone ? 'matchOver' : 'endScore';
  if (matchDone) {
    const winner = game.scores[0] > game.scores[1] ? 0 : 1;
    game.message = `${TEAMS[winner].short} takes the quiet house`;
    game.subMessage = `Final · ${scoreLine} · ${game.end} ends · steals ${game.stats.steals[0]}–${game.stats.steals[1]} · blank ends ${game.stats.blanks}`;
  } else if (game.end >= game.totalEnds && tied) {
    game.subMessage = `Tied · ${scoreLine} · one extra end, next score wins`;
  }
}

function updateSliding(dt, input) {
  dt *= 1.18; // brisk ice: a draw runs about five seconds, not seven
  if (input.fastForward()) dt *= 2.3; // hold F to hurry a stone home
  slidingFor += dt;
  game.slideTime = slidingFor;
  const stone = game.stones.find((s) => s.delivered && s.active);
  let intensity = 0;
  let bias = 0;
  if (stone && slidingFor > 0.45 && stoneSpeed(stone) > 0.3) {
    if (game.mode === 'ai' && stone.team === 1) {
      intensity = game.lastShotKind !== 'guard' && aiWantsSweep(stone, game.stones, 1, game.ice) ? 0.9 : 0;
      bias = Math.max(-1, Math.min(1, -stone.y * 0.7)); // coax it back to the line
    } else {
      intensity = input.sweepIntensity();
      bias = input.sweepBias();
    }
  }
  game.sweep.bias = bias;
  game.sweep.intensity = intensity;
  game.sweep.stoneId = stone ? stone.id : null;

  const steps = Math.max(1, Math.round(dt / (1 / 240)));
  const subDt = dt / steps;
  for (let i = 0; i < steps; i++) {
    stepPhysics(game.stones, subDt,
      intensity > 0 && stone ? { stoneId: stone.id, intensity, bias } : null,
      (a, b, impact) => {
        audio.clack(impact);
        if (impact > 0.7) {
          spawnParticles((a.x + b.x) / 2, (a.y + b.y) / 2,
            Math.min(26, 6 + impact * 5), 0.9 + impact * 0.35, 0.55, 2.6, '255,226,160');
        }
        if (impact > 2.2) game.message = 'Clack — that one moved';
      }, game.ice);
  }

  if (stone && intensity > 0.08 && stoneSpeed(stone) > 0.4) {
    trailTimer -= dt;
    if (trailTimer <= 0) {
      game.trail.push({ x: stone.x, y: stone.y, age: 0 });
      spawnParticles(stone.x - 0.25, stone.y, 3, 0.55, 0.5, 2.2, '110,175,230');
      trailTimer = 0.035;
    }
  }

  if (stone && stoneSpeed(stone) > 0.2) {
    const last = game.lastPath[game.lastPath.length - 1];
    if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 0.35) {
      game.lastPath.push({ x: stone.x, y: stone.y });
    }
  }
  const fastest = Math.max(0, ...game.stones.filter((s) => s.active).map(stoneSpeed));
  audio.setRumble(fastest, intensity > 0.08);
  audio.setBrush(intensity);

  if (!anyMoving(game.stones)) {
    restFor += dt;
    if (restFor > 0.35) {
      audio.setRumble(0, false);
      audio.setBrush(0);
      finishShot();
    }
  } else {
    restFor = 0;
  }
}

function updateAi(dt) {
  aiTimer += dt;
  if (aiStage === 0 && aiTimer > 0.55) {
    const shot = chooseAiShot(game.stones, 1, {
      hammer: game.hammer,
      stonesThrown: game.stonesThrown,
      deliveryNumber: game.stonesThrown[0] + game.stonesThrown[1] + 1,
      difficulty: game.difficulty,
      ice: game.ice,
    });
    game.aim.angle = shot.angle;
    game.aim.speed = shot.speed;
    game.aim.curl = shot.curl;
    game.aim.preset = shot.kind;
    game.aim.target = { x: SHEET.teeX, y: 0 };
    game.aim.preview = previewPath(shot.angle, shot.speed, shot.curl, game.ice);
    game.aim.target = { ...game.aim.preview.rest };
    game.message = {
      guard: 'Frost calls the guard',
      draw: 'Frost calls the draw',
      freeze: 'Frost calls the freeze',
      takeout: 'Frost calls the takeout',
    }[shot.kind] || 'Frost has a plan';
    aiStage = 1;
    aiTimer = 0;
  } else if (aiStage === 1 && aiTimer > 0.75) {
    deliver();
  }
}

function isHumanTurn() {
  return game.phase === 'aim' && !(game.mode === 'ai' && game.thrower === 1);
}

// The rink remembers how you like it: ends and Frost's hand persist.
function saveSettings() {
  try {
    localStorage.setItem('quiet-house', JSON.stringify({
      totalEnds: game.totalEnds, difficulty: game.difficulty,
    }));
  } catch { /* private mode: play on without memory */ }
}
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('quiet-house') || 'null');
    if (!saved) return;
    if ([2, 4, 6].includes(saved.totalEnds)) game.totalEnds = saved.totalEnds;
    if (['club', 'skip', 'champion'].includes(saved.difficulty)) game.difficulty = saved.difficulty;
  } catch { /* corrupted save: defaults stand */ }
}

function handleClick(click) {
  audio.unlock();
  if (game.help) { game.help = false; return; }
  if (game.phase === 'menu') {
    if (insideRect(click.x, click.y, UI.playAi)) startMatch('ai');
    else if (insideRect(click.x, click.y, UI.playTwo)) startMatch('two');
    else if (insideRect(click.x, click.y, UI.endsToggle)) {
      game.totalEnds = game.totalEnds === 2 ? 4 : game.totalEnds === 4 ? 6 : 2;
      saveSettings();
    } else if (insideRect(click.x, click.y, UI.difficultyToggle)) {
      game.difficulty = game.difficulty === 'club' ? 'skip'
        : game.difficulty === 'skip' ? 'champion' : 'club';
      saveSettings();
    }
    return;
  }
  if (game.phase === 'endScore' && insideRect(click.x, click.y, UI.nextEnd)) {
    game.end += 1;
    startEnd();
    return;
  }
  if (game.phase === 'matchOver' && insideRect(click.x, click.y, UI.rematch)) {
    game.phase = 'menu';
    stageMenuStones();
    return;
  }
  if (isHumanTurn()) {
    for (const preset of UI.presets) {
      if (insideRect(click.x, click.y, preset)) {
        applyPreset(preset.id);
        return;
      }
    }
    if (insideRect(click.x, click.y, UI.deliver)) {
      deliver();
      return;
    }
    // A click on the sheet itself delivers the stone the mouse is aiming.
    if (click.x >= VIEW.x && click.x <= VIEW.x + VIEW.width
      && click.y >= VIEW.y && click.y <= VIEW.y + VIEW.height) {
      deliver();
    }
  }
}

function handleActions(actions, input) {
  for (const action of actions) {
    if (action === ACTION.help) game.help = !game.help;
    else if (action === ACTION.mute) {
      const muted = audio.toggleMute();
      game.message = muted ? 'Sound off' : 'Sound on';
    } else if (action === ACTION.pause && game.phase !== 'menu') {
      game.paused = !game.paused;
    } else if (action === ACTION.restart && game.phase !== 'menu') {
      game.phase = 'menu';
      game.paused = false;
      stageMenuStones();
    } else if (action === ACTION.confirm) {
      if (game.paused) game.paused = false;
      else if (game.phase === 'menu') startMatch('ai');
      else if (game.phase === 'endScore') { game.end += 1; startEnd(); }
      else if (game.phase === 'matchOver') { game.phase = 'menu'; stageMenuStones(); }
    } else if (isHumanTurn() && !game.paused) {
      if (action === ACTION.deliver) deliver();
      else if (action === ACTION.curlLeft || action === ACTION.curlRight) {
        game.aim.curl = action === ACTION.curlLeft ? -1 : 1;
        aimAt(game.aim.target.x, game.aim.target.y, game.aim.weightFactor, game.aim.preset);
      } else if (action === ACTION.weightUp || action === ACTION.weightDown) {
        const factor = clamp(game.aim.weightFactor * (action === ACTION.weightUp ? 1.025 : 0.976), 0.72, 1.65);
        aimAt(game.aim.target.x, game.aim.target.y, factor, game.aim.preset);
      } else if (action === ACTION.skipCall) {
        // Ask your skip: the same search Frost uses, called for your team.
        const call = chooseAiShot(game.stones, game.thrower, {
          hammer: game.hammer, stonesThrown: game.stonesThrown,
          deliveryNumber: game.stonesThrown[0] + game.stonesThrown[1] + 1,
          difficulty: 'skip', ice: game.ice,
        });
        game.aim.angle = call.angle; game.aim.speed = call.speed;
        game.aim.curl = call.curl; game.aim.preset = call.kind;
        game.aim.preview = previewPath(call.angle, call.speed, call.curl, game.ice);
        game.aim.target = { ...game.aim.preview.rest };
        game.message = `Skip calls the ${call.kind} — Space to throw it, or move the broom`;
        game.projection = projectShot();
      } else if (action.startsWith(`${ACTION.preset}:`)) {
        applyPreset(['guard', 'draw', 'freeze', 'takeout'][Number(action.split(':')[1]) - 1]);
      }
    }
  }
  for (const click of input.takeClicks()) handleClick(click);
}

function updateAim(dt, input) {
  if (game.mode === 'ai' && game.thrower === 1) {
    updateAi(dt);
    return;
  }
  const keys = input.aimKeyVector();
  if (keys.x !== 0 || keys.y !== 0) {
    aimAt(game.aim.target.x + keys.x * dt * 3.2, game.aim.target.y + keys.y * dt * 3.2,
      game.aim.weightFactor, game.aim.preset);
    return;
  }
  // The mouse is the skip's broom, but only while it is over the sheet —
  // moving to a button must not drag the aim with it.
  const { mouseX, mouseY } = input.state;
  // Only a moved mouse re-aims: a preset chosen by keyboard or button must
  // stick until the player actually moves the broom again.
  const mouseMoved = Math.hypot(mouseX - lastAimMouse.x, mouseY - lastAimMouse.y) > 2;
  lastAimMouse = { x: mouseX, y: mouseY };
  if (mouseMoved && mouseX >= VIEW.x && mouseX <= VIEW.x + VIEW.width
    && mouseY >= VIEW.y && mouseY <= VIEW.y + VIEW.height) {
    const world = stageToWorld(mouseX, mouseY);
    if (Math.hypot(world.x - game.aim.target.x, world.y - game.aim.target.y) > 0.02) {
      aimAt(world.x, world.y, game.aim.weightFactor, game.aim.preset);
    }
  }
}

function stageMenuStones() {
  game.stones = [
    [1, SHEET.teeX + 0.2, -0.35], [0, SHEET.teeX - 0.6, 0.6],
    [0, SHEET.hogX + 2.0, 0.3], [1, SHEET.hogX + 2.8, -0.8],
    [1, SHEET.teeX + 1.1, 0.9], [0, SHEET.teeX + 1.0, -1.1],
  ].map(([team, x, y]) => makeStone(team, x, y));
  game.trail = [];
  game.lastPath = [];
  game.countingIds = [];
  game.scores = [0, 0];
  game.end = 1;
  game.hammer = 0;
  game.thrower = 1;
  game.stonesThrown = [0, 0];
  game.message = '';
  game.ice = ICE_CONDITIONS[0];
}

/** Stage a screenshot scene and freeze it mid-story. */
function stageShot(name) {
  const scene = SHOT_SCENES[name] || SHOT_SCENES.cover;
  game.phase = scene.phase;
  game.mode = 'ai';
  game.end = scene.end;
  game.totalEnds = scene.totalEnds;
  game.scores = [...scene.scores];
  game.endScores = scene.endScores ? scene.endScores.map((e) => [...e]) : [];
  game.hammer = scene.hammer;
  game.stonesThrown = [...scene.stonesThrown];
  game.thrower = scene.thrower !== undefined ? scene.thrower : throwerForStone(game.hammer, game.stonesThrown);
  game.message = scene.message || '';
  game.subMessage = scene.subMessage || '';
  game.endResult = scene.endResult || null;
  game.stones = scene.resting.map(([team, x, y]) => makeStone(team, x, y));
  game.trail = [];
  game.time = 1.0;
  game.slideTime = scene.slideTime !== undefined ? scene.slideTime : 2;
  game.ice = ICE_CONDITIONS.find((c) => c.id === scene.ice) || ICE_CONDITIONS[0];
  game.shotNote = scene.shotNote || '';
  game.frozenShot = true;

  if (scene.struck) {
    game.stones.push(makeStone(scene.struck.team, scene.struck.x, scene.struck.y));
  }
  if (scene.thrown) {
    const t = scene.thrown;
    const stone = makeStone(t.team, t.x, t.y);
    stone.vx = t.vx;
    stone.vy = t.vy;
    stone.spin = t.spin;
    stone.angle = Math.atan2(t.vy, t.vx);
    stone.delivered = true;
    game.stones.push(stone);
    game.sweep = { intensity: t.sweep ? 0.95 : 0, stoneId: stone.id };
    // Let the real physics run so the brush trail and positions are honest.
    const dt = 1 / 120;
    let trailClock = 0;
    for (let elapsed = 0; elapsed < t.runFor; elapsed += dt) {
      stepPhysics(game.stones, dt, t.sweep ? { stoneId: stone.id, intensity: 0.95 } : null, null, game.ice);
      trailClock -= dt;
      if (t.sweep && trailClock <= 0) {
        game.trail.push({ x: stone.x, y: stone.y, age: 0 });
        trailClock = 0.035;
      }
      for (const point of game.trail) point.age += dt;
    }
  }
  if (scene.aim) {
    game.thrower = 0;
    game.aim.curl = scene.aim.curl;
    aimAt(scene.aim.targetX, scene.aim.targetY, 1, scene.aim.preset);
  }
  if (scene.phase === 'endScore' && scene.endResult) {
    if (scene.thrown && scene.thrown.sweep) {
      const stone = game.stones.find((st) => st.delivered);
      if (stone) spawnParticles(stone.x - 0.3, stone.y, 46, 0.8, 0.9, 2.4, '110,175,230');
    }
    game.countingIds = game.stones
      .filter((s) => s.team === scene.endResult.team && inHouse(s))
      .sort((a, b) => distanceToButton(a) - distanceToButton(b))
      .slice(0, scene.endResult.points)
      .map((s) => s.id);
  } else {
    refreshCounting();
  }
}

function runGame() {
  const input = createInput(canvas);
  loadSettings();
  stageMenuStones();
  aimAt(SHEET.teeX, 0, 1, 'draw');
  announce('The Quiet House. Click Play, or press Space.');
  // Stepping away mid-stone should not cost you the end.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.phase !== 'menu') game.paused = true;
  });
  window.addEventListener('blur', () => {
    if (game.phase === 'sliding') game.paused = true;
  });
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    handleActions(input.takeActions(), input);
    // Keep the broom synced while it is not the player's aim, so a resting
    // mouse does not yank the first aim of their turn to wherever it sits.
    if (!(game.phase === 'aim' && !(game.mode === 'ai' && game.thrower === 1))) {
      lastAimMouse = { x: input.state.mouseX, y: input.state.mouseY };
    }
    if (!game.paused && !game.help) {
      game.time += dt;
      for (const point of game.trail) point.age += dt;
      game.trail = game.trail.filter((point) => point.age < 3.2);
      for (const p of game.particles) {
        p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= 0.92; p.vy *= 0.92;
      }
      game.particles = game.particles.filter((p) => p.age < p.life);
      if (game.phase === 'aim') updateAim(dt, input);
      else if (game.phase === 'sliding') updateSliding(dt, input);
    }
    renderer.draw(game);
  }
  requestAnimationFrame(frame);
}

const shot = params.get('shot');
if (shot) {
  stageShot(shot);
  let painted = 0;
  function paint() {
    renderer.draw(game);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  runGame();
}

window.__quietHouse = game;
