# 06 — Görsel Katman (Canvas / Çalar Kartı)

> Hedef: Discord içinde bir **çalar uygulaması** hissi. Embed değil.

---

## 1. Renderer seçimi

| Seçenek | Artı | Eksi | Karar |
|---|---|---|---|
| `node-canvas` / `@napi-rs/canvas` | Hızlı, düşük bellek | Her pikseli elle hesaplarsın; metin sarma, hizalama, taşma yönetimi manuel; düzen değişikliği pahalı | ❌ |
| **Satori + `@resvg/resvg-js`** | Gerçek **flexbox** düzeni, web font, JSX ile yazılır; SVG → PNG deterministik | Tam CSS değil (alt küme) | ✅ |
| Headless Chrome (Puppeteer) | Tam CSS | Yüzlerce MB RAM, 300 ms+ render, container şişer | ❌ |

Gerekçe: [`adr/0002`](adr/0002-satori-vs-node-canvas.md).

Boru hattı: `JSX → satori() → SVG → resvg → PNG buffer → Discord attachment`

## 2. Kart anatomisi

```
╭───────────────────────────────────────────────────────────────╮
│ ░░░ kapaktan türetilmiş blur + karartma arka plan ░░░         │
│                                                               │
│  ┌──────────┐   ŞİMDİ ÇALIYOR              ⟨FLAC → Opus 384k⟩ │
│  │          │                                                 │
│  │  albüm   │   Blinding Lights                               │
│  │  kapağı  │   The Weeknd                                    │
│  │          │   After Hours · 2020                            │
│  └──────────┘                                                 │
│                                                               │
│  ──────────────●────────────────────────────  1:42 / 3:20     │
│                                                               │
│  🔊 ekleyen @dewost          ⏭ sıradaki: Save Your Tears      │
╰───────────────────────────────────────────────────────────────╯
   [⏮]  [⏯]  [⏭]   [🔀]  [🔁]  [♡]        [ kuyruğa atla ▾ ]
```

| Öğe | Detay |
|---|---|
| Boyut | 1000 × 320 px, 1× (Discord zaten ölçekler) |
| Arka plan | Albüm kapağı → 40 px gaussian blur → %55 karartma → üstüne dikey gradyan |
| Vurgu rengi | `node-vibrant` ile kapaktan baskın renk; kontrast oranı < 4.5 ise otomatik açılır/koyulaştırılır |
| Kapak | 220 × 220, 16 px köşe yarıçapı, hafif gölge |
| Tipografi | Başlık 42px/700, sanatçı 26px/500, albüm 20px/400 — hepsi tek satır, taşma `…` |
| İlerleme çubuğu | 6 px yükseklik, vurgu renginde dolgu, 10 px yuvarlak nokta |
| Kalite rozeti | Sağ üst; içeriği ölçümdür → [`05 §7`](05-ses-kalitesi.md#7-kalite-rozeti--ölçüm-iddia-değil) |
| Sıradaki | Sağ alt, tek satır önizleme |
| Ekleyen | Avatar (32px daire) + kullanıcı adı |

**Durum varyantları:** `çalıyor` · `duraklatıldı` (kapak gri tonlamalı, %60 opaklık) · `yükleniyor` (iskelet) · `belirsiz eşleşme` (sarı çerçeve + uyarı satırı) · `sync aktif` (üstte "🔗 @ahmet ile senkron" şeridi).

## 3. Performans sözleşmesi

| Bütçe | Hedef |
|---|---|
| Render süresi (p95) | **< 120 ms** |
| Kapak indirme | Ayrı LRU önbellek (256 giriş), asla render yolunda bloklamaz |
| Font yükleme | Süreç başlangıcında bir kez, bellekte |
| Render önbelleği | LRU 128 giriş |

**Önbellek anahtarı burada kritik:**

```ts
key = `${trackId}|${Math.floor(positionMs / 5000)}|${state}|${theme}|${queueHash}`
```

İlerleme 5 saniyelik bucket'lara yuvarlandığı için:
- Aynı 5 sn içindeki tüm istekler önbellekten döner → render yükü düşer,
- Mesaj edit sıklığı doğal olarak ≥ 5 sn'de kalır → Discord rate limit'ine çarpılmaz ([`03`](03-mimari.md#rate-limit-disiplini)).

Yani önbellek stratejisi ve rate-limit disiplini **aynı mekanizma**.

## 4. Discord Components V2 kabuğu

Kart PNG'si tek başına yeterli değil — etrafındaki yapı da native olmalı.

```
Container (accent = kapaktan çıkarılan renk)
├── MediaGallery        → render edilmiş kart PNG'si
├── Separator
├── Section             → "🔗 @ahmet ile senkron · 24 dinleyici"
├── ActionRow           → ⏮  ⏯  ⏭  🔀  🔁
└── ActionRow           → ♡   StringSelect: "kuyruğa atla"
```

- Butonlar **stateful**: duraklatıldığında ⏯ ikonu ▶'e döner, döngü modu aktifken 🔁 primary stiline geçer.
- `StringSelect` kuyruktaki ilk 25 parçayı listeler, seçim doğrudan o parçaya atlar.
- Arama için **Modal**: `/cal` parametresiz çağrılırsa arama kutusu açılır, sonuçlar seçim menüsüne düşer.
- Yetkisiz kullanıcı butona basarsa **ephemeral** uyarı — kart bozulmaz.

## 5. Diğer kartlar

| Kart | İçerik |
|---|---|
| **Kuyruk** | Sayfa başına 10 parça, her satır: sıra · kapak minik · başlık/sanatçı · süre · ekleyen |
| **Sözler** | Zaman damgalı sözde aktif satır vurgulu (karaoke), önceki/sonraki 3 satır soluk |
| **Wrapped** | Yıllık özet: top 5 parça/sanatçı, toplam saat, "sunucunun şarkısı", keşif rozeti |
| **Eşleşme seçimi** | 3 aday, her biri için skor çubuğu ve neden-öyle açıklaması ("ISRC eşleşmedi, süre 4 sn farklı") |

## 6. Tema ve erişilebilirlik

- Temalar: `koyu` (varsayılan) · `acik` · `oto` (kapağın parlaklığına göre seçer).
- Guild yöneticisi `/ayar tema` ile sabit vurgu rengi zorlayabilir.
- **Kontrast:** metin/arka plan oranı en az **4.5:1**; kapaktan gelen renk bunu sağlamıyorsa HSL üzerinde otomatik düzeltilir. Bu bir tercih değil, kontrol edilen bir invariant.
- Her kart PNG'si **alt text** ile gönderilir: `"Şimdi çalıyor: Blinding Lights — The Weeknd, 1:42 / 3:20"` → ekran okuyucular ve görsel yüklenemediğinde çalışır.
- Renk tek başına anlam taşımaz: durum bilgisi ikon + metinle de verilir.

## 7. Uygulama notları

- Bileşen ağacı `packages/renderer/src/now-playing.ts` içinde, küçük bir `h()` yardımcısıyla düz nesne olarak kuruluyor — böylece paket JSX derleyici yapılandırması taşımıyor ve ağaç doğrudan test edilebiliyor.
- Satori'nin desteklediği CSS alt kümesiyle sınırlıyız: flexbox var, grid yok; `box-shadow` sınırlı. **Tek satıra kırpma için `lineClamp` yeterli değil** — flex kutularında sarmayı engellemiyor; güvenilir yol `whiteSpace: nowrap` + `overflow: hidden` + `textOverflow: ellipsis` üçlüsü (`CLAMP_ONE_LINE`). Bu olmadan uzun başlıklar kartı aşağı taşırıyor.
- Metin taşıran her iki yarının da (alt satırdaki uyarı ve "sıradaki") `flexShrink: 1` + `minWidth: 0` alması gerekiyor, aksi halde üst üste biniyorlar.
- Fontlar depoya gömülmez, `packages/renderer/assets/fonts/` altına indirilir ve `.gitignore`'dadır; kurulum betiği çeker.
- Blur, Satori'de değil **resvg öncesi** ayrı bir görüntü işleme adımında uygulanacak (`sharp`), çünkü Satori filter desteği kısıtlı. *Faz 1'de eklenecek — mevcut iskelette kapak yer tutucu çiziliyor.*
- Render **worker thread**'de çalışacak; ana event loop bloklanmaz. *Faz 1.*
- Kart tasarımını gerçekten görmek için: `pnpm --filter @cadence/renderer render:sample` → `packages/renderer/out/`. Ölçülen süreler: soğuk render ~190 ms (font ayrıştırma dahil), ısınmış ~85–125 ms.
