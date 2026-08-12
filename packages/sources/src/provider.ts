/**
 * Kaynak sağlayıcı soyutlaması — docs/adr/0003-source-provider-abstraction.md.
 *
 * Sesin nereden geleceği tek doğru cevabı olan bir soru değildir ve seçim
 * operatöre aittir, çünkü hukuki sorumluluk da operatöre aittir. Tüm kaynaklar
 * bu arayüzün arkasında durur; eşleştirme motoru hangi sağlayıcıdan geldiğine
 * bakmadan tüm adayları aynı skorlamadan geçirir.
 */

import type { PlayableRef, TrackCandidate, TrackQuery } from '@cadence/core';

export interface SourceCapabilities {
  readonly seek: boolean;
  /** ISRC ile birebir eşleştirebiliyor mu. Yanlış beyan edilirse eşleştirme kalitesi sessizce düşer. */
  readonly exactMatch: boolean;
  readonly maxBitrateKbps: number;
  readonly formats: readonly string[];
  /** true ise yapılandırmada açıkça etkinleştirilmeli ve açılırken uyarı gösterilir. */
  readonly requiresOptIn: boolean;
}

export interface SourceProvider {
  readonly id: string;
  readonly capabilities: SourceCapabilities;
  canHandle(query: TrackQuery): boolean;
  search(query: TrackQuery, limit: number): Promise<TrackCandidate[]>;
  resolve(candidate: TrackCandidate): Promise<PlayableRef>;
}

/** Opt-in bir kaynak etkinleştirildiğinde operatöre gösterilecek uyarı. */
export interface OptInWarning {
  readonly sourceId: string;
  readonly message: string;
}

export class SourceRegistry {
  readonly #providers = new Map<string, SourceProvider>();

  register(provider: SourceProvider): void {
    this.#providers.set(provider.id, provider);
  }

  get(id: string): SourceProvider | undefined {
    return this.#providers.get(id);
  }

  /** Sorguyu ele alabilecek sağlayıcılar, kayıt sırasıyla. */
  handlersFor(query: TrackQuery): readonly SourceProvider[] {
    return [...this.#providers.values()].filter((p) => p.canHandle(query));
  }

  all(): readonly SourceProvider[] {
    return [...this.#providers.values()];
  }

  /** Etkin sağlayıcılar arasında opt-in gerektirenler için uyarı listesi. */
  optInWarnings(): readonly OptInWarning[] {
    return this.all()
      .filter((p) => p.capabilities.requiresOptIn)
      .map((p) => ({
        sourceId: p.id,
        message:
          `'${p.id}' kaynağı açıkça etkinleştirildi. Bu kaynağın kullanım ` +
          `koşullarına uygunluğu ve doğabilecek hukuki sorumluluk operatöre aittir.`,
      }));
  }
}
