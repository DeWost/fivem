# 02 — Ürün Spesifikasyonu

Bu doküman **ne** yapılacağını tanımlar. Nasıl yapılacağı [`03-mimari.md`](03-mimari.md), sesin nereden geleceği [`04`](04-ses-kaynagi-ve-hukuk.md).

Notasyon: `[zorunlu]` `⟨opsiyonel⟩` · **E** = ephemeral yanıt (sadece komutu yazan görür)

---

## 1. Sync Mode — çekirdek özellik

Fikrin kalbi. Bot bir kullanıcının Spotify oynatmasına abone olur ve odayı ona hizalar.

### `/sync [kullanıcı] ⟨mod⟩`

| Parametre | Değer |
|---|---|
| `kullanıcı` | Kaynak dinleyici. Spotify hesabı bağlı olmalı (`/spotify baglan`). |
| `mod` | `oda` (varsayılan, ses kanalından çalar) · `premium` (herkesin kendi Spotify'ı) · `ikisi` |

**Akış:**
1. Bot kaynak kullanıcının oynatma durumunu ~4 sn'de bir yoklar (Spotify push vermez).
2. Parça değişimi algılanınca kaynak eşleştirme motoru ([`04`](04-ses-kaynagi-ve-hukuk.md#eşleştirme-motoru)) devreye girer, aday bulunur, çalınır ve `progress_ms`'e seek edilir.
3. Her yoklamada **drift** hesaplanır: `drift = spotifyProgressMs − odaPozisyonMs − ölçülenGecikme`. `|drift| > 1500 ms` ise sessizce seek.
4. Kaynak duraklattı → oda duraklar. Devam etti → oda devam eder ve hizalanır.

**Kenar durumlar — hepsi tanımlı:**

| Durum | Davranış |
|---|---|
| Kaynak Spotify'ı kapattı | 60 sn bekle, sonra Sync'i askıya al ve kartta bildir; kuyruk moduna düşme |
| Kaynak yerel dosya / podcast çalıyor | Eşleşme aranmaz, kart "eşleştirilemeyen içerik" der, oda sessiz bekler |
| Eşleştirme skoru eşiğin altında | Çalma. Kartta 3 aday ve "hangisi?" seçim menüsü göster |
| Kaynak Free hesap, reklam çalıyor | Reklam süresince odayı duraklat (kart: "reklam arası"), bittiğinde hizala |
| Kaynak çok hızlı skip atıyor (< 5 sn) | Debounce: son skip'ten 5 sn geçmeden yeni resolve başlatma |
| Kaynak sunucudan/ses kanalından ayrıldı | Sync askıya alınır, 5 dk sonra sonlanır |

### `/sync durdur` **E**
### `/spotify baglan` **E** — OAuth akışı, DM ile tek kullanımlık link
### `/spotify kes` **E** — token'ları ve bağlantıyı siler

**Gerekli Spotify scope'ları:** `user-read-currently-playing`, `user-read-playback-state`, `playlist-read-private`, `playlist-read-collaborative` — `premium` modu için ek olarak `user-modify-playback-state`.

**OAuth'suz fallback:** Discord Rich Presence. Kullanıcı Spotify'ı Discord'a bağlamışsa `presenceUpdate` olayı parça adını ve `timestamps.start/end` verir → pozisyon türetilebilir. Daha az hassas (ISRC yok, seek algılanamaz) ama sıfır kurulum. `GuildPresences` intent gerekir.

---

## 2. Oynatma ve kuyruk

| Komut | Açıklama |
|---|---|
| `/cal [sorgu] ⟨kaynak⟩ ⟨sıradaki⟩` | Arama metni veya URL. `sıradaki:true` kuyruğun başına ekler |
| `/duraklat` · `/devam` | |
| `/gec ⟨adet⟩` | DJ değilse ve odada 3+ kişi varsa oylamaya düşer |
| `/geri` | Geçmişten bir önceki parça |
| `/dur` | Kuyruğu temizler, kanaldan çıkar |
| `/ileri [konum]` | `1:42` veya `102` (saniye) |
| `/tekrar` | Parçayı baştan başlat |
| `/ses [0-200]` | 100 üstü yumuşak limiter ile; kalite rozetini düşürür |
| `/kuyruk ⟨sayfa⟩` | Sayfalı kuyruk kartı, StringSelect ile atlama |
| `/atla [sıra]` | Kuyrukta belirli parçaya geç |
| `/tasi [kaynak] [hedef]` | Kuyrukta sıra değiştirme |
| `/sil [sıra]` | Kuyruktan çıkar |
| `/karistir` | Seeded Fisher–Yates; seed kartta gösterilir, `/karistir seed:...` ile tekrarlanabilir |
| `/dongu [kapali\|parca\|kuyruk]` | |
| `/temizle` | Kuyruğu boşalt, çalan devam eder |
| `/geri-al` | Son kuyruk mutasyonunu geri alır (event-sourced) |
| `/gecmis` | Son 50 parça |

## 3. Kütüphane ve playlist

| Komut | Açıklama |
|---|---|
| `/playlist olustur [ad] ⟨gizli⟩` | |
| `/playlist ekle [ad] ⟨parça⟩` | Parça verilmezse çalan eklenir |
| `/playlist cal [ad] ⟨karistir⟩` | |
| `/playlist liste ⟨kullanıcı⟩` | |
| `/playlist sil [ad]` | Onay butonu ister |
| `/playlist ice-aktar [spotify-url]` | Spotify playlist → Cadence playlist. **Lazy resolve:** metadata hemen, kaynak eşleştirme çalma anında |
| `/kaydet ⟨ad⟩` | Mevcut kuyruğu playlist'e dondurur |
| `/begen` veya kartta ♡ | Kişisel "Beğenilenler" listesine ekler |

**Collaborative queue:** guild ayarı açıksa kuyruğa herkes ekler, sadece ekleyen kendi parçasını siler. DJ rolü her şeyi yapabilir.

## 4. Smart Autoplay / Radyo

`/radyo [kapali|acik] ⟨tohum⟩` — kuyruk bittiğinde durmaz, benzer parçalarla devam eder.

Seed = son 5 parça. Öneri kaynağı, sırayla ilk çalışan:

1. **Last.fm** `track.getSimilar` — API anahtarı varsa
2. **ListenBrainz** benzerlik verisi — anahtarsız, açık veri
3. **Yerel istatistik** — bu sunucuda aynı parçalardan sonra en çok çalınanlar (kendi çalma geçmişinden öğrenen basit co-occurrence modeli)

> ⚠️ **Spotify `/recommendations`, `audio-features` ve `related-artists` uçları Kasım 2024'te yeni uygulamalara kapatıldı.** Cadence bunlara bağımlı olamaz. Yukarıdaki zincir bu yüzden var; doküman boyunca "Spotify öneri motoru" varsayımı yapılmaz.

Tekrar önleme: son 2 saatte çalan parça ve son 30 dakikada çalan sanatçı tekrar seçilmez.

## 5. Sözler

`/sozler` — LavaLyrics eklentisi üzerinden. Zaman damgalı söz varsa çalar kartında aktif satır vurgulanır (karaoke), yoksa ayrı kart olarak tam metin.

## 6. Sunucu yönetimi

| Komut | Yetki | Açıklama |
|---|---|---|
| `/ayar dj-rol [rol]` | Yönetici | |
| `/ayar oy-esigi [%]` | Yönetici | Skip oylaması eşiği, varsayılan %50 |
| `/ayar 7-24 [ac\|kapa]` | Yönetici | Kanal boşalsa da kalma |
| `/ayar bos-cikis [saniye]` | Yönetici | Varsayılan 180 |
| `/ayar tema [koyu\|acik\|oto] ⟨vurgu-renk⟩` | Yönetici | Kart teması |
| `/ayar kaynak [liste]` | Yönetici | Aktif kaynak eklentileri; opt-in kaynaklar açılırken uyarı gösterir |
| `/ayar varsayilan-ses [0-100]` | Yönetici | |
| `/ayar sifirla` | Yönetici | |

## 7. İstatistik — "Sunucu Wrapped"

| Komut | Açıklama |
|---|---|
| `/istatistik sunucu ⟨dönem⟩` | En çok çalanlar, toplam dinleme süresi, en aktif saat |
| `/istatistik ben` | Kişisel özet |
| `/wrapped ⟨yıl⟩` | Yıllık özet kartı — "sunucunun şarkısı", en çok ekleyen, keşif rozeti |

Dönem değerleri: `hafta` · `ay` · `yil` · `tum-zamanlar`

## 8. Hata dili

Hata mesajları kullanıcıya **ne olduğunu ve ne yapacağını** söyler; stack trace göstermez.

| Durum | Mesaj |
|---|---|
| Ses kanalında değil | "Önce bir ses kanalına gir." |
| Bot başka kanalda | "Şu an #genel'de çalıyorum. DJ isen `/tasi` ile çağırabilirsin." |
| Kaynak bulunamadı | "Bunu çalabileceğim bir kaynak yok. Aktif kaynaklar: `local`, `jellyfin`. Yönetici `/ayar kaynak` ile ekleyebilir." |
| Eşleşme belirsiz | Seçim menüsü + "Hangisi?" |
| Lavalink erişilemiyor | "Ses motoruna ulaşamıyorum, tekrar bağlanıyorum… (3/5)" — otomatik retry |
| Kanal bitrate düşük | Kartta rozet: "kanal 96 kbps — sunucuyu boost'larsan 384'e çıkarım" |
| Spotify token süresi doldu | DM: "Spotify bağlantın düştü, `/spotify baglan` ile yenile." |
| Rate limit | Sessiz kuyruklama; kullanıcıya yansıtılmaz |

## 9. Gizlilik

- Spotify refresh token'ları **at-rest şifrelenir** (`SPOTIFY_TOKEN_ENC_KEY`, AES-256-GCM).
- `/spotify kes` token'ı ve o kullanıcının dinleme geçmişini siler.
- Sync sırasında bot **sadece** çalan parçayı ve pozisyonu okur; kütüphane veya kişisel veri toplamaz.
- Çalma geçmişi guild bazında tutulur ve `/ayar sifirla` ile silinir.
- Sunucu üyeleri, bir Sync başladığında kimin kaynağa dönüştüğünü kartta açıkça görür — sessiz izleme yok.
