# VZ2.7.2 – Deník změn, návrh druhé fáze

Výchozí návrh před schválením druhé fáze. Prioritu má bezpečné zachycení nových údajů. Starší texty zůstanou čitelné bez zpětného doplňování odhadů. Úplné stavy objektů, jejich obnova ani ukládání obsahu dokumentů nejsou součástí návrhu.

## Co odhalila první fáze

Testovací nahrání jedné nahrávky vytvořilo dvě události. Více souborových požadavků přitom může patřit jedné dávce. Verze mapy používá obecný typ dokumentu a po zániku vazby nelze zaručit její rozlišení. Název zkoušky nebo skladby není automaticky součástí událostí jejích nahrávek. Filtr proto může najít jen uložené názvy a popisy.

Odhady níže jsou orientační pro jednoho vývojáře včetně automatických testů. Velikosti udávají přírůstek dat na dotčený záznam před režií úložiště, záloh a indexů. Návrhy sdílejí společná pole a jejich odhady nelze mechanicky sčítat.

| Chybějící údaj a příčina | Minimální změna zápisu či schématu | Práce | Velikost | Starší záznamy |
| --- | --- | --- | --- | --- |
| Struktura detailu. Volný text kombinuje několik údajů, formát se liší mezi akcemi. | Volitelný sloupec metadata_json s verzí formátu a povolenými klíči podle akce. Zachovat stručný detail pro původní čtečku. | 2–3 dny | Přibližně 50–300 B pro krátký objekt | Při NULL nebo neznámé verzi použít původní text. |
| Druh a rodič cíle. collection nerozlišuje skladbu a zkoušku, document zahrnuje i mapu. Při smazání mizí vazba na rodiče. | Při zápisu plnit existující collection_id_snapshot a collection_title_snapshot. Do metadat přidat druh kolekce, druh dokumentu a podle potřeby ID nahrávky i původní jméno souboru. | 2–4 dny | 4 B za ID kolekce, název podle délky v UTF-8 a desítky až stovky B v metadatech | Bez snímku zachovat společné kategorie a odkaz jen podle živé vazby. |
| Identita dávky a skutečný počet souborů. operation_id odkazuje na jeden souborový požadavek a nepokrývá návazné zápisy. | Přidat volitelný batch_id přidělený serverem a vázaný na účet. Předávat jej přes frontu, opakování a dokončení. Uvést počet úspěšných položek odděleně od počtu událostí. | 4–6 dnů | 16 B na binární ID plus malé počty v metadatech. Případný index posoudit až podle měření. | Stávající operation_id ponechat. Bez obou klíčů zobrazovat jednotlivě. |
| Změněné vlastnosti. Revize nebo název neprozradí, co se změnilo. | Při zápisu porovnat povolené vlastnosti a přidat seznam jejich názvů do metadat. Nepřenášet hodnoty hesel, přístupové údaje ani těla příspěvků. | 2–4 dny | Obvykle 30–150 B | Neuvedené změny ponechat neurčené. |
| Přesné místo otevření. Některé akce míří na seznam, vlákno či hranici úseku bez stálé navigační vazby. | Přidat do metadat typ cíle a stabilní ID pro navigaci, např. ID zahrání a počáteční značky. Při čtení ověřit vztah i oprávnění a použít směrování aplikace. Neukládat URL ani tokeny. | 2–4 dny | Přibližně 40–120 B | Použít ověřený cíl fáze 1 nebo ponechat historii bez odkazu. |

## Ověření před případným zavedením

1. Připravit čtení obou formátů a pravidla pro neplatnou či novější verzi metadat.
2. Vyzkoušet přejmenování, přesun, zánik cíle a změnu oprávnění mezi zobrazením a kliknutím.
3. Na umělých dávkách ověřit částečné selhání, opakování bez dvojího započítání, stejné názvy, souběh uživatelů a hranice dnů.
4. Změřit velikost a dobu dotazů na vzorku odpovídajícím provozu. O indexech rozhodnout podle naměřených plánů dotazů.

## DZ2.1 – Schválený kontrakt od 3ce2b7c

V izolované MariaDB ověřeny sloupce z migrace 002 včetně obou nullable snímků.
Inventuru fáze 1 doplňují beat_template.created a beat_template.updated. Centrální
zapisovač zůstává součástí transakce. Migrace 019 přidá volitelný metadata_json
s v=1, batch_id pro prokazatelné dávky a počet potvrzených souborů. Snímek
kolekce popisuje umístění při změně, přesun ponechá i zdroj. Živé cíle se
ověřují při čtení i před přechodem. Staré záznamy se nemění.

- Kolekce, nahrávky, soubory, dokumenty, příspěvky a značky mohou obsahovat
  druh rodiče. Nahrávka má ID a název, dokument druh a číslo verze.
- Úpravy nesou jen povolené názvy skutečně změněných polí. Hodnoty obsahu,
  identity přihlášení, hesla, URL a tokeny se do JSON nekopírují.
- Více stop jedné nahrávky a mazání více souborů mají společnou serverovou
  operaci. Samostatné přesuny bez prokázané vazby se neslučují. Identita
  dávky je oddělená podle účtu a prostředí. Počítají se potvrzené položky
  bez cache, každá jen jednou. Neznámé počty zůstanou neurčené.
- Výběr je společný pro všechny režimy. Seskupuje se až po filtraci.
  Součty jsou nad událostmi před stránkováním. Hranice určuje Europe/Prague.
