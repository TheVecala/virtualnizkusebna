# VZ2.7 · Fáze 26E · Podržet v zařízení v Poslechu v autě

**Ke schválení.** Výchozí větev `work` byla čistá na commitu `1717ca44`, shodném s načtenou větví `origin/beta`. Výsledný commit této fáze vrátí z kořene repozitáře `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/bod26e/README.md`.

## Použití

Ikona telefonu vpravo nahoře má dotykovou plochu 44 × 44 px. Funguje i v Poslechu otevřeném ze sdíleného odkazu. U jedné položky zařadí příslušný soubor do fronty. U úseku originálu nebo kapitoly uloží celý soubor zkoušky. U samostatného výstřižku uloží soubor výstřižku.

U více položek se otevře výběr v pořadí playlistu. Teprve potvrzení spustí ukládání. Uložené položky zůstávají zaškrtnuté a zamčené. Odškrtnutí neodstraňuje místní kopie. Součet počítá vybrané položky, každou verzi souboru započítá jen jednou. Neznámou velikost označí zvlášť.

Červená tečka označuje web, dutá červená částečné uložení a zelená dostupnou místní kopii. Při ukládání se zobrazují procenta, pokud je fronta zná, jinak výpustka. Vykřičník signalizuje chybu. Opětovné klepnutí umožní zkusit uložení znovu. U playlistu je chyba vidět také na dotčených řádcích.

## Napojení

Obě stránky používají stejný pohled `php/inc/vz2_car_view.php`. Modul `js/vz2-car-downloads.js` řídí výběr a zobrazení stavů. Metoda `update` přijímá položky stávající fronty Playlistů, `clear` uvolní odběry při zavření a ponechá stažení běžet. Identitu určuje `Vz2Downloads.key` z prostředí, ID a SHA-256 souboru. Kontrolu velikosti a platnosti, frontu, stahování a zápis do IndexedDB nadále zajišťuje `Vz2Downloads`. Funkce `watch` má volitelný callback při chybě čtení. Poslech sleduje frontu přes `subscribe` a `snapshot`. Nezměnily se databáze, oprávnění, přehrávací engine ani správa místních souborů.

## Co funguje bez připojení

- V již načtené stránce se při otevření nahrávky použije úplná místní kopie přes URL `blob:`. U dříve načteného playlistu lze přejít na další uloženou položku i automaticky. Při nedostupnosti sítě ověřuje `Vz2PlaylistStore.resolve` místní soubor a respektuje dříve zamítnutý přístup. Chybějící kopie vyvolá hlášení a lze vybrat jinou nahrávku.
- Zavření a opětovné otevření Poslechu v načtené stránce ponechá katalog a dostupná data v paměti. Dříve načtené kapitoly zůstávají v `Vz2TimestampStore`. První načtení chybějících značek, ukládání hodnocení a načtení nového playlistu vyžadují server.
- Ukládání nemění zdroj již hrajícího média. Tečka může po stažení zezelenat, zatímco Play stále ukazuje web. Při výpadku běží původní přenos jen po dobu dostupné vyrovnávací paměti. Pro jistý poslech z místní kopie otevři položku znovu v načtené stránce. U dlouhého rozběhnutého přenosu nelze zaručit automatické přepnutí bez výpadku.
- **Nové načtení stránky včetně dříve navštíveného sdíleného odkazu bez sítě nefunguje.** Chromium při obnovení odkazu ohlásilo `ERR_INTERNET_DISCONNECTED`. Aplikace nemá service worker pro offline navigaci. HTML s přihlášením generuje PHP a obnovení cíle vyžaduje autorizovaný katalog nebo playlist. Samotné audio v IndexedDB neobsahuje rozhraní, vazby na položky ani kapitoly.

Pro budoucí podporu nového otevření bez sítě navrhujeme obsloužit navigaci přes service worker se statickým rozhraním bez přihlašovacích údajů. Ke stávajícím zvukovým souborům by bylo potřeba ukládat verzovaná metadata podle účtu a prostředí včetně kapitol a identifikátorů sdílených cílů. Před zavedením je nutné vyřešit dobu platnosti oprávnění, odhlášení, změnu účtu a odebrání přístupu. Tato změna není součástí 26E.

## Ověření

Testy proběhly v Chromiu s testovacími WAV, skutečnou IndexedDB a izolovanými daty. Offline scénáře využily vypnutí sítě kontextu prohlížeče. Testy na fyzických telefonech ani v produkci neproběhly.

| Sada | Výsledek |
| --- | --- |
| `vz2_index_playlists.browser.test.js --car-offline` | Prošlo. Uložení z odkazu bez události pause, seeking nebo emptied, pokračování krátkého audia po výpadku, opětovné otevření z IndexedDB, samostatný úsek, zkouška s kapitolou a automatický přechod mezi úseky. |
| Výběr a chyby ve stejné sadě | Prošlo. Dva úseky jednoho souboru znamenaly 2 položky, 0,9 MB a jeden požadavek. Tři unikátní soubory ze čtyř položek. Po HTTP 503 se opakoval jen chybný soubor. Ověřen nulový výběr, vše uloženo, částečné uložení a pevná poloha potvrzení při rolování 41 položek. |
| `vz2_integration.test.js`, sada `share` | Prošlo 35 kontrol s PHP a MariaDB včetně sdílené zkoušky, úseku a stejného souboru ve dvou položkách na indexu i v samostatných Playlistech. |
| `vz2_offline.browser.test.js`, `vz2_listening.browser.test.js`, `vz2_index_playlists.browser.test.js` | Všechny tři regresní sady prošly, včetně neúplných kopií, odvolání oprávnění, izolace Looperu a přehrávání playlistu. |

### Snímky obrazovky

[Horní řádek](recording.png) · [Částečně uložený playlist](partial.png)

| Mobil | Tablet | Desktop |
| --- | --- | --- |
| [320 × 680](files-320.png), [390 × 844](files-390.png), [844 × 390](files-844.png) | [820 × 1180](files-820.png), [1180 × 820](files-1180.png) | [1440 × 940](files-1440.png) |

Na všech rozměrech zůstalo potvrzení viditelné, vodorovné přetečení nebylo zjištěno. Bez dalších známých odchylek od zadání. Fáze 27 nebyla zahájena.
