# VZ2.7 · Balík následných úprav č. 3

Výchozí větev `work` byla čistá na `7fb717c` bez upstreamu. Po načtení `origin/beta` se posunula přímo na `e8ece2b`. Balík navazuje na [první](vz2.7-upravy-1.md) a [druhý](vz2.7-upravy-2.md) balík. Nahrazuje jejich rozbalovací správu audia. Nevyžaduje změnu schématu, migraci ani přemístění souborů. Nasazení na Alfu není součástí práce.

## 22 · Zobrazení nahrávek

**Skladby.** Nad zahráními je sbalená skupina Masterované verze s počtem souborů. Obsahuje samostatné jednostopé nahrávky skladby v katalogovém pořadí. Při hledání ukazuje počet odpovídajících položek. Prázdná skupina se skryje. Vložit soubor zůstává v záhlaví. Odkaz na konkrétní verzi může skupinu otevřít. Přehrávač, dostupnost, detail a časové odkazy obsluhuje stejný seznam zahrání přes `fileSlots`. Tím má každá nahrávka jen jeden přehrávatelný řádek.

Připojené výstřižky patří k zahráním. Katalog poskytuje vazby počítané do historie. Seznam zahrání doplňuje vazby otevřených úseků bez koncové značky. Pořadí skupin zkoušek dodává `vz2_plays_group_data` podle `sort_order DESC, id DESC`. Samostatné datum konání v modelu není. Vícestopé sady a přílohy zůstávají oddělené.

**Zkoušky.** Každý původní jednostopý soubor má jeden odlišený řádek se jménem, dostupností, délkou a tlačítkem správy. Přehrávání a ovládání úseků zůstává pod zdroji. Ručně lze řadit více zdrojových souborů uvnitř jedné zkoušky. Zahrání se ručně nepřesouvají.

**Možné pokračování.** V budoucnu lze u Masterovaných verzí rozlišit demo, mix, podklad nebo finální verzi. Nyní se hotové soubory vkládají stávajícím postupem. Označení skupiny nepřidává typ, atributy, historii, číslování ani tvorbu verze z úseku.

## 23 · Společný dialog

`Vz2RecordingDialog.create` dostane identifikátor, jméno, volitelný popis a klíč nápovědy. Volající vloží tlačítka a odkazy přes `add` do příslušných skupin. `open` skryje prázdné skupiny a změří skutečnou výšku i šířku otevřeného dialogu. Při přetečení sbalí technickou správu. Uživatel ji může otevřít a rolovat uvnitř dialogu. Výchozí stav se určí při každém otevření. Oprávnění vyhodnocuje stávající aplikace včetně kontrol na serveru. Zamčené akce používají `Vz2Controls`, atribut `disabled` a překryvnou ikonu.

| Akce | Kde a za jakých podmínek | Dopad |
| --- | --- | --- |
| Otevřít v editoru, Poslech | Dostupný aktivní jednostopý soubor v indexu | Otevření přehrávače |
| Otevřít v Mixéru | Aktivní vícestopá sada | Otevření Mixéru |
| Přidat do playlistu | Zdroj nebo master s příslušnou akcí v projekci zahrání, podle práva upravit playlist | Změní obsah zvoleného playlistu |
| Podržet v zařízení, Odebrat ze zařízení | Dostupný jednostopý soubor v indexu, odebrání po potvrzení | Místní úložiště prohlížeče |
| Sdílet, Stáhnout | Sdílení dostupné jednostopé nahrávky, stažení souboru s URL včetně jednotlivých stop | Odkaz nebo stažení kopie |
| Přidat či upravit popisek, Přejmenovat soubor | Zápis a `can_edit` | Popisek, souhrn nebo zobrazený název |
| Přesunout | Zápis a `can_move`, omezení podle vazeb | Zařazení a vazby v databázi, fyzická cesta se nemění |
| Změnit pořadí, Změnit pořadí stop | Zápis a `canReorder`, u stop také `can_edit`, nejméně dvě položky | Pořadí a revize |
| Nahradit soubor, Nahrát náhradu | Zápis a `can_replace`, aktivní nahrávka a dostupný, smazaný či chybějící soubor | Po kontrole a potvrzení se mění audio a jeho metadata |
| Odstranit audio, Úplně smazat | Zápis a `can_remove`, zachována potvrzení. Odstranění audia se nenabízí u již odstraněného zvuku | První zachová evidenci, druhé odstraní i záznam a značky |

U vlastníka vycházejí příznaky z práv upravit popisek, přesunout, smazat a pro náhradu také nahrát soubor. Správce má přístup podle stávajících pravidel katalogu. Změnu verze stopy respektuje Mixér podle [etapy 4](vz2.7-etapa-4-zprava.md). Obnova nastavení je vázána na shodu verzí všech stop.

**Soubory** používají dialog až po kliknutí na audio. Stránka je čtecí strom. Nabízí stažení a Podržet v zařízení, u aktivní kolekce editor či Mixér a u podporovaného jednostopého souboru sdílení. Archivované audio nemá vstup do editoru. Přílohy mají původní náhledy. Samostatná stránka Nahrávky používá běžnou konfiguraci sdíleného seznamu bez členění konkrétní skladby.

## 24 · Režim změny pořadí

`Vz2ListOrder.start({listId, items, selected, allowed, save, onEnd})` očekává položky `{id, row, label}` v původním pořadí. Řádky jsou sousední prvky stejného rodiče. Výchozí výběr je volitelný. Při zákazu nebo jediném řádku se režim nespustí. Spolu se skriptem se načítá `css/vz2-list-order.css`.

Komponenta uchovává dvě kopie pořadí a pohybuje existujícími řádky. Běžné ovládání dočasně skryje. Šipky mají vyhrazené místo. Hotovo předá pole identifikátorů funkci `save(ids)`. Ta vrátí příslib, při neúspěchu jej odmítne s chybou. Chyba nechá režim otevřený pro další pokus nebo zrušení. Po skončení dostane `onEnd(saved)` výsledek. Zrušit i programové `cancel()` vracejí původní pořadí bez zápisu. Opuštění panelu, zavření skupiny nebo výměna seznamu zruší nepotvrzený koncept.

- V indexu používají Masterované verze, zdroje uvnitř zkoušky a vícestopé sady oddělené řazení přes `reorder` s rozsahem `recordings` a `recordings_revision`. Během řazení se zpřístupní i položky skryté filtrem. Adaptér vloží upravenou řadu do jejích původních pozic v úplném poli ID kolekce, které vyžaduje server. Pozice ostatních skupin včetně výstřižků zůstanou stejné.
- Jednotlivé stopy sady používají rozsah `tracks` a revizi nahrávky. Pořadí složek a chronologie zkoušek zůstaly beze změny.

### Další vhodná místa

| Místo | Co musí řešit budoucí adaptér |
| --- | --- |
| Ruční katalog skladeb v `vz2.js` | Rozsah `collections`, revize druhu, obnovení výběru a fokusu v katalogu. Dosavadní řazení zkoušek má obrácený směr zápisu. |
| Editor playlistu v `vz2-playlist-workspace.js` | Pracuje nad společným konceptem s přidáním, odebíráním a názvem. Vyžaduje identitu výskytu, řešení konfliktů a návaznost na hrající frontu. |
| Výběry v `vz2-best-takes.js` | Vedle pořadí mění i členství, oddělují osobní a společný výběr a hlídají revize. |

Tyto editory zůstaly mimo změnu správy souborů. Strom Soubory přebírá pořadí z katalogu, vlastní zápis pořadí nemá.

## Ověření

V izolovaném prostředí s PHP 8.4, MariaDB 11.8 a Chromium prošly následující integrační sady. Počty zahrnují společné kontroly a nesčítají se.

| Sada | Kontroly |
| --- | ---: |
| index-recordings | 24 |
| file-browser | 21 |
| recordings-page | 30 |
| audio-replacement včetně prohlížeče | 25 |
| share | 32 |
| wave-boundaries | 17 |

Nad skutečnou testovací databází se ověřilo uložení a opětovné načtení pořadí souborů i stop, zachování pozice vícestopé sady, zahození konceptu při načtení, řazení dvou zkoušek a vyloučení výstřižku otevřeného úseku. Další kontroly pokryly místní kopie, sdílení času, přejmenování, přesun, náhradu, nedostupné audio a práva hosta.

V Chromium s testovacími odpověďmi prošly také sady `vz2_index_recordings`, `vz2_index_playlists`, `vz2_local_player`, `vz2_offline`, `vz2_playback_variant` a `vz2_boot`. Ověřily mimo jiné změnu výběru bez změny rozměrů řádků, oba konce seznamu, přesuny při filtrování, simulované odmítnutí HTTP 403, zrušení, přepnutí skladby i skrytí panelu bez zápisu, časové odkazy a přehrávání bez sítě.

Rozložení dialogu se zkoušelo s více panely i maximalizovaným panelem, při 1440 × 950, 768 × 1024, 1024 × 768, 390 × 844 a 844 × 320. Na nízkém displeji se technická část sbalila a po otevření šlo odrolovat až k odstranění. Ověření zahrnulo také šířky skupiny 220, 335, 400 a 620 px a porovnání rozměrů řádku před otevřením a po otevření dialogu.

Prošla kontrola syntaxe změněných souborů JS, PHP, JSON a kontrola mezer v diffu. Neproběhlo ověření na fyzických zařízeních, ve Firefoxu ani Safari, kontrola doručení do externích aplikací nebo kompletní regresní sada projektu. Některé starší scénáře mimo spuštěné sady stále odkazují na někdejší rozbalovací karty. Prohlížečové testy s blokovanou CDN neověřují vzhled staženého ikonového fontu.

## Změněné soubory

- `_pomocne/docs/vz2/vz2.7-plan.md`
- `_pomocne/docs/vz2/vz2.7-upravy-3.md`
- `_pomocne/tests/vz2_audio_replacement.browser.js`
- `_pomocne/tests/vz2_file_browser.integration.js`
- `_pomocne/tests/vz2_index_playlists.browser.test.js`
- `_pomocne/tests/vz2_index_recordings.browser.test.js`
- `_pomocne/tests/vz2_local_player.browser.test.js`
- `_pomocne/tests/vz2_offline.browser.test.js`
- `_pomocne/tests/vz2_playback_variant.browser.test.js`
- `_pomocne/tests/vz2_recordings.browser.js`
- `_pomocne/tests/vz2_wave_boundaries.browser.js`
- `css/vz2-file-browser.css`
- `css/vz2-list-order.css`
- `css/vz2-recording-dialog.css`
- `css/vz2-workspaces.css`
- `css/vz2.css`
- `help/locales/cs.json`
- `index.php`
- `js/vz2-file-browser.js`
- `js/vz2-index-recordings.js`
- `js/vz2-list-order.js`
- `js/vz2-plays-list.js`
- `js/vz2-recording-dialog.js`
- `js/vz2.js`
- `php/inc/vz2_file_browser_view.php`
- `soubory.php`

## Zpřesnění po přejímce · kompaktní dialog

V záhlaví je přímo název souboru. Skupiny oddělují jemné linky, jejich názvy zůstávají přístupné čtečkám. Tlačítka se skládají vedle sebe podle šířky. Jen při přetečení se technické akce skryjí pod volbu Další možnosti.

Chromium s emulací dotyku při 844 × 320 zobrazilo běžný obsah celý. S dlouhým souhrnem a při 568 × 230 šly technické akce rozbalit a dialog posunout. Při 568 × 230 bez dotykové emulace překryla navigace tlačítko otevření v hlavním panelu. Integrační sady index-recordings (24 kontrol) a file-browser (21 kontrol) prošly. Nastavení zápisů a oprávnění zůstalo beze změny.
