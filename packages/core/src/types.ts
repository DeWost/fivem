/**
 * Cadence çekirdek tipleri.
 *
 * Bu paket bilerek bağımlılıksızdır: Discord, Lavalink veya veritabanı
 * hakkında hiçbir şey bilmez. Böylece tüm kuyruk ve durum mantığı ağ
 * olmadan test edilebilir.
 */

/** Uluslararası standart kayıt kodu — eşleştirmenin altın anahtarı. */
export type Isrc = string;

/** Çalınabilir hale gelmiş, kaynağı çözülmüş parça. */
export interface Track {
  /** Cadence içi kararlı kimlik (kaynak + kaynak-içi id'den türetilir). */
  readonly id: string;
  readonly title: string;
  readonly artists: readonly string[];
  readonly album?: string;
  readonly durationMs: number;
  readonly isrc?: Isrc;
  readonly artworkUrl?: string;
  /** Bu parçayı çözen sağlayıcının id'si (`local-library`, `jellyfin`, …). */
  readonly sourceId: string;
  /** Sağlayıcının Lavalink'e vereceği tanımlayıcı ya da doğrudan URL. */
  readonly playable: PlayableRef;
  /** Kuyruğa ekleyen Discord kullanıcı id'si. */
  readonly requestedBy: string;
  /** Kaynak zincirinin kalite bilgisi — kart rozetinde gösterilir. */
  readonly quality?: TrackQuality;
}

export interface TrackQuality {
  readonly format: string;
  readonly bitrateKbps: number;
  readonly sampleRateHz: number;
  readonly lossless: boolean;
}

export interface PlayableRef {
  /** Lavalink'in çözebileceği tanımlayıcı ya da doğrudan medya URL'i. */
  readonly identifier: string;
  readonly seekable: boolean;
}

/** Bir parçayı aramak için normalize edilmiş sorgu. */
export interface TrackQuery {
  readonly title: string;
  readonly artists: readonly string[];
  readonly album?: string;
  readonly durationMs?: number;
  readonly isrc?: Isrc;
  /** Kullanıcının yazdığı ham metin veya URL (varsa). */
  readonly raw?: string;
}

/** Bir kaynakta bulunan, henüz seçilmemiş aday. */
export interface TrackCandidate {
  readonly sourceId: string;
  readonly identifier: string;
  readonly title: string;
  readonly artists: readonly string[];
  readonly album?: string;
  readonly durationMs: number;
  readonly isrc?: Isrc;
  readonly artworkUrl?: string;
  readonly quality?: TrackQuality;
}

export type LoopMode = 'off' | 'track' | 'queue';

/** Spotify'dan okunan anlık oynatma durumu (Sync Engine girdisi). */
export interface SpotifyPlaybackSnapshot {
  readonly isPlaying: boolean;
  readonly progressMs: number;
  readonly track: TrackQuery | null;
  /** Yanıtın alındığı an — drift hesabı bunu kullanır. */
  readonly observedAt: number;
  /** Ölçülen gidiş-dönüş süresi; hizalamada yarısı telafi edilir. */
  readonly rttMs: number;
}
