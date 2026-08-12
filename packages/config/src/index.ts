/**
 * Ortam yapılandırması.
 *
 * Süreç, eksik veya hatalı yapılandırmayla **başlamamalı**. Yarı yapılandırılmış
 * bir müzik botu, saatler sonra ses kanalında sessizce bozulur; hata mesajını o
 * anda değil, ilk saniyede almak gerekir.
 */

import { z } from 'zod';

/**
 * Riskli kaynaklar burada açıkça işaretlenir. `requiresOptIn` olan bir kaynak
 * SOURCES listesine eklendiğinde açılışta uyarı basılır
 * (docs/adr/0003-source-provider-abstraction.md).
 */
export const OPT_IN_SOURCES = ['subsonic', 'http-direct', 'youtube-lavasrc', 'spotify-connect'] as const;

const csv = (value: string) =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');

export const envSchema = z.object({
  // Discord
  DISCORD_TOKEN: z.string().min(1, 'DISCORD_TOKEN zorunlu'),
  DISCORD_APPLICATION_ID: z.string().min(1, 'DISCORD_APPLICATION_ID zorunlu'),
  DISCORD_DEV_GUILD_ID: z.string().optional(),

  // Lavalink — DAVE destekli sürüme pinlenmiş olmalı (docs/adr/0001)
  LAVALINK_HOST: z.string().default('127.0.0.1'),
  LAVALINK_PORT: z.coerce.number().int().positive().default(2333),
  LAVALINK_PASSWORD: z.string().min(1, 'LAVALINK_PASSWORD zorunlu'),
  LAVALINK_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),

  // Veri
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),

  // Spotify — yalnızca metadata, oynatma durumu ve resmî playback control.
  // Ham audio stream vermez: docs/04-ses-kaynagi-ve-hukuk.md
  SPOTIFY_CLIENT_ID: z.string().optional(),
  SPOTIFY_CLIENT_SECRET: z.string().optional(),
  SPOTIFY_REDIRECT_URI: z.string().url().optional(),
  SPOTIFY_TOKEN_ENC_KEY: z
    .string()
    .optional()
    .refine(
      (v) => v === undefined || Buffer.from(v, 'base64').length === 32,
      'SPOTIFY_TOKEN_ENC_KEY 32 baytlık base64 olmalı (openssl rand -base64 32)',
    ),

  // Kaynaklar
  SOURCES: z.string().default('local-library').transform(csv),
  LOCAL_LIBRARY_PATH: z.string().default('./music'),
  JELLYFIN_URL: z.string().url().optional(),
  JELLYFIN_API_KEY: z.string().optional(),
  SUBSONIC_URL: z.string().url().optional(),
  SUBSONIC_USER: z.string().optional(),
  SUBSONIC_TOKEN: z.string().optional(),

  // Öneri motoru (Spotify /recommendations kapatıldı — docs/02 § 4)
  LASTFM_API_KEY: z.string().optional(),

  // Çalışma zamanı
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error']).default('info'),
  METRICS_PORT: z.coerce.number().int().positive().default(9090),
  SENTRY_DSN: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

export class ConfigError extends Error {
  constructor(readonly issues: readonly string[]) {
    super(`Yapılandırma hatalı:\n  - ${issues.join('\n  - ')}`);
    this.name = 'ConfigError';
  }
}

/** Ham ortamı doğrular; hatalıysa okunabilir bir mesajla `ConfigError` fırlatır. */
export function loadEnv(raw: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ConfigError(
      parsed.error.issues.map((i) => `${i.path.join('.') || '(kök)'}: ${i.message}`),
    );
  }
  return parsed.data;
}

/**
 * Sync Mode için Spotify yapılandırmasının eksiksiz olup olmadığı.
 * Eksikse bot çalışır ama Sync devre dışı kalır ve kullanıcıya bunu söyler.
 */
export function isSpotifyConfigured(env: Env): boolean {
  return (
    env.SPOTIFY_CLIENT_ID !== undefined &&
    env.SPOTIFY_CLIENT_SECRET !== undefined &&
    env.SPOTIFY_REDIRECT_URI !== undefined &&
    env.SPOTIFY_TOKEN_ENC_KEY !== undefined
  );
}

/** Etkinleştirilmiş opt-in kaynaklar için açılışta basılacak uyarılar. */
export function optInWarnings(env: Env): readonly string[] {
  return env.SOURCES.filter((s): s is (typeof OPT_IN_SOURCES)[number] =>
    (OPT_IN_SOURCES as readonly string[]).includes(s),
  ).map(
    (s) =>
      `'${s}' kaynağı etkin. Kullanım koşullarına uygunluk ve doğabilecek ` +
      `hukuki sorumluluk operatöre aittir (docs/04-ses-kaynagi-ve-hukuk.md).`,
  );
}
