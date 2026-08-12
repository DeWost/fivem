/**
 * Render önbelleği — docs/06-gorsel-katman.md § 3.
 *
 * Önbellek anahtarı ilerlemeyi 5 saniyelik kovalara yuvarlar. Bunun iki
 * sonucu birden var ve ikisi de kasıtlıdır:
 *
 *   - Aynı kova içindeki tüm istekler önbellekten döner → render yükü düşer.
 *   - Mesaj düzenleme sıklığı doğal olarak ≥ 5 sn'de kalır → Discord rate
 *     limit'ine çarpılmaz (docs/03-mimari.md § "Rate-limit disiplini").
 *
 * Yani önbellek stratejisi ile rate-limit disiplini aynı mekanizmadır.
 */

export const PROGRESS_BUCKET_MS = 5000;

export interface CacheKeyParts {
  readonly trackId: string;
  readonly positionMs: number;
  readonly state: string;
  readonly theme: string;
  /** Kuyruğun görünen kısmının özeti — "sıradaki" değişince kart yenilensin. */
  readonly queueHash: string;
}

export function cacheKey(parts: CacheKeyParts): string {
  const bucket = Math.floor(parts.positionMs / PROGRESS_BUCKET_MS);
  return `${parts.trackId}|${bucket}|${parts.state}|${parts.theme}|${parts.queueHash}`;
}

/** Ekleme sırasına göre en eskiyi düşüren basit LRU. */
export class LruCache<V> {
  readonly #map = new Map<string, V>();

  constructor(private readonly capacity: number) {
    if (capacity < 1) throw new RangeError('LRU kapasitesi en az 1 olmalı');
  }

  get(key: string): V | undefined {
    const value = this.#map.get(key);
    if (value === undefined) return undefined;
    // Erişilen girdiyi en yeniye taşı.
    this.#map.delete(key);
    this.#map.set(key, value);
    return value;
  }

  set(key: string, value: V): void {
    if (this.#map.has(key)) this.#map.delete(key);
    this.#map.set(key, value);
    if (this.#map.size > this.capacity) {
      const oldest = this.#map.keys().next();
      if (!oldest.done) this.#map.delete(oldest.value);
    }
  }

  has(key: string): boolean {
    return this.#map.has(key);
  }

  get size(): number {
    return this.#map.size;
  }

  clear(): void {
    this.#map.clear();
  }
}
