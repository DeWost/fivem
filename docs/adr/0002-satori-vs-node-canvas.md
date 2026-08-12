# ADR 0002 — Kart render: Satori + resvg (`node-canvas` yerine)

**Durum:** Kabul edildi · **Tarih:** 2026-08

## Bağlam

Çalar kartı ([`06`](../06-gorsel-katman.md)) her parça değişiminde ve her 5 saniyelik ilerleme bucket'ında yeniden üretiliyor. Guild başına 12 render/dk bütçesi ve p95 < 120 ms hedefi var.

Adaylar: `node-canvas`/`@napi-rs/canvas` · **Satori + `@resvg/resvg-js`** · headless Chrome.

## Karar

**Satori** (JSX → SVG) + **`@resvg/resvg-js`** (SVG → PNG). Blur gibi filtreler `sharp` ile resvg öncesi ayrı adımda.

## Gerekçe

- **Düzen maliyeti.** Canvas'ta her metin konumu, sarma ve taşma elle hesaplanır; başlık uzunluğu değiştiğinde tasarım bozulur. Satori gerçek **flexbox** verir — kart tasarımını değiştirmek CSS değiştirmek kadar ucuz olur. Bu kart çok iterasyon görecek bir yüzey, esneklik burada belirleyici.
- **Deterministiklik.** Aynı girdi → byte-identical PNG. Önbellekleme ve görsel regresyon testi mümkün olur.
- **Ayak izi.** Headless Chrome yüzlerce MB RAM ve 300 ms+ render demek; container'ı şişirir. Satori+resvg on-off milisaniyeler mertebesinde ve saf native.
- **Tipografi.** Web font ve doğru metin ölçümü hazır geliyor; canvas'ta bu manuel iş.

## Sonuçlar

**Kabul ettiklerimiz:**
- Satori **tam CSS değil**: flexbox var, grid yok; `box-shadow`/filter desteği kısıtlı. Tasarım bu alt kümeye göre yapılmalı — kart erken prototiplenip sınırlar Faz 1'de görülmeli.
- Blur için ikinci bir bağımlılık (`sharp`) ve ek bir görüntü işleme adımı var.
- Fontlar depoda tutulmuyor, kurulum betiğiyle indiriliyor → kurulum bir adım uzuyor.

**Geri dönüş maliyeti:** Düşük. Render `packages/renderer` içinde izole; `renderNowPlaying(props) → Buffer` imzası korunduğu sürece motor değiştirilebilir.
