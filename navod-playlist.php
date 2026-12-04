<?php
declare(strict_types=1);
require_once __DIR__.'/config.theme.php';
?>
<!doctype html>
<html lang="cs" data-theme="<?= site_theme() ?>">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Jak naladit playlist · Zkušebna DK!</title>
    <?php foreach (['themes', 'vz2-segments', 'playlist-guide'] as $name): ?>
    <link rel="stylesheet" href="css/<?= $name ?>.css?v=<?= filemtime(__DIR__.'/css/'.$name.'.css') ?>">
    <?php endforeach; ?>
</head>
<body class="segments-page playlist-guide">
<header class="segments-topbar">
    <a class="segments-brand" href="index.php?v=2">ZKUŠEBNA DK!</a>
    <nav aria-label="Navigace"><a href="nejlepsi.php">Otevřít Ladění playlistu</a></nav>
</header>
<main>
    <h1>Jak naladit playlist</h1>
    <p class="guide-intro">Návod je dostupný bez přihlášení. Pro poslech nebo změnu výběru otevři <a href="nejlepsi.php">Ladění playlistu</a> a přihlas se.</p>
    <nav class="guide-contents" aria-label="Obsah návodu">
        <ul>
            <li><a href="#prvni-vyber">Vybrat nahrávku skladby</a></li>
            <li><a href="#poradi-skladeb">Seřadit skladby v playlistu</a></li>
            <li><a href="#prehled">Přepínat playlisty</a></li>
            <li><a href="#potize">Co dělat, když něco chybí</a></li>
        </ul>
    </nav>

    <section id="zacatek">
        <h2>Nejdřív se zorientuj</h2>
        <dl class="guide-terms">
            <dt>Pořadí nahrávek jedné skladby</dt>
            <dd>Určuje, <strong>které zahrání skladby uslyšíš</strong>. V ukázce má Ondřej první Pokus 2 a Martin Pokus 1.</dd>
            <dt>Pořadí skladeb v playlistu</dt>
            <dd>Určuje, <strong>v jakém sledu skladby uvidíš</strong>. Ondřej si může dát Druhou skladbu na první místo.</dd>
        </dl>
        <p>Radek si v ukázce vybral výstřižek. Dušanův výběr je zatím prázdný, proto u něj vidíš <strong>Bez výběru nahrávky</strong>. Snímky používají zkušební data.</p>
    </section>

    <section id="prvni-vyber">
        <h2>Vybrat nahrávku skladby</h2>
        <ol>
            <li>V přehledu klikni na název skladby. Otevře se detail s výběry všech muzikantů.</li>
            <li>Najdi oddíl se svým jménem a klikni na <strong>Upravit pořadí</strong>. Ondřej v ukázce otevře oddíl <strong>Výběr nejlepší nahrávky podle: Ondřej</strong>.</li>
        </ol>
        <figure>
            <a href="meat/navod-playlist/detail-skladby.png" aria-label="Zvětšit ukázku detailu skladby"><img src="meat/navod-playlist/detail-skladby.png" width="1054" height="339" loading="lazy" alt="Detail Ukázkové skladby s osobními výběry a společným výběrem. V záhlaví Ondřejova výběru je tlačítko Upravit pořadí."></a>
            <figcaption>V detailu skladby najdeš osobní výběry i Dohodnuté pořadí.</figcaption>
        </figure>
        <ol start="3">
            <li>V části <strong>Zahrání k přidání</strong> si pokusy pusť tlačítkem <strong>Přehrát</strong>. Název zkoušky a číslo pokusu pomůžou rozlišit více zahrání z jednoho souboru.</li>
            <li>Klikni na <strong>Přidat</strong> u nahrávky, která se ti líbí. Přesune se do části <strong>Vybraná zahrání</strong>.</li>
            <li>Šipkami ↑ a ↓ dej nejlepší nahrávku na první místo. Další verze si můžeš nechat níž. Tlačítko × odebere zahrání z výběru.</li>
            <li>Stiskni <strong>Uložit pořadí</strong> a potom <strong>Zpět na playlist</strong>. V tvém výběru se u skladby zobrazí nahrávka z prvního místa.</li>
        </ol>
        <figure>
            <img src="meat/navod-playlist/vyber-nahravky.png" width="356" height="422" loading="lazy" alt="Okno osobního výběru Ondřeje s Pokusem 2 na prvním místě, dalším zahráním k přidání a tlačítkem Uložit pořadí nahoře.">
            <figcaption>Pokus 2 je mezi vybranými první. Další pokusy můžeš přidat níž a srovnat si je poslechem.</figcaption>
        </figure>
        <h3>Společný výběr kapely</h3>
        <p>V oddílu <strong>Dohodnuté pořadí</strong> funguje úprava stejně. Po domluvě kapely dej společně vybranou nahrávku na první místo a ulož pořadí.</p>
    </section>

    <section id="poradi-skladeb">
        <h2>Seřadit skladby v playlistu</h2>
        <ol>
            <li>V přehledu klikni na <strong>Změnit pořadí podle mne</strong>. V nadpisu editoru uvidíš své jméno.</li>
            <li>Šipkami ↑ a ↓ přesouvej skladby o jedno místo. V ukázce Ondřej posunul Druhou skladbu na číslo 1.</li>
            <li>Klikni na <strong>Uložit pořadí skladeb</strong>. Přehled se otevře v tvém novém pořadí.</li>
        </ol>
        <figure>
            <img src="meat/navod-playlist/poradi-skladeb.png" width="366" height="233" loading="lazy" alt="Ondřejův editor pořadí skladeb se třemi položkami, šipkami a tlačítkem Uložit pořadí skladeb.">
            <figcaption>Ondřej přesunul Druhou skladbu před Ukázkovou skladbu. Název editoru ukazuje, komu pořadí patří.</figcaption>
        </figure>
    </section>

    <section id="prehled">
        <h2>Přepínat playlisty</h2>
        <ul>
            <li><strong>Na počítači</strong> mění nabídka <strong>Pořadí skladeb</strong> řazení skladeb podle vybraného jména. Nahrávku konkrétního muzikanta si pusť v jeho sloupci. V úzkém okně můžeš tabulku posunout do strany.</li>
            <li><strong>Na mobilu</strong> nabídka <strong>Výběr podle:</strong> mění pořadí skladeb i to, čí nahrávky uvidíš. <strong>Všichni</strong> zobrazí všechny výběry. <strong>Dohodnuté pořadí</strong> zobrazí společné nahrávky.</li>
            <li><strong>Původní pořadí</strong> seřadí skladby podle katalogu. Na mobilu u nich ukáže společné nahrávky.</li>
        </ul>
        <figure>
            <a href="meat/navod-playlist/prehled.png" aria-label="Zvětšit ukázku přehledu playlistu"><img src="meat/navod-playlist/prehled.png" width="1054" height="254" loading="lazy" alt="Přehled playlistu na počítači s nabídkou Pořadí skladeb a sloupci Dušan, Martin, Ondřej, Radek a Dohodnuté pořadí."></a>
            <figcaption>Kliknutím obrázek zvětšíš.</figcaption>
        </figure>
    </section>

    <section id="potize">
        <h2>Co dělat, když něco chybí</h2>
        <dl class="guide-terms">
            <dt>V playlistu vidím „Bez výběru nahrávky“.</dt>
            <dd>Otevři detail skladby a u svého jména se podívej, která zahrání jsou k dispozici.</dd>
            <dt>U jména nevidím „Upravit pořadí“.</dt>
            <dd>Otevři svůj oddíl. Tlačítko uvidíš jako přihlášený muzikant s oprávněním k úpravám, pokud má skladba alespoň jedno zahrání.</dd>
            <dt>Tlačítko „Uložit pořadí“ je šedé.</dt>
            <dd>Tlačítko se zpřístupní, jakmile upravíš výběr nebo pořadí.</dd>
            <dt>Po uložení slyším jinou nahrávku, než čekám.</dt>
            <dd>Zkontroluj jméno v nabídce na mobilu nebo sloupec na počítači. V detailu skladby ověř první místo příslušného výběru.</dd>
        </dl>
    </section>
    <p><a class="guide-open" href="nejlepsi.php">Otevřít Ladění playlistu</a></p>
</main>
</body>
</html>
