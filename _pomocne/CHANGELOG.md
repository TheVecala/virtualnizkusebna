# Log vydání Zkušebny

U každého vydání evidujeme změny pro uživatele, změny databáze a skutečné datum a revizi nasazení pro alfu a betu.

## Připraveno k nasazení — porovnávač nahrávek

- Ladění playlistu se jmenuje Porovnávač nahrávek. Zachovává osobní a společný
  výběr zahrání; ovládání pořadí skladeb bylo odstraněno. Přehled se řadí podle katalogu.
- Veřejný návod a navigace odpovídají novému názvu a rozsahu.
- Souhrn playlistu a stav přehrávání jsou v rozbalovací liště nad seznamem.
- Bez nové databázové migrace; zatím nenasazeno.

## Připraveno k nasazení — úseky v playlistech

- Playlisty přijímají zahrání z matice se stabilním ID. Přednost má připojený
  jednostopý výstřižek; jinak se přehrává původní úsek.
- Posuvník a čas úseku začínají nulou a končí délkou úseku. U souboru je
  označení varianty. Smazané položky zůstávají šedé a poslech je přeskočí.
- Vyžaduje migraci `015_vz2_playlist_plays.sql` po 014. Zatím nenasazeno.

## Připraveno k nasazení — společné playlisty

- Samostatná stránka `playlisty.php` s výběrem a editorem playlistů, spodním
  přehrávačem a rozbalovací frontou. Jednostopé nahrávky hrají za sebou.
- Sdílené databázové ukládání a samostatné API/klient pro další části zkušebny;
  revize chrání souběžné úpravy. Host může poslouchat, oprávnění členové upravují.
- Sdílení odkazem po přihlášení. Editace nezasahuje do rozehrané fronty.
- Vyžaduje novou migraci `014_vz2_playlists.sql` před nasazením aplikace.
  [Použití, API a ověření](docs/vz2/playlists.md). Zatím nenasazeno.

## 25. 11. 2026 — Mapa skladby, Hraní a přehrávač

Vydání `c2e8557` bylo nasazeno nejdřív na betu a po ověření na alfu. Funkčnost obou prostředí potvrdil správce.

### Změny

- **Mapa skladby** má nový editor taktů, výpis detailů bez duplicit a samostatné nastavení velikosti a rozestupu ikon. Na řádku zůstává osm taktů.
- **Zápis poslechem** má osm tlačítek pro Hi-hat a Ride. Intro, sloku a refrén lze založit jedním klepnutím spolu s prvním taktem.
- **Hraní** přidává samostatné zobrazení skladeb a zkoušek, včetně mapy a detailů taktů.
- **Přehrávač** upravuje rychlé spouštění nahrávek, mobilní ovládání a rozložení Looperu.

### Databáze

Na společné databázi se převedlo 18 aktuálních a historických revizí z V1 na V2. Kontrola po převodu potvrdila 25 revizí V2 v 6 mapách. Převod zasáhl jen JSON map ve stávajícím sloupci. Historické značky F1–F4 se zachovaly a nedoložené metrum zůstalo neurčené. [Postup přechodu a návratu](docs/vz2/song-map-cutover.md)

### Nasazené revize

| Prostředí | Před vydáním | Po vydání |
| --- | --- | --- |
| Beta | `9edb1373` | `c2e8557` |
| Alfa | `24f1ea1` | `c2e8557` |
