# VZ2.7.2 · Detail taktu · T01 a T02

Práce začala na čisté větvi vz2.7.2-2a na commitu 28f6ff6 shodném se vzdálenou větví. Mixér se neměnil.

## Ovládání

V režimu Edit otevři takt a zvol Detail taktu. Na telefonu se editor rozloží přes celé dostupné okno prohlížeče. Pokud nelze zamknout orientaci na šířku, při držení na výšku se otočí pouze dialog. Na počítači se otevře velké modální okno. Při větším počtu pozic nebo nástrojů lze posouvat samotnou mřížku. Klávesnice i akce zůstávají dostupné.

Výchozí je x. Výběr symbolu platí do další volby. Pomlčka odstraní jeden úder, Vymazat vyprázdní rozpoznané pozice najednou. Zpět vrací jednu operaci včetně hromadného vymazání. Zrušit nebo Escape zahodí změny v mřížce. Uložit přenese výsledek do rozpracovaného taktu. Následuje původní Použít nebo Přidat takt a Uložit tabelaturu. Prohlížení mapy mimo režim Edit zůstává jen pro čtení.

## Formát

Vz2BarDetail.strokes definuje pořadí kláves, textové tokeny, významy a volitelný zobrazovaný znak. Zápis (o) zaujímá jednu časovou pozici a tři textové znaky. V čistě textovém zobrazení proto může změnit zarovnání. Všech osm symbolů projde stávajícím uložením bez změny schématu.

Mřížka používá metrum šablony nebo taktu a délku rozpoznaných řádků. Při neznámém metru se použije zvolená šablona. Řádky se zkratkou nástroje, oddělovačem | a podporovanými údery se čtou přímo z textu. Při uložení se nahradí pouze upravené pozice. Ostatní řádky včetně poznámek zůstávají v původním textovém editoru pod Text a poznámka. Pokud se nenajde žádný vhodný řádek, nabídne se šablona HH, SD a BD. Do textu se připojí jen při uložení změněných úderů. Samotné otevření nezapisuje změny.

## Ověření

- Chromium, vz2_workspaces.browser.test.js --beat-grid, také s --beat-touch. Mobil a tablet 320 × 568, 568 × 320, 390 × 680, 844 × 390, 768 × 1024 a 1024 × 768. Desktop 1440 × 900. Kontrola dotyku po otočení, akcí, návratu, uložení a opětovného načtení přes izolované API.
- vz2_bar_detail.test.js a vz2_song_map.test.js ověřují deset šablon, textové operace, délky řádků, tokeny a model mapy. vz2_song_map.php prošel 42 kontrolami včetně zachování všech osmi symbolů. Nápověda prošla bez chyb.
- Bez fyzického telefonu a živé databáze. Nativní zámek orientace závisí na prohlížeči. Ověřeno otočení pomocí CSS.
