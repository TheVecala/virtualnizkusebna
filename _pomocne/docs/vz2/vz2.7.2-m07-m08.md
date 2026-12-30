# VZ2.7.2 · Mixér · M07 a M08

Na čisté větvi vz2.7.2-2a byl před prací ověřen místní i vzdálený commit fa9f2ea.

## M07 · Výběr nahrávek

Výběr přepne pohled na seznam a ponechá přehrávání i editor beze změny. Tlačítko Zpět do mixu, Escape a otevření stejné verze sady obnoví pohled bez načtení audia. Šipka doleva nadále opouští celý Mixér a pozastaví přehrávání.

Jiná sada prochází stávající kontrolou rozpracovaných značek a načítá se jako kandidát. Při chybě nebo zrušení je původní sada nadále připravena. Při úspěchu stávající mechanismus odpojí původní zvukové uzly a uvolní odkazy na buffery před převzetím nové sady. Kontroly změny verze a odebrání přístupu mají nadále přednost.

## M08 · Názvy stop

Funkce Vz2TrackLabels v js/vz2-track-labels.js přijímá názvy a funkci ověřující, zda text vyhovuje dostupnému prostoru. Pouze pro zobrazení odebere audio příponu a určí společný začátek včetně hranic slov. Přednost má celý název, pak co nejdelší začátek s výpustkou a rozlišujícím koncem. Pokud je nutné, zůstane jen koncovka. Při shodě přidá číslo kanálu.

Mixér měří kopii popisku včetně offline indikátoru se stejnými rozměry, fontem a orientací. Výsledek se přepočítá po změně sady nebo rozměrů a načtení písma, bez napojení na průběh přehrávání. Klepnutí na název nebo aktivace klávesnicí otevře dialog s nezkráceným názvem a dostupným původním jménem souboru. Metadata se nemění.

## Kontrola

- Chromium, testovací WAV, Web Audio a IndexedDB. Sada vz2_listening ověřuje i přechody z Matice, ochranu konceptů a obnovu uloženého nastavení. Varianta --mixer na počítači i s --touch kontroluje návrat během přehrávání a pauzy, stejnou sadu bez dalších požadavků na zvuk, chybu, zrušení během přenosu, skutečnou výměnu i offline otevření.
- Kontroly názvů a rozměrů pro 2, 8 a 12 kanálů využívají pro vyšší počty kopie ovladačů s různými názvy. Testovány šířky 320 až 1440 px, obě orientace a dotyková emulace. Fyzické telefony nebyly použity. Mixér nemá vlastní ovladač panoramy, ověřeny byly dostupné úrovně, mute, solo a pozice.
- Jednotkové testy vz2_track_labels, multitrack_contract a multitrack_sample_rate, prohlížečový multitrack_browser_smoke, syntaxe PHP a JS, kontrola nápovědy a git diff --check.
