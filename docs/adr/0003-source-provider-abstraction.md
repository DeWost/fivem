# ADR 0003 — Kaynak sağlayıcı soyutlaması

**Durum:** Kabul edildi · **Tarih:** 2026-08

## Bağlam

Sesin nereden geleceği ([`04`](../04-ses-kaynagi-ve-hukuk.md)) tek bir doğru cevabı olan bir soru değil. Dört senaryo var ve seçim **operatöre** ait — çünkü hukuki sorumluluk da operatöre ait. Ayrıca bu manzara oynak: Spotify uçları kapatıyor (Kasım 2024), Discord protokol değiştiriyor (Mart 2026), YouTube tarafı botları kapatıyor (2021). Bugün doğru olan kaynak yarın kaybolabilir.

Kaynak seçimini kod tabanına yaymak, her değişimde her yeri elden geçirmek demek.

## Karar

Tüm kaynaklar tek bir arayüzün arkasında:

```ts
export interface SourceProvider {
  readonly id: string;
  readonly capabilities: {
    seek: boolean;
    exactMatch: boolean;
    maxBitrateKbps: number;
    formats: readonly string[];
    requiresOptIn: boolean;
  };
  canHandle(query: TrackQuery): boolean;
  search(query: TrackQuery, limit: number): Promise<TrackCandidate[]>;
  resolve(candidate: TrackCandidate): Promise<PlayableRef>;
}
```

Sağlayıcılar çalışma zamanında yapılandırmadan kaydedilir. Eşleştirme motoru ([`04 §6`](../04-ses-kaynagi-ve-hukuk.md#6-eşleştirme-motoru)) sağlayıcıdan bağımsızdır: adaylar hangi kaynaktan gelirse gelsin aynı ISRC/başlık/süre skorlamasından geçer.

Varsayılan aktif küme: `local-library`, `jellyfin`. Diğerleri opt-in; `requiresOptIn: true` olanlar açılırken çalışma zamanında uyarı gösterir.

## Gerekçe

- **Hukuki sorumluluğu yapılandırmaya taşır.** Kod hiçbir kaynağı dayatmaz; riskli olanlar varsayılanda kapalı ve açıkça işaretli.
- **Senaryolar bir arada yaşar.** A, B ve (deneysel) C aynı mimaride; D ise ses yolunu hiç kullanmadığı için bu arayüzün dışında, ayrı bir katman olarak durur.
- **Değişime dayanıklı.** Bir kaynak kaybolduğunda tek bir dosya düşer, çağrı yerleri değişmez.
- **Test edilebilirlik.** Sahte sağlayıcıyla eşleştirme motoru ağ olmadan test edilir.

## Sonuçlar

**Kabul ettiklerimiz:**
- Fazladan bir soyutlama katmanı; tek kaynaklı bir bot için gereksiz görünür.
- `capabilities` alanı dürüst doldurulmazsa (örn. `exactMatch` yalanı) eşleştirme kalitesi sessizce düşer → sağlayıcı ekleme kontrol listesi gerekiyor.
- Kullanıcı deneyimi kaynağa göre değişir (seek yapamayan bir kaynakta `/ileri` çalışmaz) → UI `capabilities`'i okuyup ilgili kontrolleri devre dışı bırakmalı.

**Geri dönüş maliyeti:** Yok denecek kadar az — soyutlamayı kaldırmak her zaman mümkün, sonradan eklemek pahalı.
