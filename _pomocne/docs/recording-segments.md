# Úseky nahrávek

Samostatná přihlášená stránka [Úseky nahrávek](../../useky.php) je dostupná z hlavní nabídky. Po otevření stránky je editor prázdný. V levém panelu vyber zahrání podle skladby nebo zkoušky. Na telefonu otevři **Možnosti → Výběr nahrávek**. Hledání a filtry pomáhají zúžit seznam. Pohled, vybrané skladby a filtr dostupnosti si stránka zapamatuje.

- Vybrané zahrání otevře původní nahrávku na jeho začátku. Přehrávač zůstane pozastavený a můžeš pracovat s celou nahrávkou.
- Pokud originál chybí a existuje použitelný výstřižek, otevře se od začátku se svými značkami. Historie bez dostupného audia zůstává šedá a nabízí informativní detail.
- Celou zkoušku můžeš otevřít od začátku v pohledu **Podle zkoušek**. Vícestopé nahrávky najdeš pod stejnojmenným rozbalovacím výběrem a pro poslech je otevřeš v Mixéru.
- Prázdný hlavní panel nabízí nahrávky z poslední zkoušky, pěti nebo deseti zkoušek. Osy se vždy řadí pod sebe. Ve **Výběru nahrávek** přidá **+** u skupiny i při sbalení všechny dostupné zdroje odpovídající filtru. U řádku přidá jeho zdroj. Více zahrání z jednoho souboru sdílí osu. Křížek u názvu ve výběru odebere pouze osu. Soubor i značky zůstanou uložené. Klepnutím na značku přímo na časové ose vybereš konkrétní interval; dvojklik spustí jeho poslech.

## Společná data a význam pásů

- Samostatná stránka čte seznam z `php/ajax/vz2_plays.php?context=segments` a značky vybrané nahrávky z `php/ajax/vz2_timestamps.php`. Workspace v indexu, explicitní historické odkazy a výběr vícestopých nahrávek používají existující katalog.
- Pokus může mít pouze `song_start`. Úplný úsek má také explicitně spárovaný `song_end`. Otevřené začátky zůstávají body a dovolují pokračovat v zápisu.
- Pasáž používá výhradně uložený konec. Pasáž bez konce zůstává rozpracovaným bodem bez smyčky. Příslušnost k pokusu je explicitní vazba. Panel, Looper i export používají společný kontrakt `Vz2TimestampModel`.
- Poznámky jsou body. Shodné časy a překryvy mají oddělené řádky. Pokud délka není známá, osa končí poslední značkou a není vydávána za délku audia.
- Katalog nově vrací také `recording_links[].start_timestamp_id` a `end_timestamp_id`, aby přiřazení skladby nebylo závislé na shodě časů. Jde pouze o rozšíření odpovědi existujícími sloupci.
- Barvu určuje stabilní identita skladby. Úseky bez přiřazené skladby jsou šedé. Barva není ukládána do značky.
- Společné měřítko znamená stejný čas od začátku každé nahrávky, nikoli synchronizaci podle času pořízení. Volba „Každá na celou šířku“ délky normalizuje pouze pro zobrazení.

## Rozhraní pro začlenění

Načíst `css/themes.css`, `css/vz2-segments.css`, `js/vz2-timestamp-model.js`, `js/vz2-segments-model.js`, `js/vz2-segments-panel.js` v tomto pořadí. Obal nemusí používat samostatný controller `js/vz2-segments.js`.

```js
const panel = Vz2SegmentsPanel.mount(container, {
    options: { color: 'type', scale: 'shared', zoom: 1 },
    onSelect({ recording_id, recording, segment }) {
        // segment: id, timestamp_id, end_timestamp_id, kind,
        // start_ms, end_ms (null pro bod), song_id, parent_id, boundary, source
    },
    onActivate(selection) { /* dvojklik: přehrát vybraný úsek */ }
});
panel.setData(catalog.recordings, catalog);
panel.setOptions({ wave: true, compact: true });
panel.setWaveform(recordingId, { peaks, duration_ms });
panel.setPlayhead(recordingId, currentTimeMs);
panel.select(recordingId, 't' + timestampId);
panel.clearSelection();
panel.clearWaveforms();
panel.destroy();
```

Model `Vz2SegmentsModel.build(recording, catalog)` je čistá funkce použitelná i z Node.js. Přijímá `timestamps` z katalogu nebo `entries` z timestamp API. Renderer sám nic nenačítá ani nepřehrává; události a přehrávač vlastní hostitel. Data a velikosti jsou v milisekundách. Nastavení `takes`, `passages`, `notes`, `labels` pouze filtrují vykreslení.

Editor aktualizuje časovou osu přes `vz2:timestamps-updated`. Seznam se obnoví po úspěšném zápisu značek. Po změně zdroje, výstřižku nebo historie z jiné stránky použij „Obnovit data“.

## Přehrávání a křivka

Po výběru úseku je přehrávač pod posuvnou částí s osami. Horní řada ovládá přehrávání, opakování a pozici. Ve spodní řadě jsou nástroje pro úseky, pasáže a poznámky. Na úzkém displeji lze tuto řadu posunout do strany. Hlasitost upravíš v zařízení.

Běžné nahrávky mají přehrání/pozastavení a opakování vybraného rozsahu. Body spouštějí přehrávání od značky; nelze je opakovat jako interval. Po výběru ze seznamu načte přehrávač potřebná metadata. Stávající přímé odkazy načtou audio při pokynu k přehrání. Hranice smyčky řídí HTML audio, nejde o vzorkově přesný looper. Vícestopé nahrávky odkazují do stávajícího mixéru, nikdy nepřehrávají jen první stopu jako celek.

Volitelná wavekřivka používá výhradně existující `vz2_peaks.php` GET. Nevytváří nové peaks a nestahuje celé audio pro vykreslení. Chybějící křivka je popsaná přímo v panelu. Pro multitrack zatím chybí agregovaný průběh mixu; panel zůstává funkční bez něj.

## Ověření

Postup pro integrační scénáře v PHP, MariaDB a Chromiu, regresní test časové osy a pořízení snímků je v [dokumentaci etapy 5](vz2/seznam-zahrani-etapa-5.md).

## Společná obsluha

Stránka nyní nabízí editor pokusů/pasáží, odstranění položek, místní zdroj audia a správu stahování. Podrobnosti rozhraní a omezení fronty popisuje [společná obslužná vrstva](vz2/timestamp-layer.md#sdílená-obsluha-pohledů-a-stahování).
