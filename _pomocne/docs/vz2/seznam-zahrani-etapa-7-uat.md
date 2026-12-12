# Seznam zahrání – uživatelská akceptace

Pro každý krok zapište web, datum, roli, zařízení, prohlížeč, výsledek a případně odkaz na schválený příklad. První část lze provést při provozním ověřování podle [plánu](seznam-zahrani-etapa-7-nasazeni.md).

## Čtecí kontroly

- [ ] **Přihlášení a navigace.** Projděte hlavní nabídku jako host a jako člen. Otevřete odkaz na existující playlist a na přesnou pozici v Úsecích v novém prohlížeči a přihlaste se. Porovnejte cíl s původním odkazem.
- [ ] **Nahrávky.** Přepněte skladby a zkoušky, vyhledejte známý pokus, rozbalte jeho poznámky. Při existenci výstřižku ho poslechněte. U jiného zahrání poslechněte vymezený úsek originálu. Uložení filtrů ověřte obnovením stránky.
- [ ] **Playlisty.** Pusťte stávající playlist s celou nahrávkou, úsekem a výstřižkem. Sledujte hranice, přechod na další položku a zobrazení staré položky bez audia. Host může poslouchat dostupné zdroje.
- [ ] **Úseky.** Běžné otevření má prázdný editor. Vyberte zahrání s výstřižkem. Otevře se dostupný originál pozastavený na označeném začátku. Na témže zdroji vyberte další značku a zkontrolujte posun. Přímý odkaz má vybrat odpovídající značku.
- [ ] **Matice.** Porovnejte jednu známou buňku s původním indexem. Přepněte osy, prohlédněte více pokusů, poslechněte jednu položku a otevřete její detail. Zavřete dialog klávesou Escape a ověřte návrat do buňky. Vícestopá položka otevře správnou nahrávku v Mixéru.
- [ ] **Přechody.** Z Matice a Nahrávek otevřete originál v Úsecích, z Úseků editor a z vícestopé vazby Mixér. V nabídce otevřete Nejlepší zahrání, Soubory a Nápovědu.
- [ ] **Dosavadní index.** Zkontrolujte výběr zkoušky a skladby, Looper, Matici, Úseky, texty a akordy, mapu, diskuse, nápady, existující soubor a přílohu.
- [ ] **Mobil a rychlost.** Dotykem otevřete skupinu, detail a nabídku. Otočte zařízení a ověřte, že mřížka má vlastní posun. Na běžném a problematickém připojení zapište dobu otevření a prvního přehrání. Na iOS testujte v Safari.

## Změna pouze v zařízení

- [ ] U schválené malé nahrávky zvolte **Podržet v zařízení**. Tečka zezelená. V již načteném seznamu simulujte krátký výpadek, přehrajte místní kopii, obnovte připojení a ověřte návrat. Tato kontrola pracuje s kopií v prohlížeči.

## Zápis a destruktivní scénáře

- [ ] Pouze v izolované testovací instalaci založte vlastní cvičnou zkoušku a skladbu. V Úsecích vložte začátek, doplňte konec a přiřaďte skladbu. Zkontrolujte Nahrávky a Matici, přidejte stejné zahrání do nového playlistu a uložte.
- [ ] Připojte výstřižek, ověřte poslech a originál v Úsecích. Změňte hranice a zkontrolujte původní položku playlistu. Po reloadu a novém přihlášení ověřte stejnou historii.
- [ ] S fyzickými testovacími WAV odstraňte audio originálu a poté výstřižku. Záznam a existující položka playlistu mají zůstat. Nové přidání nedostupného zdroje má být odmítnuté. Nakonec úmyslně odstraňte testovací zahrání a ověřte, že zmizí z Matice a uložený řádek playlistu zůstane označený jako odstraněný.
- [ ] Na produkční instalaci jsou povolené jen schválené provozní zápisy do určené testovací položky. Scénáře odstraňování, nahrazování audia a souběhu patří vždy do izolované kopie.
