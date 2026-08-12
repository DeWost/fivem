/**
 * Event-sourced kuyruk — docs/03-mimari.md § "Kuyruk — event sourcing".
 *
 * Kuyruk bir dizi değil, bir mutasyon günlüğüdür. Anlık görüntü her zaman
 * günlüğün katlanmasıyla (fold) elde edilir. Bunun üç kazanımı var:
 *
 *   - `/geri-al` bedava gelir: son olayı düş, yeniden katla.
 *   - Collaborative kuyrukta çakışma çözümü deterministik olur.
 *   - Kimin ne eklediği zaten kayıtlıdır; ayrı denetim koduna gerek kalmaz.
 *
 * `shuffle` olayı seed taşır; aynı günlük her yerde aynı sırayı üretir.
 */

import type { Track } from './types.js';

export type QueueEvent =
  | { readonly t: 'add'; readonly tracks: readonly Track[]; readonly at?: number; readonly by: string }
  | { readonly t: 'remove'; readonly index: number; readonly by: string }
  | { readonly t: 'move'; readonly from: number; readonly to: number; readonly by: string }
  | { readonly t: 'shuffle'; readonly seed: string; readonly by: string }
  | { readonly t: 'clear'; readonly by: string };

export interface QueueSnapshot {
  readonly tracks: readonly Track[];
}

export const EMPTY_QUEUE: QueueSnapshot = { tracks: [] };

/** Deterministik PRNG (mulberry32) — seed'den tekrarlanabilir karıştırma için. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(seed: string): number {
  // FNV-1a
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Seed'li Fisher–Yates. Aynı seed + aynı girdi → aynı çıktı. */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  const rand = mulberry32(hashSeed(seed));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = out[i]!;
    const b = out[j]!;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

function clampIndex(index: number, length: number): number {
  if (!Number.isInteger(index)) return -1;
  return index >= 0 && index < length ? index : -1;
}

/** Tek bir olayı uygular. Geçersiz indeksli olaylar sessizce yok sayılır. */
function apply(tracks: readonly Track[], event: QueueEvent): readonly Track[] {
  switch (event.t) {
    case 'add': {
      if (event.tracks.length === 0) return tracks;
      const at = event.at ?? tracks.length;
      const pos = Math.max(0, Math.min(at, tracks.length));
      return [...tracks.slice(0, pos), ...event.tracks, ...tracks.slice(pos)];
    }
    case 'remove': {
      const i = clampIndex(event.index, tracks.length);
      if (i < 0) return tracks;
      return [...tracks.slice(0, i), ...tracks.slice(i + 1)];
    }
    case 'move': {
      const from = clampIndex(event.from, tracks.length);
      const to = clampIndex(event.to, tracks.length);
      if (from < 0 || to < 0 || from === to) return tracks;
      const rest = [...tracks.slice(0, from), ...tracks.slice(from + 1)];
      return [...rest.slice(0, to), tracks[from]!, ...rest.slice(to)];
    }
    case 'shuffle':
      return seededShuffle(tracks, event.seed);
    case 'clear':
      return [];
  }
}

/** Olay günlüğünü anlık görüntüye katlar. Saf ve deterministik. */
export function foldQueue(events: readonly QueueEvent[]): QueueSnapshot {
  let tracks: readonly Track[] = [];
  for (const event of events) tracks = apply(tracks, event);
  return { tracks };
}

/**
 * Son mutasyonu geri alır — `/geri-al`.
 * Günlük boşsa aynı referansı döndürür, böylece çağıran fark edebilir.
 */
export function undoLast(events: readonly QueueEvent[]): readonly QueueEvent[] {
  return events.length === 0 ? events : events.slice(0, -1);
}

/**
 * Kuyruğun başındaki parçayı tüketen olayı üretir.
 * Çalınan parçayı düşürmek de bir mutasyondur; günlüğün dışında kalmamalı.
 */
export function consumeNext(by: string): QueueEvent {
  return { t: 'remove', index: 0, by };
}
