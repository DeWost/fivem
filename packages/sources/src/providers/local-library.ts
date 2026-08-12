/**
 * Yerel kütüphane sağlayıcısı — varsayılan olarak açık olan iki kaynaktan biri.
 *
 * Operatörün kendi sahip olduğu dosyaları çalar; hiçbir gri alan yoktur
 * (docs/04-ses-kaynagi-ve-hukuk.md, Senaryo B).
 *
 * Faz 0 kapsamı: dizin taraması, etiketlerden ISRC/süre okuma, bellekte indeks.
 */

import type { PlayableRef, TrackCandidate, TrackQuery } from '@cadence/core';
import type { SourceCapabilities, SourceProvider } from '../provider.js';

export interface LocalLibraryOptions {
  /** Taranacak kök dizin. */
  readonly path: string;
}

export class LocalLibraryProvider implements SourceProvider {
  readonly id = 'local-library';

  readonly capabilities: SourceCapabilities = {
    seek: true,
    // Etiketlerde ISRC varsa birebir eşleşme mümkün; indeks bunu okur.
    exactMatch: true,
    // Kayıpsız dosyalar için üst sınır zincirin kendisi değil, Discord'dur.
    maxBitrateKbps: 1411,
    formats: ['flac', 'alac', 'wav', 'ogg', 'opus', 'mp3', 'm4a'],
    requiresOptIn: false,
  };

  constructor(private readonly options: LocalLibraryOptions) {}

  canHandle(query: TrackQuery): boolean {
    // Yerel kütüphane URL sorgularını ele almaz, yalnızca metin/metadata.
    return query.raw === undefined || !/^https?:\/\//i.test(query.raw);
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async search(_query: TrackQuery, _limit: number): Promise<TrackCandidate[]> {
    // TODO(Faz 0): `options.path` altındaki indeksi tara ve aday döndür.
    // Eşleştirme skorlaması burada yapılmaz — pickBest() adayları alır.
    void this.options;
    return [];
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async resolve(candidate: TrackCandidate): Promise<PlayableRef> {
    // Yerel dosyada identifier doğrudan dosya yoludur; Lavalink onu okur.
    return { identifier: candidate.identifier, seekable: true };
  }
}
