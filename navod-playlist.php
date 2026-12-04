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
    <p class="guide-intro">Návod si můžeš přečíst bez přihlášení. Až si budeš chtít něco přehrát nebo změnit, otevři <a href="nejlepsi.php">Ladění playlistu</a> a přihlas se do Zkušebny. Po přihlášení se otevře přehled skladeb.</p>
    <nav class="guide-contents" aria-label="Obsah návodu">
        <ul>
            <li><a href="#prvni-vyber">Vybrat nahrávku skladby</a></li>
            <li><a href="#chybi-nahravka">Doplnit chybějící zahrání</a></li>
            <li><a href="#poradi-skladeb">Seřadit skladby v playlistu</a></li>
            <li><a href="#prehled">Přepínat playlisty</a></li>
            <li><a href="#potize">Co dělat, když něco chybí</a></li>
        </ul>
    </nav>

    <section id="zacatek">
        <h2>Nejdřív se zorientuj</h2>
        <dl class="guide-terms">
            <dt>Pořadí nahrávek jedné skladby</dt>
            <dd>Rozhoduje, <strong>které zahrání skladby uslyšíš</strong>. Pokud Ondřej dá na první místo Pokus 2 a Martin Pokus 1, každý ve svém výběru uslyší jinou nahrávku téže skladby.</dd>
            <dt>Pořadí skladeb v playlistu</dt>
            <dd>Rozhoduje, <strong>která skladba je první v seznamu</strong>. Pokud Ondřej přesune Druhou skladbu na první místo, změní tím pořadí skladeb ve svém playlistu.</dd>
        </dl>
        <p>V příkladu má Radek na prvním místě samostatný výstřižek. Dušan zatím žádnou nahrávku nevybral, proto u něj uvidíš <strong>Bez výběru nahrávky</strong>. Pod <strong>Dohodnutým pořadím</strong> je společný výběr kapely. Všechny snímky v návodu používají zkušební skladby a nahrávky.</p>
    </section>

    <section id="prvni-vyber">
        <h2>Vybrat nahrávku skladby</h2>
        <p>V ukázce chce Ondřej pro Ukázkovou skladbu použít druhý pokus z jedné zkoušky.</p>
        <ol>
            <li><strong>Otevři detail skladby.</strong> V Ladění playlistu klikni na název skladby. Tím se otevře stránka s výběry jednotlivých muzikantů. Tlačítko přehrávání v řádku slouží k poslechu aktuální nahrávky.</li>
            <li><strong>Otevři svůj výběr.</strong> Pod názvem skladby najdi oddíl se svým jménem. Ondřej najde <strong>Výběr nejlepší nahrávky podle: Ondřej</strong> a stiskne v něm <strong>Upravit pořadí</strong>. Svoje tlačítko hledej ve stejném oddílu i tehdy, když je v něm právě napsáno <strong>Bez výběru nahrávky</strong>.</li>
        </ol>
        <figure>
            <a href="meat/navod-playlist/detail-skladby.png" aria-label="Zvětšit ukázku detailu skladby"><img src="meat/navod-playlist/detail-skladby.png" width="1054" height="339" loading="lazy" alt="Detail Ukázkové skladby s osobními výběry a společným výběrem. V záhlaví Ondřejova výběru je tlačítko Upravit pořadí."></a>
            <figcaption>V detailu skladby má každý vlastní oddíl. Pro úpravu otevři ten se svým jménem.</figcaption>
        </figure>
        <ol start="3">
            <li><strong>Najdi a poslechni si pokus.</strong> Otevřené okno má část <strong>Vybraná zahrání</strong> a část <strong>Zahrání k přidání</strong>. U každé položky je zkouška, případně číslo pokusu, popisek a soubor. V ukázce pocházejí Pokus 1 i Pokus 2 z téže nahrávky. Tlačítkem <strong>Přehrát</strong> si poslechni každý zvlášť. Na mobilu se po stisku rozbalí přehrávač.</li>
            <li><strong>Přidej nahrávku mezi vybrané.</strong> Klikni na <strong>Přidat</strong> u požadovaného pokusu. Řádek se přesune ze <strong>Zahrání k přidání</strong> do <strong>Vybraných zahrání</strong>. Pokud už je požadovaný pokus mezi vybranými, můžeš rovnou upravit jeho místo.</li>
            <li><strong>Dej nejlepší nahrávku na první místo.</strong> Šipka ↑ posune zahrání výš a šipka ↓ níž. Na prvním místě má Ondřej v ukázce Pokus 2. Další verze si může nechat níž pro porovnání. Tlačítko × vrátí položku mezi zahrání k přidání.</li>
            <li><strong>Ulož změnu a zkontroluj výsledek.</strong> Nahoře v okně stiskni <strong>Uložit pořadí</strong>. Po uložení se okno zavře a první pokus uvidíš ve svém oddílu. Pak klikni na <strong>Zpět na playlist</strong> a zkontroluj svůj sloupec na počítači nebo vyber své jméno na mobilu. U skladby se ukáže právě zahrání z prvního místa.</li>
        </ol>
        <figure>
            <img src="meat/navod-playlist/vyber-nahravky.png" width="356" height="422" loading="lazy" alt="Okno osobního výběru Ondřeje s Pokusem 2 na prvním místě, dalším zahráním k přidání a tlačítkem Uložit pořadí nahoře.">
            <figcaption>Pokus 2 je mezi vybranými první. Další pokusy můžeš přidat níž a srovnat si je poslechem.</figcaption>
        </figure>
        <h3>Když chce kapela vybrat nahrávku společně</h3>
        <p>V detailu téže skladby otevři oddíl <strong>Dohodnuté pořadí</strong> a klikni na jeho <strong>Upravit pořadí</strong>. Po domluvě dej společně zvolený pokus na první místo a ulož ho. Při zobrazení společného výběru se přehraje nahrávka z prvního místa tohoto oddílu. Osobní výběry slouží každému muzikantovi zvlášť.</p>
    </section>

    <section id="chybi-nahravka">
        <h2>Doplnit chybějící zahrání</h2>
        <p>Pokud požadovanou nahrávku vidíš ve Zkušebně, ale chybí mezi zahráními k přidání, začni tím, že ji propojíš se správnou skladbou a zkouškou. Vyber postup podle toho, jak nahrávku máš uloženou.</p>
        <h3>Skladba je v dlouhé nahrávce zkoušky</h3>
        <ol>
            <li>V katalogu Zkušebny přepni na zkoušky a vyber tu, ze které zahrání pochází. V panelu <strong>Nahrávky</strong> otevři soubor v looperu.</li>
            <li>Najdi v nahrávce místo, kde skladba začíná. Otevři <strong>Přidat značku</strong> a zvol <strong>Pokus</strong>. Na telefonu má looper přímo tlačítko <strong>skladba</strong>. Otevře se editor <strong>Nový úsek</strong>.</li>
            <li>Pro nastavení hranic použij <strong>vložit začátek</strong> ve chvíli, kdy přehrávač stojí na začátku skladby. Pak přejdi na místo po doznění posledního tónu a stiskni <strong>vložit konec</strong>. Časy můžeš upravit i kliknutím na zobrazený začátek nebo konec.</li>
            <li>V nabídce <strong>skladba</strong> vyber správný název z katalogu, třeba <strong>Ukázková skladba</strong>. Přidej srozumitelný popisek, například „Celý průchod“, a stiskni <strong>uložit</strong>. Když je vyplněný začátek, konec i skladba, dokončený pokus se objeví v <strong>Matici zkoušek</strong> a v Ladění playlistu.</li>
        </ol>
        <figure>
            <img src="meat/navod-playlist/novy-usek.png" width="390" height="515" loading="lazy" alt="Editor Nový úsek s vyplněnými časy začátku a konce, přiřazenou skladbou a tlačítkem uložit.">
            <figcaption>Před uložením zkontroluj oba časy a přiřazenou skladbu. V ukázce zahrání začíná ve 12:14 a končí v 15:25.</figcaption>
        </figure>
        <h3>Máš hotový výstřižek jako soubor</h3>
        <ol>
            <li>V katalogu vyber skladbu. V jejím panelu <strong>Nahrávky</strong> klikni na <strong>Vložit soubor</strong>, nech typ <strong>Běžná</strong>, vyber soubor a klikni na <strong>Nahrát</strong>. Počkej, až se nahrávka objeví v seznamu.</li>
            <li>Otevři <strong>Matici</strong>. Najdi buňku, kde se protíná název skladby s názvem zkoušky, ze které výstřižek pochází. Kliknutím otevři seznam zahrání v buňce.</li>
            <li>Pokud má být výstřižek samostatným zahráním, klikni na <strong>Zařadit existující úsek nebo výstřižek</strong>. U správného souboru stiskni <strong>Přidat</strong> a ověř, že se objevil v buňce.</li>
            <li>Pokud výstřižek patří k už označenému pokusu, otevři detail toho pokusu v Matici. V části připojeného výstřižku vyber soubor a potvrď <strong>Připojit výstřižek</strong>. Při přehrávání tohoto pokusu pak aplikace použije připojený výstřižek.</li>
            <li>Vrať se do <a href="nejlepsi.php">Ladění playlistu</a> a otevři skladbu. Nové zahrání můžeš přidat do výběru nebo si ověřit, že připojený výstřižek hraje u pokusu, který už je vybraný.</li>
        </ol>
    </section>

    <section id="poradi-skladeb">
        <h2>Seřadit skladby v playlistu</h2>
        <ol>
            <li>Vrať se do přehledu přes <strong>Zpět na playlist</strong>. Na přehledu klikni na <strong>Změnit pořadí podle mne</strong>.</li>
            <li>V nadpisu editoru zkontroluj jméno. Ondřej uvidí <strong>Pořadí skladeb podle: Ondřej</strong>. Pod ním je seznam skladeb v jeho současném pořadí.</li>
            <li>U skladby, kterou chceš mít dřív, klikni na ↑. U skladby, kterou chceš mít později, klikni na ↓. Každý stisk posune skladbu o jedno místo. Ondřej přesune Druhou skladbu nahoru a v seznamu u ní uvidí číslo 1.</li>
            <li>Potvrď přes <strong>Uložit pořadí skladeb</strong>. Až se přehled otevře v tvém pořadí, zkontroluj první dvě skladby. Pokud chceš rozepsané přesuny zahodit, místo uložení zvol <strong>Zrušit úpravy</strong>.</li>
        </ol>
        <figure>
            <img src="meat/navod-playlist/poradi-skladeb.png" width="366" height="233" loading="lazy" alt="Ondřejův editor pořadí skladeb se třemi položkami, šipkami a tlačítkem Uložit pořadí skladeb.">
            <figcaption>Ondřej přesunul Druhou skladbu před Ukázkovou skladbu. Název editoru ukazuje, komu pořadí patří.</figcaption>
        </figure>
    </section>

    <section id="prehled">
        <h2>Přepínat playlisty</h2>
        <ul>
            <li><strong>Na počítači</strong> nech přehled otevřený a v nabídce <strong>Pořadí skladeb</strong> vyber třeba Martina. Skladby se seřadí podle něj a ve sloupcích uvidíš výběry všech muzikantů. Pokud je okno úzké, posuň tabulku do strany. Pro poslech nahrávky konkrétního člověka použij přehrávání v jeho sloupci.</li>
            <li><strong>Na mobilu</strong> otevři nabídku <strong>Výběr podle:</strong> a zvol jméno. Když vybereš Radka, uvidíš jeho pořadí skladeb i jeho vybrané nahrávky. Volbou <strong>Všichni</strong> si zobrazíš všechny výběry najednou.</li>
            <li><strong>Dohodnuté pořadí</strong> na mobilu zobrazí společné nahrávky. Na počítači je najdeš v posledním sloupci. <strong>Původní pořadí</strong> seřadí skladby podle katalogu. Na mobilu při této volbě uvidíš společný výběr nahrávek.</li>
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
            <dd>Tento výběr je pro danou skladbu zatím prázdný. Otevři skladbu a podívej se, která zahrání jsou k dispozici. Dušan by v ukázce začal otevřením vlastního oddílu a výběrem jednoho pokusu.</dd>
            <dt>V nabídce „Zahrání k přidání“ hledaný pokus chybí.</dt>
            <dd>Zkontroluj nejdřív, jestli už je mezi vybranými. Pak smaž případný text v hledání. Pokud se stále neukáže, najdi skladbu a správnou zkoušku v Matici a ověř, že je pokus dokončený a přiřazený.</dd>
            <dt>U jména nevidím „Upravit pořadí“.</dt>
            <dd>Zkontroluj, pod jakým účtem jsi přihlášený, a otevři svůj oddíl. Úpravy jsou dostupné muzikantům s příslušným oprávněním, když je u skladby alespoň jedno zahrání.</dd>
            <dt>Tlačítko „Uložit pořadí“ je šedé.</dt>
            <dd>Tlačítko se zpřístupní po změně. Zkus přidat zahrání, změnit jeho místo nebo ho odebrat z výběru.</dd>
            <dt>Po uložení slyším jinou nahrávku, než čekám.</dt>
            <dd>Na mobilu zkontroluj jméno v nabídce <strong>Výběr podle:</strong>. Na počítači zkontroluj sloupec, ze kterého přehráváš. Pak v detailu skladby ověř, které zahrání je v příslušném oddílu na prvním místě.</dd>
        </dl>
    </section>
    <p><a class="guide-open" href="nejlepsi.php">Otevřít Ladění playlistu</a></p>
</main>
</body>
</html>
