-- player_buffs — client-side oyuncu buff kaynağı
-- Sunucu tarafında hiçbir script çalışmaz; tüm mantık client.lua içindedir.

fx_version 'cerulean'
game 'gta5'
lua54 'yes'

name 'player_buffs'
description 'Client-side player buffs: hasar çarpanı, sınırsız stamina, düşme hasarı yok, araç çarpışma koruması'
author 'dewost'
version '1.0.0'

client_scripts {
    'config.lua',
    'client.lua'
}
