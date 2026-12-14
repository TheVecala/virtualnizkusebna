# VZ2.7 · Závěrečná zpráva etapy 2

**Výsledek** Technická příprava je dokončena. Po schválení lze zahájit etapu 3 podle [plánu](vz2.7-plan.md). Nedošlo k implementaci, zásahu do provozních souborů, dat, schématu ani nasazení.

## Návaznost a rozsah

Větev `work` bez upstreamu, před prací čistá. `git status -sb`, `git branch -vv`, `git rev-parse HEAD`, `git fetch origin beta` a `git rev-parse origin/beta` potvrdily shodu na `e6193f667bef771baa5d05244c9fcbea30ac59c9`. `git diff --stat e6193f6 origin/beta` prázdný. Od [etapy 1](vz2.7-etapa-1-revize-prehravacu.md) žádná změna. Výsledkem je jediný lokální commit „VZ2.7 – Etapa 2: Závazná specifikace přehrávačů a stabilizace testů“. Přesné SHA obsahující tuto zprávu vrátí z kořene repozitáře `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-2-zprava.md`. Jeho vlastní hash nelze vepsat do obsahu téhož commitu.

| Soubory | Účel |
|---|---|
| Nové v `_pomocne/docs/vz2/` | [vz2.7-plan.md](vz2.7-plan.md), [vz2.7-specifikace.md](vz2.7-specifikace.md), [vz2.7-akce-prehravacu.md](vz2.7-akce-prehravacu.md), [vz2.7-testovaci-plan.md](vz2.7-testovaci-plan.md), tato `vz2.7-etapa-2-zprava.md` |
| Nový v `_pomocne/tests/` | `vz2_index_fixture.js` pro statickou sestavu indexu |
| Upravené v `_pomocne/tests/` | `vz2_listening.browser.test.js`, `vz2_offline.browser.test.js`, `vz2_playback_variant.browser.test.js`, `vz2_looper_drawer.browser.test.js`, `vz2_shared_services.browser.test.js` |

## Architektura a dopad

Schválené prostory mají samostatný stav. Návrh koordinátoru přiděluje výhradní spuštění v jednom dokumentu podle instance a pořadí příkazu. Při pauze ruší i čekající pokračování. Společný rám zobrazuje Looper nebo Mixér. Seznamy dostanou vlastní lokální ovládání, playlist samostatnou frontu v záhlaví. Úseky, Poslech a náhledy zůstanou specializované. Společný resolver rozšíří existující model o skutečně vybraný soubor, časovou osu a výsledek převodu. Identita zahrání, kontrola práv, offline úložiště i katalog zůstanou zachovány. Podrobnosti, rozhraní a závazná pravidla obsahuje specifikace, konflikty rozlišuje 48 řádků tabulky akcí.

## Výsledky a zbývající problémy

- **Testy** Ve stejném výběru deseti izolovaných sad prošlo před úpravami 5, po nich 9. V `vz2_looper_drawer.browser.test.js:74` po úspěšném otevření současné poznámky a ověření tlačítka Uložit selže kontrola dřívějšího jednoduchého a pokročilého editoru. Test zůstal aktivní. Následující kroky této sady se neprovedly. Samo o sobě to nedokládá vadu produkčního layoutu. Aktuální kontrola polohy zásuvky v playback_variant prošla.
- **Omezení** Lokální Chromium, simulovaná síť a data, nikoli end-to-end ověření PHP, DB, serverových práv, reálné paměti, prohlížečů a zařízení. Navíc mimo deset sad test Úseků nezačal kvůli chybějícímu PHP CLI. Přesné příkazy, metodika, změny předpokladů a výsledky jsou v testovacím plánu.
- **Existující vady z revize** Vysoká priorita pro etapu 3 je pozdní start Mixéru po okamžité pauze (`js/multitrack.js:1183–1211`, funkčně doloženo v etapě 1). Pro etapu 4 riziko obejití ochrany při přímém close, neúplná kontrola verze a rušení Mixéru při odstranění nesouvisející přílohy (`js/vz2.js:296–351`). Matice indexu nedrží konec intervalu a sdílený výběr značek zasahuje mimo vlastníka. Zde bez oprav.
- **Rozdíly proti cíli** Dnešní předání audia při opuštění Poslechu, vzájemné nahrazení L/M a chování při 401 se musí změnit v příslušných etapách. Samotné zachování všech starých očekávání by bylo v rozporu s novými pravidly.
- **Budoucí rizika** Největší jsou opožděné starty, ztráta konceptu při neúspěšném přenosu, opětovné použití zakázané kopie, paměť mixu a nepřesná vazba klipu. Chybějící důkaz střihu řeší bezpečný náhradní postup. Není prokázána nutnost migrace ani změny pořadí etap.

## K rozhodnutí

1. **Před etapou 3** schválit výsledek etapy 2 a zahájení koordinátoru. Pro tuto etapu není nutný předchozí zásah do produkce ani vyřešení grafiky dalších etap.
2. **Pro etapu 4** potvrdit navržené rozlišení přípravy na pozadí a přepnutí rámu (A10), když má otevření L zachovat hrající M. Rozhodnout o nahrazení historických kontrol editoru po doložení pokrytí jejich účelu.
3. **Pro etapu 8** potvrdit práci s odděleným snímkem fronty po změně uloženého pořadí a okamžik jeho ručního obnovení. Přidání bez přerušení a pauza při odchodu jsou závazné.
4. **Později** samostatně schválit změny Úseků a mobilního Poslechu, před etapou 11 potvrdit podobu rozšířené query. Časové tolerance a paměťový rozpočet stanovit podle měření na cílových zařízeních.

Žádná z těchto otázek neopravňuje k automatickému zahájení další etapy.
