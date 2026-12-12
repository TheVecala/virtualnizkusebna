# Provozní ověření hostingu

Záznam vyplňte pro Alfu i Betu. Lokální test v PHP 8.1 a simulované omezení Chromia ověřují jiná prostředí. Postup odstávky a obnova jsou v [plánu nasazení](seznam-zahrani-etapa-7-nasazeni.md).

| Kontrola | Jak ověřit a co zapsat |
| --- | --- |
| Nasazený kód | Porovnat hash obsahu nasazeného webu s doloženým manifestem. Zapsat URL, commit, tag, datum a rozdíly konfigurací. |
| PHP a MariaDB | Z chráněného preflightu ověřit PHP 8.1.32, 64 bit, mysqli/mysqlnd a get_result, iconv a fileinfo. Zapsat MariaDB 11.4.12, InnoDB, FK/CHECK, SQL mód aplikace i výchozí relace. |
| Limity a práva | Ověřit paměť, čas a velikost požadavku, upload_max_filesize, post_max_size a kapacitu storage proti aktuálním dlouhým nahrávkám. Ověřit práva databázového účtu pro aplikaci. Práva pro 016 má v odstávce oddělená pověřená relace. |
| Storage | Ověřit čtení schváleného originálu, výstřižku a přílohy. Zapsat shodu cest a datasetu, práva ke společnému úložišti a nepřístupnost souborů mimo autorizovanou bránu. K obnově ověřit hash vybraných zálohovaných souborů. |
| Přenos audia | V síťovém panelu přihlášeného prohlížeče ověřit 206 Partial Content pro rozsah, správný Content-Range, Accept-Ranges, velikost a odpovídající MIME. Neplatný rozsah ověřit čtecím požadavkem. Ověřit private, no-store a odmítnutí audia bez přihlášení. |
| JSON a cache | Zapsat přenesené i rozbalené bajty pro seznam a detail, Content-Encoding při nabídnuté kompresi a cache hlavičky API. Po nahrání porovnat verze JS a CSS podle názvu, parametrů a skutečného obsahu. |
| Přihlášení a odkazy | Zkusit běžný vstup i přímý odkaz na správnou Matici, playlist a Úseky s přesným bodem. Ověřit hosta a muzikanta a příslušnost cookies k instanci. |
| Funkce | Ověřit všechny čtyři samostatné stránky podle [akceptace](seznam-zahrani-etapa-7-uat.md). Zkontrolovat index, Mixér, Looper a Nejlepší zahrání. |
| Dlouhé audio a offline | Na schválené dlouhé nahrávce ověřit vzdálený posun a hranice. Podržet malé povolené audio v zařízení, vyvolat výpadek po načtení stránky, obnovit připojení a ověřit aktivní verzi. |
| Safari | Skutečný iPhone/iPad a dostupný Safari na macOS, zapsat systém a verzi. Ověřit gesto, přehrávání, IndexedDB, otočení a návrat fokusu. Výsledky případného Playwright WebKitu evidovat samostatně. |
| Rychlost | Na běžném připojení a problematické firemní síti změřit studený a opakovaný přístup stejného účtu ke stejným čtyřem stránkám. Zapsat podmínky, TTFB, přenesené bajty, zobrazení rozhraní, otevření detailu, první zvuk a chyby či 503. Pro měnění dat použít vyhrazená testovací data podle akceptace. |

Do reportu nepatří přístupové údaje, cookies, CSRF tokeny ani kompletní lokální cesty. Neprovedenou kontrolu označte jako neověřenou.
