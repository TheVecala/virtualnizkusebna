# Historie zkoušení – nasazení a model

Historie používá výhradně katalog VZ2. `song_collection_id` a
`rehearsal_collection_id` jsou stabilní odkazy na `vz2_collections`; cesta ve
storage není součást identity. Jeden řádek `vz2_rehearsal_plays` je jedno
zahrání. Jeho zdrojem je buď propojená dvojice značek v dlouhé nahrávce, nebo
výstřižek, případně obojí. Cizí klíče jsou `RESTRICT`, takže odstranění audia
zachovávající zápis historii nepoškodí a úplné odstranění zdrojového SQL
záznamu nemůže proběhnout tiše.

## Bezpečný postup pro betu

1. Znovu ověřit větev, commit a čistý pracovní strom nasazovaného checkoutu.
2. Spustit existující `_pomocne/tools/vz2_preflight.php` pro beta konfiguraci a
   pořídit zálohu společné databáze i storage.
3. Na jediném DB spojení zkontrolovat `SELECT DATABASE()`, `SHOW CREATE TABLE
   vz2_collections`, `vz2_timestamps`, `vz2_recordings` a `users`.
4. Na betě ručně spustit `_pomocne/migrations/005_vz2_rehearsal_history.sql`.
   Aplikace migraci nikdy nespouští. Opakované spuštění nemá mazat ani převádět
   data. Pokud předchozí verze skončila na syntaxi cizího klíče chybou 1064,
   spusťte opravený soubor znovu celý: sloupec a index používají `IF NOT EXISTS`
   a cizí klíč se přidá podmíněně podle `information_schema`.
5. Ověřit přidání začátku/konce, export úseků, dvě zahrání v jedné buňce,
   připojení výstřižku, stavy `deleted` a `missing` a archivaci skladby.
6. Teprve po beta smoke testu nasadit stejné PHP/JS/CSS do alfy. Protože beta a
   alfa sdílejí data, SQL migraci podruhé není nutné provádět; její
   opakovatelnost je pouze bezpečnostní vlastnost.

## Oprávnění a audit

Čtení odpovídá dnešnímu přihlášenému VZ2. Zápis historie používá stejné právo
`comment` jako timestampy a není dostupný hostovi; úplné odebrání kolekce dál
smí jen admin. Akce **Odebrat úsek z historie** odstraní přiřazení ke skladbě a zapíše audit. Časové značky a audio při této operaci zůstávají. Úmyslné odstranění celého zahrání používá samostatnou operaci historie.
Skladba s historií se při adminské mazací akci označí `archived`; její nahrávky
ani audio se touto archivací nemažou. V hlavním katalogu se archivovaná skladba
nezobrazuje, v historii se zobrazuje pod aktuálním, případně snapshotovaným
názvem.

## Záměrné hranice první verze

Od migrace 009 lze skladbu vybrat přímo v editoru pokusu v Looperu, Mixéru nebo katalogu; dokončený pokus se zařadí automaticky. Viz [společná vrstva timestampů](timestamp-layer.md). Výběr výstřižku zůstává v Historii. Server audio
nestříhá a export neposkytuje Edison/CSV automatizaci. Obecný TXT export značek
zobrazuje čas jako `mm:ss`, stejně jako TXT export úseků. Neúplné značky
export úseků vypisuje odděleně. Export pro mp3splt zachovává přesné časy.


## Pracovní plochy a maximalizace

`#workspace-surfaces` obsahuje rovnocenné pracovní plochy označené
`data-workspace`. Plocha skladby obaluje původní `#content-area` se čtyřmi
panely, historie obsahuje matici; přehrávač a katalog jsou součástí společného
rámce mimo tuto vrstvu. `Vz2Layout.showWorkspace()` přepíná viditelnost bez
odstranění obsahu panelů a bez zásahu do přehrávání. Historie při návratu
aktualizuje data, ale zachovává filtry, orientaci a posunutí matice.

Maximalizaci řídí `Vz2Layout` pro panely, historii, Nápady i přehrávač.
Ikona je přímo v hlavičce; další kliknutí nebo Escape obnoví běžné rozložení.
Přehrávač přes `registerFullscreen()` navíc zachovává sbalení, posun waveformu
a rozbalení mixu. Maximalizovaný může být vždy pouze jeden panel.


Matice obsahuje v každé buňce jediný odznak s počtem pokusů odpovídajících
aktuálnímu filtru audia. Kliknutí otevře `#history-list` s kompaktním seznamem;
každá položka ukazuje značku začátku, zdrojový soubor, výstřižek a časový úsek.
Teprve výběr položky otevře `#history-detail` včetně přehrávačů. Křížek nebo Escape v detailu
obnoví seznam. Přidávání je dostupné ze seznamu i u prázdné
buňky; host má u prázdné buňky pouze pomlčku. Propojený úsek a jeho výstřižek
se počítají jako jeden pokus.

Jednostopé audio v detailu vybírá společný zdroj přes `Vz2Audio.mountFile`:
úplnou místní kopii, případně síť. Původní nahrávka začíná na začátku pokusu,
ale dovoluje poslech i za jeho koncem; propojená karta úseku v katalogu naopak
dodržuje obě hranice. Multitrack, včetně sady s jedinou stopou, nabízí otevření
celého Mixéru na odpovídající pozici. Přechod zachovává stávající kontrolu
opuštění rozehraného přehrávače. Zavření detailu zastaví vložené audio,
uvolní jeho místní URL a zruší čekající načítání; fronta stahování pokračuje.


V dialogu Přidat pokus má každý dostupný úsek či výstřižek vlastní tlačítko
Přidat. Úsek zobrazuje název zdrojového souboru, rozsah v `mm:ss` a text značky
začátku. Po úspěšném přiřazení položka zmizí z dostupných podkladů, matice se
aktualizuje a dialog zůstane otevřený pro další přidávání. Hotovo nebo křížek
vrátí uživatele k seznamu pokusů.

## Samostatná Matice

Z hlavní nabídky lze otevřít [samostatnou Matici](../../../matice.php). Kliknutí
na počet v buňce zobrazí zahrání podle dané skladby a zkoušky. Kliknutí na
zahrání spustí dostupný výstřižek nebo úsek původní nahrávky. Šipka u položky
zobrazí poznámky, popis a informace o zdroji. Vícestopé vazby najdeš pod
seznamem s odkazem do Mixéru. Tlačítko **Prohodit osy** mění uspořádání mřížky.

Pokud máš oprávnění upravovat vazbu, otevři nabídku položky a zvol **Upravit
vazbu**. Zařazení dalšího existujícího úseku nebo výstřižku najdeš pod seznamem
buňky. Počet v buňce se aktualizuje po úspěšném zápisu. Otevřený pokus se
do počtu zahrne po označení konce, pokud je přiřazený ke skladbě.

Technické podrobnosti a regresní ověření jsou v [reportu etapy 6](seznam-zahrani-etapa-6.md).
