// Rendering: the neon night city, the cars, the particles and the HUD.
// Everything is canvas-drawn — no image assets, no network. The camera follows the player
// with a look-ahead so the road ahead is always visible; the HUD stays off the road.
import { VIEW, COLORS, LAPS, CAR_LENGTH, CAR_WIDTH, TRACK_WIDTH } from './config.js';
import { trackHeading } from './tracks.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

function fmtTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function fmtSpeed(speed) {
  return String(Math.max(0, Math.round(Math.abs(speed) * 0.36)));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  canvas.style.width = `${VIEW.width}px`;
  canvas.style.height = `${VIEW.height}px`;

  let camX = 0;
  let camY = 0;

  function drawBackground(track, player) {
    ctx.fillStyle = COLORS.grass;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // City grid: faint streets and neon window dots, in world space.
    ctx.save();
    ctx.translate(VIEW.width / 2 - camX, VIEW.height / 2 - camY);
    ctx.strokeStyle = 'rgba(60, 72, 120, 0.35)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= track.bounds.w; gx += 200) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, track.bounds.h);
      ctx.stroke();
    }
    for (let gy = 0; gy <= track.bounds.h; gy += 200) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(track.bounds.w, gy);
      ctx.stroke();
    }
    // Neon building dots.
    ctx.fillStyle = 'rgba(255, 46, 136, 0.16)';
    for (let i = 0; i < 90; i += 1) {
      const bx = ((i * 613) % track.bounds.w) + 40;
      const by = ((i * 997) % track.bounds.h) + 40;
      ctx.fillRect(bx, by, 26, 18);
    }
    ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
    for (let i = 0; i < 70; i += 1) {
      const bx = ((i * 431 + 900) % track.bounds.w) + 60;
      const by = ((i * 733 + 300) % track.bounds.h) + 60;
      ctx.fillRect(bx, by, 20, 26);
    }
    ctx.restore();
  }

  function drawTrack(state) {
    const track = state.track;
    const pts = track.centre;
    ctx.save();
    ctx.translate(VIEW.width / 2 - camX, VIEW.height / 2 - camY);
    // Asphalt: one thick neon-edged ribbon along the centreline.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = track.accent;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = TRACK_WIDTH + 14;
    strokeCentreline(pts);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = COLORS.asphalt;
    ctx.lineWidth = TRACK_WIDTH;
    strokeCentreline(pts);
    // Centre dashes.
    ctx.strokeStyle = 'rgba(244, 246, 255, 0.5)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    strokeCentreline(pts);
    ctx.setLineDash([]);
    // Kerbs on sharp corners: short red/white blocks along the outer edge.
    for (let i = 0; i < pts.length; i += 8) {
      if (track.curvature[i] < 42) continue;
      const p = pts[i];
      const heading = trackHeading(track, i);
      const nx = Math.cos(heading + Math.PI / 2);
      const ny = Math.sin(heading + Math.PI / 2);
      ctx.fillStyle = (Math.floor(i / 8) % 2 === 0) ? COLORS.kerbRed : COLORS.kerbWhite;
      ctx.fillRect(p.x + nx * (TRACK_WIDTH / 2 - 4) - 5, p.y + ny * (TRACK_WIDTH / 2 - 4) - 5, 10, 10);
    }
    // Boost pads: glowing cyan chevrons across the track.
    for (const padIndex of track.boostPads) {
      const p = pts[padIndex];
      const heading = trackHeading(track, padIndex);
      const nx = Math.cos(heading + Math.PI / 2);
      const ny = Math.sin(heading + Math.PI / 2);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(heading);
      ctx.fillStyle = COLORS.neonCyan;
      ctx.globalAlpha = 0.85;
      for (const off of [-40, 0, 40]) {
        ctx.beginPath();
        ctx.moveTo(-14 + off * 0, -30 + off);
        ctx.lineTo(14, -30 + off);
        ctx.lineTo(0, -8 + off);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    // Start/finish gantry: gold line + checkered band.
    const start = pts[0];
    const heading = trackHeading(track, 0);
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(heading);
    ctx.fillStyle = '#11141b';
    ctx.fillRect(-6, -TRACK_WIDTH / 2, 12, TRACK_WIDTH);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < Math.floor(TRACK_WIDTH / 12); col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#f4f6ff' : '#11141b';
        ctx.fillRect(-6 + row * 6, -TRACK_WIDTH / 2 + col * 12, 6, 12);
      }
    }
    ctx.strokeStyle = COLORS.neonGold;
    ctx.lineWidth = 4;
    ctx.strokeRect(-6, -TRACK_WIDTH / 2, 12, TRACK_WIDTH);
    ctx.restore();
    ctx.restore();
  }

  function strokeCentreline(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.stroke();
  }

  function drawSkidMarks(state) {
    ctx.save();
    ctx.translate(VIEW.width / 2 - camX, VIEW.height / 2 - camY);
    ctx.fillStyle = 'rgba(8, 10, 20, 0.55)';
    for (const mark of state.skidMarks) {
      ctx.save();
      ctx.translate(mark.x, mark.y);
      ctx.rotate(mark.angle);
      ctx.fillRect(-14, -8, 28, 3);
      ctx.fillRect(-14, 5, 28, 3);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawCar(car) {
    const stats = car.car;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow + glow.
    ctx.shadowColor = car.color;
    ctx.shadowBlur = car.isPlayer ? 18 : 10;
    const halfL = (CAR_LENGTH * stats.nose) / 2;
    const halfW = CAR_WIDTH * (stats.wide ? 1.15 : 1) / 2;
    // Body silhouette, by car type.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.moveTo(halfL, 0);
    ctx.lineTo(halfL * 0.55, -halfW);
    ctx.lineTo(-halfL * stats.tail, -halfW * 0.9);
    ctx.lineTo(-halfL, -halfW * 0.5);
    ctx.lineTo(-halfL, halfW * 0.5);
    ctx.lineTo(-halfL * stats.tail, halfW * 0.9);
    ctx.lineTo(halfL * 0.55, halfW);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    if (stats.wing) {
      ctx.fillStyle = '#0b0e1e';
      ctx.fillRect(-halfL - 4, -halfW - 3, 6, halfW * 2 + 6);
    }
    // Cockpit + racing stripe.
    ctx.fillStyle = '#0b0e1e';
    ctx.beginPath();
    ctx.ellipse(halfL * 0.1, 0, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = stats.trim;
    ctx.fillRect(-halfL * 0.4, -2, halfL * 1.1, 4);
    // Headlights.
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(halfL - 2, -halfW + 2, 3, 4);
    ctx.fillRect(halfL - 2, halfW - 6, 3, 4);
    // Name tag over rivals; the player gets a gold outline.
    ctx.restore();
    ctx.save();
    ctx.translate(car.x, car.y);
    if (car.isPlayer) {
      ctx.strokeStyle = COLORS.neonGold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244, 246, 255, 0.9)';
    ctx.fillText(car.name, 0, -30);
    ctx.restore();
  }

  function drawParticles(state) {
    ctx.save();
    ctx.translate(VIEW.width / 2 - camX, VIEW.height / 2 - camY);
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawSpeedLines(player) {
    const speed = Math.abs(player.speed);
    if (speed < 320) return;
    const alpha = Math.min(0.5, (speed - 320) / 600);
    ctx.save();
    ctx.strokeStyle = `rgba(244, 246, 255, ${alpha})`;
    ctx.lineWidth = 2;
    const cx = VIEW.width / 2;
    const cy = VIEW.height / 2;
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2 + player.angle;
      const r0 = 260 + ((i * 47) % 120);
      const r1 = r0 + 40 + speed * 0.06;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMinimap(state) {
    const track = state.track;
    const size = 150;
    const x0 = VIEW.width - size - 18;
    const y0 = 18;
    ctx.save();
    ctx.fillStyle = 'rgba(11, 14, 30, 0.72)';
    roundRect(ctx, x0 - 8, y0 - 8, size + 16, size + 16, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(139, 147, 184, 0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const sx = size / track.bounds.w;
    const sy = size / track.bounds.h;
    const s = Math.min(sx, sy);
    ctx.translate(x0, y0);
    ctx.strokeStyle = COLORS.asphaltEdge;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < track.centre.length; i += 4) {
      const p = track.centre[i];
      if (i === 0) ctx.moveTo(p.x * s, p.y * s);
      else ctx.lineTo(p.x * s, p.y * s);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = track.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car.isPlayer ? COLORS.neonGold : car.color;
      ctx.beginPath();
      ctx.arc(car.x * s, car.y * s, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHud(state, screen) {
    const player = state.cars.find((c) => c.isPlayer);
    if (!player) return;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    // Top-left: race timer + best lap.
    ctx.fillStyle = 'rgba(11, 14, 30, 0.72)';
    roundRect(ctx, 18, 18, 210, 64, 10);
    ctx.fill();
    ctx.fillStyle = COLORS.white;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(fmtTime(state.time), 32, 48);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`BEST ${fmtTime(state.bestLap)}`, 32, 70);
    // Top-centre: lap + position.
    ctx.fillStyle = 'rgba(11, 14, 30, 0.72)';
    roundRect(ctx, VIEW.width / 2 - 130, 18, 260, 64, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.neonGold;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, VIEW.width / 2, 48);
    ctx.fillStyle = COLORS.white;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`P${state.playerRank} / ${state.cars.length}`, VIEW.width / 2, 72);
    // Minimap top-right.
    drawMinimap(state);
    // Bottom-right: big speed readout + boost meter.
    ctx.fillStyle = 'rgba(11, 14, 30, 0.72)';
    roundRect(ctx, VIEW.width - 268, VIEW.height - 118, 250, 100, 10);
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.white;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(fmtSpeed(player.speed), VIEW.width - 78, VIEW.height - 52);
    ctx.fillStyle = COLORS.dim;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('km/h', VIEW.width - 30, VIEW.height - 52);
    // Boost bar.
    ctx.fillStyle = '#232a4a';
    roundRect(ctx, VIEW.width - 248, VIEW.height - 40, 210, 12, 6);
    ctx.fill();
    const boostFrac = player.boost / 100;
    ctx.fillStyle = boostFrac >= 0.5 ? COLORS.neonMagenta : COLORS.neonCyan;
    if (boostFrac > 0) {
      roundRect(ctx, VIEW.width - 248, VIEW.height - 40, 210 * boostFrac, 12, 6);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.dim;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(player.boostTimer > 0 ? 'BOOST!' : 'BOOST  [SHIFT]', VIEW.width - 248, VIEW.height - 46);
    // Drift indicator.
    if (player.drifting && Math.abs(player.speed) > 180) {
      ctx.fillStyle = COLORS.neonCyan;
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DRIFT +BOOST', VIEW.width / 2, VIEW.height - 130);
    }
    // Centre messages (GO!, LAP 2/3, FINAL LAP!).
    if (state.messageTimer > 0 && state.message) {
      const alpha = Math.min(1, state.messageTimer);
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 64px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.neonGold;
      ctx.shadowColor = COLORS.neonGold;
      ctx.shadowBlur = 24;
      ctx.fillText(state.message, VIEW.width / 2, VIEW.height / 2 - 140);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
    // Countdown lights (3, 2, 1 — the 3.6 s countdown shows 3, never 4).
    if (state.phase === 'countdown') {
      const n = Math.min(3, Math.ceil(state.countdown));
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i += 1) {
        const lit = n <= 3 - i;
        ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255, 59, 48, 0.25)';
        ctx.beginPath();
        ctx.arc(VIEW.width / 2 - 70 + i * 70, VIEW.height / 2 - 60, 26, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = COLORS.white;
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW.width / 2, VIEW.height / 2 + 20);
    }
    ctx.restore();
  }

  function drawTitle(selection) {
    ctx.fillStyle = COLORS.grass;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Big neon title.
    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = COLORS.neonMagenta;
    ctx.shadowBlur = 30;
    ctx.fillStyle = COLORS.neonMagenta;
    ctx.font = 'bold 92px system-ui, sans-serif';
    ctx.fillText('NEON DRIFT', VIEW.width / 2, 150);
    ctx.shadowColor = COLORS.neonCyan;
    ctx.fillStyle = COLORS.neonCyan;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('MIDNIGHT GRAND PRIX', VIEW.width / 2, 205);
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.dim;
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('3 laps · 6 cars · drift to boost · beat the field', VIEW.width / 2, 245);
    // Track cards.
    const trackY = 300;
    selection.tracks.forEach((track, i) => {
      const x = 190 + i * 320;
      const selected = selection.track === i;
      ctx.fillStyle = selected ? 'rgba(255, 46, 136, 0.18)' : 'rgba(35, 42, 74, 0.6)';
      roundRect(ctx, x, trackY, 280, 130, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? track.accent : 'rgba(139, 147, 184, 0.5)';
      ctx.lineWidth = selected ? 3 : 1;
      ctx.stroke();
      // Mini track shape.
      ctx.strokeStyle = track.accent;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const s = 0.038;
      track.centre.forEach((p, j) => {
        const px = x + 40 + p.x * s;
        const py = trackY + 6 + p.y * s;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = COLORS.white;
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText(track.name, x + 140, trackY + 108);
      ctx.fillStyle = COLORS.dim;
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(track.tagline, x + 140, trackY + 124);
    });
    // Car cards.
    const carY = 470;
    selection.cars.forEach((car, i) => {
      const x = 330 + i * 220;
      const selected = selection.car === i;
      ctx.fillStyle = selected ? 'rgba(34, 211, 238, 0.15)' : 'rgba(35, 42, 74, 0.6)';
      roundRect(ctx, x, carY, 190, 110, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? COLORS.neonCyan : 'rgba(139, 147, 184, 0.5)';
      ctx.lineWidth = selected ? 3 : 1;
      ctx.stroke();
      // Car silhouette.
      ctx.save();
      ctx.translate(x + 95, carY + 42);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.moveTo(52, 0);
      ctx.lineTo(28, -14);
      ctx.lineTo(-30, -12);
      ctx.lineTo(-48, 0);
      ctx.lineTo(-30, 12);
      ctx.lineTo(28, 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = COLORS.white;
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText(car.name, x + 95, carY + 82);
      ctx.fillStyle = COLORS.dim;
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(car.desc, x + 95, carY + 100);
    });
    // Difficulty + start hint.
    ctx.fillStyle = COLORS.white;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`DIFFICULTY: ${selection.difficulty.label}  (1/2/3 to change)`, VIEW.width / 2, 640);
    ctx.fillStyle = COLORS.neonGold;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO RACE', VIEW.width / 2, 690);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD drive · Space drift · Shift boost · P pause · M mute', VIEW.width / 2, 724);
    ctx.restore();
  }

  function drawResults(state) {
    ctx.fillStyle = 'rgba(11, 14, 30, 0.88)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    ctx.textAlign = 'center';
    const playerResult = state.results.find((r) => r.name === 'YOU');
    ctx.fillStyle = COLORS.neonGold;
    ctx.shadowColor = COLORS.neonGold;
    ctx.shadowBlur = 20;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(playerResult && playerResult.position === 1 ? 'VICTORY!' : `P${playerResult ? playerResult.position : '-'} — RACE OVER`, VIEW.width / 2, 120);
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.dim;
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(`${state.track.name} · ${state.difficulty.label} · ${LAPS} laps`, VIEW.width / 2, 155);
    // Standings table.
    const x0 = VIEW.width / 2 - 330;
    let y = 210;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('POS', x0, y);
    ctx.fillText('DRIVER', x0 + 80, y);
    ctx.fillText('CAR', x0 + 260, y);
    ctx.fillText('BEST LAP', x0 + 380, y);
    ctx.fillText('TOTAL', x0 + 520, y);
    y += 12;
    ctx.strokeStyle = 'rgba(139, 147, 184, 0.4)';
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + 660, y);
    ctx.stroke();
    y += 36;
    for (const r of state.results) {
      const isPlayer = r.name === 'YOU';
      ctx.fillStyle = isPlayer ? COLORS.neonGold : COLORS.white;
      ctx.font = `${isPlayer ? 'bold' : ''} 20px system-ui, sans-serif`;
      ctx.fillText(`P${r.position}`, x0, y);
      ctx.fillStyle = r.color;
      ctx.fillRect(x0 + 62, y - 14, 12, 12);
      ctx.fillStyle = isPlayer ? COLORS.neonGold : COLORS.white;
      ctx.fillText(r.name, x0 + 84, y);
      ctx.fillText(r.car, x0 + 260, y);
      ctx.fillText(fmtTime(r.best), x0 + 380, y);
      ctx.fillText(r.finished ? fmtTime(r.total) : `LAP ${Math.min(r.lap, LAPS)}/3`, x0 + 520, y);
      y += 34;
    }
    // Lap times of the player.
    y += 20;
    ctx.fillStyle = COLORS.dim;
    ctx.font = '17px system-ui, sans-serif';
    const laps = playerResult ? playerResult.lapTimes : [];
    ctx.fillText(
      `YOUR LAPS: ${laps.map((t, i) => `Lap ${i + 1} ${fmtTime(t)}`).join('  ·  ') || '—'}`,
      VIEW.width / 2, y,
    );
    ctx.fillStyle = COLORS.neonGold;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER TO RACE AGAIN', VIEW.width / 2, y + 60);
    ctx.restore();
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(11, 14, 30, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.white;
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P or Esc to resume', VIEW.width / 2, VIEW.height / 2 + 30);
    ctx.restore();
  }

  return {
    draw(state, screen, selection) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (screen === SCREEN_TITLE) {
        drawTitle(selection);
        return;
      }
      const player = state.cars.find((c) => c.isPlayer);
      if (player) {
        const lookX = Math.cos(player.angle) * 90;
        const lookY = Math.sin(player.angle) * 90;
        const targetX = player.x + lookX;
        const targetY = player.y + lookY;
        // Snap when far (first paint of a staged screenshot) so the car is centred.
        if (Math.hypot(targetX - camX, targetY - camY) > 800) {
          camX = targetX;
          camY = targetY;
        } else {
          camX += (targetX - camX) * 0.12;
          camY += (targetY - camY) * 0.12;
        }
      }
      drawBackground(state.track, player);
      drawTrack(state);
      drawSkidMarks(state);
      drawParticles(state);
      ctx.save();
      ctx.translate(VIEW.width / 2 - camX, VIEW.height / 2 - camY);
      for (const car of state.cars) drawCar(car);
      ctx.restore();
      drawSpeedLines(player);
      if (screen === SCREEN_RESULTS) {
        drawResults(state);
        return;
      }
      drawHud(state, screen);
      if (screen === SCREEN_PAUSED) drawPaused();
    },
  };
}
