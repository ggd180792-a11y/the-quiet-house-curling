// Painting the rink: pebbled ice, painted house, granite stones with coloured
// handles, sweepers and their brush trail, and a scoreboard that always shows
// the end, the hammer and the score. Everything is drawn, nothing is loaded.
import { ICE, SHEET, STAGE, STONE_RADIUS, TEAMS, UI, VIEW, worldToStage } from './config.js';
import { drawSpeedFor, stoneSpeed } from './physics.js';

const INK = '#eaf3fb';
const DIM = '#9db8cc';
const GOLD = '#f2c14e';

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pebbled ice texture, fixed so the sheet never shimmers between frames.
const PEBBLES = (() => {
  const rand = mulberry(20261228);
  const dots = [];
  for (let i = 0; i < 2600; i++) {
    dots.push({
      x: SHEET.left + rand() * (SHEET.right - SHEET.left),
      y: (rand() * 2 - 1) * SHEET.halfWidth,
      r: 0.6 + rand() * 1.5,
      a: 0.05 + rand() * 0.13,
    });
  }
  const scratches = [];
  for (let i = 0; i < 90; i++) {
    const x = SHEET.left + rand() * (SHEET.right - SHEET.left);
    const y = (rand() * 2 - 1) * SHEET.halfWidth;
    scratches.push({ x, y, len: 0.4 + rand() * 1.6, tilt: (rand() - 0.5) * 0.35, a: 0.04 + rand() * 0.08 });
  }
  return { dots, scratches };
})();

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fitCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const scale = Math.min(canvas.width / STAGE.width, canvas.height / STAGE.height);
    ctx.setTransform(scale, 0, 0, scale,
      (canvas.width - STAGE.width * scale) / 2,
      (canvas.height - STAGE.height * scale) / 2);
  }

  function text(str, x, y, size, color = INK, align = 'left', weight = 600, font = 'system-ui, sans-serif') {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawArena(game) {
    const grad = ctx.createLinearGradient(0, 0, 0, STAGE.height);
    grad.addColorStop(0, '#0d2033');
    grad.addColorStop(0.55, '#0a1826');
    grad.addColorStop(1, '#071120');
    ctx.fillStyle = grad;
    ctx.fillRect(-200, -200, STAGE.width + 400, STAGE.height + 400);

    // Warm lamps over the sheet, the dusk the title promises.
    for (const lx of [210, 640, 1070]) {
      const glow = ctx.createRadialGradient(lx, 120, 10, lx, 120, 330);
      glow.addColorStop(0, 'rgba(255,196,110,0.20)');
      glow.addColorStop(1, 'rgba(255,196,110,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(lx - 330, -60, 660, 560);
    }

    // Wooden boards around the ice.
    const bx = VIEW.x - 24;
    const by = VIEW.y - 24;
    const bw = VIEW.width + 48;
    const bh = VIEW.height + 48;
    const wood = ctx.createLinearGradient(0, by, 0, by + bh);
    wood.addColorStop(0, '#5a3d26');
    wood.addColorStop(0.5, '#6e4b2e');
    wood.addColorStop(1, '#4c3320');
    roundRect(bx, by, bw, bh, 22);
    ctx.fillStyle = wood;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.save();
    roundRect(bx, by, bw, bh, 22);
    ctx.clip();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    for (let x = bx + 46; x < bx + bw; x += 46) {
      ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(x, by + bh); ctx.stroke();
    }
    ctx.restore();

    // Rink banners painted on the boards, and string lights sagging between
    // the lamps — this sheet belongs to a club, not a void.
    text('E M B E R   &   F R O S T   C U R L I N G   C L U B', 640, by + 12, 12.5,
      'rgba(255,220,170,0.75)', 'center', 800, 'Georgia, serif');
    text('S H E E T   1   ·   E S T .   D U S K', 640, by + bh - 12, 11.5,
      'rgba(255,220,170,0.55)', 'center', 800, 'Georgia, serif');
    const bulbColors = ['#ffd9a0', '#ff9d8a', '#a9d4ff', '#ffe9b8'];
    for (const railY of [by + 3, by + bh - 3]) {
      for (let span = 0; span < 8; span++) {
        const x0 = bx + 30 + span * ((bw - 60) / 8);
        const x1 = bx + 30 + (span + 1) * ((bw - 60) / 8);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x0, railY);
        ctx.quadraticCurveTo((x0 + x1) / 2, railY + (railY < 300 ? 9 : -9), x1, railY);
        ctx.stroke();
        for (let i = 1; i <= 4; i++) {
          const t = i / 5;
          const px = x0 + (x1 - x0) * t;
          const sag = Math.sin(t * Math.PI) * 7 * (railY < 300 ? 1 : -1);
          const flicker = 0.82 + 0.18 * Math.sin(game.time * 2.3 + span * 3.1 + i * 1.7);
          ctx.fillStyle = bulbColors[(span + i) % bulbColors.length];
          ctx.globalAlpha = flicker;
          ctx.beginPath(); ctx.arc(px, railY + sag, 2.6, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 0.18 * flicker;
          ctx.beginPath(); ctx.arc(px, railY + sag, 7, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
    }

    // Snow drifting through the lamplight, outside the ice.
    const rand = mulberry(777);
    ctx.fillStyle = 'rgba(240,248,255,0.75)';
    for (let i = 0; i < 110 * (game.snowLevel || 1); i++) {
      const seedX = rand() * STAGE.width;
      const seedY = rand() * STAGE.height;
      const fall = 14 + rand() * 22;
      const alpha = 0.25 + rand() * 0.5;
      const size = 1 + rand() * 1.6;
      const sway = Math.sin(game.time * 0.9 + i * 1.3) * 9;
      const px = seedX + sway;
      const py = (seedY + game.time * fall) % STAGE.height;
      if (px > VIEW.x - 6 && px < VIEW.x + VIEW.width + 6 && py > VIEW.y - 6 && py < VIEW.y + VIEW.height + 6) continue;
      ctx.globalAlpha = alpha;
      ctx.beginPath(); ctx.arc(px, py, size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawIce() {
    const ice = ctx.createLinearGradient(VIEW.x, VIEW.y, VIEW.x + VIEW.width, VIEW.y + VIEW.height);
    ice.addColorStop(0, '#dfeef7');
    ice.addColorStop(0.45, '#eef6fb');
    ice.addColorStop(1, '#d7e9f4');
    roundRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height, 14);
    ctx.fillStyle = ice;
    ctx.fill();

    ctx.save();
    roundRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height, 14);
    ctx.clip();

    for (const dot of PEBBLES.dots) {
      const p = worldToStage(dot.x, dot.y);
      ctx.fillStyle = `rgba(120,165,195,${dot.a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 1;
    for (const s of PEBBLES.scratches) {
      const p = worldToStage(s.x, s.y);
      ctx.strokeStyle = `rgba(255,255,255,${s.a + 0.05})`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + s.len * VIEW.scale, p.y + s.tilt * VIEW.scale);
      ctx.stroke();
    }

    const top = VIEW.y;
    const bottom = VIEW.y + VIEW.height;
    const line = (worldX, color, width) => {
      const p = worldToStage(worldX, 0);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(p.x, top); ctx.lineTo(p.x, bottom); ctx.stroke();
    };

    // Centre line the whole length of the sheet.
    ctx.strokeStyle = 'rgba(70,120,165,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(VIEW.x, VIEW.cy); ctx.lineTo(VIEW.x + VIEW.width, VIEW.cy); ctx.stroke();

    // Painted rink name under the ice, and a faint centre emblem, so the
    // long empty run to the house still belongs to this rink.
    ctx.save();
    ctx.translate(worldToStage(8.2, -2.55).x, worldToStage(8.2, -2.55).y);
    ctx.fillStyle = 'rgba(60,110,155,0.20)';
    ctx.font = '800 30px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('T H E   Q U I E T   H O U S E', 0, 0);
    ctx.restore();
    const emblem = worldToStage(8.2, 0);
    ctx.strokeStyle = 'rgba(60,110,155,0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(emblem.x, emblem.y, 52, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(emblem.x, emblem.y, 34, 0, Math.PI * 2); ctx.stroke();

    // Lamp sheen: two soft diagonal bands lying on the ice.
    for (const [bx, alpha] of [[VIEW.x + 260, 0.10], [VIEW.x + 760, 0.13]]) {
      const sheen = ctx.createLinearGradient(bx, top, bx + 340, bottom);
      sheen.addColorStop(0, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.5, `rgba(255,248,225,${alpha})`);
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.save();
      ctx.translate(bx, top);
      ctx.transform(1, 0, -0.45, 1, 0, 0);
      ctx.fillRect(0, 0, 340, VIEW.height);
      ctx.restore();
    }

    drawHouse();
    line(6.4, 'rgba(205,45,38,0.45)', 4);               // near hog line
    line(SHEET.hogX, 'rgba(205,45,38,0.85)', 5);       // far hog line
    line(SHEET.teeX, 'rgba(70,120,165,0.5)', 2);        // tee line
    line(SHEET.backX, 'rgba(70,120,165,0.65)', 3);      // back line

    // The hack: two foot-holds the thrower pushes from.
    const hack = worldToStage(SHEET.hackX, 0);
    ctx.fillStyle = '#33475c';
    for (const dy of [-13, 13]) {
      roundRect(hack.x - 16, hack.y + dy - 5, 30, 10, 4);
      ctx.fill();
    }
    ctx.restore();

    roundRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height, 14);
    ctx.strokeStyle = 'rgba(90,140,180,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawHouse() {
    const c = worldToStage(SHEET.teeX, 0);
    const colors = ['#2e7fd9', '#f4f9fc', '#d93a2e', '#f4f9fc'];
    SHEET.rings.forEach((radius, i) => {
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      ctx.arc(c.x, c.y, radius * VIEW.scale, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.strokeStyle = 'rgba(40,80,120,0.35)';
    ctx.lineWidth = 1.5;
    for (const radius of SHEET.rings) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, radius * VIEW.scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#d93a2e';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBrushTrail(game) {
    const trail = game.trail;
    if (trail.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < trail.length; i++) {
      const a = worldToStage(trail[i - 1].x, trail[i - 1].y);
      const b = worldToStage(trail[i].x, trail[i].y);
      const fade = Math.max(0, 1 - trail[i].age / 3.2);
      if (fade <= 0) continue;
      // The warmed, polished band the brushes leave behind.
      ctx.strokeStyle = `rgba(255,214,140,${0.34 * fade})`;
      ctx.lineWidth = STONE_RADIUS * 2 * VIEW.scale * 1.28;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = `rgba(150,200,235,${0.55 * fade})`;
      ctx.lineWidth = 2;
      for (const off of [-9, 9]) {
        ctx.beginPath(); ctx.moveTo(a.x, a.y + off); ctx.lineTo(b.x, b.y + off); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawStone(stone, game, ghost = false) {
    const p = worldToStage(stone.x, stone.y);
    const r = STONE_RADIUS * VIEW.scale * 1.18;
    const team = TEAMS[stone.team];
    ctx.save();
    if (ghost) ctx.globalAlpha = 0.55;

    // Shadow and granite body.
    ctx.fillStyle = 'rgba(30,60,90,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + 5, r * 1.02, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    const granite = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
    granite.addColorStop(0, '#9aa7b1');
    granite.addColorStop(0.55, '#6d7a85');
    granite.addColorStop(1, '#49545e');
    ctx.fillStyle = granite;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,35,50,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Running band highlight.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.86, Math.PI * 1.05, Math.PI * 1.55);
    ctx.stroke();

    // Coloured top and handle, turning with the stone's rotation.
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.translate(p.x, p.y);
    ctx.rotate(stone.angle);
    ctx.fillStyle = team.dark;
    roundRect(-r * 0.52, -r * 0.17, r * 1.04, r * 0.34, r * 0.16);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    roundRect(-r * 0.52, -r * 0.17, r * 1.04, r * 0.13, r * 0.07);
    ctx.fill();
    if (stone.team === 1) {
      // Frost handles carry two pale dots, Ember's a solid bar — the teams
      // stay tellable apart without relying on red against blue.
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (const dx of [-r * 0.3, r * 0.3]) {
        ctx.beginPath(); ctx.arc(dx, 0, r * 0.11, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();

    if (!ghost && game.countingIds.includes(stone.id)) {
      const pulse = 1 + Math.sin(game.time * 4) * 0.07;
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 1.32 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (!ghost && stone.delivered && game.phase === 'sliding') {
      const lastStone = game.stonesThrown[0] + game.stonesThrown[1] >= 15;
      ctx.strokeStyle = lastStone ? GOLD : 'rgba(255,255,255,0.75)';
      if (lastStone) {
        ctx.save();
        ctx.globalAlpha = 0.35 + Math.sin(game.time * 6) * 0.15;
        ctx.fillStyle = GOLD;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.55, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 1.22, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // One curler seen from above: jacket shoulders across the run, head and cap
  // ahead of them, legs trailing mid-stride, arms reaching to a point.
  function drawPerson(body, dirX, dirY, team, game, reach, stridePhase) {
    const perpX = -dirY;
    const perpY = dirX;
    const angle = Math.atan2(dirY, dirX);
    const stride = Math.sin(game.time * 11 + stridePhase) * 7;

    ctx.strokeStyle = '#26313d';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const leg of [-1, 1]) {
      const footX = body.x - dirX * 18 + perpX * leg * 6.5 + dirX * stride * leg;
      const footY = body.y - dirY * 18 + perpY * leg * 6.5 + dirY * stride * leg;
      ctx.beginPath();
      ctx.moveTo(body.x - dirX * 4 + perpX * leg * 5, body.y - dirY * 4 + perpY * leg * 5);
      ctx.lineTo(footX, footY);
      ctx.stroke();
      ctx.fillStyle = '#141c24';
      ctx.beginPath();
      ctx.ellipse(footX + dirX * 3, footY + dirY * 3, 5.5, 3, angle, 0, Math.PI * 2);
      ctx.fill();
    }

    if (reach) {
      ctx.strokeStyle = team.dark;
      ctx.lineWidth = 4.2;
      for (const arm of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(body.x + perpX * arm * 9, body.y + perpY * arm * 9);
        ctx.lineTo(reach.x + perpX * arm * 3, reach.y + perpY * arm * 3);
        ctx.stroke();
      }
    }

    ctx.fillStyle = 'rgba(30,60,90,0.28)';
    ctx.beginPath();
    ctx.ellipse(body.x + 2, body.y + 5, 14, 12, angle, 0, Math.PI * 2);
    ctx.fill();
    // Jacket: a rounded block, wider across the shoulders than along the run.
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(angle);
    const jacket = ctx.createLinearGradient(-11, 0, 11, 0);
    jacket.addColorStop(0, team.dark);
    jacket.addColorStop(0.55, team.color);
    jacket.addColorStop(1, team.color);
    ctx.fillStyle = jacket;
    roundRect(-11, -13, 22, 26, 9);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    roundRect(-11, -2.2, 22, 4.4, 2.2); // the stripe across the back
    ctx.fill();
    ctx.restore();

    // Head and cap, ahead of the shoulders.
    const headX = body.x + dirX * 9;
    const headY = body.y + dirY * 9;
    ctx.fillStyle = '#e8b48f';
    ctx.beginPath(); ctx.arc(headX, headY, 6.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.dark;
    ctx.beginPath();
    ctx.arc(headX, headY, 6.4, angle + Math.PI * 0.55, angle + Math.PI * 1.45);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(headX + dirX * 6, headY + dirY * 6, 4.6, 3.4, angle, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSweepers(game) {
    const stone = game.stones.find((s) => s.delivered && s.active);
    if (!stone || game.phase !== 'sliding') return;
    const speed = stoneSpeed(stone);
    if (speed < 0.25) return;
    const dirX = stone.vx / speed;
    const dirY = stone.vy / speed;
    const perpX = -dirY;
    const perpY = dirX;
    const team = TEAMS[stone.team];
    const sweeping = game.sweep.intensity > 0.08;

    for (const side of [-1, 1]) {
      const scrub = sweeping ? Math.sin(game.time * 26 + side * 2.1) * 0.13 : 0;
      const brushX = stone.x + dirX * 0.44 + perpX * (side * 0.30 + scrub);
      const brushY = stone.y + dirY * 0.44 + perpY * (side * 0.30 + scrub);
      const bodyX = stone.x + dirX * 0.02 + perpX * side * 0.82;
      const bodyY = stone.y + dirY * 0.02 + perpY * side * 0.82;
      const brush = worldToStage(brushX, brushY);
      const body = worldToStage(bodyX, bodyY);

      // Brush handle from the sweeper's hands down to the head.
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(body.x + dirX * 12, body.y + dirY * 12);
      ctx.lineTo(brush.x, brush.y);
      ctx.stroke();

      drawPerson(body, dirX, dirY, team, game, brush, side * 2.4);

      // Brush head with bristles, pressed down only while sweeping.
      ctx.save();
      ctx.translate(brush.x, brush.y);
      ctx.rotate(Math.atan2(dirY, dirX));
      ctx.fillStyle = sweeping ? '#f2c14e' : '#c8a24e';
      roundRect(-3.5, -12, 7.5, 24, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,60,20,0.85)';
      ctx.lineWidth = 1.3;
      for (let i = -9; i <= 9; i += 3.6) {
        ctx.beginPath(); ctx.moveTo(4, i); ctx.lineTo(8.5, i + (sweeping ? scrub * 20 : 0)); ctx.stroke();
      }
      ctx.restore();
      if (sweeping) {
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        for (let i = 0; i < 5; i++) {
          const spray = Math.sin(game.time * 31 + i * 2.4 + side) * 8;
          ctx.beginPath();
          ctx.arc(brush.x + spray, brush.y + Math.cos(game.time * 27 + i) * 11, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // The thrower slides out of the hack with the stone, lets go, and watches.
  function drawThrower(game) {
    if (game.phase !== 'sliding' || game.slideTime > 1.15) return;
    const stone = game.stones.find((s) => s.delivered && s.active);
    if (!stone) return;
    const t = Math.min(1, game.slideTime / 0.85);
    const ease = 1 - (1 - t) * (1 - t);
    const startX = SHEET.hackX - 0.55;
    const followX = Math.min(stone.x - 0.62, SHEET.hackX + 3.4);
    const bodyWorld = { x: startX + (followX - startX) * ease, y: stone.y * 0.35 * ease };
    const body = worldToStage(bodyWorld.x, bodyWorld.y);
    const dirX = 1;
    const dirY = stone.vy * 0.12;
    const len = Math.hypot(dirX, dirY);
    const fade = game.slideTime > 0.9 ? Math.max(0, 1 - (game.slideTime - 0.9) / 0.25) : 1;
    ctx.save();
    ctx.globalAlpha = fade;
    const reach = game.slideTime < 0.45 ? worldToStage(stone.x, stone.y) : null;
    drawPerson(body, dirX / len, dirY / len, TEAMS[stone.team], game, reach, 0.7);
    ctx.restore();
  }

  function drawAim(game) {
    if (game.phase !== 'aim' || !game.aim.preview) return;
    const team = TEAMS[game.thrower];
    const { points, rest } = game.aim.preview;

    ctx.save();
    ctx.strokeStyle = 'rgba(30,110,165,0.55)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    points.forEach((point, i) => {
      const p = worldToStage(point.x, point.y);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    points.forEach((point, i) => {
      if (i === 0) return;
      const p = worldToStage(point.x, point.y);
      const fade = 1 - i / (points.length + 4);
      ctx.fillStyle = `rgba(20,90,140,${0.25 + fade * 0.6})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Where the stone would come to rest, if nothing gets in its way.
    const restP = worldToStage(rest.x, rest.y);
    ctx.strokeStyle = team.color;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(restP.x, restP.y, STONE_RADIUS * VIEW.scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // The skip's broom on the ice: the target the thrower is aiming at.
    const target = worldToStage(game.aim.target.x, game.aim.target.y);
    ctx.strokeStyle = 'rgba(20,70,110,0.85)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(target.x - 11, target.y); ctx.lineTo(target.x + 11, target.y);
    ctx.moveTo(target.x, target.y - 11); ctx.lineTo(target.x, target.y + 11);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(target.x, target.y, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // The stone waiting in the hack.
    drawStone({
      id: -99, team: game.thrower, x: SHEET.hackX, y: 0,
      angle: game.aim.angle, active: true, delivered: false,
    }, game);
  }

  // The previous stone's line, left faintly on the ice while you aim:
  // curlers read the last shot to call the next one.
  function drawLastPath(game) {
    if (game.phase !== 'aim' || !game.lastPath || game.lastPath.length < 3) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(90,140,190,0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([2, 7]);
    ctx.beginPath();
    game.lastPath.forEach((point, i) => {
      const p = worldToStage(point.x, point.y);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles(game) {
    for (const p of game.particles || []) {
      const fade = Math.max(0, 1 - p.age / p.life);
      if (fade <= 0) continue;
      const at = worldToStage(p.x, p.y);
      ctx.fillStyle = `rgba(${p.color},${0.85 * fade})`;
      ctx.beginPath();
      ctx.arc(at.x, at.y, p.size * (0.6 + fade * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Who is counting right now, said plainly beside the house — one pill,
  // no inset competing with the real rings for the eye.
  function drawCountingPill(game) {
    if (game.phase === 'menu' || game.phase === 'endScore' || game.phase === 'matchOver') return;
    const counting = game.stones.filter((st) => st.active && game.countingIds.includes(st.id));
    const stealing = counting.length && counting[0].team !== game.hammer;
    const label = counting.length
      ? `${stealing ? 'STEALING' : 'COUNTING'} · ${TEAMS[counting[0].team].name} ${counting.length}`
      : 'HOUSE OPEN';
    const color = counting.length ? TEAMS[counting[0].team].color : DIM;
    ctx.font = '800 14px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 34;
    const house = worldToStage(SHEET.teeX, -SHEET.houseRadius);
    const bx = Math.min(house.x - w - 120, STAGE.width - w - 20);
    const by = VIEW.y + 10;
    roundRect(bx, by, w, 30, 15);
    ctx.fillStyle = 'rgba(10,28,44,0.92)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(bx + 16, by + 15, 6, 0, Math.PI * 2); ctx.fill();
    text(label, bx + w / 2 + 8, by + 16, 14, INK, 'center', 800);
  }

  // The skip stands behind the house with a broom on the ice, calling the shot.
  function drawSkip(game) {
    if (game.phase !== 'sliding' && game.phase !== 'aim') return;
    const team = TEAMS[game.phase === 'sliding'
      ? (game.stones.find((s) => s.delivered && s.active) || {}).team ?? game.thrower
      : game.thrower];
    const body = worldToStage(SHEET.teeX + 2.15, -2.30);
    drawPerson(body, -0.85, 0.5, team, game, null, 1.9);
    // Broom planted beside them.
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(body.x + 10, body.y + 4);
    ctx.lineTo(body.x + 20, body.y + 24);
    ctx.stroke();
    ctx.fillStyle = '#f2c14e';
    roundRect(body.x + 14, body.y + 22, 13, 6, 3);
    ctx.fill();

    if (game.phase !== 'sliding') return;
    const stone = game.stones.find((s) => s.delivered && s.active);
    if (!stone || stone.x < SHEET.hogX - 5) return;
    const speed = stoneSpeed(stone);
    const needed = drawSpeedFor(Math.max(0, SHEET.teeX - stone.x), game.ice);
    let call = null;
    if (game.sweep.intensity > 0.65) call = 'HURRY HARD!';
    else if (speed > 0.4 && speed < needed * 0.82) call = 'HURRY!';
    else if (speed > needed * 1.3 && stone.x < SHEET.teeX) call = 'WHOA!';
    if (!call) return;
    ctx.font = '800 14px system-ui, sans-serif';
    const w = ctx.measureText(call).width + 20;
    const bx = Math.min(body.x - w / 2, STAGE.width - w - 16);
    const by = body.y - 52;
    roundRect(bx, by, w, 28, 14);
    ctx.fillStyle = 'rgba(10,28,44,0.92)';
    ctx.fill();
    ctx.strokeStyle = team.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(body.x - 4, by + 28);
    ctx.lineTo(body.x + 6, by + 28);
    ctx.lineTo(body.x, by + 38);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10,28,44,0.92)';
    ctx.fill();
    text(call, bx + w / 2, by + 15, 14, INK, 'center', 800);
  }

  // At the count, each counting stone carries its distance from the pin.
  function drawCountingLabels(game) {
    if (game.phase !== 'endScore' && game.phase !== 'matchOver') return;
    for (const stone of game.stones) {
      if (!stone.active || !game.countingIds.includes(stone.id)) continue;
      const p = worldToStage(stone.x, stone.y);
      const cm = Math.round(Math.hypot(stone.x - SHEET.teeX, stone.y) * 100);
      const label = `${cm}cm`;
      ctx.font = '800 12px system-ui, sans-serif';
      const w = ctx.measureText(label).width + 12;
      roundRect(p.x - w / 2, p.y - 34, w, 19, 9);
      ctx.fillStyle = 'rgba(10,28,44,0.88)';
      ctx.fill();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      text(label, p.x, p.y - 24, 12, GOLD, 'center', 800);
    }
  }

  function drawHammerIcon(x, y, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.6);
    ctx.fillStyle = color;
    roundRect(-3, -2, 6, 20, 2);
    ctx.fill();
    roundRect(-11, -11, 22, 10, 3);
    ctx.fill();
    ctx.restore();
  }

  function drawScoreboard(game) {
    // Top bar: title, score, end and hammer — always on screen.
    roundRect(36, 18, 1208, 84, 16);
    ctx.fillStyle = 'rgba(10,28,44,0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,190,230,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    text('THE QUIET HOUSE', 64, 48, 25, INK, 'left', 800, 'Georgia, serif');
    text('a curling match at dusk', 65, 78, 14.5, DIM, 'left', 500, 'Georgia, serif');

    // Team score pills with stones remaining.
    [0, 1].forEach((teamIndex) => {
      const team = TEAMS[teamIndex];
      const cx = teamIndex === 0 ? 520 : 760;
      const isThrower = game.phase !== 'menu' && game.thrower === teamIndex;
      roundRect(cx - 104, 30, 208, 60, 13);
      ctx.fillStyle = isThrower ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.05)';
      ctx.fill();
      if (isThrower) {
        ctx.strokeStyle = team.color;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      ctx.fillStyle = team.color;
      ctx.beginPath(); ctx.arc(cx - 76, 52, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = team.dark;
      roundRect(cx - 84, 49.5, 16, 5, 2.5); ctx.fill();
      text(team.name, cx - 56, 52, 19, INK, 'left', 800);
      text(String(game.scores[teamIndex]), cx + 78, 52, 34, INK, 'center', 800);
      // Stones still to throw this end.
      const left = 8 - game.stonesThrown[teamIndex];
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i < left ? team.light : 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.arc(cx - 52 + i * 15, 78, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    text('—', 640, 52, 22, DIM, 'center', 700);

    // End and hammer, spelled out so a glance reads the state of the match.
    const endLabel = game.end > game.totalEnds ? `END ${game.end} · EXTRA` : `END ${game.end} / ${game.totalEnds}`;
    text(endLabel, 1216, 44, 21, INK, 'right', 800);
    drawHammerIcon(1030, 74, GOLD);
    text(`HAMMER · ${TEAMS[game.hammer].name}`, 1216, 76, 17, GOLD, 'right', 800);
  }

  function button(rect, label, options = {}) {
    const { primary = false, active = false, size = 17 } = options;
    roundRect(rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fillStyle = primary ? '#e2483d' : active ? 'rgba(242,193,78,0.92)' : 'rgba(16,42,64,0.92)';
    ctx.fill();
    ctx.strokeStyle = primary ? '#ffb3a3' : active ? GOLD : 'rgba(140,190,230,0.45)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, size,
      active && !primary ? '#20303f' : INK, 'center', 800);
  }

  function drawBottomPanel(game) {
    roundRect(36, 512, 1208, 166, 16);
    ctx.fillStyle = 'rgba(10,28,44,0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,190,230,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (game.phase === 'aim') {
      const team = TEAMS[game.thrower];
      const who = game.mode === 'ai' && game.thrower === 1 ? 'Frost skip is thinking…' : `${team.short} to throw`;
      text(`${who} · stone ${game.stonesThrown[game.thrower] + 1} of 8`, 82, 542, 20, INK, 'left', 800);
      text(game.message || 'Aim with the mouse · wheel sets weight · A/D chooses curl', 82, 568, 15, DIM, 'left', 500);

      for (const preset of UI.presets) {
        button(preset, preset.label, { active: game.aim.preset === preset.id, size: 15.5 });
      }

      // Weight meter with the honest zones of the sport marked on it.
      const meterX = 598;
      const meterW = 380;
      const meterY = 594;
      text('WEIGHT', meterX, 572, 13, DIM, 'left', 800);
      const frac = Math.min(1, Math.max(0, (game.aim.speed - 4.6) / (9.4 - 4.6)));
      roundRect(meterX, meterY, meterW, 18, 9);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fill();
      const fill = ctx.createLinearGradient(meterX, 0, meterX + meterW, 0);
      fill.addColorStop(0, '#7fc4e8');
      fill.addColorStop(0.55, '#f2c14e');
      fill.addColorStop(1, '#e2483d');
      roundRect(meterX, meterY, Math.max(18, meterW * frac), 18, 9);
      ctx.fillStyle = fill;
      ctx.fill();
      for (const [label, at, labelY] of [['GUARD', 0.24, 36], ['DRAW', 0.35, -14], ['TAKEOUT', 0.85, 36]]) {
        const tx = meterX + meterW * at;
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(tx, meterY - 4); ctx.lineTo(tx, meterY + 22); ctx.stroke();
        text(label, tx, meterY + labelY, 11.5, DIM, 'center', 700);
      }

      // Curl direction, drawn as the bend it will make.
      const curlX = 598;
      text(game.aim.curl > 0 ? 'CURL ↷ bends down-sheet' : 'CURL ↶ bends up-sheet', curlX, 542, 15.5, GOLD, 'left', 800);
      if (game.projection) text(game.projection, 1216, 542, 14.5, '#cfe3f2', 'right', 700);
      if (game.shotNote) text(game.shotNote, 1216, 568, 13.5, DIM, 'right', 572);

      if (!(game.mode === 'ai' && game.thrower === 1)) {
        button(UI.deliver, 'DELIVER  ␣', { primary: true, size: 19 });
      }
    } else if (game.phase === 'sliding') {
      const stone = game.stones.find((s) => s.delivered && s.active);
      const team = stone ? TEAMS[stone.team] : TEAMS[0];
      text(`${team.short} stone running…`, 82, 542, 20, INK, 'left', 800);
      const canSweep = !(game.mode === 'ai' && stone && stone.team === 1);
      text(canSweep
        ? 'HOLD mouse or SPACE and work it up and down to sweep — warmer ice, straighter and farther · F hurries it'
        : 'Frost sweepers are on it…', 82, 570, 15.5, DIM, 'left', 500);
      // Sweep effort meter.
      text('SWEEP', 82, 606, 13, DIM, 'left', 800);
      roundRect(150, 598, 420, 16, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fill();
      if (game.sweep.intensity > 0.02) {
        roundRect(150, 598, Math.max(16, 420 * game.sweep.intensity), 16, 8);
        ctx.fillStyle = GOLD;
        ctx.fill();
      }
      if (game.message) text(game.message, 1216, 542, 16, GOLD, 'right', 700);
      if (stone && stone.active) {
        const speed = Math.hypot(stone.vx, stone.vy);
        const toButton = Math.hypot(stone.x - SHEET.teeX, stone.y);
        text(`${toButton.toFixed(1)} m to the button · ${speed.toFixed(1)} m/s`,
          1216, 570, 14.5, DIM, 'right', 700);
      }
    } else if (game.phase === 'endScore' || game.phase === 'matchOver') {
      text(game.message || '', 640, 550, 24, INK, 'center', 800, 'Georgia, serif');
      if (game.subMessage) text(game.subMessage, 640, 580, 15.5, DIM, 'center', 500);
      if (game.phase === 'endScore') button(UI.nextEnd, `END ${game.end + 1}  →`, { primary: true, size: 18 });
      else {
        const st = game.stats || { steals: [0, 0], blanks: 0, bestEnd: [0, 0] };
        text(`Steals  Ember ${st.steals[0]} · Frost ${st.steals[1]}      Blank ends  ${st.blanks}      Best end  Ember ${st.bestEnd[0]} · Frost ${st.bestEnd[1]}`,
          640, 656, 14.5, DIM, 'center', 700);
        button(UI.rematch, 'PLAY AGAIN', { primary: true, size: 18 });
      }
    }
    if (game.phase !== 'menu' && game.phase !== 'matchOver') {
      if (game.ice) text(`${game.ice.label.toUpperCase()} · ${game.ice.note}`, 82, 644, 12, DIM, 'left', 700);
      const parts = [];
      for (let e = 0; e < game.totalEnds; e++) {
        const entry = game.endScores && game.endScores[e];
        parts.push(entry ? `${e + 1}: ${entry[0]}–${entry[1]}` : `${e + 1}: ·`);
      }
      text(`ENDS   ${parts.join('    ')}`, 640, 644, 13.5, DIM, 'center', 700);
    }
    if (game.phase === 'menu') {
      text('Draw to the button. Guard it. Take theirs out. Last stone wins the quiet house.',
        640, 550, 17, DIM, 'center', 500, 'Georgia, serif');
      text('Mouse aims · wheel is weight · A/D curl · Space delivers · hold and work the mouse to sweep · G skip call · H help',
        640, 582, 14.5, DIM, 'center', 500);
    }
  }

  function drawMenu(game) {
    if (game.phase !== 'menu') return;
    ctx.fillStyle = 'rgba(5,14,24,0.55)';
    ctx.fillRect(VIEW.x - 18, VIEW.y - 18, VIEW.width + 36, VIEW.height + 36);
    text('THE QUIET HOUSE', 640, 208, 58, INK, 'center', 800, 'Georgia, serif');
    text('eight stones, one button, and the last word', 640, 248, 19, '#cfe3f2', 'center', 500, 'Georgia, serif');
    button(UI.playAi, 'PLAY  ·  EMBER vs FROST (AI)', { primary: true, size: 19 });
    button(UI.playTwo, 'TWO PLAYERS, ONE SHEET', { size: 16.5 });
    button(UI.endsToggle, `${game.totalEnds} ENDS`, { size: 15 });
    const difficultyLabel = { club: 'FROST · CLUB', skip: 'FROST · SKIP', champion: 'FROST · CHAMPION' }[game.difficulty];
    button(UI.difficultyToggle, difficultyLabel, { size: 15 });
    text({ club: 'Frost, friendly club hand', skip: 'Frost, a proper skip', champion: 'Frost, champion — bring your best' }[game.difficulty],
      640, 492, 14, '#9db8cc', 'center', 500, 'Georgia, serif');
  }

  // A breath between ends: the end number, who holds the hammer, the ice.
  function drawBanner(game) {
    if (!game.banner || game.phase === 'menu') return;
    const age = game.time - game.banner.born;
    if (age > 2.4) return;
    const fade = age < 0.35 ? age / 0.35 : age > 1.8 ? Math.max(0, (2.4 - age) / 0.6) : 1;
    ctx.save();
    ctx.globalAlpha = fade * 0.92;
    roundRect(440, 252, 400, 104, 16);
    ctx.fillStyle = 'rgba(8,24,40,0.88)';
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(game.banner.title, 640, 296, 40, INK, 'center', 800, 'Georgia, serif');
    text(game.banner.sub, 640, 330, 15.5, DIM, 'center', 600);
    ctx.restore();
  }

  function drawHelp(game) {
    if (!game.help) return;
    ctx.fillStyle = 'rgba(4,12,20,0.78)';
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    roundRect(290, 92, 700, 536, 18);
    ctx.fillStyle = 'rgba(12,32,50,0.97)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,190,230,0.5)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text('HOW THE QUIET HOUSE IS PLAYED', 640, 132, 24, INK, 'center', 800, 'Georgia, serif');
    const lines = [
      'Two teams, eight stones each per end. The hammer team throws last.',
      'Only the team closest to the button scores — one point for each of',
      'its stones closer than the opponent’s best. Blank ends keep the hammer.',
      '',
      'AIM      mouse, or arrow keys        WEIGHT   wheel, or W / S',
      'CURL     A / D chooses the bend      DELIVER  Space, Enter, or click',
      'SWEEP    hold mouse or Space and work it up and down: the stone',
      '            runs straighter and farther on warmed ice. A/D while',
      '            sweeping coaxes the line sideways. Ice changes per end.',
      'SHOTS    1 Guard · 2 Draw · 3 Freeze · 4 Takeout',
      'SKIP     G asks your skip to call the shot for you',
      '',
      'First four stones: guards in front of the house cannot be removed',
      '(free-guard zone). A stone short of the red hog line, out the side,',
      'or through the back of the house leaves play.',
      '',
      'F hurry a running stone · P pause · M mute · R restart · H close',
      'Frost comes in three hands: Club, Skip and Champion (menu).',
    ];
    lines.forEach((line, i) => {
      text(line, 640, 176 + i * 27, 16, i < 3 ? '#cfe3f2' : DIM, 'center', 500);
    });
  }

  function draw(game) {
    fitCanvas();
    ctx.fillStyle = '#071120';
    ctx.fillRect(-400, -400, STAGE.width + 800, STAGE.height + 800);
    drawArena(game);
    drawIce();
    drawBrushTrail(game);
    drawLastPath(game);
    drawAim(game);
    const stones = game.stones.filter((s) => s.active).sort((a, b) => a.y - b.y);
    for (const stone of stones) drawStone(stone, game);
    drawParticles(game);
    drawThrower(game);
    drawSweepers(game);
    drawSkip(game);
    drawCountingLabels(game);
    drawCountingPill(game);
    drawScoreboard(game);
    drawBottomPanel(game);
    drawMenu(game);
    if (game.paused && game.phase !== 'menu') {
      ctx.fillStyle = 'rgba(4,12,20,0.55)';
      ctx.fillRect(0, 0, STAGE.width, STAGE.height);
      text('PAUSED', 640, 340, 44, INK, 'center', 800, 'Georgia, serif');
      text('P or Space to resume', 640, 386, 16, DIM, 'center', 500);
    }
    drawBanner(game);
    drawHelp(game);
  }

  return { draw };
}
