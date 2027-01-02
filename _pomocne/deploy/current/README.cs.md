# Úplný balíček zkušebny VZ2

Zdrojový commit a přesný obsah tohoto konkrétního balíčku jsou v manifest.json.
Jde o aktualizaci existující instalace VZ2, nikoli automatickou migraci staré VZ1.

Pro Seznam zahrání použijte [kontrolní postup etapy 7](seznam-zahrani-etapa-7-nasazeni.md).
Zahrnuje zastavení zápisů, diagnostiku 016, rozhodnutí o nasazení a obnovu obou webů.
Pole version v manifestu má hodnotu jen pro zdrojový commit označený příslušným tagem.

## Předchozí migrace a požadované schéma

Nejprve ověřte, které dřívější migrace databáze obsahuje. Dále uvedené převody
spouštějte pouze na doloženém výchozím schématu. Migrace
`2_migrace/010_vz2_song_details.sql` vyžaduje migrace 001–009. Přidává popisek
celé skladby, seznam BPM a taktů bez změny existujících dat. SQL a návod v `2_migrace/`
nepatří do veřejného webu. Podrobný postup pro alfu je v
`2_migrace/song-details-v2.1.1.md`. Již provedenou 010 na společné DB není
potřeba opakovat pro druhou instalaci.

Podle stavu společné databáze použijte následně migraci
`2_migrace/011_vz2_audio_replacement.sql` pro výměnu audia a migraci
`2_migrace/012_vz2_best_takes.sql` pro sdílený výběr na stránce `srovnavac.php`.
Výběr zahrání se po migraci plní ručně přes tlačítko **Upravit pořadí**.
Migrace `2_migrace/013_vz2_best_take_song_orders.sql` přidává osobní pořadí
skladeb v přehledu. Lze ji spustit po migraci 012.

Migrace `2_migrace/014_vz2_playlists.sql` přidává společné pojmenované playlisty
pro stránku `playlisty.php`. Proveďte ji před nasazením závislého kódu.
Návod a API kontrakt jsou v `2_migrace/playlists.md`. Stávající výběry zahrání
a nahrávky se touto migrací nemění.

Po migraci 014 proveďte jednou `2_migrace/015_vz2_playlist_plays.sql`.
Přidává stabilní vazbu položek playlistu na zahrání v matici, úseky a výstřižky.

Tento balíček vyžaduje `2_migrace/016_vz2_play_identity.sql`. Alfa a Beta
sdílejí databázi, proto aktualizujte obě instalace v jednom okně údržby se
zastavenými zápisy. Před DDL vytvořte obnovitelnou zálohu a uložte výstup
`2_migrace/seznam-zahrani-kontrola.sql`. Stejné kontroly opakujte po migraci.
Kompatibilní balíček musí být na obou webech před obnovením zápisů.
Migrace zachovává existující playlisty a nahrávky. Pořadí operací,
podmínky pokračování a obnovu určuje výše uvedený postup etapy 7.

## Kapelní šablony Tabelatury V2

Po záloze společné databáze použijte jednou
`2_migrace/018_vz2_beat_templates.sql`. Migrace přidá tabulku šablon
bez úprav skladeb a jejich historie. Nezávisí na přihlašovací migraci 017.
Po migraci ověřte přesné schéma pomocí aktuálního `vz2_preflight.php`
z repozitáře. Starší kontrola očekávající 19 tabulek novou tabulku ohlásí
jako odchylku.

Na obou webech ponechte `VZ2_SONG_MAP_V3_WRITES=false`, dokud není ověřeno
čtení, ukládání a historie sdílených detailů ve všech nasazených klientech.
Migrace sama zápis nepovolí. Při návratu zápis opět vypněte a šablony
ponechte v databázi. Po vzniku map schématu 3 používejte pouze verzi
aplikace, která jejich strukturu bezpečně zachová. Následující jednorázový
převod starších map se na schéma 3 nevztahuje.

## Tabelatura V4

Pro T06 a T07 postupujte podle `2_migrace/tabelatura-v4.md`. Převod na V4
probíhá při editaci jednotlivých skladeb. Nevyžaduje SQL ani přepis historie.
Starý postup song-map-cutover.md a nástroj pro převod na schéma 2 při tomto
nasazení nepoužívejte. Ponechte VZ2_SONG_MAP_V4_WRITES vypnuté až do ověření
obou webů. Složka 2_migrace patří mimo veřejný web.

## Soubory

Do kořene cílové aplikace nahrajte obsah `1_soubory/`, se zachováním podadresářů.
Zahrnuté jsou všechny verzované aplikační soubory mimo `_pomocne/`, včetně
kořenových stránek, podpory témat, PHP, JavaScriptu, CSS a statických souborů.

`.git/`, `.gitignore`, `_pomocne/`, manifest, tento návod a removed-files.txt
nepatří do veřejného webového adresáře. Serverový `config.php` se tímto balíčkem
nenahrazuje; zachovejte přístupové údaje a URL cílové instalace.
`config.vz2.php` je verzovaný a balíček ho obsahuje s nastavením pro betu.
Seznam výjimek je ve zdrojovém repozitáři v `_pomocne/vyjimky-nasazeni.md`.
`config.theme.php` mezi výjimky nepatří; nahrává se ve stejné podobě jako
v nasazované verzi Gitu.

## Postup

1. Zálohujte kód a konfigurace cílové instalace a společnou databázi. Zjistěte
   dosavadní nasazený commit nebo manifest a stav databázových migrací.
2. Před nasazením ověřte potřebné migrace podle návodu dané změny v
   `_pomocne/docs/`. Žádnou migraci balíček neprovádí automaticky.
3. Při zapnutém maintenance nahrajte obsah `1_soubory/`. Zachovejte cílový
   `config.php`, ochranná pravidla webserveru, databázi, uživatelské soubory
   a sdílené úložiště. Na alfě v nahraném `config.vz2.php` změňte
   `VZ2_ENVIRONMENT` z `beta` na `alpha` ještě před vypnutím maintenance.
   V `config.php` ověřte `SITE_URL` cílové instalace. Sdílený dataset a cesty
   úložiště se nemění. Pokud má cílový web zůstat pouze pro čtení, zachovejte
   `VZ2_WRITES_ENABLED=false`; verzovaný soubor má zápisy povolené.
   Nekopírujte v režimu, který automaticky maže ostatní soubory na serveru.
4. `removed-files.txt` obsahuje pouze známé soubory vyřazené původní VZ1.
   Při jejím dříve dokončeném odstranění je znovu řešit nemusíte. Pokud některý
   ještě existuje, ověřte cílovou instalaci a odstraňte jen tuto přesnou cestu;
   nikdy nemažte celé adresáře, uživatelské soubory nebo jinou instalaci.
5. Ověřte čerstvé přihlášení, oprávnění, nahrávky, přehrávání, přehled a úseky.
   Zdrojový strom sám nedokládá, že přenos na server skutečně proběhl úspěšně.
6. Uložte manifest tohoto nasazení mimo veřejný web. Identifikuje soubory,
   jejich SHA-256, zdrojový commit i případné necommitnuté změny při sestavení.
   Poznamenejte k němu ruční změnu prostředí alfy v `config.vz2.php`.

## Konfigurace a přihlašování

Pokud cílová instalace ještě nemá podporu témat, její config.php musí načítat
`config.theme.php`. Dále musí načítat svůj `config.vz2.php`, `php/auth.php`
a provádět `auth_refresh_session()`. Funkční serverový config nenahrazujte
nevyplněným vzorem nebo konfigurací jiné instalace.

Nové přihlašování jménem a heslem vyžaduje migraci 007 již před nahráním
PHP souborů. Migraci 008 proveďte až po ověření nového loginu na všech
instalacích nad společnou databází. Již provedené migrace neopakujte.
Po 008 se nevracejte k loginu založenému pouze na hesle. Podrobnosti jsou
v `_pomocne/docs/prihlasovani-jmenem.md` ve zdrojovém repozitáři.

## Deník změn, fáze 2

1. Na kopii společné databáze ověřte schéma po 018 a vyzkoušejte 019.
   Před změnou zastavte zápisy na Alfě i Betě, dokončete rozpracované
   souborové operace a ověřte obnovitelnost zálohy.
2. Jednou na společné databázi spusťte `2_migrace/019_vz2_activity.sql`.
   Dva příkazy ALTER přidávají pouze volitelné sloupce, bez indexů a bez
   doplňování historie. Při přerušení ověřte schéma a dokončete oba kroky.
   DDL může čekat na zámek a jednotlivé příkazy se potvrzují samostatně.
3. Na obou webech ověřte nový preflight. Teprve poté nasaďte nový kód,
   nejprve na Alfu, po kontrole i na Betu. Starší kód může dočasně zapisovat
   bez metadat a zná jen seskupování podle souborové operace.
4. Ověřte starou i novou událost, společné filtry, počty po nahrání více stop,
   rozbalení, otevření cíle a odmítnutí přístupu běžnému členovi.
   Při návratu zastavte zápis, vraťte předchozí kompatibilní kód a ponechte
   rozšířené schéma i novou historii. Neměňte nastavení zápisu Mapy skladby.
