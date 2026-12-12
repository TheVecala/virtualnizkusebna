# Kompatibilita prohlížečů

Základ úpravy: commit `a8959a56`. Všechny HTML stránky PHP včetně přihlášení
načítají `php/inc/browser_compat.php`. Přesměrování (`hrani.php`, `nejlepsi.php`)
přebírají podporu cílové stránky. Statické chybové/maintenance stránky nepotřebují
JavaScriptové náhrady.

První odložený skript `js/browser-compat.js` se spustí před aplikačními skripty,
ale neblokuje vykreslení úvodní obrazovky. Je napsaný v ES5 a používá detekci
funkcí, nikoli název prohlížeče. Doplní pouze chybějící API:

- `Array.at`, `structuredClone` (včetně cyklů, Map, Date a binárních dat),
  `Promise.allSettled` z core-js;
- `replaceChildren`, posluchače změn `matchMedia`, rušení posluchačů přes
  `AbortSignal`;
- dialogy z dialog-polyfill včetně Escape, cancel, formulářů, zaměření a
  návratu fokusu. Registrace funguje i pro dialog vytvořený a otevřený ve
  stejném průchodu JavaScriptu. Modální dialog se dočasně přesune pod body,
  aby nebyl skrytý uvnitř vrstvy rodiče; nemodální editor zůstává na místě.

CSS používá `--vz2-vh`: moderní prohlížeče dostanou `1dvh`, starší výšku okna
aktualizovanou při resize/orientaci. Funguje i uvnitř záložních hodnot `var()`.
Pozicování má ekvivalenty `top/right/bottom/left` pro starší podporu `inset`,
barvy mají základ před `color-mix` a rozostření prefix WebKit. Samostatné úseky
mají nezávislé odemykání scrollování i bez selektoru `:has`.

Aplikační syntaxe zůstává ES2020 (optional chaining a nullish coalescing),
nikoli úplný přepis aplikace do ES5. Cílem jsou starší prohlížeče s touto
syntaxí a Fetch/AbortController/ResizeObserver, zejména Safari 13.1–15.x.
Ještě starší prohlížeč dostane viditelné upozornění místo zakryté stránky.
Funkce závislé na nativních možnostech zařízení (kodeky, offline úložiště,
clipboard) mají nadále své vlastní limity. Vzhled některých doplňkových
pravidel `:has`, `:is` nebo flex gap se může na nejstarších verzích lišit.
Toto není deklarace plné podpory IE ani všech historických verzí Safari.

Sestavení a kontrola:

```sh
npm ci --prefix _pomocne/tools/browser-compat
node _pomocne/tools/browser-compat/build.js
node _pomocne/tools/browser-compat/check.js
node _pomocne/tests/browser_compat.browser.test.js
node _pomocne/tests/vz2_boot.browser.test.js
```

Browser testy vyžadují Playwright dostupný přes `node_modules` nebo `NODE_PATH`;
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` může ukazovat na místní Chromium/Edge.
Testy odebírají konkrétní API a ověřují nativní i náhradní chování, dynamické
dialogy, cancel, focus, formuláře, zrušení posluchačů, viewport i start celé
aplikace s izolovanými odpověďmi API. Simulace v Edge nenahrazuje ověření
na fyzickém iPhonu nebo ve starém Safari. PHP/MySQL se těmito testy nespouští.

Nasazují se také vygenerované JS/CSS a `js/browser-compat.LICENSE.txt`.
Node ani npm nejsou na hostingu potřeba; knihovny se nestahují z CDN.
Zdroje knihoven: [core-js](https://github.com/zloirock/core-js) a
[dialog-polyfill](https://github.com/GoogleChrome/dialog-polyfill).

## Ověření 9. 12. 2026

Prošly kontroly syntaxe a zapojení stránek, `browser_compat.browser.test.js`,
`vz2_boot.browser.test.js`, `vz2_annotation_editor.browser.test.js`,
`vz2_note_editor.browser.test.js`, `vz2_bar_detail.test.js` a
`vz2_song_map.test.js`. Browser testy běžely v místním Edge přes Playwright.
Závislosti sestavení po aktualizaci hlásily při npm audit nula zranitelností.

`vz2_looper_drawer.browser.test.js` selhává na řádku 60 při kontrole, že
všechna tlačítka leží uvnitř šířky viewportu. Stejné selhání bylo reprodukováno
v oddělené čisté kopii `a8959a56`; nejde o novou regresi této úpravy.
Skutečné staré Safari ani PHP/MySQL nebyly v tomto prostředí spuštěny.
