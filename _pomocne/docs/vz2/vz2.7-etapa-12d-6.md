# VZ2.7 · 12D.6 · Vizuální identita VZ Punk

**Čeká na vizuální kontrolu vlastníka.** [Plán](vz2.7-etapa-12d-plan.md) · [Hlášení 12D.5](vz2.7-etapa-12d-5.md)

Výchozí commit `604d442da03ccbda3c69e6aa09e434448d193ea6` byl odeslán na beta. Před změnami byla lokální větev work po načtení origin/beta shodná (0/0) a pracovní strom čistý. Bez nasazení, migrace a zápisu do uživatelských dat. Omezení zápisu na Betě zůstává v platnosti.

## Grafika a ovládání

Archiv vz-punk.zip má SHA-256 `52b2c0901d486d6f697fe12cb4e40812ddd77e96ac11b486671157db17961a30`. Všech 17 souborů je v meat/vz-punk v původní podobě. Mají průhledné i neprůhledné pixely.

- Třináct PNG 256 × 256 px převádí css/vz2-punk.css pomocí masky na barvu příslušného prvku. Zachovává celý ruční rámeček. Soubory mají názvy skladby, zkousky, nahravky, looper, mixer, matice, useky, poslech, playlisty, text-akordy, tabelatura, diskuse a napady.
- Hlavní navigace používá na desktopu 32 px, na tabletu 40 px a v levém sloupci telefonu 26 až 42 px podle výšky. V kompaktním menu na výšku je to 30 px. Menší symboly v záhlaví šetří prostor pro názvy a ovládání. Přehled v sadě chybí, proto používá Tabler stejně jako funkční operace. Postavičky zůstaly ve spodních záložkách mobilu. Levý sloupec telefonu se zatím na tablet nepřenáší.
- Garáž logo.png (512 px) je na přihlášení, při načítání a v horním panelu. Název kapely zůstává samostatným textem. Společná hlavička php/inc/vz2_identity.php odkazuje na favicon.ico (16, 32 a 48 px), app-192.png a vz2.webmanifest s ikonami 192 a 512 px. Cesty jsou relativní kvůli provozu v podsložce. Kořenová favicon je kopie dodaného ICO.
- V rozhraní včetně nápovědy, přístupných názvů a přehledů je Mapa skladby nově Tabelatura. Interní song_map, uložené názvy, vlastní názvy dokumentů ani odkazy se nemění. Samostatné starší pole Tabulatura (tablature) zůstalo beze změny.

## Dostupnost nahrávek

V css/themes.css se změnily pouze barvy značek a ovládání zdroje. Význam zůstává stejný. Proměnné --color-dot-offline a --color-dot-web určují tečky, --color-source-offline a --color-source-web včetně jejich variant s příponou -bg určují ovládání.

| Motiv a zdroj | Tečka | Symbol | Pozadí |
|---|---|---|---|
| Tmavý offline | #80B781 | #99CE9A | #263D2D |
| Tmavý web | #D0807C | #E1A19B | #472C2E |
| Světlý offline | #518156 | #33633D | #E1EFE0 |
| Světlý web | #B45B58 | #944344 | #F5E5E3 |

## Tmavé náhledy

![Skladby na telefonu na šířku](12d-6/songs-844.png)

- [Telefon na výšku](12d-6/songs-390.png) · [Nízký telefon](12d-6/songs-740.png) · [Zkoušky na šířku](12d-6/rehearsal-844.png)
- [Tablet na výšku](12d-6/songs-768.png) · [Tablet na šířku](12d-6/songs-1024.png) · [Desktop](12d-6/songs-1440.png)
- Přihlášení [na výšku](12d-6/login-390.png), [na šířku](12d-6/login-568.png) a [na desktopu](12d-6/login-1440.png)

## Ověření

- Prošly PHP lint, kontrola kompatibility JS a stránek, kontrola nápovědy (91 kartiček, 20 JSON souborů), model Tabelatury v JS i 41 kontrol v PHP a test režimu jen pro čtení.
- Izolovaný Chromium ověřil přihlašovací formulář a návratový token, načtení loga, favicon a ikon manifestu v podsložce, všech 13 masek a barvy teček v obou motivech. Formulář byl zkontrolován na pěti velikostech od 320 × 568 po 1440 × 900.
- Prošly testy pracovních prostorů, desktopových panelů, dotykového rozvržení včetně otočení, ovládání sekcí, mobilních nahrávek a Looperu, playlistů, buňky Matice a offline stavů. Test výšky odhalil příliš vysoké záhlaví. Po úpravě mezer a ikony procházejí kontroly výšky i zalamování dlouhých názvů.
- Snímky používají testovací data a režim jen pro čtení. Na skutečném telefonu a tabletu zbývá posoudit velikost kreseb, čitelnost obou motivů, odlišení zdrojů a přidání na domovskou obrazovku. Přihlášení se skutečným účtem, databázové integrace, Safari a iOS nebyly ověřeny. Otevřené funkční kontroly zůstávají pro 12E.

Vlastník povolil [12D.7](vz2.7-etapa-12d-7.md) a vizuální kontrolu 12D.6 odložil. Praktické hodnocení 12D.3 i závěrečné schválení celé etapy zůstávají otevřené.
