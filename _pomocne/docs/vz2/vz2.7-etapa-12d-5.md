# VZ2.7 · 12D.5 · Hlášení

**Po odeslání G06 na beta vlastník povolil pokračovat krokem 12D.6. Praktická kontrola zůstává otevřená.** [Plán etapy](vz2.7-etapa-12d-plan.md) · [Předběžně schválený krok 12D.3](vz2.7-etapa-12d-3.md)

Výchozí commit `dcf73c4306961a2af04c87404560856a60426c29` na lokální větvi `work` odpovídal po načtení vzdálené větve `origin/beta` (0/0). Pracovní strom byl čistý. Bez nasazení, migrace a zásahu do uživatelských dat. Omezení zápisu na Betě zůstává zachované.

## Co se změnilo

Dříve lokální přehrávač při selhání vypsal chybu v řádku a zároveň předal stejnou zprávu nadřazené stránce. Teď ji ukazuje jednou, v místě neaktivního posuvníku. Název nahrávky, tlačítko přehrávání i nabídka akcí zůstávají dostupné. Při odfiltrování řádku se stejný prvek přesune k záhlaví seznamu. Zavřená chyba se při změně filtru znovu neohlásí. Po novém pokusu může nová chyba vzniknout znovu.

- Společný modul `js/vz2-notices.js` rozlišuje informaci, potvrzení, upozornění a chybu. Stav patří konkrétnímu místu hlášení a kontextu. Opakování stejného textu a úrovně v tomtéž kontextu zachová stávající prvek. Vyprázdnění místa po nápravě stav zruší. Křížek pouze skryje hlášení.
- Styly v `css/themes.css` používají stávající barvy obou motivů. Absolutně umístěná vrstva nezabírá místo v rozvržení. Kliknutí prochází skrz volnou plochu i zkrácený text. Samostatně lze ovládat tlačítka a posouvat rozbalený detail.
- Nová chyba se dvakrát na 900 ms zvýrazní barvou `--color-danger-bg`, pak zůstane statická. Při omezení pohybu je statická od začátku. Potvrzení mizí po 4,5 s, při ovládání klávesnicí nebo čtení rozbaleného detailu čeká.
- Přetečení textu sleduje `ResizeObserver`. Tlačítko **…** rozbalí detail, **Esc** jej sbalí a další **Esc** při zaměření hlášení zprávu zavře. Text používá `role="status"`. Tlačítka mají vlastní přístupné názvy.
- Chyby smyčky, křivky, uložení a přehrávání v Looperu mají vlastní místa. Doplnění B nebo smazání hranic odstraní výzvu k zadání B. V Mixéru zůstávají údaje o jednotlivých stopách. Poslech přebírá dostupný důvod chyby přehrávače.
- Sdílená vrstva se používá také v seznamech, Matici, Playlistech, Úsecích, Přehledu, u časových značek, dokumentů, diskuse, mapy, správce stahování a vloženého audia. Konkrétní důvody výpadku, chybějící kopie, nedostupného zdroje, odepřeného přístupu a problémů serveru či úložiště zůstávají rozlišené.
- Připojení patří celému pracovnímu prostoru. Označení režimu pouze pro čtení, skutečného zdroje audia a průběhu úloh zůstávají součástí rozhraní. Validace polí, řešení konfliktů a pokyny k rozhodnutí zůstávají v příslušných formulářích a dialozích.

## Ověření

Izolovaná data, Chromium 151, Node 24.19 a PHP CLI 8.4.27. Žádné připojení k produkční databázi.

| Kontrola | Výsledek |
| --- | --- |
| `vz2_workspaces.browser.test.js --notices` | Prošlo. Ověřeno jediné hlášení, dvě zvýraznění, omezení pohybu, skrytí a opětovný výskyt po nápravě, zachování A, rozbalení dlouhého textu, klávesnice, Play/Pauza a automatické skrytí. Rozměry a polohy měřených prvků Looperu se nezměnily při 320 × 568, 844 × 390 a 1024 × 768. Test zahrnuje oba motivy. |
| Lokální přehrávač, seznamy a Matice | Prošlo. Chyba v řádku, přesun do záhlaví a zpět, zavření, stejná geometrie řádku, výpadek bez kopie (F09), HTTP 403, 404 a 503, odvolání práv, práce s lokální kopií a T0. První kontrola Matice odhalila kolizi křížku s nabídkou akcí. Po úpravě prošly vestavěná i samostatná Matice. |
| Pracovní prostory, dotyková navigace v Nahrávkách, Looper, smyčky, Poslech, Mixér, Úseky, vestavěné Playlisty | Prošly příslušné prohlížečové sady. |
| Offline, sdílené služby, fronta, opakování, zdroje audia, zásuvka Looperu, režim pouze pro čtení | Prošlo. První kontrola časování potvrzení odhalila problém s automatickým skrytím. Po úpravě opakovaně prošla. |
| Syntaxe upravených PHP souborů, kompatibilita JS, kontrakt historie, model mapy, kontrola nápovědy a rozdílů Git | Prošlo. 91 kartiček bez chyb a upozornění. |

## Zbývající kontroly

Na Betě vyzkoušet na skutečném telefonu a tabletu zejména krátký displej na šířku, změnu orientace s otevřeným detailem, klepnutí na malé ovladače a pokus o přehrání bez sítě s kopií a bez ní. Zkontrolovat přečtení jediné zprávy reálnou čtečkou. Posoudit výraznost červeného zvýraznění v obou motivech.

Emulace neověřila skutečný dotyk, Safari ani iOS. Samostatné stránky nebyly všechny prakticky vyzkoušeny se skutečným účtem a daty, zejména Srovnávač a hráčské zobrazení. Neběžel integrační test PHP 8.1.32 s MariaDB 11.4.12. Praktické hodnocení 12D.3 i dosud otevřené kontroly předchozích etap zůstávají v plánu. 12D.6 vyžaduje samostatný souhlas.

## Tmavé náhledy

Náhledy používají testovací data a režim pouze pro čtení. Chybu přístupu vyvolala simulovaná odpověď HTTP 403. Dlouhý text o úložišti je zkušební ukázka detailu.

![Chybějící hranice B na telefonu na šířku](12d-5/loop-844.png)

| Rozlišení | Chybí B | Dlouhý text | Rozbalený detail | Zamítnutý přístup |
| --- | --- | --- | --- | --- |
| 390 × 844 | [Smyčka](12d-5/loop-390.png) | [Zkráceně](12d-5/short-390.png) | [Detail](12d-5/detail-390.png) | [Nahrávka](12d-5/row-390.png) |
| 844 × 390 | [Smyčka](12d-5/loop-844.png) | [Zkráceně](12d-5/short-844.png) | [Detail](12d-5/detail-844.png) | [Nahrávka](12d-5/row-844.png) |
| 1024 × 768 | [Smyčka](12d-5/loop-1024.png) | [Zkráceně](12d-5/short-1024.png) | [Detail](12d-5/detail-1024.png) | [Nahrávka](12d-5/row-1024.png) |
| 1440 × 900 | [Smyčka](12d-5/loop-1440.png) | [Zkráceně](12d-5/short-1440.png) | [Detail](12d-5/detail-1440.png) | [Nahrávka](12d-5/row-1440.png) |
