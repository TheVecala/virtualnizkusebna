# VZ2.7 · 10A – Revize mobilního Poslechu

**Historická revize.** Návrh samostatného přehrávače s playlisty nahradilo rozhodnutí 10B o [zobrazení Looperu](vz2.7-specifikace.md#poslech-jako-zobrazení-looperu).

**Podklad k rozhodnutí o 10B.** TheVecala/virtualnizkusebna, vzdálená větev `beta` ověřena přes fetch, čistý samostatný pracovní strom na `339311c1c591de9b7f3b12a13b00f3a68217721f` ([zpráva 9B](vz2.7-etapa-9b-zprava.md), implementace `9528eaf`). Starší rozpracovaný strom zůstal stranou. Závazné jsou [specifikace](vz2.7-specifikace.md#playlisty-úseky-a-poslech), [A42](vz2.7-akce-prehravacu.md) a [plán](vz2.7-plan.md). Níže uvedené varianty zachycují původní návrh. Předmětem je dialog s ikonou auta. Přepínač Poslech v panelu Nahrávky patří lokálnímu přehrávači.

## Současný stav a priority

**Vysoká** znamená ztrátu stavu nebo překážku hlavnímu účelu. **Střední** označuje vazbu či omezení ovládání. Zjištění vycházejí z kódu, samostatně uvádíme reprodukci v prohlížeči.

| Priorita | Zjištění a dopad | Místo |
|---|---|---|
| Vysoká · chyba | Šířka nad 767 px vyvolá zavření, pauzu a uvolnění zdroje. Při zúžení zůstává v URL listen=1, takže se může znovu načíst původní čas. Chybí paměť poslední skutečné pozice po zavření. | js/vz2-car-mode.js:8,49–69,112–129,323–347,389 |
| Vysoká · chybějící funkce | Výběr prochází složky skladeb a zkoušek a jejich nahrávky. Šipky posouvají o ±10 s. Kapitola nastaví začátek a spustí soubor, konec mění zvýraznění. Chybí výběr playlistu, výskyt položky, automatické pokračování i živá fronta etapy 8. | index.php:308–314, js/vz2-car-mode.js:186–215,235–295,379–382 |
| Střední · provázání | Jednostopé audio má vlastní element, ale ruční vstup čte stav Looperu. U stejné nahrávky může čas Looperu převážit nad časem odkazu. Kliknutí na kapitolu mění sdílený výběr a tím i zvýraznění v Looperu. Vícestopá větev přímo ovládá MultitrackApp. | js/vz2-car-mode.js:34–48,112–147,206,329, js/vz2-player.js:588–593, js/vz2.js:347–377 |
| Střední · chyba | Při sestavení seznamu se značka mimo délku zakáže, ale tick přepíše disabled všech kapitol podle připravenosti audia. | js/vz2-car-mode.js:201,232,411 |
| Střední · ergonomie | Jeden sloupec do 560 px, bezpečné okraje, fokus a hlavní tlačítka min. 62 px (56 na úzkém mobilu). Vstup má 36 px. Název souboru, složka, hodnocení a seznam kapitol soutěží o místo. Palce skutečně zapisují poznámku. | css/vz2-car-mode.css:13–35,72–81, js/vz2-car-mode.js:27–32,348–359 |
| Střední · omezení | Bez vlastní Media Session, metadat a obsluhy systémových povelů. Nativní play bez platného požadavku koordinátor zastaví. Samotné zobrazení systémových tlačítek proto nezaručuje pokračování. | js/vz2-playback.js:105–139 |

**Vstup a návrat.** Ikona v záhlaví, akce nahrávky a odkazy s listen=1 vedou do modálního dialogu. Výběr přes openCarRecording naviguje také v indexu. Zavírací tlačítko a Escape vracejí fokus, Escape nejprve skryje výběr. Ruční zavření odstraňuje parametry poslechu, popstate synchronizuje dialog. Zachovat i openShare, který využívá Looper a další části indexu (index.php:166, js/vz2-index-recordings.js:21,54, js/vz2.js:701,1398–1410, js/vz2-car-mode.js:366–420).

**Zvuk a oprávnění.** openSingle nejdřív uvolní starý zdroj. AbortController a pořadové číslo chrání před pozdním výsledkem. Vz2Downloads.source volí místní kopii nebo web, při chybě se zkouší jedno opakování. Play/Pauza používají Vz2Playback. Play navíc přímo volá Vz2TimestampPlayback.stop(). Čas drží single.seconds v paměti. Při ztrátě relace se přehrávání odpojí, při změně sledované nahrávky se Poslech zavře. Online a návrat z cache historie vyvolávají kontrolu katalogu (js/vz2.js:116–152,418–435,1322–1342). Návrat ze skryté karty nemusí vyvolat pageshow. pagehide pozastaví aktivní prostor. Samotné zhasnutí displeje nemá v Poslechu vlastní obsluhu.

### Co se podařilo ověřit

V izolovaném headless Chromiu 151 na Linuxu prošly čtyři sady spuštěné z kořene repozitáře.

```sh
for t in listening playback index_playlists offline; do
  node "_pomocne/tests/vz2_${t}.browser.test.js" || exit 1
done
```

Ověřují mimo jiné zachování prázdného i obsazeného Looperu po zavření, místní audio, opakování po chybě, výhradní přehrávání a živou frontu **v režimu Playlisty**. Používají testovací data. Nepokrývají systémová tlačítka telefonu.

**Reprodukce otočení.** V dočasné variantě scénáře vz2_listening.browser.test.js:86–91 se po Play místo zavření změnil viewport. Tichý 40s WAV, recording_id=11, time_ms=5000. Při 390 × 844 hrálo audio v čase 7,515 s. Při 844 × 390 byl dialog skrytý a getState() vrátil null. Po návratu na 390 × 844 byl stav připravený, pozastavený na 5,000 s. Reprodukována ztráta pozice při změně šířky. Fyzické otočení telefonu ani zamčení se nesimulovalo.

## Návrh pro 10B

**Před jízdou** uživatel připraví a uloží playlist v Playlisty nebo playlisty.php, případně podrží soubory v zařízení. V Poslechu vybere hotový seznam, zkontroluje dostupnost a stiskne Play. Prázdný stav nabídne výběr nebo návrat do Playlistů. Během jízdy se nepočítá s ovládáním telefonu řidičem. Při problému bezpečně zastavit přehrávání bez vyžadování reakce. Žádné úpravy playlistu, hodnocení, waveform ani nástroje Looperu.

| Na výšku | Na šířku |
|---|---|
| Nahoře název playlistu jako výběr, pořadí 3/12 a Zavřít. | Nízké společné záhlaví s výběrem a Zavřít. |
| Uprostřed název skladby na dva řádky, případně název nahrávky. Pod ním průběh a časy 01:24 / 04:10. | Vlevo titul, čas a průběh. Pod nimi jeden řádek „Následuje …“. |
| Dole Předchozí, velké Play/Pauza a Další. Pod nimi „Následuje …“ nebo „Poslední položka“. | Vpravo stejná trojice ve stejném pořadí. Při malé výšce skrýt nejdříve druhotný údaj o další položce. |

Cílit na Play 88–104 CSS px, sousední tlačítka alespoň 56 px, ostatní zásahy 48 px, mezery 8 px. Titul 24–32 px, časy alespoň 18 px. Textový kontrast alespoň 4,5:1, ovládací prvky 3:1 v obou tématech. Zachovat barvy zdroje a přidat text „V zařízení“ nebo „Web“. Viditelný fokus, přístupné názvy, změny skladby a chyby oznámit čtečce bez hlášení každé sekundy. Respektovat výřezy displeje. Změna velikosti mění pouze CSS, žádné znovunačtení média.

### Technické kroky v doporučeném pořadí

1. **Oddělit dialog a relaci.** V index.php a js/vz2-car-mode.js oddělit dostupnost vstupu od otevřeného stavu. Vlastní hostitel a instance Vz2PlaylistQueue podle js/vz2-playlist-workspace.js:17–19. Žádné převzetí elementu, času ani výběru jiného prostoru. Ponechat koordinaci frontě, bez druhé registrace nad stejným audiem. Zavření pozastaví i čekající pokračování, udrží playlist, revision, ID výskytu a relativní čas v paměti stránky. Při zániku instance destroy(), při odhlášení navíc vyčistit stav.
2. **Připojit připravené seznamy.** Vz2PlaylistStore.list/get/resolve, revalidate=true, Vz2Downloads.source. Při výběru jiného seznamu nejprve ověřit výsledek get, ignorovat starší odpověď, teprve poté replace. Nepřepisovat platnou frontu chybou. Číst state() pro skutečné časy od začátku položky, nikoli od začátku originálu. Volat play/pause, previous/next a seek. Ponechat přeskočení nedostupných položek s konečným počtem pokusů, dvojí signál konce zpracovat jednou. Na konci seznamu zastavit.
3. **Sdílet potvrzené změny.** Po úspěchu save/remove z obou cest (js/vz2-index-playlists.js:57–59 a js/vz2-playlist-workspace.js:292–319) oznámit výsledek také Poslechu. Pro stejný playlist použít update podle ID výskytu i u duplicit. Ponechat zvuk a čas, další podle nového pořadí. Odebranou položku nechat dohrát a pokračovat z uvolněného místa. Koncept, 409 a neúspěšný zápis frontu nemění. Ověřit i přechod během načítání (js/vz2-playlist-queue.js:72–119,120–196).
4. **Dostupnost má přednost.** Zapojit kontrolu při změně katalogu, online, návratu do popředí a před obnovením. Porovnat účet, oprávnění, soubor, hash, velikost a hranice. Při výslovném zákazu ihned zrušit čekající požadavky, odpojit i hrající Blob a uvolnit URL. Při síťové chybě využít pouze ověřenou kopii již známé položky podle js/vz2-playlist-store.js:26–46. Neslibovat start aplikace bez připojení. Při změně verze nepřenášet čas naslepo.
5. **Přidat volitelnou systémovou obsluhu.** Ověřit navigator.mediaSession a každou akci samostatně přes setActionHandler s ošetřením výjimky. play, pause, previoustrack a nexttrack směrovat na výše uvedenou frontu. Udržovat metadata, playbackState a při podpoře setPositionState s platnou relativní délkou a pozicí. Vlastníkem je aktivní adaptér, po pauze lze ponechat Play jen poslednímu stále otevřenému vlastníkovi. Při změně vlastníka, zavření nebo zákazu zrušit obsluhy a metadata. Staré callbacky kontrolují vlastníka i generaci. Žádný přímý audio.play() mimo koordinátor.
6. **Dokončit rozvržení, nápovědu a T10.** Zachovat staré odkazy a sdílení času, sjednocení odkazů ponechat etapě 11. Bez migrace nebo nové offline databáze.

**Limity zařízení.** [Media Session](https://developer.mozilla.org/en-US/docs/Web/API/MediaSession) poskytuje rozhraní, operační systém rozhoduje o zobrazení a doručení povelů. Android Chrome, iOS Safari, připojená sluchátka ani automobil nebyly fyzicky ověřeny. Při zamčení může audio pokračovat, stránka však může být uspána či ukončena. Časovač 25 ms a timeupdate ve frontě nezaručují přesný konec úseku na pozadí. Nový element při dalším titulu může narazit na omezení automatického spuštění. Prioritně ověřit přesah konce originálu, případně upřednostnit povolený výstřižek podle pravidel playlistu. Při odmítnutí startu ukázat pauzu a možnost ručního pokračování. Návrat do popředí sám nevydává Play.

## Co schválit před 10B

| Otázka | Doporučená varianta |
|---|---|
| Jak zachovat dosavadní vstupy? | Výchozí volba hotového playlistu, přímá jednotlivá nahrávka jako jednopoložkový poslech. Starý multitrack odkaz otevřít pozastavený v Mixéru. Potvrdit přesun kapitol a hodnocení mimo tento dialog. |
| Co se stane při vstupu z jiného přehrávače? | Otevření bez automatického startu a bez přerušení cizího zvuku. Až výslovný Play převezme přehrávání. Z Playlistů předvybrat uložený seznam, bez přenosu jeho pozice. |
| Jak dlouho držet stav? | Do konce stránky, bez trvalého ukládání. Po návratu pauza, explicitní odkaz má přednost. |
| Jak se chovají šipky a průběh? | Šipky vždy mění položku, v pauze zůstanou v pauze. Na kraji příslušnou šipku zakázat. Průběh pouze informativní, bez posunu ±10 s. Bez automatického opakování seznamu. |
| Co při smazání celého playlistu? | Zastavit a nabídnout jiný seznam. Odlišit od odebrání jediného výskytu, který může dohrát. |

## Doplnění [T10](vz2.7-testovaci-plan.md) pro 10B

Následující scénáře jsou návrh přejímky, nikoli výsledky současných testů.

| ID | Postup a očekávaný výsledek |
|---|---|
| T10a | Menu, přímý odkaz, prázdný seznam, host, Escape, Zpět, znovuotevření. Bez zápisu a autoplay. Zachován fokus, čas, značky, smyčka i koncept Looperu. |
| T10b | Otočit při Play, pauze i čekání na zdroj mezi 390 × 844 a 844 × 390, dále 320 × 568, 568 × 320 a 767/768 px. Tentýž element, pozice bez skoku, jediné ovládání. Obě témata, dlouhé názvy, zvětšený text, čtečka, kontrast a dotyk. |
| T10c | Originál s mezemi, klip, celý soubor, duplicity, prázdná i nedostupná fronta. Změnit pořadí, odebrat právě hrající, přidat ze Zkoušek, vyvolat konflikt. Správný další výskyt a právě jeden přechod. |
| T10d | Zpozdit resolve, IndexedDB a metadata, během auto-next zadat pauzu, další položku, zavřít nebo spustit Looper, Úseky či Mixér. Zaznamenat ID požadavků a zdrojů. Starší požadavek nesmí zahrát. |
| T10e | Přerušit síť, neúplná kopie, návrat, jiný hash, účet, 401/403 při hrajícím Blobu. Bez obcházení zákazu, uvolnění zdroje, žádný samovolný restart. |
| T10f | S API, bez API i s odmítnutou akcí. Po pauze, výměně vlastníka a zavření vyvolat starý systémový povel. Nesmí ovládat opuštěný prostor. Tlačítka v aplikaci fungují vždy. |
| T10g | Na fyzickém Androidu a samostatně iOS ověřit zamčení přes konec položky, pozadí, telefonát, Bluetooth, odpojení sluchátek a návrat. Zapsat zařízení, OS, prohlížeč, zdroj, přesah konce, dostupné povely a případné odmítnutí pokračování. Testovat v klidu mimo řízení. |

**Otevřené body VZ2.7.** Praktická kontrola schválené 9B na Betě je odložena a zůstává součástí přejímky. Z [9A](vz2.7-etapa-9a-revize-useku.md) zůstávají neúspěšné historické sady vz2_boot.browser.test.js, vz2_workspaces.browser.test.js a vz2_recordings.browser.js a nepravidelný interrupted auto-next. Jednorázový úspěch playback závod nevylučuje. Safari zůstává samostatným ověřením. Revize nemění aplikaci ani data a nezahajuje 10B.
