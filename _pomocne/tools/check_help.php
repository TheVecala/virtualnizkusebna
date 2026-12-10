<?php
declare(strict_types=1);

require_once __DIR__ . '/../../php/inc/card_help.php';

$catalog = card_help_catalog();
printf("%d kartiček · %d JSON souborů · %d chyb · %d upozornění\n",
    count((array) $catalog['cards']), $catalog['fileCount'], count($catalog['errors']), count($catalog['warnings']));
foreach ($catalog['errors'] as $message) echo "Chyba: $message\n";
foreach ($catalog['warnings'] as $message) echo "Upozornění: $message\n";
exit($catalog['errors'] ? 1 : 0);
