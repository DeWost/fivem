import { describe, expect, it } from 'vitest';
import {
  availableActions,
  InvalidTransitionError,
  isTerminal,
  transition,
  tryTransition,
  type PlayerState,
} from './player-state.js';

describe('transition', () => {
  it('docs/03-mimari.md diyagramındaki mutlu yolu izler', () => {
    expect(transition('IDLE', 'PLAY_REQUESTED')).toEqual({
      to: 'RESOLVING',
      emit: 'player.resolving',
    });
    expect(transition('RESOLVING', 'TRACK_RESOLVED')).toEqual({
      to: 'PLAYING',
      emit: 'player.trackStart',
    });
    expect(transition('PLAYING', 'PAUSE').to).toBe('PAUSED');
    expect(transition('PAUSED', 'RESUME').to).toBe('PLAYING');
  });

  it('eşik altı skorda AMBIGUOUS durumuna geçer ve seçimle geri döner', () => {
    expect(transition('RESOLVING', 'SCORE_BELOW_THRESHOLD').to).toBe('AMBIGUOUS');
    expect(transition('AMBIGUOUS', 'USER_PICKED').to).toBe('RESOLVING');
    expect(transition('AMBIGUOUS', 'TIMEOUT').to).toBe('IDLE');
  });

  it('kuyruk doluysa bir sonraki parçayı çözer, boşsa boşta kalır', () => {
    expect(transition('PLAYING', 'TRACK_ENDED_WITH_QUEUE').to).toBe('RESOLVING');
    expect(transition('PLAYING', 'TRACK_ENDED_EMPTY').to).toBe('IDLE');
  });

  it('geçersiz geçişte hata fırlatır', () => {
    expect(() => transition('IDLE', 'PAUSE')).toThrow(InvalidTransitionError);
    expect(() => transition('PLAYING', 'RESUME')).toThrow(InvalidTransitionError);
  });

  it('STOPPED terminaldir', () => {
    expect(isTerminal('STOPPED')).toBe(true);
    expect(() => transition('STOPPED', 'PLAY_REQUESTED')).toThrow(InvalidTransitionError);
  });

  it('STOPPED dışındaki her durumdan STOP uygulanabilir', () => {
    const states: PlayerState[] = ['IDLE', 'RESOLVING', 'AMBIGUOUS', 'PLAYING', 'PAUSED'];
    for (const state of states) {
      expect(transition(state, 'STOP').to).toBe('STOPPED');
    }
  });
});

describe('tryTransition', () => {
  it('geçersiz geçişte fırlatmak yerine null döner', () => {
    expect(tryTransition('IDLE', 'PAUSE')).toBeNull();
  });
});

describe('availableActions', () => {
  it('UI kontrollerini sönükleştirmek için uygulanabilir eylemleri verir', () => {
    expect(availableActions('PLAYING')).toContain('PAUSE');
    expect(availableActions('PLAYING')).not.toContain('RESUME');
    expect(availableActions('STOPPED')).toEqual([]);
  });
});
