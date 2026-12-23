# VZ2.7 · Fáze 26D · Celé záznamy zkoušky

**Ke schválení.** Výchozí větev `work` měla čistý pracovní strom. Po načtení vzdálené větve odpovídaly HEAD i `origin/beta` referenci `4ba46e99`. Výsledný commit této fáze vrátí v kořeni repozitáře `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/bod26d/README.md`.

## Ovládání

Kliknutí na řádek **Záznam** otevře dosavadní správu. U dostupného jednostopého záznamu zkoušky jsou na začátku pracovní části dvě rovnocenná tlačítka. Vlevo **Otevřít v přehrávači** předá celý soubor do Poslechu v autě. Po zavření zůstane otevřená správa. Vpravo **Otevřít v editoru** otevře soubor přes běžnou navigaci a maximalizuje Looper po ověření vybrané nahrávky. Obě akce fungují nezávisle na označených skladbách.

Podmínka aktivního záznamu s dostupným souborem zůstala zachována. V seznamu se změnil pouze text před názvem souboru. Další akce, pravidla oprávnění, vícestopé sady, masterované verze, databáze a přehrávací logika zůstaly beze změny.

## Ověření

Testy proběhly v Chromiu s izolovanými odpověďmi API a testovacím zvukem WAV. Snímky pocházejí z prohlížeče v uvedených rozměrech. Testy nezapisovaly do produkční databáze.

- `vz2_playback_variant.browser.test.js --whole-recording` prošel pro jeden i dva záznamy bez úseků, výběr obou souborů, přehrání, návrat do správy a maximalizovaný editor. V Looperu se uložila poznámka v čase 00:03 i úsek 00:03–00:12. Po opětovném načtení se kapitola zobrazila a přehrávač i editor zpřístupnily všech 40 sekund. Chybějící audio nezpřístupnilo dvojici tlačítek.
- `vz2_index_recordings.browser.test.js` prošel včetně kontroly jediného tlačítka přes řádek, výšky řádku, ovládání klávesnicí, řazení, přidání do playlistu a oprávnění.
- `vz2_workspaces.browser.test.js --listen` prošel včetně přímých odkazů, kapitol, úseků, výstřižků a návratu do správy.
- Všechny snímky ukazují dvojici ve stejném řádku, ikony nad popisky a výšku 96 px. Rozdíl šířek při zaokrouhlení v prohlížeči byl menší než 0,1 px. Na úzkém mobilu se oba popisky zalomí na dva řádky. Na nízkém displeji zůstává dostupné původní rozbalení Dalších možností.

| Zařízení | Na výšku | Na šířku |
| --- | --- | --- |
| Mobil | [320 × 680](management-320.png), [390 × 844](management-390.png) | [844 × 390](management-844.png) |
| Tablet | [820 × 1180](management-820.png) | [1180 × 820](management-1180.png) |
| Desktop | | [1440 × 900](management-1440.png) |

Bez známých odchylek od zadání. Fáze 27 nebyla zahájena.
