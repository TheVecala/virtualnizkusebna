# Zkušebna — zjištěné závady pro Dota

## Vysoká priorita — smazání zkoušky s vazbou v Matici může odstranit audio a skončit chybou

**Stav** Opraveno v kódu, čeká na nasazení a provozní ověření.

**Oprava a ověření** Implementační commit `930f6fab7da7330f4b8d48f516051832629280b2`. Izolované ověření 2D v commitu `ad19fa7b9aaadc9101f8aa06d0fd51472f367d6d` potvrdilo HTTP 409 s vysvětlením vazby na historii před založením souborové operace. Zkouška i její nahrávka zůstaly aktivní, původní audio existovalo a historický řádek byl shodný. Regresní test rovněž potvrdil ochranu při opakování a souběhu. Produkční prostředí nebylo změněno. [Integrovaná regrese](tests/vz2_plays.integration.js) · [Test životního cyklu](tests/vz2_play_identity.integration.js)

**Původní reprodukce** Ověřeno na commitu `e5deafda9aaa249fed63f93156fee1a04ce7bb0e` s dočasnou databází a testovacími soubory WAV.

**Případ** Zkouška obsahuje vlastní nahrávku. Ke stejné zkoušce je v Matici přiřazena skladba se samostatným výstřižkem. Výstřižek leží u skladby a jeho záznam odkazuje na zkoušku. Správce potvrdí smazání celé zkoušky. Reprodukční test vytvořil historickou vazbu přímo v testovací databázi a samotné smazání volal přes běžné HTTP rozhraní jako správce.

**Výsledek** Server vrátí HTTP 500. WAV zkoušky už fyzicky chybí, v evidenci má stav `deleted` a zkouška zůstane ve stavu `deleting`. Operace je evidována jako neúspěšná. Stejná historická vazba brání dokončení i při opakování, dokud existuje.

**Příčina** Samostatné úplné smazání nahrávky kontroluje závislosti v Matici ještě před souborovými kroky. U celé kolekce odpovídající včasná kontrola chybí. Souborové kroky proběhnou před finálním smazáním zkoušky v databázi, které omezí cizí klíč `fk_vz2_play_rehearsal` s `ON DELETE RESTRICT`. [Příprava a dokončení mazání](../php/inc/vz2_storage.php#L140) · [Vazby Matice](migrations/005_vz2_rehearsal_history.sql#L52)

**Očekávaný výsledek po opravě** Při blokující vazbě dostane správce před odstraněním souborů jednoznačné vysvětlení. Do té doby zůstane zkouška i její audio použitelné. Při regresním testu ověřit zamítnutí, existenci souboru a zachování aktivního stavu zkoušky i nahrávky.

## Střední priorita — při nedostupnosti fontu Tabler mizí ikonové ovladače nápovědy

**Stav** Ověřeno v Chromiu s načtenými místními styly aplikace a se zablokovaným načtením stylu Tabler.

**Výsledek** Tlačítko zavření dialogu zůstává přístupné názvem i klávesou Escape, ale jeho viditelný symbol zmizí. Stejně mizí symboly Play v úvodní ukázce a na CDN závislé kontextové otazníky. Navigační šipky mezi kartičkami fungují díky vlastnímu CSS. [Vykreslení ikon](../js/card-help.js) · [Načtení ikon](../php/inc/card_help_assets.php) · [Záložní šipky](../css/card-help.css#L214)

**Očekávaný výsledek po opravě** Zavření a vstupy do nápovědy jsou vizuálně rozpoznatelné i bez CDN. Úvodní ukázky mají rozeznatelný symbol přehrávání.

Rozsah pokrytí, obsahové nesrovnalosti a výsledky dalších testů jsou v [auditu V5a](docs/audit-kartickove-napovedy-v5a.md).

## Neblokující — selhání prohlížečových testů při ověření etapy 2A.2

**Stav** Stejná selhání byla reprodukována také na výchozím commitu `4c07884ec87fc92972c0bebd7ceb1606e02f1181` se stejným Chromium. Související serverové testy prošly. Jde o selhání automatických testů se zatím neurčenou příčinou. Uživatelská chyba nebyla potvrzena a ověření je neoznačilo za regresi zavlečenou etapou 2A.2. Prověřit později. [Záznam ověření etapy 2A.2](docs/vz2/seznam-zahrani-etapa-2.md#ověření-a-omezení)

| Test | Pozorovaný výsledek |
| --- | --- |
| [vz2_history.browser.js](tests/vz2_history.browser.js) | Neprošla kontrola geometrie zobrazení Matice. |
| [vz2_delete_link.browser.js](tests/vz2_delete_link.browser.js) | Test čekal na tlačítko časových značek, které nenalezl. |
| [vz2_offline.browser.test.js](tests/vz2_offline.browser.test.js) | Selhala inicializace ovládacích prvků a vypršel čas při čekání na připravenou stránku. |

**Opakované ověření 2D** Všechny tři běhy v Chromium skončily opět na stejných kontrolách. U offline sady log zachytil práci s chybějícími ovládacími prvky a následný timeout. Stav evidence a klasifikace zůstávají jako neblokující selhání automatických testů se zatím neurčeným uživatelským dopadem. [Výsledky etapy 2D](docs/vz2/seznam-zahrani-etapa-2.md#regresní-výsledek)

**Opakované ověření etapy 5** Obě sady `vz2_delete_link.browser.js` a `vz2_timestamps.browser.js` se zastavily na stejném tlačítku „Otevřít časové značky“ na referenci `abd336bfd2ab3637d4c03c00d2c4caf70622e41c` i s integrací Úseků. Serverová sada práce s intervaly prošla. Test `vz2_offline.browser.test.js` znovu hlásil chybějící ovládací prvky v syntetické stránce a vypršel při čekání na připravenost, a to v obou verzích. Geometrie Matice znovu selhala ve stejné aserci v obou verzích. Záznam zůstává otevřený. [Výsledky etapy 5](docs/vz2/seznam-zahrani-etapa-5.md#výsledky-ověření)

**Ověření Matice v etapě 6** Test `vz2_history.browser.js` chybně předpokládal, že je přehrávač vždy nahoře. Výchozí rozložení indexu ho umisťuje dolů. Nová kontrola měří polohu a nepřekrývání při aktivním přehrávání pro obě polohy. Celá prohlížečová sada prošla s PHP 8.1 a Chromium. Položka geometrie je tím vyřešena jako chyba očekávání testu, ostatní evidované testy tato etapa neřešila. [Měření a ověření](docs/vz2/seznam-zahrani-etapa-6.md#geometrie-dosavadní-matice)
