/**
 * Sync drift denetleyicisi — docs/03-mimari.md § "Sync Engine".
 *
 * Spotify push bildirimi vermediği için Sync Mode yoklama tabanlı kapalı bir
 * çevrimdir. Bu dosya çevrimin karar veren kısmıdır ve bilerek saftır: ağ
 * çağrısı yapmaz, zamanı dışarıdan alır. Böylece "1500 ms'de düzeltir",
 * "8 saniye histerezis uygular" gibi iddialar birim testle doğrulanabilir.
 *
 * İki tuzak burada kapatılıyor:
 *
 *   1. **Gecikme telafisi.** Spotify'ın verdiği `progress_ms`, yanıtı aldığın
 *      ana değil, isteğin sunucuda işlendiği ana aittir. Telafi edilmezse bot
 *      sistematik olarak geriden çalar.
 *   2. **Histerezis.** Eşik aşıldığı her yoklamada seek atmak, sürekli
 *      kendini toparlayan ve dinlenilemeyen bir oynatma üretir.
 */

import type { SpotifyPlaybackSnapshot } from './types.js';

export interface DriftConfig {
  /** Bu eşiği aşan sapma düzeltilir. */
  readonly thresholdMs: number;
  /** Bir düzeltmeden sonra bu süre boyunca yeni düzeltme yapılmaz. */
  readonly cooldownMs: number;
}

export const DEFAULT_DRIFT_CONFIG: DriftConfig = {
  thresholdMs: 1500,
  cooldownMs: 8000,
};

export type SyncDecision =
  | { readonly kind: 'noop'; readonly driftMs: number }
  | { readonly kind: 'seek'; readonly toMs: number; readonly driftMs: number }
  | { readonly kind: 'pause' }
  | { readonly kind: 'resume'; readonly toMs: number }
  | { readonly kind: 'play'; readonly fromMs: number }
  | { readonly kind: 'idle'; readonly reason: 'no-track' | 'unmatchable' };

export interface RoomState {
  /** Odada şu an çalan parçanın kimliği; hiçbir şey çalmıyorsa null. */
  readonly trackKey: string | null;
  readonly positionMs: number;
  readonly isPlaying: boolean;
  /** Son düzeltmenin zamanı (epoch ms); hiç düzeltilmediyse 0. */
  readonly lastCorrectionAt: number;
}

/**
 * Spotify anlık görüntüsündeki parçadan kararlı bir anahtar üretir.
 * ISRC varsa o kullanılır — aynı kayıt farklı katalogda aynı anahtarı alır.
 */
export function trackKeyOf(
  track: SpotifyPlaybackSnapshot['track'],
): string | null {
  if (track === null) return null;
  if (track.isrc !== undefined && track.isrc !== '') return `isrc:${track.isrc}`;
  const artists = [...track.artists].sort().join(',').toLowerCase();
  return `nm:${track.title.toLowerCase()}|${artists}`;
}

/**
 * Gecikme telafili hedef pozisyon.
 *
 * `progress_ms` yanıtın sunucuda üretildiği ana aittir; o an, yanıtı
 * aldığımız andan yaklaşık RTT/2 kadar öncedir. Üstüne gözlemden bu yana
 * geçen süre eklenir.
 */
export function expectedPositionMs(
  snapshot: SpotifyPlaybackSnapshot,
  now: number,
): number {
  const oneWayMs = snapshot.rttMs / 2;
  const elapsed = snapshot.isPlaying ? Math.max(0, now - snapshot.observedAt) : 0;
  return snapshot.progressMs + oneWayMs + elapsed;
}

/**
 * Tek bir yoklamanın kararı.
 *
 * Öncelik sırası önemli: parça değişimi > oynat/duraklat durumu > drift.
 * Ters sırada değerlendirilirse yanlış parçaya seek atılır.
 */
export function decideSync(
  snapshot: SpotifyPlaybackSnapshot,
  room: RoomState,
  now: number,
  config: DriftConfig = DEFAULT_DRIFT_CONFIG,
): SyncDecision {
  const sourceKey = trackKeyOf(snapshot.track);
  if (sourceKey === null) return { kind: 'idle', reason: 'no-track' };

  const target = Math.max(0, Math.round(expectedPositionMs(snapshot, now)));

  // 1. Parça değişimi — her şeyin önünde.
  if (sourceKey !== room.trackKey) return { kind: 'play', fromMs: target };

  // 2. Oynat/duraklat aynası.
  if (!snapshot.isPlaying && room.isPlaying) return { kind: 'pause' };
  if (snapshot.isPlaying && !room.isPlaying) return { kind: 'resume', toMs: target };
  if (!snapshot.isPlaying && !room.isPlaying) return { kind: 'noop', driftMs: 0 };

  // 3. Drift düzeltme — histerezis ile.
  const driftMs = target - room.positionMs;
  if (Math.abs(driftMs) <= config.thresholdMs) return { kind: 'noop', driftMs };
  if (now - room.lastCorrectionAt < config.cooldownMs) {
    return { kind: 'noop', driftMs };
  }
  return { kind: 'seek', toMs: target, driftMs };
}

/**
 * RTT'nin üstel hareketli ortalaması. Tek bir yavaş isteğin hizalamayı
 * bozmaması için ölçümler yumuşatılır.
 */
export function smoothRtt(previous: number | null, sample: number, alpha = 0.2): number {
  if (previous === null) return sample;
  return previous * (1 - alpha) + sample * alpha;
}
