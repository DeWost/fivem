# Cadence

> Discord'daki ortak dinleme odası.

Cadence bir "link at, çalsın" botu değil. Spotify'da **ne dinlediğini** okur, aynı parçayı sunucudaki odaya **saniyesi saniyesine hizalı** çalar, ve bunu Discord'un izin verdiği **en yüksek ses kalitesinde**, embed değil **gerçek bir çalar arayüzüyle** yapar.

```
┌──────────────────────────────────────────────────────────┐
│  ███████  Blinding Lights                    ⟨ FLAC ⟩    │
│  ███████  The Weeknd · After Hours                       │
│  ███████                                                 │
│  ─────────────●────────────────────────  1:42 / 3:20     │
│  ⏮  ⏯  ⏭   🔀  🔁  ♡        sıradaki: Save Your Tears   │
└──────────────────────────────────────────────────────────┘
```

---

## Durum

**Faz 0 — tasarım ve iskelet.** Bu repo şu an bir vizyon dokümanı ve derlenen bir monorepo iskeletidir. Ne yapılacağı ve neden öyle yapılacağı `docs/` altında yazılıdır.

| | |
|---|---|
| ✅ Çalışıyor | Kuyruk (event-sourced), player state machine, Sync drift denetleyicisi, ISRC eşleştirme motoru, env doğrulama, kart render'ı — **88 test geçiyor**, `pnpm typecheck` temiz |
| 🚧 İskelet | Lavalink adaptörü, slash komut işleyicileri, Spotify istemcisi — arayüzler ve sınırlar gerçek, gövdeler `TODO(Faz N)` |
| ❌ Doğrulanmadı | **Canlı oynatma.** Bot token'ı, Spotify kimlik bilgileri ve gerçek bir Discord sunucusu olmadan ses testi yapılamaz; Faz 0'ın "ses çıkıyor" kriteri kendi ortamında doğrulanmalı |

Kart tasarımını hemen görmek için: `pnpm --filter @cadence/renderer render:sample` → `packages/renderer/out/`

## Üç sütun

| | |
|---|---|
| **Sync** | `/sync @kullanıcı` — botun, o kişinin Spotify'da çaldığı parçayı odada zaman hizalı çalması. Drift ölçülür ve düzeltilir. |
| **Hi-Fi** | Tek transcode politikası, Opus complexity 10, EBU R128 loudness normalizasyonu, gapless geçiş. Kartta gösterilen kalite rozeti pazarlama değil, ölçüm. |
| **Canvas** | Satori ile üretilen gerçek bir çalar kartı: kapaktan türetilen renk paleti, ilerleme çubuğu, kuyruk önizlemesi, çalışan kontrol butonları. |

## Dokümanlar

| Doküman | İçerik |
|---|---|
| [`docs/01-vizyon.md`](docs/01-vizyon.md) | Problem, konumlandırma, kime ne vaat ediyoruz |
| [`docs/02-urun-spec.md`](docs/02-urun-spec.md) | Özellikler, komut seti, UX akışları |
| [`docs/03-mimari.md`](docs/03-mimari.md) | Bileşenler, player state machine, ölçeklenme, gözlemlenebilirlik |
| [`docs/04-ses-kaynagi-ve-hukuk.md`](docs/04-ses-kaynagi-ve-hukuk.md) | **Önce bunu oku.** Sesin nereden geldiği, 4 senaryo, hukuk, eşleştirme motoru |
| [`docs/05-ses-kalitesi.md`](docs/05-ses-kalitesi.md) | "Yüksek kalite" iddiasının mühendislik karşılığı |
| [`docs/06-gorsel-katman.md`](docs/06-gorsel-katman.md) | Çalar kartı tasarımı, render bütçesi, Components V2 |
| [`docs/07-yol-haritasi.md`](docs/07-yol-haritasi.md) | Fazlar ve "bitti" kriterleri |
| [`docs/adr/`](docs/adr/) | Mimari kararlar ve gerekçeleri |

## Projeyi şekillendiren iki gerçek

1. **Spotify ses akıtmaz.** Web API ham audio stream vermez; Developer Policy tek kaynaktan eşzamanlı çok dinleyiciye yayını yasaklar. `librespot` ile bunu aşan **Spoticord kapandı**. Detay: [`docs/04`](docs/04-ses-kaynagi-ve-hukuk.md).
2. **2 Mart 2026'dan beri Discord seste E2EE (DAVE) zorunlu.** DAVE desteklemeyen tüm bot ve kütüphaneler sesten düştü. Cadence DAVE-native doğar: Lavalink v4'ün DAVE destekli sürümüne pinlenir.

Bu ikisi fikri öldürmüyor, **konumunu değiştiriyor**: "Spotify'ı çalan bot" değil, *"Spotify'a bağlanan senkron dinleme odası"*.

## Teknoloji

TypeScript (ESM, Node 22) · discord.js v14 + Components V2 · Lavalink v4 + LavaSrc/LavaLyrics · Satori + resvg · Postgres/Drizzle · Redis · pnpm + Turborepo

## Quickstart

```bash
pnpm install
pnpm typecheck && pnpm test                        # 88 test

cp .env.example .env                               # anahtarları doldur
docker compose -f infra/docker-compose.yml up -d   # lavalink + postgres + redis
pnpm dev
```

Gereksinimler: Node 22+, pnpm 10+, Docker.

## Yasal not

Cadence kendi başına hiçbir müzik kaynağı sağlamaz; **kaynak eklentileri operatörün seçimidir**. Varsayılan yapılandırma yalnızca operatörün sahibi olduğu yerel kütüphaneyi ve self-hosted medya sunucularını (Jellyfin/Navidrome/Subsonic) etkinleştirir. Diğer kaynaklar açıkça opt-in'dir ve açılırken çalışma zamanında uyarı gösterir. Spotify entegrasyonu yalnızca metadata, oynatma durumu ve resmî playback control için kullanılır. Sorumluluk operatöre aittir.

## Lisans

Henüz belirlenmedi.
