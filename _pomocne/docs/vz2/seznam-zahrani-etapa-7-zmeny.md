# Seznam zahrání – inventář změn etap 1–6

Porovnáno od `e2b4ee42cabed5bfcb13bdf8d6459de325d972ce` do `2a1747790fed4da2b56e30740e911d457607a651`. Inventář obsahuje 12 commitů a 90 změněných cest.
Změny etapy 7 uvádí [závěrečný report](seznam-zahrani-etapa-7.md#změněné-soubory-etapy-7).
Stav A označuje nový soubor a M změněný soubor. Seznam vychází z repozitáře. Pro porovnání s nasazenou Alfou je potřeba potvrdit její skutečnou revizi.

## Commity

- `51bf43c` Přidat technický audit seznamu zahrání
- `4c07884` Připravit návrh migrace zahrání pro krok 2A.1
- `930f6fa` Zavést trvalou identitu zahrání a chránit mazání audia
- `3b82449` Doplnit závěrečné ověření kroku 2A.2
- `7538f01` Přidat společný čtecí zdroj zahrání a resolver audia
- `54a6d64` Přidat společnou vizuální komponentu seznamu zahrání
- `ad19fa7` Ověřit seznam zahrání proti skutečnému API a izolované databázi
- `e3d4b9b` Zdokumentovat závěrečné ověření etapy 2D a postup nasazení
- `37f8db5` Přidat samostatnou stránku Nahrávky s přehrávačem
- `abd336b` Zapojit společný seznam zahrání do editoru Playlistů
- `6aed891` Zapojit společný seznam zahrání do samostatných Úseků
- `2a17477` Přidat samostatnou Matici se společným seznamem zahrání

## Soubory

| Stav | Cesta |
| --- | --- |
| M | `_pomocne/chyby-pro-dota.md` |
| M | `_pomocne/deploy/current/README.cs.md` |
| M | `_pomocne/docs/recording-segments.md` |
| M | `_pomocne/docs/vz2/playlists.md` |
| M | `_pomocne/docs/vz2/rehearsal-history.md` |
| A | `_pomocne/docs/vz2/seznam-zahrani-016-navrh.sql` |
| A | `_pomocne/docs/vz2/seznam-zahrani-audit.md` |
| A | `_pomocne/docs/vz2/seznam-zahrani-etapa-2.md` |
| A | `_pomocne/docs/vz2/seznam-zahrani-etapa-3.md` |
| A | `_pomocne/docs/vz2/seznam-zahrani-etapa-4.md` |
| A | `_pomocne/docs/vz2/seznam-zahrani-etapa-5.md` |
| A | `_pomocne/docs/vz2/seznam-zahrani-etapa-6.md` |
| A | `_pomocne/migrations/016_vz2_play_identity.sql` |
| A | `_pomocne/sql/seznam-zahrani-kontrola.sql` |
| M | `_pomocne/tests/legacy_retirement.test.js` |
| M | `_pomocne/tests/vz2_history.browser.js` |
| M | `_pomocne/tests/vz2_history.integration.js` |
| M | `_pomocne/tests/vz2_history_contract.test.js` |
| M | `_pomocne/tests/vz2_integration.test.js` |
| A | `_pomocne/tests/vz2_matrix_page.browser.js` |
| A | `_pomocne/tests/vz2_play_identity.integration.js` |
| A | `_pomocne/tests/vz2_play_identity_migration.integration.js` |
| A | `_pomocne/tests/vz2_playlist_picker.browser.js` |
| M | `_pomocne/tests/vz2_playlist_plays.browser.js` |
| M | `_pomocne/tests/vz2_playlists.browser.js` |
| A | `_pomocne/tests/vz2_plays.integration.js` |
| A | `_pomocne/tests/vz2_plays_api.browser.js` |
| A | `_pomocne/tests/vz2_plays_api_test.html` |
| A | `_pomocne/tests/vz2_plays_fixture.js` |
| A | `_pomocne/tests/vz2_plays_list.browser.test.js` |
| A | `_pomocne/tests/vz2_plays_preview.html` |
| A | `_pomocne/tests/vz2_plays_restore.integration.js` |
| A | `_pomocne/tests/vz2_recordings_page.browser.js` |
| M | `_pomocne/tests/vz2_segments.browser.test.js` |
| A | `_pomocne/tests/vz2_segments_picker.browser.js` |
| M | `_pomocne/tests/vz2_timestamp_intervals.integration.js` |
| M | `_pomocne/tests/vz2_timestamps.integration.js` |
| M | `_pomocne/tools/vz2_preflight.php` |
| M | `_pomocne/tools/vz2_release.js` |
| A | `css/vz2-matrix-page.css` |
| M | `css/vz2-playlists.css` |
| A | `css/vz2-plays-list.css` |
| A | `css/vz2-recordings-page.css` |
| M | `css/vz2-segments.css` |
| M | `help.php` |
| M | `help/locales/cs.json` |
| M | `index.php` |
| M | `js/vz2-downloads.js` |
| M | `js/vz2-history.js` |
| A | `js/vz2-matrix-page.js` |
| A | `js/vz2-play-preview.js` |
| M | `js/vz2-playlist-queue.js` |
| M | `js/vz2-playlists.js` |
| A | `js/vz2-plays-list.js` |
| A | `js/vz2-plays-model.js` |
| A | `js/vz2-recordings-page.js` |
| M | `js/vz2-segments-model.js` |
| M | `js/vz2-segments-panel.js` |
| A | `js/vz2-segments-source.js` |
| M | `js/vz2-segments.js` |
| A | `js/vz2-song-colors.js` |
| M | `js/vz2-timestamp-editor.js` |
| M | `js/vz2-timestamp-store.js` |
| A | `matice.php` |
| A | `nahravky.php` |
| M | `php/ajax/vz2_files.php` |
| M | `php/ajax/vz2_history.php` |
| A | `php/ajax/vz2_plays.php` |
| M | `php/auth.php` |
| M | `php/inc/vz2_best_takes.php` |
| M | `php/inc/vz2_catalog.php` |
| M | `php/inc/vz2_core.php` |
| M | `php/inc/vz2_history.php` |
| A | `php/inc/vz2_history_dialogs.php` |
| A | `php/inc/vz2_history_icons.php` |
| A | `php/inc/vz2_history_view.php` |
| M | `php/inc/vz2_overview.php` |
| M | `php/inc/vz2_page_links.php` |
| A | `php/inc/vz2_play_sources.php` |
| M | `php/inc/vz2_playlists.php` |
| A | `php/inc/vz2_plays.php` |
| M | `php/inc/vz2_segments_controls.php` |
| M | `php/inc/vz2_segments_view.php` |
| M | `php/inc/vz2_storage.php` |
| M | `php/inc/vz2_timestamp_intervals.php` |
| M | `php/inc/vz2_timestamp_model.php` |
| M | `php/inc/vz2_timestamps.php` |
| M | `php/loginbox4.php` |
| M | `playlisty.php` |
| M | `useky.php` |
