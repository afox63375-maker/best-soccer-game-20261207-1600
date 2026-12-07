// Kampung Kickoff — kecerdasan buatan: pressing, jaga posisi, kiper,
// dan autopilot yang memainkan kedua tim untuk scene screenshot.
// Semua keputusan memakai keadaan dunia saja; tidak ada yang diacak di sini
// kecuali lewat rng dunia saat menembak.

import { BALL, PITCH, TEAMS } from './config.js';
import { goalkeeper, nearestOutfield } from './world.js';

const CENTRE_Y = PITCH.h / 2;

/** Pemain lapangan Elang yang dikendalikan manusia: pemilik bola, atau yang terdekat. */
export function pickControlled(state) {
  if (state.ball.owner && state.ball.owner.team === 'elang' && state.ball.owner.role !== 'GK') {
    return state.ball.owner;
  }
  return nearestOutfield(state, 'elang');
}

function goalX(team) {
  return TEAMS[team].attackX > 0 ? PITCH.w : 0;
}

function ownGoalX(team) {
  return TEAMS[team].attackX > 0 ? 0 : PITCH.w;
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/** Arah ternormalisasi dari pemain ke titik (tx, ty). */
function toward(p, tx, ty) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy) || 1;
  return { mx: dx / d, my: dy / d, dist: d };
}

function idleOrder() {
  return { mx: 0, my: 0, sprint: false, pass: false, shoot: false, shootPower: 0 };
}

/** Rekan setim yang paling terbuka untuk menerima operan. */
function openTeammate(state, carrier) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== carrier.team || mate === carrier || mate.role === 'GK') continue;
    let nearestFoe = Infinity;
    for (const foe of state.players) {
      if (foe.team === carrier.team) continue;
      nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - mate.x, foe.y - mate.y));
    }
    const forward = (mate.x - carrier.x) * TEAMS[carrier.team].attackX;
    const score = nearestFoe + forward * 0.4;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Jarak lawan terdekat dari seorang pemain. */
function nearestFoeDistance(state, player) {
  let d = Infinity;
  for (const foe of state.players) {
    if (foe.team === player.team) continue;
    d = Math.min(d, Math.hypot(foe.x - player.x, foe.y - player.y));
  }
  return d;
}

/** Perintah untuk pembawa bola AI: giring, oper saat ditekan, tembak saat dekat gawang. */
function carrierOrder(state, carrier) {
  const gx = goalX(carrier.team);
  const toGoal = toward(carrier, gx, CENTRE_Y);
  const foeNear = nearestFoeDistance(state, carrier);
  const mate = openTeammate(state, carrier);
  const order = idleOrder();
  order.mx = toGoal.mx;
  order.my = toGoal.my;
  order.sprint = carrier.stamina > 45 && toGoal.dist > 220 && foeNear > 70;
  // Tembak hanya dari jarak dekat dan dari sudut yang masuk akal.
  const angleOk = Math.abs(carrier.y - CENTRE_Y) < 230 || toGoal.dist < 170;
  if (toGoal.dist < 340 && angleOk) {
    order.shoot = true;
    order.shootPower = clamp(0.45 + toGoal.dist / 700, 0.45, 1);
    return order;
  }
  if (foeNear < 45 && mate) {
    // Oper hanya bila rekan benar-benar terbuka; bila tidak, coba lewati
    // lawan dengan menggiring, bukan oper mundur tanpa arah.
    let mateOpen = Infinity;
    for (const foe of state.players) {
      if (foe.team === carrier.team) continue;
      mateOpen = Math.min(mateOpen, Math.hypot(foe.x - mate.x, foe.y - mate.y));
    }
    if (mateOpen > 90) {
      order.pass = true;
      order.passX = mate.x + mate.vx * 0.25;
      order.passY = mate.y + mate.vy * 0.25;
      return order;
    }
    order.sprint = carrier.stamina > 25;
  }
  // Operan sesekali ke depan saat ada rekan jauh lebih terbuka.
  if (mate && foeNear < 90 && state.rng() < 0.01) {
    order.pass = true;
    order.passX = mate.x;
    order.passY = mate.y;
  }
  return order;
}

/** Perintah kiper: jaga garis gawang mengikuti bola, melompat saat tembakan datang. */
function keeperOrder(state, keeper) {
  const order = idleOrder();
  const gx = ownGoalX(keeper.team);
  const ball = state.ball;
  const incoming = ball.owner === null && Math.hypot(ball.vx, ball.vy) > 300;
  const threat = incoming && ((gx === 0 && ball.vx < 0) || (gx === PITCH.w && ball.vx > 0));
  if (threat && Math.abs(ball.y - CENTRE_Y) < 160) {
    // Potong lintasan bola: kejar titik bola beberapa langkah ke depan.
    const t = clamp(Math.abs((gx - ball.x) / (ball.vx || 1)), 0, 0.6);
    const ix = ball.x + ball.vx * t;
    const iy = ball.y + ball.vy * t;
    const dir = toward(keeper, ix, iy);
    order.mx = dir.mx;
    order.my = dir.my;
    order.sprint = true;
    return order;
  }
  // Posisi dasar: sedikit di depan garis, bergeser mengikuti bola.
  const homeX = gx === 0 ? 16 : PITCH.w - 16;
  const homeY = CENTRE_Y + clamp((ball.y - CENTRE_Y) * 0.45, -PITCH.goalHalf, PITCH.goalHalf);
  const dir = toward(keeper, homeX, homeY);
  if (dir.dist > 6) {
    order.mx = dir.mx;
    order.my = dir.my;
  }
  return order;
}

/**
 * Perintah untuk satu pemain yang tidak membawa bola: pressing saat lawan
 * menguasai bola, pulang ke formasi (digeser mengikuti bola) saat tidak.
 */
function supportOrder(state, p, pressing) {
  const order = idleOrder();
  const ball = state.ball;
  const carrier = ball.owner;
  const shiftX = (ball.x - PITCH.w / 2) * 0.28;
  const shiftY = (ball.y - CENTRE_Y) * 0.32;
  let tx = clamp(p.homeX + shiftX, 20, PITCH.w - 20);
  let ty = clamp(p.homeY + shiftY, 20, PITCH.h - 20);

  if (carrier && carrier.team !== p.team) {
    // Pressing: satu-dua pemain terdekat mengejar pembawa bola.
    const chasers = state.players
      .filter((q) => q.team === p.team && q.role !== 'GK')
      .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
    if (chasers[0] === p || chasers[1] === p) {
      const dir = toward(p, ball.x + ball.vx * 0.12, ball.y + ball.vy * 0.12);
      order.mx = dir.mx;
      order.my = dir.my;
      order.sprint = p.stamina > 30;
      return order;
    }
    // Sisanya menutup ruang di sisi gawang sendiri.
    tx = clamp(p.homeX + shiftX * 0.5, 20, PITCH.w - 20);
    ty = clamp(p.homeY + shiftY * 0.5, 20, PITCH.h - 20);
  } else if (!carrier) {
    // Bola lepas: yang terdekat mengejar, sisanya membuka ruang.
    const chasers = state.players
      .filter((q) => q.team === p.team && q.role !== 'GK')
      .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
    if (chasers[0] === p) {
      const dir = toward(p, ball.x, ball.y);
      order.mx = dir.mx;
      order.my = dir.my;
      order.sprint = p.stamina > 35 && dir.dist > 120;
      return order;
    }
    if (carrier === null && p.team === ball.lastTouch) {
      // Rekan setim bergerak maju menyambut bola lepas.
      tx = clamp(p.homeX + 90 * TEAMS[p.team].attackX, 20, PITCH.w - 20);
    }
  } else if (carrier.team === p.team) {
    // Rekan membawa bola: buka ruang ke depan.
    tx = clamp(p.homeX + 70 * TEAMS[p.team].attackX + shiftX * 0.5, 20, PITCH.w - 20);
    ty = clamp(p.homeY + shiftY * 0.5, 20, PITCH.h - 20);
  }

  const dir = toward(p, tx, ty);
  if (dir.dist > 10) {
    order.mx = dir.mx;
    order.my = dir.my;
    order.sprint = dir.dist > 200 && p.stamina > 50;
  }
  return order;
}

/**
 * Daftar order untuk semua pemain. `human` berisi kontrol keyboard/mouse
 * untuk pemain Elang yang dikendalikan (null = autopilot memainkan Elang juga).
 * `controlled` adalah pemain Elang yang sedang dikendalikan manusia.
 */
export function buildOrders(state, human, controlled) {
  const orders = [];
  for (const p of state.players) {
    if (p.role === 'GK') {
      orders.push(keeperOrder(state, p));
      continue;
    }
    if (p === controlled && human) {
      const order = idleOrder();
      order.mx = human.mx;
      order.my = human.my;
      order.sprint = human.sprint;
      if (state.ball.owner === p) {
        if (human.pass) {
          // Klik mouse: oper ke arah kursor. Tombol X: oper ke rekan paling terbuka.
          const mate = openTeammate(state, p);
          if (human.passByMouse && human.mouseX !== undefined) {
            order.pass = true;
            order.passX = human.mouseX - PITCH.x;
            order.passY = human.mouseY - PITCH.y;
          } else if (mate) {
            order.pass = true;
            order.passX = mate.x + mate.vx * 0.25;
            order.passY = mate.y + mate.vy * 0.25;
          }
        } else if (human.shoot) {
          order.shoot = true;
          order.shootPower = human.shootPower ?? 0.7;
        }
      }
      orders.push(order);
      continue;
    }
    if (state.ball.owner === p) {
      orders.push(carrierOrder(state, p));
      continue;
    }
    orders.push(supportOrder(state, p));
  }
  return orders;
}

/** Autopilot penuh (kedua tim AI) — dipakai scene screenshot deterministik. */
export function autopilotOrders(state) {
  return buildOrders(state, null, null);
}

// Jarak tangkap bola dipakai dunia; diekspor ulang agar shots.js cukup mengimpor di sini.
export { BALL };
