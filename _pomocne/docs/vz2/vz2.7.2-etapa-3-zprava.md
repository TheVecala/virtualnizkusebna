# VZ2.7.2 · Etapa 3

Výchozí větev vz2.7.2-2a byla čistá. Po načtení vzdálené větve se obě verze shodovaly na d93702e25bd070ed9a4febfa18847373c9bf61b8. Před každou podetapou byl zkontrolován HEAD.

## 3A · Mixér · 712c106

- M05 umožňuje přímo v seznamu podržet sadu, doplnit chybějící stopy a odebrat místní kopie. Při částečném uložení jsou dostupné obě akce. Potvrzení upozorňuje na sdílení kopií mezi sekcemi. Vz2Downloads.removeKey pracuje s místními klíči, stav aktualizuje společný pozorovatel. Na server se požadavek na smazání neposílá.
- M06 sleduje skutečnou šířku řádku a počet stop. Standardní šířka je 96 px s mezerami 6 px. V kompaktním režimu se tlačítka seřadí pod sebe, název se otočí vedle táhla a mezery se zmenší na 2 px. Osm stop potřebuje nejméně 334 px uvnitř řádku. Při menší šířce lze řádkem posouvat. Zvukový engine zůstal beze změny.

## 3B · Úseky · 73e5d69

- U01 využívá nativní pan-y a práh 6 px. Klepnutí zachovává obsluhu kliknutí. Vodorovný tah na ose ukazuje pozici a při uvolnění nastaví čas. Svislé gesto nepřebírá ukazatel. Posun přiblíženého pohledu zůstává na pravítku, myš a přiblížení dvěma prsty používají původní mechanismus.
- U02 doplňuje k množině zdrojů jednotlivá zahrání. Původní dávka po prvním výskytu stejné nahrávky další položky vynechávala. Párování využívá history_play_id, při jeho absenci čas začátku a dostupnou identitu skladby. Samotné přidání celého souboru neoznačí všechny jeho značky. Odebrání osy zruší její výběr. Olivové pozadí a tučné písmo jsou nezávislé na obrysu aktivního úseku a pozici při poslechu celé nahrávky.

## 3C · Navigace · 892fc49

- N01 přesouvá Nápady na místo sluchátek vedle hlavního menu. Šest pracovních ikon zůstává ve stejném pořadí.
- N02 řadí doplňková zobrazení, nápovědu, správu a odhlášení do oddělených skupin. Podmenu a kontroly oprávnění zůstávají zachovány.
- N03 využívá původní výběr zkoušky a zavření rychlého poslechu. Přepínač je v horní liště, ve výběru i v přehrávači Simple.

## 3D · Kontrola

- Při kontrole se projevil nedostatek prostoru pro kapitoly při šířce 320 px. Zkráceny mezery a na nízkých displejích přepínač sdílí řádek s ovládáním. Používá se stejný prvek z výběru i v přehrávači, samostatné Playlisty zůstaly beze změny. Doplněna česká nápověda.
- Testy v Chromiu používají syntetická data, IndexedDB a Web Audio. Ověření šířek pro 2, 8 a 12 stop využívá kopie vykreslených ovladačů, funkční přehrávání skutečné testovací audio. Kontrola zahrnuje šířky 320 až 1440 px, obě orientace a emulované dotyky. Fyzické telefony ani produkční data nebyly použity.
- Prošly vz2_listening (celá sada, --mixer i --mixer --touch), vz2_offline, vz2_timeline_gestures, vz2_workspaces --stage-one, vz2_segments.test.js a multitrack_contract. Kontroly zahrnuly úplnou i částečnou kopii, odstranění a návrat do stavu Online, přepínání Simple a Full včetně návratu z přehrávače, navigaci a podmenu, více zahrání na jedné ose, odebrání osy, klepnutí, vodorovný posun i změnu scrollTop bez změny času.
- PHP a JavaScript prošly kontrolou syntaxe, check_help.php ověřil 91 kartiček a 21 JSON souborů bez chyb a upozornění. git diff --check bez nálezu.
