<?php
declare(strict_types=1);

// Keep old bookmarks, including links to a particular song, working.
$query = http_build_query($_GET, '', '&', PHP_QUERY_RFC3986);
header('Location: srovnavac.php'.($query !== '' ? '?'.$query : ''), true, 301);
exit;
