# VZ2.7.2 · Etapa 2A · Mixér

## 2A.1 · Zadání a analýza

Výchozí větev vz2.7.2-1 byla čistá na fbf1d065417b55d1c599eefc53f81cc9303382e7. Nová větev vz2.7.2-2a vznikla z ověřené origin/beta (7bd782f) a převzala všechny čtyři navazující commity etapy 1 přímým posunem vpřed.

- M01 a M02 vyžadují oddělení výběru od práce se sadou. Původní select v index.php sdílel prostor s transportem. Vstupy z Matice a odkazů používají openMix a potvrzenou sadu oznamuje multitrack:selected. Během načítání se musí zachovat možnost zrušení a při neúspěšné výměně původní sada.
- Katalog obsahuje název, vlastníka, vazbu na skladbu nebo zkoušku a pole files s délkami v bajtech, identitou, verzí a adresou. Výběr nepotřebuje číst zvuk. Neznámá velikost se nesmí vydávat za nulu.
- M03 využije společné Vz2Downloads, kontrolu velikosti lokálních dat, frontu s procenty a klíč prostředí, ID a SHA-256. Při ztrátě spojení umí multitrack.js použít již autorizovaný katalog otevřené stránky. Odmítnutí oprávnění serverem se za výpadek nepovažuje. Studený start celé stránky bez serveru by vyžadoval samostatný návrh offline načítání aplikace a ověřování relace.
- M04 má zkrátit záhlaví, uspořádat transport, možnosti a stopy na telefonu i větších displejích. Engine, Looper, správa zařízení a databáze zůstanou beze změny.

## 2A.2 · Dva pracovní stavy

Výběr a pracovní plocha mají samostatné kontejnery. Ovládání se zpřístupní po potvrzení načtení. Tlačítko Výběr uzavře sadu po kontrole rozpracovaných značek a vrátí fokus na její řádek. Šipka opouští pracovní prostor s pozastavenou sadou.

## 2A.3 · Katalog a ukládání

Řádky ukazují název, zdroj, dostupné údaje o autorovi a délce, počet a součet velikostí. Stav Online, Částečně v zařízení nebo V zařízení vychází z kontrol souborů ve společném úložišti. Při chybě čtení se zobrazí nejistý stav. Tlačítko Podržet v zařízení zařadí jen chybějící stopy a během stahování ukazuje procenta aktuálního souboru a umožňuje zrušení. Po opuštění seznamu se odpojí sledování, fronta pracuje dál.

## 2A.4 · Načtená sada

Jednořádkové záhlaví identifikuje sadu. Transport, hlavní hlasitost a kompaktní Možnosti jsou nad časovou osou. Na úzkém displeji se hlasitost přesune na další řádek. U více stop se rovnou zobrazí kanály. Aktualizovány české kartičky nápovědy.

## 2A.5 · Ověření

- Poslední otevřená sada je po návratu první bez automatického načtení. Ostatní zachovávají pořadí katalogu.
- Chromium s testovacími nahrávkami, IndexedDB a Web Audio, vz2_listening.browser.test.js s přepínačem --mixer i v kombinaci s --touch. Ověřen výběr bez přenosu audia, metadata, otevření, transport, hlasitost, sólo, zavření, simulovaný postup a zrušení, selhání druhé stopy, doplnění pouze této stopy a místní přehrání po odpojení sítě v autorizované stránce.
- Rozměry 320×568, 390×844, 844×390, 768×1024, 1024×768 a 1440×900. Kontrola rozměrů v prohlížeči a vybraných snímků, bez fyzických telefonů.
- Prošly testy multitrack_browser_smoke, multitrack_contract, multitrack_sample_rate, vz2_offline, vz2_workspaces --stage-one, kontrola PHP a nápovědy (91 kartiček).
- Test vz2_downloads_panel.browser.test.js čeká na řádku 56 na výsledek exportu po změně oprávnění. Stejný timeout potvrzen v samostatné kopii fbf1d06. Tato kontrola zůstává neprůkazná, správa souborů nebyla měněna.
- Celá sada vz2_listening prošla včetně pořadí po obnovení, nastavení kanálů, Matice, ochrany rozpracovaných značek a oddělení účtů.
