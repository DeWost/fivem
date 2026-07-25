--[[
    player_buffs / client.lua
    ------------------------------------------------------------------
    Client-side oyuncu buff sistemi. Sunucuya hiçbir event gönderilmez,
    sunucu tarafında çalışan kod yoktur.

    Özellikler
      1) Hasar çarpanı        — silah / yakın dövüş / araç çarpma hasarı
      2) Sınırsız stamina     — koşu, yüzme, tırmanma
      3) Düşme hasarı yok     — çarpışma muafiyeti + can geri yükleme
      4) Araç çarpma koruması — sadece çarpışma hasarı, diğerleri normal

    Tasarım notu: her frame çalışan döngü yoktur. Dört adet uyarlanabilir
    thread vardır; ilgili özellik kapalıyken veya durum değişmediğinde
    uzun Wait() ile bekler (0.5–1 sn). Kısa aralık yalnızca oyuncu
    havadayken veya araçtayken kullanılır.
]]

-- ------------------------------------------------------------------
-- DURUM
-- ------------------------------------------------------------------
local State = {
    master     = Config.General.enabledOnStart,
    damage     = Config.Damage.enabledOnStart,
    stamina    = Config.Stamina.enabledOnStart,
    noFall     = Config.NoFall.enabledOnStart,
    vehGod     = Config.Vehicle.enabledOnStart,
    multiplier = Config.Damage.multiplier,
}

local KVP_KEY   = 'player_buffs_state'
local FALL_HASH = GetHashKey('WEAPON_FALL')

-- Bir özellik gerçekten aktif mi? (ana anahtar + kendi anahtarı)
local function isOn(feature)
    return State.master and State[feature]
end

-- ------------------------------------------------------------------
-- KALICILIK (client KVP — sunucuya gitmez)
-- ------------------------------------------------------------------
local function saveState()
    if not Config.General.persistState then return end
    SetResourceKvp(KVP_KEY, json.encode(State))
end

local function loadState()
    if not Config.General.persistState then return end
    local raw = GetResourceKvpString(KVP_KEY)
    if not raw then return end
    local ok, saved = pcall(json.decode, raw)
    if not ok or type(saved) ~= 'table' then return end
    for k, v in pairs(saved) do
        if State[k] ~= nil and type(v) == type(State[k]) then
            State[k] = v
        end
    end
end

-- ------------------------------------------------------------------
-- BİLDİRİM
-- ------------------------------------------------------------------
local function notify(msg)
    local style = Config.General.notifyStyle
    if style == 'none' then return end

    if style == 'native' then
        BeginTextCommandThefeedPost('STRING')
        AddTextComponentSubstringPlayerName(msg:gsub('%^%d', ''))
        EndTextCommandThefeedPostTicker(false, true)
    else
        TriggerEvent('chat:addMessage', {
            args = { Config.General.chatPrefix .. msg }
        })
    end
end

local function onOff(v)
    return v and '^2AÇIK^7' or '^1KAPALI^7'
end

-- ------------------------------------------------------------------
-- 1) HASAR ÇARPANI
-- ------------------------------------------------------------------
-- Modifier'lar oyuncu yeniden doğduğunda / oturum değiştiğinde sıfırlanır,
-- bu yüzden ana thread tarafından periyodik olarak yeniden uygulanır.
local function applyDamageModifiers()
    local player = PlayerId()
    local cfg    = Config.Damage
    local active = isOn('damage')

    local base    = active and State.multiplier or 1.0
    local melee   = active and (cfg.meleeMultiplier   or State.multiplier) or 1.0
    local vehicle = active and (cfg.vehicleMultiplier or State.multiplier) or 1.0

    if cfg.applyToWeapons or not active then
        SetPlayerWeaponDamageModifier(player, base + 0.0)
    end
    if cfg.applyToMelee or not active then
        SetPlayerMeleeWeaponDamageModifier(player, melee + 0.0, true)
    end
    if cfg.applyToVehicle or not active then
        SetPlayerVehicleDamageModifier(player, vehicle + 0.0)
    end
end

-- ------------------------------------------------------------------
-- 2) SINIRSIZ STAMINA
-- ------------------------------------------------------------------
local function applyStaminaStat()
    if Config.Stamina.setStat then
        StatSetInt(GetHashKey('MP0_STAMINA'), 100, true)
    end
end

CreateThread(function()
    local cfg = Config.Stamina
    applyStaminaStat()

    while true do
        local wait = 1000

        if isOn('stamina') then
            wait = cfg.interval
            local ped = PlayerPedId()

            -- Stamina'yı %100'e geri doldurur (bar hiç azalmıyormuş gibi görünür).
            RestorePlayerStamina(PlayerId(), 1.0)

            if cfg.maxTimeUnderwater > 0 then
                SetPedMaxTimeUnderwater(ped, cfg.maxTimeUnderwater + 0.0)
            end
        end

        Wait(wait)
    end
end)

-- ------------------------------------------------------------------
-- 3) DÜŞME HASARI YOK
-- ------------------------------------------------------------------
local function setFallProof(ped, enabled)
    -- Sadece "collision" muafiyeti; mermi/patlama/yakın dövüş etkilenmez.
    SetEntityProofs(ped, false, false, false, enabled, false, false, false, false)
end

CreateThread(function()
    local cfg       = Config.NoFall
    local tracking  = false
    local proofed   = false
    local ragdolled = false
    local saved     = 0

    local function stopTracking(ped)
        if proofed then
            setFallProof(ped, false)
            proofed = false
        end
        if ragdolled then
            SetPedCanRagdoll(ped, true)
            ragdolled = false
        end
        tracking = false
    end

    while true do
        local wait = 500

        if isOn('noFall') then
            local ped = PlayerPedId()

            if IsEntityDead(ped) then
                if tracking then stopTracking(ped) end
            elseif IsPedFalling(ped) and not IsPedInParachuteFreeFall(ped) then
                wait = cfg.checkInterval

                if not tracking and GetEntityHeightAboveGround(ped) >= cfg.minTrackHeight then
                    tracking = true
                    ClearEntityLastWeaponDamage(ped)

                    if cfg.useCollisionProof then
                        setFallProof(ped, true)
                        proofed = true
                    end
                    if cfg.preventRagdoll then
                        SetPedCanRagdoll(ped, false)
                        ragdolled = true
                    end
                end

                -- Havadayken canı örneklemeye devam et: yere inene kadar
                -- alınan (örn. silah) hasarı geri vermeyelim, sadece
                -- iniş anındaki kaybı telafi edelim.
                if tracking then
                    saved = GetEntityHealth(ped)
                end
            elseif tracking then
                -- Yere indi: birkaç frame bekleyip hasarı kontrol et.
                wait = 0
                Wait(0)

                if cfg.restoreHealth
                   and not IsEntityDead(ped)
                   and GetEntityHealth(ped) < saved
                   and HasEntityBeenDamagedByWeapon(ped, FALL_HASH, 0) then
                    SetEntityHealth(ped, saved)
                end

                ClearEntityLastWeaponDamage(ped)
                stopTracking(ped)
            end
        elseif tracking then
            stopTracking(PlayerPedId())
        end

        Wait(wait)
    end
end)

-- ------------------------------------------------------------------
-- 4) ARAÇ ÇARPMA HASARI KORUMASI
-- ------------------------------------------------------------------
local vehState = { entity = 0, engine = 0.0, body = 0.0, tank = 0.0 }

local function applyVehicleProtection(veh)
    local cfg = Config.Vehicle

    SetEntityProofs(veh,
        cfg.bulletProof,      -- mermi
        cfg.fireProof,        -- ateş
        cfg.explosionProof,   -- patlama
        cfg.collisionProof,   -- ÇARPIŞMA  ← asıl istenen
        cfg.meleeProof,       -- yakın dövüş
        false, false, false)

    if cfg.noDeformation then
        SetVehicleStrong(veh, true)               -- kaporta ezilmez
        SetVehicleCanBeVisiblyDamaged(veh, false) -- görsel hasar yok
    end

    SetVehicleTyresCanBurst(veh, cfg.tyresCanBurst)

    vehState.entity = veh
    vehState.engine = GetVehicleEngineHealth(veh)
    vehState.body   = GetVehicleBodyHealth(veh)
    vehState.tank   = GetVehiclePetrolTankHealth(veh)
end

local function clearVehicleProtection()
    local veh = vehState.entity
    vehState.entity = 0

    if veh ~= 0 and DoesEntityExist(veh) then
        SetEntityProofs(veh, false, false, false, false, false, false, false, false)
        SetVehicleStrong(veh, false)
        SetVehicleCanBeVisiblyDamaged(veh, true)
        SetVehicleTyresCanBurst(veh, true)
    end
end

CreateThread(function()
    local cfg = Config.Vehicle

    while true do
        local wait = 500

        if isOn('vehGod') then
            local ped = PlayerPedId()
            local veh = GetVehiclePedIsIn(ped, false)

            local eligible = veh ~= 0
                and (not cfg.driverOnly or GetPedInVehicleSeat(veh, -1) == ped)

            if eligible then
                wait = cfg.checkInterval

                if vehState.entity ~= veh then
                    clearVehicleProtection()
                    applyVehicleProtection(veh)
                elseif cfg.restoreHealth then
                    local engine = GetVehicleEngineHealth(veh)
                    local body   = GetVehicleBodyHealth(veh)
                    local tank   = GetVehiclePetrolTankHealth(veh)

                    -- Silah/patlama hasarı algılandıysa dokunma: o hasar
                    -- normal şekilde kalsın, referans değerleri güncelle.
                    if HasEntityBeenDamagedByWeapon(veh, 0, 2) then
                        ClearEntityLastWeaponDamage(veh)
                        vehState.engine, vehState.body, vehState.tank = engine, body, tank
                    else
                        if engine < vehState.engine then SetVehicleEngineHealth(veh, vehState.engine) end
                        if body   < vehState.body   then SetVehicleBodyHealth(veh, vehState.body)     end
                        if tank   < vehState.tank   then SetVehiclePetrolTankHealth(veh, vehState.tank) end

                        -- Tamir edildiyse referansı yukarı taşı.
                        if engine > vehState.engine then vehState.engine = engine end
                        if body   > vehState.body   then vehState.body   = body   end
                        if tank   > vehState.tank   then vehState.tank   = tank   end

                        if cfg.noDeformation then
                            SetVehicleDeformationFixed(veh)
                        end
                    end
                end
            elseif vehState.entity ~= 0 then
                -- Araçtan inildi (veya sürücü koltuğu bırakıldı) → koruma kalkar.
                clearVehicleProtection()
            end
        elseif vehState.entity ~= 0 then
            clearVehicleProtection()
        end

        Wait(wait)
    end
end)

-- ------------------------------------------------------------------
-- ANA THREAD — hasar çarpanlarını canlı tutar (respawn / oturum değişimi)
-- ------------------------------------------------------------------
CreateThread(function()
    loadState()
    applyDamageModifiers()

    while true do
        Wait(1000)
        applyDamageModifiers()
    end
end)

-- ------------------------------------------------------------------
-- KOMUTLAR
-- ------------------------------------------------------------------
local function printStatus()
    notify(('Sistem: %s ^7| Hasar: %s ^7(x%.2f) ^7| Stamina: %s ^7| Düşme: %s ^7| Araç: %s')
        :format(onOff(State.master), onOff(State.damage), State.multiplier,
                onOff(State.stamina), onOff(State.noFall), onOff(State.vehGod)))
end

RegisterCommand(Config.Commands.master, function()
    State.master = not State.master
    applyDamageModifiers()
    if not State.master then clearVehicleProtection() end
    saveState()
    notify('Tüm buff sistemi: ' .. onOff(State.master))
end, false)

RegisterCommand(Config.Commands.setDmg, function(_, args)
    local cfg = Config.Damage
    local value = tonumber(args[1])

    if not value then
        notify(('Kullanım: ^5/%s [%.1f - %.1f]^7 — şu an x%.2f')
            :format(Config.Commands.setDmg, cfg.minMultiplier, cfg.maxMultiplier, State.multiplier))
        return
    end

    if value < cfg.minMultiplier then value = cfg.minMultiplier end
    if value > cfg.maxMultiplier then value = cfg.maxMultiplier end

    State.multiplier = value
    applyDamageModifiers()
    saveState()
    notify(('Hasar çarpanı: ^5x%.2f^7'):format(State.multiplier))
end, false)

RegisterCommand(Config.Commands.stamina, function()
    State.stamina = not State.stamina
    saveState()
    notify('Sınırsız stamina: ' .. onOff(State.stamina))
end, false)

RegisterCommand(Config.Commands.noFall, function()
    State.noFall = not State.noFall
    saveState()
    notify('Düşme hasarı koruması: ' .. onOff(State.noFall))
end, false)

RegisterCommand(Config.Commands.vehGod, function()
    State.vehGod = not State.vehGod
    if not State.vehGod then clearVehicleProtection() end
    saveState()
    notify('Araç çarpma koruması: ' .. onOff(State.vehGod))
end, false)

RegisterCommand(Config.Commands.status, printStatus, false)

if Config.General.toggleKey ~= '' then
    RegisterKeyMapping(Config.Commands.master, 'Buff sistemini aç/kapat',
        'keyboard', Config.General.toggleKey)
end

if Config.ChatSuggestions then
    CreateThread(function()
        Wait(1000)
        TriggerEvent('chat:addSuggestion', '/' .. Config.Commands.master,  'Tüm buff özelliklerini aç/kapat')
        TriggerEvent('chat:addSuggestion', '/' .. Config.Commands.setDmg,  'Hasar çarpanını ayarla', {
            { name = 'çarpan', help = ('%.1f - %.1f arası (1.0 = normal)')
                :format(Config.Damage.minMultiplier, Config.Damage.maxMultiplier) }
        })
        TriggerEvent('chat:addSuggestion', '/' .. Config.Commands.stamina, 'Sınırsız stamina aç/kapat')
        TriggerEvent('chat:addSuggestion', '/' .. Config.Commands.noFall,  'Düşme hasarı korumasını aç/kapat')
        TriggerEvent('chat:addSuggestion', '/' .. Config.Commands.vehGod,  'Araç çarpma korumasını aç/kapat')
        TriggerEvent('chat:addSuggestion', '/' .. Config.Commands.status,  'Mevcut buff durumunu göster')
    end)
end

-- ------------------------------------------------------------------
-- TEMİZLİK — kaynak durdurulduğunda her şey oyunun varsayılanına döner
-- ------------------------------------------------------------------
AddEventHandler('onResourceStop', function(resource)
    if resource ~= GetCurrentResourceName() then return end

    local player = PlayerId()
    SetPlayerWeaponDamageModifier(player, 1.0)
    SetPlayerMeleeWeaponDamageModifier(player, 1.0, true)
    SetPlayerVehicleDamageModifier(player, 1.0)

    local ped = PlayerPedId()
    if DoesEntityExist(ped) then
        setFallProof(ped, false)
        SetPedCanRagdoll(ped, true)
    end

    clearVehicleProtection()
end)
