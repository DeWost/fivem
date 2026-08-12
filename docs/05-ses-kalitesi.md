# 05 — Ses Kalitesi

> "Yüksek ses kalitesi" bir slogan değil, bir mühendislik bütçesidir. Bu doküman bütçeyi yazar.

---

## 1. Dürüst tavan

Discord'un ses yolu sabittir ve pazarlıksızdır:

| | Değer |
|---|---|
| Kodek | **Opus** (kayıplı) |
| Örnekleme | **48 kHz**, sabit |
| Kanal | Stereo |
| Frame | 20 ms |
| Kanal bitrate'i | **96 kbps varsayılan** |

Kanal bitrate'i sunucu boost seviyesine göre yükselir:

| Boost seviyesi | Tavan |
|---|---|
| Yok | 96 kbps |
| Seviye 1 | 128 kbps |
| Seviye 2 | 256 kbps |
| Seviye 3 | **384 kbps** |

**Bundan çıkan sonuç:** Discord ses kanalında **lossless mümkün değildir.** Kaynağın 1411 kbps FLAC olması bir şeyi değiştirmez — çıkışta Opus vardır. Cadence bunu gizlemez.

Hedef şu: *"tavana kayıpsız yaklaşmak"*. Yani kaynakla Opus arasında **hiçbir gereksiz kalite kaybı olmaması**. Sektörün çoğu botu burada başarısız, çünkü zincirde 2–3 transcode var.

> Gerçekten transcode'suz 320 kbps isteyen kullanıcı için yol var: [Senaryo D — Listen Along](04-ses-kaynagi-ve-hukuk.md#senaryo-d). Ses kanalı yerine kullanıcının kendi Spotify istemcisi çalar. Hibrit model ikisini aynı odada birleştirir.

## 2. Tek transcode politikası

**Kural: kaynak baytlarından Discord'a giden yolda tam olarak bir Opus encode olur. Başka hiçbir kayıplı dönüşüm yoktur.**

```
✅ Doğru:   FLAC 44.1k  →  [decode → PCM float]  →  [resample 48k, HIGH]  →  [Opus 384k]  →  Discord
❌ Yanlış:  FLAC        →  MP3 320k              →  PCM                   →  Opus 128k    →  Discord
                            ▲ birinci kayıp                                  ▲ ikinci kayıp
```

Uygulamada bu şu demek:
- Ara format olarak asla MP3/AAC üretme.
- Kaynak zaten Opus/48 kHz ise (örn. bazı web kaynakları) **yeniden encode etme** — passthrough.
- Sadece gerektiğinde resample et, o zaman da yüksek kaliteli resampler kullan.

## 3. Opus encoder ayarları

Lavalink'in altındaki encoder'a geçen parametreler:

| Parametre | Değer | Neden |
|---|---|---|
| `signal` | `music` | Varsayılan `voice`; müzikte belirgin fark yaratır |
| `complexity` | `10` | En yüksek; CPU maliyeti müzikte fazlasıyla karşılığını verir |
| `bitrate` | kanal tavanına eşit | Dinamik: kanal bitrate'i API'den okunur |
| VBR | `unconstrained` | Karmaşık pasajlarda tavanı zorlar |
| `frame_duration` | `20 ms` | Discord'un beklediği |
| `inband FEC` | kapalı | Kayıp düzeltme müzikte bit israfı |
| `DTX` | kapalı | Sessizlik atlama müzikte artefakt yaratır |
| `bandwidth` | `fullband` | 20 kHz'e kadar |

## 4. Lavalink yapılandırması

`infra/lavalink/application.yml` — ilgili kısımlar:

```yaml
lavalink:
  server:
    opusEncodingQuality: 10        # 0-10, varsayılan 10 değil
    resamplingQuality: HIGH        # LOW | MEDIUM | HIGH
    bufferDurationMs: 400          # underrun'a karşı; gecikmeyi artırır
    frameBufferDurationMs: 5000    # ağ dalgalanmasına tampon
    useSeekGhosting: true          # seek sırasında kesintisiz his
    nonAllocatingFrameBuffer: true # GC baskısını düşürür → daha az mikro-kesinti
    playerUpdateInterval: 1        # pozisyon güncelleme sıklığı (sn) — drift ölçümü için
```

JVM tarafı da önemli: `-XX:+UseZGC` ile GC duraklamaları müzik akışında duyulabilir seviyenin altına iner.

## 5. Loudness normalization

Farklı parçaların ses seviyesi 10–15 dB oynayabilir. Kullanıcı deneyimini en çok bozan şey bit derinliği değil, **bir sonraki şarkının kulak patlatması**.

- Hedef: **−14 LUFS** (EBU R128 / ReplayGain 2.0 ile aynı referans).
- Ölçüm bir kez yapılır, parça başına kazanç `loudness_cache` tablosunda saklanır (`track_key → gain_db, true_peak_db`).
- Uygulama: Lavalink `volume` filtresi üzerinden kazanç; **true peak −1 dBTP'yi aşarsa** kazanç kırpılır (clipping olmaz).
- Yerel kütüphanede dosya etiketlerinde ReplayGain varsa ölçüm atlanır.
- `/ayar loudness kapa` ile devre dışı bırakılabilir (arşivi zaten masterlanmış operatörler için).

## 6. Geçişler

| Mod | Davranış |
|---|---|
| `gapless` (varsayılan) | Sonraki parça çalan bitmeden önceden yüklenir; parçalar arası sessizlik **0 ms** |
| `crossfade: 0–12 sn` | Eşit güç (equal-power) eğrisi; radyo hissi |
| `kapali` | Ham geçiş |

Ön yükleme, çalan parçanın son 15 saniyesinde başlar — resolve gecikmesi geçişi bozmasın diye.

## 7. Kalite rozeti — ölçüm, iddia değil

Çalar kartındaki rozet **gerçek zinciri** gösterir, sabit bir yazı değil:

```
⟨ FLAC 1411k → Opus 384k · kanal 384k ⟩      ✅ tavanda
⟨ FLAC 1411k → Opus 96k  · kanal 96k  ⟩      ⚠️ kanal darboğaz
⟨ Spotify 320k · transcode yok        ⟩      ★ Listen Along katmanı
```

Kanal bitrate'i 384k'nın altındaysa kart açıkça söyler:

> ⚠️ Bu kanal 96 kbps. Sunucuyu boost'larsan 384 kbps'e çıkarım.

Bu bilinçli bir ürün kararı: **kaliteyi iddia etmek yerine ölçüp göstermek**, kullanıcıya elindeki tek kaldıracı (boost) da öğretir.

## 8. Kaliteyi bozan şeyler — açıkça işaretli

| Özellik | Etki | Davranış |
|---|---|---|
| `/ses` 100 üstü | Dijital kırpma riski | Yumuşak limiter devreye girer, rozet "boosted" olur |
| bassboost / nightcore / vaporwave filtreleri | Belirgin kalite kaybı | Opt-in, rozet düşer |
| Ekolayzer | Değişken | Rozet "EQ aktif" |
| Düşük kaliteli kaynak (128k mp3) | Zincirin en zayıf halkası | Rozet kaynağı olduğu gibi yazar |

Filtre aktifken rozetin sönmesi kasıtlı: kullanıcı kaliteyi kendi düşürdüğünü görsün.

## 9. Doğrulama

Kalite iddiaları test edilebilir olmalı:

| Kontrol | Yöntem |
|---|---|
| Tek transcode | `cadence_transcode_steps` metriği her parça için 1 olmalı |
| Gerçek çıkış bitrate'i | Lavalink stats + kanal bitrate karşılaştırması |
| Loudness tutarlılığı | Ardışık 20 parçanın ölçülen LUFS'u −14 ± 1 aralığında |
| Gapless | Parça geçişinde `cadence_gap_ms` < 50 |
| Underrun | `cadence_audio_underruns_total` 24 saatte 0 |
