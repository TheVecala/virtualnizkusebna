<?php
// First deferred script: install shims before app scripts without blocking the splash.
$compatRoot = dirname(__DIR__, 2);
?>
<style><?php readfile($compatRoot.'/css/browser-compat.css'); ?></style>
<link id="vz2-dialog-polyfill-style" rel="stylesheet" media="not all" href="css/dialog-polyfill.css?v=<?=filemtime($compatRoot.'/css/dialog-polyfill.css')?>">
<script defer src="js/browser-compat.js?v=<?=filemtime($compatRoot.'/js/browser-compat.js')?>"></script>
