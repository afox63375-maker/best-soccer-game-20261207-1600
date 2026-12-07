// Kampung Kickoff — dunia permainan: pemain, bola, gol, stamina, jam.
// Satu langkah (stepMatch) memajukan semuanya dengan dt tetap 1/60 detik.
// Perintah gerak datang dari luar (input pemain + AI) sebagai daftar order
// sejajar dengan state.players; dunia hanya mengeksekusi fisika dan aturan.

import {
  BALL,
  EVENT_FULLTIME,
  EVENT_GOAL,
  EVENT_KICK,
  EVENT_NONE,
  EVENT_PASS,
  EVENT_POST,
  EVENT_SAVE,
  EVENT_SHOT,
  EVENT_WHISTLE,
  GOAL_BANNER_SECONDS,
  MATCH_SECONDS,
  PITCH,
  PLAYER,
  SQUADS,
  STEP,
  TEAMS,
} from './config.js';

const CENTRE_Y = PITCH.h / 2;
const TRAIL_MAX = 16;

/** Angka acak kecil bersarang (mulberry32) dari satu seed. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePlayer(team, spec, flip) {
  const fx = flip ? 1 - spec.fx : spec.fx;
  return {
    team,
    role: spec.role,
    number: spec.number,
    name: spec.name,
    homeX: fx * PITCH.w,
    homeY: spec.fy * PITCH.h,
    x: fx * PITCH.w,
    y: spec.fy * PITCH.h,
    vx: 0,
    vy: 0,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    kickCd: 0,
    dive: 0, // kiper sedang melompat menyelamatkan
  };
}

function makeCrowd(rng) {
  const dots = [];
  const colors = ['#ffd166', '#ef476f', '#06d6a0', '#f8f9fa', '#ff9f1c', '#8ecae6'];
  for (let side = 0; side < 2; side += 1) {
    const top = side === 0;
    for (let i = 0; i < 150; i += 1) {
      dots.push({
        x: 30 + rng() * (PITCH.w + 40),
        y: top ? 34 + rng() * 66 : PITCH.y + PITCH.h + 14 + rng() * 62,
        phase: rng() * Math.PI * 2,
        color: colors[Math.floor(rng() * colors.length)],
        size: 2.5 + rng() * 2.5,
      });
    }
  }
  return dots;
}

export function createMatch(seed) {
  const rng = makeRng(seed);
  const players = [];
  for (const spec of SQUADS.elang) players.push(makePlayer('elang', spec, false));
  for (const spec of SQUADS.komodo) players.push(makePlayer('komodo', spec, true));
  const state = {
    rng,
    elapsed: 0,
    score: { elang: 0, komodo: 0 },
    phase: 'play', // play | goal | over
    goalTimer: 0,
    goalTeam: null,
    ball: {
      x: PITCH.w / 2,
      y: CENTRE_Y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      owner: null,
      trail: [],
      lastTouch: 'elang',
    },
    players,
    crowd: makeCrowd(rng),
    confetti: [],
    excitement: 0,
    time: 0, // waktu animasi (detik sejak pertandingan dibuat)
  };
  resetKickoff(state, 'komodo');
  return state;
}

/** Susun ulang formasi kickoff; tim yang kebobolan memegang bola di tengah. */
export function resetKickoff(state, kickingTeam) {
  for (const p of state.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.dive = 0;
  }
  // Dua gelandang tengah berdiri di lingkaran tengah; penendang di titik tengah.
  const kickers = state.players.filter((p) => p.team === kickingTeam && (p.role === 'MF' || p.role === 'FW'));
  const kicker = kickers[0];
  if (kicker) {
    kicker.x = PITCH.w / 2 - 14;
    kicker.y = CENTRE_Y;
  }
  const other = state.players.find((p) => p.team === kickingTeam && p !== kicker && p.role !== 'GK');
  if (other) {
    other.x = PITCH.w / 2 + 14;
    other.y = CENTRE_Y + 10;
  }
  state.ball.x = PITCH.w / 2;
  state.ball.y = CENTRE_Y;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.owner = kicker ?? null;
  state.ball.trail = [];
  state.ball.lastTouch = kickingTeam;
}

/** Pemain lapangan terdekat dari bola di satu tim (bukan kiper). */
export function nearestOutfield(state, team) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function goalkeeper(state, team) {
  return state.players.find((p) => p.team === team && p.role === 'GK');
}

/** Jam tayang: 90:00 menghitung mundur; 180 detik nyata = 90 menit (5400 detik). */
export function clockText(state) {
  const gameSeconds = Math.max(0, (MATCH_SECONDS - state.elapsed) * 30);
  const m = Math.floor(gameSeconds / 60);
  const s = Math.floor(gameSeconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function spawnConfetti(state, x, y) {
  const colors = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f8f9fa'];
  for (let i = 0; i < 90; i += 1) {
    state.confetti.push({
      x,
      y,
      vx: (state.rng() - 0.5) * 420,
      vy: -80 - state.rng() * 320,
      color: colors[Math.floor(state.rng() * colors.length)],
      life: 1.6 + state.rng() * 1.2,
      size: 3 + state.rng() * 4,
      spin: state.rng() * Math.PI * 2,
    });
  }
}

function doGoal(state, team) {
  state.score[team] += 1;
  state.phase = 'goal';
  state.goalTimer = GOAL_BANNER_SECONDS;
  state.goalTeam = team;
  state.excitement = 1;
  const gx = team === 'elang' ? PITCH.w : 0;
  spawnConfetti(state, gx, CENTRE_Y);
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.owner = null;
}

/** Bola keluar lapangan: lemparan ke dalam untuk tim yang tidak terakhir menyentuh. */
function restartOut(state) {
  const b = state.ball;
  const team = b.lastTouch === 'elang' ? 'komodo' : 'elang';
  b.x = Math.min(PITCH.w - 30, Math.max(30, b.x));
  b.y = Math.min(PITCH.h - 30, Math.max(30, b.y));
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.trail = [];
  const taker = nearestOutfield(state, team);
  b.owner = taker;
  if (taker) {
    taker.x = b.x;
    taker.y = b.y;
  }
}

function passBall(state, from, tx, ty) {
  const b = state.ball;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  b.vx = (dx / d) * BALL.passSpeed;
  b.vy = (dy / d) * BALL.passSpeed;
  b.vz = 0;
  b.owner = null;
  b.lastTouch = from.team;
  from.kickCd = PLAYER.kickCooldown;
  return EVENT_PASS;
}

function shootBall(state, from, power) {
  const b = state.ball;
  const dir = TEAMS[from.team].attackX;
  const gx = dir > 0 ? PITCH.w : 0;
  // Bidik ke dalam gawang dengan sebaran: makin jauh makin mungkin meleset
  // ke tiang atau ke luar — tembakan tengah lebih mudah diselamatkan kiper.
  const aimY = CENTRE_Y + (state.rng() - 0.5) * (PITCH.goalHalf * 2.2);
  const dx = gx - b.x;
  const dy = aimY - b.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = BALL.shotSpeed * (0.55 + 0.45 * power);
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.vz = 90 + 260 * power;
  b.owner = null;
  b.lastTouch = from.team;
  from.kickCd = PLAYER.kickCooldown;
  return EVENT_SHOT;
}

function movePlayer(state, p, order, dt) {
  const wantSprint = order.sprint && p.stamina > PLAYER.minSprint;
  p.sprinting = wantSprint && (order.mx !== 0 || order.my !== 0);
  const speed = p.sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  const tx = order.mx * speed;
  const ty = order.my * speed;
  p.vx += (tx - p.vx) * Math.min(1, (PLAYER.accel / speed) * dt);
  p.vy += (ty - p.vy) * Math.min(1, (PLAYER.accel / speed) * dt);
  p.x = Math.min(PITCH.w - 6, Math.max(6, p.x + p.vx * dt));
  p.y = Math.min(PITCH.h - 6, Math.max(6, p.y + p.vy * dt));
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  else {
    const regen = Math.hypot(p.vx, p.vy) < 20 ? PLAYER.staminaIdleRegen : PLAYER.staminaRegen;
    p.stamina = Math.min(PLAYER.staminaMax, p.stamina + regen * dt);
  }
  if (p.kickCd > 0) p.kickCd -= dt;
  if (p.dive > 0) p.dive -= dt;
}

function stepBall(state, dt) {
  const b = state.ball;
  if (b.owner) {
    // Bola menempel di kaki pembawa, sedikit di depan arah larinya.
    const o = b.owner;
    const facing = Math.hypot(o.vx, o.vy) > 12 ? Math.atan2(o.vy, o.vx) : 0;
    b.x = o.x + Math.cos(facing) * 16;
    b.y = o.y + Math.sin(facing) * 16;
    b.z = 0;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    return EVENT_NONE;
  }
  const inAir = b.z > 0 || b.vz !== 0;
  const drag = inAir ? BALL.airDrag : BALL.friction;
  const f = Math.pow(drag, dt * 60);
  b.vx *= f;
  b.vy *= f;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (inAir) {
    b.vz -= BALL.gravity * dt;
    b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = Math.abs(b.vz) > 90 ? -b.vz * 0.45 : 0;
      b.vx *= 0.85;
      b.vy *= 0.85;
    }
  }
  // Jejak: hanya saat bola meluncur kencang tanpa pemilik.
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 200) {
    b.trail.push({ x: b.x, y: b.y, life: 0.5 });
    if (b.trail.length > TRAIL_MAX) b.trail.shift();
  }
  for (const t of b.trail) t.life -= dt;
  b.trail = b.trail.filter((t) => t.life > 0);

  let events = EVENT_NONE;
  // Pantul tiang gawang (dua ujung tiap gawang).
  for (const gx of [0, PITCH.w]) {
    for (const gy of [CENTRE_Y - PITCH.goalHalf, CENTRE_Y + PITCH.goalHalf]) {
      const dx = b.x - gx;
      const dy = b.y - gy;
      const d = Math.hypot(dx, dy);
      if (d < BALL.radius + 4 && b.z < 60 && d > 0.01) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = b.vx * nx + b.vy * ny;
        if (dot < 0) {
          b.vx -= 2 * dot * nx * BALL.postBounce;
          b.vy -= 2 * dot * ny * BALL.postBounce;
          b.x = gx + nx * (BALL.radius + 4);
          b.y = gy + ny * (BALL.radius + 4);
          events |= EVENT_POST;
        }
      }
    }
  }
  // Gol: melewati garis gawang di dalam mulut gawang dan di bawah mistar.
  if (b.z < 60 && Math.abs(b.y - CENTRE_Y) < PITCH.goalHalf) {
    if (b.x < -BALL.radius) {
      doGoal(state, 'komodo'); // Komodo menyerang ke kiri
      return events | EVENT_GOAL;
    }
    if (b.x > PITCH.w + BALL.radius) {
      doGoal(state, 'elang');
      return events | EVENT_GOAL;
    }
  }
  // Keluar lapangan: lemparan ke dalam / tendangan gawang sederhana.
  if (b.x < -30 || b.x > PITCH.w + 30 || b.y < -30 || b.y > PITCH.h + 30) {
    restartOut(state);
  }
  return events;
}

function tryPickup(state) {
  const b = state.ball;
  if (b.owner || b.z > 14) return EVENT_NONE;
  const speed = Math.hypot(b.vx, b.vy);
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (!best) return EVENT_NONE;
  // Kiper menyelamatkan bola keras yang mengarah ke gawangnya: menepisnya
  // ke samping dengan sedikit lambungan. Ini dicek dulu, sebelum batas
  // kecepatan tangkap, supaya tembakan kencang pun bisa diselamatkan.
  if (best.role === 'GK' && bestD < 19 && b.z < 50) {
    const gx = TEAMS[best.team].attackX > 0 ? 0 : PITCH.w;
    const towardGoal = (gx === 0 && b.vx < 0) || (gx === PITCH.w && b.vx > 0);
    if (speed > 380 && towardGoal) {
      b.vx = -b.vx * 0.3;
      b.vy = (state.rng() - 0.5) * 260;
      b.vz = 130;
      b.trail = [];
      best.dive = 0.5;
      return EVENT_SAVE;
    }
  }
  if (speed > 520) return EVENT_NONE; // terlalu kencang untuk dikuasai langsung
  if (bestD < BALL.trapRadius) {
    b.owner = best;
    b.lastTouch = best.team;
    b.trail = [];
    return EVENT_NONE;
  }
  return EVENT_NONE;
}

/**
 * Majukan pertandingan satu langkah. `orders` sejajar state.players:
 * { mx, my, sprint, pass, shoot, shootPower, passX, passY }.
 * Mengembalikan bitmask peristiwa (EVENT_*).
 */
export function stepMatch(state, dt, orders) {
  let events = EVENT_NONE;
  state.time += dt;
  state.excitement = Math.max(0, state.excitement - dt * 0.25);

  if (state.phase === 'goal') {
    state.goalTimer -= dt;
    for (const p of state.players) {
      p.x = Math.min(PITCH.w - 6, Math.max(6, p.x));
      p.y = Math.min(PITCH.h - 6, Math.max(6, p.y));
    }
    if (state.goalTimer <= 0) {
      state.phase = 'play';
      resetKickoff(state, state.goalTeam === 'elang' ? 'komodo' : 'elang');
      events |= EVENT_KICK;
    }
  } else if (state.phase === 'play') {
    state.elapsed += dt;
    if (state.elapsed >= MATCH_SECONDS) {
      state.phase = 'over';
      state.elapsed = MATCH_SECONDS;
      return events | EVENT_FULLTIME;
    }
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      const order = orders[i] ?? { mx: 0, my: 0, sprint: false };
      movePlayer(state, p, order, dt);
      // Oper / tembak hanya dari pembawa bola.
      if (state.ball.owner === p && p.kickCd <= 0) {
        if (order.pass) events |= passBall(state, p, order.passX ?? p.x, order.passY ?? p.y);
        else if (order.shoot) events |= shootBall(state, p, order.shootPower ?? 0.7);
      }
    }
    events |= stepBall(state, dt);
    events |= tryPickup(state);
  }

  // Confetti selalu jatuh, apa pun fasenya.
  for (const c of state.confetti) {
    c.vy += 500 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.life -= dt;
    c.spin += dt * 6;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0 && c.y < PITCH.y + PITCH.h + 130);
  return events;
}

// Re-ekspor konstanta langkah dan peristiwa agar main.js cukup mengimpor dari sini.
export {
  EVENT_FULLTIME,
  EVENT_GOAL,
  EVENT_KICK,
  EVENT_NONE,
  EVENT_PASS,
  EVENT_POST,
  EVENT_SAVE,
  EVENT_SHOT,
  EVENT_WHISTLE,
  STEP,
};
