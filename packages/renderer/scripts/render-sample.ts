/**
 * Örnek kart üretir — tasarımı gerçekten görebilmek için.
 *
 *   pnpm --filter @cadence/renderer render:sample
 *
 * Fontlar depoda tutulmaz (ADR 0002). Bu betik önce `assets/fonts/` altına
 * bakar, bulamazsa sistem fontlarına düşer; böylece kurulum yapılmamış bir
 * makinede de çıktı üretilebilir.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CardRenderer, buildTheme, type FontSpec, type NowPlayingProps } from '../src/index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', 'out');

const FONT_CANDIDATES: readonly { regular: string; bold: string }[] = [
  {
    regular: join(HERE, '..', 'assets', 'fonts', 'Inter-Regular.ttf'),
    bold: join(HERE, '..', 'assets', 'fonts', 'Inter-Bold.ttf'),
  },
  {
    regular: '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    bold: '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  },
  {
    regular: '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
    bold: '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  },
];

async function loadFonts(): Promise<readonly FontSpec[]> {
  for (const pair of FONT_CANDIDATES) {
    if (!existsSync(pair.regular) || !existsSync(pair.bold)) continue;
    const [regular, bold] = await Promise.all([readFile(pair.regular), readFile(pair.bold)]);
    return [
      { name: 'CadenceSans', data: regular, weight: 400, style: 'normal' },
      { name: 'CadenceSans', data: bold, weight: 700, style: 'normal' },
    ];
  }
  throw new Error(
    'Font bulunamadı. assets/fonts/ altına Inter-Regular.ttf ve Inter-Bold.ttf koyun ' +
      'ya da sistemde DejaVu/Liberation fontlarını kurun.',
  );
}

const SAMPLES: readonly { file: string; props: Omit<NowPlayingProps, 'theme'> & { theme: NowPlayingProps['theme'] } }[] = [
  {
    file: 'now-playing-dark.png',
    props: {
      title: 'Blinding Lights',
      artist: 'The Weeknd',
      album: 'After Hours',
      positionMs: 102_000,
      durationMs: 200_040,
      state: 'playing',
      // Kapaktan çıkarılan vurgu rengi kontrast kapısından geçirilir.
      theme: buildTheme('dark', '#b8442c'),
      qualityBadge: 'FLAC 1411k → Opus 384k · kanal 384k',
      requestedBy: '@dewost',
      nextUp: 'Save Your Tears',
    },
  },
  {
    file: 'now-playing-sync-low-bitrate.png',
    props: {
      title: 'Uzun Bir İsmi Olan Şarkı — Genişletilmiş Remaster Sürümü',
      artist: 'Bir Sanatçı',
      album: 'Bir Albüm',
      positionMs: 18_000,
      durationMs: 245_000,
      state: 'playing',
      theme: buildTheme('dark', '#2c6fb8'),
      qualityBadge: 'FLAC 1411k → Opus 96k · kanal 96k',
      bitrateWarning: 'kanal 96 kbps — sunucuyu boostlarsan 384e çıkarım',
      syncedWith: '@ahmet',
      nextUp: 'Sıradaki Parça',
    },
  },
  {
    file: 'now-playing-light-paused.png',
    props: {
      title: 'Jóga',
      artist: 'Björk',
      album: 'Homogenic',
      positionMs: 155_000,
      durationMs: 291_000,
      state: 'paused',
      theme: buildTheme('light', '#1db954'),
      qualityBadge: 'Spotify 320k · transcode yok',
      requestedBy: '@dewost',
    },
  },
];

const fonts = await loadFonts();
const renderer = new CardRenderer({ fonts });
await mkdir(OUT_DIR, { recursive: true });

for (const sample of SAMPLES) {
  const started = performance.now();
  const png = await renderer.render(sample.props);
  const ms = performance.now() - started;
  const path = join(OUT_DIR, sample.file);
  await writeFile(path, png);
  console.log(`${sample.file}  ${(png.length / 1024).toFixed(0)} KB  ${ms.toFixed(0)} ms`);
}

console.log(`\nÇıktı: ${OUT_DIR}`);
