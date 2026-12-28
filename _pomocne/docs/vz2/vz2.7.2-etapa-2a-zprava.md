# VZ2.7.2 · Etapa 2A · Mixér

## 2A.1 · Zadání a analýza

Výchozí větev vz2.7.2-1 byla čistá na fbf1d065417b55d1c599eefc53f81cc9303382e7. Nová větev vz2.7.2-2a vznikla z ověřené origin/beta (7bd782f) a převzala všechny čtyři navazující commity etapy 1 přímým posunem vpřed.

- M01 a M02 vyžadují oddělení výběru od práce se sadou. Původní select v index.php sdílel prostor s transportem. Vstupy z Matice a odkazů používají openMix a potvrzenou sadu oznamuje multitrack:selected. Během načítání se musí zachovat možnost zrušení a při neúspěšné výměně původní sada.
- Katalog obsahuje název, vlastníka, vazbu na skladbu nebo zkoušku a pole files s délkami v bajtech, identitou, verzí a adresou. Výběr nepotřebuje číst zvuk. Neznámá velikost se nesmí vydávat za nulu.
- M03 využije společné Vz2Downloads, kontrolu velikosti lokálních dat, frontu s procenty a klíč prostředí, ID a SHA-256. Při ztrátě spojení umí multitrack.js použít již autorizovaný katalog otevřené stránky. Odmítnutí oprávnění serverem se za výpadek nepovažuje. Studený start celé stránky bez serveru by vyžadoval samostatný návrh offline načítání aplikace a ověřování relace.
- M04 má zkrátit záhlaví, uspořádat transport, možnosti a stopy na telefonu i větších displejích. Engine, Looper, správa zařízení a databáze zůstanou beze změny.
