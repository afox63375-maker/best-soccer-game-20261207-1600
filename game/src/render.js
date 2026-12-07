// Kampung Kickoff — renderer kanvas 2D: lapangan, pemain, bola, HUD,
// penonton, confetti, dan layar judul / jeda / full-time.
// Semua gambar digambar dari primitif kanvas; tidak ada aset luar.

import { BALL, CANVAS_H, CANVAS_W, PITCH, PLAYER, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, TEAMS } from './config.js';
import { clockText } from './world.js';

const CENTRE_Y = PITCH.h / 2;

// Tombol "Main lagi" di layar full-time (koordinat layar, dipakai main.js).
export const REPLAY_BUTTON = { x: CANVAS_W / 2 - 130, y: 470, w: 260, h: 56 };

function px(x) {
  return PITCH.x + x;
}
function py(y) {
  return PITCH.y + y;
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

function drawCrowd(ctx, state) {
  for (const dot of state.crowd) {
    const jump = state.excitement > 0.05
      ? -Math.abs(Math.sin(state.time * 9 + dot.phase)) * 16 * state.excitement
      : Math.sin(state.time * 1.5 + dot.phase) * 1.2;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y + jump, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  // Rumput belang (strip mowing) vertikal.
  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8a3d';
    ctx.fillRect(px((PITCH.w / stripes) * i), py(0), PITCH.w / stripes + 1, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.fillStyle = '#2f9e44';
  // Batas lapangan.
  ctx.strokeRect(px(0), py(0), PITCH.w, PITCH.h);
  // Garis tengah + lingkaran tengah + titik tengah.
  ctx.beginPath();
  ctx.moveTo(px(PITCH.w / 2), py(0));
  ctx.lineTo(px(PITCH.w / 2), py(PITCH.h));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px(PITCH.w / 2), py(CENTRE_Y), PITCH.centreR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px(PITCH.w / 2), py(CENTRE_Y), 4, 0, Math.PI * 2);
  ctx.fill();
  // Kotak penalti, kotak 6 yard, dan busur penalti di kedua sisi.
  for (const side of [0, 1]) {
    const left = side === 0;
    const boxX = left ? 0 : PITCH.w - PITCH.boxDepth;
    const sixX = left ? 0 : PITCH.w - PITCH.sixDepth;
    ctx.strokeRect(px(boxX), py(CENTRE_Y - PITCH.boxHalf), PITCH.boxDepth, PITCH.boxHalf * 2);
    ctx.strokeRect(px(sixX), py(CENTRE_Y - PITCH.sixHalf), PITCH.sixDepth, PITCH.sixHalf * 2);
    const arcX = left ? PITCH.boxDepth : PITCH.w - PITCH.boxDepth;
    const penX = left ? PITCH.boxDepth - 26 : PITCH.w - PITCH.boxDepth + 26;
    ctx.beginPath();
    ctx.arc(px(penX), py(CENTRE_Y), 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    if (left) ctx.arc(px(arcX), py(CENTRE_Y), 52, -Math.PI / 3.2, Math.PI / 3.2);
    else ctx.arc(px(arcX), py(CENTRE_Y), 52, Math.PI - Math.PI / 3.2, Math.PI + Math.PI / 3.2);
    ctx.stroke();
    // Titik penalti.
    ctx.beginPath();
    ctx.arc(px(penX), py(CENTRE_Y), 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Busur sudut: seperempat lingkaran di dalam lapangan.
  const corners = [
    { cx: 0, cy: 0, a0: 0, a1: Math.PI / 2 },
    { cx: PITCH.w, cy: 0, a0: Math.PI / 2, a1: Math.PI },
    { cx: 0, cy: PITCH.h, a0: -Math.PI / 2, a1: 0 },
    { cx: PITCH.w, cy: PITCH.h, a0: Math.PI, a1: Math.PI * 1.5 },
  ];
  for (const c of corners) {
    ctx.beginPath();
    ctx.arc(px(c.cx), py(c.cy), PITCH.cornerR, c.a0, c.a1);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  const left = side === 0;
  const gx = left ? px(0) : px(PITCH.w);
  const gy = py(CENTRE_Y);
  const depth = PITCH.goalDepth;
  const x0 = left ? gx - depth : gx;
  // Jaring: kotak semi-transparan dengan pola silang.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x0, gy - PITCH.goalHalf, depth, PITCH.goalHalf * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = -5; i <= 5; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x0, gy + i * 10);
    ctx.lineTo(x0 + depth, gy + i * 10);
    ctx.stroke();
  }
  for (let i = 0; i <= 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x0 + (depth / 3) * i, gy - PITCH.goalHalf);
    ctx.lineTo(x0 + (depth / 3) * i, gy + PITCH.goalHalf);
    ctx.stroke();
  }
  // Tiang dan mistar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(gx, gy - PITCH.goalHalf);
  ctx.lineTo(gx, gy + PITCH.goalHalf);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(gx, gy - PITCH.goalHalf, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(gx, gy + PITCH.goalHalf, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawBall(ctx, state) {
  const b = state.ball;
  // Jejak operan/tembakan.
  for (const t of b.trail) {
    ctx.fillStyle = `rgba(255,255,255,${(t.life * 0.9).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px(t.x), py(t.y), 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bayangan di tanah (terpisah saat bola melambung).
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(px(b.x), py(b.y), BALL.radius + 2 - Math.min(3, b.z * 0.01), (BALL.radius + 2 - Math.min(3, b.z * 0.01)) * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  // Bola: putih dengan bercak hitam, digambar setinggi z di atas bayangan.
  const by = py(b.y) - b.z * 0.55;
  const scale = 1 + b.z / 900;
  ctx.fillStyle = '#f8f9fa';
  ctx.beginPath();
  ctx.arc(px(b.x), by, BALL.radius * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(px(b.x), by, 2.6 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px(b.x) - 4 * scale, by - 3 * scale, 1.6, 0, Math.PI * 2);
  ctx.arc(px(b.x) + 4 * scale, by + 2 * scale, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayers(ctx, state, controlled) {
  for (const p of state.players) {
    const team = TEAMS[p.team];
    const x = px(p.x);
    const y = py(p.y);
    // Cincin penanda pemain yang dikendalikan.
    if (p === controlled) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Bayangan.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + 4, PLAYER.radius, PLAYER.radius * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Badan + garis trim.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(x, y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Nomor punggung.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), x, y + 0.5);
    // Bar stamina di bawah pemain (selalu terlihat: mekaniknya terbaca).
    const bw = 26;
    const bx = x - bw / 2;
    const by = y + PLAYER.radius + 5;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = p.stamina > 35 ? '#51cf66' : p.stamina > 15 ? '#ffd166' : '#ff6b6b';
    ctx.fillRect(bx, by, bw * (p.stamina / 100), 4);
    if (p.role === 'GK') {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px Arial, sans-serif';
      ctx.fillText('GK', x, y - PLAYER.radius - 6);
    }
  }
}

function drawScoreboard(ctx, state) {
  const w = 460;
  const x = CANVAS_W / 2 - w / 2;
  const y = 14;
  const h = 52;
  ctx.fillStyle = 'rgba(10,14,20,0.88)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Nama tim di sisi, skor di tengah.
  ctx.fillStyle = TEAMS.elang.shirt;
  roundRect(ctx, x + 6, y + 6, 128, h - 12, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText('ELANG FC', x + 70, y + h / 2);
  ctx.fillStyle = TEAMS.komodo.shirt;
  roundRect(ctx, x + w - 134, y + 6, 128, h - 12, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText('KOMODO FC', x + w - 70, y + h / 2);
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${state.score.elang} - ${state.score.komodo}`, CANVAS_W / 2, y + h / 2 - 2);
  // Jam di bawah papan skor.
  ctx.fillStyle = 'rgba(10,14,20,0.88)';
  roundRect(ctx, CANVAS_W / 2 - 62, y + h + 4, 124, 26, 6);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText(clockText(state), CANVAS_W / 2, y + h + 18);
  // Label kecil.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('KAMPUNG KICKOFF', 24, 30);
  ctx.textAlign = 'right';
  ctx.fillText('5v5 STREET SOCCER', CANVAS_W - 24, 30);
  ctx.textAlign = 'center';
}

function drawChargeBar(ctx, level) {
  if (level <= 0.02) return;
  const w = 220;
  const x = CANVAS_W / 2 - w / 2;
  const y = CANVAS_H - 84;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 6, y - 6, w + 12, 26, 6);
  ctx.fill();
  ctx.fillStyle = level > 0.66 ? '#ff6b6b' : '#ffd166';
  ctx.fillRect(x, y, w * level, 14);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TEMBAKAN…', CANVAS_W / 2, y + 30);
}

function drawGoalBanner(ctx, state) {
  if (state.phase !== 'goal') return;
  const pop = 1 + Math.max(0, (state.goalTimer - 2.4)) * 0.25;
  const team = TEAMS[state.goalTeam];
  ctx.save();
  ctx.translate(CANVAS_W / 2, 300);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, -260, -58, 520, 116, 14);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 72px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOOOL!', 0, -6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText(`${team.name} MENCETAK GOL`, 0, 38);
  ctx.restore();
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(px(c.x), py(c.y));
    ctx.rotate(c.spin);
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('WASD / panah: gerak   ·   X: oper   ·   tahan Space: tembak   ·   Shift: sprint   ·   klik mouse: oper ke arah kursor   ·   P: jeda', CANVAS_W / 2, CANVAS_H - 12);
}

function overlay(ctx, alpha) {
  ctx.fillStyle = `rgba(8,12,18,${alpha})`;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function drawTitle(ctx, state) {
  overlay(ctx, 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.fillText('KAMPUNG KICKOFF', CANVAS_W / 2, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('ELANG FC  vs  KOMODO FC  ·  5v5 Street Soccer', CANVAS_W / 2, 258);
  ctx.font = '16px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('WASD / panah — gerak      X — oper      tahan Space — tembak      Shift — sprint', CANVAS_W / 2, 320);
  ctx.fillText('Klik mouse — oper ke arah kursor      P — jeda', CANVAS_W / 2, 348);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('TEKAN ENTER UNTUK MAIN', CANVAS_W / 2, 420);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '14px Arial, sans-serif';
  ctx.fillText('Pertandingan 90 menit · gol terbanyak menang', CANVAS_W / 2, 460);
}

function drawPaused(ctx) {
  overlay(ctx, 0.55);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px Arial, sans-serif';
  ctx.fillText('JEDA', CANVAS_W / 2, 330);
  ctx.font = '18px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Tekan P atau Enter untuk lanjut', CANVAS_W / 2, 372);
}

function drawFullTime(ctx, state) {
  overlay(ctx, 0.6);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.fillText('FULL TIME', CANVAS_W / 2, 250);
  const elang = state.score.elang;
  const komodo = state.score.komodo;
  const result = elang > komodo ? 'ELANG FC MENANG!' : komodo > elang ? 'KOMODO FC MENANG!' : 'IMBANG!';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.fillText(`${elang}  -  ${komodo}`, CANVAS_W / 2, 340);
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(result, CANVAS_W / 2, 392);
  ctx.font = '16px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Elang FC vs Komodo FC — Kampung Kickoff', CANVAS_W / 2, 428);
  // Tombol main lagi.
  const b = REPLAY_BUTTON;
  ctx.fillStyle = '#2f9e44';
  roundRect(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  roundRect(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('MAIN LAGI', CANVAS_W / 2, b.y + b.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

export function createRenderer(canvas) {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');

  return {
    draw(state, screen, opts = {}) {
      // Latar tribun gelap.
      ctx.fillStyle = '#14261a';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      drawCrowd(ctx, state);
      drawPitch(ctx);
      drawGoal(ctx, 0);
      drawGoal(ctx, 1);
      drawBall(ctx, state);
      drawPlayers(ctx, state, opts.controlled ?? null);
      drawConfetti(ctx, state);
      drawScoreboard(ctx, state);
      if (screen === SCREEN_PLAY) {
        drawChargeBar(ctx, opts.chargeLevel ?? 0);
        drawHelp(ctx);
      }
      drawGoalBanner(ctx, state);
      if (screen === SCREEN_TITLE) drawTitle(ctx, state);
      else if (screen === SCREEN_PAUSED) drawPaused(ctx);
      else if (screen === SCREEN_OVER) drawFullTime(ctx, state);
    },
  };
}
