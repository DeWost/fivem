/**
 * Sync oturumu — docs/03-mimari.md § "Sync Engine".
 *
 * Karar verme mantığı `@cadence/core`'daki saf `decideSync()` içinde yaşar.
 * Buradaki iş, kararı uygulamak ve yoklama döngüsünü yönetmektir.
 *
 * Yoklama **kullanıcı başına** tektir: aynı kişiyi üç sunucu sync ediyorsa
 * Spotify'a tek istek gider, sonuç odalara dağıtılır.
 */

import {
  DEFAULT_DRIFT_CONFIG,
  decideSync,
  smoothRtt,
  trackKeyOf,
  type DriftConfig,
  type RoomState,
  type SpotifyPlaybackSnapshot,
  type SyncDecision,
} from '@cadence/core';

import type { AudioEngine } from '../player/audio-engine.js';

export const POLL_INTERVAL_MS = 4000;
/** 429 sonrası geçici olarak düşülen periyot. */
export const BACKOFF_INTERVAL_MS = 10_000;
/** Kaynak Spotify'ı kapattığında Sync'in askıya alınması için beklenen süre. */
export const SOURCE_GONE_GRACE_MS = 60_000;

export interface SpotifyPoller {
  /** Kaynak kullanıcının anlık oynatma durumu; hiçbir şey çalmıyorsa null döner. */
  poll(spotifyUserId: string): Promise<SpotifyPlaybackSnapshot | null>;
}

export interface SyncSessionOptions {
  readonly guildId: string;
  readonly sourceUserId: string;
  readonly spotifyUserId: string;
  readonly engine: AudioEngine;
  readonly poller: SpotifyPoller;
  readonly driftConfig?: DriftConfig;
}

export class SyncSession {
  #rttMs: number | null = null;
  #lastCorrectionAt = 0;
  #lastSeenAt = Date.now();
  #trackKey: string | null = null;
  #suspended = false;

  constructor(private readonly options: SyncSessionOptions) {}

  get suspended(): boolean {
    return this.#suspended;
  }

  get smoothedRttMs(): number | null {
    return this.#rttMs;
  }

  /**
   * Tek bir yoklama turu. Zamanlayıcıyı çağıran yönetir; böylece bu metot
   * test edilebilir kalır.
   */
  async tick(now: number = Date.now()): Promise<SyncDecision | null> {
    const snapshot = await this.options.poller.poll(this.options.spotifyUserId);

    if (snapshot === null) {
      // Kaynak Spotify'ı kapatmış olabilir; hemen vazgeçme, önce bekle.
      if (now - this.#lastSeenAt >= SOURCE_GONE_GRACE_MS) this.#suspended = true;
      return null;
    }

    this.#lastSeenAt = now;
    this.#suspended = false;
    this.#rttMs = smoothRtt(this.#rttMs, snapshot.rttMs);

    const engineState = await this.options.engine.state(this.options.guildId);
    const room: RoomState = {
      trackKey: this.#trackKey,
      positionMs: engineState?.positionMs ?? 0,
      isPlaying: engineState?.playing ?? false,
      lastCorrectionAt: this.#lastCorrectionAt,
    };

    const decision = decideSync(
      { ...snapshot, rttMs: this.#rttMs },
      room,
      now,
      this.options.driftConfig ?? DEFAULT_DRIFT_CONFIG,
    );

    await this.#applyDecision(decision, snapshot, now);
    return decision;
  }

  async #applyDecision(
    decision: SyncDecision,
    snapshot: SpotifyPlaybackSnapshot,
    now: number,
  ): Promise<void> {
    const { engine, guildId } = this.options;

    switch (decision.kind) {
      case 'play':
        // TODO(Faz 2): eşleştirme motorunu çağır (pickBest), aday çözülemezse
        // kartta seçim menüsü göster; ancak ondan sonra engine.play().
        this.#trackKey = trackKeyOf(snapshot.track);
        this.#lastCorrectionAt = now;
        break;
      case 'seek':
        await engine.seek(guildId, decision.toMs);
        this.#lastCorrectionAt = now;
        break;
      case 'pause':
        await engine.pause(guildId);
        break;
      case 'resume':
        await engine.resume(guildId);
        await engine.seek(guildId, decision.toMs);
        this.#lastCorrectionAt = now;
        break;
      case 'idle':
      case 'noop':
        break;
    }
  }
}
