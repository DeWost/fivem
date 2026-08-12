# 01 — Vizyon

## Tek cümle

**Cadence, Discord'da birlikte müzik dinlemeyi gerçekten "birlikte" yapan bot: sen Spotify'da ne dinliyorsan, odadaki herkes aynı anda aynı yerinden duyar.**

---

## Problem

Discord müzik botlarının tamamı 2015'ten kalma bir zihniyetle çalışıyor: **kuyruk kutusu.** Birisi link atar, bot çalar, sıradaki. Bot pasif bir jukebox; kimse "birlikte dinliyoruz" hissetmiyor.

Üç ayrı boşluk var:

**1. Sosyal boşluk.** Rythm ve Groovy kapandıktan sonra (2021, YouTube ToS) yerlerine gelenler aynı jukebox modelini kopyaladı. Kimse şunu sormadı: insanlar zaten Spotify'da müzik dinliyor — bot neden onlardan kopuk bir kuyruk tutuyor? Dinlediğim şey neden odaya taşınamıyor?

**2. Kalite boşluk.** Neredeyse hiçbir bot ses zincirini ciddiye almıyor. Çift transcode, parçalar arası ses patlamaları, 96 kbps kanalda "hi-fi" iddiası. "Yüksek kalite" bir pazarlama cümlesi, ölçülen bir şey değil.

**3. Arayüz boşluk.** Herkes aynı sıkıcı embed'i çiziyor: kalın yazı başlık, ince yazı sanatçı, bazen bir emoji ilerleme çubuğu. Discord 2024'ten beri Components V2 ile gerçek kart düzenleri sunuyor, kimse kullanmıyor.

## Neden şimdi

**2 Mart 2026'da Discord ses kanallarında DAVE (uçtan uca şifreleme) zorunlu hale geldi.** DAVE desteklemeyen her bot ve kütüphane sesten düştü — Spoticord dahil. Alan bir gecede seyreldi ve mevcut botların çoğu yıllardır bakımsız kod tabanlarını bu protokole taşımak zorunda kaldı.

Sıfırdan, DAVE-native doğan bir bot için pencere şu an açık. Bir yıl sonra olmayacak.

## Konumlandırma

> Cadence bir müzik botu değil, bir **dinleme odası**.

Fark şurada: müzik botunda *bot* çalar, sen dinlersin. Dinleme odasında *biri* dinler, *oda* ona eşlik eder.

### Üç sütun

**Sync — "senin dinlediğin, odada."**
`/sync @kullanıcı` dediğinde bot o kişinin Spotify oynatmasına abone olur. Parça değiştiğinde oda değişir, duraklattığında oda durur, ileri sardığında oda hizalanır. Drift sürekli ölçülür; 1.5 saniyeyi aşarsa sessizce düzeltilir. Sen sadece müzik dinlersin — oda peşinden gelir.

Bunun bir üst hali: **Premium'u bağlı olan üyeler kendi Spotify uygulamalarında aynı parçayı aynı saniyede, kendi 320 kbps'inde duyar.** Aynı komut, iki kalite katmanı ([`04`](04-ses-kaynagi-ve-hukuk.md#senaryo-d)).

**Hi-Fi — ölçülen kalite, iddia edilen değil.**
Discord'un tavanı bellidir: Opus, 48 kHz stereo, kanal bitrate'i sunucu boost seviyesine göre 96k/128k/256k/384k. Cadence bu tavanı "lossless" diye pazarlamaz; tavana **kayıpsız yaklaşmayı** iş bilir: tek transcode, complexity 10, EBU R128 loudness hizalama, gapless geçiş. Ve kartta gösterdiği rozet gerçek zinciri söyler — kanal 96k'daysa "sunucuyu boost'la" der.

**Canvas — çalar, embed değil.**
Her parça için gerçek bir kart render edilir: kapaktan çıkarılan baskın renk arka planı ve vurguyu belirler, ilerleme çubuğu akar, sıradaki parça görünür, kontrol butonları çalışır, sözler karaoke gibi vurgulanır. Discord içinde bir çalar uygulaması hissi.

## Kime

| Kitle | Neden umursar |
|---|---|
| Arkadaş sunucuları (5–50 kişi) | "Ben ne dinliyorsam siz de dinleyin" tek komut |
| Oyun toplulukları (FiveM, RP sunucuları) | Oyun sırasında ortak fon müziği, DJ rolü, 24/7 mod |
| Küçük radyo / DJ sunucuları | Kalite zinciri, loudness hizalama, sıraya çok kişinin ekleyebilmesi |
| Kendi müzik kütüphanesi olanlar | Jellyfin/Navidrome/FLAC arşivini Discord'a bağlama — hiçbir gri alan olmadan |

## Ne değil

Sınırları baştan çizmek, sonra hayal kırıklığı yaşamaktan iyidir:

- **Spotify'ın korsan kopyası değil.** Bot Spotify'dan ses indirmez, DRM'e dokunmaz. Spotify beyindir, hoparlör değil.
- **Herkese açık büyük bir kamu botu olmayı hedeflemiyor.** Self-host öncelikli tasarlanır; kaynak seçimi ve sorumluluğu operatörde.
- **Ücretsiz müzik kaynağı sağlamaz.** Ne çalacağını sen yapılandırırsın.
- **Lossless vaat etmez.** Discord'un kodeği kayıplıdır; Cadence bunu gizlemez, ölçüp gösterir.

## İsim

Çalışma adı **Cadence** — müzikte bir ezgiyi çözüme götüren akor dizisi; aynı zamanda "tempo/ritim". Kısa, telaffuzu evrensel, `.gg` alan adı arayışına uygun.

Alternatifler: **Resona** · **Sonar** · **Nabız**

Marka vaadi: *"Ne dinliyorsan, oda da onu dinliyor."*

## Başarı ölçütleri

Faz sonlarında bunlara bakılır ([`07`](07-yol-haritasi.md)):

| Ölçüt | Hedef |
|---|---|
| Sync drift (p95) | < 1500 ms |
| Kaynak eşleştirme doğruluğu (ISRC'li) | > %98 |
| Kart render süresi (p95) | < 120 ms |
| Parça geçişinde sessizlik | < 200 ms (gapless modda 0) |
| Voice reconnect / 24 saat | < 1 |
