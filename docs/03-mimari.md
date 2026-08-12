# 03 — Mimari

## Bileşenler

```mermaid
flowchart LR
  subgraph Discord
    GW[Gateway]
    VC[Voice Channel<br/>DAVE / E2EE]
  end

  subgraph Cadence
    BOT["apps/bot<br/>discord.js v14 · sharded"]
    CORE["packages/core<br/>queue · state machine"]
    SRC["packages/sources<br/>providers · matcher"]
    RND["packages/renderer<br/>satori → resvg"]
    SYNC["Sync Engine<br/>drift controller"]
  end

  LL["Lavalink v4<br/>+ LavaSrc · LavaLyrics · SponsorBlock"]
  RD[(Redis<br/>live state · pub/sub)]
  PG[(Postgres<br/>playlists · history · matches)]
  SP[["Spotify Web API"]]
  MEDIA[["Kaynaklar<br/>local · jellyfin · subsonic"]]

  GW <--> BOT
  BOT --> CORE --> SRC --> MEDIA
  BOT --> RND
  BOT <--> LL
  LL --> VC
  SYNC <--> SP
  SYNC --> CORE
  SP -. "Listen Along (Senaryo D)" .-> Uyeler[["Üyelerin<br/>Spotify istemcileri"]]
  BOT <--> RD
  BOT <--> PG
```

**Neden Lavalink:** ses işleme JVM tarafında ayrı bir süreçte yaşar. Bot yeniden başlatıldığında müzik kesilmez (session resume), Opus encode Node event loop'unu bloklamaz ve **DAVE/E2EE karmaşıklığı tek bir yerde çözülür** — 2026 protokol geçişinde bu, bir imaj sürümü güncellemesine indirgenir. Gerekçe: [`adr/0001`](adr/0001-lavalink-vs-discordjs-voice.md).

---

## Player state machine

`packages/core/src/player-state.ts` — geçişler açıkça tanımlı, geçersiz geçiş hata fırlatır.

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> RESOLVING: PLAY_REQUESTED
    RESOLVING --> PLAYING: TRACK_RESOLVED
    RESOLVING --> IDLE: RESOLVE_FAILED / no candidate
    RESOLVING --> AMBIGUOUS: SCORE_BELOW_THRESHOLD
    AMBIGUOUS --> RESOLVING: USER_PICKED
    AMBIGUOUS --> IDLE: TIMEOUT
    PLAYING --> PAUSED: PAUSE
    PAUSED --> PLAYING: RESUME
    PLAYING --> RESOLVING: TRACK_ENDED / kuyrukta var
    PLAYING --> IDLE: TRACK_ENDED / kuyruk boş
    PLAYING --> STOPPED: STOP
    PAUSED --> STOPPED: STOP
    STOPPED --> [*]
```

| Geçiş | Yayılan olay | Yan etki |
|---|---|---|
| `→ RESOLVING` | `player.resolving` | Kartta yükleme durumu |
| `→ PLAYING` | `player.trackStart` | Kart render + `play_history` kaydı |
| `→ AMBIGUOUS` | `player.ambiguous` | Aday seçim menüsü, 60 sn timeout |
| `PLAYING → PAUSED` | `player.paused` | Kart dondurulur, edit döngüsü durur |
| `→ IDLE` | `player.idle` | Boş-çıkış sayacı başlar |

State makinesi **saf**tır: Discord'a, Lavalink'e veya DB'ye dokunmaz. Yan etkiler olay dinleyicilerinde. Bu sayede tüm geçiş matrisi birim testle doğrulanabilir.

## Kuyruk — event sourcing

Kuyruk bir dizi değil, bir **mutasyon günlüğü**dür:

```ts
type QueueEvent =
  | { t: 'add';     tracks: Track[]; at?: number; by: string }
  | { t: 'remove';  index: number;  by: string }
  | { t: 'move';    from: number; to: number; by: string }
  | { t: 'shuffle'; seed: string; by: string }
  | { t: 'clear';   by: string };
```

Kazanımlar:
- `/geri-al` bedava gelir — son olayı düşür, yeniden hesapla.
- Collaborative queue'da çakışma çözümü deterministik.
- Kimin ne eklediği zaten kayıtlı (`by`), ayrı denetim koduna gerek yok.
- `shuffle` seed'li olduğu için tekrarlanabilir.

Anlık görüntü Redis'te (`cadence:guild:{id}:queue`), kalıcılık Postgres'te.

## Sync Engine

`apps/bot/src/sync/` — Spotify push bildirimi vermediği için **yoklama tabanlı kapalı çevrim denetleyici**.

```
her 4 sn:
  spotify  = GET /me/player/currently-playing     (kaynak kullanıcı)
  oda      = lavalink player.position

  eğer parça değiştiyse         → resolve + play + seek(spotify.progress_ms)
  eğer is_playing değiştiyse    → pause / resume
  değilse:
    drift = spotify.progress_ms − oda.position − rttTahmini
    eğer |drift| > 1500 ms      → seek(spotify.progress_ms)
```

- `rttTahmini`: Spotify isteğinin gidiş-dönüş süresinin yarısı, EWMA ile yumuşatılmış. Bunu hesaba katmazsan sistematik olarak geriden çalarsın.
- **Histerezis:** eşik aşıldığında düzeltir, ama düzeltme sonrası 8 sn boyunca yeni düzeltme yapmaz — sürekli seek atan bir bot dinlenilemez.
- Yoklama kullanıcı başına tektir: aynı kişiyi 3 sunucu sync ediyorsa tek istek atılır, sonuç fan-out edilir.
- 429 alınırsa `Retry-After` beklenir ve periyot geçici olarak 10 sn'ye çıkar.

Fallback zinciri: OAuth yoklama → Discord Rich Presence (`presenceUpdate`, `timestamps.start`) → Sync devre dışı.

## Session resume

Lavalink v4 `sessionId`'yi Redis'te tutarız (`cadence:lavalink:session`). Bot yeniden başladığında aynı session'a bağlanır; oynatma hiç kesilmez. Kart mesajının ID'si de Redis'te olduğu için kart kaldığı yerden güncellenmeye devam eder — kullanıcı bir şeyin yeniden başladığını fark etmez.

## Rate-limit disiplini

Discord'da bir botu öldürmenin en hızlı yolu, ilerleme çubuğunu saniyede bir güncellemektir.

| Kural | Değer |
|---|---|
| Guild başına Now Playing mesajı | **1 adet, kalıcı** — her parçada yeni mesaj atılmaz |
| Mesaj edit aralığı | ≥ 5 sn |
| İlerleme çubuğu çözünürlüğü | 5 sn'lik bucket → aynı bucket'ta edit yok |
| Parça değişimi | Bucket kuralını atlar, anında render |
| Render token bucket | Guild başına 12 render/dk |
| Global komut cooldown | Kullanıcı başına 1 sn |

## Ölçeklenme

- **Sharding:** discord.js `ShardingManager`; her shard kendi Lavalink oturumunu paylaşır (Lavalink node'ları shard'a değil, guild'e göre atanır — tutarlı hash).
- **Çoklu Lavalink node:** `lavalink-client` yük dengeleme; node düşerse guild'ler otomatik taşınır (`failoverOptions`).
- **Redis pub/sub:** shard'lar ve (Faz 3'te) dashboard arası canlı durum yayını, kanal `cadence:events`.
- **Graceful shutdown:** SIGTERM → yeni komut kabul etme → kuyruk anlık görüntüsünü Postgres'e yaz → Lavalink session'ını resume'a bırak → çık.

## Gözlemlenebilirlik

| Katman | Araç |
|---|---|
| Log | `pino` — JSON, `guildId`/`traceId` korelasyonu |
| Metrik | Prometheus `/metrics` |
| Hata | Sentry (opsiyonel, env ile) |

Takip edilen metrikler — hepsi bir ürün iddiasına bağlı:

| Metrik | Bağlı olduğu iddia |
|---|---|
| `cadence_sync_drift_ms` (histogram) | "saniyesi saniyesine hizalı" |
| `cadence_resolve_duration_ms` | "anında çalar" |
| `cadence_match_score` (histogram) | "doğru parçayı bulur" |
| `cadence_render_duration_ms` | "<120 ms kart" |
| `cadence_voice_reconnects_total` | "kesintisiz" |
| `cadence_lavalink_node_up` | — |

## Dizin yapısı

```
apps/bot/            discord.js istemcisi, komutlar, olaylar, sync motoru
packages/core/       kuyruk, state machine, olay tipleri — saf, bağımlılıksız
packages/sources/    SourceProvider arayüzü, eşleştirme motoru, sağlayıcılar
packages/renderer/   Satori kart bileşenleri, tema, LRU önbellek
packages/db/         Drizzle şema ve sorgular
packages/config/     zod ile env doğrulama
infra/               docker-compose, Lavalink application.yml
```

Bağımlılık yönü tek yönlü: `apps/bot → packages/*`, `packages/* ↛ apps/bot`. `packages/core` hiçbir şeye bağımlı değildir.
