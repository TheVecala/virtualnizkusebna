# VZ2.7 · Plán a závislosti

Výchozí verze VZ2.6 `d5b79dce`. Etapa 1 [Technická revize](vz2.7-etapa-1-revize-prehravacu.md) dokončena v `e6193f6`. Etapa 2 [Technická příprava a závazná specifikace](vz2.7-etapa-2-zprava.md) byla schválena. [Koordinátor etapy 3](vz2.7-etapa-3-zprava.md) je v `5d31665`. [Etapa 4](vz2.7-etapa-4-zprava.md) zavádí samostatný režim Mixéru. Etapa 5 vyžaduje další schválení. Pořadí 1–12 je závazné, technická potřeba změny pořadí nebyla zjištěna.

## Před pokračováním v novém vlákně

Číst `_pomocne/AGENTS.md`, ověřit větev, upstream, stav a aktuální cíl přes fetch. Zkontrolovat změny od poslední dokončené etapy. Číst [specifikaci](vz2.7-specifikace.md), [akce](vz2.7-akce-prehravacu.md) a [testy](vz2.7-testovaci-plan.md). Revize popisuje starší kód a nezávazné varianty. Závazné jsou nové požadavky Z. Sporné podrobnosti N a otázky ve zprávě vyřešit před příslušnou změnou.

## Další etapy

Každá etapa navazuje na přijetí předchozí. Sloupec Vstupy zdůrazňuje konkrétní technické závislosti. Cesty JS jsou vůči `js/`. Testy T jsou rozepsány v testovacím plánu.

| Etapa | Vstupy | Rozsah a dotčené komponenty | Hlavní riziko | Podmínka přijetí | Testy |
|---|---|---|---|---|---|
| 3 · Koordinátor přehrávání | Kontrakt 2, testy výchozího stavu | Vz2Playback, adaptéry současných HTML médií, multitrack.js, vz2-player, audio, car-mode, segments, playlist-queue, best-takes, hrani, vstupní PHP. Pokrýt i nepřímé starty při výměně Blobu a smyčce | Pozdní resume, dvojí capture, znovupřipojení | Všechny cesty startu mají platného vlastníka. Pauza zruší i čekání a pokračování, jediný výstup v dokumentu, žádný samovolný návrat | T3, T0, T12a |
| 4 · Nezávislý Looper a Mixér | 3, oddíly 3–6 specifikace | Samostatný Mixér pod menu místo běžných sekcí, vlastní výběr a automatická paměť sad, nezávislé relace indexu, vz2.js, layout, player, multitrack, timestamp-store/playback/editor, note-editor, car-mode. Zavést ochranu a minimální společnou identitu i dostupnost | Ztráta konceptu, společný kurzor, velké PCM | Přepnutí i skrytí zachová oba stavy. Stejná verze bez resetu, neúspěšná náhrada nic nezničí. Poslech nepřebírá L, Srovnávač neztrácí náhled | T4a–d, T0, T3, T12a |
| 5 · Společný lokální malý přehrávač | 3–4 | Vz2LocalPlayer, Vz2PlaySource, vz2-play-preview, plays-model/list, downloads, recordings-page a nahravky.php. Přenos do L a vazba řádku | Záměna os, předčasná pauza, vlastnictví DOM | Jedna vybraná položka na seznam, správný interval, souběžné nezávislé sekce, přenos až po úspěchu. Bez fronty v S | T5a–c, T0, T3–4 |
| 6 · Seznam zahrání v indexu | 4–5 | index.php, vz2.js, layout, content, song-map, song-colors, katalog a API plays. Nahradit pouze běžný poslech a propojené řádky | Ztráta správy, starých odkazů, prázdných složek | Funkční parita podle oddílu 7, oprávnění a pořadí původního katalogu, žádné dvě audio cesty u téhož řádku | T6, T0, T5, T11a, T12a |
| 7 · Matice | 5–6 | Vz2MatrixCell, vz2-history, matrix-page, history PHP a matice.php | Záměna buňky, vynechaný mix, pozdní callback | Stejná pravidla v obou hostitelích, zachované akce a informace, zavření ukončí jen S buňky | T7, T0, T3, T5 |
| 8 · Playlisty v indexu | 3, 5–7 | Třetí režim, společný Vz2PlaylistWorkspace, playlisty.php, vz2-playlists, playlist-store/queue, API, akce seznamu | Kolize id, duplicity, přepsání konceptu a fronty | Plná správa, přidání bez odchodu a pauzy, obnova relace bez Play. Samostatná stránka i host beze ztráty funkcí | T8a–b, T0, T3, T6 |
| 9 · Zdokonalení Úseků | 3–8, vlastní revize a schválení UI v etapě 9 | useky.php, vz2-segments a jeho model, panel, source, timeline, editor. Zachovat specializaci | Ztráta rozsahu či editace ve srovnání | Shoda zdrojů a ochrany, oddělené řádky i L. Další kritéria podle schváleného návrhu | T9, T0, T4–5 |
| 10 · Zdokonalení Poslechu | 3–9, schválení mobilního návrhu v etapě 10 | vz2-car-mode, mobilní layout, playlist-store/queue, systémová média podle schopností | Ztráta stavu při otočení, systémový povel starému adaptéru | Čitelný jednoduchý režim s vlastním stavem a připraveným playlistem, bez závislosti na L a bez požadavku na Media Session | T10, T3, T8, T0 |
| 11 · Jednotné sdílení | 4–10, stabilní směrování všech hostitelů | Vz2Share, vstupní PHP, přihlášení, resolveRoute a adaptéry samostatných stránek | Ztráta cíle, chybná osa, obcházení práv | Všechny cíle oddílu 8 a historické odkazy po přihlášení, nikdy autoplay, bezpečná alternativa a kopie | T11a–b, T0, T5b |
| 12 · Závěrečný audit a nasazení | 3–11, schválení nasazení | Regrese, mobily, paměť, kontrola odstraněných duplicit podle spotřebitelů, nápověda, `_pomocne/tools/vz2_release.js`, výjimky konfigurace a manifest | Záměna buildu a nasazení, skryté regrese | Doložený zdrojový commit a manifest, kontrola prostředí, plán návratu, ověřená funkčnost po schváleném nasazení | T12a–b a celý T0–T11 |

Každý krok doloží změněné soubory, testy i limity, revizi kartičkové nápovědy, odchylky a samostatný commit. Neodstraňovat historickou cestu, dokud není ověřen poslední spotřebitel. Před nasazením zvlášť rozhodnout o zbývajících nálezech. Žádné automatické nasazení z větve.
