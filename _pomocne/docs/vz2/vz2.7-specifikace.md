# VZ2.7 · Závazná funkční a technická specifikace

[Plán](vz2.7-plan.md) · [Akce](vz2.7-akce-prehravacu.md) · [Testy](vz2.7-testovaci-plan.md) · [Výchozí revize](vz2.7-etapa-1-revize-prehravacu.md)

**Z** označuje schválené chování, **N** technický návrh k realizaci, **K** dnešní stav, **?** rozhodnutí v [závěrečné zprávě](vz2.7-etapa-2-zprava.md). Z a tabulka akcí nahrazují předběžná doporučení revize, zejména jednu lištu a původní pořadí etap. Změna koncepce etapy 4 v oddílu 5 má přednost před historickými zprávami. Skutečné rozhraní popisují [etapa 3](vz2.7-etapa-3-zprava.md) a [etapa 4](vz2.7-etapa-4-zprava.md). Při změně návrhu zachovat všechny invarianty Z a testy. Cesty JS jsou vůči `js/`.

## 1. Rozsah a vlastníci

**Z** Index zachová rozměry a polohu sekcí, navigaci, postavičky, styl, barvy a kompaktní ovládání na mobilu, tabletu i desktopu. Jen nezbytné úpravy pro schválené funkce. Samostatné stránky zůstávají trvale dostupné. Zachovat odkazy, práva včetně hosta a rozsah offline. Bez nového frameworku, změny rychlosti a předpokládané migrace. Případnou potřebu změny schématu nejdřív doložit. U změn funkcí aktualizovat kartičky podle `_pomocne/docs/HELP.md`.

**N** Na každé stránce zavést služby jednou ve stylu stávajících skriptů na window. PHP předá konfiguraci a oprávnění. Hostitel sestaví UI a předá záměr, resolver ověří akci, adaptér připraví médium, pouze požadavek Play jde přes koordinátor. Stav patří instanci prostoru po dobu dokumentu s výjimkou nastavení Mixéru podle oddílu 5 a pozice Looperu podle oddílu 7. Obnovení stránky neobnoví koncepty ani přehrávání.

| Vlastník | Rozhraní a hranice |
|---|---|
| Nový `vz2-playback.js` / Vz2Playback | Registr a oprávnění spustit zvuk v dokumentu. Nečte DOM seznamů, frontu, smyčky ani soubory. |
| Nový `vz2-play-source.js` / Vz2PlaySource | resolve, acquire, convert a invalidate podle oddílů 3 a 4. Opře se o Vz2PlaysModel, Vz2PlayPreview, Vz2Downloads, Vz2PlaylistStore a Vz2SegmentsSource. |
| Ochrana práce (v etapě 4 `Vz2TimestampEditor.permit`, pro další adaptéry navržený `Vz2WorkGuard`) | Registr konceptů a čekajících zápisů podle vlastníka. Zajišťuje ochranu při destruktivní změně. |
| `vz2.js`, `vz2-layout.js`, `vz2-player.js` a `multitrack.js` | Navigace, oddělené plochy, relace Looperu a jedna relace Mixéru v indexu. Adaptéry uvnitř modulů využijí stávající play/pause/seek/getState. |
| Nový `vz2-local-player.js` / Vz2LocalPlayer | Jeden lokální transport a ovládání pro každou otevřenou sekci s vlastním seznamem. Žádná globální lišta. |
| `vz2-playlist-queue.js` a `vz2-playlists.js` | Pořadí, stav a automatický přechod vlastní fronta. Editor spravuje uloženou verzi. Náhled zdrojů má vlastní lokální instanci. |
| `vz2-segments.js`, `vz2-car-mode.js` | Úseky mají vlastní adaptér. Poslech je modální pohled na Looper. |
| `vz2-best-takes.js`, `hrani.js`, `vz2-audio.js` | Zapojit i rozbalený náhled Srovnávače včetně vlastního mixu a přehrávače Live. Každý skutečný transport registrovat právě jednou, vnořený prvek je součást vlastníka. Přílohy, Nápady a Přehled bez transportu registraci nepotřebují. |

## 2. Výhradní přehrávání

**Z** Jediný aktivní prostor na dokument, včetně načítání pokračování. Stopy Mixéru jsou skupina. Žádná koordinace zvuku mezi kartami. Jen výslovný Play (také klávesa, systémový povel, Přehrát úsek nebo spustit smyčku) převezme řízení a pozastaví ostatní. Otevření, seek, volba, vykreslení a přenos nejsou Play. Pauza, konec i chyba nikdy samy neobnoví jiný prostor.

**N** Rozhraní v pseudokódu

~~~text
handle = Vz2Playback.register(spaceId, adapter)
handle.play(intent) -> Promise<started | cancelled | failed>
handle.pause(reason) | handle.finish(ticket, reason) | handle.dispose()
adapter.start(intent, ticket) -> Promise<void>
adapter.pause(reason) -> void
adapter.destroy() -> void
ticket = {instance, sequence, signal, current() -> boolean}
~~~

1. `spaceId` je role a id živého hostitele, nikoli id souboru. Duplicitní registraci odmítnout. Každé připojení dostane nový identifikátor instance. `sequence` monotónně roste v dokumentu. Platnost znamená shodu objektu aktuálního lístku, instance, pořadí a nezrušený signal. Adaptér navíc hlídá generaci média, zdroje, relace uživatele a položky.
2. Při Play ještě před prvním await synchronně zneplatnit minulý lístek, nastavit nový, zrušit staré čekající starty včetně téhož prostoru a zastavit výstupy ostatních. Pauza musí fungovat i z loading/resuming. Nečekat na metadata. Pokud nelze zajistit ticho, nový start nepovolit. Po návratu z každého callbacku ověřit vlastnictví kvůli vnořeným příkazům. Při dvojím Play stejné položky nespouštět druhý graf.
3. `pause` zruší jen vlastní čekání a pokračování, i když ještě není co slyšet. Odlišit zastavení média od interní výměny URL. AbortController pro start oddělit od načtení potřebného k pozastavenému zobrazení a od POST. Kontrolovat lístek po resolveru, IndexedDB, metadata, seeked, decode, resume, při každém časovači a těsně před play/start i po splnění Promise. Stará operace uvolní pouze svůj zdroj. Nesmí pozastavit novější použití stejného elementu. Pozdní nativní play bez platného vlastníka okamžitě umlčet, nezíská nový lístek. U nepřiřaditelných událostí použít oddělený element pro novou generaci.
4. `ended` nebo dosažení B smí fronta zpracovat právě jednou na generaci položky. Při platném lístku a trvajícím záměru pokračuje se stejným lístkem a novou generací, včetně přeskočení nedostupných podle dnešních pravidel. Obdobně opakování smyčky, seek za běhu a obnovení zdroje. Nikdy nevolat nový veřejný Play z callbacku. `finish` uvolní pouze shodný lístek. Zamítnutí play v prohlížeči zobrazí možnost ručního Play.
5. Události `play/pause/ended/error` a `vz2:source-change` slouží k synchronizaci UI. Nahradit konkurenční capture handlery a globální stopLoop (revize oddíl 6) až po zapojení všech cest v dokumentu. Staré události neřídí nový stav. `dispose` idempotentně zneplatní instanci, pozastaví, odpojí posluchače, RAF, časovače, odběry a zdroje. Při pagehide s bfcache jen pauza a zneplatnění čekání, po pageshow ověřit relaci, bez nové registrace a startu.

## 3. Identita, zdroje a čas

**K** `php/ajax/vz2_plays.php`, `php/inc/vz2_plays.php:105–145` a `vz2_play_sources.php` vrací projekci verze 1. `vz2-plays-model.js:59–69` vrací povolenou akci. `vz2-play-preview.js:7–46` ověřuje play a redukuje výsledek pro frontu. Samotné queueItem ztrácí roli zdroje a původní hranice.

**N** `resolve({context,id,name,preferredSource},signal)` vrátí neměnný snímek po ověření verze, kontextu, id a povolené akce. Rozšířit návrat před redukcí pro frontu, zachovat kompatibilní adaptér queueItem. Pole z API ponechat beze změny. Tvar pro předání mezi moduly

~~~text
{ context, id, play_id, song_id, rehearsal_id, range:{start_ms,end_ms,completeness},
  name, sourceKey, source:{recording_id,file_id,state,available,start_ms,end_ms,duration_ms},
  file:{id,sha256,byte_size,url}, cachePrefix, accessEpoch,
  position_ms, relative_ms, mapping, playlist_id?, playlist_item_id? }
~~~

- `id` z item.id je `play:N` nebo `recording:N`, play_id jen pro zahrání. `sourceKey` je klíč sources (original, clip, recording), `name` akce. Zdroj i file mohou chybět při zamítnutí, pak žádné acquire. Nepoužít technical, text, URL ani pořadí jako identitu. Pro samostatný katalog bez projekce použít fyzickou dvojici recording_id a file.id, nevytvářet umělé play_id. Mix má recording_id a uspořádaný manifest stop s jejich id a verzemi.
- `range` popisuje originál (none/open/complete), source interval v konkrétním médiu, file.id se musí rovnat file_id. `position_ms` absolutní v souboru, null znamená bez pokynu, nula výslovný seek. Relativní údaj dopočítat, při rozporu odmítnout vstup. `mapping` je odvozený výsledek identity, doloženého posunu pro konkrétní dvojici verzí, nebo unknown. Není součástí nynějšího API.
- **Z** Běžně a v Matici preferovat dostupný klip, jinak originál, samostatný záznam celý. Matice zachová vlastní omezení otevřených zahrání. Úseky preferují open_original, jinak povolené play. Playlisty podle add_to_playlist a serverového resolve, klip nebo uzavřený originál nebo způsobilá celá nahrávka. Otevřený originál bez klipu tím nezíská způsobilost. Zachovat vlastní pravidla Srovnávače a Live. Dostupnost ke stažení nestačí k Play.
- **Z/N** Pracovat v celočíselných ms, na hranici HTMLMediaElement zaokrouhlit currentTime × 1000, seek dělit 1000. Pro originál A = source.start_ms, B = menší z konce a známé délky. Otevřený konec zůstane null, pro transport použít EOF a viditelně uvést neurčený konec. Klip a celý soubor od 0 do skutečného EOF. Neznámou délku nezobrazovat jako nulu. Po metadata znovu ověřit, prázdný rozsah, záporné nebo nečíselné časy odmítnout. Zobrazit p − A a B − A. Seek omezit na A až B, B je konec bez dalšího zvuku. Hlídání přes časovač a události timeupdate, seeking, seeked a ended, při návratu z pozadí zkontrolovat rozsah. Nepředpokládat vzorkovou přesnost.
- `convert(from,to,p)` vrací `{exact,position_ms,reason}`. Stejná verze souboru zachová p. Při doloženém střihu bez dalších úprav odečíst počátek střihu na originálu a přičíst odpovídající počátek v klipu, obráceně opačně. Ověřit obě domény i hranice zvlášť. Příklad A = 120000, B = 155000, relativně 7250 dává na originálu 127250. V klipu 7250 pouze při prokázaném zarovnání od A. **K** Dnešní vazba klipu a délka důkaz neposkytují. Jiný hash nebo nejistá vazba znamená unknown. Odlišné postupy pro ruční přenos a odkaz stanoví oddíly 5 a 8.

## 4. Dostupnost a životní cyklus

**Z/N** Před použitím ověřit aktuální kontext a oprávnění přes příslušné API, včetně přímých odkazů, obnovy a přechodu fronty. `Vz2PlayPreview.resolve` dnes řeší jen play. Pro open_original ověřit právě tuto akci. Katalog a mix používají `php/ajax/vz2.php`, playlist vlastní Store.resolve, Úseky `vz2-segments-source.js`. Zachovat serverové kontroly `vz2_files.php` včetně Range a hash, archivní výjimky pouze podle serveru. Nový požadavek nesmí získat přístup z dříve uložené URL.

| Výsledek | Povinná reakce |
|---|---|
| Ověřená dostupná verze | `acquire(snapshot,signal) → {url, kind, release()}` přes `vz2-downloads.js`. Nejprve platná místní kopie, jinak web, pro dekodér podle potřeby read. |
| Skutečný výpadek sítě | Jen již povolený kontext ve stejné načtené relaci a shodný soubor v zařízení dle stávajících možností. Nedostupné ponechat k ručnímu opakování. Žádný nový offline start celé aplikace. |
| 401, odhlášení, změna účtu | Změnit accessEpoch, zneplatnit čekání i dřívější oprávnění, umlčet a odpojit zdroje, zahodit přístup k citlivým datům i seznamům, zrušit odběry a úlohy původního účtu. Nové ověření před inventářem i opětovným použitím, včetně jiné karty při zjištění změny. |
| 403, 404, restricted, odstranění nebo změna verze | Blokovat dotčený rozsah napříč adaptéry i při následném výpadku. Nedat lokální náhradu za zamítnutou verzi. Ukončit přístup k ní včetně bufferů, stažení a křivky. Rozlišit zamítnutou akci od nedostupnosti souboru. Jiný povolený zdroj ověřit zvlášť. 404 samotných peaků nevypovídá o právu na audio. |
| Abort, 5xx, poškozená odpověď, chyba média | Nerovná se povolení k offline návratu. Abort bez změny novějšího stavu, jinak chyba a ruční opakování. |
| Online / návrat z historie | Ověřit relaci, katalog a verze s generací požadavku. Při shodě nepřipojovat médium znovu. Blokaci zruší jen čerstvá kladná autoritativní odpověď. Bez automatického startu. |

**K/N** `vz2-cache.js`, IndexedDB `zkusebna-vz2-cache/audio`, klíč `cachePrefix + audio: + file.id + : + sha256` včetně datasetu a prostředí. Ověřit Blob a byte_size. Klíč neobsahuje účet. Přístup kontrolovat i při čtení inventáře a exportu, bez nové databáze. Identita média zahrnuje prostředí, vlastníka recording_id, file.id a hash, kontrolu velikosti a platné relace. Chybí-li důkaz stejné verze, neobnovovat naslepo. Změna web ↔ zařízení u stejné verze nemění pracovní stav. Při ručním odebrání kopie upravit dostupnost, stávající oprávněné čtení dokončit nebo bezpečně převést. Smazání kopie samo neodvolá Blob.

Sdílet probíhající čtení podle relace a verze, nikoli jeden přehrávající element. Každý odběratel vlastní release, vlastní objektovou URL nad sdíleným Blobem odvolá právě jednou po odpojení src i při abortu. Poslední odchod ukončí nepotřebné čtení, ne úmyslné uložení. `Vz2TimestampControls.fileWaveform` sdílí GET, IDB a decode, klíč peaks podle id a hash, selhání nezničí funkční zvuk. Omezit nepotřebné reference v paměti. Běžný stream neproměnit v plný download. Zachovat „Podržet v zařízení“, `css/themes.css` a watchFiles/markLocal/playSource, zelenou místní, červenou webovou, dutou červenou částečnou sadu, popis pro čtečku. Před startem ukázat dostupnost, poté skutečný zdroj. Jakákoli webová stopa znamená červené Play.

## 5. Samostatný režim Mixéru, Looper a bezpečný přenos

**Z** Etapa 4. #player-shell patří Looperu. Mixér je vlastní rozšířený režim indexu pod zachovaným záhlavím a menu, bez fullscreen API. Po vzoru Matice využije dostupnou plochu. Skryje výběr, Looper i ostatní obsah bez zničení. Vstup z menu nebo přímo ze sady pozastaví běžný prostor včetně čekání přes koordinátor. Odchod pozastaví Mixér. Návrat obnoví původní výběr a rozložení, nikdy Play. Refresh, skrytí, přílohy a samotné přepnutí zobrazení Poslech zachovávají Looper i mix. Pouhá příprava média bez přechodu nezastaví jiný prostor.

**Z** Kompaktní výběr dostupných vícestop v Mixéru. Menu jen předvybere poslední dostupnou sadu, data až na pokyn. Přímé otevření je pokyn. Každá sada automaticky obnovuje pozici, master a nastavení stop po zavření prohlížeče podle prostředí, účtu, id nahrávky a ověřené verze všech souborů. Výslovný čas má přednost. Lokálně pouze nastavení, při selhání úložiště zachovat práci v relaci. Uvolnit předchozí PCM po úspěšné výměně. Bez změny DB, pojmenovaných či sdílených mixů a redesignu.

- Looper vlastní audio, pozici, rozsah, smyčku a aktivaci, zobrazení slider/wave/segments, zoom, posun, volbu značky, hlasitost, mute, rozpracovaný editor a fokus. Mixér vlastní sadu, polohu, master a nastavení jednotlivých stop včetně solo/mute, značky a editor. Oddělit výběr `vz2-timestamp-store.js` a časovače `vz2-timestamp-playback.js` podle adaptéru. Sdílet potvrzené revize značek. Každý panel drží svůj formulář. Před nahrazením zkontrolovat jen koncept dotčeného vlastníka.
- `multitrack.js:1183–1253,1608–1647` zachová Web Audio. Zmrazit společný čas, zastavit naplánované uzly všech stop a odpojit je. Při ručním pokračování vytvořit nové uzly se stejným počátkem a offsetem, respektovat kratší stopy. Pauza během resume zruší i plánovaný start. Náhled `loadPreview` Srovnávače zůstává samostatný ve svém dokumentu.
- Skrytí zastaví zbytečné kreslení, po návratu přeměřit layout. Dekódované PCM přibližně sekundy × vzorky/s × kanály × 4 B na stopu, deset minut 48 kHz stereo asi 220 MiB na stopu před režií. Líná inicializace, omezit souběžná dekódování, nejdřív uvolňovat nepoužité deriváty. Uvolnit pozastavené buffery pouze při bezpečném obnovení stejné verze ze zachovaného snímku. Při riziku nedostupnosti nebo nedostatku paměti vysvětlit a odmítnout novou operaci, neodhodit rozpracovanou relaci.

**Z/N** Rozlišit `open`, `transfer` a `play`. Otevření stejného média ponechá vše včetně polohy, pokud není předán výslovný čas, rozsah či smyčka. Nové zahrání téhož souboru mění pouze požadovaný výběr a pozici. Při přenosu do Looperu nabídnout aktuální zdroj a při odlišném povoleném originálu i originál. Není zpětný přenos.

1. Zaznamenat identitu odesílatele, položku, generaci a záměr bez převzetí přehrávání. Pro náhradu vyhodnotit ochranu. Připravit kandidáta mimo živý stav, ověřit práva, metadata, délku a možnost seeku. Selhání nebo novější otevření uvolní pouze kandidáta.
2. Bezprostředně před výměnou ověřit, že se nezměnil vlastník, verze, koncept, položka ani pozdější pokyn uživatele. U běžícího přenosu odečíst aktuální polohu, převést a nastavit ji v pozastaveném kandidátu. Při změně položky během seeku přenos zrušit. Stejnou relaci nepřestavovat, při selhání seeku obnovit předchozí polohu. Starý stav držet do úspěchu.
3. Na originálu zpřístupnit celou nahrávku, vyznačit známé A a případné B, novou smyčku neaktivovat. Klip používá vlastní osu a rozsah. Při nejistém převodu explicitně zvoleného originálu použít známé platné A, jinak nulu, upozornit na náhradní polohu. Nikdy nedopočítat neznámé B. Sdílený odkaz má přísnější pravidla.
4. Po potvrzeném převzetí ponechat Looper pozastavený a teprve tehdy pozastavit dosud hrajícího shodného odesílatele, bez smazání fronty a polohy. Cizí novější Play nesmí být dotčen. Zrušení, konflikt, chyba načtení nebo přenosu ponechá původní prostor i odesílatele, s výjimkou ztráty práv. Žádný návrat pomocí automatického Play.

## 6. Ochrana práce

**Z/N** `register(owner,{inspect,validate,save,discard}) → unregister`, `beforeReplace(owner,reason) → permit | stay`. Povolení platí jen pro danou generaci a revizi konceptu. Připojit `vz2-timestamp-editor.js:60–75,286–410` včetně neodsouhlaseného textu poznámky, `vz2-note-editor.js`, formuláře Úseků, playlistů, stávající canLeave Mapy a další skutečně opouštěné editory. Zachovat potvrzení mazání a vazeb historie. Počítat i okamžité POST palců, odstranění a vazeb.

| Stav inspect | Postup při skutečné ztrátě |
|---|---|
| clean | Bez dialogu. Pouhé otevření uloženého úseku bez B, změna zoomu, pozice, smyčky ani zachované skrytí nejsou změnou formuláře. |
| dirty / invalid | Srovnat s baseline včetně neplatného vstupu, konce, textu, rodiče a vazeb. Uložit a pokračovat, Zahodit změny, Zůstat. U neplatného vstupu vysvětlit chybu a zamezit uložení do opravy. Zůstat i Escape ruší příkaz. Zahodit provést až při úspěšné výměně. |
| saving | Zablokovat dvojí zápis a destrukci, dovolit zrušit čekající navigaci. Vyčkat odpovědi a znovu vyhodnotit stav. Abort klienta není potvrzené zrušení zápisu. |
| conflict / failed / neznámý výsledek | Zůstat s daty. U 409 zobrazit porovnání a explicitní převzetí revize, po ztrátě odpovědi znovu načíst a porovnat před opakováním. Novější lokální vstup nesmazat starou odpovědí. Po úspěchu aktualizovat baseline a revizi, pak teprve pokračovat. |
| revoked | Bez odkladu zabránit dalšímu přístupu. Udržet jen povolený obsah, neumožnit zakázaný zápis. |

Pouze při riziku ztráty zapojit standardní beforeunload, po vyřešení odebrat. Prohlížeč nemusí upozornění zobrazit. Bez ukládání konceptů mezi relacemi. Běžná navigace při zachování práce dialog nevyvolá.

## 7. Hostitelé a sekce

### Lokální přehrávač

**K · [Etapa 5](vz2.7-etapa-5-zprava.md).** Samostatné Nahrávky předávají do `Vz2PlaysList.create` volbu `localPlayer`. Při integraci zachovat její instanci přes `setData` a filtry, při skutečné změně obsahu použít `close()`. Zničení seznamu zničí také jeho přehrávač. `Vz2PlaySource.snapshot` přijímá povolenou akci modelu. Skutečné rozhraní včetně předání do `Vz2App.receivePlay` uvádí zpráva. Od [etapy 6](vz2.7-etapa-6-zprava.md) používá index stejnou komponentu. Volání `openAt` připraví místní čas odkazu bez zvuku, `useLocal` přepne načtený zdroj po výslovném uložení místní kopie.

**Z/N** `Vz2LocalPlayer.create({ownerId,header,coordinator,resolve,onChange,onOpenLooper})` poskytne `select(item), play(item?), pause(), seek(relative_ms), bindRow(id,node), setVisibility(visible), snapshot(), transfer(target), close(), destroy()`. Jeden líně vytvořený HTMLAudioElement na aktivní seznam mimo přepisované řádky, sdílený kód ovládání, bez fronty. `Vz2PlaysList.create` předává onAction. bindRow vrací odpojení zobrazení bez odpojení zdroje. Při duplicitním výskytu téhož id ve skupinách jen jeden ovládací řádek, zvýraznit podle identity. Pozici drží transport, nikoli DOM. Změny stavu hlásit vlastníkovi včetně loading/ready/playing/paused/ended/error, id, času a skutečného zdroje.

Název a prázdná plocha jen přepínají detail, nevybírají jiný transport. Tlačítka se nepropagují do detailu. Jen vybraná položka má Play/Pause, posuvník, aktuální a celkový relativní čas a kontextovou nabídku. Ostatní mají Play a akce. Samostatně „Otevřít v editoru“ pro Looper. Žádná vlna, hlasitost, smyčka, rychlost ani editace značek. Po konci zastavit. Při explicitním výběru jiné položky téhož seznamu ukončit starou, nepamatovat individuální čas. Zánik sekce, změna jejího obsahu jinou skladbou či zkouškou nebo zavření buňky zruší i čekání. Sbalení, hledání, řazení, filtr, změna popisu, render a práce jinde včetně Mapy mají zachovat transport. Při skrytí hrajícího řádku uvést v dostupném záhlaví název a Pauzu, po návratu obnovit vazbu a fokus. Změnu verze nebo oprávnění řešit vždy přednostně.

### Katalog a Matice

**K · Etapa 6.** `index.php`, `js/vz2.js` a `js/vz2-index-recordings.js` zachovávají `#collections`, paměť výběru a scroll. Panel Nahrávky má přepínač Poslech / Soubory a správa. První pohled používá `Vz2PlaysList` s kontextem `recordings`, samostatnými preferencemi pro oba režimy a omezením podle `song_id` nebo `rehearsal_id`. Výchozí seskupení zkoušky zahrnuje i celé záznamy. Platí společná pravidla filtrů, dostupnosti, řazení, barev skladeb a detailu. Oba pohledy zachovávají vícestopy a přílohy. Změna pohledu v rámci stejné kolekce odpovídá A23. Výběr jiné kolekce odpovídá A25. Zaniká obsah lokálního přehrávače, instanci a seznam lze použít opakovaně.

Katalog je nadále zdrojem úplné správy. V témže panelu zachovat správní pohled a dostupné akce nad fyzickým vlastníkem podle recording_id. Zachovat prázdné složky, položky bez audia a bez projekce, archivní stavy, propojené klipy, vícestopy, informace, autory, popisy, upload, přílohy, přesun, vytvoření, přejmenování stop i položek, nahrazení, odstranění audia i záznamu, ruční značky a původní řazení celé kolekce. Nikdy nezapisovat pořadí z filtru. Kontroly can_edit/remove/move/replace, revize, CSRF a serverové podmínky zůstávají. Zachovat odkazy Najít ve zkoušce, Porovnat úseky a přístup k Nejlepším zahráním. `Vz2SongDetails`, `vz2-content.js` a `vz2-song-map.js` dostávají skutečnou kolekci, včetně tempa, metra, textů, akordů, zápisu, diskuse a komentářů. Nespojovat s výběrem přehrávače.

**K · Etapa 7.** `vz2-history.js` a `vz2-matrix-page.js` sdílejí `vz2-matrix-cell.js` / Vz2MatrixCell s mount, renderCell, closeCell přes VZ2_HISTORY_HOST před inicializací historie. Zachovat `php/inc/vz2_history_*`, `php/ajax/vz2_history.php?view=matrix`, ověřit úplnost dat a DOM obou hostitelů. Osy, počty, filtry, nezařazené, informace, editace vazeb a práva zůstanou. Context matrix omezit na obě id buňky, nabídnout lokální Play a explicitní Looper. Čisté a smíšené multitracky mimo single projekci směrovat jako sadu do Mixéru. Uzavření detailu zničí jen lokální instanci, vrátí fokus na buňku. `matice.php` používá pro předání do Looperu potvrzovanou komunikaci mezi kartami z etapy 5. V indexu se předává ve stejném dokumentu. [Provedení a ověření](vz2.7-etapa-7-zprava.md).

### Playlisty, Úseky a Poslech

**Z/N** Výběr Playlisty přidat vedle Skladeb a Zkoušek do stejného prostoru. Žádný nový globální panel. Skript `vz2-playlists.js` rozdělit na společný `vz2-playlist-workspace.js` / Vz2PlaylistWorkspace.mount(root,options) a tenké vstupy indexu a `playlisty.php` bez globálních kolizí id. Sdílet CSS pod kořenem komponenty, store, editor a ovládání fronty. Respektovat hosta a jeho výchozí režim. Skrýt Text a akordy i Mapu, ponechat jejich stav a dostupnost Looperu a Mixéru.

V záhlaví sekce ovládat vlastní frontu, zvýrazňovat aktuální položku podle `playlist.items[].id` i při duplicitách. Kompletní správa jako na stránce včetně vytvoření, editace údajů, přidání, odebrání, pořadí, uložení a smazání s kontrolou revision. Výběr zdrojů společným seznamem s lokálním náhledem. „Přidat do playlistu“ ve Skladbách i Zkouškách použije stejnou službu bez změny režimu a přerušení zvuku. Při cizí změně či konfliktu s otevřeným konceptem nesmí přepsat práci. **Z · Živá fronta od etapy 8.** Koncept zůstane oddělený do potvrzení zápisu. Uložení změny pořadí, přidání i odebrání okamžitě aktualizuje frontu aktivního playlistu podle serverové odpovědi. Aktuální výskyt pokračuje na stejné pozici, další se vybere z nového pořadí. Odebrání aktuálního výskytu jen z playlistu dovolí dohrání mimo seznam. Ztráta oprávnění či dostupnosti zdroje má přednost. Neúspěšný zápis platnou frontu nemění. **N** Po odebrání pokračovat položkou na uvolněném místě v novém seznamu, za koncem zastavit. Při další úpravě během dohrávání držet stejnou mezeru. Změnu verze nebo časových hranic neaplikovat na rozběhnuté audio jako pouhé přeuspořádání. Na odchodu pauza i během přechodu a uložení výběru, fronty, id a času v paměti. Při návratu ověřit dostupnost a vyčkat Play.

`useky.php` a index zachovají vlastní editor, porovnání a přehrávač Úseků (`vz2-segments-{source,model,panel}.js`, `vz2-timeline.js`), sdílejí jen technické služby včetně křivky a ochrany.

### Poslech jako zobrazení Looperu

**Z · Etapa 10B.** Toto rozhodnutí nahrazuje návrh 10A. Ikona auta a staré odkazy listen=1 otevírají modální pohled na týž Looper. Jediný element, zdroj, kurzor, lístek i oprávnění vlastní Looper. Přepnutí ani otočení nenačítá zvuk a nemění Play/Pause. Vstup vypíná opakování a omezení úseku, hranice, výřez a rozpracovaná práce zůstávají. Po zavření zůstává opakování vypnuté. Vícestopé odkazy patří Mixéru. Playlisty, lokální přehrávače a Úseky zůstávají samostatné.

Při prázdném Looperu a na žádost nabídnout pět posledních aktivních zkoušek podle sort_order a id sestupně a další po pěti. Jednotlivé dostupné jednostopé originály otevírat přes chráněnou výměnu Looperu v pauze. Při chybě ponechat dosavadní práci. Bez fronty. Poslech nabízí ±10 s, Play/Pause, posun v celé nahrávce a sdílení od nuly nebo od aktuálního času. Explicitní čas má přednost. Sjednocení odkazů patří do etapy 11.

Nad průběhem je stejně široká a vysoká mapa zahrání. Kapitoly odpovídají začátkům skladeb se společnými barvami a čísly pokusů. Platí interval [A,B), při chybějícím B jen pro zobrazení do dalšího začátku či EOF. V mezeře zobrazit identifikaci zkoušky. Volba kapitoly pouze posouvá čas. Roluje seznam, při ručním procházení potlačit automatické sledování. Na výšku pod ovládáním, na šířku vedle, bez kapitol přehrávač uprostřed. Desktop má omezenou šířku a návrat do Looperu.

Looper lokálně pamatuje čas podle prostředí, účtu, nahrávky a verze souboru. Obnovuje platnou pozici v pauze. Při nedostupném úložišti zůstává přehrávač funkční. Volitelné systémové povely a metadata patří poslednímu platnému vlastníkovi Looperu. Nový vlastník nebo zánik zdroje zneplatní staré povely.

## 8. Sdílení až v etapě 11

**K** `vz2.js:148–268,434–439,1088–1102` používá query v=2, workspace, kind, collection_id, keep_collection, recording_id, view, time_ms a edit_timestamps. `vz2-car-mode.js` přidává listen=1. `vz2-segments.js:451–469,669–694` používá recording_id, segment_id (např. t42) a time_ms. `vz2-playlist-workspace.js` ve vstupu `playlisty.php` používá playlist_id. `php/inc/vz2_playlists.php:109–116,195–198` zachovává id uložené položky při přesunu. Pouhé pořadí nestačí. Starší časy přehrávače jsou v ms od počátku souboru.

**Z/N** Nový `vz2-share.js` / Vz2Share s encode, parse, resolve, apply, present. Zachovat původní cestu stránky i existující parametry a historické aliasy, rozšířit přes `share_v=1&target=…`. Bez share_v nadále původní interpretace včetně času 0 a Úseků, bez autoplay. Nové sdílení přidá jen relevantní údaje. Index zůstane indexem s příslušnou sekcí, samostatná stránka svou stránkou. Pro přehrávač použít view=audio, looper nebo mixer dle skutečného hostitele.

| target | Identifikace a význam |
|---|---|
| song, rehearsal | kind a collection_id |
| recording, play | recording_id, pro zahrání play_id, source=original/clip/recording, file_id a sha256 konkrétní verze |
| time, range, loop | Předchozí identita a time_ms nebo start_ms, end_ms na ose souboru. Range nastaví A a vyznačí A–B bez smyčky. Loop obnoví A–B a aktivaci, pozastaveně. |
| timestamp | recording_id a timestamp_id, dohledat aktuální značku |
| playlist, playlist_item | playlist_id a případně playlist_item_id, pro čas navíc item_time_ms relativně od začátku položky a identita zdroje. Nepoužít id konceptu. |
| cell | song_id a rehearsal_id, volitelně play_id, nezávislé na otočení os |
| segments | recording_id, segment_id, případně time_ms a verze |
| mixer | recording_id, time_ms na ose sady, otisk manifestu odvozený z id a verzí stop |

Například `index.php?v=2&share_v=1&target=cell&workspace=history&song_id=4&rehearsal_id=9` nebo `playlisty.php?share_v=1&target=playlist_item&playlist_id=8&playlist_item_id=51`.

Povolit jen známé cesty a kombinace, kladná id, nezáporné bezpečné celé ms a A < B. Odmítnout konfliktní duplicity a neznámou verzi bez vedlejšího účinku. Nepřenášet URL audia, token, koncept ani názvy. Po přihlášení obnovit ověřený relativní cíl stejného webu jednou, včetně query, bez otevřeného přesměrování. Po načtení dat ověřit vztahy, práva a verze, rozbalit sekci, řešit filtr a fokus, aplikovat jednou pro daný vstup historie. Obnova dat nesmí odkaz zopakovat. Žádné automatické přehrání ani při návratu historií.

Nedostupný zdroj automaticky nahradit jen pro jednoznačné zahrání s povolenou alternativou a prokazatelným převodem všech požadovaných časů. Změnu oznámit. Jinak nabídnout ruční otevření bez slibu přesné pozice. Chybějící či nepřístupný cíl vysvětlit bez úniku metadat. Sdílet jednotnou akcí s kopírováním a při podpoře navigator.share z gesta, po odmítnutí schránky umožnit ruční kopii. Zrušení systémové nabídky nic nemění.


### Schválená rozhodnutí etapy 11B

Výchozí základ odkazů tvoří aktuální origin a instalační cesta. Volitelný `VZ2_SHARE_BASE_URL` se použije pouze s výslovně shodným `VZ2_SHARE_TARGET_DATASET_KEY` a kompatibilní hodnotou `VZ2_SHARE_TARGET_VERSION=1`. Nové odkazy nesou otisk datasetu, který cílová instalace ověří. Konfigurace cizí instalace vyžaduje ověření obou nasazení. Přihlášení ukládá ověřený cíl k jednorázovému identifikátoru formuláře a zachová jeho query i při chybném hesle. Podporované historické trasy zůstávají čitelné.

Všechny podporované hostitele propojuje Vz2Share. Looper nabízí celou nahrávku, aktuální čas, označený rozsah, aktivní smyčku a vybranou značku. Poslech nabízí celou nahrávku od explicitní nuly a čas, oba v Looperu. Mixér nabízí celou sadu a čas. Malý přehrávač nabízí nahrávku nebo zahrání a jejich čas, Playlisty celý playlist, výskyt a relativní čas výskytu. Matice nabízí buňku a zahrání, Úseky celou nahrávku, skutečnou značku úseku a čas, Skladby a Zkoušky vlastní kolekci. Kanonický Poslech má `view=looper&listen=1`. Historický `view=audio&listen=1` zůstává podle 10B.

`manifest_sha256` je SHA-256 UTF-8 řádků `id:sha256:byte_size` oddělených LF bez koncového LF. Stopy se řadí podle pořadí a při shodě podle ID. Změna manifestu zneplatní odkaz na konkrétní sadu. Záměna originálu a klipu vyžaduje důkaz o stejné časové ose nebo ověřený převod všech časových údajů. Při chybějícím důkazu povolenou variantu otevře až výslovná volba uživatele s upozorněním. Kontextový filtr dočasně zpřístupní přesný cíl a uchová uživatelovy volby.

Live a Srovnávač zachovávají existující vstupy, nabídky, přímá média, fragmenty a exporty. Jejich výstupní odkazy na Mixér používají verzi 1. Lokální přenos stavu mezi kartami zůstává součástí přehrávačů, stejně jako jejich ochrana práce a oprávnění.

## Schválená etapa 9B · Úseky

Tato pravidla nahrazují předběžné návrhy [revize 9A](vz2.7-etapa-9a-revize-useku.md). Samostatný specializovaný adaptér v indexu i useky.php, bez globální lišty. Zachovat vrstvy, barvy, popisky, kompaktnost, zoom a více os. Výchozí společný čas, alternativně označené relativní měřítko. Wave vypnutý, jen dostupné peaky, omezený souběh, lokální obnova řádku, opakování chyby a uvolnění referencí.

První vstup bez odkazu je prázdný. Předvolby posledních 1/5/10 chronologických zkoušek v ploše i výběru nahrazují řádky celými originály bez klipů, bez Play. Společný seznam podle zkoušek, navigace přes značky, jediná osa fyzické nahrávky. Zachovat ruční i hromadný výběr, filtry, klipy, neoznačené i bez audia a vícestopy do Mixéru. Pozice, značka a výřez podle verze v paměti stránky, společný výřez při porovnání. Explicitní čas má přednost. Bez automatické smyčky či startu.

U1–U6 dle A41. Ověřit účet, verzi a oprávnění před převzetím, zákaz odpojí i Blob. Při běžné chybě zachovat původní práci. Při hrozbě ztráty konceptu vyčkat na zápis a použít ochranu etapy 4 včetně konfliktů. Skrytí a změna měřítka práci neruší. Doplnění konce nabídne pozdější kurzor stejného souboru i ruční čas. Aktivní řádek a čas mají být dostupné dotykem i klávesnicí, na tabletu lze výběr skrýt.
