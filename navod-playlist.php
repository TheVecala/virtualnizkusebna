<?php
declare(strict_types=1);
require_once __DIR__.'/config.theme.php';
?>
<!doctype html>
<html lang="cs" data-theme="<?= site_theme() ?>">
<head>
    <meta charset="utf-8">
<?php require __DIR__.'/php/inc/browser_compat.php'; ?>
<?php require __DIR__.'/php/inc/vz2_identity.php'; ?>

    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Jak porovnávat nahrávky · Zkušebna DK!</title>
    <?php foreach (['themes', 'vz2-segments', 'playlist-guide'] as $name): ?>
    <link rel="stylesheet" href="css/<?= $name ?>.css?v=<?= filemtime(__DIR__.'/css/'.$name.'.css') ?>">
    <?php endforeach; ?>
</head>
<body class="segments-page playlist-guide">
<header class="segments-topbar">
    <a class="segments-brand" href="index.php?v=2">ZKUŠEBNA DK!</a>
    <nav aria-label="Navigace"><a href="srovnavac.php">Otevřít Porovnávač nahrávek</a></nav>
</header>
<main>
    <h1>Jak porovnávat nahrávky</h1>
    <p class="guide-intro">Návod je dostupný bez přihlášení. Pro poslech nebo změnu výběru otevři <a href="srovnavac.php">Porovnávač nahrávek</a> a přihlas se.</p>
    <nav class="guide-contents" aria-label="Obsah návodu">
        <ul>
            <li><a href="#prvni-vyber">Vybrat nahrávku skladby</a></li>
            <li><a href="#prehled">Prohlížet výběry nahrávek</a></li>
            <li><a href="#potize">Co dělat, když něco chybí</a></li>
        </ul>
    </nav>

    <section id="zacatek">
        <h2>Nejdřív se zorientuj</h2>
        <dl class="guide-terms">
            <dt>Pořadí nahrávek jedné skladby</dt>
            <dd>Určuje, <strong>kterou nahrávku skladby uslyšíš</strong>. V ukázce má Ondřej první Pokus 2 a Martin Pokus 1.</dd>
        </dl>
        <p>Radek si v ukázce vybral výstřižek. Dušanův výběr je zatím prázdný, proto u něj vidíš <strong>Bez výběru nahrávky</strong>. Snímky používají zkušební data.</p>
    </section>

    <section id="prvni-vyber">
        <h2>Vybrat nahrávku skladby</h2>
        <ol>
            <li>V přehledu klikni na název skladby. Otevře se detail s výběry členů kapely.</li>
            <li>Najdi oddíl se svým jménem a klikni na <strong>Upravit pořadí</strong>. Ondřej v ukázce otevře oddíl <strong>Výběr nejlepší nahrávky podle: Ondřej</strong>.</li>
        </ol>

        <ol start="3">
            <li>V části <strong>Nahrávky k přidání</strong> si pokusy pusť tlačítkem <strong>Přehrát</strong>. Název zkoušky a číslo pokusu pomůžou rozlišit více pokusů z jednoho souboru.</li>
            <li>Klikni na <strong>Přidat</strong> u nahrávky, která se ti líbí. Přesune se do části <strong>Vybrané nahrávky</strong>.</li>
            <li>Šipkami ↑ a ↓ dej nejlepší nahrávku na první místo. Další verze si můžeš nechat níž. Tlačítko × odebere nahrávku z výběru.</li>
            <li>Stiskni <strong>Uložit pořadí</strong> a potom <strong>Zpět na přehled</strong>. V tvém výběru se u skladby zobrazí nahrávka z prvního místa.</li>
        </ol>
        <figure>
            <img src="meat/navod-playlist/vyber-nahravky.png" width="356" height="422" loading="lazy" alt="Okno osobního výběru Ondřeje s Pokusem 2 na prvním místě, dalším pokusem k přidání a tlačítkem Uložit pořadí nahoře.">
            <figcaption>Pokus 2 je mezi vybranými první. Další pokusy můžeš přidat níž a srovnat si je poslechem.</figcaption>
        </figure>
    </section>

    <section id="prehled">
        <h2>Prohlížet výběry nahrávek</h2>
        <ul>
            <li><strong>Na počítači</strong> vidíš výběry muzikantů ve sloupcích. Nahrávku si pusť v příslušném sloupci; tabulku lze posunout do strany.</li>
            <li><strong>Na mobilu</strong> nabídka <strong>Výběr podle:</strong> mění pouze to, čí nahrávky uvidíš. Vybrat lze pouze konkrétního člena kapely.</li>
            <li>Skladby jsou vždy v pořadí katalogu. Porovnávač mění výběr a pořadí nahrávek uvnitř jedné skladby, nikoli pořadí skladeb.</li>
        </ul>
    </section>

    <section id="potize">
        <h2>Co dělat, když něco chybí</h2>
        <dl class="guide-terms">
            <dt>V přehledu vidím „Bez výběru nahrávky“.</dt>
            <dd>Otevři detail skladby a u svého jména se podívej, které nahrávky jsou k dispozici.</dd>
            <dt>U jména nevidím „Upravit pořadí“.</dt>
            <dd>Otevři svůj oddíl. Tlačítko uvidíš jako přihlášený muzikant s oprávněním k úpravám, pokud má skladba alespoň jednu nahrávku.</dd>
            <dt>Tlačítko „Uložit pořadí“ je šedé.</dt>
            <dd>Tlačítko se zpřístupní, jakmile upravíš výběr nebo pořadí.</dd>
            <dt>Po uložení slyším jinou nahrávku, než čekám.</dt>
            <dd>Zkontroluj jméno v nabídce na mobilu nebo sloupec na počítači. V detailu skladby ověř první místo příslušného výběru.</dd>
        </dl>
    </section>
    <p><a class="guide-open" href="srovnavac.php">Otevřít Porovnávač nahrávek</a></p>
</main>
</body>
</html>
