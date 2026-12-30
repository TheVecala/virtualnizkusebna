'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { mixed, id, text } = require('./vz2_tv21.fixture');

module.exports = async ({ base, clients, request, good, check, web, temp, db, login }) => {
    // Two independent PHP configuration roots on the runner's HTTP server.
    // Both use its disposable DB. Only Beta gets a browser session.
    const config = path.join(web, 'config.php'), original = fs.readFileSync(config, 'utf8');
    const alpha = path.join(web, 'alpha');
    fs.cpSync(web, path.join(temp, 'alpha'), { recursive: true });
    fs.renameSync(path.join(temp, 'alpha'), alpha);
    function configure(root, enabled) {
        const settings = root === web ? original : original.replaceAll(web, alpha)
            .replace(base.slice(0,-1), base + 'alpha').replace("'VZ2_ENVIRONMENT','beta'", "'VZ2_ENVIRONMENT','alpha'");
        fs.writeFileSync(path.join(root, 'config.php'), settings + "\ndefine('VZ2_SONG_MAP_V3_WRITES'," + enabled + ");\n");
    }
    configure(alpha, true);
    const alice = await login('alice', 'alpha/');
    const song = await good('admin', { action: 'collection_create', kind: 'song', title: 'TV2.6' });
    const query = { kind: 'song_map', collection_id: song.id };
    const endpoint = 'php/ajax/vz2_content.php';
    const read = async (prefix = '') => {
        const result = await request(prefix ? alice : clients.admin, prefix + endpoint + '?' + new URLSearchParams({ action:'document', ...query }));
        assert.equal(result.status, 200, result.text);
        return result.json();
    };
    let document_id;
    const post = (prefix, current_revision, body) => request(prefix ? alice : clients.admin, prefix + endpoint, {
        ...query, document_id, current_revision, song_map_schema: 3, ...(body
            ? { action: 'document_save', body: JSON.stringify(body) }
            : { action: 'document_restore', source_revision: 1 })
    });
    const versions = () => db('SELECT revision,body FROM vz2_document_versions WHERE document_id=? ORDER BY revision', [document_id]);
    // These identities compete for one palette slot. The earlier one becomes shared last.
    const map = structuredClone(mixed);
    map.details.reverse();
    map.details[1].id = id(19);
    map.sections[1].bars[1].detail.ref = id(19);
    const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath() });
    try {
        configure(web, false);
        const created = await post('alpha/', 0, map);
        assert.equal(created.status, 200, created.text);
        document_id = created.json().document.id;
        const first = versions();
        const locked = await read();
        assert.equal(locked.can_edit, false);
        assert.deepEqual(JSON.parse(locked.version.body), map);
        assert.equal((await post('', 1, map)).status, 403);
        assert.equal((await post('', 1)).status, 403);
        assert.deepEqual(versions(), first);
        check(true, 'TV2.6: Alpha writes mixed map, locked Beta reads it and blocks both write paths');

        configure(web, true);
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        page.setDefaultTimeout(12000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const [name, value] = clients.admin.cookie.split('=');
        await page.context().addCookies([{ name, value, url: base }]);
        await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
        const host = page.locator('#song-map-content'), cells = host.locator('.song-map-bar');
        const click = (where, name) => where.getByRole('button', { name, exact: true }).click();
        const dialog = name => page.getByRole('dialog', { name, exact: true });
        const load = async () => {
            await page.goto(base + 'index.php?v=2&collection_id=' + song.id);
            await page.waitForFunction(() => !document.documentElement.classList.contains('vz2-booting'));
            const toggle = page.locator('[data-desktop-panel=tablature]');
            if (await toggle.getAttribute('aria-pressed') === 'false') await toggle.click();
            await cells.first().waitFor();
        };
        const menu = async label => {
            const actions = page.locator('#tablature-actions');
            const toggle = actions.getByRole('button', { name: 'Nabídka tabelatury' });
            if (await toggle.isVisible() && await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
            await click(actions, label);
        };
        const frame = i => cells.nth(i).evaluate(el => {
            const style = getComputedStyle(el, '::before');
            return [el.dataset.shared, style.borderTopWidth, style.borderTopColor];
        });
        const duplicate = async () => {
            await click(host, 'Edit');
            await click(host, 'Úprava pasáží');
            await cells.nth(3).click();
            await click(host, 'Duplikovat za výběr');
            await click(dialog('Odlišné metrum'), 'Duplikovat');
        };
        await load();
        await menu('Barvy sdílených detailů');
        await page.keyboard.press('Escape');
        const before = await frame(1);
        assert.deepEqual(before.slice(0,2), [id(10), '1px']);
        await duplicate();
        const added = await frame(3);
        assert.deepEqual(added.slice(0,2), [id(19), '1px']);
        assert.notEqual(added[2], before[2]);
        assert.deepEqual(await frame(1), before);
        await click(host, 'Uložit tabelaturu');
        await host.getByText('Tabelatura uložena · verze 2', { exact: true }).waitFor();
        await load();
        for (const index of [1,2]) assert.deepEqual(await frame(index), before);
        for (const index of [3,4]) assert.deepEqual(await frame(index), added);
        const updated = JSON.parse((await read('alpha/')).version.body);
        assert.deepEqual(updated.details, map.details);
        assert.equal(updated.sections[0].bars[0].detail, text);
        check(true, 'TV2.6: Beta copy survives reload with stable frames, Alpha retains catalog, links and V1');

        await duplicate();
        updated.sections[0].name = 'Změna z Alfy';
        const edited = await post('alpha/', 2, updated);
        assert.equal(edited.status, 200, edited.text);
        const prior = versions();
        const conflict = page.waitForResponse(r => r.url().endsWith(endpoint) && r.request().method() === 'POST');
        await click(host, 'Uložit tabelaturu');
        assert.equal((await conflict).status(), 409);
        await menu('Porovnat aktuální verzi');
        const compare = dialog('Porovnání Tabelatury');
        await compare.waitFor();
        assert.equal(await compare.locator('pre').first().textContent(), text);
        assert.match(await compare.locator('h3').first().textContent(), /Změna z Alfy/);
        assert.deepEqual(await compare.locator('.beat-reader [data-score-id]').evaluateAll(nodes => nodes.map(n => n.dataset.scoreId)), [id(10),id(19)]);
        assert.deepEqual(JSON.parse(await compare.locator('details pre').textContent()), updated);
        await page.keyboard.press('Escape');
        assert.equal(await cells.count(), 7);
        assert.equal(await host.locator('.song-map-save-state').getAttribute('data-dirty'), 'true');
        assert.deepEqual(versions(), prior);
        check(true, 'TV2.6: conflict preserves the draft and server history, comparison shows V1 and both independent scores');

        configure(alpha, false);
        assert.equal((await post('alpha/', 3)).status, 403);
        assert.equal((await post('', 3)).status, 200);
        const restored = versions();
        assert.deepEqual(restored.slice(0,3), prior);
        assert.equal(restored.length, 4);
        assert.equal(restored[3].body, first[0].body);
        configure(web, false);
        assert.deepEqual(JSON.parse((await read('alpha/')).version.body), map);
        assert.equal((await post('', 4, updated)).status, 403);
        assert.deepEqual(versions(), restored);
        assert.deepEqual(db("SELECT environment FROM vz2_activity_log WHERE action='document.version_created' AND target_id=? ORDER BY id", [document_id])
            .map(entry => entry.environment), ['alpha','beta','alpha','beta']);
        assert.deepEqual(errors, []);
        check(true, 'TV2.6: Beta restores a new immutable revision, both gates close without losing identity or history');
    } finally {
        fs.writeFileSync(config, original);
        await browser.close();
    }
};
