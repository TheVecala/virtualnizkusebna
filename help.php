<?php require_once __DIR__ . '/config.theme.php'; ?>
<!doctype html>
<html lang="cs" data-theme="<?= site_theme() ?>">
<head>
  <meta charset="utf-8">
<?php require __DIR__.'/php/inc/browser_compat.php'; ?>
<?php require __DIR__.'/php/inc/vz2_identity.php'; ?>

  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Kompletní nápověda k aplikaci Virtuální zkušebna.">
  <title>Nápověda · Virtuální zkušebna</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="css/themes.css?v=<?= filemtime(__DIR__ . '/css/themes.css') ?>">
  <link rel="stylesheet" href="css/help.css?v=<?= filemtime(__DIR__ . '/css/help.css') ?>">
  <script src="js/help.js?v=<?= filemtime(__DIR__ . '/js/help.js') ?>" defer></script>
</head>
<body>
  <a class="skip-link" href="#obsah">Přeskočit na obsah</a>
  <header class="help-header">
    <a class="help-brand" href="index.php"><span>ZKUŠEBNA</span><small>NÁPOVĚDA</small></a>
    <a class="back-link" href="index.php"><i class="ti ti-arrow-left" aria-hidden="true"></i> Zpět do zkušebny</a>
  </header>

 

  <div class="help-layout">
    <aside class="help-nav" aria-label="Obsah nápovědy">
      <strong>Na této stránce</strong>
      <nav>
        <a href="#zacatek" class="active">Začínáme</a>
        <a href="#skladby">Vály</a>
        <a href="#nahravky">Nahrávky</a>
        <a href="#looper">Editor</a>
        <a href="#multitracky">Multitracky</a>
        <a href="#materialy">Text a tabelatura</a>
        <a href="#spoluprace">Spolupráce</a>
        <a href="#offline">Offline režim</a>
        <a href="#zarizeni">Mobil a tablet</a>
        <a href="#faq">Časté otázky</a>
      </nav>
      <div class="nav-tip"><i class="ti ti-bulb"></i><span><b>Tip</b> Nápovědu otevřeš kdykoli z horní nabídky. Nebuď kokot.</span></div>
    </aside>

    <main id="obsah" class="help-content">
      <h1 id="help-title" class="help-panel-title">Jak používat zkušebnu</h1>

      <section id="zacatek" class="help-section searchable">
        <div class="section-heading"><span class="section-icon"><i class="ti ti-rocket"></i></span><div><p>01</p><h2>Začínáme</h2></div></div>
        <p class="lead">Zkušebna drží na jednom místě vály, nahrávky, texty, tabelatury skladeb i domluvu kapely.</p>
        <div class="steps">
          <article><span>1</span><div><h3>Vyberte vál</h3><p>Kliknutím na název v horní liště otevřete katalog. Přepněte mezi Skladbami a Zkouškami; na telefonu slouží i tlačítko <b>Skladby</b> dole.</p></div></article>
          <article><span>2</span><div><h3>Otevřete panel</h3><p>Zvolte Nahrávky, Text, Tabelaturu nebo Diskusi. Obsah patří k vybrané skladbě či zkoušce; Nápady jsou společné pro celou kapelu.</p></div></article>
          <article><span>3</span><div><h3>Začněte poslouchat</h3><p>Spusťte nahrávku běžným přehrávačem, nebo ji otevřete v looperu pro detailní práci s pasážemi.</p></div></article>
        </div>
        <div class="callout"><i class="ti ti-info-circle"></i><p><b>Nevidíte některé tlačítko aktivní?</b> Dostupné akce závisejí na vaší roli. Zamčené tlačítko označuje, že danou změnu může provést člen s vyšším oprávněním, tedy Vecala.</p></div>
      </section>

      <section id="skladby" class="help-section searchable">
        <div class="section-heading"><span class="section-icon"><i class="ti ti-playlist"></i></span><div><p>02</p><h2>Vály</h2></div></div>
        <div class="feature-grid">
          <article><i class="ti ti-square-rounded-plus"></i><h3>Novej vál</h3><p>V katalogu klikněte na <b>+ Nová skladba</b> nebo na vytvoření zkoušky, zadejte název a potvrďte. Vál dostane vlastní prostor pro všechny materiály.</p></article>
          <article><i class="ti ti-arrows-sort"></i><h3>Pořadí</h3><p>Vály můžete v seznamu přetáhnout. Nové pořadí se automaticky uloží celé kapele.</p></article>
          <article><i class="ti ti-metronome"></i><h3>Popisek, tempo a takt</h3><p>Pod názvem skladby zvolte <b>+ Popisek</b> nebo tužku. Uložíte společné poznámky, více temp (např. <b>120 / 132 / 120</b>) a taktů (<b>4/4 + 3/4</b>). Delší popisek lze rozbalit; v katalogu jsou jen drobná BPM.</p></article>
          <article><i class="ti ti-list-details"></i><h3>Kompaktní přehled</h3><p>V hlavním menu otevřete <b>Kompaktní přehled</b>, zvolte předvolbu a <b>Vytvořit výpis</b>. Předvolba <b>Popisky skladeb</b> vypíše popisky, BPM a takty. Další možnosti jsou ve sbaleném <b>Vlastním výběru</b>.</p></article>
          <article><i class="ti ti-pencil"></i><h3>Přejmenování</h3><p>V nabídce skladby zvolte <b>Přejmenovat</b>. Obsah válu zůstane zachován.</p></article>
          <article><i class="ti ti-trash"></i><h3>Smazání</h3><p>Správce může v nabídce zvolit <b>Úplně smazat celek</b>. Mazání je nevratné a odstraní také související soubory.</p></article>
        </div>
      </section>

      <section id="nahravky" class="help-section searchable">
        <div class="section-heading"><span class="section-icon"><i class="ti ti-music"></i></span><div><p>03</p><h2>Nahrávky</h2></div></div>
        <div class="split-copy"><div><h3>Nahrání souboru</h3><p>U vybrané skladby nebo zkoušky zvolte <b>Vložit</b>, vyberte druh Běžná, Vícestopá nebo Příloha a soubory. Potvrďte tlačítkem <b>Nahrát</b>.</p></div><div><h3>Úpravy nahrávky</h3><p>Ve Skladbách rozbalte <b>Správu nahrávek</b> a vybraný soubor. Ve Zkouškách rozbalte položku <b>Celá nahrávka</b>. Její nabídka umožňuje podle vašich práv upravit popisek, přesunout záznam, odstranit audio se zachováním zápisu nebo úplně smazat vlastní nahrávku. Nahrávku propojenou s historií lze odstranit jen se zachováním zápisu.</p></div></div>
        <p><a href="navod-playlist.php">Jak porovnávat nahrávky</a></p>
        <h3 id="matice">Matice zkoušek</h3>
        <p>V hlavním menu otevři <a href="matice.php">Matici</a>. Ve filtru zaškrtni zkoušky a skladby, které chceš zobrazit. Volbou <b>Vše</b> označíš celý seznam a můžeš odškrtnout jednotlivé položky. Výběr se v prohlížeči uloží. Osy prohodíš v záhlaví. Číslo v buňce udává počet pokusů jedné skladby na dané zkoušce. Název rozbalí detail a poznámky, trojúhelník spustí poslech a ikona vlny v rozích otevře Looper. Přednost má dostupný výstřižek. Úsek originálu můžeš zvolit v nabídce u řádku. Vícestopé nahrávky otevřeš v Mixéru.</p>
      </section>

      <section id="looper" class="help-section searchable">
        <div class="section-heading"><span class="section-icon"><i class="ti ti-repeat"></i></span><div><p>04</p><h2>Editor</h2></div></div>
        <p class="lead">Editor je pracovní přehrávač pro rozbor a přesné označování nahrávky.</p>
        <div class="looper-demo" aria-label="Přehled ovládání looperu">
          <div class="demo-wave"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
          <div class="demo-controls"><b><i class="ti ti-player-skip-back"></i><small>začátek</small></b><b><i class="ti ti-rewind-backward-5"></i><small>−5 s</small></b><b class="primary"><i class="ti ti-player-play-filled"></i><small>přehrát</small></b><b><i class="ti ti-rewind-forward-5"></i><small>+5 s</small></b><b><i class="ti ti-repeat"></i><small>smyčka</small></b></div>
        </div>
        <div class="feature-grid three">
          <article><h3>Výběr pasáže</h3><p>Tažením ve zvukové vlně označte úsek. Zapněte smyčku a vybraná část se bude opakovat.</p></article>
          <article><h3>Timestampy</h3><p>K přesnému času přidejte začátek válu, pasáž nebo poznámku. Záznam lze později upravit a exportovat.</p></article>
          <article><h3>Sdílení místa</h3><p>V nabídce Looperu zvolte <b>Sdílet</b> a vyberte například aktuální čas nebo označený rozsah. Příjemce otevře dostupný cíl v pauze.</p></article>
          <article><h3>Přiblížení</h3><p>Tlačítky + a − zvětšete časovou osu a trefte přesný nástup nebo chybu.</p></article>
          <article><h3>Celá obrazovka</h3><p>V nabídce zapněte celou obrazovku pro více prostoru při práci se zvukovou vlnou.</p></article>
          <article><h3>Export</h3><p>Timestampy zkopírujte jako tabulku s vybranými typy, nebo stáhněte všechny do TXT.</p></article>
        </div>
      </section>

      <section id="multitracky" class="help-section searchable">
        <div class="section-heading"><span class="section-icon"><i class="ti ti-adjustments"></i></span><div><p>05</p><h2>Multitracky</h2></div></div>
        <p class="lead">Vícestopé nahrávky patří přímo ke skladbám a zkouškám ve společném katalogu.</p>
        <div class="steps">
          <article><span>1</span><div><h3>Otevření</h3><p>Rozbalte kartu vícestopé nahrávky a zvolte <b>Otevřít Mixér</b>. Mixér se otevře ve společném přehrávači.</p></div></article>
          <article><span>2</span><div><h3>Nahrání</h3><p>Přes <b>Vložit</b> vyberte druh <b>Vícestopá</b> a zdrojové soubory. Stopy připravte se společným začátkem a stejnou vzorkovací frekvencí.</p></div></article>
          <article><span>3</span><div><h3>Mix</h3><p>Přehrávání a časová osa ovládají stopy společně. Posuvníky mění hlasitost jednotlivých stop; <b>S</b> zapíná sólo a <b>M</b> ztlumení.</p></div></article>
        </div>
        <div class="feature-grid">
          <article><h3>Časové značky</h3><p>Zápisy najdete v rozbalené kartě nahrávky. Kliknutí na čas přesune přehrávač na příslušné místo.</p></article>
          <article><h3>Offline kopie</h3><p>V Mixéru lze uložit celou sadu stop do prohlížeče. Počkejte na dokončení; seznam a společné úpravy nadále potřebují připojení.</p></article>
          <article><h3>Odstranění audia</h3><p>Volba <b>Odstranit audio, zachovat zápis</b> ponechá popisek a časové značky. Lokální kopie lze spravovat samostatně přes horní nabídku.</p></article>
          <article><h3>Diskuse a nápady</h3><p>Diskuse patří k vybrané skladbě či zkoušce. Nápady jsou společné celé kapele.</p></article>
        </div>
      </section>

      <section id="materialy" class="help-section searchable">
        <div class="section-heading"><span class="section-icon"><i class="ti ti-file-music"></i></span><div><p>06</p><h2>Text a tabelatura</h2></div></div>
        <div class="split-copy"><div><h3>Text / akordy</h3><p>Panel Text obsahuje společný dokument k vybrané skladbě či zkoušce. Uložení vytváří verzi se jménem autora; dostupná je také historie dokumentu.</p></div><div><h3>Tabelatura</h3><p>U skladeb slouží panel Tabelatura pro strukturu, sekce, takty a tabulaturu. Tabelaturu upravujte jejím editorem a změny uložte.</p></div></div>
      </section>

      <section id="spoluprace" class="help-section searchable">
        <div class="section-heading"><span class="section-icon"><i class="ti ti-users"></i></span><div><p>07</p><h2>Spolupráce</h2></div></div>
        <div class="feature-grid">
          <article><i class="ti ti-message-circle"></i><h3>Diskuse</h3><p>Patří k aktuální skladbě nebo zkoušce. Hodí se pro aranže, úkoly i domluvu před další zkouškou.</p></article>
          <article><i class="ti ti-bulb"></i><h3>Nápady</h3><p>Jsou viditelné celé kapele napříč vály, zkouškami i multitracky. Přidejte text; autor se převezme z přihlášeného účtu.</p></article>
          <article><i class="ti ti-link"></i><h3>Přímý odkaz</h3><p>Sdílejte konkrétní nahrávku a čas z looperu. Příjemce se po přihlášení dostane rovnou na místo.</p></article>
          <article><i class="ti ti-lock"></i><h3>Role a práva</h3><p>Úpravy, nahrávání a mazání mohou být omezené rolí. S požadavkem na změnu práv se obraťte na správce kapely.</p></article>
        </div>
      </section>

      <section id="offline" class="help-section searchable">
        <div class="section-heading"><span class="section-icon"><i class="ti ti-wifi-off"></i></span><div><p>08</p><h2>Offline nahrávky</h2></div></div>
        <ol class="number-list"><li><b>Otevřete nahrávku v editoru.</b><span>V jeho nabídce zvolte „Podržet v zařízení“.</span></li><li><b>Počkejte na dokončení.</b><span>Nezavírejte stránku, dokud aplikace nepotvrdí uložení.</span></li><li><b>Spravujte úložiště.</b><span>V horní nabídce přes „Správa souborů v zařízení“ odstraníte jednotlivé kopie nebo vše.</span></li></ol>
        <p>Zelená tečka u názvu označuje kopii v zařízení, červená zdroj na webu. Dutá červená tečka označuje částečně uloženou vícestopou sadu. Stejné barvy na tlačítku Přehrát ukazují, odkud přehrávač bere zvuk.</p>
        <p>U <a href="#multitracky">Multitracků</a> použijte tlačítko <b>Podržet v zařízení</b> přímo v jejich přehrávači. Ukládá se celá sada stop.</p>
        <div class="callout"><i class="ti ti-device-mobile"></i><p>Offline kopie zůstává pouze v tomto prohlížeči a zařízení. Soukromý režim nebo vymazání dat webu ji může odstranit.</p></div>
      </section>

      <section id="zarizeni" class="help-section searchable">
        <div class="section-heading"><span class="section-icon"><i class="ti ti-devices"></i></span><div><p>09</p><h2>Mobil a tablet</h2></div></div>
        <div class="device-cards"><article><i class="ti ti-device-mobile"></i><div><h3>Telefon</h3><p>Spodní lišta přepíná vždy jeden panel. Seznam skladeb se vysune samostatně.</p></div></article><article><i class="ti ti-device-tablet"></i><div><h3>Tablet</h3><p>Dvě poloviny obrazovky můžete nezávisle přepínat — třeba nahrávky vlevo a text vpravo.</p></div></article><article><i class="ti ti-device-desktop"></i><div><h3>Počítač</h3><p>Panely se zobrazují vedle sebe. Katalog otevřete kliknutím na název skladby nebo zkoušky v horní liště.</p></div></article></div>
      </section>

      <section id="faq" class="help-section searchable">
        <div class="section-heading"><span class="section-icon"><i class="ti ti-help"></i></span><div><p>10</p><h2>Časté otázky</h2></div></div>
        <div class="faq-list">
		  <details><summary>Jsem opravdu takový kokot?<i class="ti ti-chevron-down"></i></summary><p>Ano, ale dá se na tom pracovat.</p></details>
          <details><summary>Proč nemohu něco upravit nebo smazat?<i class="ti ti-chevron-down"></i></summary><p>Akce je omezená vaší uživatelskou rolí. Zamčené tlačítko se dá zobrazit, ale změnu musí provést oprávněný člen nebo správce. Nebo jsi kokot.</p></details>
          <details><summary>Proč se nahrávka nenačte?<i class="ti ti-chevron-down"></i></summary><p>Zkontrolujte připojení, obnovte stránku a zkuste soubor znovu. U velké nahrávky může vytvoření zvukové vlny chvíli trvat, jsi netrpělivý jako mladý kokot.</p></details>
          <details><summary>Kde najdu své offline soubory?<i class="ti ti-chevron-down"></i></summary><p>V horní nabídce klikněte na „Správa souborů v zařízení“. Otevře se přehled uložených nahrávek včetně velikosti.</p></details>
          <details><summary>Co se stane po smazání skladby?<i class="ti ti-chevron-down"></i></summary><p>Smaže se vál i jeho uložené materiály. Tato operace je nevratná, proto potvrzení čtěte pečlivě a nebuďte kokot, co si něco důležitího smaže.</p></details>
          <details><summary>Jak pošlu spoluhráči přesné místo nahrávky?<i class="ti ti-chevron-down"></i></summary><p>Přesuňte looper na požadovaný čas, otevřete jeho nabídku, zvolte kopírování odkazu a odkaz odešlete.</p></details>
        </div>
      </section>
 
	   <a href="index.php" data-help-close><i class="ti ti-arrow-left"></i> Zpět do aplikace</a>
    </main>
  </div>
  <footer><span>Virtuální zkušebna</span><a href="#help-title">Nahoru <i class="ti ti-arrow-up"></i></a></footer>
</body>
</html>
