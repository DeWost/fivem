# 07 — Yol Haritası

Her fazın tek bir **kanıtlanabilir** çıktısı var. "Bitti" kriteri gösterilebilir olmalı; "kod yazıldı" bir kriter değildir.

---

## Faz 0 — İskelet · *"ses çıkıyor"*

**Kapsam**
- pnpm + Turborepo monorepo, tip düzeni, env doğrulama
- `infra/docker-compose.yml`: Lavalink v4 (DAVE destekli sürüme **pinlenmiş**) + Postgres + Redis
- Bot bağlanıyor, `/cal` tek kaynakla (`local-library`) çalışıyor
- Düz embed (kart yok), temel kuyruk

**Bitti kriteri**
> Bir ses kanalına girip `/cal` yazınca yerel bir FLAC çalıyor ve 10 dakika boyunca kesilmiyor.

**Riskler:** DAVE'li Lavalink sürümü + `lavalink-client` uyum matrisi. Faz 0'ın ilk işi bu ikilinin birlikte çalıştığını doğrulamak — çalışmazsa geri kalan her şey anlamsız.

---

## Faz 1 — Deneyim · *"gerçek bir çalar"*

**Kapsam**
- Satori renderer, çalar kartı, LRU önbellek, worker thread
- Components V2 kabuğu, çalışan kontrol butonları, StringSelect
- Kuyruk komutlarının tamamı, event-sourced mutasyonlar, `/geri-al`
- Rate-limit disiplini (tek kalıcı mesaj, 5 sn bucket)
- Postgres şeması + playlist CRUD

**Bitti kriteri**
> Kart 5 saniyede bir kendini güncelliyor, butonlar çalışıyor, Discord rate limit uyarısı **hiç** alınmıyor, render p95 < 120 ms.

**Riskler:** Satori'nin CSS alt kümesi tasarımı kısıtlayabilir → kart tasarımı erken prototiplensin.

---

## Faz 2 — Sync & Kütüphane · *"senin dinlediğin, odada"*

**Kapsam**
- Spotify OAuth, token şifreleme, `/spotify baglan`
- **Sync Engine**: yoklama döngüsü, drift denetleyici, histerezis, RTT tahmini
- **Eşleştirme motoru**: ISRC skorlaması, eşik sistemi, aday seçim kartı, `track_matches` kalıcılığı
- Spotify playlist içe aktarma (lazy resolve)
- Rich Presence fallback

**Bitti kriteri**
> `/sync @kullanıcı` sonrası kaynak kişi Spotify'da şarkı değiştirdiğinde oda 5 saniye içinde aynı parçaya geçiyor; ölçülen drift p95 < 1500 ms; ISRC'si olan parçalarda eşleştirme doğruluğu > %98.

**Riskler:** Spotify rate limit; eşleştirme yanlış parça çalarsa güven kaybı → eşik sistemi ve kullanıcı düzeltmesi bu fazda zorunlu, sonraya bırakılamaz.

---

## Faz 3 — Hi-Fi & Listen Along · *"kalite iddiası kanıtlanıyor"*

**Kapsam**
- Opus/Lavalink tuning, tek transcode doğrulaması
- EBU R128 loudness normalizasyonu + `loudness_cache`
- Gapless / crossfade
- Kalite rozeti (ölçüm tabanlı) + kanal bitrate uyarısı
- **Senaryo D — Listen Along**: `/sync mod:premium`, üyelerin kendi Spotify'ını hizalama, hibrit katman geçişi
- Prometheus metrikleri, kalite doğrulama testleri ([`05 §9`](05-ses-kalitesi.md#9-doğrulama))

**Bitti kriteri**
> `cadence_transcode_steps` her parçada 1; ardışık 20 parçanın LUFS'u −14 ± 1; parça geçişinde gap < 50 ms; Premium bağlı bir üye kartta düğmeye basınca kendi Spotify'ında aynı saniyeden 320 kbps dinliyor.

**Riskler:** Listen Along cihaz senkronunda 200–500 ms sapma kabul edilmeli; "mükemmel hizalama" vaat edilmemeli.

---

## Faz 4 — Ölçek & Cila

**Kapsam**
- Sharding, çoklu Lavalink node, failover
- Smart Autoplay (Last.fm → ListenBrainz → yerel co-occurrence)
- Sözler (LavaLyrics) + karaoke vurgusu
- İstatistikler ve `/wrapped`
- Web dashboard (Next.js, Redis pub/sub üzerinden canlı kuyruk)
- Sentry, sağlık uçları, dağıtım dokümanı

**Bitti kriteri**
> Bir Lavalink node'u öldürüldüğünde oynatma < 3 sn'de diğerine taşınıyor ve kullanıcı fark etmiyor.

---

## Sıralama gerekçesi

Sync (Faz 2), Hi-Fi'dan (Faz 3) **önce** geliyor. Sebep: Sync projenin farklılaştığı yer — o çalışmıyorsa proje sıradan bir müzik botu, ne kadar iyi ses verirse versin. Kalite ise ancak çalan bir şey varken anlamlı.

Listen Along (Senaryo D) bilerek Faz 3'te: Sync Engine'in zamanlama altyapısını ve OAuth'u yeniden kullanır, önce onların oturması gerekir.

## Kapsam dışı (şimdilik)

Sesli komut/STT · video · TTS · çok dilli arayüz · mobil uygulama · kamu botu olarak barındırma ve ona bağlı premium/ödeme katmanı.
