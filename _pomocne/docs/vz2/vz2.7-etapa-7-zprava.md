# VZ2.7 · Etapa 7 · Společný detail buňky Matice

[Plán](vz2.7-plan.md) · [Specifikace](vz2.7-specifikace.md) · [Akce A29–31](vz2.7-akce-prehravacu.md) · [Testovací plán](vz2.7-testovaci-plan.md) · [Etapa 6](vz2.7-etapa-6-zprava.md)

## Návaznost a hranice práce

Před úpravami byla větev `beta` čistá a sledovala `origin/beta`. Po `git fetch origin beta` byly HEAD a FETCH_HEAD shodné se schválenou etapou 6 v `17becf42cb70773432a0dedc0985dee6aaaa7cfc`. Výsledný commit určí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-7-zprava.md`.

Bez nasazení, připojení k provozní databázi, změny schématu a zápisů do společného úložiště. Etapa 8 zůstává ke schválení.

## Výsledek

- `index.php` i `matice.php` používají společné dialogy a ikony v `php/inc/vz2_history_{dialogs,icons}.php`, styly `css/vz2-matrix-page.css`, hostitele `js/vz2-matrix-page.js` a nový `js/vz2-matrix-cell.js`. Rozložení mřížky, hlavní menu, osy, filtry a výpočet počtů zůstaly. V indexu odpadly samostatné přehrávače karet originálu a výstřižku. Na samostatné stránce odpadla jednoúčelová playlistová fronta.
- `js/vz2-history.js` nadále spravuje buňky, nezařazené položky, přiřazení a odebrání. Obě stránky čtou kompaktní `php/ajax/vz2_history.php?view=matrix`, nově s identitou účtu pro kontrolu relace. Původní režim API zůstává. Zápisové akce zachovávají kontrolu práv, revize a CSRF. Úprava vazby se otevírá z nabídky oprávněného řádku. Přechodem do formuláře se zavře poslech buňky. Po návratu se znovu použijí informace o aktuální vazbě.
- První buňka s jednostopým zdrojem načte společný seznam `context=matrix`. `Vz2PlaysList` zobrazuje jen položky odpovídající oběma osám, identitě pokusu, zdrojům a časovým hranicím. O zařazení rozhoduje Matice. Nepřidávají se neuzavřené úseky ani jiné nahrávky jen podle příslušnosti ke zkoušce. Dokončenou odpověď lze použít pro další buňku do obnovení dat. Zavření ruší nedokončené požadavky buňky. Podrobnosti, popisy a poznámky se načítají na vyžádání.
- Jeden `Vz2LocalPlayer` na otevřený seznam. Název rozbalí detail, Play přednostně přehraje klip v jeho skutečné délce, případně ohraničený originál. Samostatný soubor se přehraje celý. U dvojice lze v nabídce zvolit druhý zdroj. Zůstává skok na začátek úseku, otevření v Úsecích, stažení a podržení v zařízení podle akcí API. Přepnutí zdroje změní časovou soustavu a příslušný indikátor. Bez automatického pokračování. Zavření odstraní jen místní přehrávač a vrátí fokus na buňku.
- `js/vz2-play-source.js` váže ověření zdroje také na buňku. Při změně vazby nelze použít starou pozici. Zamítnutí přístupu k položce zneplatní i druhou variantu poslechu v dané buňce. Zákaz konkrétní verze souboru nadále řeší společná služba stahování. Žádné nové úložiště.
- Šipka předá aktuální zdroj do Looperu, nabídka dovoluje i originál. V indexu přijímá `Vz2App.receivePlay`, z Matice v samostatné kartě se používá stejný potvrzovaný přenos jako z Nahrávek. Pomocná funkce je nyní v `js/vz2-local-player.js` a sdílí ji `js/vz2-recordings-page.js`. Odesílatel se pozastaví až po úspěchu. Looper zůstane pozastavený bez nové smyčky. Detail zůstane otevřený pro návrat k pozici. Bez spolehlivé mapy klip → originál platí náhradní začátek z etapy 5.
- Čisté i smíšené vícestopé vazby mají samostatný přístup k celé sadě pod seznamem, včetně popisu a poznámek. U smíšené položky je zároveň dostupný jednostopý zdroj v seznamu. Počet pokusů se tím nezvyšuje. V indexu se použije existující rozšířený režim Mixéru, ze samostatné stránky odkaz do indexu se sadou a časem. Samotné zavření buňky nezasahuje do Looperu ani Mixéru.
- Přepínač Nahrávek se jmenuje **Poslech**. Uživatelské popisky, hlášky, návod a kartičky nápovědy používají podle kontextu nahrávku, pokus nebo úsek. Změny v dalších sekcích včetně Srovnávače, Playlistů a Úseků jsou textové. Technické identity, názvy API a režim mobilního Poslechu zůstaly.

## Ověření

Linux, Node 24.19.0, Playwright 1.62.1, Chromium 151 headless a PHP CLI 8.4.27. Testy v prohlížeči používaly izolované odpovědi a testovací média. Nový test Matice načítá HTML samostatné stránky z PHP šablony bez přihlášení k serveru a šablonu indexu z testovacího přípravku. Požadavky zachytává Playwright. Zápis ověřuje podle obsahu požadavku a simulované odpovědi 403.

| Oblast | Výsledek |
|---|---|
| T7, A29–31 | `vz2_matrix_cell.browser.test.js` prošel v obou hostitelích. Stejná buňka, počty, otočení os, filtr dostupnosti, nezařazené, popisy, poznámky, role, pokus o nepovolený zápis, smíšená i čistá sada, výběr zdroje, přenos, změna vazby, úklid při čekání na server i IndexedDB, Escape, fokus a šířka 320 px. |
| T0 | Prošly kontroly lokální kopie, zákazu 403 následovaného odpojením sítě pro oba zdroje, změny verze, neúplného souboru, uvolnění URL, odhlášení a indikátorů. |
| T3 | `vz2_listening` ověřil vzájemné pozastavení Matice a Mixéru, zachování aktivního Mixéru po zavření buňky, celou sadu včetně jednostopého multitracku i neúspěšnou výměnu. `vz2_playback` při prvním paralelním běhu jednou selhal na `interrupted auto-next`. Samostatné opakování a dalších pět běhů prošlo beze změny testu a logiky fronty. Příčina prvního selhání zůstává neprokázaná. |
| T5a–c | Prošel společný přehrávač a oba hostitelé. Na originálu 120–155 s odpovídá relativní pozici 7,25 s čas 127,25 s. Ověřen stojící originál, celá nahrávka, běžící klip se zadrženým potvrzením, přenos hranic, vypnutá smyčka, selhání předání i zrušení čekání. |
| Další regrese | Celkem 23 různých sad Node má úspěšný výsledek. Zvlášť prošla kontrola indikátorů zařízení, 41 kontrol Mapy skladby v PHP, syntaxe změněných JS a 13 PHP souborů a kontrola nápovědy (91 kartiček, 20 JSON, bez chyb a upozornění). |

### Příkazy z kořene repozitáře

```bash
export PHP_BIN=/tmp/vz3php/usr/bin/php8.4 LD_LIBRARY_PATH=/tmp/vz3php/usr/lib/x86_64-linux-gnu PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
printf '%s\n' vz2_{matrix_cell,index_recordings,offline,local_player,listening,playback_variant,looper_drawer,playback,shared_services,waveform_cache,audio_sources,plays_list,annotation_editor,segments,downloads_panel}.browser multitrack_browser_smoke multitrack_contract multitrack_sample_rate vz2_timestamps vz2_timestamp_model vz2_timestamp_replacement_playback vz2_index_readonly vz2_song_map | xargs -P 3 -n 1 bash -c 'timeout 180s node "_pomocne/tests/$0.test.js" >"/tmp/v7-$0.log" 2>&1; echo "$0 $?"'
for run in 1 2 3 4 5; do timeout 100s node _pomocne/tests/vz2_playback.browser.test.js >"/tmp/v7-t3-$run.log" 2>&1; echo "$run $?"; done
printf '%s\n' vz2_{matrix_cell,listening,local_player,plays_list,index_recordings}.browser | xargs -P 3 -n 1 bash -c 'timeout 180s node "_pomocne/tests/$0.test.js" >"/tmp/v7-$0.log" 2>&1; echo "$0 $?"'
timeout 130s node _pomocne/tests/vz2_offline.browser.test.js --device-indicator
"$PHP_BIN" _pomocne/tests/vz2_song_map.php
"$PHP_BIN" _pomocne/tools/check_help.php
for f in $(git diff --name-only 17becf4 -- '*.php'); do "$PHP_BIN" -l "$f" || exit; done
for f in $(git diff --name-only 17becf4 -- '*.js') $(git ls-files --others --exclude-standard -- '*.js'); do node --check "$f" || exit; done
git diff --check 17becf4
```

Po prvním běhu byly sady zopakovány s odděleným T3. Po doplnění kontroly změněné položky při rozbalení detailu byly znovu spuštěny poslední uvedené skupinové kontroly pěti sad.

## Omezení a rizika

- Chybí izolovaná instance MySQL/MariaDB pro úplné testy PHP s přihlášením, skutečným ukládáním vazeb a měřením velké Matice. Upravena očekávání rozhraní v databázových scénářích `vz2_history.browser.js` a `vz2_matrix_page.browser.js`, ověřena pouze syntaxe. Starší souhrnná sada `vz2_workspaces.browser.test.js` nadále obsahuje historické selektory karet, není započítána. Úspěšný zápis a opakované načtení z reálné databáze vyžadují izolovanou integraci.
- Bez reálných telefonů, Safari, Firefoxu a fyzického měření zvuku na pozadí. Časové hranice kontrolují prohlížečové testy na médiích WAV. Prodleva událostí přehrávače při zátěži může krátce přesáhnout konec úseku. Samostatná stránka potřebuje pro předání do Looperu povolení otevřít kartu.
- Při další regresi sledovat přerušení přechodu playlistu v zátěži. V této etapě se neměnil koordinátor ani implementace fronty. Žádné změny pořadí dalších etap.
