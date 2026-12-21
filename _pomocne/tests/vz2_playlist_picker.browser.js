'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

module.exports = async ({ base, clients, request, check, db, playlist, ids, sourcePath }) => {
    const browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath(),
        args:['--autoplay-policy=no-user-gesture-required'] });
    try {
        const page = await browser.newPage({ viewport:{ width:1260, height:900 } });
        page.setDefaultTimeout(7500);
        const requests = [], errors = [];
        page.on('request', r => requests.push(r.url()));
        page.on('pageerror', e => errors.push(e.message));
        async function open(who) {
            const [name, ...value] = clients[who].cookie.split('=');
            await page.context().addCookies([{ url:base, name, value:value.join('=') }]);
            await page.goto(base + 'playlisty.php?playlist_id=' + playlist.id);
            await page.waitForFunction(title => document.querySelector('#pl-title')?.textContent === title, playlist.title);
        }
        const list = page.locator('#pl-sources');
        const dialog = page.locator('#pl-editor');
        const search = list.getByRole('searchbox');
        const row = id => list.locator('[data-item="' + id + '"]');
        const main = id => row(id).locator('button.vz2-plays-main');
        const groups = () => list.locator('.vz2-plays-group-toggle');
        const group = name => list.getByRole('button', { name, exact:true });
        const draft = page.locator('#pl-draft');
        const sourceRequests = () => requests.filter(url => url.includes('/vz2_plays.php') && !new URL(url).searchParams.has('id'));
        const mediaRequests = () => requests.filter(url => /vz2_files|vz2_peaks/.test(url));
        const countDraft = () => draft.locator('.pl-edit-row').count();
        const storeRead = async () => (await request(clients.alice, 'php/ajax/vz2_playlists.php?id=' + playlist.id)).json().playlist;
        const choose = async () => {
            if (await page.locator('#pl-menu-open').isVisible()) await page.locator('#pl-menu-open').click();
            await page.getByRole('button', { name:'Upravit playlist: ' + playlist.title, exact:true }).click();
            await groups().first().waitFor();
        };
        const listen = async id => {
            await row(id).getByRole('button', { name:'Akce nahrávky' }).click();
            await row(id).getByRole('button', { name:'Poslechnout' }).click();
        };
        async function add(id) {
            const label = row(id).locator('.vz2-plays-label');
            await label.scrollIntoViewIfNeeded();
            const top = await list.evaluate(el => el.scrollTop);
            const el = await row(id).elementHandle();
            await main(id).press('Enter');
            assert.equal(await main(id).getAttribute('aria-disabled'), 'true');
            assert.equal(await row(id).evaluate((row, before) => row === before, el), true);
            assert.equal(await list.evaluate(el => el.scrollTop), top);
        }
        const screenshots = process.env.VZ2_PLAYLIST_PICKER_SCREENSHOTS;
        const shot = async name => {
            if (screenshots) await page.screenshot({ path:path.join(screenshots, name + '.png'), fullPage:true });
        };
        const availability = list.getByLabel('Pouze dostupné nahrávky');
        const before = await storeRead();
        await open('alice');
        await page.waitForFunction(() => document.querySelector('#pl-audio-host audio')?.readyState >= 2);
        await page.locator('#pl-play').click();
        await page.waitForFunction(() => !document.querySelector('#pl-audio-host audio')?.paused);
        const mediaCount = mediaRequests().length;
        await choose();
        assert.equal(mediaRequests().length, mediaCount);
        assert.equal(sourceRequests().length, 1);
        assert.equal(await list.locator('.vz2-plays-row').count(), 0);
        assert.equal(await availability.isChecked(), true);
        assert.match(await draft.innerText(), /Smazáno/);
        await group('Žádaná skladba').click();
        assert.equal(await row(ids.clip).count(), 0);
        assert.equal(await main(ids.open).count(), 0);

        await listen(ids.open);
        await page.waitForFunction(() => {
            const audio = document.querySelector('#pl-preview-audio audio');
            return audio && !audio.paused && audio.currentTime >= 3;
        });
        assert(await page.locator('#pl-audio-host audio').evaluate(a => a.paused));
        assert.equal(await countDraft(), 2);
        assert.match(await page.locator('#pl-preview-duration').innerText(), /0:07/);
        assert.equal(await page.locator('#pl-preview-play').evaluate(el => document.activeElement === el), true);
        await shot('nahled');
        await page.getByRole('button', { name:'Zavřít náhled' }).click();
        assert.equal(await row(ids.open).getByRole('button', { name:'Akce nahrávky' }).evaluate(el => document.activeElement === el), true);
        assert.equal(await page.locator('#pl-preview-audio audio').count(), 0);
        await listen(ids.plain);
        await page.waitForFunction(() => document.querySelector('#pl-preview-audio audio')?.readyState >= 2);
        assert(Math.abs(Number(await page.locator('#pl-preview-seek').getAttribute('max')) - .9) < .001);
        await page.waitForFunction(() => document.querySelector('#pl-preview-status').textContent === 'Náhled dohrál.');
        assert(await page.locator('#pl-preview-audio audio').evaluate(audio => audio.paused && audio.currentTime < 1.8));
        await page.locator('#pl-preview-status .message-close').click();
        await page.getByRole('button', { name:'Zavřít náhled' }).click();

        const normalized = (await request(clients.alice, 'php/ajax/vz2_plays.php?context=playlists')).json();
        const linked = normalized.items[ids.linked];
        const file = normalized.files[linked.sources.clip.file_id];
        await page.evaluate(async file => {
            const response = await fetch(file.url);
            await Vz2Downloads.enqueue(file, { blob:await response.blob() });
        }, file);
        await row(ids.linked).getByRole('img', { name:'V zařízení' }).waitFor();
        await page.route('**/php/ajax/vz2_plays.php?*', route => {
            assert(new URL(route.request().url()).searchParams.has('id'));
            return route.abort();
        }, { times:1 });
        await listen(ids.linked);
        await page.locator('#pl-preview-play[data-play-source=offline]').waitFor();
        assert.equal(await countDraft(), 2);
        await page.getByRole('button', { name:'Zavřít náhled' }).click();
        fs.renameSync(sourcePath, sourcePath + '.held');
        try {
            await listen(ids.open);
            await page.getByText('Audio už není dostupné.').waitFor();
            assert.equal(await page.locator('#pl-preview-audio audio').count(), 0);
        } finally { fs.renameSync(sourcePath + '.held', sourcePath); }
        await page.locator('#pl-preview-status .message-close').click();
        await page.getByRole('button', { name:'Zavřít náhled' }).click();
        assert.deepEqual((await storeRead()).items.map(i => i.id), before.items.map(i => i.id));
        check(true, 'live picker previews open and bounded takes, pauses the playlist, reuses IndexedDB and never adds during preview');

        await list.locator('.search-disclosure > summary').click();
        await search.fill('Pokus');
        await list.getByText('Filtr skladeb', { exact:true }).click();
        const selected = list.locator('.vz2-plays-choices');
        await selected.getByLabel('Žádaná skladba').check();
        await selected.getByLabel('Abecedně první').check();
        await list.getByText('Filtr skladeb', { exact:true }).click();
        await list.getByRole('button', { name:'Podle zkoušek' }).click();
        await add(ids.plain);
        assert.equal(await search.inputValue(), 'Pokus');
        assert.equal(await list.locator('[data-view=rehearsal]').getAttribute('aria-pressed'), 'true');
        assert.equal(await list.locator('.vz2-plays-chip').count(), 2);
        assert.equal(sourceRequests().length, 1);
        assert.equal(await row(ids.original).count(), 0);
        await list.getByRole('button', { name:'Podle skladeb' }).click();
        await search.fill('');
        assert.equal(await group('Žádaná skladba').getAttribute('aria-expanded'), 'true');
        for (const id of [ids.linked, ids.openClip, ids.clipOnly, ids.standalone]) await add(id);
        assert.equal(await countDraft(), 7);
        // Existing duplicate policy is exposed through aria-disabled while retaining focus and the same DOM.
        assert(await main(ids.linked).isDisabled());
        await main(ids.linked).press('Enter');
        assert.equal(await countDraft(), 7);
        await draft.getByRole('button', { name:/Odebrat:.*Otevřený výstřižek|Odebrat:.*Pokus 3/ }).click();
        assert.equal(await main(ids.openClip).getAttribute('aria-disabled'), 'false');
        await add(ids.openClip);
        assert.equal(await countDraft(), 7);
        await availability.uncheck();
        await list.getByText('Filtr skladeb', { exact:true }).click();
        await selected.getByRole('button', { name:'Vymazat filtr' }).click();
        await list.getByText('Filtr skladeb', { exact:true }).click();
        await group('Archivovaná skladba').click();
        await group('Rozpracované odstranění').click();
        for (const id of [ids.historic, ids.rejected]) {
            assert.equal(await main(id).count(), 0);
            assert.equal(await row(id).getByRole('button', { name:'Akce nahrávky' }).count(), 0);
        }
        await row(ids.historic).getByRole('button', { name:'Podrobnosti nahrávky' }).click();
        await row(ids.historic).getByText('Audio bylo odstraněno.').waitFor();

        await list.evaluate(el => { el.scrollTop = 0; });
        await shot('desktop');
        for (const width of [820,390]) {
            await page.setViewportSize({ width, height:900 });
            assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
            assert(await list.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        }
        await list.evaluate(el => { el.scrollTop = 0; });
        await dialog.evaluate(el => { el.scrollTop = el.querySelector('#pl-sources').offsetTop - 85; });
        await shot('mobil');
        await add(ids.oldPlay);
        assert.equal(await countDraft(), 8);
        await draft.getByRole('button', { name:/Odebrat: Žádaná skladba · Pokus 1$/ }).click();
        assert.equal(await countDraft(), 7);
        assert.equal(sourceRequests().length, 1);
        await page.locator('#pl-save').click();
        await dialog.waitFor({ state:'hidden' });
        const after = await storeRead();
        assert.deepEqual(after.items.slice(0,2).map(i => i.id), before.items.map(i => i.id));
        assert.equal(after.items[1].status, 'deleted');
        assert.deepEqual(after.items.slice(2).map(i => i.play_id), [
            Number(ids.plain.slice(5)), Number(ids.linked.slice(5)), Number(ids.clipOnly.slice(5)),
            null, Number(ids.openClip.slice(5))
        ]);
        assert.equal(after.items[5].recording_id, Number(ids.standalone.slice(10)));
        assert.equal(await page.locator('#pl-sources .vz2-plays').count(), 0);
        await page.locator('#pl-play').click();
        await page.waitForFunction(() => document.querySelector('#pl-audio-host audio')?.paused === false);
        assert.equal(await page.locator('#pl-preview-audio audio').count(), 0);
        check(true, 'live draft adds all supported identities, preserves projection DOM and filters, and saves an older playlist with its tombstone');

        await open('admin');
        await choose();
        assert.equal(await list.locator('.vz2-plays-row').count(), 0);
        assert.equal(await availability.isChecked(), false);
        await page.locator('#pl-editor').getByRole('button', { name:'Zrušit', exact:true }).click();
        assert.equal(await list.locator('.vz2-plays').count(), 0);
        await open('guest');
        await page.locator('#pl-menu-open').click();
        assert.equal(await page.getByRole('button', { name:'Upravit playlist: ' + playlist.title }).isDisabled(), true);
        assert.equal(await page.locator('#pl-new').isDisabled(), true);
        assert.deepEqual(errors, []);
        check(true, 'admin and guest permissions, isolated editor lifetime, keyboard controls and responsive layout');
    } finally { await browser.close(); }
};
