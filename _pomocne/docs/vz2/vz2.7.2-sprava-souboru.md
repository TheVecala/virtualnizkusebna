# VZ2.7.2 – 12 – Správa souborů v zařízení

Výchozí commit `44f033a`. Uložené soubory se objevovaly v samostatném přehledu i ve výběru ke stažení.

- Jeden seznam spojuje výběr podle zkoušky nebo skladby, stav místní kopie a akce u souboru. U online položek lze zahájit stažení, u místních exportovat soubor nebo odstranit místní kopii.
- Přepínač **Jen uložené** skryje hromadný výběr i jednotlivé online stopy částečně uložených nahrávek. Souhrn počítá ověřené kopie v daném výběru a jejich skutečnou velikost.
- Sbalitelná fronta je nezávislá na filtru. Zachovává průběh, zrušení a opakování přenosů. Při hromadném přidání se dál používá společný výpočet chybějících souborů.
- **Odebrat vše** po potvrzení dál odstraní všechny místní kopie daného prostředí bez ohledu na filtr. Odebrání místní kopie ovlivní její dostupnost offline ve všech částech aplikace. Serverová data a způsob ukládání zůstávají beze změny.

## Ověření

V Chromiu prošly testy `vz2_downloads_panel` a `vz2_shared_services`. Pokrývají šířky 320 až 1440 px, filtr, oprávnění, neúplné a zastaralé kopie, export, odebrání, přímé stažení, částečně uložené sady, frontu a nedostatek místa. Kontrola české nápovědy prošla. Mobilní zobrazení bylo ověřeno emulací.
