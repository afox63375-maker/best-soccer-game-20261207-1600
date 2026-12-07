// Kampung Kickoff — scene deterministik di balik ?shot=start|play|goal|end.
// Setiap scene memainkan aturan sungguhan maju dari kickoff dengan seed tetap
// (autopilot memainkan kedua tim), jadi bingkainya adalah tampilan permainan
// yang nyata, dan seed yang sama selalu memberi bingkai yang sama.

import { EVENT_FULLTIME, EVENT_GOAL, PITCH, STEP } from './config.js';
import { autopilotOrders } from './ai.js';
import { clockText, resetKickoff, stepMatch } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './config.js';

const CENTRE_Y = PITCH.h / 2;

/** Majukan dunia `steps` langkah dengan autopilot kedua tim. */
function simulate(state, steps) {
  let events = 0;
  for (let i = 0; i < steps; i += 1) {
    events |= stepMatch(state, STEP, autopilotOrders(state));
    if (events & EVENT_FULLTIME) break;
  }
  return events;
}

/**
 * Gol yang dipaksakan lewat fisika sungguhan: tunggu sampai fase kembali
 * `play` (selebrasi gol sebelumnya selesai), letakkan bola persis di depan
 * garis gawang — sudah melewati kiper — dengan tembakan melambung, lalu
 * majukan dunia sampai peristiwa gol benar-benar terjadi.
 */
function forceGoal(state, team) {
  for (let i = 0; i < 200 && state.phase !== 'play'; i += 1) {
    stepMatch(state, STEP, autopilotOrders(state));
  }
  const b = state.ball;
  b.owner = null;
  b.z = 0;
  b.trail = [];
  if (team === 'elang') {
    // Elang menyerang ke kanan: bola dari kiri gawang kanan menuju sudut.
    b.x = PITCH.w - 8;
    b.y = CENTRE_Y + 36;
    b.vx = 520;
    b.vy = 0;
    b.vz = 650;
    b.lastTouch = 'elang';
  } else {
    b.x = 8;
    b.y = CENTRE_Y + 36;
    b.vx = -520;
    b.vy = 0;
    b.vz = 650;
    b.lastTouch = 'komodo';
  }
  for (let i = 0; i < 90; i += 1) {
    const events = stepMatch(state, STEP, autopilotOrders(state));
    if (events & EVENT_GOAL) return true;
  }
  return false;
}

/** Biarkan selebrasi gol berjalan sebentar agar banner dan confetti tampil. */
function celebrate(state, seconds) {
  simulate(state, Math.round(seconds / STEP));
}

/**
 * Operan yang dipaksakan di tengah lapangan: pastikan ada pembawa bola Elang
 * di sepertiga tengah (bila bola lepas atau di tangan kiper, serahkan ke
 * gelandang terdekat dan bawa ke tengah), lalu oper ke rekan paling terbuka
 * ke depan dan majukan dunia selagi bola meluncur — jejaknya yang tampil.
 */
function forcePass(state) {
  let carrier = state.ball.owner;
  if (!carrier || carrier.team !== 'elang' || carrier.role === 'GK') {
    carrier = state.players
      .filter((p) => p.team === 'elang' && p.role !== 'GK')
      .sort((a, b) => Math.hypot(a.x - state.ball.x, a.y - state.ball.y) - Math.hypot(b.x - state.ball.x, b.y - state.ball.y))[0];
  }
  if (!carrier) return false;
  // Bawa pembawa bola ke tengah lapangan bila ia terlalu ke pinggir.
  if (carrier.x < 300 || carrier.x > 780) {
    carrier.x = 560;
    carrier.y = 235;
    carrier.vx = 0;
    carrier.vy = 0;
  }
  state.ball.owner = carrier;
  state.ball.x = carrier.x + 16;
  state.ball.y = carrier.y;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.trail = [];
  const orders = autopilotOrders(state);
  const index = state.players.indexOf(carrier);
  // Cari rekan: yang paling terbuka, dengan nilai tambah bila ia di depan
  // (operan maju ke tengah lapangan, bukan operan mundur ke bek) dan bila
  // jalur operannya bersih dari lawan — operan yang dicegat di tengah jalan
  // tidak terlihat sebagai operan di screenshot. Jalur yang lewat <25px dari
  // lawan ditolak (kecuali bila semua jalur tertutup).
  let best = null;
  let bestScore = -Infinity;
  let fallback = null;
  let fallbackScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== carrier.team || mate === carrier || mate.role === 'GK') continue;
    let foe = Infinity;
    for (const f of state.players) {
      if (f.team === carrier.team) continue;
      foe = Math.min(foe, Math.hypot(f.x - mate.x, f.y - mate.y));
    }
    const forward = (mate.x - carrier.x) * (carrier.team === 'elang' ? 1 : -1);
    // Jarak lawan terdekat ke ruas garis pembawa -> rekan.
    let lane = Infinity;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const len2 = dx * dx + dy * dy || 1;
    for (const f of state.players) {
      if (f.team === carrier.team) continue;
      const t = Math.min(1, Math.max(0, ((f.x - carrier.x) * dx + (f.y - carrier.y) * dy) / len2));
      const cx = carrier.x + t * dx;
      const cy = carrier.y + t * dy;
      lane = Math.min(lane, Math.hypot(f.x - cx, f.y - cy));
    }
    const score = foe + forward * 0.5;
    if (score > fallbackScore) {
      fallbackScore = score;
      fallback = mate;
    }
    if (lane < 25) continue;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) best = fallback;
  if (!best) return false;
  orders[index] = {
    mx: 0,
    my: 0,
    sprint: false,
    pass: true,
    shoot: false,
    shootPower: 0,
    passX: best.x + best.vx * 0.3,
    passY: best.y + best.vy * 0.3,
  };
  // Majukan dunia selagi bola meluncur; order operan dipertahankan tiap langkah
  // sampai operan benar-benar lepas (kickCd bisa menunda langkah pertama),
  // lalu biarkan bola meluncur beberapa langkah agar jejaknya terbentuk.
  for (let i = 0; i < 30; i += 1) {
    const stepOrders = autopilotOrders(state);
    stepOrders[index] = orders[index];
    stepMatch(state, STEP, stepOrders);
    if (state.ball.owner !== carrier) break;
  }
  for (let i = 0; i < 12; i += 1) {
    stepMatch(state, STEP, autopilotOrders(state));
  }
  return true;
}

/**
 * Susun scene bernama dan kembalikan layar yang harus digambar.
 * start: kickoff (0-0, jam 90:00). play: operan tengah lapangan.
 * goal: momen gol Elang (1-0, banner GOOOL). end: full-time 2-1.
 */
export function stageShot(name, state) {
  if (name === 'play') {
    resetKickoff(state, 'elang');
    simulate(state, 3.5 * 60); // bola masih di sekitar tengah lapangan
    // Scene ini adalah operan tengah lapangan: pastikan tidak ada banner gol
    // yang menutupinya dan papan skor kembali 0-0 sebelum operan dipaksa.
    for (let i = 0; i < 200 && state.phase !== 'play'; i += 1) {
      stepMatch(state, STEP, autopilotOrders(state));
    }
    state.score.elang = 0;
    state.score.komodo = 0;
    if (!forcePass(state)) simulate(state, 2 * 60);
    return { screen: SCREEN_PLAY, clock: clockText(state) };
  }
  if (name === 'goal') {
    resetKickoff(state, 'elang');
    state.elapsed = 108; // menit ke-54: jam menunjukkan 36:00 tersisa
    simulate(state, 3 * 60);
    state.score.elang = 0;
    state.score.komodo = 0;
    forceGoal(state, 'elang');
    celebrate(state, 0.45);
    return { screen: SCREEN_PLAY, clock: clockText(state) };
  }
  if (name === 'end') {
    resetKickoff(state, 'elang');
    simulate(state, 4 * 60);
    state.score.elang = 0;
    state.score.komodo = 0;
    forceGoal(state, 'elang');
    celebrate(state, 3.0);
    forceGoal(state, 'komodo');
    celebrate(state, 3.0);
    forceGoal(state, 'elang');
    celebrate(state, 3.0);
    // Maju ke peluit akhir.
    state.elapsed = 179.5;
    simulate(state, 2 * 60);
    return { screen: SCREEN_OVER, clock: clockText(state) };
  }
  // start (dan nama lain): kickoff apa adanya, tanpa dimainkan.
  resetKickoff(state, 'elang');
  return { screen: SCREEN_PLAY, clock: clockText(state) };
}
