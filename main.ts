// Kampung Kickoff — penyerahan entri (Node 22+, pustaka standar saja).
// Program ini menyalin game/ dan screenshots/ dari samping berkas ini ke
// /output (atau MAKEFUN_OUTPUT_DIR di luar grader) lalu menulis
// /output/dossier.json dengan buildDossier dari vendor/makefun-game.ts —
// ringkasan yang dibaca juri. Tidak ada yang diacak di sini dan tidak ada
// jam dinding yang ditulis: dua kali jalan menghasilkan byte yang sama.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Batas yang dipakai penilai untuk entri game ini (lihat RULES.txt):
// teks dossier 160 KiB, 4 screenshot @ 256 KiB, game/ 993 berkas / 48 MiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: dossier.json tidak ditulis: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

if (process.exitCode !== 1) {
  // Ringkasan isi output supaya jalan lokal langsung terlihat hasilnya.
  const list: string[] = [];
  const walk = (dir: string, rel: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(dir, entry.name);
      const shown = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(path, shown);
      else if (entry.isFile()) list.push(`${shown} (${statSync(path).size} bytes)`);
    }
  };
  walk(out, '');
  console.log(`main.ts: ${out} siap (${list.length} berkas):`);
  for (const line of list) console.log(`  ${line}`);
}
