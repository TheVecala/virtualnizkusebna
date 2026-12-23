# VZ2.7 · Fáze 26 · Poslech v autě a hodnocení

Navazující [fáze 26D](../bod26d/README.md) upravuje přístup k celým záznamům zkoušky.
[Fáze 26E](../bod26e/README.md) doplňuje ukládání zvukových souborů přímo z Poslechu a popisuje podmínky poslechu bez připojení.
[Fáze 26F](../bod26f/README.md) sjednocuje ikonu offline ukládání a upravuje hlavičku Rychlého poslechu.
[Fáze 26G](../bod26g/README.md) sjednocuje seznamy nahrávek ve Skladbách a Zkouškách se stránkou Nahrávky.

**Ke schválení jako jeden celek.** Větev `work` byla čistá, bez upstreamu, na `7fb717c`. Po načtení `origin/beta` následoval fast-forward na `c34a32a`. Dokončený [bod 25](../bod25/README.md) zahrnuje adaptivní akce, sdílení a navazující opravy Matice a řádku zdroje. Ověření proběhlo mimo produkční data. Commit obsahující tuto zprávu a celou implementaci vypíše z kořene repozitáře `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/bod26/README.md`.

## 26 · Jeden přehrávač Playlistů

Společný dialog `php/inc/vz2_car_view.php` používají index i samostatné Playlisty. V obou případech předává `Vz2PlaylistWorkspace` do `Vz2CarMode.openPlaylist` běžící instanci `Vz2PlaylistQueue`, playlist a funkci sdílení. Zavření zachová médium, přehrávání i volbu položky. Položku lze zvolit přímo ze seznamu. Samostatná tlačítka předchozí a další jsme vynechali i u playlistu kvůli místu na mobilu.

Volba Poslech u zdroje, výstřižku a úseku volá `openRecording`. Kalendář nabízí celé zkoušky. Dočasná fronta má jedinou položku a nepoužívá zápis do Playlistů. Načítá ji stejný přehrávač přes `Vz2Downloads`. Kapitoly počítá `Vz2TimestampModel.chapters` ze začátků skladeb, konců a čísel pokusů. U otevřeného zahrání končí zvýraznění na dalším začátku nebo na konci souboru. V překryvu se zvýrazní všechny aktivní kapitoly.

Záhlaví sleduje aktuální kapitolu. U propojeného výstřižku zobrazuje název souboru, skladbu a dostupný popisek. Bez výstřižku použije název skladby a mimo kapitoly údaje zdrojové nahrávky. U playlistu se název souboru a popisek zobrazují v záhlaví i v seznamu. Shodné údaje se neopakují.

Dialog ponechá původní prostředí otevřené, včetně správy nahrávky nebo rozepsaného editoru. Otevření Poslechu nevolá žádnou změnu zdroje, polohy ani smyčky Looperu. Teprve Play pozastaví jiné audio podle pravidel `Vz2Playback`. Zavření samostatnou frontu zastaví a uvolní. Pokud selže výměna zdroje v kalendáři, je vidět chyba nové fronty a lze znovu vybrat nahrávku. Původní samostatná fronta mezitím skončila.

Pozice v místním úložišti je oddělena podle prostředí a účtu. U souboru závisí na ID, verzi a hranicích, u playlistu se ověřuje i ID konkrétního výskytu. Přímý čas včetně nuly má přednost. Bez místního úložiště poslech funguje bez trvalé paměti. Původní `listen=1` s pohledem audio nebo looper a ověřené odkazy `share_v=1` vedou do Poslechu v pauze. Hodnota looper zůstává součástí formátu odkazu.

### Sdílení po úpravě záhlaví

Společná pravidla v `js/vz2-share-contract.json` používají prohlížeč i PHP při návratu po přihlášení. `Vz2Share.timeOptions` sestaví volby začátku a aktuálního času pro Looper, Mixér a Poslech. Řádky Nahrávek na obou stránkách používají vybraný zdroj ve `Vz2PlaysList`. Správa souboru sdílí danou fyzickou nahrávku, i když se ve stejném souboru právě přehrává jiné zahrání.

- Poslech přidává `listen=1`. Odkaz na kapitolu nese `timestamp_id` začátku skladby, otevře celou zkoušku a vyhledá aktuální polohu značky.
- Úsek a výstřižek nesou `play_id`, typ zdroje, ID nahrávky, ID souboru a jeho SHA-256. Po ověření dostane společná funkce `openPlay` stejné údaje jako při ručním otevření. Od absolutního `time_ms` se před předáním frontě odečte začátek úseku právě jednou.
- Playlist zachová stránku i režim, konkrétní výskyt určuje `playlist_item_id` a čas v položce `item_time_ms`. Běžný odkaz bez příznaku Poslechu zůstává v Playlistech.
- Staré odkazy bez identifikátoru zahrání nebo režimu neumožňují tyto údaje zpětně určit. Otevírají původní cíl podle údajů, které skutečně obsahují. Databáze se nemění.

Po sjednocení sdílení prošlo 35 kontrol integrační sady `share`, test shody validace PHP a JavaScriptu a prohlížečové testy `workspaces --listen`, `index_playlists` a `local_player`. Kontrolovaly také otevření v pauze, výběr originálu vedle existujícího výstřižku a opakované sdílení stejné položky po přeřazení.

## 26A · Zápis a vrácení

Schéma, oprávnění a autorství se nemění. Hodnocení je dosavadní `note` s přesným tělem 👍 nebo 👎. Poznámka s dalším textem zůstává poznámkou. Identitu určuje `recording_id`, `id`, `created_by`, `time_ms` a tělo. Odpověď po vytvoření navíc obsahuje `created_timestamp_id` pro jednoznačné vrácení i při shodě času, autora a typu.

Čas se zachytí při stisku. Platí `time_ms = start_ms + round(position * 1000)`. Úsek od 2 s hodnocený v 1 s tak uloží 3 s do originálu. Samostatný výstřižek používá vlastní ID a počátek 0. Zpětný přepočet při kliknutí na osu odečte počátek.

`Vz2TimestampStore` řadí zápisy po nahrávkách. Každý stisk dostane vlastní požadavek s aktuální revizí. Server při opakovaném doručení stejné revize druhý zápis odmítne. Po potvrzeném konfliktu 409 klient jednou obnoví sadu a zopakuje odmítnutou akci. Po výpadku spojení zápis automaticky neopakuje. Potvrzení, změna osy a nabídka vrácení na 4,5 s vycházejí z odpovědi serveru. Bez práva zápisu jsou palce zamčené. Offline audio neznamená možnost offline zápisu.

## 26B a 26C · Společná osa

`js/vz2-ratings.js` a `css/vz2-ratings.css` neotevírají audio ani neposílají požadavky. Rozhraní pracuje v milisekundách zdroje.

```js
const view = Vz2Ratings.mount(host, {
    mode: 'expandable', userId, expanded, onExpand,
    seek: ms => adapter.seek(ms),
    remove: row => Vz2TimestampStore.removeRating(recordingId, row)
});
view.update(entries.filter(Vz2Ratings.isRating), startMs, endMs, visible);
view.move(currentMs);
view.destroy();
```

Při změně dat předá volající nové pole. Každý řádek nese také jméno `author`, právo `can_delete` a revizi. `onExpand` přijímá boolean, `remove` je volitelné. `preference(name, fallback)` poskytuje `read()` a `write(value)`. Časová osa používá jeden canvas na řádek. Velikost hlídá ResizeObserver a polohu kurzoru mění CSS. Každá tečka má průměr 7 px a souřadnici podle skutečného času. Barvy v themes.css jsou `--color-rating-positive` (#85BDA8) a `--color-rating-negative` (#D5A176).

| Režim | Použití |
| --- | --- |
| expandable | Seznam Looperu. Bez hodnocení řádek chybí. Po rozbalení zůstává souhrn, následuje vlastní autor a ostatní podle jména. Kliknutí hledá nejbližší tečku, mezi tečkami nastaví čas. Pravé tlačítko a podržení 550 ms otevřou akci v řádku autora. Při shodném čase rozlišuje záznamy ID. |
| compact | Poslech v autě. Jedna osa s kurzorem bez správy. |
| integrated | Značky i úseky Looperu. Absolutně umístěná průhledná vrstva propouští gesta. Respektuje aktuální rozsah i při vypnutém Wave. Palce jsou výchozím nastavením zapnuté. |

Běžný seznam značek zkoušky už nevypisuje jednotlivé palce. Souhrn s ovládáním patří do Looperu. Běžné Playlisty, detail a Mixér novou osu nemají. Export zůstává úplný. Rozvržení panelů ani grafika smyček se nemění.

## Ověření

| Test | Výsledek |
| --- | --- |
| vz2_listening.browser.test.js | Prošlo. Odkaz, kapitoly, ±10 s, pauza, zvuk, návrat, paměť, izolace Looperu, opakování deseti stisků, chyba 503, vrácení, úsek, výstřižek, tečky, oprávnění, podržení, Escape, shodné časy, zoom a posun, obnova nastavení. Všechny čtyři kombinace Wave a Palce zachovaly 90 px. |
| vz2_workspaces.browser.test.js --listen | Prošlo. Obě podoby odkazu, přehrávání Looperu při otevření, dlouhý název, kapitoly, návrat do správy, skutečné akce pro úsek a výstřižek. |
| vz2_index_playlists.browser.test.js, vz2_playlist_workspace.test.js, vz2_playlist_live.test.js | Prošlo. Stejný hrající prvek při přepnutí, posun, role, pořadí a živé změny. |
| vz2_offline.browser.test.js, vz2_local_player.browser.test.js, vz2_looper_drawer.browser.test.js | Prošlo. Místní zdroje, překryvy a mezery, přerušení přístupu, A/B a zásuvka při pěti šířkách. |
| vz2_timestamp_model.test.js, vz2_timestamps.test.js | Prošlo. Shoda PHP a JS, intervaly a export. |
| vz2_integration.test.js v izolované kopii s PHP 8.4 a MariaDB 11.8 | Prošly sady share (32 kontrol), playlists (25), timestamp-intervals (22) a wave-boundaries (17). V obou hostitelích Playlistů ověřen zápis do originálu, odmítnutí smazání jiným účtem (403) a vrácení autorem. |

V Chromiu trvala změna z jednoho na 5 000 hodnocení jednoho autora včetně čekání na dva snímky přibližně 43 ms. Tisíc změn kurzoru zabralo přibližně 1,7 ms. Výška ani obsah canvasu se při pohybu nezměnily. Změna šířky přepočítala rozlišení. Jde o místní měření vykreslování. Stávající server vrací po zápisu celou sadu, takže objem přenosu roste s počtem značek.

**Omezení ověření.** Výchozí běh celé sady workspaces se po sedmi úspěšných blocích zastavil před scénářem Poslechu. Očekává starší titulek „Celá nahrávka · zkouška.wav“, zatímco už výchozí commit zobrazuje „Zdroj · zkouška.wav“. Scénář Poslechu proto lze spustit samostatně přepínačem `--listen`. Testy proběhly v Chromiu s testovacími WAV, syntetickými daty křivky a simulovanými rozměry. Fyzický telefon, ovládání z autorádia a Safari nebyly ověřeny.

## Vizuální kontrola

Snímky z Chromia v tmavém motivu vytvoří testy listening a index_playlists při `VZ2_SCREENSHOTS=1`. Pro původní ikony Looperu lze nastavit `TABLER_DIST` na adresář dist balíčku @tabler/icons-webfont 3.19.0. Nové ovladače používají přímo SVG Tabler stejné verze.

- Mobil na výšku [390 × 844](car-390.png) a [320 × 568](car-320.png). Ovládání končí u poloviny běžného displeje. Na malém telefonu zůstává méně položek. Seznam roluje samostatně.
- Mobil na šířku [844 × 390](car-844.png) a [568 × 320](car-568.png). Dva sloupce, Play 64 px. Na výšku a na velkých displejích má Play 72 px. Palce mají 100 × 52 px.
- Tablet [820 × 1180](car-820.png) a [1180 × 820](car-1180.png), [desktop 1440 × 900](car-1440.png) a [hrající playlist](playlist.png). Místo nové zvukové křivky v Poslechu slouží časová osa s olivovým průběhem a u zkoušky s pásy kapitol. Play zachovává předepsanou barvu zdroje audia.
- [Waveform Looperu](looper.png) a [rozbalená hodnocení](ratings.png). Tečky jsou uvnitř křivky. Souhrn a oba autoři mají společný začátek i konec osy. Při kontrole byla opravena skrytá ikona Play a mezery na nízkém displeji.
