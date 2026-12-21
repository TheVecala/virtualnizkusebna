'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

module.exports = async ({ base, clients, request, good, upload, wav, db, check, media, root }) => {
    const song = await good('alice', { action: 'collection_create', kind: 'song', title: 'Píseň & text' });
    const rehearsal = await good('alice', { action: 'collection_create', kind: 'rehearsal', title: 'Zkouška' });
    const archived = await good('alice', { action: 'collection_create', kind: 'song', title: 'Archivovaná skladba' });
    const add = async (collection, name, kind, filenames, bodies) => {
        const response = await upload('alice', collection.id, name, kind, filenames, bodies);
        assert.equal(response.status, 201, response.text);
        return response.json().id;
    };
    await add(rehearsal, 'Kapela', 'multitrack', ['kytara.wav','basa.wav'], [wav(4),wav(4)]);
    await add(song, 'Demo', 'single', ['demo.wav'], [wav(4)]);
    await add(archived, 'Archivní stopa', 'single', ['old.wav'], [wav(4)]);
    const text = 'První řádek\n    <img src=x> druhý řádek';
    await add(song, 'Poznámky', 'attachment', ['notes.txt'], [Buffer.from(text)]);
    await add(song, 'Obal', 'attachment', ['cover.png'], [fs.readFileSync(path.join(root, 'meat/ikona_text.png'))]);
    await add(song, 'Noty', 'attachment', ['notes.pdf'], [Buffer.from('%PDF-1.0\n')]);
    await add(archived, 'Nepřístupná příloha', 'attachment', ['archived.txt'], [Buffer.from('Archivní text')]);
    const missing = await add(song, 'Chybějící příloha', 'attachment', ['missing.txt'], [Buffer.from('Chybí na disku')]);
    const relative = db('SELECT relative_path FROM vz2_attachments WHERE id=?', [missing])[0].relative_path;
    fs.unlinkSync(path.join(media, relative));
    db("UPDATE vz2_collections SET lifecycle='archived' WHERE id=?", [archived.id]);
    const content = await request(clients.alice, 'php/ajax/vz2_content.php', {
        action: 'document_save', collection_id: song.id, kind: 'lyrics_chords',
        current_revision: 0, title: 'Text a akordy', body: '  C      G\nText z editoru',
    });
    assert.equal(content.status, 200, content.text);

    const denied = await request(clients.anon, 'soubory.php');
    check(denied.status === 302 && denied.headers.get('location') === 'index.php?v=2&continue=soubory',
        'file browser redirects anonymous visitors to login');
    const visitor = {};
    await request(visitor, 'index.php?v=2&continue=soubory');
    const login = await request(visitor, 'index.php?v=2&continue=soubory',
        { submit_single: '1', username: 'host', heslo: 'guest-test' }, { form: true });
    check(login.status === 302 && login.headers.get('location') === 'soubory.php',
        'login returns visitors to the file browser');
    const pageResponse = await request(clients.guest, 'soubory.php');
    check(pageResponse.status === 200 && pageResponse.text.includes('Píseň &amp; text')
        && pageResponse.text.includes('old.wav') && !pageResponse.text.includes(relative)
        && !pageResponse.text.includes('Nepřístupná příloha') && !pageResponse.text.includes('Chybějící příloha'),
        'guest sees readable files, including archive audio, with no private paths or unavailable files');
    check((await request(clients.alice, 'soubory.php', {})).status === 405, 'file browser accepts read-only requests');

    const browser = await chromium.launch({
        headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath(),
    });
    try {
        const context = await browser.newContext({ viewport: { width: 320, height: 760 } });
        const [name, value] = clients.guest.cookie.split('=');
        await context.addCookies([{ name, value, url: base }]);
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(base + 'soubory.php');
        await page.waitForFunction(() => document.getElementById('file-count').textContent === '8 souborů');
        const opener = page.getByRole('button', { name: 'Možnosti' });
        const drawer = page.getByRole('dialog', { name: 'Možnosti' });
        const openSettings = async () => {
            await opener.click();
            await drawer.waitFor();
        };
        const closeSettings = async () => {
            await drawer.getByRole('button', { name: 'Zavřít možnosti' }).click();
            await drawer.waitFor({ state: 'hidden' });
            assert(await opener.evaluate(button => button === document.activeElement));
        };
        const fold = async name => {
            await openSettings();
            await drawer.getByRole('button', { name, exact: true }).click();
            await closeSettings();
        };
        const setFilter = async (label, value) => {
            await openSettings();
            await drawer.getByLabel(label).selectOption(value);
            await closeSettings();
        };
        await openSettings();
        assert.equal(await drawer.getByLabel('Typ souboru').count(), 1);
        await page.setViewportSize({ width: 1100, height: 760 });
        const sidebar = page.getByRole('complementary', { name: 'Možnosti zobrazení' });
        await sidebar.getByLabel('Typ souboru').waitFor();
        assert(await drawer.isHidden());
        assert(await sidebar.evaluate(panel => {
            const panelBox = panel.getBoundingClientRect();
            const treeBox = document.getElementById('file-tree').getBoundingClientRect();
            return panelBox.right < treeBox.left && Math.abs(panelBox.top - treeBox.top) < 1;
        }));
        await page.setViewportSize({ width: 320, height: 760 });
        await openSettings();
        await page.waitForFunction(() => {
            const box = document.getElementById('file-settings-drawer').getBoundingClientRect();
            return Math.abs(box.left) < 1 && box.top === 16 && box.right < innerWidth;
        });
        await page.mouse.click(318, 100);
        await drawer.waitFor({ state: 'hidden' });

        await fold('Sbalit vše');
        assert.equal(await page.locator('#file-tree details[open]').count(), 0);
        await fold('Rozbalit vše');
        assert.equal(await page.locator('#file-tree .file-entry:visible').count(), 8);
        assert.equal(await page.locator('#file-tree .file-size:visible').count(), 8);
        const exactSize = name => page.locator('.file-entry').filter({
            has: page.locator('.file-name').getByText(name, { exact: true }),
        }).locator('.file-size').getAttribute('title');
        assert.equal(await exactSize('demo.wav'), wav(4).length + ' B');
        assert.equal(await exactSize('Poznámky.txt'), Buffer.byteLength(text) + ' B');
        assert.equal(await exactSize('Text a akordy'), Buffer.byteLength('  C      G\nText z editoru') + ' B');
        await fold('Sbalit podsložky');
        assert.equal(await page.locator('#file-tree details[open]').count(), 3);
        assert.equal(await page.locator('#file-tree .file-entry:visible').count(), 0);
        await setFilter('Dostupnost', 'offline');
        assert(await page.getByText('Žádné soubory k zobrazení.').isVisible());
        await setFilter('Dostupnost', 'all');
        await setFilter('Typ souboru', 'image');
        assert.equal(await page.locator('#file-tree .file-entry:visible').count(), 1);
        assert.match(await page.getByRole('link', { name: 'Obal.png' }).getAttribute('href'), /preview=1$/);
        await setFilter('Typ souboru', 'pdf');
        assert.equal(await page.locator('#file-tree .file-entry:visible').count(), 1);
        await setFilter('Typ souboru', 'other');
        assert.equal(await page.locator('#file-tree').isVisible(), false);
        await setFilter('Typ souboru', 'text');
        assert.equal(await page.locator('#file-tree .file-entry:visible').count(), 2);
        await page.getByRole('button', { name: 'Poznámky.txt' }).click();
        await page.locator('#file-preview pre').waitFor();
        assert.equal(await page.locator('#file-preview pre').textContent(), text);
        assert.equal(await page.locator('#file-preview pre img').count(), 0);
        await page.getByRole('button', { name: 'Zavřít' }).click();
        await page.getByRole('button', { name: 'Text a akordy', exact: true }).click();
        await page.locator('#file-preview pre').filter({ hasText: 'Text z editoru' }).waitFor();
        await page.getByRole('button', { name: 'Zavřít' }).click();
        await setFilter('Typ souboru', 'audio');
        assert.equal(await page.locator('#file-tree .folder-icon').count(), 7);
        const dialog = page.locator('.audio-management[open]');
        const fileMenu = name => page.locator('.file-actions').filter({ has: page.locator('button').getByText(name, { exact: true }) });
        const demo = fileMenu('demo.wav');
        await demo.locator(':scope > button').click();
        assert.match(await dialog.getByRole('link', { name: 'Otevřít v editoru' }).getAttribute('href'), /view=looper$/);
        await dialog.getByRole('button', {name:'Sdílet',exact:true}).click();
        const link = new URL(await page.locator('#vz2-share-dialog input:visible').inputValue());
        assert(link.pathname.endsWith('/index.php') && link.searchParams.get('target')==='recording');
        assert.equal(link.searchParams.get('view'),'looper');
        await page.keyboard.press('Escape');
        const track = fileMenu('kytara.wav');
        await track.locator(':scope > button').click();
        assert.equal(await dialog.locator('strong').textContent(), 'kytara.wav');
        assert.match(await dialog.getByRole('link', { name: 'Otevřít v mixéru' }).getAttribute('href'), /view=mixer$/);
        assert(await dialog.evaluate(menu => {
            const width = menu.getBoundingClientRect();
            return width.left >= 0 && width.right <= innerWidth && width.width < innerWidth;
        }));
        await page.keyboard.press('Escape');
        assert.equal(await dialog.count(), 0);
        assert(await track.locator(':scope > button').evaluate(node => document.activeElement === node));

        const archivedFile = fileMenu('old.wav');
        assert.equal(await archivedFile.locator('.file-name').getAttribute('data-device-source'), 'web');
        await archivedFile.locator(':scope > button').click();
        assert.equal(await dialog.getByRole('link', { name: /^Otevřít/ }).count(), 0);
        assert.match(await dialog.getByRole('link', { name: 'Stáhnout' }).getAttribute('href'), /download=1$/);
        await dialog.getByRole('button', { name: 'Podržet v zařízení' }).click();
        await dialog.getByRole('button', { name: 'V zařízení' }).waitFor();
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => [...document.querySelectorAll('.file-name')]
            .some(label => label.textContent === 'old.wav' && label.dataset.deviceSource === 'offline'));
        assert.equal(await page.getByRole('button', { name: /Přehrát/ }).count(), 0);
        assert.equal(await page.locator('audio').count(), 0);
        await setFilter('Dostupnost', 'offline');
        assert.equal(await page.locator('#file-tree .file-entry:visible').count(), 1);
        assert(await archivedFile.isVisible());
        await setFilter('Typ souboru', 'text');
        assert(await page.getByText('Žádné soubory k zobrazení.').isVisible());
        await setFilter('Typ souboru', 'audio');
        await setFilter('Dostupnost', 'web');
        assert.equal(await page.locator('#file-tree .file-entry:visible').count(), 3);
        const cachedAudio = JSON.parse(await archivedFile.getAttribute('data-audio'));
        await page.evaluate(file => Vz2Downloads.removeKey(Vz2Downloads.key(file)), cachedAudio);
        await archivedFile.waitFor();
        assert.equal(await page.locator('#file-tree .file-entry:visible').count(), 4);
        await setFilter('Dostupnost', 'all');
        await setFilter('Typ souboru', 'all');
        assert.equal(await page.locator('#file-tree details[open]').count(), 3);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.locator('.standalone-menu > summary').click();
        for (const target of ['nahravky.php','playlisty.php','useky.php','matice.php','srovnavac.php','prehled.php','live.php']) {
            assert(await page.locator('.standalone-menu a[href="' + target + '"]').isVisible(), target);
        }
        assert.deepEqual(errors, []);
        check(true, 'browser: settings drawer and desktop sidebar, combined filters, byte sizes, file actions and navigation');
    } finally { await browser.close(); }
};
