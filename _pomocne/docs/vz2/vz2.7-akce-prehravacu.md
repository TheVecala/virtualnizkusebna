# VZ2.7 · Akce přehrávačů

[Specifikace](vz2.7-specifikace.md) · [Testovací plán](vz2.7-testovaci-plan.md)

Cílové chování. **N** je návrh pro detail, kde zadání neurčuje jedinou možnost. L = Looper, M = Mixér, S = lokální instance seznamu, P = playlistová fronta, U = Úseky. Poslech je zobrazení L. Sloupec Hraje se vztahuje na aktivní prostor před akcí. „Beze změny“ zahrnuje běžící čas. Pauza vždy ruší i čekající start, ponechá nastavení a nic automaticky neobnoví.

**Ochrana G** znamená jen při skutečném zániku konceptu dle oddílu 6 specifikace. **D** znamená nedostupnost s hlášením, bez startu, s ručním opakováním. **F** znamená zrušit kandidáta, zachovat dosavadní platný stav, při chybě vysvětlit, pozdní odpověď ignorovat a uvolnit. Pomlčka znamená, že akce zdroj nebo asynchronní operaci nepotřebuje. Ve všech řádcích má ztráta práv přednost před zachováním stavu (A38–40).

| ID a odkud | Akce | Cíl | Hraje | Ostatní | Čas | Pracovní stav | Dialog | Nedostupnost | Asynchronní selhání |
|---|---|---|---|---|---|---|---|---|---|
| A01 libovolný | Play v jiném prostoru | zvolený | ihned pauza | zrušit čekající starty | cíl od kurzoru | ostatní zachovat | ne | D | cíl stojí, původní neobnovit |
| A02 aktivní | Pauza i během načítání | vlastní | zastavit | beze změny | zmrazit | zachovat | ne | — | zneplatnit i pozdní play |
| A03 libovolný | Seek, ±5 s, restart bez Play | vlastní | hráč pokračuje jen s platným lístkem | beze změny | omezit na rozsah | zachovat mimo čas | ne | D | F, poslední platný čas |
| A04 libovolný | Přirozený konec bez opakování | vlastní | konec | stojí | na konci | zachovat | ne | D | staré ended ignorovat |
| A05 dva prostory | Play A, Play B, doběhne A | B | jen B | A umlčet | B od cíle | A bez ztráty | ne | B D | ani chyba B nevrací A |
| A06 stejný hostitel | Zavřít, znovu připojit | nová instance | stará stojí | beze změny | podle cíle | ukončit starou | G | D | stará generace nesmí zasáhnout |
| A07 běžné prostředí ↔ M | Menu, přímé otevření nebo návrat | M nebo původní prostředí | pauza včetně čekání | bez startu | obě držet | skrýt včetně editoru, zachovat výběr a layout | ne | menu i bez sad | F |
| A07a M | Vybrat v roletce | M | pokračuje | beze změny | držet | bez čtení audia | ne | jen dostupné | F |
| A07b M | Načíst výběr nebo přímou sadu | M | při výměně pauza | A07 při vstupu | pokyn, jinak uložená či 0 | podle účtu, sady a verze včetně stop a masteru | G | ponechat oprávněný stav | F, při chybě úložiště paměť |
| A08 L | Sbalit, rozbalit, fullscreen | týž | beze změny | beze změny | držet | jen layout | ne | — | neodpojovat |
| A09 katalog mimo přechod A07 | Otevřít jinou nahrávku bez Play | L nebo M | jen nahrazovaný po úspěchu stojí | beze změny | předaný čas nebo začátek | vyměnit jen cíl | G | D, starý zůstane | F |
| A10 M hraje | Pouze připravit L | L na pozadí (N) | M pokračuje | beze změny | dle požadavku | ukázat dostupnost L | G v L | D | F |
| A11 seznam | Znovu otevřít stejnou verzi | L nebo M | bez nového startu, při přechodu A07 | beze změny | ponechat, výslovný čas vítězí i 0 | zachovat | ne | D | F |
| A12 L | Zoom, A/B, přepnout aktivaci bez Play | L | beze změny | beze změny | bez nového seeku | změnit jen volbu | ne | — | chybějící vlna neblokuje audio |
| A13 značka | Přehrát úsek nebo smyčku | vlastník značky | A01 | pauza | A až B | smyčka patří vlastníkovi | ne | D | zastavit opakování |
| A14 M | Play všech stop | M | A01 | pauza | společný offset | zachovat mix | ne | D, žádná svévolná první stopa | zastavit i naplánované uzly |
| A15 M | Mute, solo, hlasitost | M | pokračuje | beze změny | souběžný | upravit mix | ne | D | F |
| A16 L/M/U | Nahrazení při editaci | původní do úspěchu | beze změny do výměny | beze změny | držet | uložit, zahodit až při výměně, nebo zůstat | G | D | F, ponechat koncept |
| A17 editor | Náhrada během POST, 409 | editor | beze změny | beze změny | držet | vyčkat, porovnat revize | G | zůstat | žádný slepý druhý zápis |
| A18 seznam | Název nebo volný řádek | detail | beze změny | beze změny | držet | pouze detail | ne | ukázat údaje | F |
| A19 S | Play jiné položky téhož seznamu | S | starou ukončit | A01 | od A nebo 0 | zapomenout starý čas | ne | D | nová stojí bez obnovy staré |
| A20 S | Play zavřeného intervalu | S | A01 | pauza | relativně 0 až B−A | zastavit na B | ne | D | pozdní metadata neaktivují |
| A21 S | Play otevřeného originálu | S | A01 | pauza | A až EOF | oznámit neurčený konec | ne | D | F, bez startu |
| A22 S | Play klipu nebo celého souboru | S | A01 | pauza | 0 až skutečný EOF | bez automatického dalšího | ne | D | F, bez startu |
| A23 S | Filtr, řazení, sbalení, popis, render, přepnutí Poslech / Soubory a správa | stejný S | pokračuje | beze změny | držet | při skrytí název a Pauza v záhlaví | ne | D při skutečné změně | ponechat poslední data |
| A24 jiná sekce | Text, Mapa, diskuse, jiný seznam | vlastní UI | pokračuje | beze změny | držet | žádný zánik S/L/M | ne | — | F |
| A25 kolekce | Nahradit obsah sekce nebo ji zavřít | nový obsah | ukončit jen dotčený S | L/M drží | S zahodit | po úspěchu uvolnit zdroj S, při zániku sekce zničit instanci | G jen zanikající práce | D | F před výměnou |
| A26 S nebo P | Odeslat právě hraný zdroj | L | odesílatel pauza až po převzetí | beze změny | aktuální p | L stojí, zdroj i fronta drží | G v L | D, hráč dál běží | F, nepozastavit |
| A27 S | Otevřít originál klipu | L | jako A26 jen u odesílatele | beze změny | přesně nebo A nebo 0 s informací | celý originál, značky, bez nové smyčky | G | D, nabídnout klip | F |
| A28 řádek | Otevřít bez aktivního přenosu | L | cizí pokračuje | beze změny | známý začátek, jinak A11 | pozastavené načtení | G | D | F |
| A29 Matice | Otevřít buňku, Play řádku | S buňky | otevření nic, Play A01 | dle A01 | A20–22 | jen data buňky | ne | D | F |
| A30 Matice | Zavřít detail nebo změnit buňku | Matice | ukončit jen S buňky | L/M nedotčeny | čas S zaniká | zrušit i čekání | G jen editace vazby | — | pozdní zdroj uvolnit |
| A31 Matice | Otevřít vícestopu | M | A07 + A07b | beze změny | známý počátek sady | všechny stopy | G | D | F |
| A32 výběr | Vstoupit do Playlistů nebo se vrátit | P | jiný pokračuje, pokud nezanikl dle A25 | L/M drží | uložená pozice | obnovit výběr, ne Play | ne při zachování | D | F |
| A33 P | Vybrat jiný playlist (N) | P | původní P pauza při výměně | beze změny | první dostupná | nový snímek bez startu | G | nedostupné označit | F |
| A34 P | Play nebo další/předchozí | P | Play A01, krok zachová záměr | jen Play převezme | kurzor nebo začátek nové položky | zvýraznit přes id | ne | dle fronty | zrušit zastaralé přechody |
| A35 P | Konec položky | P | pokračuje jen s platným lístkem | stojí | další od začátku | konec fronty zastaví | ne | přeskočit dle pravidel, konečný počet | zrušit pokračování po pauze |
| A36 P | Odejít z režimu | skrytý P | pauza P | jiné beze změny | držet | playlist, položka a fronta drží | ne při zachování | D | zrušit i pending next |
| A37 skladba, zkouška, P | Přidat, uložit, řadit | uložený playlist | pokračuje | beze změny | držet | potvrzený zápis ihned do aktivní fronty, režim drží | G při ztrátě konceptu | zakázat nepovolené | 409 ponechat práci i platnou frontu |
| A37a P | Uložit přesun aktuální položky | P | dohraje | beze změny | držet | sledovat id výskytu, dál podle nového pořadí | ne | D | fronta drží |
| A37b P | Uložit odebrání aktuální položky | P | dohraje mimo seznam | beze změny | držet | N pokračovat na uvolněném místě | ne | D má přednost | fronta drží |
| A38 síť | Výpadek a reconnect | vlastní | platný zdroj pokračuje | beze změny | držet | kontrola verze | ne | jen povolená kopie | bez nového Play |
| A39 server | Změna hashe, 403 nebo odebrání | dotčené prostory | neplatný zdroj zastavit | nedotčené drží | nepřevádět naslepo | izolovat povolenou práci | G pouze před pozdější náhradou | blokovat i cache | pozdní odpověď neobnoví |
| A40 účet | 401, odhlášení, změna uživatele | celý dokument | zastavit | zneplatnit vše | nepřenášet | jen dovolený rozsah | neodkládat odpojení | zákaz lokálního návratu | ověřit novou relaci |
| A41 U | Volba, Play a odchod | U | volba bez startu, Play A01, odchod pauza U | L nezměnit | vlastní osa | zachovat editor | G při zániku | D | F |
| A41a U | Posun, pauza, pokračování | U | uvnitř [A,B) zachovat rozsah i opakování, mimo celý soubor | nezávislý výběr | skutečný kurzor, dvojklik či tlačítko od A | vlastní stav | bez dialogu | D | F |
| A41b U ↔ L | Výslovné předání | L nebo U | pauza odesílatele až po převzetí | bez změny | aktuální čas stejného souboru, hranice do L, pouze doložený převod | zachovat ostatní řádky, bez startu a smyčky | G při ztrátě | D | ponechat práci |
| A42 L | Poslech, návrat, otočení | L | pokračuje | drží | týž čas | vstup vypne opakování, zachová hranice | ne | D | zachovat stav |
| A42a L | Kapitola, ±10 s, průběh | L | pokračuje | drží | začátek či požadovaný čas | souvisle k EOF | ne | D | F |
| A42b L | Jiná původní nahrávka | L | do úspěšné výměny | nový zdroj stojí | ověřená paměť nebo explicitní čas | chráněná výměna | G | D | F |
| A42c L | Systémové ovládání | L | Play A01, Pause A02 | podle povelu | ±10 s | jen platný vlastník | ne | D | starý povel ignorovat |
| A43 Live, Srovnávač | Play nebo zavření náhledu | vlastní single nebo mix | A01 nebo konec náhledu | dle dokumentu | vlastní rozsah | úklid při zavření | ne | D | F |
| A44 odkaz | Otevřít cíl i po přihlášení | původní hostitel | žádný start | dle navigace | explicitní čas včetně nuly má přednost, volba celé nahrávky od začátku | vyřešit jednou, platný skrytý cíl dočasně zpřístupnit | G | ověřit verzi, použít a oznámit jen přesnou alternativu | F |
| A45 odkaz | Rozsah nebo aktivní smyčka | Looper | cíl stojí | beze změny | na A | A–B, aktivní jen loop | G | ruční alternativa při nejistotě | F |
| A46 stránka | Obnovit nebo odejít | nový dokument | ukončit při odchodu | zrušit čekání | dle odkazu | žádný trvalý koncept | standardní beforeunload při riziku | — | nelze slíbit dokončení POST |
| A47 P | Náhled zdroje, jeho uzavření | S výběru | Play pozastaví P, zavření zastaví S | P se neobnoví | P drží | zachovat živou frontu | ne | D | F |
| A48 lokální kopie | Podržet nebo odebrat | stejná verze | zachovat záměr jen při platném lístku | beze změny | zachovat | nezávislá úloha | ne | D | ponechat platný zdroj, hlásit chybu |
