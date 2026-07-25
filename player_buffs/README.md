# player_buffs

FiveM için client-side oyuncu buff kaynağı. Tüm mantık client tarafında çalışır,
sunucuya tek bir event bile gönderilmez.

## Özellikler

| # | Özellik | Nasıl çalışıyor |
|---|---------|-----------------|
| 1 | **Hasar çarpanı** | `SetPlayerWeaponDamageModifier` / `SetPlayerMeleeWeaponDamageModifier` / `SetPlayerVehicleDamageModifier`. Varsayılan `1.5`, `/setdmg` ile anlık değiştirilir. |
| 2 | **Sınırsız stamina** | `RestorePlayerStamina(player, 1.0)` — 500 ms'de bir, bar görünür şekilde hiç azalmaz. İsteğe bağlı `MP0_STAMINA` statı ve su altı süresi. |
| 3 | **Düşme hasarı yok** | Düşüş boyunca ped'e sadece *collision* muafiyeti verilir, yere inince kaldırılır. Yedek olarak `WEAPON_FALL` kaynaklı can kaybı geri yüklenir. |
| 4 | **Araç çarpma koruması** | `SetEntityProofs(veh, …, collision=true, …)` + `SetVehicleStrong` + `SetVehicleCanBeVisiblyDamaged`. Mermi/patlama/ateş hasarı **normal devam eder** (config'den ayrı ayrı açılabilir). Araçtan inince otomatik kalkar. |

## Performans

Her frame çalışan döngü yok. Dört uyarlanabilir thread var:

- Hasar çarpanı: 1000 ms (respawn sonrası modifier'ları yeniden uygular)
- Stamina: kapalıyken 1000 ms, açıkken 500 ms
- Düşme: yerdeyken 500 ms, **sadece havadayken** 50 ms
- Araç: yayayken 500 ms, **sadece araçtayken** 200 ms

Özellik kapalıyken ilgili thread uzun `Wait()` ile bekler, iş yapmaz.

## Kurulum

Bu bir FiveM **resource**'udur — kendi sunucunuzun (yerel test sunucusu dahil)
`resources` klasörüne konur, oyun dizinindeki `mods` klasörüne değil.

1. `player_buffs` klasörünü sunucunuzun `resources/` dizinine kopyalayın:
   ```
   server-data/
     resources/
       player_buffs/
         fxmanifest.lua
         config.lua
         client.lua
   ```
2. `server.cfg` dosyanıza ekleyin:
   ```
   ensure player_buffs
   ```
3. Sunucuyu başlatın veya çalışırken `refresh` + `ensure player_buffs` yazın.

Ayar değiştirdikten sonra: `restart player_buffs`

## Komutlar

| Komut | Açıklama |
|-------|----------|
| `/buff` | Tüm sistemi aç/kapat |
| `/setdmg 2.0` | Hasar çarpanını ayarla (config'deki min/max sınırına kırpılır) |
| `/stamina` | Sınırsız stamina aç/kapat |
| `/nofall` | Düşme hasarı korumasını aç/kapat |
| `/vehgod` | Araç çarpma korumasını aç/kapat |
| `/buffstatus` | Mevcut durumu yazdır |

Komut isimleri `config.lua` → `Config.Commands` içinden değiştirilebilir.
Açılıştaki varsayılan durumlar `enabledOnStart` alanlarından ayarlanır.
`Config.General.toggleKey` doldurulursa `/buff` için tuş ataması yapılır.

## Notlar / sınırlamalar

- **Patlama hasarı:** Silahla tetiklenen patlamalar (RPG, bomba fırlatıcı)
  silah hasar çarpanından etkilenir. Oyun motorunun doğrudan uyguladığı
  patlama hasarı için ayrı bir çarpan native'i yoktur.
- **Framework çakışması:** ESX/QB gibi sistemler stamina statını veya araç
  hasarını kendi yönetiyorsa `Config.Stamina.setStat` ve
  `Config.Vehicle.restoreHealth` ayarlarını `false` yapın.
- **OneSync:** Kullanılan native'lerin tamamı local player/vehicle üzerinde
  çalışır, OneSync Infinity ile uyumludur.
- **Kalıcılık:** Ayarlar `SetResourceKvp` ile client'ta saklanır
  (`Config.General.persistState = false` ile kapatılabilir).
- Kaynak durdurulduğunda (`stop player_buffs`) tüm çarpanlar ve muafiyetler
  oyunun varsayılan değerlerine döndürülür.
