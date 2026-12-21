'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

module.exports = async ({ base, clients, request, check, db, playlist, ids, primaryFile, sourcePaths }) => {
    const anonymous = await request(clients.anon, 'nahravky.php');
    assert.equal(anonymous.status, 302);
    assert.equal(anonymous.headers.get('location'), 'index.php?v=2&continue=nahravky');
    const login = await request(clients.anon, 'index.php?v=2&continue=nahravky',
        { submit_single:'1', username:'alice', heslo:'alice-test' }, { form:true });
    assert.equal(login.headers.get('location'), 'nahravky.php');
    check(true, 'standalone entry redirects to login and returns to Nahrávky');
    const browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath(),
        args:['--autoplay-policy=no-user-gesture-required'] });
    try {
        const page = await browser.newPage({ viewport:{ width:350, height:800 }, acceptDownloads:true });
        page.setDefaultTimeout(7500);
        const requests = [], errors = [];
        page.on('request', r => requests.push(r.url()));
        page.on('pageerror', e => errors.push(e.message));
        async function open(who) {
            const [name, value] = clients[who].cookie.split('=');
            await page.context().addCookies([{ url:base, name, value }]);
            await page.goto(base + 'nahravky.php');
        }
        await open('alice');
        const row = id => page.locator('[data-item="' + id + '"]');
        const audio = page.locator('#recordings-header audio');
        const menu = id => row(id).getByRole('button', { name:'Akce nahrávky' }).click();
        const media = () => requests.filter(url => url.includes('vz2_files.php'));
        await page.getByRole('button', { name:'Žádaná skladba', exact:true }).click();
        assert.equal(media().length, 0);
        assert.equal(await audio.count(), 0);
        await row(ids.timed).locator('.vz2-local-play').click();
        await page.waitForFunction(() => document.querySelector('#recordings-header audio')?.readyState >= 2);
        assert(media().some(url => new URL(url).searchParams.get('id') === String(primaryFile)));
        assert.equal(await audio.evaluate(a => a.loop), false);
        assert.equal(page.url(), base + 'nahravky.php');
        await row(ids.plain).locator('.vz2-local-play').click();
        await page.waitForFunction(() => document.querySelector('#recordings-header audio')?.currentTime >= .5);
        await page.waitForFunction(() => document.querySelector('.vz2-local-controls small')?.textContent === 'Nahrávka dohrála.');
        assert(await audio.evaluate(a => a.paused && a.currentTime < 1.8));
        await row(ids.open).locator('.vz2-local-play').click();
        await page.waitForFunction(() => document.querySelector('#recordings-header audio')?.currentTime >= 3);
        assert(await audio.evaluate(a => a.duration > 9));
        await row(ids.open).getByRole('button', { name:/^Pozastavit/ }).click();
        await page.getByRole('button', { name:'Rozpracované odstranění', exact:true }).click();
        await row(ids.historic).locator('.vz2-plays-main .vz2-plays-label').click();
        await row(ids.historic).getByText('Soubor není zpřístupněn.').waitFor();
        assert.equal(await row(ids.historic).getByRole('button', { name:'Akce nahrávky' }).count(), 0);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (process.env.VZ2_RECORDINGS_SCREENSHOT) {
            await page.evaluate(() => scrollTo(0, 0));
            await page.screenshot({ path:process.env.VZ2_RECORDINGS_SCREENSHOT, fullPage:true });
        }
        check(true, 'Chromium: preferred clip, bounded segment stop, open segment seek, historic detail, mobile layout');

        await menu(ids.timed);
        const dl = page.waitForEvent('download');
        await row(ids.timed).getByRole('button', { name:'Stáhnout výstřižek' }).click();
        assert.match((await dl).suggestedFilename(), /výstřižek\.wav/);
        await menu(ids.timed);
        await row(ids.timed).getByRole('button', { name:'Podržet v zařízení' }).click();
        await row(ids.timed).getByRole('img', { name:'V zařízení' }).waitFor();
        await row(ids.timed).locator('.vz2-local-play').click();
        await row(ids.timed).locator('.vz2-local-play[data-play-source=offline]').waitFor();
        await page.waitForFunction(() => document.querySelector('#recordings-header audio')?.paused === false);
        await row(ids.timed).locator('.vz2-local-play').click();
        await menu(ids.timed);
        await row(ids.timed).getByRole('button', { name:'Přidat do playlistu' }).click();
        await page.locator('#recordings-playlist-choice').selectOption(String(playlist.id));
        await page.getByRole('button', { name:'Přidat', exact:true }).click();
        await page.getByText('Přidáno do playlistu').waitFor();
        const saved = db('SELECT id,play_id FROM vz2_playlist_items WHERE playlist_id=? ORDER BY position', [playlist.id]);
        assert.deepEqual(saved.map(item => item.play_id), [null, Number(ids.timed.slice(5))]);
        assert.equal(saved[0].id, playlist.items[0].id);
        for (const file of sourcePaths) fs.renameSync(file, file + '.held');
        try {
            await row(ids.timed).locator('.vz2-local-play').click();
            const status = row(ids.timed).locator('.vz2-local-controls');
            await status.getByText('Audio už není dostupné.', { exact:false }).waitFor();
            assert.equal(await audio.count(), 0);
            await page.route(url => url.searchParams.get('id') === ids.timed, route => route.abort(), { times:1 });
            await row(ids.timed).locator('.vz2-local-play').click();
            await status.getByText(/Neplatný zdroj|není dostupné/).waitFor({ timeout:1500 });
            assert.equal(await audio.count(), 0);
        } finally {
            for (const file of sourcePaths) fs.renameSync(file + '.held', file);
        }
        check(true, 'recordings: confirmed server refusal stays authoritative when retry loses network and a local copy exists');
        await menu(ids.timed);
        await page.addInitScript(() => {
            window.segmentStarts = 0;
            document.addEventListener('play', event => {
                if (event.target.id === 'segments-audio') window.segmentStarts++;
            }, true);
        });
        await row(ids.timed).getByRole('button', { name:'Otevřít v Úsecích' }).click();
        await page.waitForURL(/useky\.php\?.*time_ms=1000/);
        await page.locator('#segments-selection').waitFor({ state:'visible' });
        await page.waitForFunction(() => {
            const audio = document.getElementById('segments-audio');
            return audio.readyState >= 1 && Math.abs(audio.currentTime - 1) < .05;
        });
        assert(await page.locator('#segments-audio').evaluate(element => !!element.currentSrc && element.paused));
        assert.equal(await page.evaluate(() => window.segmentStarts), 0);
        await page.locator('#segments-play').click();
        await page.waitForFunction(() => window.segmentStarts === 1 && !document.getElementById('segments-audio').paused);
        await open('guest');
        await page.getByRole('button', { name:'Žádaná skladba', exact:true }).click();
        await menu(ids.timed);
        assert.equal(await row(ids.timed).getByRole('button', { name:'Přidat do playlistu' }).isDisabled(), true);
        await page.keyboard.press('Escape');
        await require('./vz2_recording_actions.browser').viewports(page,row(ids.timed));
        assert.deepEqual(errors, []);
        check(true, 'Chromium: downloads, offline playback, revision-aware append, editor link and guest rights');
    } finally { await browser.close(); }
};
