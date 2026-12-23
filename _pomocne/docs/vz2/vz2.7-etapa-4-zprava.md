# VZ2.7 · Etapa 4 · Nezávislé pracovní prostory Looperu a Mixéru

[Plán](vz2.7-plan.md) · [Specifikace](vz2.7-specifikace.md) · [Akce](vz2.7-akce-prehravacu.md) · [Testovací plán](vz2.7-testovaci-plan.md) · [Koordinátor](vz2.7-etapa-3-zprava.md)

## Návaznost

Větev `beta` sleduje `origin/beta`. Při startu čistá větev `work` a po fetch i vzdálená beta ukazovaly na `5d31665d252c3a25e16a72bb5e05abb088eaab62` (etapa 3). Lokální beta byla založena přímo z této vzdálené větve. Po obnovení prostředí znovu ověřena shoda. Commit výsledku určí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-4-zprava.md`.

Před implementací byly aktualizovány čtyři výše odkazované závazné dokumenty. Rozhodnutí o společném panelu v minulých zprávách je překonáno. Změny nevyžadují databázovou migraci, nový framework ani změnu uživatelských práv. Bez nasazení a bez zahájení etapy 5.

## Provozní změny

- **Index a Matice.** `index.php`, `css/vz2-workspaces.css`, `js/vz2-layout.js`, `js/vz2.js`, `js/vz2-history.js`. Matice přepíná viditelné plochy uvnitř pracovního rámu a přemisťuje boční ovládání. Mixér využívá obdobné skrytí obsahu, ale má vlastní sourozeneckou sekci v app-shell. Běžné rozložení včetně Looperu zůstává připojeno. Vstup přes Další možnosti → Mixér jen předvybere sadu. Načíst, přímá akce v katalogu, Matici nebo odkaz na konkrétní mix připraví stopy bez spuštění. Zpět vrací původní plochu. Nevynucuje se fullscreen. Kartička Mixéru je upravena v `help/locales/cs.json`.
- **Přehrávání.** `js/vz2-playback.js` doplňuje pozastavení aktivního prostoru při vstupu a zablokování požadavků při ztrátě relace. Odchod pozastaví celý mix. `js/vz2-player.js` obsluhuje Looper. `js/vz2-car-mode.js` při odchodu ukončí vlastní jednostopé médium a nepředá je Looperu. Pro vícestopé nahrávky Poslech nadále využívá jediný graf Mixéru indexu. Samostatný náhled Srovnávače neukládá uživatelské nastavení mixů.
- **Nastavení.** Dosavadní restoreSettings při náhradě souboru porovnával názvy a neukládal polohu mezi návštěvami. `js/multitrack.js` nyní odděluje záznamy klíčem `cachePrefix + mix:v1: + userId + : + recordingId`. Poslední úspěšná volba používá příponu last. Poloha v sekundách, master, hlasitosti, mute a solo se obnoví jen při shodě uspořádaného manifestu id, SHA-256 a velikostí. Čas z odkazu má přednost včetně nuly. Zápis při změně ovládání, posunu, pauze, konci, odchodu a každé dvě sekundy při hraní. Při chybě úložiště upozornění a paměť dokumentu. Bez audia a bez konceptů v localStorage. Identifikátor účtu dodává index a čtecí odpovědi katalogu a Mixéru z `php/ajax/vz2.php`.
- **Výměna.** Při náhradě běžící relace Looperu čeká oddělené médium na metadata a případný seek, s limitem 30 sekund. V Mixéru se při náhradě připraví kandidát, stopy se dekódují postupně. Starý graf a jeho ovládání zůstávají do úspěchu. Při chybě byť jedné stopy náhradní sady se zachová původní mix. Po úspěchu se jeho uzly odpojí a reference na buffery uvolní. Výběr, verze a povolení k nahrazení se znovu kontrolují před výměnou.
- **Editace.** `js/vz2-timestamp-{editor,store,playback}.js`, `js/vz2-timestamps.js` a `js/vz2-note-editor.js`. Koncepty obou panelů mohou existovat současně. Výběr je oddělen podle nahrávky, smyčka patří panelu a po přerušení vyžaduje ruční Play. Ochrana je v této etapě součástí Vz2TimestampEditor.permit. Uložení, zahození až při výměně, Zůstat a Escape. Během zápisu lze zrušit čekání. Konflikt zachová formulář. Samostatná starší oprava osiřelého konce skladby vyžaduje před výměnou dokončit nebo zavřít formulář s párováním. Nevytváří se automaticky nové propojení.
- **Dostupnost.** `js/vz2-cache.js`, `js/vz2-downloads.js` a index rozlišují chybu sítě od výslovného zamítnutí. Používají stávající IndexedDB. Při výpadku může dříve načtený katalog poskytnout metadata pro místní stopy. Při návratu online a pageshow z bfcache se kontrolují účet a verze. Změna verze odpojí staré audio, při zachování přístupu k nahrávce zůstane formulář. Zjištěná změna účtu nebo 401 zablokuje dokument do nového přihlášení či obnovení. Zrušení zdroje nezakládá novou databázi ani nemaže všechny lokální soubory.

## Testy a reprodukce

Z kořene repozitáře, Bash, Node 24, Playwright a systémový Chromium headless. Dočasné PHP CLI 8.4 v /tmp. Spuštění Chromia a PHP podprocesů mimo omezený sandbox. Rozhodující je návratový kód každé sady vypsaný vedle názvu. Při diagnostice se opakovaly podmnožiny téhož seznamu.

~~~bash
export PHP_BIN=/tmp/vz3php/usr/bin/php8.4 LD_LIBRARY_PATH=/tmp/vz3php/usr/lib/x86_64-linux-gnu PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
printf '%s\n' vz2_{listening,offline,playback_variant,looper_drawer,playback,shared_services,waveform_cache,audio_sources,plays_list,annotation_editor,segments}.browser multitrack_browser_smoke multitrack_contract multitrack_sample_rate vz2_timestamps vz2_timestamp_model vz2_timestamp_replacement_playback | xargs -P 3 -n 1 bash -c 'timeout 160s node "_pomocne/tests/$0.test.js" >"/tmp/v4-$0.log" 2>&1; echo "$0 $?"'
"$PHP_BIN" -l index.php
"$PHP_BIN" -l php/ajax/vz2.php
"$PHP_BIN" _pomocne/tools/check_help.php
for f in $(git diff --name-only 5d31665 -- '*.js'); do node --check "$f" || exit; done
git diff --check 5d31665
~~~

### Výsledky

Závěrečný běh v prostředí Node 24.19.0, Playwright 1.62.1 a Chromium 151.0.7922.173 skončil úspěšně ve všech 17 vybraných sadách. Každá vrátila kód 0. Oba PHP soubory prošly kontrolou syntaxe, stejně jako všech 19 změněných souborů JS. Kontrola nápovědy prošla pro 91 kartiček a 20 JSON souborů bez chyb a upozornění. Kontrola rozdílů Gitu bez chyb.

Při opakování po doplnění blokace nedostupné verze selhal test `vz2_audio_sources`. Používal stejnou identitu i hash pro HTTP 404, výpadek sítě a neúplný přenos. Po 404 se další přenos správně neprovedl. Přípravek nyní kontroluje blokaci stejné verze i po změně URL a obě nezávislé chyby ověřuje na dalších souborech. Všechny původní kontroly těchto chyb zůstaly zachovány. Poté byl zopakován celý uvedený výběr.

### Pokrytí zásuvky a změněných předpokladů

| Původní účel | Ověření v současném rozhraní |
|---|---|
| Otevřít editor bez ztráty ovládání, přepnout jednoduchý a pokročilý formulář | `vz2_looper_drawer` na 320, 390, 767, 960 a 1440 px. Samostatná tlačítka pro typ značky, nemodální formulář v zásuvce, otevření a zavření přesných časů, zachování textu. Staré přepínání zobrazení, jeho localStorage a checkbox Vrátit na čas už současná poznámka nenabízí. |
| Zachycení okamžiku, jemný posun, ruční čas a uložení | Kontrola 3 s, kroků +1 a −1, přepsání na 12 s, opětovné zachycení, přesných 5123 ms, druhu a těla POST, Enter i tlačítka, resetu po uložení bez seeku. Mimo Looper dnešní dialog a uložení intervalu 5123–10000 ms. |
| Fokus, klávesnice, rozpracovaný text a další akce | Fokus při otevření a návratu, Escape, tři volby ochrany, dosažitelnost uložení při snížené výšce, změna šířky, palce, obnova značek, editace existující značky, export, obě krajní položky seznamu, ovládání při zvětšení a úklid. `vz2_playback_variant` a `vz2_annotation_editor` doplňují geometrii křivky, výběry, validaci, chyby a konflikty. |
| Nezávislost, výměna a paměť T4a–d | `vz2_listening` ověřuje menu, přímé otevření z Matice, návrat, selhání a opakování, dvě sady, nový dokument, jiný účet, verzi stopy, chybu zápisu, Poslech a dva koncepty. Po volbě Zahodit a chybě zdroje zůstává text. Zadržený POST s 409 nemá duplikát. Změna verze při reconnectu odpojuje Looper a zachovává oprávněný text i jiný mix. |
| T0, T3 a část T12a | `vz2_offline` rozlišuje zachování při síťovém výpadku či 503 a povinné ukončení po 401 i pro další offline pokus. `vz2_playback` ověřuje opožděné požadavky, frontu, pauzu, 100 připojení a oddělení karet. Dále lokální zdroje, cache křivek, rozsáhlý seznam, Úseky a plánování stop. |

### Limity

- Syntetické zvukové soubory a izolované síťové odpovědi. Bez živé DB, testovacích přihlášení, skutečné změny práv na serveru a hodnocení zvuku. Smoke Mixéru používá náhradní AudioContext, listening i skutečný Web Audio v Chromiu. Stav po novém načtení byl ověřen v jednom profilu. Úplné ukončení procesu prohlížeče, skutečná obnova bfcache, hardwarová klávesnice telefonu, Safari a Firefox ověřeny nebyly.
- Při bezpečné výměně se dočasně překrývá paměť původní sady a kandidáta. Dlouhé vícestopy, paměťový tlak na fyzickém telefonu, přesná spotřeba heapu a nativní paměti vyžadují samostatné měření. Násilné ukončení prohlížeče může ztratit poslední neuložený úsek polohy.
- Změnu práv lze v již načteném dokumentu vyhodnotit až po obdržení nové informace. Nativní HTML audio neposkytuje spolehlivě HTTP status každé chyby streamu. Nebyla provedena úplná matice všech serverových chyb pro všechny adaptéry, změn relace v jiné kartě ani kontrola všech historických odkazů.
- Výběr sad navazuje na etapy 2 a 3. Nejde o spuštění celého archivu testů. Rozsáhlý starší scénář `vz2_workspaces.browser.test.js` stále obsahuje očekávání společného panelu a starší šablony indexu. Není součástí uvedeného průchodu. Novou koncepci přímo ověřují scénáře výše.
