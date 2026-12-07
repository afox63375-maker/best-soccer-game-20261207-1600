// Kampung Kickoff — boot dan loop utama: baca input tiap frame, majukan dunia
// dalam langkah tetap 1/60 detik, dan gambar. Layar: judul, main, jeda, usai.
// ?seed=N menetapkan pola acak. ?shot=start|play|goal|end (dengan &seed=N)
// menyusun scene itu, menggambarnya dua kali, lalu menandai window.__shotReady
// untuk screenshot.

import { BEST_KEY, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, STEP } from './config.js';
import { createInput } from './input.js';
import { createMatch, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_PASS, EVENT_POST, EVENT_SAVE, EVENT_SHOT, resetKickoff, stepMatch } from './world.js';
import { buildOrders, pickControlled } from './ai.js';
import { createRenderer, REPLAY_BUTTON } from './render.js';
import { ensureAudio, soundClick, soundFullTime, soundGoal, soundKick, soundPass, soundPost, soundShot, soundWhistle } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : (Math.floor(Math.random() * 4294967296) >>> 0);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createMatch(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Penyimpanan bisa mati (jendela privat): skor terbaik hanya bertahan sekali kunjungan.
  }
}

function announce(message) {
  status.textContent = message;
}

function playEvents(events) {
  if (events & EVENT_PASS) soundPass();
  if (events & EVENT_SHOT) soundShot();
  if (events & EVENT_KICK) soundKick();
  if (events & EVENT_POST) soundPost();
  if (events & EVENT_SAVE) soundKick();
  if (events & EVENT_GOAL) {
    soundGoal();
    announce(`Gol! ${state.score.elang} - ${state.score.komodo}.`);
  }
  if (events & EVENT_FULLTIME) {
    soundFullTime();
    announce(`Full time. Skor akhir ${state.score.elang} - ${state.score.komodo}.`);
  }
}

function runShot(name) {
  const scene = stageShot(name, state);
  const controlled = pickControlled(state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, { controlled, chargeLevel: 0 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let controlled = pickControlled(state);

  function startMatch() {
    state.elapsed = 0;
    state.score.elang = 0;
    state.score.komodo = 0;
    state.phase = 'play';
    state.confetti = [];
    state.excitement = 0;
    resetKickoff(state, 'elang');
    accumulator = 0;
    screen = SCREEN_PLAY;
    controlled = pickControlled(state);
    ensureAudio();
    soundClick();
    soundWhistle(1);
    announce('Pertandingan dimulai. Elang FC melawan Komodo FC.');
  }

  // Sembunyikan tab di tengah pertandingan: jeda otomatis supaya tidak kalah
  // tanpa bermain.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda otomatis: tab disembunyikan.');
    }
  });

  function finishMatch() {
    screen = SCREEN_OVER;
    const total = state.score.elang + state.score.komodo;
    if (total > best) {
      best = total;
      saveBest(best);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const control = input.read(now);
    // Tombol "Main lagi" di layar full-time (klik mouse atau Enter).
    if (screen === SCREEN_OVER) {
      if (input.consumeClick(REPLAY_BUTTON.x, REPLAY_BUTTON.y, REPLAY_BUTTON.w, REPLAY_BUTTON.h) || control.confirm) {
        startMatch();
        return;
      }
      renderer.draw(state, screen, { controlled });
      return;
    }
    if (screen === SCREEN_TITLE) {
      if (control.confirm) {
        startMatch();
        return;
      }
      renderer.draw(state, screen, { controlled });
      return;
    }
    if (control.pause) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Jeda.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        last = performance.now();
        announce('Lanjut main.');
      }
    }
    if (screen === SCREEN_PAUSED) {
      renderer.draw(state, screen, { controlled });
      return;
    }

    // Layar main: kejar ketinggalan frame dalam langkah tetap.
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    let events = 0;
    while (accumulator >= STEP) {
      // Ganti kendali ke pemain Elang terdekat bola bila penguasaan berpindah.
      const next = pickControlled(state);
      if (next !== controlled) controlled = next;
      const orders = buildOrders(state, control, controlled);
      events |= stepMatch(state, STEP, orders);
      accumulator -= STEP;
    }
    playEvents(events);
    if (state.phase === 'over' && screen === SCREEN_PLAY) finishMatch();
    renderer.draw(state, screen, { controlled, chargeLevel: control.charging ? control.chargeLevel : 0 });
  }

  announce('Kampung Kickoff. Tekan Enter untuk main.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
