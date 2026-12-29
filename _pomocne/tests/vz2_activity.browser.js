'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

module.exports = async ({base,clients,check,remove,recordingId,song,rehearsal,mark}) => {
    const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath()});
    const page = await browser.newPage({viewport:{width:1366,height:840},timezoneId:'America/New_York'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(6000);
    const [name,value] = clients.admin.cookie.split('=');
    await page.context().addCookies([{name,value,url:base}]);
    const panel = page.locator('#activity'), search = panel.getByRole('searchbox');
    const rows = panel.locator('.log-entries > details');
    const open = async () => {
        await page.locator('.shell-menu > summary').click();
        await page.locator('#show-log').click();
        await rows.first().waitFor();
    };
    const shot = async name => {
        if (process.env.WORKSPACE_SCREENSHOT_DIR) await page.screenshot({path:process.env.WORKSPACE_SCREENSHOT_DIR+'/'+name+'.png'});
    };
    try {
        await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
        await page.goto(base+'index.php?v=2');
        await open();
        assert.equal(await panel.locator('.log-day').first().textContent(),'Dnes');
        await shot('desktop');
        await panel.locator('[data-card-help=activity]').click();
        await page.locator('#card-help-dialog').getByText('K čemu slouží Deník změn?').first().waitFor();
        await page.keyboard.press('Escape');
        const doomed = rows.filter({hasText:'K odstranění'});
        await doomed.locator('summary').click();
        assert.equal((await remove()).status,200);
        await doomed.getByRole('button',{name:'Otevřít playlist'}).click();
        await doomed.getByText('Položka už není dostupná.').waitFor();
        assert(await doomed.evaluate(n => n.open));
        check(true,'context help, object deleted after rendering and click without collapsing details');
        await panel.locator('#log-toggle').click();
        for (const [width,height] of [[320,568],[844,390],[768,1024],[1366,840]]) {
            await page.setViewportSize({width,height});
            await page.waitForTimeout(100);
            await shot('log-'+width);
            assert(await panel.evaluate(n=>[n,n.querySelector('.log-scroll'),n.querySelector('#log-options')].every(e=>e.scrollWidth<=e.clientWidth+1)
                && n.getBoundingClientRect().bottom<=innerHeight+1 && n.querySelector('.log-scroll').clientHeight>=70),'fit '+width);
        }
        check(true,'compact panel and filters fit phone, landscape, tablet and desktop');
        await panel.locator('[name=actor]').locator('..').getByRole('button').click();
        await page.getByRole('option',{name:/#2\)/}).click();
        await search.fill('Sestup');
        await panel.locator('#log-more').click();
        await rows.nth(99).waitFor();
        assert.equal(await panel.locator('.log-day').count(),1);
        assert.equal(await rows.count(),100);
        await search.fill('Nenalezeno');
        await panel.getByText('Žádné změny neodpovídají výběru.').waitFor();
        await panel.locator('#log-clear').click();
        await panel.locator('#log-toggle').click();
        let release;
        const delay = new Promise(resolve => { release = resolve; });
        await page.route('**/vz2.php?action=log&q=Sestup', async route => {
            await delay;
            await route.continue().catch(() => {});
        });
        const started = page.waitForRequest('**/vz2.php?action=log&q=Sestup');
        await search.fill('Sestup');
        await started;
        await search.fill('Původní');
        release();
        const legacy = rows.filter({hasText:'Původní'});
        await legacy.locator('summary').click();
        assert.equal(await rows.count(),1);
        assert.equal(await legacy.locator('.log-detail').textContent(),'Text <b>100%_</b>');
        assert.equal(await legacy.locator('.log-detail b').count(),0);
        await search.fill('');
        const batch = rows.filter({hasText:'54 záznamů'});
        await batch.locator('summary').click();
        await batch.getByText('Další záznamy operace').click();
        await batch.locator('details').nth(53).waitFor();
        assert.equal(await batch.locator('details').count(),54);
        check(true,'filter, page, clear, legacy text, expand large operation');
        async function follow(text,label) {
            const row = rows.filter({has:page.locator('summary').filter({hasText:text})}).first();
            await row.locator(':scope > summary').click();
            await row.getByRole('button',{name:label}).first().click();
            await panel.waitFor({state:'hidden'});
        }
        await rows.filter({hasText:'vytvořil skladbu'}).locator('summary').click();
        const songLink = panel.getByRole('button',{name:'Otevřít skladbu'});
        await songLink.evaluate(button => button.scrollIntoView({block:'center'}));
        const top = await panel.locator('.log-scroll').evaluate(n=>n.scrollTop);
        await songLink.click();
        await panel.waitFor({state:'hidden'});
        assert.equal(new URL(page.url()).searchParams.get('collection_id'),String(song.id));
        await open();
        assert(await batch.evaluate(n=>n.open));
        assert.equal(await panel.locator('.log-scroll').evaluate(n=>n.scrollTop),top);
        await follow('Čtvrtek','Otevřít zkoušku');
        assert.equal(new URL(page.url()).searchParams.get('collection_id'),String(rehearsal.id));
        await open();
        await follow('Mapa skladby','Otevřít mapu skladby');
        await page.locator('#song-map-content').waitFor();
        await open();
        await follow('Na koncert','Otevřít playlist');
        await page.locator('#pl-title').filter({hasText:'Na koncert'}).waitFor();
        await open();
        await follow('přidal značku','Otevřít úsek');
        await page.locator('#segments-workspace [data-segment-id="t'+mark.id+'"]').first().waitFor();
        await open();
        await search.fill('Závěr zkoušky');
        const recorded = rows.filter({hasText:'2 záznamy'});
        await recorded.locator(':scope > summary').click();
        await recorded.locator('details').first().locator('summary').click();
        await recorded.getByRole('button',{name:'Najít nahrávku'}).click();
        await panel.waitFor({state:'hidden'});
        await page.locator('#recording-'+recordingId).waitFor();
        await open();
        assert.equal(await search.inputValue(),'Závěr zkoušky');
        assert(await recorded.locator('details').first().evaluate(n=>n.open));
        await panel.locator('[data-close-utility]').click();
        const files = page.locator('#offline-files');
        const only = files.getByRole('switch',{name:'Jen uložené'});
        const showFiles = async () => {
            await page.locator('.shell-menu > summary').click();
            await page.locator('#show-offline').click();
            assert.equal(await only.getAttribute('aria-checked'),'true');
        };
        await showFiles();
        await only.click();
        page.once('dialog', dialog => dialog.accept());
        await files.locator('#offline-clear').click();
        await files.locator('.download-file:visible').first().waitFor();
        assert.equal(await only.getAttribute('aria-checked'),'false');
        await files.locator('[data-close-utility]').click();
        await showFiles();
        check(true,'stored-only resets on open and stays off after clearing local files');
        assert.deepEqual(errors,[]);
        check(true,'collection, map, playlist, segment, recording and return with filter and open rows');
    } catch (e) {
        console.log('Browser errors',errors);
        await shot('failure');
        throw e;
    } finally { await browser.close(); }
};
