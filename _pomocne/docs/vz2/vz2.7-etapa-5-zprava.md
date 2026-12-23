# VZ2.7 · Etapa 5 · Lokální přehrávač a předání do Looperu

[Plán](vz2.7-plan.md) · [Specifikace](vz2.7-specifikace.md) · [Akce](vz2.7-akce-prehravacu.md) · [Scénáře](vz2.7-testovaci-plan.md) · [Etapa 4](vz2.7-etapa-4-zprava.md)

## Návaznost a hranice etapy

Před úpravami byla větev `beta` čistá a sledovala `origin/beta`. Po `git fetch origin beta` ukazoval HEAD i FETCH_HEAD na schválenou etapu 4, `cd851e7dba465f9767ceaabe6d6e7e0d6034d910`. Výsledný commit lze dohledat přes `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-5-zprava.md`.

Bez nasazení, migrace a přístupu k provozním datům Alfy či Bety. Změna v `php/ajax/vz2_plays.php` přidává do čtecí odpovědi identifikátor aktuálního účtu stejně jako katalog. Pravidla přístupu, zápisů, výběru zdroje, playlistů a sestavení projekce verze 1 se nemění.

- Samostatné `nahravky.php` a `js/vz2-recordings-page.js` již nepoužívají frontu o jedné položce ani stálou lištu. Název, Enter a volná plocha otevírají detail. Play zvolí řádek. Posuvník a relativní čas jsou u jediné vybrané položky. Po skrytí hrající položky nabízí záhlaví název a pauzu. Zůstaly akce pro playlist, Úseky, stažení a Podržet v zařízení.
- Šipka ↗ otevře aktuální zdroj v editoru. U klipu nabídne menu navíc povolený originál. Nápověda v `help/locales/cs.json`, styly v `css/vz2-plays-list.css` a `css/vz2-recordings-page.css` navazují na společné označení zdroje.
- V `index.php` a `js/vz2.js` je příjem předání a úprava akce Otevřít v editoru u stávajících fyzických i propojených jednostopých nahrávek. Původní katalog a jeho přehrávače zůstávají do etapy 6. Mixér je stále samostatný režim. Nevznikla nová globální lišta. Integrace s Maticí, frontou playlistu a sdílenými odkazy patří do etap 7, 8 a 11.

## Rozhraní pro další etapu

1. V sekci vytvořit `Vz2LocalPlayer.create({header, ownerId, context, onOpenLooper, onError, onChange})` z `js/vz2-local-player.js`. Povinné záhlaví je mimo přepisované řádky. Výchozí vlastník je prvek záhlaví, kontext `recordings`. Pro index použít `onOpenLooper: job => Vz2App.receivePlay(job)`. Vlastník si ponechává jeden živý přehrávač a registraci v koordinátoru. Při výběru nové položky vzniká nové médium. Zaniklé médium nemůže svými událostmi spustit novou položku.
2. Do `Vz2PlaysList.create` předat `localPlayer`. `js/vz2-plays-list.js` váže Play a editor na povolené akce, přes `bindRow(payload,node,button,title)` získá `available(source)` a `remove()`. Odpojení řádku zachová přehrávání. `setRestriction` je filtr. `setData` očekává úplný snímek vlastníka a přes `reconcile` zneplatní zmizelou či změněnou verzi. Při pouhém sbalení použít `setVisibility(false)` a po zobrazení `true`. Při výměně sekce volat `close()`, při skutečném zániku `list.destroy()`, který zničí i hráče.
3. `select`, `play` a `transfer` přijímají výsledek `Vz2PlaysModel.action`. `play()` bez argumentu pokračuje, `pause()` ruší také čekání, `seek(relative_ms)` omezuje čas. `snapshot()` poskytuje id, fázi, zdroj, absolutní i relativní pozici, relativní délku a skutečný stav. Žádné automatické pokračování. `js/vz2-playback.js` zpřístupňuje číslo posledního Play, takže i mezitím ukončený novější pokyn zneplatní staré předání.
4. `js/vz2-play-source.js` uchovává stabilní identitu položky a její fyzickou verzi odděleně. `snapshot`, `resolve`, `acquire`, `bounds`, `convert` a `invalidate` pracují v celočíselných ms. `js/vz2-play-preview.js` sdílí GET detailu, adaptér pro dosavadní fronty zůstává. Změna verze či preferovaného zdroje vyžaduje obnovení výběru. Výpadek sítě dovolí již ověřený místní soubor. Nově otevřený index potřebuje vlastní autorizované načtení.
5. `js/vz2-downloads.js` sdílí souběžná čtení stejného klíče v dokumentu. Každé médium uvolňuje vlastní URL. Inventář i export z `js/vz2-downloads-panel.js` kontrolují blokaci i po asynchronním čtení. Připojení nové kopie nemění automaticky aktivní zdroj.
6. `js/vz2-player.js` před výměnou kontroluje koncept, metadata, seek, totožnost a platnost záměru. U stejného souboru zachovává editor a při neúspěšném posunu se pokouší vrátit původní pozici. Příjemce nastaví A a případné B na celé nahrávce bez aktivní smyčky. Rozpracovaný výběr editoru má při vykreslování přednost. Odesílatel se pozastaví až po potvrzení. Při odmítnutí, novějším Play nebo změně položky se nepřeruší jiný prostor. Ztráta práv má přednost.

## Technické volby a omezení

- Přechod ze samostatné stránky používá další kartu stejného původu, kterou Nahrávky při dalším předání opět použijí, je-li stále dostupná. Zachování původního dokumentu umožní vyčkat na úspěch a odečíst aktuální polohu. Jde o výslovný přenos, bez koordinace běžného přehrávání mezi kartami. Při blokování nové karty či nedokončeném načtení se předání nezdaří. Mobilní systém může druhou kartu uspat. Nepřenáší se oprávnění ani audio v odkazu.
- Vazba klipu na originál ani shoda délky nedokládá posun. Přesná mapa má oba otisky verzí a odpovídající body v obou souborech. API VZ2.6 takový důkaz nedodává. U originálu použijeme známý začátek a upozorníme uživatele. Pokud server nepovolí otevření originálu, akci nenabízíme. Otevřený konec zůstává neurčený. Klip se přehrává na vlastní ose do skutečného EOF.
- HTML audio a časovače nemají vzorkovou přesnost. Při dosažení B se kurzor vrací přesně na B. Test měří odečet média před korekcí, nikoli délku slyšitelného zvuku. Aktivace druhé karty v tomto headless Chromiu nechala původní dokument ve stavu `visible`. Skutečné škrcení časovačů v pozadí zůstává neověřené.

## Testy a výsledky

Závěrečný běh všech **19 vybraných sad prošel**. Každá vrátila kód 0. Linux, Node 24.19.0, Playwright 1.62.1, Chromium 151.0.7922.173 headless, dočasné PHP CLI 8.4. Testy používají izolované soubory, lokální modely, syntetické odpovědi a prohlížečové IndexedDB. Případné zápisy formulářů směřovaly výhradně do přípravků. Nová sada zachytává požadavky obou dokumentů, povoluje pouze testovací GET a využívá statické fragmenty PHP šablon.

| Scénář | Důkaz a výsledek |
|---|---|
| T5a, A18–25 | `vz2_local_player.browser` kontroluje dva seznamy, Enter, volnou plochu, detail, jeden řádek s ovládáním, hledání, pauzu v záhlaví, skrytí, návrat fokusu po změně popisu, výměnu výběru a zničení instance. Mobilní šířka 390 px a index 1440 px. `vz2_plays_list.browser` doplňuje skupiny, filtry, opakovaný render a 2 500+ položek. |
| T5b | Syntetický WAV 180 s. Zahrání 120–155 s dává délku 35 s a relativních 7 250 ms odpovídá 127 250 ms. Ověřen seek na obou stranách rozsahu, zastavení bez další položky, otevřené zahrání od 120 s do přirozeného EOF, samostatný klip 13 s a celá nahrávka 8 s. Odmítnuty neplatné délky. V posledním běhu odchylka na B po zaokrouhlení před korekcí 0 ms, při zablokování hlavního vlákna na 180 ms přibližně 69 ms. Při dřívějším souběžném běhu i bez umělého blokování 44 ms. Po korekci v obou případech přesně 155 s. |
| T5c, A26–28 | Běžící klip do skutečného Looperu v další kartě, pozastavené zahrání na téže verzi, otevření originálu s výstrahou a hranicemi, obousměrná syntetická mapa a odmítnutí jiné verze. Neúspěšné načtení, vynucená chyba seeku, změna výběru, jiný Play a zavření nové karty před převzetím. Ověřen i přenos běžícího přehrávače v původním katalogu bez navigace. |
| T0 | Dvě URL jednoho uloženého souboru, uvolnění jedné za hry druhé, offline přehrání, 503, 403 a 404 s následným výpadkem, změna hashe, 401 během zadrženého čtení. `vz2_downloads_panel` ověřuje i zablokování exportu. `offline`, `audio_sources`, `shared_services` a `waveform_cache` doplňují lokální zdroje, chyby úložiště, síť a křivky. |
| T3 a T4 | `playback`, `listening`, `playback_variant`, `looper_drawer`, `annotation_editor`, `segments`, testy časových značek a multitracku ověřují výhradní přehrávání, frontu, zrušené starty, samostatný Mixér, zachování nastavení a konceptů, konflikty, editor a úklid. |

**Zjištění při diagnostice.** Byla obnovena kompatibilita pátého argumentu `openLooper` pro již připravené audio. Přenos s kontrolou platnosti používá šestý argument. Na skutečném EOF se vyčká na konec média. Při překryvu odhlášení a pasivního čtení katalogu došlo k nezachycenému zamítnutí. Oprava byla ověřena zadržením IndexedDB. Test `playback_variant` vyčká na dokončení asynchronního zavření po potvrzení. Starší přípravek `downloads_panel` postrádal `markLocal`, styl tečky a aktuální název Podržet v zařízení. Nyní používá skutečný modul a kontroluje i viditelnost indikátoru. Při diagnostice byly opakovány dílčí výběry sad.

~~~bash
export PHP_BIN=/tmp/vz3php/usr/bin/php8.4 LD_LIBRARY_PATH=/tmp/vz3php/usr/lib/x86_64-linux-gnu PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
printf '%s\n' vz2_{local_player,listening,offline,playback_variant,looper_drawer,playback,shared_services,waveform_cache,audio_sources,plays_list,annotation_editor,segments,downloads_panel}.browser multitrack_browser_smoke multitrack_contract multitrack_sample_rate vz2_timestamps vz2_timestamp_model vz2_timestamp_replacement_playback | xargs -P 3 -n 1 bash -c 'timeout 160s node "_pomocne/tests/$0.test.js" >"/tmp/v5-$0.log" 2>&1; echo "$0 $?"'
for f in index.php nahravky.php php/ajax/vz2_plays.php; do "$PHP_BIN" -l "$f" || exit; done
"$PHP_BIN" _pomocne/tools/check_help.php
for f in $(git diff --name-only cd851e7 -- '*.js') $(git ls-files --others --exclude-standard -- '*.js'); do node --check "$f" || exit; done
git diff --check cd851e7
~~~

Syntaxe PHP a JS a kontrola rozdílů prošly. Nápověda má 91 kartiček ve 20 JSON souborech, bez chyb a upozornění.

### Dosud neověřeno

- Neběžel celý archiv ani databázová integrace. V prostředí není server MySQL/MariaDB. Přizpůsobený pomocný scénář `vz2_recordings_page.browser.js` vyžaduje izolovaný databázový běh a nebyl spuštěn. Živá autentizace, host a další role na serveru, skutečná změna účtu mezi kartami, souborové operace a uložení playlistu nebyly ověřeny na backendu.
- Bez fyzických telefonů, Safari, Firefoxu, Edge a ověření uspání karty operačním systémem. Neproběhlo měření kvality zvuku ani nativní paměti. Testy s povoleným autoplay neověřují všechny zásady mobilních prohlížečů. Časové odchylky jsou měření jednotlivých běhů, horní mez není zaručena.
- Skutečné propojení nového seznamu s Mapou a ostatními sekcemi indexu, buňkou Matice a převzetí z běžící playlistové fronty budou ověřitelné po integraci v příslušných etapách. Dvě instance v testu jsou připojené jen do izolované šablony. Předání klipu s přesným posunem bylo možné doložit pouze syntetickou mapou.

Etapa 6 nebyla zahájena. Vyžaduje samostatné schválení.
