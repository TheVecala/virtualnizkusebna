'use strict';
// Focused UI regression test for VZ 2.7.3; no production DB needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const Model = require('../../js/vz2-song-map-model');
const Score = require('../../js/vz2-beat-score');
const root = path.resolve(__dirname, '../..');
const files = ['css/vz2-song-map-symbol.css', 'css/vz2-beat-score.css', 'css/vz2.css',
    'js/vz2-song-map-model.js', 'js/vz2-bar-detail.js', 'js/vz2-beat-score.js',
    'js/vz2-song-map-svg.js', 'js/vz2-song-map-editor.js', 'js/vz2-song-map.js'];
const makeScore = meter => {
    const score = Score.create(meter);
    score.rows[0].cells[0] = 'cymbal';
    score.rows[1].cells[0] = 'ghost';
    score.rows[1].label = 'Velmi dlouhé jméno nástroje';
    return score;
};
const meter = Model.meterFor('4/4');
const scores = [makeScore(meter), makeScore(Model.meterFor('7/8')), makeScore(meter)];
const refs = [scores[0], scores[0], scores[1], scores[2]].map(score => ({ ref: score.id }));
const bars = [...refs, 'Původní text V1'].map(detail => ({ id: Model.id(), ...Model.newRhythmBar('hihat', meter), detail }));
bars.push({ id: Model.id(), ...Model.newRhythmBar('hihat', meter), kind: 'unknown', base: null });
const map = { schema_version: 3, sections: [{ id: Model.id(), name: 'Intro', bars }], details: scores };
const response = { ok: true, can_edit: true, can_edit_v2: true, document: { current_revision: 1 }, version: { body: Model.validate(map) } };
const origin = 'https://vz2-layout.test/';
const html = '<!doctype html><meta charset="utf-8"><div><div id="tablature-actions"></div></div><div id="song-map-content"></div>' +
    '<script>window.VZ2={cachePrefix:"test:",userId:1}; window.Vz2Notices={show(){},retry(p,t){throw Error(t)}};</script>' +
    files.map(file => file.endsWith('.css') ? '<link rel="stylesheet" href="' + file + '">' : '<script src="' + file + '"></script>').join('') +
    '<script>window.Vz2SongMap.mount({id:1,kind:"song",title:"Test"});</script>';
async function run(v4 = false) {
    if (v4) {
        const draft = new Model.Draft(map);
        draft.upgrade(meter, () => 'detail');
        response.version.body = Model.serialize(draft.map);
        response.can_write_v4 = true;
    }
    const executablePath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, chromium.executablePath(), '/usr/bin/chromium', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
        .find(file => file && fs.existsSync(file));
    const browser = await chromium.launch({ executablePath });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('dialog', dialog => dialog.accept());
    page.on('pageerror', e => errors.push(e.message));
    await page.route(origin + '**', async route => {
        const name = new URL(route.request().url()).pathname.slice(1);
        if (!name) return route.fulfill({ contentType: 'text/html', body: html });
        if (name === 'php/ajax/vz2_content.php') return route.fulfill({ json: response });
        if (files.includes(name)) return route.fulfill({
            contentType: name.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.readFileSync(path.join(root, name))
        });
        return route.abort();
    });
    const mapView = page.locator('.song-map');
    const bar = index => page.locator('.song-map-bar').nth(index);
    const dialog = name => page.getByRole('dialog', { name, exact: true });
    const action = async name => {
        const toggle = page.getByRole('button', { name: 'Nabídka tabelatury' });
        if (await toggle.isVisible() && await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
        await page.getByRole('button', { name, exact: true }).click();
    };
    const closeDialog = async name => { await page.keyboard.press('Escape'); await dialog(name).waitFor({ state: 'hidden' }); };
    const fits = async locator => locator.evaluate(el => el.scrollWidth <= el.clientWidth + 1);
    try {
        await page.goto(origin);
        await mapView.waitFor();
        assert.equal(await mapView.getAttribute('data-shared-colors'), '');
        assert.equal(await mapView.locator('[data-shared]').count(), 2);
        await action('Barvy sdílených detailů');
        assert.equal(await mapView.getAttribute('data-shared-colors'), null);
        await page.reload(); await mapView.waitFor();
        assert.equal(await mapView.getAttribute('data-shared-colors'), null);
        await action('Barvy sdílených detailů');
        assert.equal(await mapView.getAttribute('data-shared-colors'), '');
        // T02/T03: group once, wait for the user's columns, keep every navigation link in the header.
        await action('Výpis detailů');
        const list = dialog('Výpis detailů skladby');
        assert.equal(await list.locator('article').count(), 0);
        await list.getByLabel('Počet taktů na řádek').selectOption('3');
        await list.getByRole('button', { name: 'Zobrazit výpis' }).click();
        const layout = list.locator('.song-map-detail-list');
        assert.equal(await layout.locator('article').count(), 4);
        assert.equal(await layout.locator('button').count(), 0);
        assert.equal(await list.locator('.song-map-detail-summary button').count(), 5);
        const tops = await layout.locator('article').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().top));
        assert.equal(tops[0], tops[2]); assert(tops[3] > tops[2]);
        await list.getByRole('button', { name: 'Intro · takt 2', exact: true }).click();
        assert(await bar(1).evaluate(el => el === document.activeElement));
        // T04: standard 4/4 and odd-meter scores on small phones and tablets;
        // extreme density can still scroll without growing the dialog.
        for (const [width, height] of [[360, 640], [390, 844], [844, 390], [768, 1024], [1440, 900]]) {
            await page.setViewportSize({ width, height });
            for (const index of [0, 2]) {
                await bar(index).click();
                const reader = dialog('Detail taktu').locator('.beat-reader');
                assert(await fits(reader), 'reader fits: ' + width + '×' + height + ', bar ' + index);
                await closeDialog('Detail taktu');
            }
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        await bar(2).click();
        const edit = dialog('Upravit takt');
        await edit.getByRole('button', { name: 'Detail taktu', exact: true }).click();
        const editor = dialog('Detail taktu'), viewport = editor.locator('.beat-viewport');
        assert(await fits(viewport), 'rotated phone editor fits');
        await editor.getByLabel('Rytmické členění').selectOption(v4 ? '2' : 'sixteenth');
        assert(await fits(viewport));
        await editor.getByLabel(v4 ? 'Metrum taktu' : 'Metrum detailu').selectOption('12/8');
        await editor.getByLabel('Rytmické členění').selectOption(v4 ? '16' : 'thirtySecond');
        assert(!(await fits(viewport)), 'extreme density allows local scrolling');
        await editor.getByRole('button', { name: 'Zrušit', exact: true }).click();
        await edit.getByRole('button', { name: 'Zrušit', exact: true }).click();
        // Existing unknown bars stay unknown; a new bar is Rhythm, not Unknown.
        await bar(5).click();
        assert.equal(await edit.getByLabel('Typ', { exact: true }).inputValue(), 'unknown');
        await edit.getByRole('button', { name: 'Zrušit', exact: true }).click();
        await page.getByRole('button', { name: 'Úprava pasáží', exact: true }).click();
        await page.getByRole('button', { name: 'Přidat nový takt', exact: true }).click();
        const add = dialog('Přidat takt');
        assert.equal(await add.getByLabel('Typ', { exact: true }).inputValue(), 'rhythm');
        await add.getByRole('button', { name: 'Přidat takt', exact: true }).click();
        assert.match(await bar(6).getAttribute('aria-label'), /Hi-hat/);
        assert.deepEqual(errors, []);
        console.log(v4 ? 'V4' : 'V3', 'PASS T01–T05: shared colors and persistence, header and 3-column list, responsive readers/editor, preserved unknown and new rhythm');
    } finally { await browser.close(); }
}
run().then(() => run(true)).catch(error => { console.error(error); process.exitCode = 1; });
