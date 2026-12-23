# VZ2.7 · Etapa 12B · Praktické testování na Betě

Vlastník projektu ukončil praktickou přejímku s výhradami. Výsledky předal ze svého testování na Betě. Codex tyto kontroly neprováděl. V 17 blocích proběhla evidence 402 kontrol. NT označuje neověřené a NR nerelevantní kontroly. Podrobnější výsledky jednotlivých NT nebyly předány.

| Blok | OK | Chyba | NT | NR |
|---|---:|---:|---:|---:|
| B01 – Příprava | 6 | 0 | 0 | 0 |
| B02 – Oprávnění | 11 | 0 | 5 | 0 |
| B03 – Navigace | 15 | 0 | 0 | 0 |
| B04 – Nahrávky | 15 | 1 | 5 | 0 |
| B05 – Looper | 13 | 3 | 7 | 0 |
| B06 – Malé přehrávače | 20 | 1 | 1 | 0 |
| B07 – Mixér | 22 | 0 | 2 | 2 |
| B08 – Matice | 22 | 0 | 1 | 0 |
| B09 – Playlisty | 26 | 0 | 0 | 1 |
| B10 – Úseky | 33 | 0 | 0 | 0 |
| B11 – Poslech | 28 | 2 | 7 | 0 |
| B12 – Sdílení | 21 | 1 | 10 | 0 |
| B13 – Offline | 22 | 1 | 6 | 0 |
| B14 – Editory | 15 | 0 | 0 | 0 |
| B15 – Spolupráce přehrávačů | 15 | 0 | 7 | 0 |
| B16 – Zařízení a prohlížeče | 23 | 2 | 7 | 0 |
| B17 – Ostatní funkce | 14 | 0 | 9 | 0 |
| Celkem | 321 | 11 | 67 | 3 |

## Funkční nálezy pro 12C

| ID | Blok | Projev |
|---|---|---|
| F01 | B04 | Chybné chronologické pořadí zkoušek v Nahrávkách |
| F02 | B05 | Nelze nastavit smyčku Looperu, překážka nasazení i navazujících kontrol |
| F03 | B05 | Ztráta pozice při opětovném otevření stejného zdroje |
| F04 | B05 | Ztráta pozice po obnovení stránky Looperu, v Poslechu obnova po zavření prohlížeče fungovala |
| F05 | B06 | Nesprávný relativní čas úseku originálu v malém přehrávači |
| F06 | B11 | Kapitoly nerozlišují opakovaná zahrání |
| F07 | B11 | Desktopové zobrazení Poslechu neodpovídá návrhu |
| F08 | B12 | Odkaz na konkrétní nahrávku z Matice hlásí nedostupný cíl, celá buňka funguje |
| F09 | B13 | Nedostatečné upozornění na nestaženou nahrávku bez připojení, přesný průběh nezaznamenán |

## Odložené body

Z 11 neúspěšných kontrol patří dvě v B16 do grafické a koncepční etapy 12D. Zbývá devět funkčních chyb. Původní F10 vlastník po posouzení snímku přeřadil pod G04 jako nedostatek návrhu.

| ID | Popis |
|---|---|
| G01 | Příliš malé informační písmo |
| G02 | Nevhodné umístění tlačítka Zpět v Mixéru |
| G03 | Nežádoucí prázdné plochy |
| G04 | Samostatná koncepce hlavního rozvržení mobilu na šířku |
| N01 | Kontextové zjednodušení možností seskupování nahrávek |

N01 není schváleno k implementaci. Vlastník přesunul závěrečné zápisové testy a zbývající důležité praktické kontroly do 12E. Beta sdílí databázi a úložiště s Alfou a zůstává bez zápisu. Kvůli 12B nevznikne další instalace.
