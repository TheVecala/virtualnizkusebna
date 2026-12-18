# VZ2.7 · 12D.4 · Kontext nahrávek

**N01 čeká na vizuální kontrolu.** Vlastník schválil přesun před 12D.3 a zobrazení celých záznamů nad skladbami vybrané zkoušky. [Plán 12D](vz2.7-etapa-12d-plan.md) · [Původní velikosti písma](vz2.7-etapa-12d-2.md)

## Skladby

Nahrávky jsou seskupené podle zkoušek. Samostatné nahrávky bez vazby na zkoušku zůstávají ve skupině Bez přiřazené zkoušky.

![Vybraná skladba na telefonu](12d-4/skladba-568.png)

[Na výšku](12d-4/skladba-390.png) · [Filtry](12d-4/skladba-filters.png) · [Tablet](12d-4/skladba-1024.png)

## Zkoušky

Celé záznamy jsou nahoře, následují rozbalitelné skupiny skladeb. Filtr skladby skryje celé záznamy. Přímý odkaz umí zobrazit i odfiltrovaný záznam bez zrušení filtru. Při šířce 568 a výšce 320 px začínají celé nahrávky na 75 px místo 103 px. V testu je vidět pět celých řádků.

![Vybraná zkouška na telefonu](12d-4/zkouska-568.png)

[Na výšku se dvěma skladbami](12d-4/zkouska-390.png) · [Filtry](12d-4/zkouska-filters.png) · [Tablet](12d-4/zkouska-1024.png)

## Provedení

Výchozí čistá větev work obsahovala po načtení origin/beta navíc návrat velikostí písma. Větev vz27-12d4 vznikla z ověřeného cf3baa8 a přímým posunem převzala výchozí commit 45700e0dc75a376ab773773e8831948c3d29948c. Výsledný commit určí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-12d-4.md`.

- V `js/vz2-index-recordings.js` se podle typu výběru nastavuje pevné seskupení. Poslech a Soubory a správa zůstávají v obou sekcích.
- V `js/vz2-plays-list.js` je zobrazené seskupení oddělené od uloženého i při změně filtrů, rozbalování a otevření odkazu. Přepínač se ve vybrané skladbě a zkoušce nevkládá do stránky. Samostatné Nahrávky a výběr do playlistu mají dál oba směry.
- `js/vz2-plays-model.js` použije pro celé záznamy původní pořadí ze skupin zkoušek. Omezení na vybranou zkoušku, dostupnost a vyhledávání platí i pro ně. Beze změn API, fyzických souborů a přehrávačů.
- `css/vz2-workspaces.css` odstraňuje nadbytečný spodní prostor seznamu na telefonu na šířku. Upraveny tři texty nápovědy v `help/locales/cs.json`.

## Ověření

V izolovaném Chromiu prošly scénáře pracovních prostorů mobile-recordings, desktop-panels a touch-layout, dále index_recordings, plays_list, index_playlists, local_player, matrix_cell a segments. Kontroly pokryly pořadí a sbalování skupin, filtr a jeho uložení, přímý odkaz s časem 3 200 ms, pohledy výběru do playlistu, lokální přehrávání, návrat z editoru, mobilní filtry a seznam s více než 2 500 položkami. Test index_readonly ověřil odmítání zápisů v syntetické relaci. Kontrola kompatibility a 91 kartiček nápovědy prošly.

Snímky používají ukázková data v režimu pouze pro čtení. Prakticky ověřit na telefonu a tabletu obě orientace, filtrování, předání do Looperu a obě stránky Playlistů. Safari, iOS a otevřené funkční kontroly včetně F01, F03 a F08 zůstávají v [plánu pro 12E](vz2.7-testovaci-plan.md). Bez nasazení, migrací a zásahů do uživatelských dat. Hostovaná Beta a cílové PHP 8.1.32 a MariaDB 11.4.12 nebyly ověřeny.
