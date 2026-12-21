'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium } = require('playwright');

module.exports = async ({ base, clients, good, request, upload, wav, db, check, temp }) => {
    const collection = await good('admin', { action: 'collection_create', kind: 'song', title: 'Kompaktní nahrávky' });
    const target = await good('admin', { action: 'collection_create', kind: 'rehearsal', title: 'Cílová zkouška' });
    const ids = [];
    for (const [title, kind, files] of [['První záběr', 'single', ['one.wav']], ['Druhý záběr', 'single', ['two.wav']], ['Kapela', 'multitrack', ['guitar.wav', 'bass.wav']]]) {
        const result = await upload('admin', collection.id, title, kind, files, files.map(() => wav(10)));
        assert.equal(result.status, 201, result.text); ids.push(result.json().id);
    }
    const executablePath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, chromium.executablePath(), 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p));
    const browser = await chromium.launch({ headless: true, executablePath, args: ['--autoplay-policy=no-user-gesture-required'] });
    try {
        const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
        const [name, value] = clients.admin.cookie.split('='); await context.addCookies([{ name, value, url: base }]);
        const page = await context.newPage(), errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('dialog', d => d.accept());
        await page.route('https://cdn.jsdelivr.net/**', r => r.abort());
        await page.goto(base + 'index.php?v=2&collection_id=' + collection.id);
        const card = id => page.locator('#recording-' + id), expanded = () => page.locator('.recording-toggle[aria-expanded=true]').count();
        const manage = () => page.click('#song-files > summary');
        const browse = () => page.click('#song-files > summary');
        const row = id => page.locator('#index-plays [data-item="recording:' + id + '"]');
        const audio = page.locator('#index-recordings-now audio');
        await row(ids[0]).waitFor();
        const tools = row(ids[0]).locator('.row-tools');
        const panel = page.locator('#index-plays');
        for (const width of [620,335,220,400]) {
            await panel.evaluate((el,w)=>el.style.width=w+'px', width);
            const compact = row(ids[0]).locator('.compact-toggle');
            assert.equal(await compact.isVisible(), width<360);
            assert.equal(await tools.isVisible(),width>=360);
            const line = row(ids[0]).locator('.vz2-plays-line');
            const before = await line.boundingBox();
            if(width<360) await compact.click();
            assert.equal(await tools.locator('button:visible').count(),4);
            assert(await line.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
            assert.equal((await line.boundingBox()).height,before.height);
            if(width<360) await compact.press('Escape');
        }
        await panel.evaluate(el=>el.style.removeProperty('width'));
        await manage();
        await card(ids[2]).waitFor();
        assert.equal(await card(ids[0]).locator('.recording-title').textContent(), 'one.wav');
        assert.equal(await card(ids[1]).locator('.recording-title').textContent(), 'two.wav');
        assert.equal(await card(ids[0]).locator('.recording-caption-text').textContent(), 'První záběr');
        assert.equal(await card(ids[1]).locator('.recording-caption-text').textContent(), 'Druhý záběr');
        const uploadDialog = page.locator('#upload-dialog');
        await page.locator('#upload-open').click();
        await uploadDialog.waitFor({ state: 'visible' });
        assert.deepEqual(await uploadDialog.locator('.upload-kind span').allTextContents(), ['Běžná', 'Vícestopá', 'Příloha']);
        assert.equal(await uploadDialog.locator('[name=kind]:checked').getAttribute('value'), 'single');
        await uploadDialog.getByText('Vícestopá', { exact: true }).click();
        assert.equal(await uploadDialog.locator('[name=kind]:checked').getAttribute('value'), 'multitrack');
        await uploadDialog.getByRole('button', { name: 'Zavřít vložení' }).click();
        check(true, 'recordings: upload action lives in the panel header and opens a modal with three compact type buttons');
        assert.equal(await expanded(), 0);
        await page.screenshot({ path: path.join(temp, 'ui-stage2-desktop-collapsed.png') });
        for (const id of ids) await card(id).locator('.recording-toggle').click();
        assert.equal(await expanded(), 3);
        assert.equal(await card(ids[2]).locator('.recording-track-order button').count(), 4, 'Track order controls stay beside their tracks');
        const restored = await card(ids[0]).evaluate(card => {
            return {
                duration: card.querySelector('.recording-duration').textContent,
                directStatus: !!card.querySelector(':scope > .recording-status'),
                caption: card.querySelector('.recording-caption-text').textContent,
                author: card.querySelector('.recording-author').textContent,
                separateActions: !!card.querySelector('.recording-body > .recording-actions') && !card.querySelector('audio')
            };
        });
        assert.deepEqual(restored, { duration: '00:10', directStatus: false, caption: 'První záběr', author: 'Vložil Admin', separateActions: true });
        check(true, 'recordings: file actions have no duplicate player and short caption remains available');

        assert.equal(await page.evaluate(() => window.MultitrackApp.getState()), null);
        await browse();
        await row(ids[0]).locator('.vz2-local-play').click();
        await page.waitForFunction(() => document.querySelector('#index-recordings-now audio')?.paused === false);
        await row(ids[0]).locator('.vz2-local-play').click();
        await audio.evaluate(a => { a.currentTime = 2; });
        const position = await audio.evaluate(a => a.currentTime);
        await manage();
        await card(ids[0]).locator('.recording-toggle').click();
        assert.equal(await expanded(), 2);
        await card(ids[0]).locator('.recording-toggle').click();
        assert(Math.abs(await audio.evaluate(a => a.currentTime) - position) < 0.1);
        assert.equal(await page.evaluate(() => window.MultitrackApp.getState()), null);
        check(true, 'recordings: multiple cards expand independently and local position survives view changes and collapse');
        const actions = card(ids[0]).locator('.recording-body > .recording-actions');
        const actionsDialog = page.locator('#recording-actions-' + ids[0]);
        const menuToggle = actions.getByRole('button', { name: 'Další', exact: true });
        assert.equal(await menuToggle.count(), 1, 'Selected recording actions share one dialog button');
        assert.equal(await card(ids[0]).locator('.recording-body > .files a').count(), 0, 'Download is no longer displayed above the action menu');
        assert.equal(await card(ids[0]).locator('.recording-body > .files').count(), 0, 'Single file name is shown above the player only');
        assert.deepEqual(await card(ids[2]).locator('.recording-body > .files .recording-track-label').allTextContents(), ['guitar.wav', 'bass.wav']);
        assert.equal(await card(ids[0]).locator(':scope > button:not(.recording-toggle)').count(), 0, 'Open action is not detached at the top of the recording card');
        assert.equal(await card(ids[0]).locator('.vz2-audio-trigger').count(), 0);
        assert.deepEqual((await actions.locator(':scope > button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label') || button.textContent))).slice(0, 2),
            ['Otevřít v editoru', 'Podržet v zařízení'], 'Looper and offline start the action row');
        let finishDownload;
        const heldDownload = new Promise(resolve => { finishDownload = resolve; });
        await page.route('**/php/ajax/vz2_files.php?**', async route => {
            if (route.request().resourceType() === 'xhr') await heldDownload;
            await route.continue();
        });
        await actions.getByRole('button', { name: 'Podržet v zařízení', exact: true }).click();
        await page.waitForFunction(() => Vz2Downloads.snapshot().some(task => task.state === 'downloading'));
        assert(await actions.locator('.recording-offline').isDisabled());
        finishDownload();
        await actions.getByRole('button', { name: 'Odebrat ze zařízení', exact: true }).waitFor();
        await page.unroute('**/php/ajax/vz2_files.php?**');
        const transfer = await page.evaluate(async () => {
            const Original = window.XMLHttpRequest, updates = [];
            class Transfer {
                open() { this.status = 200; }
                send() {
                    this.onprogress({ loaded: 2, lengthComputable: false });
                    this.response = new Blob(['1234']);
                    this.onload();
                }
            }
            window.XMLHttpRequest = Transfer;
            try {
                const blob = await window.Vz2Offline.download('/fixture', 4, percent => updates.push(percent));
                return { size: blob.size, updates };
            } finally { window.XMLHttpRequest = Original; }
        });
        assert.deepEqual(transfer, { size: 4, updates: [50] }, 'Offline progress uses the known file size when the response has no computable length');
        check(true, 'recordings: offline button shows download state and reports bytes transferred');
        await menuToggle.click();
        await actionsDialog.waitFor({ state: 'visible' });
        assert.equal(await actionsDialog.getByRole('heading', { name: 'Akce nahrávky', exact: true }).count(), 1);
        assert.equal(await actionsDialog.getByText('První záběr', { exact: true }).count(), 1);
        assert.equal(await actionsDialog.locator('.recording-action-files').getByText('one.wav', { exact: true }).count(), 1, 'File name is displayed as the file section description');
        assert.deepEqual(await actions.getByRole('link', { name: 'Stáhnout soubor one.wav', exact: true }).allTextContents(), ['Stáhnout']);
        assert.equal(await actionsDialog.locator('.recording-action-files').getByRole('button', { name: 'Přejmenovat soubor', exact: true }).count(), 1);
        assert.equal(await actionsDialog.locator('.recording-action-files').getByRole('button', { name: 'Přesunout', exact: true }).count(), 1);
        assert.equal(await actions.locator(':scope > button', { hasText: 'Odstranit audio' }).count(), 0, 'Remove audio is not directly visible');
        await actionsDialog.getByRole('button', { name: 'Odstranit audio', exact: true }).waitFor();
        assert.equal(await actions.locator(':scope > button', { hasText: 'Úplně smazat' }).count(), 0, 'Full deletion is not directly visible');
        await actionsDialog.getByRole('button', { name: 'Úplně smazat', exact: true }).waitFor();
        await actionsDialog.locator('.modal-close').click();
        await actions.getByRole('button', { name: 'Sdílet', exact: true }).click();
        const share = page.locator('#vz2-share-dialog');
        await share.getByText('Aktuální čas', { exact: true }).click();
        await share.getByText('Kopírovat odkaz', { exact: true }).click();
        await share.getByText('Odkaz zkopírován.').waitFor();
        const link = await page.evaluate(() => navigator.clipboard.readText());
        assert.equal(new URL(link).searchParams.get('time_ms'), String(Math.round(position * 1000)));
        await share.getByText('Zavřít', { exact: true }).click();
        if (await actionsDialog.isVisible()) await actionsDialog.locator('.modal-close').click();
        assert.equal(new URL(link).searchParams.get('recording_id'), String(ids[0]));
        assert.equal(await actionsDialog.locator('.recording-action-edit, .recording-action-order').count(), 0);
        assert.equal(await card(ids[0]).locator('.recording-order-controls button').count(), 2);
        await card(ids[0]).locator('.recording-caption-edit').click();
        await page.locator('#edit-form [name=title]').fill('Přejmenovaný záběr');
        await page.locator('#edit-form').getByRole('button', { name: 'Uložit', exact: true }).click();
        await card(ids[0]).getByText('Přejmenovaný záběr', { exact: true }).waitFor();
        assert.equal(await expanded(), 3, 'Catalog refresh preserves in-document expansion');
        await page.reload();
        await row(ids[0]).locator('.vz2-local-play').click();
        await page.waitForFunction(() => document.querySelector('#index-recordings-now audio')?.paused === false);
        await row(ids[0]).locator('.vz2-local-play').click();
        await manage();
        await card(ids[2]).waitFor(); assert.equal(await expanded(), 0);
        await card(ids[0]).locator('.recording-toggle').click();
        await actions.getByRole('button', { name: 'Odebrat ze zařízení', exact: true }).waitFor();
        assert((await audio.getAttribute('src')).startsWith('blob:'));
        await actions.getByRole('button', { name: 'Odebrat ze zařízení', exact: true }).click();
        await actions.getByRole('button', { name: 'Podržet v zařízení', exact: true }).waitFor();
        check(true, 'recordings: actions menu retains offline cache, time links and rename; refresh preserves expansion but reload clears it');
        await page.goto(link);
        const slider = row(ids[0]).locator('input[type=range]');
        await slider.waitFor();
        assert.equal(Number(await slider.inputValue()), Math.round(position * 1000));
        assert.equal(await page.evaluate(() => [...document.querySelectorAll('audio')].some(a => !a.paused)), false);
        // The historical physical route follows the file after a move. A v1 share
        // explicitly targets a collection, so exercise both before the write.
        await page.goto(base + 'index.php?v=2&recording_id=' + ids[0] + '&time_ms=' + Math.round(position * 1000));
        await slider.waitFor();
        assert.equal(Number(await slider.inputValue()), Math.round(position * 1000));
        await manage();
        await card(ids[0]).waitFor(); assert.equal(await expanded(), 0);
        await card(ids[0]).locator('.recording-toggle').click();
        assert.equal(await actionsDialog.getByLabel('Cílová skladba nebo zkouška').count(), 0, 'Move destination is hidden from the action dialog until requested');
        await menuToggle.click();
        await actionsDialog.getByRole('button', { name: 'Přesunout', exact: true }).click();
        const moveDialog = page.locator('#move-dialog');
        await moveDialog.waitFor({ state: 'visible' });
        await moveDialog.locator('.vz2-select-button').click();
        await page.getByRole('option', { name: 'Cílová zkouška', exact: true }).click();
        await moveDialog.getByRole('button', { name: 'Potvrdit přesun', exact: true }).click();
        await page.waitForFunction(() => document.querySelector('#collection-title-name')?.textContent === 'Cílová zkouška');
        assert.equal(Number(db('SELECT collection_id FROM vz2_recordings WHERE id=?', [ids[0]])[0].collection_id), target.id);
        check(true, 'recordings: collapsed reload keeps deep-link time; move menu preserves recording identity and follows new parent');
        await page.goto(base + 'index.php?v=2&collection_id=' + collection.id);
        await manage();
        await card(ids[1]).waitFor();
        await card(ids[2]).locator('.recording-toggle').click();
        await card(ids[2]).locator('.recording-body > .recording-actions').getByRole('button', { name: 'Otevřít v Mixéru', exact: true }).waitFor();
        await card(ids[2]).locator('.recording-actions').getByRole('button', { name: 'Další', exact: true }).click();
        assert.equal(await page.locator('#recording-actions-' + ids[2]).getByRole('button', { name: 'Úplně smazat', exact: true }).count(), 1, 'Admin can fully delete a multitrack recording');
        await page.locator('#recording-actions-' + ids[2]).getByRole('button', { name: 'Zavřít akce nahrávky', exact: true }).click();
        assert.equal(await card(ids[2]).locator(':scope > button:not(.recording-toggle)').count(), 0, 'Mixer action is not detached at the top of the recording card');
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForFunction(() => document.body.dataset.layout === 'mobile');
        await page.screenshot({ path: path.join(temp, 'ui-stage2-mobile-collapsed.png') });
        await card(ids[1]).locator('.recording-toggle').click();
        assert.equal(await card(ids[1]).locator('.recording-actions').count(), 1);
        assert.equal(await audio.count(), 0, 'Expanding a management card never starts a second transport');
        await browse();
        const play = row(ids[1]).locator('.vz2-local-play');
        await play.click();
        await page.waitForFunction(() => document.querySelector('#index-recordings-now audio')?.paused === false);
        assert.equal(await row(ids[1]).locator('.vz2-local-controls:visible').count(), 1);
        await play.click();
        assert(await audio.evaluate(a => a.paused));
        await page.screenshot({ path: path.join(temp, 'ui-stage2-mobile-expanded.png') });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight));
        const guestContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const [guestName, guestValue] = clients.guest.cookie.split('='); await guestContext.addCookies([{ name: guestName, value: guestValue, url: base }]);
        const guest = await guestContext.newPage(); await guest.route('https://cdn.jsdelivr.net/**', r => r.abort());
        await guest.goto(base + 'index.php?v=2&collection_id=' + collection.id);
        await guest.click('#song-files > summary');
        await guest.locator('#recording-' + ids[1] + ' .recording-toggle').click();
        const guestActions = guest.locator('#recording-' + ids[1] + ' .recording-actions');
        assert.equal(await guestActions.locator('.recording-menu-toggle').count(),0);
        assert(await guestActions.getByRole('button',{name:'Sdílet'}).isEnabled());
        assert(await guestActions.getByRole('link',{name:/Stáhnout/}).isVisible());
        const denied = guestActions.locator('button.permission-locked');
        assert(await denied.count() >= 4);
        assert(await denied.evaluateAll(nodes => nodes.every(b=>b.disabled && getComputedStyle(b,'::after').position==='absolute')));
        assert(await guest.locator('#upload-open').isDisabled());
        await good('admin', { action: 'remove_audio', id: ids[1], revision: Number(db('SELECT revision FROM vz2_recordings WHERE id=?', [ids[1]])[0].revision), confirm: 'Druhý záběr', request_key: crypto.randomBytes(16).toString('hex') });
        await page.reload();
        await manage();
        assert.equal(await card(ids[1]).locator('.recording-caption-text').textContent(), 'Druhý záběr');
        assert.equal(await card(ids[1]).locator('.recording-status').textContent(), 'Audio odstraněno');
        assert.equal(await card(ids[1]).locator('.recording-deleted').count(), 1);
        assert.equal(await card(ids[1]).locator('.recording-body > .files').count(), 0);
        assert.deepEqual(errors, []);
        check(true, 'recordings: mobile collapsed/expanded views fit; guest menus retain read-only permissions');
    } finally { await browser.close(); }
};
