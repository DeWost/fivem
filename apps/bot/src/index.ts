/**
 * Cadence bot giriş noktası.
 *
 * Sıra önemli: yapılandırma doğrulanmadan hiçbir bağlantı açılmaz. Yarı
 * yapılandırılmış bir müzik botu saatler sonra ses kanalında sessizce bozulur;
 * hatayı ilk saniyede almak gerekir.
 */

import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js';
import pino from 'pino';

import { loadEnv, isSpotifyConfigured, optInWarnings, ConfigError } from '@cadence/config';
import { LocalLibraryProvider, SourceRegistry } from '@cadence/sources';

import { commands } from './commands/index.js';
import { LavalinkEngine } from './player/audio-engine.js';

function main(): void {
  let env;
  try {
    env = loadEnv();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }

  const log = pino({ level: env.LOG_LEVEL });

  for (const warning of optInWarnings(env)) log.warn(warning);
  if (!isSpotifyConfigured(env)) {
    log.warn(
      'Spotify yapılandırılmadı — /sync devre dışı. Bot çalışmaya devam eder. ' +
        'Gerekli değişkenler için .env.example dosyasına bakın.',
    );
  }

  const sources = new SourceRegistry();
  if (env.SOURCES.includes('local-library')) {
    sources.register(new LocalLibraryProvider({ path: env.LOCAL_LIBRARY_PATH }));
  }
  // TODO(Faz 0): jellyfin ve diğer opt-in sağlayıcıları kaydet.

  const engine = new LavalinkEngine({
    host: env.LAVALINK_HOST,
    port: env.LAVALINK_PORT,
    password: env.LAVALINK_PASSWORD,
    secure: env.LAVALINK_SECURE,
  });
  log.info({ endpoint: engine.endpoint }, 'Lavalink hedefi');

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildVoiceStates,
      // Rich Presence fallback'i için: OAuth bağlamamış kullanıcıların
      // Spotify etkinliğinden pozisyon türetilir (docs/02-urun-spec.md § 1).
      GatewayIntentBits.GuildPresences,
    ],
  });

  const registry = new Map(commands.map((c) => [c.data.name, c]));

  client.once(Events.ClientReady, (ready) => {
    log.info(
      { user: ready.user.tag, guilds: ready.guilds.cache.size, commands: registry.size },
      'Cadence hazır',
    );
    // TODO(Faz 0): komutları kaydet (DISCORD_DEV_GUILD_ID varsa guild'e, yoksa global).
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    const command = registry.get(interaction.commandName);
    if (command === undefined) return;
    try {
      await command.execute(interaction);
    } catch (error) {
      log.error({ err: error, command: interaction.commandName }, 'Komut hata verdi');
      const message = 'Komut çalışırken bir şeyler ters gitti. Tekrar dener misin?';
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ content: message, flags: MessageFlags.Ephemeral });
      } else {
        await interaction.reply({ content: message, flags: MessageFlags.Ephemeral });
      }
    }
  });

  // Graceful shutdown — docs/03-mimari.md § "Ölçeklenme".
  // Lavalink session'ı resume'a bırakılır; oynatma restart'ta kesilmez.
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      log.info({ signal }, 'Kapanıyor');
      void client.destroy().finally(() => process.exit(0));
    });
  }

  void client.login(env.DISCORD_TOKEN);
}

main();
