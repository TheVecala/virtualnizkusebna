# VZ Open Source – plán a rozcestník

Stav k 1. 1. 2027: schválená koncepce, nikoli povolení k implementaci. Repozitář TheVecala/virtualnizkusebna, přípravná větev feature/open-source.

## Směr
Virtuální zkušebna bude výhledově open source, samostatně instalovatelná (self-hosted) aplikace pro kapely. Nejde o sociální síť, centrální registraci ani společné úložiště cizích nahrávek. Každá kapela má vlastní instalaci, účty, databázi, konfiguraci a úložiště, společný je zdrojový kód. Důvody: soukromí, odpovědnost a náklady na data, nereálnost budování velké komunity bez reklamy. Veřejný web může později sloužit k prezentaci a demonstraci, nikoli jako veřejné úložiště. Open source licence dosud nevybrána.

První mezikrok: jediná další kapela Silentroom na silentroom.virtualnizkusebna.cz, plně ve správě současného správce, na stávajícím multihostingu Blueboard. Dušanova kapela si ponechá Alfu a Betu sdílející vlastní DB a úložiště; Silentroom bude mít jednu nezávislou instanci. Interně lze použít označení beta bez nutnosti druhého prostředí. Žádné trvalé větvení kódu pro jednotlivé kapely, žádné ID kapely v každé tabulce.

## Stav a pořadí
| Etapa | Stav | Dokument |
|---|---|---|
| A01 | Audit dokončen a vyhodnocen | [Audit](../vz-open-source-audit.md), commit c1db3113e913ff625360c955035118edee01bd26 |
| P01 | Schválené zadání, realizace odložena | [Lokální konfigurace](P01-lokalni-konfigurace.md) |
| P02 | Schválené zadání, realizace odložena | [Identita kapely](P02-identita-kapely.md) |
| P03 | Schválené zadání, realizace odložena | [Čistá instalace](P03-cista-instalace.md) |
| P04 | Základní testy PHP provedeny, širší audit odložen | [Bezpečnost a izolace](P04-bezpecnost-a-izolace.md) |
| P05 | Předběžná koncepce; praktický návod po P01–P03 | [Pilot Silentroom](P05-pilotni-instalace.md) |
| P06 | Předběžný plán | [Testování](P06-testovani.md) |

## Brána k realizaci
Počkat na dokončení a stabilizaci současné VZ (VZ2.7.2, případně aktuální nástupnické verze). Stabilní výchozí commit musí potvrdit správce. Před zahájením ověřit aktuální větev, commit, čistotu stromu, závislosti a aktualizovat statické závěry A01. Samostatná realizační větev ze stabilního základu je doporučená, nikoli trvalá větev kapely. P01 a P02 ověřit na Betě po schválení nasazení; P03 nejprve na čisté testovací DB a úložišti. P05 je ruční nasazení správcem podle výsledné dokumentace, P06 ověření pilotu a aktualizace. Teprve poté začlenit ověřené změny do společné stabilní verze samostatným rozhodnutím. Žádný merge, produkční nasazení ani implementace nejsou schváleny tímto dokumentačním commitem.

A01 analyzoval beta b7280ea09752577688ec90c5a433e1a776d31b2b; šlo o statický audit, ne ověření produkční DB. Historické počty: 28 výskytů DK! v 16 provozních souborech, 24 tabulek, 19 migrací. Cesty již převážně konfigurovatelné, přihlášení a offline režim podle kódu připraveny, největší riziko záměny konfigurace při nasazení. Před realizací znovu ověřit aktuální stav.

## Rozsah
Kód zůstává v rootu; deploy/ obsahuje samostatné rozdílové profily bez skutečných hesel. Lokální konfigurace na webu není součástí aktualizace; totéž pro local/ s volitelným logem. Instalační SQL je oddělené od systémových dat; správce importuje přes Adminer, jednorázová PHP stránka inicializuje úložiště a prvního admina. Základní zabezpečení pilotu je povinné, nikoli však kompletní audit pro mnoho kapel. Automatické aktualizace, centrální registrace, podpora různých hostingů, veřejný instalátor, veřejná distribuce a licence se řeší později.

Dokumenty P01–P03 jsou konsolidovaná schválená realizační zadání z přípravné konverzace; pracovní názvy a ukázky nejsou závaznou implementací. P04–P06 nezakládají povolení k nasazení. Nezapisovat tajné údaje do dokumentace.
