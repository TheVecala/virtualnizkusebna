# VZ2.7 · Etapa 12D · Grafické sjednocení, ergonomie a vizuální identita

**Stav** – vlastník schválil [12D.1](vz2.7-etapa-12d-1.md) podle náhledu. Po kontrole [12D.2](vz2.7-etapa-12d-2.md) vlastník rozhodl vrátit původní velikosti písma a přesunout 12D.4 před 12D.3. Po kontrole [12D.4](vz2.7-etapa-12d-4.md) vlastník schválil pokračování. [Návrat a smyčky 12D.3](vz2.7-etapa-12d-3.md) vlastník předběžně schválil, praktické hodnocení doplní později. [Hlášení 12D.5](vz2.7-etapa-12d-5.md) jsou na větvi beta. Vlastník schválil pokračování. [Vizuální identita 12D.6](vz2.7-etapa-12d-6.md) je na větvi beta. Vlastník odložil vizuální kontrolu a povolil [12D.7](vz2.7-etapa-12d-7.md). [Výsledek celé etapy](vz2.7-etapa-12d-zprava.md) čeká na praktické ověření a souhlas.

**Preference vlastníka pro další kroky** – v nových náhledech ukazovat pouze tmavou variantu, testovat obě. Úzký sloupec šesti ikon vlevo na telefonu na šířku se osvědčil. Na menších telefonech ponechat rozbalovací nabídku. Stejný sloupec zvážit později i pro tablet, změnu nejprve schválit.

[Hlavní plán](vz2.7-plan.md) · [Specifikace](vz2.7-specifikace.md) · [Akce přehrávačů](vz2.7-akce-prehravacu.md) · [Testovací plán](vz2.7-testovaci-plan.md) · [12B](vz2.7-etapa-12b-zprava.md) · [12C](vz2.7-etapa-12c-zprava.md) · [Nápověda](../HELP.md)

## Vstupní kontrola

- Repozitář `TheVecala/virtualnizkusebna`, cíl `beta`. Lokální `work` bez upstreamu byla čistá na `7fb717c80b4ef9acca2cc8bd303c5d367f43267d`. Po `git fetch origin beta` byla o 193 commitů pozadu, bez vlastních commitů. Po `git merge --ff-only origin/beta` se HEAD a origin/beta shodují na **`fbc155ea7cc0ab1a22d56c8b4fb3a1912b56cfba`**. Před zápisem plánu byl strom čistý.
- Vlastník ověřil 12C na `17cd3f9a25c19b4f1f2d5f360985f529e2db413d`. Následující commit změnil jen zprávu 12C, hlavní plán a testovací plán. Výsledek přejímky zůstává 59 OK, 0 chyb, 10 neověřeno. Stav větve nedokládá nasazenou verzi.
- Alfa zůstává produkční. Beta sdílí data s Alfou a musí mít zakázaný zápis. V Gitu je v `config.vz2.php` prostředí `beta` a **`VZ2_WRITES_ENABLED=true`**. Podle [výjimek](../../vyjimky-nasazeni.md) má hostovaná Beta zachovat `false`. Hosting nebyl ověřován. Před praktickou kontrolou doložit verzi a režim pouze pro čtení. Nezkoušet zákaz pokusným zápisem do sdílených dat. Použít izolovaný test s vlastní konfigurací.
- Základem jsou pravidla [repozitáře](../../AGENTS.md), dokumenty `vz2.7-*.md` a aktuální kód. Historické návrhy upřesňují schválené zprávy. Nové zadání výslovně upravuje původní požadavek zachovat polohu navigace na dotykových zařízeních a zahrnuje dříve navrhované N01. Pravidla přehrávání a ochrany práce zůstávají závazná.

## Rozsah a předávání

Zachovat oddělené pracovní prostory, jediného vlastníka zvuku v dokumentu, místní přehrávače, samostatné stránky, oprávnění, původní odkazy i offline režim. Sdílet komponenty a styly. Zachovat PHP 8.1.32 a MariaDB 11.4.12, bez nových frameworků, migrací, nasazení a změn produkčních dat. Funkční výjimky jsou ovládání smyček, kontextové seskupení a hlášení. Koncepční změny vyžadují souhlas vlastníka.

Zachovat písmo, paletu, postavičky a kompaktní pracovní plochu. Osobitost vychází z dodaných kreseb, čistého členění a čitelného rytmu sekcí. Vynechat plakátové efekty, nové písmo a dekorativní rámečky panelů. U zdroje audia mírně ztlumit červenou a zelenou samostatně pro světlý a tmavý motiv.

**Pořadí 12D.1–12D.7 zůstává podle zadání.** Před každým krokem ověřit čistotu, větev, upstream, čerstvý stav vzdálené Bety i návaznost na přijatý commit. Zachovat místní rozpracované změny. V jednom kroku provést jen schválený rozsah, zkontrolovat dotčené kartičky a současně opravit nepřesnosti. Spustit příslušné automatizované a prohlížečové testy, uložit snímky a zapsat výsledky včetně selhání, omezení a odchylek. Vytvořit samostatný commit, předložit ho s důkazy a vyčkat na schválení následujícího kroku. Případnou změnu pořadí nejprve zdůvodnit a předložit.

## 12D.1 · Rozvržení a ergonomie zařízení · G03 a G04

### Požadované chování

| Režim | Navigace a ovládání | Obsah |
|---|---|---|
| Desktop | Dosavadní koncepce a umístění Looperu | 1–4 panely podle volby |
| Tablet na šířku | Vlevo přibližně čtvrtina šířky | 1 přes celou pravou část nebo 2 stejně široké |
| Tablet na výšku | Vlevo, šířku přizpůsobit popiskům a obsahu | 1 panel |
| Telefon na šířku | Vlevo přibližně třetina šířky, bez horní lišty přes celou aplikaci | 1 panel ve zbývající šířce a výšce |
| Telefon na výšku | Dosavadní výsuvný výběr a navigace | 1 panel |

Počty volitelných panelů platí pro Skladby a Zkoušky. Samostatné pracovní plochy jako Matice nebo Úseky zůstávají ucelené. Levá část v nových režimech obsahuje šest hlavních voleb, ovládání dané sekce, společnou volbu obsahu a dole sbalený Looper. Obsah i rozbalený Looper mohou zabrat celou plochu aplikace včetně levého sloupce. Návrat obnoví předchozí stav. Nativní Fullscreen API není potřeba.

### Co je třeba změnit

| Zjištění ve výchozím kódu | Dopad na návrh |
|---|---|
| `js/vz2-layout.js` odvozuje mobil do 767 px, tablet 768–1199 px a desktop od 1200 px. Sleduje jen překročení hranic. | Telefon 844 × 390 končí v tabletu, velký tablet 1366 × 1024 v desktopu. Otočení uvnitř pásma může minout přepočet. |
| `states.song` a `states.rehearsal` drží samostatné volby. Tablet vyžaduje dvě různé položky a do každého záhlaví generuje vlastní select. `apply()` ukončí maximalizaci panelu mimo aktuální výběr. | Povolit jednu i dvě položky. Zachovat staré uložené dvojice, při otočení dočasně zvýhodnit maximalizovaný či naposledy používaný panel. |
| `placeSidebar()` přesouvá navigaci mezi horní lištou, mobilní navigací a levým panelem. `#topbar` leží mimo `#app-shell`. Matice, Úseky a Přehled už mají místa pro přesun nástrojů. | Rozšířit stávající umisťování ovladačů, zachovat přístup k účtu, Poslechu a nabídce. Při maximalizaci zachovat potřebné nástroje uvnitř plochy. |
| Vložené Playlisty v `js/vz2-playlist-workspace.js` samy volí dialog podle šířky. `#playlists-workspace` není registrován mezi maximalizovatelnými panely. | Řídit vložený výběr stejným režimem jako index. Zapojit stávající záhlaví vložených Playlistů do maximalizace. Zachovat nezávislou stránku `playlisty.php`. |
| `js/vz2-player.js` odlišuje sbalení a maximalizaci, při maximalizaci zakazuje sbalení. Nové otevření, přenos a otevření značek mohou nastavit rozbalený stav. | V bočním rozvržení zajistit jedinou cestu mezi sbaleným a maximalizovaným Looperem. Prověřit všechny vstupy, včetně odkazů, návratu ke zdroji a editoru značek. |
| `js/vz2.js` při vstupu do Mixéru pozastaví aktivní zvuk a při odchodu volá `mix.pause()`. Změna pracovního prostoru ovlivňuje i frontu Playlistů, detail Matice a Úseky. | Otočení nebo změna velikosti smí vyvolat pouze úpravu rozvržení. Nevyvolat navigaci, změnu pracovního prostoru, odchod z Mixéru, přenos ani nový Play. |

### Doporučený postup v rámci jednoho kroku

1. **Zachytit výchozí stav.** Před zásahy pořídit párové snímky ve stejných scénářích s izolovanými daty. Zaznamenat viditelné panely, polohu ovladačů, přetečení, aktivní prvek, posun obsahu a stav přehrávání.
2. **Jedno rozhodnutí o režimu.** Rozšířit `Vz2Layout` o výpočet vstupu, orientace, levého sloupce a kapacity panelů. Výsledek zpřístupnit přes atributy na těle stránky i vloženým modulům. Zachovat kompatibilní chování samostatných stránek. Pro rozvržení použít rozměry okna v CSS px, orientaci a primární `pointer` a `hover`. `any-pointer: coarse` a `maxTouchPoints` pomohou přizpůsobit zásahové plochy. Dotykový notebook s přesným primárním ukazatelem a hoverem ponechat v ovládání myší. Nepřepínat rozvržení po každém doteku nebo pohybu myši. Bez závislosti na User-Agent.
3. **Pracovní prahy k ověření.** Na primárně dotykovém zařízení zkusit hranici kratší strany 600 CSS px. Telefon na šířku musí dostat levý sloupec i při šířce přes 767 px. Na tabletu na šířku nabídnout dva panely, pokud po odečtení sloupce a mezer vyjde přibližně 340 px na každý. Při nedostatku místa dočasně zobrazit jeden. Pro myš zachovat plnou desktopovou koncepci od 1200 px a kompaktní varianty v užších oknech, bez návratu výběrů do záhlaví. Rozměry jsou návrh pro testy. Rozdělené okno, zoom a hybrid nelze spolehlivě určit podle názvu zařízení.
4. **Rozdělit plochu.** V `index.php`, `css/vz2.css` a `css/vz2-workspaces.css` využít mřížku, stávající kontejnery a jeden živý `#player-shell`. Seskupit Skladby, Zkoušky, Playlisty, Matici, Úseky a Přehled do 3 × 2, při nedostatku šířky 2 × 3. Nápady ponechat v Dalších možnostech jako na desktopu a telefonu. Účet, Poslech a nabídku umístit do levé části. Při nízké výšce rolovat nabídku a kontext bez odsunutí sbaleného Looperu. Pravý panel má vlastní posun. Předejít překrytí popisků a nenechávat prázdné místo po původní liště. Připravit místo pro budoucí ikony bez prázdných výplní.
5. **Výběr a paměť.** Použít jednu skupinu tlačítek s přístupným stavem. Poslední panel nelze vypnout. V dvojici klepnutí na vybraný panel uvolní místo, další volba ho obsadí. Při volbě třetího doporučujeme nahradit déle nepoužitý panel. Na výšku ukázat naposledy aktivní obsah. Při návratu na šířku obnovit dvojici, při výslovné změně na výšku zahrnout novou volbu. Rozlišit uživatelovu volbu a dočasné omezení místa. Samotné otočení nesmí přepsat předvolby. Zachovat oddělení skladeb a zkoušek, názvy Zápis a Časové značky i chování `revealRecording()`.
6. **Maximalizace a návrat.** Rozšířit `setPanelFullscreen()` a `registerFullscreen()` o společný vstup a návrat s obnovou fokusu a posunu. V bočním režimu rozbalit Looper rovnou přes oba sloupce. Sbalení i Escape vrátí běžnou plochu, bez zavření editoru. Při otočení s otevřeným editorem zachovat jeho viditelnost. Po návratu do původní orientace obnovit její rozložení se zachováním výslovných změn uživatele. Rozlišit prázdný přehrávač s nápovědou, otevření nahrávky, editor bez audia a běžné sbalení. Mixér zachová samostatné záhlaví a dostupnou nabídku podle specifikace § 5. Poslech zůstává modální pohled na stejný Looper. Vzhled společného tlačítka Zpět patří do 12D.3.
7. **Otočení a malé výšky.** Sjednotit reakce na změny rozměrů a médií, provést nejvýše jeden přepočet za snímek a použít ho jen při změně výsledku. Využít sdílenou jednotku `--vz2-vh` z `css/browser-compat.css`, bezpečné okraje `env(safe-area-inset-*)` a pro dostupnou plochu dialogů `visualViewport`. Zohlednit `viewport-fit` a zálohu pro starší prohlížeče. Zmenšení viditelné plochy při psaní samo nemá vyvolat otočení. Při fokusu v editoru porovnat změnu šířky a dostupný signál orientace. Prověřit výpočty velikosti vlny, `vz2-timestamps.js`, `vz2-note-editor.js`, `vz2-options.js` a `vz2-segments.js`. Respektovat velikost vlastního panelu. Neměnit živé médium, znovu nesestavovat formulář ani nenačítat katalog kvůli rozměrům.

### Ověření a snímky pro schválení 12D.1

| Prostředí v CSS px | Porovnat před úpravou a po ní |
|---|---|
| Myš 1440 × 900, 1200 × 600, 1280 × 550, úzké okno | 1, 2, 3 a 4 panely, poslední nelze vypnout, horní a dolní poloha Looperu, nízký desktop, návrat z Mixéru |
| Dotyk 320 × 568 ↔ 568 × 320, 390 × 844 ↔ 844 × 390, 740 × 390 | Navigace na výšku, levý sloupec na šířku, dosah poslední položky a přehrávání, bezpečné okraje, dlouhé názvy, žádná skrytá akce |
| Dotyk 768 × 1024 ↔ 1024 × 768, 820 × 1180 ↔ 1180 × 820, 1024 × 1366 ↔ 1366 × 1024 | Levý panel v obou směrech, jeden nebo dva stejné panely na šířku, změna volby, obnova dvojice, maximalizace přes oba sloupce |
| Hybrid, změna okna a vstupu | Stejné rozměry s myší a dotykem, hranice 599/600, 767/768 a 1199/1200 px, připojení myši, zvětšení, klávesnice a změny lišt |

- V obou motivech zachytit běžný stav, dlouhý obsah, maximalizaci a návrat, sbalený i otevřený Looper s A/B, editor a Mixér. Zahrnout všechny sekce včetně nabídky Nápadů. Ověřit viditelnost režimu pouze pro čtení, přístup klávesnicí, čtečku, Escape, Tab, fokus a ovladatelnost palcem. Snímky bez osobních údajů uložit pod `_pomocne/` a uvést rozměr, motiv, prohlížeč, způsob vstupu a verzi.
- Otočit při hře, pauze a načítání. Porovnat referenci na audio, oprávnění k přehrávání, počet načtení, události pauzy, průběh času včetně návratu na A, zoom, výběr, hlasitost, stav A/B, obsah a kurzor rozepsaného editoru. Opakovat s lokálním hráčem, Playlisty, Úseky, Maticí, Mixérem a Poslechem. Výslovný odchod z Mixéru pozastaví mix, návrat nic nespouští. Zachovat A07, A08, A23–25, A36, A41 a A42. Zopakovat 100 přepnutí s kontrolou posluchačů a požadavků.
- Aktualizovat očekávání původního rozložení v `_pomocne/tests/vz2_layout.browser.js` a `vz2_workspaces.browser.test.js`, včetně režimů `--mobile-scroll` a `--mobile-looper`. Tyto testy dnes očekávají šířková pásma, horní navigaci tabletu nebo otevírání Looperu odspodu. Zachovat pokrytí chování mimo změněný návrh. Rozlišit emulaci dotyku od pouhého zúžení okna.
- Doplnit a spustit dotčené sady `boot`, `looper_drawer`, `listening`, `playback`, `index_recordings`, `index_playlists`, `segments`, `matrix_cell`, `note_editor`, `annotation_editor`, `index_readonly` a integrace rozvržení a sdílení. Ověřit stejné funkce samostatně na Nahrávkách, Matici, Playlistech, Úsecích a Přehledu. Zahrnout kontrolu kompatibility, syntaxe, kartiček a `git diff --check`. Testy vyžadující zápis spouštět pouze nad izolovanými daty. Provozní konfiguraci nenačítat.
- Vstupní inventář našel Node, Playwright a Chromium. Příkazy `php` a `mariadb` nyní nejsou v PATH. Pro související testy během realizace připravit izolované prostředí a vykázat skutečné verze. Emulace nenahrazuje praktickou kontrolu telefonu a tabletu vlastníkem. Safari a iOS zůstávají samostatným ověřením. V přípravě neproběhly běhy aplikace ani testů.

## 12D.2 · Typografie a čitelnost · G01

V `css/vz2.css` má kompaktní rozhraní základ 13 px system-ui. Vnořené `#index-plays` má 0,9 rem a technické údaje v `css/vz2-plays-list.css` až 0,75 em. Velikosti se mohou násobit. Zavést společné proměnné pro nadpisy panelů, hlavní údaje a metadata. K vizuální kontrole navrhujeme 16, 14 a 13 px při výchozím měřítku s možností zvětšení. Zachovat stávající rodiny písem včetně zarovnání akordů. Odlišit hierarchii také váhou a kontrastem. Dotykový cíl dimenzovat zvlášť. Ověřit dlouhé názvy, časy, technické údaje a různé šířky v indexu i samostatných seznamech, v obou motivech a se zvětšením.

## 12D.3 · Návrat a smyčky · G02 a G05

- Společné návratové tlačítko s ikonou Tabler a přístupným názvem umístit vlevo nahoře do stávajícího záhlaví Mixéru, maximalizovaného panelu a Looperu. Zachovat účel jednotlivých akcí, návrat fokusu, dosavadní pravidla přechodů a pauzu při odchodu z Mixéru. Bez další lišty.
- `#looper-loop` je v záhlaví, A, B a × u vlny. Sjednotit u průběhu do bloku **− A +  − B +  [Smyčka]  [×]**. Jemná tlačítka mají mít malé symboly a dostatečnou plochu pro dotyk. Rozlišit nastavené hranice a aktivní opakování i bez barvy. Zachovat použití bez načtené vlny, stávající opakování celého souboru bez hranic, B bez A od nuly, vypnutí, vymazání, značky a sdílení.
- Dnešní `editBoundary()` zruší opakování. Pro korekci upravit společně rozsah Looperu, značky vlny a aktivní interval v `js/vz2-timestamp-playback.js` bez nového vlastnictví zvuku a bez zápisu do uložené značky. Krok z jedné konfigurační hodnoty, výchozí 50 ms. Vlevo odečíst, vpravo přičíst. Opakování při podržení ukončit i při zrušení dotyku, ztrátě fokusu nebo skrytí. Bez posledního dvojitého posunu.
- Ověřit myš, klávesnici, dotyk, běžící smyčku, pauzu, neúplný rozsah, nulu, konec, neznámou délku, neplatný interval, opakování při podržení, zoom a znovuotevření sdílených odkazů. Nekorigovat nenastavenou hranici. Dodržet dosavadní validaci a při úplném rozsahu 0 ≤ A < B ≤ délka. Zkontrolovat F02, A12–13 a A45. Další nástroje přesného střihu jsou mimo rozsah.

## 12D.4 · Kontext nahrávek · N01

| Kontext | Seskupení | Přepínač |
|---|---|---|
| Vybraná skladba | Podle zkoušek | Skrýt |
| Vybraná zkouška | Podle skladeb | Skrýt |
| Samostatné Nahrávky | Oba směry | Zachovat |
| Výběr do playlistu | Oba směry | Zachovat |

`js/vz2-index-recordings.js` před 12D.4 nastavoval `initialView` podle typu kolekce a `Vz2PlaysList` dával přednost uložené hodnotě. Pouhé skrytí přepínače nestačí. Využít jediný model `Vz2PlaysModel` a seznam `Vz2PlaysList`. Oddělit vynucený pohled od uloženého i při uložení filtru. Zachovat pořadí, vyhledávání, filtry, rozbalení, dostupnost, nepřiřazené položky, vícestopy, správu, lokální přehrávání, přenos do Looperu a sdílení.

**Rozhodnutí vlastníka před 12D.4.** Ve vybrané zkoušce zobrazit celé záznamy nahoře před skupinami skladeb. Aktivní filtr skladeb je skryje. Ponechat Poslech i Soubory a správu. Výjimku nerozšiřovat na jiné seznamy. Ověřit i přímý odkaz na celou zkoušku přes uložený filtr, F01, F03, F08 a obě stránky Playlistů.

## 12D.5 · Hlášení · G06

`js/vz2-local-player.js` ukládá chybu do stavu hráče, vykresluje ji lokálně a zároveň volá `onError`, který v indexu vede do globální zprávy. Inventarizovat i Looper, Mixér, seznamy, Matici, Playlisty, Úseky, Poslech a samostatné stránky. Zavést jednu sdílenou komponentu s jediným místem pro každou událost. Při skrytí řádku využít jeho dostupný souhrn. Stav připojení a zákaz zápisu patří aplikaci. Dialogy ponechat pro rozhodování.

Překryv uvnitř příslušného panelu nesmí měnit rozměry, odsouvat prvky nebo blokovat transport. Delší text zpřístupnit rozbalitelným detailem. Novou chybu dvakrát pomalu červeně zvýraznit a poté ponechat statickou. Respektovat omezení pohybu, deduplikovat podle příčiny a kontextu, zajistit jediné oznámení čtečce, dostupný křížek a klávesnici. Potvrzení krátce zobrazit. Problém ponechat do zavření nebo změny stavu. Zavření zprávy nemění skutečný stav. Ověřit rozměry před a po, opakování, opětovný výskyt po nápravě a rozlišení výpadku, chybějící kopie, nedostupného souboru, práv, úložiště a serverové chyby včetně F09 a T0.

## 12D.6 · VZ Punk a Tabelatura

Archiv `vz-punk.zip` má SHA-256 `52b2c0901d486d6f697fe12cb4e40812ddd77e96ac11b486671157db17961a30`. Kontrola dekódování potvrdila 17 souborů s průhlednými i plně krycími pixely. Třináct identifikačních PNG má 256 × 256 px. `logo.png` a `app-512.png` jsou bajtově shodné 512 × 512 px, `app-192.png` má 192 × 192 px, načtená ikona `favicon.ico` má 48 × 48 px. Soubory byly přidány v [12D.6](vz2.7-etapa-12d-6.md).

| Soubory | Použití ve stejném pořadí |
|---|---|
| `skladby.png`, `zkousky.png`, `nahravky.png` | Skladby, Zkoušky, Nahrávky |
| `looper.png`, `mixer.png`, `matice.png`, `useky.png` | Looper, Mixér, Matice, Úseky |
| `poslech.png`, `playlisty.png`, `text-akordy.png` | Poslech, Playlisty, Text a akordy |
| `tabelatura.png`, `diskuse.png`, `napady.png` | Tabelatura, Diskuse, Nápady |

- Uložit dodané originály pod `meat/vz-punk/`, zachovat kresbu, průhlednost i ruční rámečky. Bez regenerování, vektorizace, přepínače sad nebo nové správy ikon. Tabler zůstává u funkčních akcí. Pro Přehled chybí samostatný soubor, proto doporučujeme zachovat nynější Tabler. Postavičky zůstávají součástí aplikace.
- Ověřit 32 px na desktopu a 40–48 px na dotyku. Světlá kresba vyžaduje kontrolu na světlém podkladu. Pro identifikační symboly vyzkoušet zobrazení přes původní průhlednost PNG jako CSS masku v dosavadní barvě sekce, s původním obrázkem jako zálohou na kontrastní ploše. Logo ponechat v původní podobě na vhodném podkladu ze stávající palety. Ověřit obě témata, aktivní i neaktivní stavy, čitelnost skutečné kresby, text v HTML a přístupné názvy bez dvojího čtení.
- Garáž s nástroji umístit ve velké velikosti do `php/loginbox4.php` a menší do aplikace. Do loga nepřidávat DK. Zachovat přesměrování po přihlášení. Prověřit kořenovou faviconu a explicitní odkazy na ikony v hlavičkách. V repozitáři nebyl nalezen webový manifest. Doplnit nezbytné odkazy pro ikony domovské obrazovky a jednoduchý manifest s oběma rozměry, funkční i v podadresáři. Bez změny offline režimu. Vyzkoušet kartu prohlížeče, světlé pozadí a skutečnou domovskou obrazovku.
- Přejmenovat Mapu skladby na **Tabelaturu** ve všech pádech v navigaci, záhlaví, tlačítkách, hlášeních, přístupných názvech, průvodcích a nápovědě. Prověřit `index.php`, `js/vz2-layout.js`, editor, Live, správu souborů, uživatelské výstupy PHP, `help.php` a `help/locales/cs.json`. Ve zkoušce zachovat Časové značky. Neměnit technické klíče, názvy souborů, databázi, API, ID kartiček ani odkazy. Ověřit staré sdílení a validaci nápovědy.

## 12D.7 · Závěrečné sjednocení

Sjednotit tlačítka, funkční ikony, odsazení, okraje, zaoblení, záhlaví, formuláře, dialogy, fokus a aktivní, neaktivní i nedostupné stavy společnými proměnnými. Odstranit nadbytečné rámečky, mezery a duplicity. Poslechu ponechat jednoduchost a velké ovladače. V obou motivech porovnat index se samostatnými stránkami a výsledky s výchozími snímky.

Požadavek na barvy zdrojů byl proveden již v [12D.6](vz2.7-etapa-12d-6.md). Původní stav a zadání jsou uvedeny níže.

V `css/themes.css` mají oba motivy vlastní `--color-source-offline`, `--color-source-web` a odpovídající pozadí. Tečky používají pevné barvy `#12ce4c` a `#ee3b50` napříč motivy. Převést i tyto odstíny na proměnné motivu a mírně snížit sytost s kontrolou kontrastu. Neměnit význam barev, jiné chybové stavy ani pravidla `Vz2Downloads`. Zelená značí kopii v zařízení, červená web a dutá červená částečnou sadu. Play/Pauza před načtením ukazuje dostupnost a po načtení skutečný zdroj včetně mixu s webovou stopou. Ověřit přístupné popisy, plnou, částečnou a chybějící kopii i změnu zdroje při přehrávání.

## Předání a hranice dalších etap

Po implementaci vytvořit `_pomocne/docs/vz2/vz2.7-etapa-12d-zprava.md`. Zahrnout výchozí a výsledný commit, dílčí commity, vyhodnocení 12D.1–12D.7 a G01–G06 i N01, změny společných komponent, technický popis rozvržení, seznam CSS proměnných a grafických souborů, výsledky testů, snímky, známé nedostatky, neověřené oblasti, odchylky, praktické kontroly na Betě a podklady pro 12E. Uzavření vyžaduje praktickou vizuální kontrolu vlastníkem a výslovný souhlas.

Do [evidence pro 12E](vz2.7-testovaci-plan.md#otevřené-kontroly-pro-12e) nadále patří šest kontrol F04, dvě F06, nevysvětlená pauza T03, spolupráce Playlistů a Úseků, odložené zápisové scénáře včetně konfliktů a ztracené odpovědi a všechny ostatní otevřené funkční kontroly. Zachovat původní výsledky a limity. Trvalé přihlášení je samostatné zadání, jeho možné zařazení před 12E závisí na zvláštním schválení. Nezahajovat 12E ani nasazení na Alfu bez výslovného souhlasu.
