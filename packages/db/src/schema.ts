/**
 * Kalıcı şema (Postgres / Drizzle).
 *
 * Redis anlık durumu tutar (çalan kuyruk, oturum), Postgres kalıcı olanı:
 * playlist'ler, çalma geçmişi, öğrenilmiş eşleşmeler ve ölçülmüş loudness.
 */

import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

/** Sunucu bazlı ayarlar — docs/02-urun-spec.md § 6. */
export const guilds = pgTable('guilds', {
  id: text('id').primaryKey(),
  djRoleId: text('dj_role_id'),
  voteThresholdPct: integer('vote_threshold_pct').notNull().default(50),
  stayConnected: boolean('stay_connected').notNull().default(false),
  emptyLeaveSeconds: integer('empty_leave_seconds').notNull().default(180),
  theme: text('theme').notNull().default('dark'),
  accentOverride: text('accent_override'),
  defaultVolume: integer('default_volume').notNull().default(100),
  loudnessNormalization: boolean('loudness_normalization').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Spotify bağlantısı.
 *
 * Refresh token **at-rest şifreli** saklanır (AES-256-GCM, SPOTIFY_TOKEN_ENC_KEY).
 * `/spotify kes` bu satırı ve kullanıcının dinleme geçmişini siler.
 */
export const spotifyLinks = pgTable('spotify_links', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  spotifyUserId: text('spotify_user_id').notNull(),
  refreshTokenEnc: text('refresh_token_enc').notNull(),
  /** AES-GCM için başlatma vektörü; token ile birlikte saklanır. */
  refreshTokenIv: text('refresh_token_iv').notNull(),
  scopes: text('scopes').array().notNull(),
  isPremium: boolean('is_premium').notNull().default(false),
  linkedAt: timestamp('linked_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Çözülmüş parçaların kanonik kaydı.
 * `trackKey` ISRC varsa ondan, yoksa normalize başlık+sanatçıdan türetilir.
 */
export const tracks = pgTable(
  'tracks',
  {
    id: text('id').primaryKey(),
    trackKey: text('track_key').notNull(),
    title: text('title').notNull(),
    artists: text('artists').array().notNull(),
    album: text('album'),
    durationMs: integer('duration_ms').notNull(),
    isrc: text('isrc'),
    artworkUrl: text('artwork_url'),
    sourceId: text('source_id').notNull(),
    identifier: text('identifier').notNull(),
    quality: jsonb('quality'),
  },
  (t) => [
    index('tracks_track_key_idx').on(t.trackKey),
    index('tracks_isrc_idx').on(t.isrc),
    uniqueIndex('tracks_source_identifier_idx').on(t.sourceId, t.identifier),
  ],
);

/**
 * Öğrenilmiş eşleşmeler — docs/04-ses-kaynagi-ve-hukuk.md § 6.
 *
 * Onaylanan ve reddedilen eşleşmeler burada kalır; aynı parça bir daha
 * aranmaz ve kullanıcının manuel düzeltmesi kalıcı olur.
 */
export const trackMatches = pgTable(
  'track_matches',
  {
    /** Spotify tarafındaki kaynak anahtar (genellikle `isrc:...`). */
    sourceKey: text('source_key').notNull(),
    sourceId: text('source_id').notNull(),
    trackId: text('track_id').notNull().references(() => tracks.id, { onDelete: 'cascade' }),
    score: doublePrecision('score').notNull(),
    /** Kullanıcı onayladıysa true, reddettiyse false, otomatikse null. */
    confirmedByUser: boolean('confirmed_by_user'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.sourceKey, t.sourceId] })],
);

export const playlists = pgTable(
  'playlists',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    /** Sunucuya özel playlist ise dolu; kişiselse null. */
    guildId: text('guild_id').references(() => guilds.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    isPrivate: boolean('is_private').notNull().default(false),
    /** Spotify'dan içe aktarıldıysa kaynak URL. */
    importedFrom: text('imported_from'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('playlists_owner_name_idx').on(t.ownerId, t.name)],
);

/**
 * Playlist içeriği.
 *
 * `trackId` null olabilir: Spotify içe aktarımı **lazy resolve** eder — metadata
 * hemen kaydedilir, kaynak eşleştirmesi ilk çalınışta yapılır.
 */
export const playlistItems = pgTable(
  'playlist_items',
  {
    playlistId: text('playlist_id').notNull().references(() => playlists.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    trackId: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
    pendingQuery: jsonb('pending_query'),
    addedBy: text('added_by').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.playlistId, t.position] })],
);

/** Çalma geçmişi — istatistikler ve Wrapped bunun üstünde çalışır. */
export const playHistory = pgTable(
  'play_history',
  {
    id: text('id').primaryKey(),
    guildId: text('guild_id').notNull().references(() => guilds.id, { onDelete: 'cascade' }),
    trackId: text('track_id').notNull().references(() => tracks.id, { onDelete: 'cascade' }),
    requestedBy: text('requested_by').notNull(),
    /** Sync Mode ile geldiyse kaynak kullanıcı. */
    syncedFrom: text('synced_from'),
    playedAt: timestamp('played_at', { withTimezone: true }).notNull().defaultNow(),
    /** Gerçekte ne kadar dinlendi — atlanan parçalar istatistiği şişirmesin. */
    listenedMs: integer('listened_ms').notNull().default(0),
  },
  (t) => [
    index('play_history_guild_played_idx').on(t.guildId, t.playedAt),
    index('play_history_track_idx').on(t.trackId),
  ],
);

/**
 * Ölçülmüş loudness — docs/05-ses-kalitesi.md § 5.
 * Ölçüm pahalıdır ve parça başına bir kez yapılır.
 */
export const loudnessCache = pgTable('loudness_cache', {
  trackId: text('track_id').primaryKey().references(() => tracks.id, { onDelete: 'cascade' }),
  integratedLufs: doublePrecision('integrated_lufs').notNull(),
  truePeakDb: doublePrecision('true_peak_db').notNull(),
  /** −14 LUFS hedefine göre uygulanacak kazanç; true peak'e göre kırpılmış. */
  gainDb: doublePrecision('gain_db').notNull(),
  measuredAt: timestamp('measured_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Kuyruk mutasyon günlüğü — Redis anlık görüntüsünün kalıcı yedeği. */
export const queueEvents = pgTable(
  'queue_events',
  {
    id: text('id').primaryKey(),
    guildId: text('guild_id').notNull().references(() => guilds.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    event: jsonb('event').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('queue_events_guild_seq_idx').on(t.guildId, t.seq)],
);
