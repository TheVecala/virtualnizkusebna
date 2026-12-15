'use strict';
// Static index fragments only. No PHP execution, authentication or server data.
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8');

module.exports = function indexFixture(config) {
    const php = read('index.php');
    const html = php.slice(php.indexOf('<!doctype html>'))
        .replace("<?php readfile(__DIR__ . '/css/themes.css'); ?>", () => read('css/themes.css'))
        .replace(/<\?php require __DIR__\s*\.\s*'\/(php\/inc\/vz2_(?:playlist_view|history_(?:icons|view|dialogs)|(?:segments|overview)_view)\.php)'; \?>/g,
            (_, file) => read(file))
        .replace(/<\?php if \(empty\(\$\w+Standalone\)\) require __DIR__\.'\/(vz2_(?:segments|overview)_controls\.php)'; \?>/g,
            (_, file) => read('php/inc/' + file))
        .replace(/<\?php if \(!empty\(\$segmentsStandalone\)\): \?>[\s\S]*?<\?php else: \?>([\s\S]*?)<\?php endif; \?>/g, '$1')
        .replace(/<\?php if \(empty\(\$segmentsStandalone\)\): \?>([\s\S]*?)<\?php else: \?>[\s\S]*?<\?php endif; \?>/g, '$1')
        .replace(/<\?php if \(\$matrixStandalone\): \?>[\s\S]*?<\?php else: \?>([\s\S]*?)<\?php endif; \?>/g, '$1')
        .replace(/<\?php if \(!empty\(\$overviewStandalone\)\): \?>[\s\S]*?<\?php endif; \?>/g, '')
        .replace(/<\?php if\(\$config\['(canUpload|canCreate)'\]\):\?>([\s\S]*?)<\?php endif;\?>/g,
            (_, permission, body) => config[permission] ? body : '')
        .replaceAll('<?=$historyHeading?>', 'h2')
        .replaceAll("<?=$matrixStandalone ? '' : ' hidden'?>", ' hidden')
        .replace(/<\?=json_encode\(\$config,[\s\S]*?\?>/, () => JSON.stringify(config))
        .replace(/<\?[\s\S]*?\?>/g, '');
    if (html.split('id="segments-plays"').length !== 2) throw Error('Shared picker missing or duplicated');
    for (const id of ['history-matrix', 'history-list', 'history-detail', 'segments-controls', 'overview-controls']) {
        if (html.split('id="' + id + '"').length !== 2) throw Error('Missing or duplicate fixture id ' + id);
    }
    return html;
};
