'use strict';
// Render only the view, without touching auth, sessions or a database.
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const markup = execFileSync(process.env.PHP_BIN || 'php', ['-r', `
    function site_theme() { return 'dark'; }
    function auth_h($value) { return htmlspecialchars($value); }
    $wrong_credentials = $badLink = false;
    $login_username = $login_error = '';
    $login_action = '/beta/index.php';
    $offerRemember = true;
    $token = 'return-token';
    $s = file_get_contents('loginbox4.php');
    eval('?>'.substr($s,stripos($s,'<!doctype html>')));
`], {cwd:path.join(root,'php'), encoding:'utf8'});

(async () => {
    const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath()});
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!url.pathname.startsWith('/beta/')) return route.abort();
        const file = url.pathname.slice(6);
        if (file === 'index.php') return route.fulfill({contentType:'text/html', body:markup});
        return route.fulfill({path:path.join(root,file)});
    });
    try {
        await page.goto('http://vz.test/beta/index.php?v=2');
        assert.equal(await page.locator('form').getAttribute('action'), '/beta/index.php');
        assert.equal(await page.locator('[name=share_return]').inputValue(), 'return-token');
        assert.equal(await page.locator('.login-logo').evaluate(n => n.naturalWidth), 512);
        const icons = await page.evaluate(async () => {
            const url = document.querySelector('link[rel=manifest]').href;
            const manifest = await (await fetch(url)).json();
            const images = [document.querySelector('link[rel=icon]').href,
                document.querySelector('link[rel=apple-touch-icon]').href, ...manifest.icons.map(icon => new URL(icon.src,url).href)];
            const sizes = await Promise.all(images.map(async src => {
                const image = new Image();
                image.src = src;
                try { await image.decode(); } catch { throw Error('Image decode failed ' + src); }
                return image.naturalWidth;
            }));
            return {sizes,start:new URL(manifest.start_url,url).pathname,scope:new URL(manifest.scope,url).pathname};
        });
        assert.deepEqual(icons, {sizes:[48,192,192,512],start:'/beta/index.php',scope:'/beta/'});
        await page.addStyleTag({url:'http://vz.test/beta/css/vz2-punk.css'});
        const sections = ['skladby','zkousky','nahravky','looper','mixer','matice','useky',
            'poslech','playlisty','text-akordy','tabelatura','diskuse','napady'];
        for (const theme of ['dark','light']) {
            await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
            const dots = await page.evaluate(async names => {
                const sample = document.createElement('div');
                document.body.append(sample);
                for (const name of names) {
                    sample.className = 'punk punk-' + name;
                    const image = new Image();
                    image.src = new URL('meat/vz-punk/' + name + '.png', location.href).href;
                    await image.decode();
                    if (image.naturalWidth !== 256 || image.naturalHeight !== 256 ||
                        !getComputedStyle(sample).maskImage.includes(image.src)) throw Error(name);
                }
                sample.className = 'device-audio-dot';
                const colors = ['offline','web'].map(source => {
                    sample.dataset.deviceSource = source;
                    return getComputedStyle(sample).backgroundColor;
                });
                sample.remove();
                return colors;
            }, sections);
            assert.deepEqual(dots, theme === 'dark' ? ['rgb(128, 183, 129)','rgb(208, 128, 124)']
                : ['rgb(81, 129, 86)','rgb(180, 91, 88)']);
            for (const [width,height] of [[320,568],[390,844],[568,320],[844,390],[1440,900]]) {
                await page.setViewportSize({width,height});
                assert(await page.evaluate(() => {
                    const logo = document.querySelector('.login-logo').getBoundingClientRect();
                    const form = document.querySelector('form').getBoundingClientRect();
                    return document.documentElement.scrollWidth <= innerWidth && logo.top >= 0 &&
                        (form.top >= logo.bottom || form.left >= logo.right) && form.bottom <= innerHeight;
                }), theme + ' ' + width);
                if (theme === 'dark' && process.env.WORKSPACE_SCREENSHOT_DIR)
                    await page.screenshot({path:path.join(process.env.WORKSPACE_SCREENSHOT_DIR,'login-'+width+'.png')});
            }
        }
        assert.deepEqual(errors,[]);
        console.log('PASS login, form, favicon, home icons, subfolder manifest and both themes');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
