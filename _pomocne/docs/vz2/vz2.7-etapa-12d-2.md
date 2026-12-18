# VZ2.7 · 12D.2 · Typografie a čitelnost

Aktualizace po kontrole 12D.4 · [navigace telefonu na šířku a velikost technických údajů](vz2.7-etapa-12d-4.md).

[Plán etapy](vz2.7-etapa-12d-plan.md) · [Schválené rozvržení](vz2.7-etapa-12d-1.md) · [Otevřené kontroly pro 12E](vz2.7-testovaci-plan.md#otevřené-kontroly-pro-12e)

## Výsledek vizuální kontroly

Vlastník odmítl zvětšení písma v návrhu `cf3baa8`. Velikosti a váhy písma se vracejí na stav `8bd56dd` v obou motivech včetně samostatných stránek. Původní návrh G01 se tím nahrazuje. Zůstává oprava kontrastu ve světlém motivu, zalamování názvů a tlačítek, čitelná šipka editoru a prostor pro názvy v úzkých panelech.

**Aktuální snímky** · [Mobil 568 × 320](12d-2/restored-568.png) · [844 × 390](12d-2/restored-844.png) · [390 × 844](12d-2/restored-390.png) · [Tablet](12d-2/restored-1024.png) · [Desktop](12d-2/restored-1200.png)

![Obnovené písmo](12d-2/restored-568.png)

V Chromiu se velikosti devíti sledovaných prvků shodují s výchozím měřením ve všech osmi porovnaných stavech. Na 568 × 320 zůstává vidět pět úplných řádků. Prošly kontroly mobilních nahrávek, jednoho až čtyř desktopových panelů, dotykového rozvržení, záhlaví sekcí a samostatného lokálního přehrávače. Skutečná zařízení zůstávají k praktickému ověření. Následuje 12D.4 před 12D.3.

---

## Archiv zamítnutého návrhu se zvětšeným písmem · cf3baa8

Při běžné velikosti písma na telefonu 568 × 320 zůstává první řádek na souřadnici 103 px od horního okraje a vejde se všech pět testovacích nahrávek. Technické údaje se zvětšily z necelých 8 na 13 px. Při zvětšení písma na 125 % jsou vidět čtyři celé řádky.

![Nahrávky na telefonu na šířku ve světlém režimu](12d-2/after-568.png)

## Výchozí stav a rozsah

Po načtení vzdálené větve ukazovala `origin/beta` na `fbc155ea7cc0ab1a22d56c8b4fb3a1912b56cfba`. Místní čistá větev `work` bez upstreamu obsahovala navíc schválené změny `476c737` a `8bd56dd`. Pracovní větev `vz27-12d2` vznikla z ověřené Bety a přímým posunem převzala oba commity. Výchozí commit 12D.2 je `8bd56dded93a1e12e37d3c5c6ef314e5821b72d0`. Výsledný commit určí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-12d-2.md`.

Změny aplikace se omezují na CSS. Rozhraní používá dosavadní system-ui a pro akordy a zarovnané zápisy stávající neproporcionální písmo. Stejné neproporcionální písmo vykresluje znak ↗ pro otevření editoru, který v testovaném systémovém písmu chyběl. Texty ovládání a význam kartiček nápovědy zůstávají platné. Neproběhlo nasazení, změna konfigurace, zápis do uživatelských dat ani migrace.

## Co se změnilo

Vnořené relativní velikosti se v seznamu dříve násobily. Měření na 568 × 320 ve světlém motivu se zavřenými filtry ukazuje rozdíl ve výsledných velikostech v CSS pixelech.

| Prvek | Před | Nyní | Společná proměnná |
|---|---:|---:|---|
| Nadpis panelu | 13 | 16 | `--vz2-type-panel` |
| Skupina | 12 | 14 | `--vz2-type-main` |
| Název celé zkoušky | 9,7 | 14 | `--vz2-type-main` |
| Název nahrávky | 10,5 | 14 | `--vz2-type-main` |
| Štítek | 8,4 | 13 | `--vz2-type-meta` |
| Technické údaje | 7,9 | 13 | `--vz2-type-meta` |

- `css/themes.css` definuje stupnici pomocí `--vz2-type-unit` v jednotkách rem. Samostatné stránky vycházejí ze šestnáctiny rem. Kompaktní rozhraní v `css/vz2.css` má kořen 81,25 % výchozího nastavení prohlížeče, obvykle 13 px, a jednotku 1 rem dělenou 13. Při zvětšení písma na 125 % tak vychází 20, 17,5 a 16,25 px. Rozměry dotykových cílů určují samostatná pravidla.
- `css/vz2-plays-list.css` rozlišuje skupiny, názvy a technické údaje také váhou a kontrastem. Ve světlém motivu samostatných Nahrávek nahradila barva pozadí z motivu dosavadní tmavou náhradní hodnotu. Časy používají číslice stejné šířky.
- O rozložení řádku rozhoduje šířka seznamu. Mezi 256 a 315 px se štítek přesune nad název, pod 256 px mají akce vlastní řádek. Ve čtyřech panelech při 1 200 × 600 měl před úpravou název šířku 0 px. Nyní je čitelný, za cenu dvou celých řádků místo tří. Dlouhé názvy ve sbaleném seznamu mohou končit výpustkou. Po otevření detailu se název, štítek a jméno souboru zalomí v plném znění.
- `css/vz2-workspaces.css` a `css/vz2-car-mode.css` upravují záhlaví. V úzkém panelu do 365 px při šířce okna od 768 px mohou akce přejít pod nadpis. V mobilním záhlaví pod 420 px dostává výběr skladby vlastní řádek. Na telefonu na šířku zůstává kompaktní ovládání Nahrávek z 12D.1. Na nejmenší šířce 480 px se nadpis jako dosud ponechává jen pro čtečku.
- `css/vz2-overview-render.css`, `css/vz2-segments.css` a `css/vz2-playlists.css` používají společné velikosti pro obsah, časy a doprovodné informace. Výběr panelu, stav přehrávačů, filtry a seskupení se nemění.

## Snímky pro porovnání

Chromium s testovacími daty, emulovaným dotykem nebo myší. Rozměry jsou v CSS pixelech. Ve snímcích pracovního prostoru je vypnutý zápis. Zvětšení simuluje změnu kořenové velikosti písma.

| Situace | Před | Po |
|---|---|---|
| Mobil 480 × 320, tmavý | — | [4 celé řádky](12d-2/after-480.png) |
| Mobil 568 × 320, světlý | [Před](12d-2/before-568.png) | [5 celých řádků](12d-2/after-568.png) |
| Mobil 568 × 320, otevřené filtry | [Před](12d-2/before-filters.png) | [Po](12d-2/after-filters.png) |
| Mobil 568 × 320, tmavý, písmo 125 % | — | [Zvětšení](12d-2/after-zoom.png) |
| Mobil 844 × 390, tmavý | [Před](12d-2/before-844.png) | [Po](12d-2/after-844.png) |
| Mobil 390 × 844, tmavý | [Před](12d-2/before-390.png) | [Po](12d-2/after-390.png) |
| Tablet 768 × 1 024, světlý | [Před](12d-2/before-768.png) | [Po](12d-2/after-768.png) |
| Tablet 1 024 × 768, tmavý | [Před](12d-2/before-1024.png) | [Po](12d-2/after-1024.png) |
| Desktop 1 200 × 600, světlý | [Před](12d-2/before-1200.png) | [Po](12d-2/after-1200.png) |
| Desktop 1 440 × 900, tmavý | [Před](12d-2/before-1440.png) | [Po](12d-2/after-1440.png) |
| Samostatné Nahrávky, dlouhé názvy | — | [320 px, světlý](12d-2/solo-320.png) · [760 px, tmavý, 125 %](12d-2/solo-760.png) |

## Ověření

Lokálně v Chromiu 151.0.7922.173, Node.js 24.19.0 a PHP CLI 8.4.27 s izolovanými daty prošly následující kontroly.

- `vz2_workspaces.browser.test.js` bez parametrů a s přepínači `--desktop-panels`, `--touch-layout`, `--section-controls`, `--mobile-recordings`, `--mobile-scroll` a `--mobile-looper`. Zahrnují jeden až čtyři panely, maximalizaci, návrat z Mixéru, otočení při přehrávání, rozepsaný obsah, filtry i režim pouze pro čtení. Přibylo měření nadpisů, dostupné šířky názvu a pěti úplných řádků na 568 × 320.
- Na 320 px selhal původní limit 65 px pro celé záhlaví i na výchozím commitu. Započítával samostatný výběr skladby a nehlídal oříznuté tlačítko Diskuse. Test nyní vyžaduje ovládací řádek pod 65 px, celé záhlaví do 100 px a nezkrácené akce. Zachovává dosavadní výjimku pro panel Nahrávky s vlastním měřením.
- `vz2_local_player.browser.test.js` ověřil velikosti, kontrastní pozadí podle motivu, zalomení dlouhých údajů v detailu, časy přehrávače, klávesnici a předání do editoru. Dále prošly prohlížečové testy `plays_list`, `index_recordings` včetně seznamu s více než 2 500 položkami, `index_playlists`, `matrix_cell`, `segments`, `offline`, `listening`, `looper_drawer`, `note_editor` a `annotation_editor`.
- `vz2_index_readonly.test.js` potvrdil odmítnutí 27 zápisů a tří požadavků s neplatným CSRF v testovací relaci. Dále prošel model filtrů Přehledu, kontrola kompatibility prohlížečů, syntaxe obou upravených testů a kontrola 91 kartiček nápovědy bez chyb a upozornění.

## K praktickému ověření

Na skutečném telefonu a tabletu porovnat oba motivy, dlouhé názvy, výpustky a rozbalení detailu, systémové zvětšení písma, dotyková tlačítka a otočení při přehrávání. Na desktopu zkontrolovat čtyři úzké panely, zarovnání akordů a čitelnost časů. Safari a iOS zůstávají samostatným ověřením. PHP 8.1.32, MariaDB 11.4.12, databázové integrace a skutečný stav hostované Bety v tomto kroku ověřeny nebyly. Otevřené zkoušky pro 12E zůstávají v testovacím plánu.

Ztlumení červené a zelené indikace zdroje audia v obou motivech zůstává v 12D.7. Krok 12D.3 vyžaduje souhlas vlastníka.
