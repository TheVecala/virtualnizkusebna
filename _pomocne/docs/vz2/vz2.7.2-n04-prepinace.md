# VZ2.7.2 · N04 · Jednotný styl přepínačů

## Preferovaný standard

Pro dvoustavové funkce s okamžitým účinkem používej tlačítko `vz-switch` ze společného souboru `css/themes.css`. Popisek pojmenovává zapínanou funkci a je součástí ovládací plochy.

```html
<button type="button" class="vz-switch" role="switch" aria-checked="false">
    <span>Popis funkce</span>
</button>
```

- Stav odvoď ze skutečné hodnoty funkce. Nastav atribut `aria-checked` na `true` nebo `false`. Při nedostupnosti použij nativní `disabled`.
- Na tlačítku obsluž událost click. Enter a mezerník ji vyvolají automaticky. Zachovej viditelné zvýraznění fokusu a stejný popisek v obou stavech.
- Tmavě šedý ovál s kolečkem vlevo znamená vypnuto. Olivová s kolečkem vpravo znamená zapnuto. Velikost oválu je 34 × 18 px, kolečka 14 px a dotyková plocha je vysoká alespoň 40 px. Přechod trvá 150 ms a respektuje omezení pohybu v systému.
- Rozměry a barvy upravuj centrálně v proměnných společného stylu. Rozložení konkrétní lišty může určit umístění a zalomení popisku.

## První použití v režimu Simple mode

Výchozí commit 59be420 na větvi vz2.7.2-2a. Zapnutý stav odpovídá otevřenému výběru zkoušky nebo přehrávači rychlého poslechu. Oba dialogy přebírají tlačítko z hlavní lišty bez jeho ID. Změny otevření dialogů synchronizují stav i při přímém odkazu a zavření klávesou Escape. Vypnutí využívá původní zavření přehrávače a vrací fokus do lišty. Ostatní přepínače se nemění.

## Kontrola

Chromium s testovacími daty, bez fyzických telefonů. V šířkách 320, 390, 768, 844, 1024 a 1440 px byl ovladač v liště i výběru přibližně 78 × 40 px bez překrytí okolních prvků. Původní šířka na 320px telefonu byla 104 px a na počítači 92 px. Popisek je proto na dvou řádcích.

Testy vz2_workspaces (--stage-one) a vz2_listening kontrolují kliknutí na text, mezerník, Enter, indikaci obou stavů, návrat z přehrávače i rozměry rozhraní v obou orientacích. Kontrola PHP, JavaScriptu a české nápovědy proběhla bez chyb.
