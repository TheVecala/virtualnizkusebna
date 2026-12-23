'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawn} = require('node:child_process');

module.exports = async ({web, temp, db, check, base, php}) => {
    db(fs.readFileSync(path.join(web, 'migrations/017_remember.sql'), 'utf8'));
    const config = path.join(web, 'config.php');
    const original = fs.readFileSync(config, 'utf8');
    const readOnly = original.replace("define('VZ2_WRITES_ENABLED',true)", "define('VZ2_WRITES_ENABLED',false)");
    fs.writeFileSync(config, readOnly);
    // Pouze testovací kopie simuluje HTTPS před startem session.
    const session = path.join(web, 'php/inc/session.php');
    fs.appendFileSync(session, "\n$_SERVER['HTTPS']='on';\n");
    const socket = require('node:net').createServer();
    await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
    const host = '127.0.0.1:' + socket.address().port;
    await new Promise(resolve => socket.close(resolve));
    const parallel = spawn(php, ['-d','session.save_path='+temp,'-S',host,'-t',web], {stdio:'ignore'});
    const name = '__Host-vz2-beta-remember';
    const digest = token => crypto.createHash('sha256').update(token).digest('hex');
    const count = () => db('SELECT COUNT(*) n FROM auth_devices')[0].n;
    async function send(jar, fields, csrf, origin=base) {
        const headers = {Cookie:Object.entries(jar).map(([k,v])=>k+'='+v).join('; ')};
        if (csrf) headers['X-CSRF-Token'] = csrf;
        const r = await fetch(origin+(csrf?'php/ajax/vz2.php':'index.php'), {
            headers, redirect:'manual', method:fields?'POST':'GET', body:fields?new URLSearchParams(fields):undefined
        });
        const cookies = r.headers.getSetCookie();
        for (const cookie of cookies) {
            const [k,v] = cookie.split(';')[0].split('=');
            jar[k] = v;
        }
        const text = await r.text();
        const match = text.match(/window.VZ2=(.*?);/);
        return {status:r.status, cookies, app:match && JSON.parse(match[1]), text};
    }
    async function login(username, choice='remember') {
        const jar = {};
        const form = await send(jar);
        check(form.text.includes('value="remember">Přihlásit</button>') &&
            form.text.includes('value="1">Přihlásit jednorázově</button>') &&
            !form.text.includes('Přihlašovací cookie'), 'login labels and no cookie notice');
        const share_return = form.text.match(/name="share_return" value="([^"]+)"/)[1];
        const before = JSON.stringify(jar);
        const r = await send(jar, {username,heslo:(username==='host'?'guest':username)+'-test',submit_single:choice,share_return});
        check(r.status===302 && JSON.stringify(jar)!==before,'password login and session rotation '+username);
        if (choice==='remember' && username!=='host') {
            const header = r.cookies.find(c=>c.startsWith(name+'='));
            check(header && ['Secure','HttpOnly','SameSite=Lax','path=/','Max-Age=777'].every(x=>header.toLowerCase().includes(x.toLowerCase())) && !/domain=/i.test(header),'90-day host-only cookie flags');
        }
        return jar;
    }
    try {
        check(!(await login('host'))[name] && !(await login('alice','1'))[name] && count()===0,'guest and session-only login');
        const a = await login('alice'), b = await login('alice');
        const old = a[name], oldSession = {...a};
        const first = (await send(a)).app;
        check(count()===2 && !first.write && !first.admin && db('SELECT token_hash FROM auth_devices WHERE token_hash=?',[digest(old)]).length===1,'two devices, hashed secret, read-only musician');
        const tabs = [{[name]:old},{[name]:old}];
        const pages = await Promise.all(tabs.map((jar,i)=>send(jar,null,null,i?'http://'+host+'/':base)));
        check(pages.every(p=>p.app?.csrf===first.csrf) && tabs.filter(j=>j[name]!==old).length===1,'parallel PHP workers restore, rotate once, preserve CSRF');
        const current = tabs.find(j=>j[name]!==old);
        db('UPDATE auth_devices SET previous_until=0,expires_at=UNIX_TIMESTAMP()+10 WHERE token_hash=?',[digest(current[name])]);
        check(!(await send({[name]:old})).app,'retired token rejected');
        check((await send(current)).app && db('SELECT expires_at-UNIX_TIMESTAMP() ttl FROM auth_devices WHERE token_hash=?',[digest(current[name])])[0].ttl>=7775990,'sliding expiry');
        check((await send(current,{action:'upload'},first.csrf)).status===403,'data writes still denied');
        check((await send(current,{action:'logout'},first.csrf)).status===200 && count()===1 && !(await send(oldSession)).app,'logout revokes other session of same device');
        check((await send({[name]:b[name]})).app?.userId===first.userId,'other device still works');
        db('UPDATE auth_devices SET expires_at=UNIX_TIMESTAMP()');
        check(!(await send(b)).app && count()===0,'expiry also enforced with a live SID');
        const admin = await login('admin');
        fs.writeFileSync(config,readOnly.replace("'beta'","'alpha'"));
        check(!(await send({'__Host-vz2-alpha-remember':admin[name]})).app,'beta token refused on alpha even if renamed');
        fs.writeFileSync(config,readOnly);
        check((await send({[name]:admin[name]})).app?.admin,'admin rights restored');
        db("UPDATE users SET password_hash='changed' WHERE username='admin'");
        check(!(await send(admin)).app && count()===0,'password change on shared DB revokes access');
        if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
            const launch = () => require('playwright').chromium.launchPersistentContext(path.join(temp,'profile'), {
                executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
            });
            let browser = await launch();
            try {
                let page = browser.pages()[0];
                await page.goto(base+'index.php');
                await page.fill('#login-username','alice');
                await page.fill('#login-password','alice-test');
                await page.click('[value=remember]');
                await page.waitForFunction(()=>window.VZ2?.userId, null, {timeout:5000});
                async function overview() {
                    const response = page.waitForResponse(r => r.url().endsWith('/vz2_overview.php'), {timeout:8000});
                    await page.locator('[data-workspace-target="overview"]:visible').click({timeout:8000});
                    const result = await response;
                    check(result.status() === 200 && (await result.json()).ok, 'embedded overview accepts remembered account');
                    await page.locator('#overview-output:not([hidden])').waitFor({timeout:8000});
                }
                await overview();
                const stored = (await browser.cookies()).find(c=>c.name===name);
                check(stored?.secure && stored.httpOnly && stored.sameSite==='Lax','Chromium stored Secure cookie on trusted loopback');
                await browser.close();
                browser = await launch();
                page = browser.pages()[0];
                // Chromium může obnovit i dočasné cookies. Vynutíme ztrátu samotné PHP relace.
                await browser.clearCookies({name:/^VZ2SID/});
                check(!(await browser.cookies()).some(c=>c.name.startsWith('VZ2SID')),'PHP cookie removed after browser exit');
                await page.goto(base+'index.php');
                check(await page.evaluate(()=>window.VZ2?.userId)===first.userId,'Chromium restart with same profile restores login');
                await browser.clearCookies({name:/^VZ2SID/});
                await overview();
                await page.evaluate(async () => {
                    const response = await fetch('php/ajax/vz2.php',{method:'POST',body:new URLSearchParams({action:'logout',csrf:window.VZ2.csrf})});
                    if (!response.ok) throw Error('logout failed');
                });
                check(!(await browser.cookies()).some(c=>c.name===name),'browser removes persistent cookie');
            } finally { await browser.close(); }
        }
        const member = await login('bob');
        db("UPDATE users SET active=0 WHERE username='bob'");
        check(!(await send({[name]:member[name]})).app && count()===0,'deactivated account');
    } finally { parallel.kill(); }
};
