import { describe, expect, it } from 'vitest';
import { cacheKey, LruCache, PROGRESS_BUCKET_MS } from './cache.js';
import { formatTime, progressRatio } from './now-playing.js';
import { buildTheme, contrastRatio, ensureContrast, hexToRgb } from './theme.js';

describe('formatTime', () => {
  it('dakika:saniye biçiminde yazar', () => {
    expect(formatTime(102_000)).toBe('1:42');
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(3_600_000)).toBe('60:00');
  });

  it('negatif değeri sıfırlar', () => {
    expect(formatTime(-5000)).toBe('0:00');
  });
});

describe('progressRatio', () => {
  it('0..1 aralığında kalır', () => {
    expect(progressRatio(50, 100)).toBe(0.5);
    expect(progressRatio(500, 100)).toBe(1);
    expect(progressRatio(-10, 100)).toBe(0);
  });

  it('süre bilinmiyorsa sıfır döner (sıfıra bölme yok)', () => {
    expect(progressRatio(50, 0)).toBe(0);
  });
});

describe('ensureContrast', () => {
  // docs/06-gorsel-katman.md § 6: kontrast bir tercih değil, invariant.
  it('koyu zeminde okunmayan rengi 4.5:1 sağlayana kadar açar', () => {
    const fixed = ensureContrast('#0f2a12', '#0e0e12');
    expect(contrastRatio(hexToRgb(fixed), hexToRgb('#0e0e12'))).toBeGreaterThanOrEqual(4.5);
  });

  it('açık zeminde okunmayan rengi koyultur', () => {
    const fixed = ensureContrast('#f2f7f3', '#f7f7fa');
    expect(contrastRatio(hexToRgb(fixed), hexToRgb('#f7f7fa'))).toBeGreaterThanOrEqual(4.5);
  });

  it('zaten yeterli kontrastı olan rengi bozmaz', () => {
    expect(ensureContrast('#ffffff', '#0e0e12')).toBe('#ffffff');
  });
});

describe('buildTheme', () => {
  it('kapaktan gelen vurgu rengini kontrast kapısından geçirir', () => {
    const theme = buildTheme('dark', '#101010');
    expect(contrastRatio(hexToRgb(theme.accent), hexToRgb(theme.background))).toBeGreaterThanOrEqual(4.5);
  });

  it('vurgu verilmezse varsayılan temayı döndürür', () => {
    expect(buildTheme('light').name).toBe('light');
  });
});

describe('cacheKey', () => {
  it('aynı 5 saniyelik kova içindeki pozisyonlar aynı anahtarı üretir', () => {
    const base = { trackId: 't1', state: 'playing', theme: 'dark', queueHash: 'q' };
    expect(cacheKey({ ...base, positionMs: 10_000 })).toBe(
      cacheKey({ ...base, positionMs: 10_000 + PROGRESS_BUCKET_MS - 1 }),
    );
  });

  it('kova değişince anahtar değişir', () => {
    const base = { trackId: 't1', state: 'playing', theme: 'dark', queueHash: 'q' };
    expect(cacheKey({ ...base, positionMs: 10_000 })).not.toBe(
      cacheKey({ ...base, positionMs: 10_000 + PROGRESS_BUCKET_MS }),
    );
  });

  it('sıradaki parça değişince anahtar değişir', () => {
    const base = { trackId: 't1', positionMs: 0, state: 'playing', theme: 'dark' };
    expect(cacheKey({ ...base, queueHash: 'a' })).not.toBe(cacheKey({ ...base, queueHash: 'b' }));
  });
});

describe('LruCache', () => {
  it('kapasiteyi aşınca en eskiyi düşürür', () => {
    const cache = new LruCache<number>(2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    expect(cache.has('a')).toBe(false);
    expect(cache.size).toBe(2);
  });

  it('erişilen girdiyi en yeniye taşır', () => {
    const cache = new LruCache<number>(2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.get('a');
    cache.set('c', 3);
    expect(cache.has('a')).toBe(true);
    expect(cache.has('b')).toBe(false);
  });

  it('geçersiz kapasiteyi reddeder', () => {
    expect(() => new LruCache<number>(0)).toThrow(RangeError);
  });
});
