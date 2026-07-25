--[[
    player_buffs / config.lua
    ------------------------------------------------------------------
    Tüm çarpanlar, varsayılan açık/kapalı durumları ve komut isimleri
    burada tanımlıdır. Bu dosya sadece client tarafında yüklenir.
    Değer değiştirdikten sonra kaynağı yeniden başlatın:  restart player_buffs
]]

Config = {}

-- ------------------------------------------------------------------
-- GENEL
-- ------------------------------------------------------------------
Config.General = {
    -- Kaynak açılışında ana buff sistemi aktif mi? (/buff ile toggle edilir)
    enabledOnStart = true,

    -- Bildirim tipi: 'chat' (chat:addMessage), 'native' (GTA bildirimi), 'none'
    notifyStyle    = 'chat',
    chatPrefix     = '^3[BUFF]^7 ',

    -- Ayarları oturumlar arası hatırla (SetResourceKvp ile client'ta saklanır)
    persistState   = true,

    -- /buff komutu için opsiyonel tuş ataması. Boş string = atama yok.
    -- Örn: 'F7'  (oyuncu kendi Ayarlar > Tuş Atamaları menüsünden de değiştirebilir)
    toggleKey      = '',
}

-- ------------------------------------------------------------------
-- 1) HASAR ÇARPANI
-- ------------------------------------------------------------------
Config.Damage = {
    enabledOnStart = true,

    -- Ana çarpan. 1.0 = normal oyun hasarı. Küçük tutmanız önerilir.
    multiplier     = 1.5,

    -- /setdmg ile girilebilecek alt/üst sınır (istismarı engellemek için)
    minMultiplier  = 0.1,
    maxMultiplier  = 5.0,

    -- Ateşli silahlar (mermi + silahla tetiklenen patlamalar).
    -- SetPlayerWeaponDamageModifier
    applyToWeapons = true,

    -- Yakın dövüş (yumruk, sopa, bıçak). SetPlayerMeleeWeaponDamageModifier
    applyToMelee   = true,

    -- Oyuncunun kullandığı aracın çarparak verdiği hasar.
    -- SetPlayerVehicleDamageModifier
    applyToVehicle = false,

    -- Alt tipler için ayrı çarpan kullanmak isterseniz sayı yazın.
    -- nil bırakılırsa yukarıdaki `multiplier` kullanılır.
    meleeMultiplier   = nil,
    vehicleMultiplier = nil,
}

-- ------------------------------------------------------------------
-- 2) SINIRSIZ STAMINA
-- ------------------------------------------------------------------
Config.Stamina = {
    enabledOnStart = true,

    -- Stamina tazeleme aralığı (ms). Düşürmeye gerek yok; 1000 ms bile
    -- barın görünür şekilde azalmasını engeller.
    interval       = 500,

    -- Multiplayer stamina statını da 100'e sabitle (bazı framework'lerde
    -- koşu süresini kalıcı olarak uzatır). ESX/QB gibi stat yöneten
    -- sistemlerle çakışırsa false yapın.
    setStat        = false,

    -- Su altında kalma süresini de uzat (saniye). 0 = dokunma.
    maxTimeUnderwater = 0,
}

-- ------------------------------------------------------------------
-- 3) DÜŞME HASARI YOK
-- ------------------------------------------------------------------
Config.NoFall = {
    enabledOnStart = true,

    -- Düşüş sırasında izleme adımı (ms). Sadece oyuncu havadayken çalışır.
    checkInterval  = 50,

    -- Bu yüksekliğin (metre) altındaki düşüşler izlenmez — gereksiz iş yapılmaz.
    minTrackHeight = 1.5,

    -- ASIL KORUMA: düşüş boyunca oyuncuya çarpışma muafiyeti verilir, yere
    -- inince kaldırılır. Ölümcül düşüşleri de engeller.
    -- (Havadayken araç çarpması da hasar vermez — kısa süreli bir yan etki.)
    useCollisionProof = true,

    -- YEDEK KORUMA: yere inişte yine de can eksilirse, düşüş öncesi can
    -- geri verilir. Sadece WEAPON_FALL kaynaklı hasarda devreye girer,
    -- havada silahla vurulduysanız o hasar korunur.
    restoreHealth  = true,

    -- Düşüş sırasında ragdoll'a girmeyi de engelle (yere dik iner).
    preventRagdoll = false,
}

-- ------------------------------------------------------------------
-- 4) ARAÇ ÇARPMA HASARI KORUMASI (Vehicle God Mode — sadece çarpışma)
-- ------------------------------------------------------------------
Config.Vehicle = {
    enabledOnStart = true,

    -- Sadece sürücü koltuğundayken uygula. false = yolcuyken de araç korunur.
    driverOnly     = true,

    -- Çarpışma hasarı ve deformasyon kapalı olsun mu? (asıl istenen özellik)
    collisionProof = true,

    -- Kaporta ezilmesini/görsel hasarı da tamamen engelle.
    noDeformation  = true,

    -- Çarpışmadan sonra motor/kaporta/depo canı düşerse geri doldur.
    -- Silah veya patlama hasarı algılandığında geri doldurma YAPILMAZ.
    restoreHealth  = true,

    -- İSTEĞE BAĞLI: aşağıdakileri true yaparsanız araç o hasar tipine karşı
    -- da tamamen korunur (varsayılan: normal hasar alsın).
    bulletProof    = false,
    explosionProof = false,
    fireProof      = false,
    meleeProof     = false,

    -- Lastikler patlayabilsin mi? false = patlamaz.
    tyresCanBurst  = true,

    -- Araç durum kontrol aralığı (ms). Sadece araçtayken çalışır.
    checkInterval  = 200,
}

-- ------------------------------------------------------------------
-- KOMUT İSİMLERİ (başına / koymayın)
-- ------------------------------------------------------------------
Config.Commands = {
    master  = 'buff',      -- /buff          → tüm sistemi aç/kapat
    setDmg  = 'setdmg',    -- /setdmg 2.0    → hasar çarpanını ayarla
    stamina = 'stamina',   -- /stamina       → sınırsız stamina aç/kapat
    noFall  = 'nofall',    -- /nofall        → düşme hasarı korumasını aç/kapat
    vehGod  = 'vehgod',    -- /vehgod        → araç çarpma korumasını aç/kapat
    status  = 'buffstatus' -- /buffstatus    → mevcut durumu yazdır
}

-- Chat'e komut önerileri eklensin mi? (varsayılan chat kaynağı gerektirir)
Config.ChatSuggestions = true
