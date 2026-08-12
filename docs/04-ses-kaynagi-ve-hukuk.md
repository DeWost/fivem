# 04 — Ses Kaynağı, Senaryolar ve Hukuk

> Bu, projedeki en önemli dokümandır. Diğer her şey burada verilen karara göre şekillenir.

Temel soru basit: **kullanıcının kulağına giden ses baytları nereden geliyor?**

---

## 1. Spotify Developer API gerçekten ne verir?

Sık yapılan hata: "Spotify Developer API'den alırız" demek. API çok şey verir — ama **ses vermez**. Ayrımı net koyalım:

### ✅ Verir

| Uç / Yetenek | Ne işimize yarar |
|---|---|
| `GET /search`, `/tracks`, `/albums`, `/artists` | Metadata, süre, kapak görselleri |
| `external_ids.isrc` (track objesinde) | **Eşleştirmenin altın anahtarı.** Uluslararası standart kayıt kodu — aynı kaydı farklı katalogda birebir bulmayı sağlar |
| `GET /me/player/currently-playing` | Çalan parça + `progress_ms` + `is_playing` → **Sync Mode'un temeli** |
| `GET /me/player` | Aktif cihaz, shuffle/repeat durumu, ses seviyesi |
| `GET /playlists/{id}/tracks` | Playlist içe aktarma |
| `PUT /me/player/play` (`uris`, `position_ms`), `/pause`, `/next`, `PUT /me/player/seek` | **Resmî playback control** — Senaryo D'nin temeli. Premium + aktif cihaz gerekir |

### ❌ Vermez

| İstenen | Gerçek |
|---|---|
| Ham audio stream | **Hiçbir uç ses baytı döndürmez.** Tasarım gereği; lisans yapısı buna izin vermez |
| 30 saniyelik `preview_url` | **27 Kasım 2024'te yeni uygulamalara kapatıldı.** Eski klip yolu da artık yok |
| `/recommendations`, `/audio-features`, `/audio-analysis`, `/related-artists` | Aynı tarihte yeni uygulamalara kapatıldı → öneri motoru Spotify'a dayandırılamaz ([`02 §4`](02-urun-spec.md#4-smart-autoplay--radyo)) |
| Web Playback SDK ile voice'a ses basmak | SDK yalnızca tarayıcıda çalışır, Premium ve Widevine/EME DRM ister, çıkışı yakalanamaz. Sunucu tarafı Node süreci onu çalıştıramaz |

### Developer Policy'nin iki maddesi

1. **Non-interactive webcasting yasak.** Politika bunu açıkça örnekliyor: *tek bir kaynaktan içeriği aynı anda birden fazla dinleyiciye çalan bir uygulama yapamazsın.* Bir Discord ses kanalına Spotify sesi basmak, tanımı gereği tam olarak budur.
2. **DRM'i aşmak, indirmek, kalıcılaştırmak yasak.**

Yani "sesi Spotify'dan alalım" fikri teknik olarak imkânsız *ve* sözleşme olarak yasak. Bu bir tercih değil, bir sınır.

---

## 2. Dört senaryo

### Senaryo A — Spotify beyin, ses ayrı kaynaktan

Spotify *ne* çalındığını ve *kaçıncı saniyede* olunduğunu söyler; ses, eşleştirilen başka bir kaynaktan Lavalink üzerinden ses kanalına basılır.

```
Spotify API ──metadata + progress_ms──┐
                                      ▼
                              Eşleştirme motoru (ISRC)
                                      ▼
                        SourceProvider (local / jellyfin / …)
                                      ▼
                            Lavalink v4 ──Opus──▶ Discord Voice
```

- **Çalışırlık:** Yüksek. Eşleştirme kalitesi kadar iyi.
- **Herkes duyar mı?** Evet, Premium gerekmez.
- **Risk:** Kaynak eklentisine bağlı. `local`/`jellyfin` ile sıfır; `youtube` ile Rythm/Groovy'yi kapatan riskin aynısı.

### Senaryo B — Saf self-hosted kütüphane

Spotify hiç oynatma için kullanılmaz; sadece playlist içe aktarma ve kapak/metadata. Ses tamamen operatörün kendi arşivinden (FLAC/ALAC dosyaları, Jellyfin, Navidrome, Plex, Subsonic).

- **Çalışırlık:** Mükemmel — dosya yerelde, seek anında, format bilinen.
- **Hukuk:** **En temiz senaryo.** Kendi sahip olduğun medyayı kendi sunucunda çalıyorsun.
- **Kalite:** "Hi-Fi" iddiasının gerçekten karşılığı olduğu tek ses-kanalı senaryosu — kaynak zaten lossless, tek transcode ile Opus 384k'ya çıkıyor.
- **Bedel:** Arşivin yoksa katalog yok. Kurulum eforu operatörde.

### Senaryo C — Spotify Connect / `librespot` <a id="senaryo-c"></a>

Botu, Premium hesabınla bir Spotify Connect cihazı gibi göstermek ve ses akışını yakalayıp voice'a basmak. Spoticord'un yaptığı buydu.

**Bu yol şu an fiilen kapalı. Üç bağımsız sebepten:**

1. **Discord DAVE (E2EE), 2 Mart 2026.** Discord tüm ses kanallarında uçtan uca şifrelemeyi zorunlu kıldı. Spoticord'un dayandığı `songbird` kütüphanesi DAVE desteklemiyordu ve bot sesten tamamen düştü.
2. **Spotify tarafı.** Spoticord'un kullandığı belgelenmemiş backend yolu bozuldu; Spotify, tek IP'den binlerce oturum gördüğü için **bu botu kullanan kullanıcıların hesap şifrelerini resetlemeye başladı.** Yani riski taşıyan operatör değil, kullanıcı.
3. **Politika.** Yukarıdaki webcasting ve DRM maddelerini doğrudan ihlal eder.

Dokümanda tutuluyor çünkü mimaride `spotify-connect` sağlayıcısı **`experimental` bayrağıyla** yer alacak — ama varsayılan kapalı, açılırken uyarı gösterir ve desteklenmez.

### Senaryo D — "Listen Along" (resmî playback control) <a id="senaryo-d"></a>

Bot ses kanalına hiç ses basmaz. Bunun yerine odadaki **her üyenin kendi Spotify istemcisini** aynı parçaya ve aynı saniyeye sürer:

```
                     ┌──▶ Üye 1'in Spotify uygulaması ──▶ kendi kulaklığı
Bot ──PUT /me/player/play (uri, position_ms)──┼──▶ Üye 2'nin Spotify uygulaması
                     └──▶ Üye 3'ün Spotify uygulaması
```

- **Hukuk:** **Tamamen temiz.** Resmî uç, resmî akış, resmî istemci. DRM'e dokunulmuyor. Webcasting yok — her dinleyici kendi lisanslı oturumunu çalıyor.
- **Ses kalitesi:** **Mümkün olan en yüksek.** Spotify'ın kendi 320 kbps'i, hiç transcode yok. Discord'un 384k Opus tavanı bile devrede değil.
- **DAVE etkisi:** Yok — ses kanalı hiç kullanılmıyor, 2026 kırılmasından etkilenmez.
- **Bedel:** Her dinleyicide **Spotify Premium** ve hesap bağlama şart. Premium'u olmayan hiçbir şey duymaz. Ses voice kanalından gelmediği için "sohbet ederken fon müziği" hissi kaybolur; herkesin kendi cihazı çalar.
- **Senkron gerçekliği:** Cihazlar arası ~200–500 ms sapma normal. Periyodik `seek` ile toparlanır ama ses kanalı kadar sıkı hizalanmaz.

---

## 3. Karşılaştırma

| | **A** Spotify beyin + ayrı ses | **B** Self-hosted kütüphane | **C** librespot | **D** Listen Along |
|---|---|---|---|---|
| Ses nereden çıkar | Discord voice | Discord voice | Discord voice | Üyenin kendi Spotify'ı |
| Premium şartı | Sadece kaynak kişide | Yok | Bot hesabında | **Her dinleyicide** |
| Ses kalitesi tavanı | Opus 384k (boost'a bağlı) | Opus 384k | Opus 384k | **320k, transcode yok** |
| Hukuki durum | Kaynak eklentisine bağlı | ✅ Temiz | ❌ İhlal | ✅ Temiz |
| DAVE/2026 dayanıklılığı | ✅ (Lavalink DAVE'li) | ✅ | ❌ Kırık | ✅ İlgisiz |
| Katalog genişliği | Kaynağa bağlı | Arşivin kadar | Tüm Spotify | Tüm Spotify |
| Kurulum eforu | Orta | Yüksek (arşiv) | — | Düşük |
| Kırılganlık | Orta (eşleştirme) | Düşük | **Ölü** | Düşük |
| Premium'suz üye | ✅ Duyar | ✅ Duyar | ✅ Duyar | ❌ Duymaz |

## 4. Önerilen: hibrit (A/B + D)

Tek doğru senaryo yok — çünkü ikisi birbirinin eksiğini kapatıyor. Cadence **aynı odada iki katman** çalıştırır:

```
/sync @ahmet
  │
  ├─ Katman 1 (herkes) ──▶ ses kanalı, A veya B ile, Opus 384k'ya kadar
  │
  └─ Katman 2 (Premium bağlı olanlar) ──▶ kendi Spotify'ları, 320k, transcode'suz
```

- Premium'u olmayan üye **odada** dinler, kimse dışarıda kalmaz.
- Premium'u bağlı üye kartta bir düğmeye basar, "Hi-Fi katmanına geç" der; sesi kendi Spotify'ından, en yüksek kalitede duyar ve ses kanalında bot'u kendi tarafında susturur.
- İkisi aynı `progress_ms` referansına hizalanır, dolayısıyla aynı yerdedirler.

Bu, "yüksek ses kalitesi" iddiasını hem dürüst hem gerçek yapıyor: **kalite isteyen için gerçekten 320k transcode'suz yol var**, kolaylık isteyen için voice kanalı var.

**Varsayılan yapılandırma:** `sources: [local, jellyfin]` + `listenAlong: true`. Diğer her şey opt-in.

---

## 5. Kaynak soyutlaması

Dört senaryonun aynı mimaride yaşamasını sağlayan şey bu arayüz. Uygulama detayı `packages/sources/src/provider.ts`.

```ts
export interface SourceProvider {
  readonly id: string;
  readonly capabilities: {
    seek: boolean;
    exactMatch: boolean;      // ISRC ile birebir eşleştirebiliyor mu
    maxBitrateKbps: number;
    formats: readonly string[];
    requiresOptIn: boolean;   // açılırken ToS uyarısı gösterilir
  };
  canHandle(query: TrackQuery): boolean;
  search(query: TrackQuery, limit: number): Promise<TrackCandidate[]>;
  resolve(candidate: TrackCandidate): Promise<PlayableRef>;
}
```

| Sağlayıcı | Durum | Not |
|---|---|---|
| `local-library` | Varsayılan açık | Dosya sistemi taraması, ISRC'yi etiketlerden okur |
| `jellyfin` | Varsayılan açık | Jellyfin REST API |
| `subsonic` | Opt-in | Navidrome, Airsonic, Gonic |
| `http-direct` | Opt-in | Doğrudan URL / podcast RSS |
| `youtube-lavasrc` | **Opt-in + runtime uyarı** | Rythm ve Groovy'yi kapatan yol. Operatör riski üstlenir |
| `spotify-connect` | **`experimental`, desteklenmez** | [Senaryo C](#senaryo-c) — şu an çalışmıyor |

## 6. Eşleştirme motoru

Senaryo A'nın tamamı buna dayanır: Spotify metadata'sından yola çıkıp başka bir katalogda **doğru** kaydı bulmak. "Aynı isimli şarkı" yeterli değil — canlı kayıt, remix, cover, farklı remaster süreleri hep tuzak.

Uygulama: `packages/sources/src/matcher.ts` (saf fonksiyon, test edilebilir).

### Skorlama

| Sinyal | Ağırlık | Not |
|---|---|---|
| **ISRC birebir eşleşme** | **0.60** | Aday katalog ISRC veriyorsa iş burada biter |
| Sanatçı eşleşmesi | 0.15 | Normalize edilmiş; "feat." ayrıştırılır |
| Başlık benzerliği | 0.15 | Normalize (küçült, parantez içi, aksan, noktalama) + Levenshtein oranı |
| Süre yakınlığı | 0.10 | `≤3 sn` tam puan, `≤10 sn` kısmi, üstü 0 |
| **Cezalar** | negatif | Sorguda yokken adayda `live`, `remix`, `cover`, `karaoke`, `sped up`, `nightcore` geçiyorsa −0.25 (her biri) |

### Karar eşiği

| Skor | Davranış |
|---|---|
| `≥ 0.85` | Otomatik çal |
| `0.60 – 0.85` | Çal ama kartta "belirsiz eşleşme" rozeti ve "yanlış mı?" düğmesi göster |
| `< 0.60` | **Çalma.** En iyi 3 adayı seçim menüsüyle kullanıcıya sor |

Onaylanan ve reddedilen eşleşmeler `track_matches` tablosunda saklanır; aynı parça bir daha aranmaz ve manuel düzeltmeler kalıcı olur.

---

## 7. Risk kaydı

| Risk | Etki | Azaltma |
|---|---|---|
| Operatör `youtube-lavasrc`'ı açar, bot ToS ihlali yapar | Bot kapatılabilir | Opt-in + runtime uyarı + README'de açık yasal not; varsayılanda kapalı |
| Spotify API kotası (rate limit) | Sync yavaşlar | Kullanıcı başına 4 sn yoklama + oda başına tek yoklama; `Retry-After` saygısı; presence fallback |
| Spotify daha fazla ucu kapatır | Sync bozulur | Presence fallback zaten var; metadata ISRC üzerinden MusicBrainz'e devredilebilir |
| Discord ses protokolünü yine değiştirir | Ses düşer | Lavalink'e delege edilmiş — güncelleme tek bir imaj pin'i |
| Eşleştirme yanlış parça çalar | Güven kaybı | Eşik sistemi + kullanıcı düzeltmesi + kalıcı `track_matches` |
| Spotify token sızıntısı | Hesap ele geçirme | AES-256-GCM at-rest şifreleme, `.env` dışında saklanmaz, `/spotify kes` ile tam silme |
