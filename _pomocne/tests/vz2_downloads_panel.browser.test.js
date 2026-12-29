'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
(async () => {
    const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath() });
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
        page.setDefaultTimeout(6000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const read = file => fs.readFileSync(path.join(root, file), 'utf8');
        await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1"><style>${read('css/themes.css')}\n${read('css/vz2.css')}\n${read('css/vz2-workspaces.css')}\n${read('css/vz2-select.css')}</style><section id="offline-files" class="utility-panel"><div class="offline-files-list"></div><div class="offline-footer"><button id="offline-clear">Odebrat vše</button></div></section><script>
            window.VZ2 = {cachePrefix:'panel:'};
            window.idbKeyval = {createStore:()=>({}),keys:async()=>['panel:audio:1:test','panel:audio:1:old','panel:audio:2:test','panel:audio:3:test'],
                get:async id=>new File(['test'],id==='panel:audio:1:test'?'soubor-01.wav':'neplatny.wav')};
            </script><script>${read('js/vz2-downloads.js')}</script><script>
            window.watchCount = 0;
            const mark = Vz2Downloads.markLocal;
            Vz2Downloads.markLocal = (...args) => {
                const release = mark(...args);
                watchCount++;
                return () => { watchCount--; release(); };
            };
            window.fixture = { collections: [{id:1,title:'Skladba'}], recordings: [{id:1,collection_id:1,lifecycle:'active',title:'Jiný popisek',files:[{id:1,url:'file',sha256:'test',byte_size:4,original_name:'soubor-01.wav'},{id:2,url:null,sha256:'test'}]},
                {id:3,lifecycle:'active',collection_id:2,files:[{id:3,url:'other',sha256:'test',byte_size:7}]}] };
            </script><script>${read('js/vz2-audio.js')}</script><script>${read('js/vz2-notices.js')}</script><script>${read('js/vz2-select.js')}</script><script>${read('js/vz2-downloads-panel.js')}</script><script>document.addEventListener('DOMContentLoaded', () => { window.manager = window.Vz2DownloadsPanel.mount(document.querySelector('.offline-files-list'), () => window.fixture); manager.open(); });</script>`);
        const panel = page.locator('#offline-files');
        const rows = panel.locator('.download-file:visible');
        const only = panel.getByRole('switch', {name:'Jen uložené'});
        const label = panel.locator('.download-choices label').first();
        await label.getByRole('img', {name:'V zařízení'}).waitFor();
        assert.equal(await panel.getByText('soubor-01.wav', {exact:true}).count(),1);
        assert.equal(await panel.getByText('Jiný popisek').count(),0);
        assert.equal(await only.getAttribute('aria-checked'),'true');
        await only.tap();
        assert.equal(await rows.count(),2);
        await page.evaluate(() => manager.refresh());
        assert.equal(await only.getAttribute('aria-checked'),'false');
        await page.evaluate(() => manager.open());
        assert.equal(await only.getAttribute('aria-checked'),'true');
        await label.getByRole('img', {name:'V zařízení'}).waitFor();
        assert.equal(await rows.count(),1, 'Exclude obsolete, denied and truncated copies');
        assert.equal(await panel.locator('#offline-clear').count(),1);
        await panel.locator('summary').click();
        await panel.getByText('Fronta je prázdná.').waitFor();
        for (const [width,height] of [[320,568],[844,390],[768,1024],[1440,900],[390,844]]) {
            await page.setViewportSize({width,height});
            assert(await panel.evaluate(n=>n.scrollWidth<=n.clientWidth+1), 'panel width '+width);
            assert.equal(await rows.locator('button:visible').count(),2);
        }
        await only.tap();
        const geometry = await label.evaluate(el => { const label = el.getBoundingClientRect(), box = el.querySelector('input').getBoundingClientRect(); return { left: box.left - label.left, width: box.width }; });
        assert(geometry.left < 10 && geometry.width <= 20);
        await label.locator('input').check(); assert(await label.locator('input').isChecked());
        await panel.locator('.vz2-select-button').click(); await page.getByRole('option', { name:'Skladba', exact:true }).click();
        assert.equal(await panel.locator('select').inputValue(), '1');
        assert.equal(await page.evaluate(() => watchCount), 1, 'Release subscriptions when replacing the choices');
        await page.evaluate(() => {
            window.exportsMade = 0;

            URL.createObjectURL = () => { ++exportsMade; return 'blob:invalid'; };
            const read = idbKeyval.get;
            idbKeyval.get = async id => {
                const file = await read(id);
                fixture.recordings = [];
                idbKeyval.get = read;
                return file;
            };
        });
        await panel.getByRole('button', {name:'Uložit soubor do počítače'}).click();
        await panel.getByText('Místní kopie již není dostupná.', {exact:false}).first().waitFor();
        assert.equal(await page.evaluate(() => exportsMade), 0, 'Re-check permission after IDB resolves');
        assert.deepEqual(await page.evaluate(async () => {
            const id = 'panel:audio:1:test';
            const original = await Vz2Downloads.storedBlob(id);
            let finish;
            idbKeyval.get = () => new Promise(resolve => { finish = resolve; });
            const pending = Vz2Downloads.storedBlob(id);
            Vz2Downloads.revoke();
            finish(original);
            return [original.size, await pending, await Vz2Downloads.storedBlob(id)];
        }), [4, null, null]);
        assert.deepEqual(errors,[]);
        console.log('PASS single list, stored filter, compact controls, queue, permissions and collection filter');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
