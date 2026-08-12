/**
 * Ses motoru adaptörü.
 *
 * ADR 0001'in geri dönüş maddesi: "player erişimi tek bir adaptör arkasında
 * tutulur, kod tabanına dağıtılmaz." Bot'un geri kalanı Lavalink'i değil, bu
 * arayüzü tanır. Discord ses protokolü yine değişirse (DAVE'in Mart 2026'da
 * gösterdiği gibi değişiyor) etkilenen yüzey burasıyla sınırlı kalır.
 */

import type { PlayableRef } from '@cadence/core';

export interface VoiceTarget {
  readonly guildId: string;
  readonly channelId: string;
}

export interface EnginePlayerState {
  readonly positionMs: number;
  readonly playing: boolean;
  readonly connected: boolean;
  /** Kanalın o anki bitrate'i — kalite rozeti bunu gösterir (docs/05 § 7). */
  readonly channelBitrateKbps: number;
}

export interface AudioEngine {
  connect(target: VoiceTarget): Promise<void>;
  disconnect(guildId: string): Promise<void>;
  play(guildId: string, ref: PlayableRef, startAtMs?: number): Promise<void>;
  pause(guildId: string): Promise<void>;
  resume(guildId: string): Promise<void>;
  seek(guildId: string, positionMs: number): Promise<void>;
  /** 0-200; 100 üstü yumuşak limiter devreye girer ve kalite rozetini düşürür. */
  setVolume(guildId: string, volume: number): Promise<void>;
  /** docs/05-ses-kalitesi.md § 5 — parça başına önceden ölçülmüş kazanç. */
  applyLoudnessGain(guildId: string, gainDb: number): Promise<void>;
  state(guildId: string): Promise<EnginePlayerState | null>;
}

/**
 * Lavalink v4 uygulaması.
 *
 * TODO(Faz 0): `lavalink-client` ile bağlan, session id'yi Redis'te
 * kalıcılaştır (resume), node failover'ı yapılandır.
 *
 * Faz 0'ın ilk işi bu üçlünün birlikte çalıştığını doğrulamaktır:
 * DAVE destekli Lavalink sürümü + istemci sürümü + Discord voice.
 * Çalışmazsa yol haritasının geri kalanı anlamsızdır.
 */
export class LavalinkEngine implements AudioEngine {
  constructor(
    private readonly options: {
      readonly host: string;
      readonly port: number;
      readonly password: string;
      readonly secure: boolean;
    },
  ) {}

  get endpoint(): string {
    const scheme = this.options.secure ? 'wss' : 'ws';
    return `${scheme}://${this.options.host}:${this.options.port}`;
  }

  connect(_target: VoiceTarget): Promise<void> {
    return Promise.reject(new Error('LavalinkEngine.connect henüz uygulanmadı (Faz 0)'));
  }

  disconnect(_guildId: string): Promise<void> {
    return Promise.reject(new Error('LavalinkEngine.disconnect henüz uygulanmadı (Faz 0)'));
  }

  play(_guildId: string, _ref: PlayableRef, _startAtMs?: number): Promise<void> {
    return Promise.reject(new Error('LavalinkEngine.play henüz uygulanmadı (Faz 0)'));
  }

  pause(_guildId: string): Promise<void> {
    return Promise.reject(new Error('LavalinkEngine.pause henüz uygulanmadı (Faz 0)'));
  }

  resume(_guildId: string): Promise<void> {
    return Promise.reject(new Error('LavalinkEngine.resume henüz uygulanmadı (Faz 0)'));
  }

  seek(_guildId: string, _positionMs: number): Promise<void> {
    return Promise.reject(new Error('LavalinkEngine.seek henüz uygulanmadı (Faz 0)'));
  }

  setVolume(_guildId: string, _volume: number): Promise<void> {
    return Promise.reject(new Error('LavalinkEngine.setVolume henüz uygulanmadı (Faz 0)'));
  }

  applyLoudnessGain(_guildId: string, _gainDb: number): Promise<void> {
    return Promise.reject(new Error('LavalinkEngine.applyLoudnessGain henüz uygulanmadı (Faz 3)'));
  }

  state(_guildId: string): Promise<EnginePlayerState | null> {
    return Promise.resolve(null);
  }
}
