# P05 – Pilotní instalace Silentroom
**Stav:** předběžný plán. Počkat na stabilní VZ, realizované a ověřené P01–P03. Nejde o programátorské zadání pro samostatnou větev Silentroom; jde o ruční instalační návod pro správce, který se zpřesní podle výsledného kódu.

## Známé údaje
Silentroom, silentroom.virtualnizkusebna.cz, multihosting Blueboard. Subdoména založena, PHP 8.1.34 funkční (test). Nezávislá jediná Zkušebna, jeden společný zdrojový kód s DK, vlastní lokální konfigurace, DB/účet/storage/uživatelé. Interní štítek beta lze ponechat, druhé prostředí není potřeba. Otevřené: databázový název, fyzické umístění storage, zkratka a volitelné logo, konkrétní stabilní commit; zjistit skutečné hodnoty při instalaci. Neukládat hesla/klíče do dokumentace.

## Předběžný postup
| ID | Úkol |
|---|---|
| P05.01 | Zálohovat a odstavit původní aplikaci www.virtualnizkusebna.cz (viz P04); ověřit odstranění diagnostiky a markerů |
| P05.02 | Připravit již existující subdoménu, HTTPS, PHP/limity a dočasnou přístupovou blokaci |
| P05.03 | Vytvořit samostatnou prázdnou DB a omezený DB účet; ověřit granty i absenci přístupu k DK DB |
| P05.04 | Připravit lokální profil Silentroom podle P01/P02, správná URL, prostředí, vlastní cílové hodnoty, ručně doplnit heslo; nepoužívat hodnoty DK |
| P05.05 | Připravit samostatné chráněné úložiště a unikátní dataset key/marker, nejdříve ověřit cíl |
| P05.06 | Nahrát ověřený společný kód z určeného commitu, bez deploy/, cizího configu či local/ |
| P05.07 | Import schema.sql a seed.sql přes Adminer, bez produkčních dat |
| P05.08 | Povolit a bezpečně spustit jednorázový install.php (kontrola config/DB, inicializace storage) |
| P05.09 | Vytvořit prvního admina přes instalační nástroj |
| P05.10 | Závěrečná diagnostika, splnění základních podmínek P04, dokončit instalaci, ověřit blokaci a ručně vypnout režim/odstranit klíč; ověřit první login, prázdné stavy, připravit zálohu |
| P05.11 | Po základní funkční a bezpečnostní kontrole zpřístupnit pilot kapele pouze se souhlasem správce |

Návod zpřesnit po realizaci P03; pořadí přípravy storage/dataset může záviset na výsledném instalátoru. Při nesouladu cílové DB, markeru či URL nebo při kritickém riziku zastavit a ponechat web zavřený. Nepřepisovat DK ani její sdílené úložiště. Evidence commitu, schématu/migrací, konfigurace bez tajných hodnot, zálohy a možnost návratu. Žádné automatické nasazení ani merge. Detailní P06 průběžně doplnit podle pilotu.
