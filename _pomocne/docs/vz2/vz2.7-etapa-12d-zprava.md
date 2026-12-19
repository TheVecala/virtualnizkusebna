# VZ2.7 · Etapa 12D · Grafické sjednocení, ergonomie a vizuální identita

**Implementace je připravená k vizuální přejímce. Etapa zůstává otevřená.** Vlastník odložil hodnocení 12D.6 a povolil provedení posledního kroku. K uzavření je potřeba praktická kontrola a výslovný souhlas.

| Bod | Commit |
|---|---|
| Výchozí stav po 12C | `fbc155ea7cc0ab1a22d56c8b4fb3a1912b56cfba` |
| Poslední ověřený stav origin/beta před 12D.7 | `95ab06a0e6a12947fc28e2e9cd5ae97780475239` |
| První verze 12D.7 včetně snímků | `993e8ae7396be453ae96da2e7feaf4b33d85af90` |
| První zpráva a výchozí stav doplňkové kontroly na beta | `380cfb42f1679fc11a92ed3d8cc64f132e556d5d` |
| Výsledná implementace včetně opravy navigace | `fbc2bf7b36df7bcf92967f7bf90b629dadee5a10` |

Tato zpráva zahrnuje i doplňkovou kontrolu před přejímkou. Bez nasazení, databázových migrací a změn produkčních dat. Alfa zůstává produkční, Beta má zakázaný zápis. Samostatné stránky a oddělené přehrávače zůstávají zachovány. Nepřibyl framework.

## Průběh a výsledky

Odkazy vedou na podrobnosti jednotlivých kroků, testy a snímky. Pořadí odpovídá historii Git včetně změn schválených vlastníkem.

| Krok | Commity | Výsledek a stav |
|---|---|---|
| [12D.1](vz2.7-etapa-12d-1.md) | 476c737, 8bd56dd | G03 a G04. Samostatné dotykové rozložení, výběr panelů a maximalizace. Vlastník schválil náhled. Na telefonu se uvolnilo místo pro obsah. |
| [12D.2](vz2.7-etapa-12d-2.md) | cf3baa8, 45700e0 | G01. Po kontrole vlastník odmítl plošné zvětšení. Původní velikosti se vrátily, návrh typografické stupnice se dále neuplatňuje. |
| [12D.4](vz2.7-etapa-12d-4.md) | be772dc | N01. Na žádost vlastníka před 12D.3. Skladba seskupuje podle zkoušek, zkouška podle skladeb s celým záznamem nahoře. Přepínač a nezávislá preference zůstávají na stránce Nahrávky a při výběru do playlistu. |
| [Úprava po kontrole](vz2.7-etapa-12d-4.md) | 552fd0d | G01 a G03. Pouze technické informace v seznamu mají .85em. Na telefonu na šířku jsou čtyři přepínače nad obsahem a šest sekcí podle místa vlevo nebo v nabídce. |
| [12D.3](vz2.7-etapa-12d-3.md) | dcf73c4 | G02 a G05. Návrat vlevo nahoře, společný blok A/B s krokem 50 ms přes window.VZ2.loopStepMs, opakováním a kontrolou mezí. Předběžně schváleno, zbývá praktické hodnocení. |
| [12D.5](vz2.7-etapa-12d-5.md) | 604d442 | G06. Kontextová hlášení bez posunu ovládání, deduplikace, detail, zavření, dočasná potvrzení a dvojí zvýraznění nové chyby s respektem k omezení pohybu. Ověřit čtečkou. |
| [12D.6](vz2.7-etapa-12d-6.md) | 95ab06a | Původní VZ Punk, garáž, ikony aplikace, Tabelatura. Tlumenější barvy zdrojů byly hotové už v tomto kroku. Praktická kontrola odložena. |
| [12D.7](vz2.7-etapa-12d-7.md) | 993e8ae, fbc2bf7 | Oprava horní navigace v úzkém okně s myší. Společné rozměry, menší mezery, stav tlačítek, dialogy, formuláře, fokus a barvy seznamu v obou motivech. Čeká na posouzení. |

## Rozvržení a sdílené komponenty

- index.php, js/vz2-layout.js, css/vz2.css a css/vz2-workspaces.css pracují s existujícími panely a ovladači. Změna geometrie přeskládá prvky bez založení nového přehrávače. Rozměry vycházejí z viewportu, dostupné výšky a bezpečných okrajů. Obsah a nabídky mají vlastní posun.
- Dotyk určuje primárně pointer: coarse. Bez hoveru se zohlední také any-pointer a maxTouchPoints. Přesný primární ukazatel s hoverem u hybridního notebooku zachová myš. Bez závislosti na User-Agent. Pro myš zůstávají zlomové šířky 768 a 1200 px, až čtyři panely. Od 768 do 1120 px jsou ikony v horní navigaci nad popisky, aby zůstaly dostupné Poslech a nabídka.
- Dotyková kratší strana pod 600 CSS px znamená telefon. Na výšku zůstává jeden panel se spodními postavičkami. Na šířku je pro ovládání přibližně třetina plochy. Od 720 px je úplně vlevo sloupec 54 px, pod 720 px kompaktní nabídka. Na tabletu zůstává vlevo přibližně čtvrtina šířky, jeden panel na výšku a na šířku až dva při zbývající šířce alespoň 704 px. Přenesení úzkého sloupce na tablet je možnost k budoucímu posouzení.
- V bočním režimu rozbalený Looper nebo maximalizovaný panel využije plochu aplikace. js/vz2-player.js spravuje hranice smyčky. Mixér zachovává vlastní přehrávání a pauzu při odchodu. Poslech má dál velké ovladače.
- js/vz2-index-recordings.js předává kontext do společného js/vz2-plays-list.js a js/vz2-plays-model.js. js/vz2-local-player.js obsluhuje lokální přehrávání. js/vz2-notices.js zajišťuje hlášení v přehrávačích a pracovních prostorech. Kontroly dostupnosti odlišují síť, lokální kopii, částečnou sadu, nedostupný soubor a zamítnutí přístupu.
- css/themes.css, css/vz2-plays-list.css, css/vz2-playlists.css, css/vz2-recordings-page.css a css/card-help.css společně určují vzhled prvků na indexu i samostatných stránkách.

## CSS a grafika

| Účel | Proměnné |
|---|---|
| Rozvržení | `--vz2-vh`, `--rail-width`, `--nav-width`, `--bar-size`, `--panel-control-size`, `--workspace-back-size` |
| Ovládání | `--vz-gap` 4 px, `--vz-inset` 8 px, `--vz-control-size` 30 px, `--vz-touch-size` 40 px, `--vz-control-radius` 5 px, `--vz-panel-radius` 10 px, `--vz-dialog-padding` 10–14 px |
| Kresby | `--drawing`, `--nav-art` |
| Zdroje | `--color-dot-offline`, `--color-dot-web`, `--color-source-offline`, `--color-source-web`, `--color-source-offline-bg`, `--color-source-web-bg`, `--audio-source-dot`, `--audio-source-bg`, `--audio-source-color` |
| Interakce a hlášení | `--color-focus`, `--color-control-selected-bg`, `--color-control-selected-text`, `--color-control-selected-border`, `--color-control-disabled-text`, `--color-danger-bg`, `--color-shadow-medium` |

V meat/vz-punk je 13 průhledných PNG 256 × 256 px se jmény skladby, zkousky, nahravky, looper, mixer, matice, useky, poslech, playlisty, text-akordy, tabelatura, diskuse a napady. css/vz2-punk.css používá celé obrázky jako masky. Přehled v sadě chyběl, zůstává Tabler. V kompaktních záhlavích jsou ikony menší než orientační velikost. Logo logo.png, app-192.png, app-512.png a favicon.ico používají přihlášení, horní panel, php/inc/vz2_identity.php a vz2.webmanifest. Kořenová favicon je kopie. Původní soubory ani rámečky nebyly měněny. Starší samostatné pole Tabulatura zůstává odlišné od přejmenované Mapy skladby. Interní identifikátory a sdílené odkazy zůstaly zachované.

## Snímky pro přejímku

![Telefon na šířku](12d-7/songs-844.png)

[Telefon na výšku](12d-7/songs-390.png) · [Filtry](12d-7/filters-844.png) · [Tablet na výšku](12d-7/songs-768.png) · [Tablet na šířku](12d-7/songs-1024.png) · [Úzké okno s myší](12d-7/mouse-768.png) · [Desktop](12d-7/songs-1440.png) · [Nápověda](12d-7/help-1440.png) · [Přihlášení](12d-6/login-390.png)

Aktuální náhledy jsou na žádost vlastníka pouze tmavé. Testy zahrnuly i světlý motiv. Starší snímky v dílčích dokumentech zachycují stav před dalšími úpravami.

## Důkazy a omezení

V izolovaném Chromiu prošly mimo jiné kontroly rozvržení, otočení s přehráváním, přepínání a obnovy panelů, návratu z Mixéru, mezí smyčky, seskupení, offline zdrojů, hlášení a klávesnice. V 12D.6 prošly testy přihlášení na úrovni formuláře, dekódování obrázků a manifestu. V 12D.7 prošly kontroly režimu pouze pro čtení, kompatibility, 91 kartiček a porovnání vyhledávání ve dvou motivech na indexu i stránce Nahrávky. Podrobné výsledky a reprodukce jsou v dílčích zprávách.

- [Doplňková kontrola 12D.7](vz2.7-etapa-12d-7.md#doplňková-kontrola-12d7) vyřešila tři dřívější neúspěchy. Po opravě přetékání horní lišty a aktualizaci testů podle samostatných přehrávačů a aktuálního výběru nahrávek prošly --card-help, --embedded-workspaces a --desktop-layout. Opakování přenosu a obnovy vybrané značky také prošlo. Při šířce 768 px se původních 954 px obsahu lišty vejde do 768 px. Ověřeno na dvanácti šířkách v Chromiu.
- Emulace nepokrývá fyzické telefony, tablety, Safari, iOS, reálnou čtečku, instalaci zástupce, přihlášení s účtem ani všechna samostatná zobrazení. Neběžel úplný integrační průchod s PHP 8.1.32 a MariaDB 11.4.12.

## Kontrola na Betě a návaznost

1. V obou motivech posoudit logo, ikony, technické texty a plnou, dutou i chybějící značku dostupnosti. Ověřit jednoduchý Poslech, samostatné Nahrávky, Playlisty, Matici, Úseky, Přehled, Srovnávač a hráčské zobrazení.
2. Na telefonu i tabletu otočit přístroj během přehrávání s výběrem a smyčkou. Ověřit polohu přehrávání, dostupnost posledních položek, návrat z maximalizace, stisk i podržení korekce a odchod z Mixéru. Na desktopu zkontrolovat jeden až čtyři panely a klávesnici.
3. Vyzkoušet opakovanou chybu, dlouhý detail, zavření a omezení animací při připojení i bez sítě. Posoudit kontrast v obou motivech, čitelnost ikon a místo pro obsah.
4. Do [otevřených kontrol 12E](vz2.7-testovaci-plan.md#otevřené-kontroly-pro-12e) převést všech šest kontrol C02/F04, zbývající C03/F06, C05/T03, ochranu změn, konflikty, ztracené odpovědi a všechna další neuzavřená ověření. Zápisové testy vyžadují vhodné oddělené prostředí. Na Betě zůstává zápis zakázaný.

Trvalé přihlášení lze před 12E zařadit pouze podle samostatně schváleného zadání. Zahájení 12E i nasazení na Alfu čekají na výslovný souhlas.
