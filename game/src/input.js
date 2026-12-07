// Kampung Kickoff — masukan keyboard dan mouse.
// Mengumpulkan keadaan tombol setiap frame menjadi satu objek kontrol:
// arah gerak (mx, my), oper, tembak (dengan besar charge 0..1), sprint,
// serta posisi kursor dan klik mouse untuk oper/tembak ke arah kursor.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';

const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // tombol yang baru ditekan sejak frame lalu
  let mouse = { x: 0, y: 0, down: false, clicked: false, button: 0 };
  // Klik yang tersimpan terpisah untuk tombol layar (mis. "Main lagi"):
  // read() tiap frame tidak boleh menelannya sebelum layar sempat membaca.
  let uiClick = null;
  let confirmQueued = false;
  let pauseQueued = false;

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    pressed.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') confirmQueued = true;
    if (event.code === 'KeyP' || event.code === 'Escape') pauseQueued = true;
    // Jangan gulir halaman saat bermain dengan panah/spasi.
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onBlur() {
    keys.clear();
    mouse.down = false;
  }

  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function onMouseMove(event) {
    const p = pointerPos(event);
    mouse.x = p.x;
    mouse.y = p.y;
  }

  function onMouseDown(event) {
    const p = pointerPos(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = true;
    mouse.button = event.button;
    uiClick = { x: mouse.x, y: mouse.y };
  }

  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  // Charge tembakan: menahan Space (atau tombol mouse kanan) mengisi
  // kekuatan; melepasnya menembak. Charge dihitung di sini dari waktu tahan.
  let chargeStart = -1;
  let chargeValue = 0;

  function charge(now) {
    const holding = keys.has('Space') || (mouse.down && mouse.button === 2);
    if (holding && chargeStart < 0) chargeStart = now;
    if (!holding && chargeStart >= 0) {
      chargeValue = Math.min(1, (now - chargeStart) / 900);
      chargeStart = -1;
      return { released: true, power: 0.35 + 0.65 * chargeValue };
    }
    if (holding) chargeValue = Math.min(1, (now - chargeStart) / 900);
    return { released: false, power: chargeValue };
  }

  return {
    // Baca keadaan saat ini; panggil sekali per frame dari loop utama.
    // `now` dalam milidetik (performance.now()).
    read(now) {
      let mx = 0;
      let my = 0;
      for (const code of keys) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          mx += dir[0];
          my += dir[1];
        }
      }
      const len = Math.hypot(mx, my);
      if (len > 0) {
        mx /= len;
        my /= len;
      }
      const shot = charge(now);
      const control = {
        mx,
        my,
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        pass: pressed.has('KeyX') || (mouse.clicked && mouse.button === 0),
        passByMouse: mouse.clicked && mouse.button === 0,
        shoot: shot.released,
        shootPower: shot.power,
        charging: keys.has('Space') || (mouse.down && mouse.button === 2),
        chargeLevel: chargeValue,
        mouseX: mouse.x,
        mouseY: mouse.y,
        confirm: confirmQueued || pressed.has('Enter'),
        pause: pauseQueued,
      };
      pressed.clear();
      mouse.clicked = false;
      confirmQueued = false;
      pauseQueued = false;
      return control;
    },

    // Apakah titik layar (x, y) sedang diklik — dipakai tombol "Main lagi".
    consumeClick(x, y, w, h) {
      if (!uiClick) return false;
      const hit = uiClick.x >= x && uiClick.x <= x + w && uiClick.y >= y && uiClick.y <= y + h;
      uiClick = null;
      return hit;
    },

    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
    },
  };
}
