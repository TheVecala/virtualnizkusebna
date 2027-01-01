# P06 – Testování pilotního provozu
**Stav:** předběžný plán po P05. Závěrečné otevření pilotu až po povinných základních kontrolách P04/P05; širší provozní testy a zkušební aktualizace následně.

## Kontrolní seznam
- Prázdný systém, první admin, další muzikant, vypnutý a případně povolený host, práva a režim zápisu.
- První skladba a zkouška, nahrání jedné i více stop, katalog, přehrávání/posun, GET/HEAD/Range, stahování, příloha, smazání pouze testovacího obsahu; nulový počet nedokončených souborových operací.
- Looper, Mixér, Úseky, Matice, Mapa skladby, Nápady, Deník změn, nápověda, správa souborů, základní mobil/tablet/desktop testy, prázdné stavy bez chyb.
- Současné přihlášení do obou kapel na stejném zařízení, remember po obnovení prohlížeče, odhlášení jen jedné, offline nahrávky a vymazání lokálních kopií jen u pilotu, rozdílné dataset klíče, sdílené odkazy nepřesměrují do jiné kapely.
- Ověřit, že změny na pilotu neovlivní DB, úložiště, účty ani relace DK. Používat vlastní testovací data, nedotýkat se produkčních souborů.
- První běžná aktualizace společným ověřeným balíčkem: konfigurace a local/ zachovány, aplikovat pouze chybějící migrace na správnou DB, ověřit data a funkčnost. Bez zvláštní vývojové větve kapely.
- Samostatná obnovitelná záloha DB, kódu, configu a storage; ověřit obnovu v bezpečném odděleném prostředí a postup při chybě aktualizace. Zálohy neveřejné a chráněné.

## Výstup
Protokol s verzí/commitem a prostředím, datem, jednotlivými testy a stavy prošlo/neprošlo/neověřeno, závadami, prioritou, nápravou a případným opakováním testu. Odlišit skutečně ověřené výsledky od předpokladů. Zpětná vazba muzikantů na funkce a srozumitelnost nápovědy, zjednodušení instalačního postupu podle zkušeností. Opravy ve společném kódu a následné ověření. Pilot není automaticky veřejným vydáním: případné začlenění do stabilní větve a další kapely schválit samostatně, před rozšířením dořešit odložené body P04.
