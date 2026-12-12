'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { head, legacy } = require('./browser_compat_fixture');
const root = path.resolve(__dirname, '../..');
(async () => {
    const executablePath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, chromium.executablePath(),
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p));
    const browser = await chromium.launch({ headless: true, executablePath });
    try {
        for (const old of [false, true]) {
            const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
            page.on('pageerror', e => errors.push(e.message));
            if (old) await page.addInitScript(legacy);
            await page.addInitScript(() => { window.originalAt = Array.prototype.at; window.originalClone = window.structuredClone; window.originalModal = document.createElement('dialog').showModal; });
            await page.route('http://compat.test/**', route => {
                const url = new URL(route.request().url());
                if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8">' + head +
                    '<button id="trigger">Open</button><section id="parent" style="transform:translateX(0)"><dialog id="dialog"><form method="dialog"><input autofocus><button value="ok">OK</button></form></dialog></section>' });
                return route.fulfill({ contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript', body: fs.readFileSync(path.join(root, url.pathname)) });
            });
            await page.goto('http://compat.test/');
            assert.equal(await page.evaluate(() => {
                const child = document.createElement('b'), parent = document.createElement('div'); parent.append(child);
                parent.replaceChildren(child, 'text');
                const original = { date: new Date(123), map: new Map([['x', 1]]), bytes: new Uint8Array([3, 5]) }; original.self = original;
                const copy = structuredClone(original);
                return [1, 2].at(-1) === 2 && parent.firstChild === child && parent.textContent === 'text' &&
                    copy !== original && copy.self === copy && copy.date.getTime() === 123 && copy.map.get('x') === 1 && copy.bytes[1] === 5;
            }), true);
            assert.deepEqual(await page.evaluate(async () => (await Promise.allSettled([Promise.resolve(1), Promise.reject('x')])).map(x => x.status)), ['fulfilled', 'rejected']);
            assert.equal(await page.evaluate(() => {
                const target = document.createElement('div'), controller = new AbortController(); let n = 0;
                const listener = () => n++;
                target.addEventListener('x', listener, { signal: controller.signal });
                target.dispatchEvent(new Event('x')); controller.abort(); target.dispatchEvent(new Event('x'));
                const once = new AbortController(); target.addEventListener('x', listener, { signal: once.signal, once: true });
                target.dispatchEvent(new Event('x')); target.dispatchEvent(new Event('x'));
                target.addEventListener('x', listener, { signal: once.signal }); target.removeEventListener('x', listener); target.dispatchEvent(new Event('x'));
                target.addEventListener('x', listener, { signal: controller.signal }); target.dispatchEvent(new Event('x'));
                return n;
            }), 2);
            await page.evaluate(() => {
                window.mediaChanges = 0; const media = matchMedia('(max-width: 500px)');
                const listener = () => window.mediaChanges++;
                media.addEventListener('change', listener); window.removeMediaListener = () => media.removeEventListener('change', listener);
                document.getElementById('trigger').focus(); document.getElementById('dialog').showModal();
            });
            assert.equal(await page.evaluate(() => Vz2Compat.isModal(document.getElementById('dialog'))), true);
            await page.keyboard.press('Tab');
            assert.equal(await page.evaluate(() => document.getElementById('dialog').contains(document.activeElement)), true);
            await page.evaluate(() => document.getElementById('dialog').addEventListener('cancel', e => e.preventDefault(), { once: true }));
            await page.keyboard.press('Escape'); assert.equal(await page.locator('#dialog').evaluate(n => n.open), true);
            await page.keyboard.press('Escape'); assert.equal(await page.locator('#dialog').evaluate(n => n.open), false);
            assert.equal(await page.evaluate(() => document.activeElement.id), 'trigger');
            assert.equal(await page.locator('#dialog').evaluate(n => n.parentElement.id), 'parent');
            await page.evaluate(() => document.getElementById('dialog').showModal());
            await page.locator('#dialog button').click();
            assert.equal(await page.locator('#dialog').evaluate(n => n.returnValue), 'ok');
            assert.equal(await page.evaluate(() => {
                const host = document.createElement('div'); host.innerHTML = '<dialog><button>Close</button></dialog>'; document.body.append(host);
                const d = host.firstChild; d.show(); const inline = d.open && !Vz2Compat.isModal(d); d.close();
                d.showModal(); const modal = Vz2Compat.isModal(d); d.close(); return inline && modal && d.parentElement === host;
            }), true);
            await page.setViewportSize({ width: 800, height: 600 });
            await page.waitForFunction(() => mediaChanges === 1);
            await page.evaluate(() => removeMediaListener());
            await page.setViewportSize({ width: 390, height: 500 });
            if (old) await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--vz2-vh') === '5px');
            else assert.equal(await page.evaluate(() => Array.prototype.at === originalAt && structuredClone === originalClone && document.createElement('dialog').showModal === originalModal), true);
            assert.deepEqual(errors, []); await page.close();
            console.log('PASS: ' + (old ? 'legacy fallbacks' : 'native APIs') + ', cloning, DOM, abort, media queries, static/dynamic dialogs, focus, cancel and forms');
        }
        const page = await browser.newPage();
        await page.setContent('<html class="vz2-booting"><head><style>' + fs.readFileSync(path.join(root, 'css/browser-compat.css'), 'utf8') + '</style></head><body><div id="vz2-boot">Loading</div></body></html>');
        await page.evaluate(() => { window.ResizeObserver = undefined; });
        await page.addScriptTag({ path: path.join(root, 'js/browser-compat.js') });
        assert(await page.locator('#vz2-browser-notice').isVisible()); assert.equal(await page.locator('#vz2-boot').isVisible(), false);
        console.log('PASS: unsupported browser receives a visible explanation');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
