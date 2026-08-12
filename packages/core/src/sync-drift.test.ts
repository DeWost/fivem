import { describe, expect, it } from 'vitest';
import type { SpotifyPlaybackSnapshot } from './types.js';
import {
  DEFAULT_DRIFT_CONFIG,
  decideSync,
  expectedPositionMs,
  smoothRtt,
  trackKeyOf,
  type RoomState,
} from './sync-drift.js';

const NOW = 1_700_000_000_000;

function snapshot(over: Partial<SpotifyPlaybackSnapshot> = {}): SpotifyPlaybackSnapshot {
  return {
    isPlaying: true,
    progressMs: 60_000,
    observedAt: NOW,
    rttMs: 0,
    track: {
      title: 'Blinding Lights',
      artists: ['The Weeknd'],
      durationMs: 200_040,
      isrc: 'USUG11904206',
    },
    ...over,
  };
}

function room(over: Partial<RoomState> = {}): RoomState {
  return {
    trackKey: 'isrc:USUG11904206',
    positionMs: 60_000,
    isPlaying: true,
    lastCorrectionAt: 0,
    ...over,
  };
}

describe('trackKeyOf', () => {
  it('ISRC varsa onu kullanır', () => {
    expect(trackKeyOf(snapshot().track)).toBe('isrc:USUG11904206');
  });

  it('ISRC yoksa başlık + sıralı sanatçılardan kararlı anahtar üretir', () => {
    const a = trackKeyOf({ title: 'X', artists: ['B', 'A'], durationMs: 1 });
    const b = trackKeyOf({ title: 'x', artists: ['A', 'B'], durationMs: 1 });
    expect(a).toBe(b);
  });

  it('parça yoksa null döner', () => {
    expect(trackKeyOf(null)).toBeNull();
  });
});

describe('expectedPositionMs', () => {
  it('ağ gecikmesinin yarısını telafi eder', () => {
    // Telafi edilmezse bot sistematik olarak geriden çalar.
    expect(expectedPositionMs(snapshot({ rttMs: 400 }), NOW)).toBe(60_200);
  });

  it('gözlemden bu yana geçen süreyi ekler', () => {
    expect(expectedPositionMs(snapshot(), NOW + 3000)).toBe(63_000);
  });

  it('duraklatılmışken zaman ilerletmez', () => {
    expect(expectedPositionMs(snapshot({ isPlaying: false }), NOW + 5000)).toBe(60_000);
  });
});

describe('decideSync', () => {
  it('parça değişimini her şeyin önünde ele alır', () => {
    const decision = decideSync(snapshot(), room({ trackKey: 'isrc:BASKA' }), NOW);
    expect(decision).toEqual({ kind: 'play', fromMs: 60_000 });
  });

  it('kaynak duraklattığında odayı duraklatır', () => {
    expect(decideSync(snapshot({ isPlaying: false }), room(), NOW)).toEqual({ kind: 'pause' });
  });

  it('kaynak devam ettiğinde odayı hizalayarak başlatır', () => {
    const decision = decideSync(snapshot(), room({ isPlaying: false }), NOW);
    expect(decision).toEqual({ kind: 'resume', toMs: 60_000 });
  });

  it('eşik altındaki sapmaya dokunmaz', () => {
    const decision = decideSync(snapshot(), room({ positionMs: 59_000 }), NOW);
    expect(decision.kind).toBe('noop');
  });

  it('eşiği aşan sapmayı düzeltir', () => {
    const decision = decideSync(snapshot(), room({ positionMs: 55_000 }), NOW);
    expect(decision).toEqual({ kind: 'seek', toMs: 60_000, driftMs: 5000 });
  });

  it('histerezis: düzeltmeden hemen sonra tekrar düzeltmez', () => {
    const decision = decideSync(
      snapshot(),
      room({ positionMs: 55_000, lastCorrectionAt: NOW - 1000 }),
      NOW,
    );
    expect(decision.kind).toBe('noop');
  });

  it('cooldown dolduktan sonra yeniden düzeltir', () => {
    const decision = decideSync(
      snapshot(),
      room({ positionMs: 55_000, lastCorrectionAt: NOW - DEFAULT_DRIFT_CONFIG.cooldownMs - 1 }),
      NOW,
    );
    expect(decision.kind).toBe('seek');
  });

  it('ileri sapmayı da düzeltir (oda öndeyse)', () => {
    const decision = decideSync(snapshot(), room({ positionMs: 65_000 }), NOW);
    expect(decision.kind).toBe('seek');
    expect(decision.kind === 'seek' && decision.driftMs).toBe(-5000);
  });

  it('kaynak hiçbir şey çalmıyorsa boşta kalır', () => {
    expect(decideSync(snapshot({ track: null }), room(), NOW)).toEqual({
      kind: 'idle',
      reason: 'no-track',
    });
  });

  it('iki taraf da duraklamışsa hiçbir şey yapmaz', () => {
    const decision = decideSync(
      snapshot({ isPlaying: false }),
      room({ isPlaying: false }),
      NOW,
    );
    expect(decision.kind).toBe('noop');
  });

  it('negatif hedef pozisyon üretmez', () => {
    const decision = decideSync(
      snapshot({ progressMs: 0, rttMs: 0 }),
      room({ trackKey: 'isrc:BASKA' }),
      NOW,
    );
    expect(decision.kind === 'play' && decision.fromMs).toBeGreaterThanOrEqual(0);
  });
});

describe('smoothRtt', () => {
  it('ilk ölçümü olduğu gibi alır', () => {
    expect(smoothRtt(null, 120)).toBe(120);
  });

  it('tek bir yavaş isteğin hizalamayı bozmasını engeller', () => {
    expect(smoothRtt(100, 600)).toBeCloseTo(200, 5);
  });
});
