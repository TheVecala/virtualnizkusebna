# VZ2.7 · 12D.4 · Kontext nahrávek

**Po kontrole N01 a navigace vlastník schválil pokračování krokem 12D.3.** Vlastník schválil přesun před 12D.3 a zobrazení celých záznamů nad skladbami vybrané zkoušky. [Plán 12D](vz2.7-etapa-12d-plan.md) · [Původní velikosti písma](vz2.7-etapa-12d-2.md)

## Úprava po kontrole · navigace telefonu na šířku

Výchozí větev work byla čistá a shodná s nově načtenou origin/beta na `be772dc`. Vlastník požádal o mírné zvětšení technických údajů, přesun čtyř přepínačů nad obsah a přesun šesti sekcí do horní nabídky nebo úzkého sloupce úplně vlevo.

- Čtyři přepínače se ve Skladbách i Zkouškách přemísťují do záhlaví pravé části. V Nahrávkách jsou na místě nadpisu, který zůstává dostupný pro čtečku. Poslech i Soubory a správa zůstávají.
- Při šířce od 720 CSS px má hlavní nabídka vlastní sloupec o šířce 54 px. Při malé výšce se dá posouvat samostatně. Na užších telefonech by ubírala místo názvům v seznamu. Šest sekcí je proto na začátku horní nabídky ☰. Název výběru se sdílením a nápovědou je nad seznamem vlevo.
- `js/vz2-layout.js` přesouvá stávající prvky, `css/vz2-workspaces.css` určuje jejich polohu. Rozložení na výšku, tabletu a desktopu se nemění. Dvě kartičky v `help/locales/cs.json` popisují nové umístění.
- `css/vz2-plays-list.css` mění pouze velikost `.vz2-plays-technical` ve sdíleném seznamu z 0,75 na 0,85 em. Na 568 px jde z 7,9 na 8,95 px, na 844 px z 8,78 na 9,95 px. Zbytek typografie zůstává ve velikostech po vrácení návrhu 12D.2.

### Aktuální náhledy

![Zkoušky na menším telefonu](12d-4/navigace/zkouska-568.png)

![Skladby s levým sloupcem](12d-4/navigace/skladba-844.png)

| Telefon | Skladby | Zkoušky | Další stav |
|---|---|---|---|
| 480 × 320 | [Skladby](12d-4/navigace/skladba-480.png) | [Zkoušky](12d-4/navigace/zkouska-480.png) | [Maximalizace](12d-4/navigace/max-480.png) |
| 568 × 320 | [Skladby](12d-4/navigace/skladba-568.png) | [Zkoušky](12d-4/navigace/zkouska-568.png) | [Otevřená nabídka](12d-4/navigace/menu-568.png) · [Text](12d-4/navigace/text-568.png) |
| 844 × 390 | [Skladby](12d-4/navigace/skladba-844.png) | [Zkoušky](12d-4/navigace/zkouska-844.png) | [Diskuse](12d-4/navigace/diskuse-844.png) |

V Chromiu prošly scénáře mobile-recordings, touch-layout, desktop-panels, mobile-looper, mobile-scroll a section-controls. Ověřeno šest sekcí, přepnutí všech čtyř panelů na obou šířkách, pět celých řádků na 568 × 320, rotace s přehráváním a návrat z Mixéru. Prošly také local_player, index_recordings, plays_list, index_readonly, kontrola kompatibility a 91 kartiček nápovědy. Snímky používají testovací data, ověření na skutečných zařízeních včetně iOS zůstává otevřené. Bez nasazení nebo zásahů do dat.

---

## Původní stav 12D.4 před přesunem navigace

### Skladby

Nahrávky jsou seskupené podle zkoušek. Samostatné nahrávky bez vazby na zkoušku zůstávají ve skupině Bez přiřazené zkoušky.

![Vybraná skladba na telefonu](12d-4/skladba-568.png)

[Na výšku](12d-4/skladba-390.png) · [Filtry](12d-4/skladba-filters.png) · [Tablet](12d-4/skladba-1024.png)

### Zkoušky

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
