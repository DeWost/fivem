import { describe, expect, it } from 'vitest';
import { ConfigError, isSpotifyConfigured, loadEnv, optInWarnings } from './index.js';

const MINIMAL = {
  DISCORD_TOKEN: 'token',
  DISCORD_APPLICATION_ID: '123',
  LAVALINK_PASSWORD: 'secret',
  DATABASE_URL: 'postgres://cadence:cadence@127.0.0.1:5432/cadence',
  REDIS_URL: 'redis://127.0.0.1:6379',
} as const;

const key32 = Buffer.alloc(32, 7).toString('base64');

describe('loadEnv', () => {
  it('asgari yapılandırmayı kabul eder ve varsayılanları doldurur', () => {
    const env = loadEnv({ ...MINIMAL });
    expect(env.LAVALINK_PORT).toBe(2333);
    expect(env.LAVALINK_SECURE).toBe(false);
    expect(env.SOURCES).toEqual(['local-library']);
    expect(env.LOG_LEVEL).toBe('info');
  });

  it('eksik zorunlu değişkeni okunabilir mesajla reddeder', () => {
    // Yarı yapılandırılmış bot saatler sonra sessizce bozulur; hatayı
    // ilk saniyede almak gerekir.
    expect(() => loadEnv({ ...MINIMAL, DISCORD_TOKEN: '' })).toThrow(ConfigError);
    try {
      loadEnv({ ...MINIMAL, DISCORD_TOKEN: '' });
    } catch (error) {
      expect((error as ConfigError).issues.join()).toContain('DISCORD_TOKEN');
    }
  });

  it('SOURCES listesini ayrıştırır ve boşlukları temizler', () => {
    const env = loadEnv({ ...MINIMAL, SOURCES: 'local-library, jellyfin ,, subsonic' });
    expect(env.SOURCES).toEqual(['local-library', 'jellyfin', 'subsonic']);
  });

  it('LAVALINK_SECURE değerini boolean’a çevirir', () => {
    expect(loadEnv({ ...MINIMAL, LAVALINK_SECURE: 'true' }).LAVALINK_SECURE).toBe(true);
  });

  it('geçersiz DATABASE_URL’i reddeder', () => {
    expect(() => loadEnv({ ...MINIMAL, DATABASE_URL: 'buradasi-url-degil' })).toThrow(ConfigError);
  });

  it('32 bayt olmayan şifreleme anahtarını reddeder', () => {
    expect(() =>
      loadEnv({ ...MINIMAL, SPOTIFY_TOKEN_ENC_KEY: Buffer.alloc(16).toString('base64') }),
    ).toThrow(ConfigError);
  });

  it('32 baytlık base64 anahtarı kabul eder', () => {
    expect(() => loadEnv({ ...MINIMAL, SPOTIFY_TOKEN_ENC_KEY: key32 })).not.toThrow();
  });
});

describe('isSpotifyConfigured', () => {
  it('Spotify eksikse false döner — bot çalışır, Sync devre dışı kalır', () => {
    expect(isSpotifyConfigured(loadEnv({ ...MINIMAL }))).toBe(false);
  });

  it('dördü de varsa true döner', () => {
    const env = loadEnv({
      ...MINIMAL,
      SPOTIFY_CLIENT_ID: 'id',
      SPOTIFY_CLIENT_SECRET: 'secret',
      SPOTIFY_REDIRECT_URI: 'http://localhost:3000/callback/spotify',
      SPOTIFY_TOKEN_ENC_KEY: key32,
    });
    expect(isSpotifyConfigured(env)).toBe(true);
  });

  it('yarım yapılandırmayı yapılandırılmış saymaz', () => {
    const env = loadEnv({ ...MINIMAL, SPOTIFY_CLIENT_ID: 'id' });
    expect(isSpotifyConfigured(env)).toBe(false);
  });
});

describe('optInWarnings', () => {
  it('güvenli varsayılan kümede uyarı üretmez', () => {
    expect(optInWarnings(loadEnv({ ...MINIMAL, SOURCES: 'local-library,jellyfin' }))).toEqual([]);
  });

  it('riskli kaynak etkinleştirildiğinde sorumluluğu açıkça yazar', () => {
    const warnings = optInWarnings(
      loadEnv({ ...MINIMAL, SOURCES: 'local-library,youtube-lavasrc' }),
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('youtube-lavasrc');
    expect(warnings[0]).toContain('operatöre aittir');
  });
});
