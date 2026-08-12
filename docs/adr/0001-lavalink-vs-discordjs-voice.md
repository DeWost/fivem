# ADR 0001 — Ses motoru: Lavalink v4 (`@discordjs/voice` yerine)

**Durum:** Kabul edildi · **Tarih:** 2026-08

## Bağlam

Botun Discord ses kanalına Opus paketi basması gerekiyor. İki yol var:

1. **Süreç içi:** `@discordjs/voice` + `prism-media`/ffmpeg — ses işleme bot sürecinde.
2. **Harici düğüm:** **Lavalink v4** — ayrı bir JVM süreci sesi taşır, bot yalnızca kontrol mesajı gönderir.

Kararı belirleyen olay: **2 Mart 2026'da Discord tüm ses kanallarında DAVE (uçtan uca şifreleme) zorunlu hale getirdi.** DAVE desteklemeyen her istemci ve bot sesten düştü. `@discordjs/voice` gönderim tarafını `@snazzah/davey` ile destekliyor, ancak `davey` pakette yalnızca dev-dependency olarak tanımlı — üretim kurulumlarında sessizce eksik kalabiliyor; alma (receive) tarafında ise bilinen bozukluklar var. Lavalink DAVE destekli sürümünü yayınladı ve DAVE'i tek bir yerde çözüyor.

## Karar

**Lavalink v4**, DAVE destekli sürüme pinlenmiş olarak; istemci `lavalink-client`. Eklentiler: LavaSrc (metadata), LavaLyrics, SponsorBlock.

## Gerekçe

- **Protokol riski tek yerde toplanır.** Discord ses protokolünü yine değiştirirse (DAVE'in gösterdiği gibi değiştiriyor), bizim tarafta yapılacak iş bir imaj sürümü güncellemesi. Süreç içi çözümde bu, kendi ses yolumuzu yeniden yazmak demek.
- **Bot restart'ı müziği kesmez.** Lavalink v4 session resume ile oynatma devam eder; deploy sırasında kimse sessizliğe düşmez.
- **Node event loop'u korunur.** Opus encode ve resample JVM'de; kart render'ı ve komut yanıtları ses tarafından etkilenmez.
- **Kalite kontrolleri hazır.** `opusEncodingQuality`, `resamplingQuality`, seek ghosting, non-allocating frame buffer — [`05`](../05-ses-kalitesi.md)'teki bütçe doğrudan yapılandırmayla karşılanıyor.
- **Ölçeklenme.** Çoklu node, failover, guild bazlı dağıtım hazır geliyor.

## Sonuçlar

**Kabul ettiklerimiz:**
- Ek bir servis (JVM) çalıştırmak gerekiyor → `docker-compose` zorunlu, bellek ayak izi artıyor.
- Lavalink + `lavalink-client` + DAVE **sürüm uyum matrisi** kritik. Faz 0'ın ilk işi bu üçlünün birlikte çalıştığını doğrulamak.
- Ses işleme üzerindeki düşük seviye kontrol Lavalink'in sunduğuyla sınırlı.

**Geri dönüş maliyeti:** Yüksek. Ses yolu değişirse `apps/bot/src/player/` katmanı yeniden yazılır. Bu yüzden player erişimi tek bir adaptör arkasında tutulur, kod tabanına dağıtılmaz.
