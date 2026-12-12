# Seznam zahrání – etapa 4

Výchozí větev `work` byla čistá a odpovídala čerstvě načtené `origin/beta` na commitu `37f8db5135ee8040e91b8052874b2a4b4c65dfdc`. Editor na `playlisty.php` teď při otevření vytvoří `Vz2PlaysList` v kontextu `playlists`. Společná komponenta načte jednu projekci API v1 a vlastní seskupení, vyhledávání, filtry, preference, rozbalení a detail. Zavření editoru uvolní komponentu, požadavky i náhled. Návrat do editoru použije uložené preference a sbalené skupiny.

Hlavní akce respektuje `actions.add_to_playlist.allowed`. Koncept přidává `play_id` nebo `recording_id`. Opakované přidání stejné identity je blokované stejně jako dřív. Rozdílné typy historických odkazů zůstávají oddělené. Plus se po přidání změní na zaškrtnutí a stav se oznámí čtečce. Uložení zachovává identitu původních řádků včetně nedostupných historických položek. Stávající úložiště playlistů a serverová kontrola revize zůstávají beze změny.

`Vz2PlaysList.setAddedItems(ids)` je nové volitelné rozhraní pro synchronizaci přidaných identit s editorem. Aktualizuje pouze ovládání dotčených viditelných řádků a zakáže jejich hlavní akci. Metadata, skupiny, filtry, pozice, kontextové menu a detail ponechá. Rozhraní JSON zůstává ve verzi 1.

Náhled používá `Vz2PlaylistQueue` s jednou položkou a adaptér `Vz2PlayPreview` vyčleněný ze stránky Nahrávky. Ověření před poslechem volá detail aktuální projekce, respektuje její časové hranice a používá existující IndexedDB. Při výpadku ověření lze použít uloženou kopii odpovídající známému souboru a verzi. Výslovné zamítnutí serverem má přednost. Náhled pozastaví hlavní frontu. Zavření náhledu ponechá frontu na její pozici, odkud ji lze znovu ručně spustit. Uzavřený úsek končí na své značce, náhled otevřeného úseku bez klipu je dostupný od začátku do konce souboru, přidání takového úseku je zakázáno.

Etapa 6 byla aktualizována v plánu. Samostatná `matice.php` zachová všechny současné funkce Matice a společný seznam vloží do detailu buňky. Implementace má být sdílitelná s budoucím indexem. Dosavadní Matice v indexu musí zůstat funkční a sjednocení hlavního indexu má vlastní pozdější etapu. [Plán](seznam-zahrani-audit.md) · [Připravenost](seznam-zahrani-etapa-2.md#připravenost-na-další-schválené-etapy)

### Ověření

Cílená sada `playlist-picker` prošla v 29 kontrolách nad izolovanou MariaDB 11.4.12, PHP 8.1 a Chromium s fyzickými WAV. Ověřila pět podporovaných typů přidání, odmítnutí otevřeného úseku bez klipu i chybějícího audia, uložení starých řádků včetně nedostupného, oba pohledy, zachování filtrů a scrollu, klávesnici a role. Náhled ověřil skutečný začátek i konec, pozastavení fronty, ukončení audia, lokální kopii při výpadku ověření a odmítnutí po změně fyzické dostupnosti. Otevření editoru nepřidalo žádný požadavek na audio ani waveform. Přidávání, přepnutí pohledu a klientské filtry nevyžádaly další projekci.

| Regrese | Výsledek |
| --- | ---: |
| Playlisty včetně browser testu | 33 kontrol |
| Společná API projekce a komponenta v Chromium | 38 kontrol |
| Samostatné Nahrávky v Chromium | 29 kontrol |
| Obecné HTTP integrace | 204 kontrol |
| Izolovaný browser test komponenty | prošel |

Test `VZ2_TEST_SUITE=playlist-picker node _pomocne/tests/vz2_integration.test.js` potřebuje `PHP_BIN`, vyhrazený lokální `VZ2_TEST_DB_PORT` a dostupné Chromium. Snímky z běhu pro šířky 1 260 a 390 px jsou v pomocném adresáři `_pomocne/.runtime/playlist-picker-4/`. Pro regeneraci zadejte `VZ2_PLAYLIST_PICKER_SCREENSHOTS` s existujícím adresářem. Šířka 820 px pro tablet je součástí ověření rozložení. Safari a nasazený hosting zůstávají k ověření.

Při integraci se opravilo oříznutí ovládání nabídky v rolovacím panelu, šířka checkboxu pod styly editoru, mobilní posun panelu při růstu konceptu a návrat focusu po zavření náhledu. Běhy neodhalily žádnou další závadu k zápisu do evidence.

### Změněné soubory

- Editor a styly `playlisty.php`, `js/vz2-playlists.js` a `css/vz2-playlists.css`.
- Sdílený seznam a náhled `js/vz2-plays-list.js`, `js/vz2-play-preview.js`, `js/vz2-recordings-page.js` a `nahravky.php`.
- Testy `_pomocne/tests/vz2_integration.test.js`, `vz2_plays.integration.js`, `vz2_playlist_picker.browser.js`, `vz2_playlist_plays.browser.js` a `vz2_playlists.browser.js`.
- Dokumentace `playlists.md`, `seznam-zahrani-audit.md`, `seznam-zahrani-etapa-2.md` a tento soubor.
