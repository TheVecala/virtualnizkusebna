# VZ2.7 · 12D.3 · Návrat a jemná korekce smyčky

**Vlastník předběžně schválil G02 a G05 na commitu `dcf73c4` a povolil pokračovat krokem 12D.5. Praktické hodnocení zůstává otevřené.** Výchozí commit `552fd0de766737c7e43e455d2706f331c71290cc` na lokální větvi `work` odpovídal po načtení vzdálené větve `origin/beta` (0/0). Pracovní strom byl čistý. Podle [plánu](vz2.7-etapa-12d-plan.md) předcházela tomuto kroku 12D.4.

## G02 · Návrat

Mixér, maximalizovaný Looper a maximalizované panely mají v záhlaví vlevo nahoře šipku Tabler o velikosti 22 px. Proměnná `--workspace-back-size` určuje plochu tlačítka 34 px pro myš a 40 px pro dotyk. Panely a Looper využívají stávající tlačítko maximalizace s aktualizovaným přístupným názvem. Po návratu se obnoví předchozí rozvržení. Sbalení ukotveného Looperu zůstává na šipce u jeho okraje. Opuštění Mixéru nadále pozastaví jeho vlastní přehrávání.

Do šířky 360 px se vedle názvu skryje dekorativní ikona typu kolekce a zkrátí se posuvník hlasitosti maximalizovaného Looperu. Tím se uvolní místo pro název a ovládání bez dalšího řádku.

## G05 · Smyčka

Pod průběhem nahrávky jsou vedle sebe **− A +**, **− B +**, **Smyčka** a **×**. Časy ukazují i milisekundy. Nastavené hranice mají zvýrazněný okraj, aktivní smyčka výplň a podtržení. V úzkém prostoru zůstává u smyčky ikona a přístupný název.

Výchozí krok je 50 ms. Volitelná hodnota `window.VZ2.loopStepMs` v konfiguraci stránky před načtením `vz2-player.js` přijímá kladné celé číslo v milisekundách. Podržení začne opakovat po 400 ms a pokračuje po 100 ms. Klepnutí či aktivace klávesnicí posune hranici jednou. Nedostupný je posun nenastavené hranice, při neznámé délce nebo pokud celý krok nesplní 0 ≤ A < B ≤ délka. Samostatnou A lze korigovat do doby před koncem souboru.

Posun aktualizuje průběh, pracovní rozsah a sdílení. Při přehrávání mimo nový interval se pokračuje od A. Běžící smyčka z časové značky dostane vlastní pracovní rozsah, původní značka zůstane beze změny. Přehrávač, obsluha konce nahrávky a formát odkazů zůstávají zachované.

## Ověření

- Izolovaný Chromium s testovacími daty a zvukem WAV. Sada `vz2_workspaces.browser.test.js` prošla jako celek i s volbami `--loop-adjust`, `--mobile-looper`, `--touch-layout`, `--section-controls`, `--desktop-panels` a `--mobile-recordings`.
- Ověřeny mezní hodnoty, výchozí krok 50 ms, dotykový krok 25 ms, klávesnice, držení myší a uvolnění, přiblížení, pohyb značky, sdílení a opětovné načtení, oddělení od uložené značky, přehrávání při otočení bez výměny audia, návraty a pozastavení Mixéru.
- Prošly také testy lokálního přehrávače, zásuvky Looperu, režimu pouze pro čtení, playlistů a offline režimu. Kontrola syntaxe PHP, kompatibility prohlížečů a nápovědy (91 kartiček) bez chyb.
- Bez nasazení, migrace a zápisu do uživatelských dat. Běh na PHP 8.1.32 a MariaDB 11.4.12 nebyl ověřen. Na skutečném telefonu a tabletu zbývá vyzkoušet přesnost dotyku, podržení a návrat při otočení. Safari a iOS samostatně. Otevřené kontroly předchozích etap včetně F02, A12–A13 a A45 zůstávají pro 12E.

## Tmavé náhledy v režimu pouze pro čtení

![Looper na telefonu na šířku](12d-3/loop-844.png)

| Rozlišení | Smyčka | Maximalizovaný panel | Návrat z Mixéru |
| --- | --- | --- | --- |
| 844 × 390 | [Looper](12d-3/loop-844.png) | [Nahrávky](12d-3/panel-844.png) | [Mixér](12d-3/mix-844.png) |
| 568 × 320 | [Looper](12d-3/loop-568.png) | [Nahrávky](12d-3/panel-568.png) | [Mixér](12d-3/mix-568.png) |
| 390 × 844 | [Looper](12d-3/loop-390.png) | [Nahrávky](12d-3/panel-390.png) | [Mixér](12d-3/mix-390.png) |
| 320 × 568 | [Looper](12d-3/loop-320.png) | [Nahrávky](12d-3/panel-320.png) | [Mixér](12d-3/mix-320.png) |
| 1024 × 768 | [Looper](12d-3/loop-1024.png) | [Nahrávky](12d-3/panel-1024.png) | [Mixér](12d-3/mix-1024.png) |
| 1440 × 900 | [Looper](12d-3/loop-1440.png) | [Nahrávky](12d-3/panel-1440.png) | [Mixér](12d-3/mix-1440.png) |
