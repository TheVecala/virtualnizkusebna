'use strict';
// Run only the authenticated HTML template, never the site bootstrap. All HTTP is intercepted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname,'../..');
const config = {userId:17,csrf:'test',write:true,admin:true,cachePrefix:'cell:'};
const share = execFileSync(process.env.PHP_BIN || 'php', ['-r',
    'define("VZ2_DATASET_KEY","cell-test"); require "php/inc/vz2_share.php"; vz2_share_assets();'
], {cwd:root, encoding:'utf8'});
const index = require('./vz2_index_fixture')(config,{share});
const php = fs.readFileSync(path.join(root,'matice.php'),'utf8');
const stand = execFileSync(process.env.PHP_BIN || 'php',[], {cwd:root, encoding:'utf8',
    input:'<?php function site_theme(){return "dark";} define("VZ2_DATASET_KEY","cell-test"); require "php/inc/vz2_share.php"; $matrixStandalone=true; $config=json_decode(\'' +
        JSON.stringify(config) + '\',true); ?>' + php.slice(php.indexOf('<!doctype html>'))});
function wav(seconds) {
    const b = Buffer.alloc(44 + 16000 * seconds);
    b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
    b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28);
    b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40);
    return b;
}
const bytes = {11:wav(180),12:wav(13),13:wav(17),14:wav(2),15:wav(3),16:wav(8)};
const collections = ['Kapela','Zkouška','Jiná skladba','Jiná zkouška'].map((title,i) =>
    ({id:i+1,title,kind:i%2 ? 'rehearsal':'song',lifecycle:'active',author:'Tester',recordings_revision:1}));
const recordings = Object.entries(bytes).map(([id,b]) => {
    const duration_ms = (b.length-44)/16, name = 'soubor-' + id + '.wav';
    return {id:+id,collection_id:[11,14].includes(+id)?2:1,kind:+id===14?'multitrack':'single',title:'Nahrávka '+id,
        duration_ms,revision:1,lifecycle:'active',audio_state:+id===15?'deleted':'available',timestamps_revision:1,
        files:[{id:+id,url:+id===15?null:'/sound/'+id,display_name:name,original_name:name,format:'wav',duration_ms,
            state:+id===15?'deleted':'available',sha256:createHash('sha256').update(b).digest('hex'),byte_size:b.length}]};
});
const links = [[11,12],[11,null],[null,13],[14,16],[14,null],[null,15],[11,null,3],[11,null,1,4]]
    .map(([source,clip,song=1,rehearsal=2],i)=>({id:i+1,source_recording_id:source,clip_recording_id:clip,
        song_collection_id:song,rehearsal_collection_id:rehearsal,start_body:'Pokus '+(i+1),start_timestamp_id:source?i+20:null,
        start_ms:source===11?120000:source?250:null,end_ms:source===11?155000:source?1800:null,revision:1}));
const catalog = {ok:true,userId:17,collections,recordings,recording_links:links,attachments:[],operations:[],
    orders:['song','rehearsal'].map(kind=>({kind,revision:1}))};
const recording = id => recordings.find(r=>r.id===id) || null;
function history(edit) {
    return {ok:true,userId:17,songs:[collections[0],collections[2]],rehearsals:[collections[1],collections[3]],can_edit:edit,
        unassigned_intervals:[],unassigned_clips:[{id:30,collection_id:1,title:'Volný klip',collection_title:'Kapela',audio_state:'available'}],
        plays:links.map(p=>({...p,can_edit:edit && p.id!==2,song_title:'Kapela',rehearsal_title:'Zkouška',
            source:recording(p.source_recording_id),clip:recording(p.clip_recording_id)}))};
}
async function run(browser, standalone) {
    const context = await browser.newContext({viewport:{width:1440,height:950}});
    context.setDefaultTimeout(11000);
    const errors = [], writes = [];
    context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    const page = await context.newPage();
    let edit=true, reject, hold, lists=0, moved=false;
    await context.route('**/*',async route=>{
        const req=route.request(), url=new URL(req.url()), p=url.pathname;
        if (url.hostname!=='cell.test') return route.abort();
        if (req.method()!=='GET') {
            writes.push([p,req.headers()['x-csrf-token'],req.postDataJSON()]);
            return route.fulfill({status:403,json:{ok:false,error:'Testovací zákaz zápisu'}});
        }
        if (p==='/matice.php'||p==='/index.php') return route.fulfill({contentType:'text/html',body:p==='/index.php'?index:stand});
        if (/^\/(js|css|meat)\//.test(p)) return route.fulfill({contentType:p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'image/png',
            body:fs.readFileSync(path.join(root,p))});
        if (p==='/php/ajax/vz2_history.php') {
            assert.equal(url.searchParams.get('view'),'matrix');
            return route.fulfill({json:history(edit)});
        }
        if (p==='/php/ajax/vz2_plays.php') {
            const data=require('./vz2_index_plays_fixture')(url,catalog,config);
            if (data.context==='matrix') {
                if (!data.item) lists++;
                else {
                    if (hold) await hold;
                    if (reject==='network') return route.abort();
                    if (reject) return route.fulfill({status:reject,json:{ok:false}});
                    if (moved) data.item.song_id=3;
                    data.detail={recordings:{original:{summary:'Původní popis'},clip:{summary:'Popis klipu'}},
                        notes:[{time_ms:122000,body:'Poznámka pokusu'}]};
                }
            }
            return route.fulfill({json:data});
        }
        if (p==='/php/ajax/vz2.php') return route.fulfill({json:catalog});
        if (p==='/php/ajax/vz2_content.php') return route.fulfill({json:{ok:true,map:null,document:null,posts:[],thread:{id:1}}});
        if (p==='/php/ajax/vz2_timestamps.php') return route.fulfill({json:{ok:true,recording_id:+url.searchParams.get('recording_id'),
            timestamps_revision:1,summary:'Popis sady',entries:[{kind:'note',time_ms:300,body:'Stopa'},{kind:'note',time_ms:1800,body:'Za hranicí'}]}});
        if (p.startsWith('/sound/')) {
            const b=bytes[p.split('/').pop()], range=/^bytes=(\d+)-(\d*)$/.exec(req.headers().range||'');
            const a=range?+range[1]:0,z=range?.[2]?Math.min(+range[2],b.length-1):b.length-1;
            return route.fulfill({status:range?206:200,contentType:'audio/wav',body:b.subarray(a,z+1),
                headers:{'accept-ranges':'bytes',...(range?{'content-range':'bytes '+a+'-'+z+'/'+b.length}:{})}});
        }
        return route.fulfill({status:404,body:''});
    });
    try {
        const url='http://cell.test/'+(standalone?'matice.php':'index.php?v=2&workspace=history');
        const badge=page.locator('#history-matrix [data-song-id="1"][data-rehearsal-id="2"] button');
        const dialog=page.locator('#history-list'), audio=dialog.locator('audio');
        const row=id=>dialog.locator('[data-item="play:'+id+'"]');
        const play=id=>row(id).locator('.vz2-local-play').click();
        const menu=async(id,label)=>{
            await row(id).locator('[aria-label="Akce nahrávky"]').click();
            await row(id).getByText(label,{exact:true}).click();
        };
        const playing = id=>page.waitForFunction(id=>{
            const a=document.querySelector('#history-audio audio');
            return a && !a.paused && a.src.endsWith('/'+id);
        },id);
        const close=async()=>{
            await dialog.locator('[data-history-close]').click();
            await dialog.waitFor({state:'hidden'});
            await page.waitForFunction(()=>document.activeElement?.classList.contains('history-count'));
            assert.equal(await audio.count(),0);
        };
        await page.goto(url);
        assert.equal(await badge.textContent(),'6');
        await page.click('#history-orientation');
        assert.equal(await page.textContent('#history-matrix th'),'Skladba');
        await page.check('#history-audio-filter');
        assert.equal(await badge.textContent(),'5');
        await page.uncheck('#history-audio-filter');
        await page.click('#history-unassigned-open');
        assert.match(await page.textContent('#history-unassigned'),/Volný klip/);
        await page.keyboard.press('Escape');
        await badge.click();
        await row(1).waitFor();
        assert.equal(await dialog.locator('[data-item]').count(),5);
        assert.equal(await row(6).locator('.vz2-local-play').count(),0);
        assert.equal(await dialog.locator('.history-open-mixer').count(),2);
        for (const id of [4,5]) {
            const set=dialog.locator('[data-play-id="'+id+'"]');
            const href=new URL(await set.locator('a').getAttribute('href'),url);
            assert.equal(href.searchParams.get('recording_id'),'14');
            assert.equal(href.searchParams.get('time_ms'),'250');
            await set.locator('summary').click();
            await set.getByText('Popis sady').waitFor();
            assert.match(await set.textContent(),/Stopa/);
            assert.doesNotMatch(await set.textContent(),/Za hranicí/);
        }
        await row(1).locator('.vz2-plays-main').click();
        await row(1).getByText('Popis klipu').waitFor();
        assert.match(await row(1).textContent(),/Poznámka pokusu/);
        assert.equal(await audio.count(),0);
        await menu(1,'Upravit vazbu');
        await page.selectOption('#history-clip-select','');
        await page.getByText('Odpojit výstřižek',{exact:true}).click();
        await page.getByText('Testovací zákaz zápisu').waitFor();
        assert.equal(writes.length,1);
        assert.deepEqual(writes[0],['/php/ajax/vz2_history.php','test',{action:'update',id:1,revision:1,song_collection_id:1,
            rehearsal_collection_id:2,clip_recording_id:null}]);
        await page.click('#history-detail [data-history-close]');
        await row(1).waitFor();
        await page.click('#history-list-add');
        await page.locator('#history-add [data-candidate="c:30"]').waitFor();
        await page.locator('#history-add [data-history-back]').first().click();
        await play(1); await playing(12);
        await menu(1,'Přehrát úsek originálu'); await playing(11);
        assert(await audio.evaluate(a=>a.currentTime>=120 && a.currentTime<122));
        await play(1);
        await row(1).locator('input[type=range]').evaluate(input=>{input.value=7250;input.dispatchEvent(new Event('input'));});
        assert.equal(await audio.evaluate(a=>a.currentTime),127.25);
        const tab=standalone?page.waitForEvent('popup'):Promise.resolve(page);
        await row(1).locator('.vz2-local-open').click();
        const editor=await tab;
        await editor.waitForFunction(()=>window.Vz2Player?.getState()?.phase==='ready');
        const state=await editor.evaluate(()=>Vz2Player.getState());
        assert.equal(state.id,'11');
        assert.equal(state.position,127.25);
        assert.deepEqual(state.range,{start:120000,end:155000});
        assert.equal(state.playing,false);
        assert.equal(await editor.getAttribute('#looper-loop','aria-pressed'),'false');
        await page.bringToFront();
        await menu(1,'Přejít na začátek úseku');
        assert.equal(await audio.evaluate(a=>a.currentTime),120);
        assert.equal(await audio.evaluate(a=>a.paused),true);
        await play(3); await playing(13);
        assert.equal(await row(3).locator('input[type=range]').getAttribute('max'),'17000');
        assert.equal(await audio.count(),1);
        await play(4); await playing(16);
        let releaseTransfer;
        hold=new Promise(resolve=>{releaseTransfer=resolve;});
        const transfer=context.waitForEvent('request',r=>r.url().includes('context=matrix&id='));
        await row(4).locator('.vz2-local-open').click();
        await transfer;
        assert.equal(await audio.evaluate(a=>a.paused),false);
        releaseTransfer(); hold=null;
        await editor.waitForFunction(()=>Vz2Player.getState()?.id==='16' && Vz2Player.getState().phase==='ready');
        await page.waitForFunction(()=>document.querySelector('#history-audio audio')?.paused);
        assert.equal(await editor.evaluate(()=>Vz2Player.getState().playing),false);
        assert.deepEqual(await editor.evaluate(()=>Vz2Player.getState().range),{start:0,end:8000});
        await page.bringToFront();
        await close();
        assert.equal(await editor.evaluate(()=>Vz2Player.getState().id),'16');
        assert.equal(lists,1);
        console.log('PASS',url,'counts, filters, axes, notes, rights, mixed/pure sets, source choice, handoff and focus');
        await badge.click();
        await row(2).waitFor();
        // Hold the real IndexedDB result past close, then check for a late media element.
        await page.evaluate(async file=>{
            await Vz2Downloads.enqueue(file);
            const get=idbKeyval.get;
            idbKeyval.get=async(...args)=>{
                const result=await get(...args);
                if (args[0]===Vz2Downloads.key(file)) {
                    idbKeyval.get=get;
                    await new Promise(resolve=>window.releaseRead=resolve);
                }
                return result;
            };
        },recording(11).files[0]);
        await play(2);
        await page.waitForFunction(()=>!!window.releaseRead);
        await close();
        await page.evaluate(()=>window.releaseRead());
        await badge.click();
        await row(2).waitFor();
        assert.equal(await audio.count(),0);
        let release;
        hold=new Promise(resolve=>{release=resolve;});
        const request=page.waitForRequest(r=>r.url().includes('context=matrix&id='));
        await play(2);
        await request;
        await page.keyboard.press('Escape');
        await dialog.waitFor({state:'hidden'});
        release(); hold=null;
        await page.locator('#history-matrix [data-song-id="3"][data-rehearsal-id="2"] button').click();
        await row(7).waitFor();
        assert.equal(await dialog.locator('[data-item]').count(),1);
        assert.equal(await audio.count(),0);
        await close();
        await badge.click();
        await play(2);
        await page.waitForFunction(()=>document.querySelector('#history-audio audio')?.paused === false);
        assert.match(await audio.getAttribute('src'),/^blob:/);
        moved=true;
        await row(2).locator('.vz2-plays-main').click();
        await row(2).getByText(/Audio už není dostupné/).waitFor();
        assert.equal(await audio.count(),0);
        await play(2);
        await row(2).getByText(/Audio už není dostupné/).waitFor();
        assert.equal(await audio.count(),0);
        moved=false;
        await page.evaluate(f=>Vz2Downloads.enqueue(f),recording(12).files[0]);
        reject=403;
        await play(1);
        await row(1).getByText(/Audio už není dostupné/).waitFor();
        reject='network';
        await menu(1,'Přehrát úsek originálu');
        await row(1).getByText(/Audio už není dostupné/).waitFor();
        assert.equal(await audio.count(),0);
        await menu(1,'Přehrát výstřižek');
        await row(1).getByText(/Audio už není dostupné/).waitFor();
        assert.equal(await audio.count(),0);
        reject=null;
        await close();
        edit=false;
        await page.reload();
        await badge.click();
        await row(1).waitFor();
        assert(await page.locator('#history-list-add').isDisabled());
        await row(1).locator('[aria-label="Akce nahrávky"]').click();
        assert.equal(await row(1).getByText('Upravit vazbu').isDisabled(),true);
        await page.keyboard.press('Escape');
        assert(await dialog.isVisible());
        await page.setViewportSize({width:320,height:780});
        assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
        await close();
        await page.locator('#history-matrix [data-song-id="3"][data-rehearsal-id="2"] button').click();
        await row(7).waitFor();
        assert.equal(await dialog.locator('[data-item]').count(),1);
        for (const [width,height] of [[320,780],[390,844],[844,390]]) {
            await page.setViewportSize({width,height});
            const line = row(7).locator('.vz2-plays-line');
            await line.scrollIntoViewIfNeeded();
            await line.locator('.recording-strip [aria-controls]').click();
            const pop = line.locator('.recording-pop');
            assert.equal(await line.locator('.recording-strip .recording-action-label:visible').count(),0);
            assert.equal(await pop.getByText('Sdílet zahrání',{exact:true}).count(),1);
            assert(await line.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
            assert(await pop.evaluate(el=>el.matches(':popover-open') && [...el.children].every(b=>b.innerText.trim())));
            const last = pop.locator('button').last();
            await last.scrollIntoViewIfNeeded();
            assert(await last.evaluate(el=>{
                const r=el.getBoundingClientRect();
                return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            }));
            if (process.env.VZ2_SCREENSHOTS && width===390)
                await page.screenshot({path:process.env.VZ2_SCREENSHOTS+'/matrix-'+(standalone?'page':'index')+'.png'});
            await page.keyboard.press('Escape');
            assert(await dialog.isVisible());
        }
        assert.deepEqual(errors,[]);
        console.log('PASS cell switch during pending resolve, moved play, 403 then offline, read-only and mobile');
    } finally { await context.close(); }
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium'});
    try { for (const standalone of [true,false]) await run(browser,standalone); }
    finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
