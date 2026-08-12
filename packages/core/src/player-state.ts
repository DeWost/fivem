/**
 * Player state machine — docs/03-mimari.md'deki diyagramın tek doğruluk kaynağı.
 *
 * Bilerek **saf**tır: Discord'a, Lavalink'e veya veritabanına dokunmaz.
 * Yan etkiler geçişten dönen olaya bakan dinleyicilerde gerçekleşir.
 * Bu sayede tüm geçiş matrisi ağ olmadan test edilebilir.
 */

export type PlayerState =
  | 'IDLE'
  | 'RESOLVING'
  | 'AMBIGUOUS'
  | 'PLAYING'
  | 'PAUSED'
  | 'STOPPED';

export type PlayerAction =
  | 'PLAY_REQUESTED'
  | 'TRACK_RESOLVED'
  | 'RESOLVE_FAILED'
  | 'SCORE_BELOW_THRESHOLD'
  | 'USER_PICKED'
  | 'TIMEOUT'
  | 'PAUSE'
  | 'RESUME'
  | 'TRACK_ENDED_WITH_QUEUE'
  | 'TRACK_ENDED_EMPTY'
  | 'STOP';

export type PlayerEvent =
  | 'player.resolving'
  | 'player.ambiguous'
  | 'player.trackStart'
  | 'player.paused'
  | 'player.resumed'
  | 'player.idle'
  | 'player.stopped';

export interface Transition {
  readonly to: PlayerState;
  readonly emit: PlayerEvent;
}

/**
 * Geçiş tablosu. Burada olmayan her (durum, eylem) çifti geçersizdir.
 * Tabloyu genişletmek, docs/03-mimari.md'deki diyagramı da güncellemeyi gerektirir.
 */
const TRANSITIONS: Readonly<
  Record<PlayerState, Partial<Record<PlayerAction, Transition>>>
> = {
  IDLE: {
    PLAY_REQUESTED: { to: 'RESOLVING', emit: 'player.resolving' },
    STOP: { to: 'STOPPED', emit: 'player.stopped' },
  },
  RESOLVING: {
    TRACK_RESOLVED: { to: 'PLAYING', emit: 'player.trackStart' },
    RESOLVE_FAILED: { to: 'IDLE', emit: 'player.idle' },
    SCORE_BELOW_THRESHOLD: { to: 'AMBIGUOUS', emit: 'player.ambiguous' },
    STOP: { to: 'STOPPED', emit: 'player.stopped' },
  },
  AMBIGUOUS: {
    USER_PICKED: { to: 'RESOLVING', emit: 'player.resolving' },
    TIMEOUT: { to: 'IDLE', emit: 'player.idle' },
    STOP: { to: 'STOPPED', emit: 'player.stopped' },
  },
  PLAYING: {
    PAUSE: { to: 'PAUSED', emit: 'player.paused' },
    TRACK_ENDED_WITH_QUEUE: { to: 'RESOLVING', emit: 'player.resolving' },
    TRACK_ENDED_EMPTY: { to: 'IDLE', emit: 'player.idle' },
    STOP: { to: 'STOPPED', emit: 'player.stopped' },
  },
  PAUSED: {
    RESUME: { to: 'PLAYING', emit: 'player.resumed' },
    TRACK_ENDED_WITH_QUEUE: { to: 'RESOLVING', emit: 'player.resolving' },
    TRACK_ENDED_EMPTY: { to: 'IDLE', emit: 'player.idle' },
    STOP: { to: 'STOPPED', emit: 'player.stopped' },
  },
  STOPPED: {},
};

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: PlayerState,
    readonly action: PlayerAction,
  ) {
    super(`Geçersiz geçiş: ${from} durumundayken ${action} uygulanamaz`);
    this.name = 'InvalidTransitionError';
  }
}

/** Geçişi dener; geçersizse `null` döner (fırlatmaz). */
export function tryTransition(
  from: PlayerState,
  action: PlayerAction,
): Transition | null {
  return TRANSITIONS[from][action] ?? null;
}

/** Geçişi uygular; geçersizse `InvalidTransitionError` fırlatır. */
export function transition(
  from: PlayerState,
  action: PlayerAction,
): Transition {
  const next = tryTransition(from, action);
  if (next === null) throw new InvalidTransitionError(from, action);
  return next;
}

/** Verili durumda uygulanabilecek eylemler — UI'da kontrolleri sönükleştirmek için. */
export function availableActions(from: PlayerState): readonly PlayerAction[] {
  return Object.keys(TRANSITIONS[from]) as PlayerAction[];
}

export function isTerminal(state: PlayerState): boolean {
  return availableActions(state).length === 0;
}
