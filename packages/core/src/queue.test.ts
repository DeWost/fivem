import { describe, expect, it } from 'vitest';
import type { Track } from './types.js';
import { consumeNext, foldQueue, seededShuffle, undoLast, type QueueEvent } from './queue.js';

function track(id: string): Track {
  return {
    id,
    title: `Track ${id}`,
    artists: ['Test'],
    durationMs: 200_000,
    sourceId: 'local-library',
    playable: { identifier: `/music/${id}.flac`, seekable: true },
    requestedBy: 'u1',
  };
}

const ids = (events: readonly QueueEvent[]) => foldQueue(events).tracks.map((t) => t.id);

describe('foldQueue', () => {
  it('boş günlükten boş kuyruk üretir', () => {
    expect(foldQueue([]).tracks).toEqual([]);
  });

  it('sona ekler', () => {
    expect(
      ids([
        { t: 'add', tracks: [track('a'), track('b')], by: 'u1' },
        { t: 'add', tracks: [track('c')], by: 'u2' },
      ]),
    ).toEqual(['a', 'b', 'c']);
  });

  it('belirtilen konuma ekler (/cal sıradaki:true)', () => {
    expect(
      ids([
        { t: 'add', tracks: [track('a'), track('b')], by: 'u1' },
        { t: 'add', tracks: [track('x')], at: 0, by: 'u2' },
      ]),
    ).toEqual(['x', 'a', 'b']);
  });

  it('taşır', () => {
    expect(
      ids([
        { t: 'add', tracks: [track('a'), track('b'), track('c')], by: 'u1' },
        { t: 'move', from: 2, to: 0, by: 'u1' },
      ]),
    ).toEqual(['c', 'a', 'b']);
  });

  it('geçersiz indeksli olayları sessizce yok sayar', () => {
    expect(
      ids([
        { t: 'add', tracks: [track('a')], by: 'u1' },
        { t: 'remove', index: 9, by: 'u1' },
        { t: 'move', from: 0, to: 5, by: 'u1' },
      ]),
    ).toEqual(['a']);
  });

  it('temizler', () => {
    expect(
      ids([
        { t: 'add', tracks: [track('a'), track('b')], by: 'u1' },
        { t: 'clear', by: 'u1' },
      ]),
    ).toEqual([]);
  });

  it('deterministiktir: aynı günlük her zaman aynı kuyruğu verir', () => {
    const log: QueueEvent[] = [
      { t: 'add', tracks: ['a', 'b', 'c', 'd', 'e'].map(track), by: 'u1' },
      { t: 'shuffle', seed: 'gece-yarisi', by: 'u1' },
      { t: 'remove', index: 1, by: 'u2' },
    ];
    expect(ids(log)).toEqual(ids(log));
  });
});

describe('seededShuffle', () => {
  it('aynı seed ile aynı sırayı üretir', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    expect(seededShuffle(items, 'seed-1')).toEqual(seededShuffle(items, 'seed-1'));
  });

  it('farklı seed ile farklı sıra üretir', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    expect(seededShuffle(items, 'seed-1')).not.toEqual(seededShuffle(items, 'seed-2'));
  });

  it('hiçbir öğeyi kaybetmez veya çoğaltmaz', () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    expect([...seededShuffle(items, 'x')].sort((a, b) => a - b)).toEqual(items);
  });

  it('girdiyi değiştirmez', () => {
    const items = ['a', 'b', 'c'];
    seededShuffle(items, 'x');
    expect(items).toEqual(['a', 'b', 'c']);
  });
});

describe('undoLast', () => {
  it('son mutasyonu geri alır', () => {
    const log: QueueEvent[] = [
      { t: 'add', tracks: [track('a'), track('b')], by: 'u1' },
      { t: 'clear', by: 'u2' },
    ];
    expect(ids(log)).toEqual([]);
    expect(ids(undoLast(log))).toEqual(['a', 'b']);
  });

  it('boş günlükte aynı referansı döndürür', () => {
    const log: QueueEvent[] = [];
    expect(undoLast(log)).toBe(log);
  });
});

describe('consumeNext', () => {
  it('kuyruğun başındaki parçayı düşüren bir olay üretir', () => {
    const log: QueueEvent[] = [
      { t: 'add', tracks: [track('a'), track('b')], by: 'u1' },
      consumeNext('bot'),
    ];
    expect(ids(log)).toEqual(['b']);
  });
});
