import { describe, expect, it } from 'vitest';
import type { TrackCandidate, TrackQuery } from '@cadence/core';
import {
  artistScore,
  durationScore,
  normalize,
  pickBest,
  scoreCandidate,
  splitArtists,
} from './matcher.js';

const query: TrackQuery = {
  title: 'Blinding Lights',
  artists: ['The Weeknd'],
  album: 'After Hours',
  durationMs: 200_040,
  isrc: 'USUG11904206',
};

function candidate(over: Partial<TrackCandidate> = {}): TrackCandidate {
  return {
    sourceId: 'local-library',
    identifier: '/music/weeknd/blinding-lights.flac',
    title: 'Blinding Lights',
    artists: ['The Weeknd'],
    album: 'After Hours',
    durationMs: 200_040,
    ...over,
  };
}

describe('normalize', () => {
  it('küçültür, aksanı çözer, parantez içini ve noktalamayı atar', () => {
    expect(normalize('Björk — Jóga (Remastered) [2017]')).toBe('bjork joga');
  });

  it('Türkçe locale tuzağına düşmez: I → i olarak küçülür', () => {
    expect(normalize('IRIS')).toBe('iris');
  });
});

describe('splitArtists', () => {
  it('feat./ft./&/, ile birleşmiş sanatçıları ayırır', () => {
    expect(splitArtists(['Daft Punk feat. Pharrell Williams'])).toEqual([
      'daft punk',
      'pharrell williams',
    ]);
    expect(splitArtists(['Simon & Garfunkel'])).toEqual(['simon', 'garfunkel']);
  });
});

describe('durationScore', () => {
  it('3 saniyeye kadar tam puan verir', () => {
    expect(durationScore(200_000, 202_500)).toBe(1);
  });

  it('10 saniyeden fazla farkı sıfırlar', () => {
    expect(durationScore(200_000, 215_000)).toBe(0);
  });

  it('arada doğrusal azalır', () => {
    expect(durationScore(200_000, 206_500)).toBeCloseTo(0.5, 5);
  });
});

describe('artistScore', () => {
  it('küçük yazım farklarını tolere eder', () => {
    expect(artistScore(['The Weeknd'], ['The Weekend'])).toBe(1);
  });

  it('tamamen farklı sanatçıyı sıfırlar', () => {
    expect(artistScore(['The Weeknd'], ['Coldplay'])).toBe(0);
  });
});

describe('scoreCandidate', () => {
  it('ISRC birebir eşleşince neredeyse tam puan verir', () => {
    const result = scoreCandidate(query, candidate({ isrc: 'USUG11904206' }));
    expect(result.score).toBeGreaterThan(0.98);
    expect(result.reasons).toContain('ISRC birebir eşleşti');
  });

  it('ISRC büyük/küçük harf farkını önemsemez', () => {
    const result = scoreCandidate(query, candidate({ isrc: 'usug11904206' }));
    expect(result.reasons).toContain('ISRC birebir eşleşti');
  });

  it('ISRC iki tarafta da yoksa diğer sinyaller üzerinden tam puana ulaşabilir', () => {
    // Ağırlıklar mevcut sinyaller üzerinden yeniden normalize edilmezse
    // ISRC vermeyen katalogların hiçbir adayı eşiği geçemezdi.
    const result = scoreCandidate(query, candidate());
    expect(result.score).toBeGreaterThan(0.98);
    expect(result.reasons.some((r) => r.startsWith('ISRC yok'))).toBe(true);
  });

  it('ISRC tutmuyorsa skoru belirgin şekilde aşağı çeker', () => {
    const mismatched = scoreCandidate(query, candidate({ isrc: 'GBAYE0601498' }));
    const matched = scoreCandidate(query, candidate({ isrc: 'USUG11904206' }));
    expect(mismatched.score).toBeLessThan(0.45);
    expect(mismatched.score).toBeLessThan(matched.score);
  });

  it('süre sapmasını cezalandırır', () => {
    const near = scoreCandidate(query, candidate({ durationMs: 201_000 }));
    const far = scoreCandidate(query, candidate({ durationMs: 240_000 }));
    expect(far.score).toBeLessThan(near.score);
    expect(far.reasons.some((r) => r.includes('sn farklı'))).toBe(true);
  });

  it('istenmeyen varyantı (live/remix/sped up) cezalandırır', () => {
    const live = scoreCandidate(
      query,
      candidate({ title: 'Blinding Lights - Live at Wembley' }),
    );
    expect(live.score).toBeLessThan(0.85);
    expect(live.reasons.some((r) => r.includes('istenmeyen varyant'))).toBe(true);
  });

  it('kullanıcı zaten remix istediyse ceza uygulamaz', () => {
    const remixQuery: TrackQuery = { ...query, title: 'Blinding Lights (Chromatics Remix)' };
    const result = scoreCandidate(
      remixQuery,
      candidate({ title: 'Blinding Lights (Chromatics Remix)', isrc: 'USUG11904206' }),
    );
    expect(result.reasons.some((r) => r.includes('istenmeyen varyant'))).toBe(false);
    expect(result.score).toBeGreaterThan(0.9);
  });

  it('skoru her zaman 0..1 aralığında tutar', () => {
    const awful = scoreCandidate(
      query,
      candidate({
        title: 'Karaoke Live Cover Instrumental Acoustic Demo',
        artists: ['Someone Else'],
        durationMs: 600_000,
        isrc: 'ZZZZ00000000',
      }),
    );
    expect(awful.score).toBeGreaterThanOrEqual(0);
    expect(awful.score).toBeLessThanOrEqual(1);
  });
});

describe('pickBest', () => {
  it('en iyi adayı seçer ve ISRC eşleşmesini öne alır', () => {
    const result = pickBest(query, [
      candidate({ identifier: 'a', title: 'Blinding Lights - Live', isrc: 'GBAYE0601498' }),
      candidate({ identifier: 'b', isrc: 'USUG11904206' }),
    ]);
    expect(result.verdict).toBe('auto');
    expect(result.best?.candidate.identifier).toBe('b');
  });

  it('zayıf adaylarda kullanıcıya sorar ve yine de alternatif sunar', () => {
    const result = pickBest(query, [
      candidate({
        title: 'Something Completely Different',
        artists: ['Another Band'],
        durationMs: 400_000,
        isrc: 'ZZZZ00000000',
      }),
    ]);
    expect(result.verdict).toBe('ask');
    expect(result.alternatives).toHaveLength(1);
  });

  it('aday yoksa best null döner', () => {
    const result = pickBest(query, []);
    expect(result.verdict).toBe('ask');
    expect(result.best).toBeNull();
  });

  it('en fazla 3 alternatif döndürür', () => {
    const many = Array.from({ length: 8 }, (_, i) =>
      candidate({ identifier: `c${i}`, durationMs: 200_040 + i * 1000 }),
    );
    expect(pickBest(query, many).alternatives).toHaveLength(3);
  });
});
