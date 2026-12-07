// Kampung Kickoff — aturan dan angka dasar permainan.
// Semua ukuran dalam piksel layar (kanvas 1280x720); lapangan memakai
// koordinatnya sendiri (0..PITCH_W, 0..PITCH_H) dan renderer yang memetakan.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// Lapangan di layar: ada tribun penonton di atas dan bawah.
export const PITCH = {
  x: 100,
  y: 118,
  w: 1080,
  h: 500,
  goalDepth: 26,
  goalHalf: 52,
  boxDepth: 96,
  boxHalf: 150,
  sixDepth: 44,
  sixHalf: 82,
  centreR: 62,
  cornerR: 14,
};

// Satu pertandingan: 180 detik nyata mewakili 90 menit di jam tayang.
export const MATCH_SECONDS = 180;
export const STEP = 1 / 60;
// Berapa lama banner GOOOL! dan selebrasi gol ditampilkan sebelum kickoff lagi.
export const GOAL_BANNER_SECONDS = 2.8;

// Tim: nama orisinal, bukan klub sungguhan.
export const TEAMS = {
  elang: {
    id: 'elang',
    name: 'ELANG FC',
    short: 'ELG',
    shirt: '#d92626',
    trim: '#ffffff',
    attackX: 1, // menyerang ke gawang kanan
  },
  komodo: {
    id: 'komodo',
    name: 'KOMODO FC',
    short: 'KMD',
    shirt: '#2563d8',
    trim: '#ffffff',
    attackX: -1, // menyerang ke gawang kiri
  },
};

// Skuad: 5 pemain lapangan + 1 kiper per tim. Nomor dan posisi awal
// (fraksi dari lebar/tinggi lapangan, dari sudut pandang tim yang menyerang kanan).
export const SQUADS = {
  elang: [
    { role: 'GK', number: 1, name: 'Bimo', fx: 0.04, fy: 0.5 },
    { role: 'DF', number: 2, name: 'Agus', fx: 0.22, fy: 0.22 },
    { role: 'DF', number: 3, name: 'Rian', fx: 0.22, fy: 0.78 },
    { role: 'MF', number: 8, name: 'Dedi', fx: 0.44, fy: 0.5 },
    { role: 'MF', number: 10, name: 'Fajar', fx: 0.58, fy: 0.28 },
    { role: 'FW', number: 9, name: 'Gilang', fx: 0.66, fy: 0.62 },
  ],
  komodo: [
    { role: 'GK', number: 1, name: 'Yoga', fx: 0.04, fy: 0.5 },
    { role: 'DF', number: 4, name: 'Made', fx: 0.22, fy: 0.22 },
    { role: 'DF', number: 5, name: 'Putu', fx: 0.22, fy: 0.78 },
    { role: 'MF', number: 6, name: 'Eko', fx: 0.44, fy: 0.5 },
    { role: 'MF', number: 7, name: 'Sinta', fx: 0.58, fy: 0.72 },
    { role: 'FW', number: 11, name: 'Laras', fx: 0.66, fy: 0.38 },
  ],
};

// Fisika bola dan pemain.
export const BALL = {
  radius: 7,
  friction: 0.985, // pengali kecepatan tiap langkah saat menggelinding
  airDrag: 0.995, // pengali saat melambung
  gravity: 1500, // px/detik^2 untuk ketinggian z
  maxRoll: 640,
  passSpeed: 430,
  shotSpeed: 780,
  postBounce: 0.62,
  trapRadius: 16, // jarak pemain bisa menguasai bola lepas
  controlRadius: 22,
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 165,
  sprintSpeed: 235,
  accel: 1500,
  kickCooldown: 0.35,
  staminaMax: 100,
  sprintDrain: 24, // per detik
  staminaRegen: 11, // per detik saat tidak sprint
  staminaIdleRegen: 16,
  minSprint: 12, // di bawah ini sprint tidak bisa dinyalakan
};

// Peristiwa yang dikembalikan stepMatch (bitmask).
export const EVENT_NONE = 0;
export const EVENT_KICK = 1;
export const EVENT_PASS = 2;
export const EVENT_SHOT = 4;
export const EVENT_GOAL = 8;
export const EVENT_SAVE = 16;
export const EVENT_POST = 32;
export const EVENT_FULLTIME = 64;
export const EVENT_WHISTLE = 128;

// Layar permainan.
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export const BEST_KEY = 'kampung-kickoff-best';
