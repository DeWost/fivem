/**
 * Slash komut tanımları — docs/02-urun-spec.md.
 *
 * Faz 0'da yalnızca iskelet: adlar, parametreler ve yetki sınırları gerçek,
 * işleyiciler henüz boş. Komut yüzeyini erken sabitlemek, kullanıcıya
 * gösterilen dilin dokümanla aynı kalmasını sağlıyor.
 */

import { MessageFlags, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';

export interface Command {
  readonly data: ReturnType<typeof SlashCommandBuilder.prototype.toJSON>;
  execute(interaction: ChatInputCommandInteraction): Promise<void>;
}

function notImplemented(name: string) {
  return async (interaction: ChatInputCommandInteraction): Promise<void> => {
    await interaction.reply({
      content: `\`/${name}\` henüz uygulanmadı — yol haritası için docs/07-yol-haritasi.md.`,
      flags: MessageFlags.Ephemeral,
    });
  };
}

const cal: Command = {
  data: new SlashCommandBuilder()
    .setName('cal')
    .setDescription('Bir parça veya URL çal')
    .addStringOption((o) =>
      o.setName('sorgu').setDescription('Arama metni veya bağlantı').setRequired(true),
    )
    .addBooleanOption((o) =>
      o.setName('siradaki').setDescription('Kuyruğun başına ekle'),
    )
    .toJSON(),
  execute: notImplemented('cal'),
};

const sync: Command = {
  data: new SlashCommandBuilder()
    .setName('sync')
    .setDescription('Bir kullanıcının Spotify dinlemesine odayı hizala')
    .addUserOption((o) =>
      o.setName('kullanici').setDescription('Kaynak dinleyici').setRequired(true),
    )
    .addStringOption((o) =>
      o
        .setName('mod')
        .setDescription('Sesin nereden çıkacağı')
        .addChoices(
          { name: 'oda — ses kanalından (herkes duyar)', value: 'oda' },
          { name: 'premium — herkesin kendi Spotify’ı (320k, transcode yok)', value: 'premium' },
          { name: 'ikisi — hibrit', value: 'ikisi' },
        ),
    )
    .toJSON(),
  execute: notImplemented('sync'),
};

const kuyruk: Command = {
  data: new SlashCommandBuilder()
    .setName('kuyruk')
    .setDescription('Kuyruğu göster')
    .addIntegerOption((o) => o.setName('sayfa').setDescription('Sayfa numarası').setMinValue(1))
    .toJSON(),
  execute: notImplemented('kuyruk'),
};

const simdiCaliyor: Command = {
  data: new SlashCommandBuilder()
    .setName('simdi-caliyor')
    .setDescription('Çalar kartını yeniden gönder')
    .toJSON(),
  execute: notImplemented('simdi-caliyor'),
};

export const commands: readonly Command[] = [cal, sync, kuyruk, simdiCaliyor];
