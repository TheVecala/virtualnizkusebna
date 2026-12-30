'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { v1, text } = require('./vz2_tv21.fixture');
const Score = require('../../js/vz2-beat-score');

module.exports = async ({base,clients,request,good,check,web,temp,db}) => {
    const song = await good('admin',{action:'collection_create',kind:'song',title:'TV2.5'});
    const endpoint = 'php/ajax/vz2_content.php';
    const query = {kind:'song_map',collection_id:song.id};
    const get = async (revision) => (await request(clients.admin,endpoint+'?'+new URLSearchParams({
        action:'document',...query,...(revision ? {revision} : {})
    }))).json();
    const saved = await request(clients.admin,endpoint,{action:'document_save',...query,current_revision:0,body:JSON.stringify(v1)});
    assert.equal(saved.status,200,saved.text);
    const config = path.join(web,'config.php'), original = fs.readFileSync(config,'utf8');
    const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath()});
    const errors = [];
    const click = (where,name)=>where.getByRole('button',{name,exact:true}).click();
    const replace = 'Nahradit detailem V2';
    async function open(mobile=false,who='admin',target=song) {
        const page = await browser.newPage({viewport:mobile ? {width:360,height:740} : {width:1440,height:940},
            isMobile:mobile,hasTouch:mobile,permissions:['clipboard-read','clipboard-write']});
        const [name,value] = clients[who].cookie.split('=');
        await page.context().addCookies([{name,value,url:base}]);
        page.on('pageerror',e=>errors.push(e.message));
        await page.route('**/*',async route=>{
            const url = route.request().url();
            if (!url.startsWith(base)) return route.abort();
            if (url.endsWith('/vz2.php?action=catalog')) await page.waitForLoadState('domcontentloaded');
            return route.continue();
        });
        await page.goto(base+'index.php?v=2&collection_id='+target.id);
        await page.waitForFunction(()=>!document.documentElement.classList.contains('vz2-booting'));
        if (mobile) await page.locator('[data-mobile-panel=tablature]').click();
        else {
            const toggle = page.locator('[data-desktop-panel=tablature]');
            if (await toggle.getAttribute('aria-pressed')==='false') await toggle.click();
        }
        const host = page.locator('#song-map-content'), bar = host.locator('.song-map-bar').first();
        await click(host,'Edit');
        await bar.click();
        const editor = page.locator('.song-map-editor'), grid = page.locator('.beat-editor[open]');
        await editor.waitFor();
        return {page,host,bar,editor,grid,tools:grid.locator('.beat-tools'),hits:grid.locator('.beat-hit')};
    }
    const list = (who,id) => request(clients[who],endpoint+'?action=beat_templates'+(id ? '&id='+id : ''));
    const setup = {action:'beat_template_save',name:'Živě',revision:0,
        body:JSON.stringify({version:1,rows:[{instrument:'SD',label:'Malý buben'}]})};
    const save = (who,fields={},options) => request(clients[who],endpoint,{...setup,...fields},options);
    try {
        assert.equal((await save('admin')).status,403);
        assert.equal((await list('admin')).status,403);
        const off = await open();
        assert.equal(await off.editor.getByRole('button',{name:replace}).count(),0);
        await off.page.context().close();
        fs.writeFileSync(config,original + "\ndefine('VZ2_SONG_MAP_V3_WRITES',true);\n");
        assert.equal((await save('admin',{},{noCsrf:true})).status,403);
        assert.equal((await save('guest')).status,403);
        assert.equal((await list('guest')).status,403);
        assert.equal((await list('anon')).status,401);
        const row = {instrument:'HH',label:''};
        for (const bad of [[],[null],[{...row,cells:['ghost']}],[{...row,id:'1234'}],
            [{...row,instrument:'ZZ'}],[{...row,label:'x'.repeat(201)}],[{...row,label:'a\nb'}]]) {
            assert.equal((await save('alice',{body:JSON.stringify({version:1,rows:bad})})).status,400);
        }
        for (const body of ['{','a'.repeat(65537),JSON.stringify({version:2,rows:[row]}),
            JSON.stringify({version:1,rows:[row],notes:'x'}),setup.body.replace('{','{"version":1,')]) {
            assert.equal((await save('alice',{body})).status,400);
        }
        assert.equal((await save('alice',{name:'  '})).status,400);
        assert.deepEqual((await list('admin')).json().templates,[]);
        check(true,'TV2.5: server flag, auth, guest, CSRF, size, version, invalid names, notes, duplicate keys and hits rejected');

        const created = await save('alice');
        assert.equal(created.status,200,created.text);
        const first = created.json().template;
        const change = {id:first.id,revision:first.revision};
        assert.equal((await save('alice')).status,409);
        assert.equal((await save('bob',change)).status,403);
        assert.equal((await list('bob',first.id)).json().template.can_update,false);
        assert.equal((await list('admin',first.id)).json().template.can_update,true);
        const writes = await Promise.all(['A','B'].map(name=>save('alice',{...change,name})));
        assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
        assert.equal((await list('admin',first.id)).json().template.revision,2);
        assert.equal((await save('admin',change)).status,409);
        assert.equal(db("SELECT id FROM vz2_activity_log WHERE target_type='beat_template'").length,2);
        db(fs.readFileSync(path.join(web,'migrations/018_vz2_beat_templates.sql'),'utf8'));
        assert.equal((await list('alice',first.id)).json().template.revision,2);
        check(true,'TV2.5: author permissions, unique name, concurrent revision guard, audit and repeat migration');

        const future = JSON.stringify({version:2,rows:[row],extra:'future'});
        db('UPDATE vz2_beat_templates SET body=? WHERE id=?',[future,first.id]);
        assert.equal((await list('alice',first.id)).status,400);
        assert.equal((await save('alice',{...change,revision:2})).status,400);
        assert.equal(db('SELECT body FROM vz2_beat_templates WHERE id=?',[first.id])[0].body,future);
        db('UPDATE vz2_beat_templates SET body=? WHERE id=?',[setup.body,first.id]);
        check(true,'TV2.5: unsupported stored format cannot be silently overwritten');

        const {page,host,bar,editor,grid,tools,hits} = await open();
        const confirm = async (where,name,accept,match) => {
            let question;
            page.once('dialog',async dialog=>{
                question = dialog.message();
                if (accept) await dialog.accept(); else await dialog.dismiss();
            });
            await click(where,name);
            assert.match(question,match);
        };
        await click(editor,replace);
        assert.equal(await grid.locator('.beat-reference pre').textContent(),text.replace(/\r\n?/g,'\n'));
        assert.equal(await grid.locator('.beat-hit[data-empty=false]').count(),0);
        await hits.first().click();
        await click(grid,'Zrušit');
        assert.equal(await editor.locator('textarea').inputValue(),text.replace(/\r\n?/g,'\n'));
        await click(editor,replace);
        assert.equal(await hits.first().textContent(),'-');
        await confirm(grid,'Uložit',false,/nemá žádné údery/);
        await hits.first().click();
        await grid.locator('.beat-keys button').nth(4).click();
        await hits.nth(1).click();
        await page.screenshot({path:path.join(temp,'reference.png')});
        check(true,'TV2.5: server guard, exact reference, empty new grid, cancel, empty warning and manual input');

        await click(grid,'Textový náhled');
        assert.equal(await tools.locator('textarea,input,[contenteditable]').count(),0);
        const preview = await tools.locator('pre').textContent();
        assert.match(preview,/HH \| x \(o\) - - \|/);
        await click(tools,'Kopírovat do schránky');
        await tools.getByText('Zkopírováno.').waitFor();
        assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),preview);
        await page.keyboard.press('Escape');
        await tools.waitFor({state:'hidden'});
        await click(grid,'Šablony');
        await tools.locator('select').selectOption({label:'Rock'});
        await confirm(tools,'Použít šablonu',false,/údery/);
        assert.equal(await grid.locator('.beat-name').count(),3);
        await confirm(tools,'Použít šablonu',true,/údery/);
        assert.equal(await grid.locator('.beat-name').count(),8);
        assert.equal(await hits.nth(33).textContent(),'(o)');
        await click(grid,'Zpět');
        assert.equal(await hits.nth(1).textContent(),'(o)');
        check(true,'TV2.5: real clipboard, read-only preview, template cancellation, preserved hits and undo');

        await confirm(grid,'Uložit',true,/náhradu/);
        await click(editor,'Vrátit změny detailu');
        assert.equal(await editor.locator('textarea').inputValue(),text.replace(/\r\n?/g,'\n'));
        const prepare = async () => {
            await click(editor,replace);
            await hits.first().click();
            await confirm(grid,'Uložit',true,/náhradu/);
        };
        await prepare();
        await click(editor,'Zrušit'); await click(editor,'Zahodit');
        await bar.click();
        await prepare();
        await click(editor,'Použít');
        await click(host,'Zpět');
        await bar.click();
        assert.equal(await editor.locator('textarea').inputValue(),text.replace(/\r\n?/g,'\n'));
        await prepare();
        await click(editor,'Použít');
        assert.deepEqual(JSON.parse((await get()).version.body),v1);
        await click(host,'Uložit tabelaturu');
        await host.getByText('Tabelatura uložena · verze 2',{exact:true}).waitFor();
        const map = JSON.parse((await get()).version.body);
        assert.equal(map.sections[0].bars[0].detail.ref,map.details[0].id);
        assert.equal(map.details[0].rows[0].cells[0],'cymbal');
        assert.equal((await get(1)).version.body,JSON.stringify(v1));
        await page.context().close();
        check(true,'TV2.5: revert replacement, cancel parent, map undo, explicit save as revision 2 and intact original history');

        const phone = await open(true);
        await click(phone.editor,'Detail taktu');
        await click(phone.grid,'Textový náhled');
        assert.equal(await phone.tools.locator('pre').textContent(),Score.textPreview(map.details[0]));
        await phone.page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
        await click(phone.tools,'Kopírovat do schránky');
        assert.equal(await phone.page.evaluate(()=>getSelection().toString()),Score.textPreview(map.details[0]));
        await click(phone.tools,'Zavřít');
        await click(phone.grid,'Šablony');
        await phone.page.screenshot({path:path.join(temp,'phone-templates.png')});
        assert(await phone.grid.evaluate(el=>el.clientWidth>=el.scrollWidth-1 && el.clientHeight>=el.scrollHeight-1));
        await click(phone.tools,'Zavřít');
        await click(phone.grid,'+ Řádek');
        await phone.grid.locator('.beat-name').last().click();
        const settings = phone.grid.locator('.beat-row-settings');
        await settings.locator('select').selectOption('HH');
        await settings.locator('input').fill('Druhá HH 🥁');
        await click(settings,'Použít');
        await click(phone.grid,'Šablony');
        const custom = 'Klub <A>';
        await phone.tools.locator('input').fill(custom);
        await click(phone.tools,'Uložit novou šablonu');
        await phone.tools.getByText('Šablona uložena pro celou kapelu.').waitFor();
        const item = (await list('alice')).json().templates.find(t=>t.name===custom);
        const expected = [...Score.templateRows(map.details[0]),{instrument:'HH',label:'Druhá HH 🥁'}];
        assert.deepEqual(JSON.parse(db('SELECT body FROM vz2_beat_templates WHERE id=?',[item.id])[0].body),
            {version:1,rows:expected});
        await click(phone.tools,'Zavřít');
        await click(phone.grid,'Zrušit');
        assert.deepEqual(JSON.parse((await get()).version.body),map);
        check(true,'TV2.5: rotated phone, clipboard fallback, shared template without hits, independent of cancelling score');

        const other = await good('admin',{action:'collection_create',kind:'song',title:'TV2.5 druhá skladba'});
        const otherQuery = {...query,collection_id:other.id};
        const blank = structuredClone(v1);
        blank.sections[0].bars[0].detail = '';
        const initial = await request(clients.admin,endpoint,{action:'document_save',...otherQuery,current_revision:0,body:JSON.stringify(blank)});
        assert.equal(initial.status,200,initial.text);
        const second = await open(false,'alice',other);
        await click(second.editor,'Detail taktu');
        await click(second.grid,'Šablony');
        await second.tools.locator('select').selectOption({label:custom});
        await second.tools.getByText('Druhá HH 🥁').waitFor();
        assert.equal(await second.tools.getByRole('button',{name:'Aktualizovat šablonu'}).count(),0);
        await click(second.tools,'Použít šablonu');
        assert.deepEqual(await second.grid.locator('.beat-name').allTextContents(),['HH','SD','BD','Druhá HH 🥁']);
        assert.equal(await second.grid.locator('.beat-hit[data-empty=false]').count(),0);
        await second.hits.last().click();
        await click(second.grid,'Uložit');
        await click(second.editor,'Použít');
        await click(second.host,'Uložit tabelaturu');
        await second.host.getByText('Tabelatura uložena · verze 2',{exact:true}).waitFor();
        const otherBody = async () => (await request(clients.alice,endpoint+'?'+new URLSearchParams({
            action:'document',...otherQuery}))).json().version.body;
        const snapshot = await otherBody();
        const newScore = JSON.parse(snapshot).details[0];
        assert.deepEqual(Score.templateRows(newScore),expected);
        assert.equal(newScore.rows[3].cells.at(-1),'cymbal');
        assert.notEqual(newScore.rows[0].id,map.details[0].rows[0].id);
        await second.page.context().close();
        check(true,'TV2.5: another musician uses the band template in a different song with independent rows and hits');

        await click(phone.editor,'Detail taktu');
        await click(phone.grid,'Šablony');
        await phone.tools.locator('select').selectOption({label:custom});
        await phone.tools.getByText('Druhá HH 🥁').waitFor();
        const update = 'Aktualizovat šablonu';
        const confirmPhone = async accept => {
            phone.page.once('dialog',dialog=>accept ? dialog.accept() : dialog.dismiss());
            await click(phone.tools,update);
        };
        await confirmPhone(false);
        assert.equal((await list('admin',item.id)).json().template.revision,1);
        await confirmPhone(true);
        await phone.tools.getByText('Šablona uložena pro celou kapelu.').waitFor();
        const updated = (await list('alice',item.id)).json().template;
        assert.equal(updated.revision,2);
        assert.deepEqual(updated.rows,Score.templateRows(map.details[0]));
        assert.equal(await otherBody(),snapshot);
        assert.deepEqual(JSON.parse((await get()).version.body),map);
        assert.deepEqual(errors,[]);
        check(true,'TV2.5: explicit update and cancellation, existing maps and earlier template copies unchanged');
        await click(phone.tools,'Zavřít');
        db('RENAME TABLE vz2_beat_templates TO unavailable_templates');
        try {
            await click(phone.grid,'Šablony');
            await phone.tools.getByText(/Ověřte migraci 018/).waitFor();
            assert(await phone.tools.getByRole('button',{name:'Uložit novou šablonu'}).isDisabled());
            await phone.tools.locator('select').selectOption({label:'Jazz'});
            phone.page.once('dialog',dialog=>dialog.accept());
            await click(phone.tools,'Použít šablonu');
            assert.deepEqual(await phone.grid.locator('.beat-name').allTextContents(),['RD','HH','SD','BD','HF']);
            assert.equal(await phone.hits.nth(16).textContent(),'x');
            assert.deepEqual(JSON.parse((await get()).version.body),map);
            assert.deepEqual(errors,[]);
            check(true,'TV2.5: unavailable band storage leaves builtins usable, hits and document intact');
        } finally {
            db('RENAME TABLE unavailable_templates TO vz2_beat_templates');
        }
    } finally {
        fs.writeFileSync(config,original);
        await browser.close();
    }
};
