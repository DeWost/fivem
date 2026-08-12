/**
 * Render boru hattı: bileşen ağacı → satori → SVG → resvg → PNG.
 *
 * Dışa açılan yüzey bilerek dar: `renderNowPlaying(props) → Buffer`. Motor
 * değişse bile (ADR 0002'deki geri dönüş senaryosu) bu imza korunur.
 */

import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';

import { CARD_HEIGHT, CARD_WIDTH, nowPlayingElement, type NowPlayingProps } from './now-playing.js';
import { cacheKey, LruCache, type CacheKeyParts } from './cache.js';

export * from './theme.js';
export * from './now-playing.js';
export * from './cache.js';

export interface FontSpec {
  readonly name: string;
  readonly data: Buffer | ArrayBuffer;
  readonly weight: 400 | 500 | 700;
  readonly style: 'normal' | 'italic';
}

export interface RendererOptions {
  readonly fonts: readonly FontSpec[];
  readonly cacheCapacity?: number;
}

export class CardRenderer {
  readonly #fonts: readonly FontSpec[];
  readonly #cache: LruCache<Buffer>;

  constructor(options: RendererOptions) {
    if (options.fonts.length === 0) {
      throw new Error('En az bir font gerekli — satori font olmadan metin çizemez');
    }
    this.#fonts = options.fonts;
    this.#cache = new LruCache<Buffer>(options.cacheCapacity ?? 128);
  }

  async toSvg(props: NowPlayingProps): Promise<string> {
    return satori(nowPlayingElement(props) as never, {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      fonts: this.#fonts.map((f) => ({
        name: f.name,
        data: f.data,
        weight: f.weight,
        style: f.style,
      })),
    });
  }

  async render(props: NowPlayingProps): Promise<Buffer> {
    const svg = await this.toSvg(props);
    const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: CARD_WIDTH } });
    return Buffer.from(resvg.render().asPng());
  }

  /** Önbellekli render. Anahtar üretimi için bkz. `cacheKey`. */
  async renderCached(props: NowPlayingProps, key: CacheKeyParts): Promise<Buffer> {
    const k = cacheKey(key);
    const hit = this.#cache.get(k);
    if (hit !== undefined) return hit;
    const png = await this.render(props);
    this.#cache.set(k, png);
    return png;
  }

  get cacheSize(): number {
    return this.#cache.size;
  }
}
