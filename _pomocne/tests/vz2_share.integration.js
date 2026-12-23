'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');

module.exports = async function testShare({base,clients,request,good,upload,wav,db,check}) {
    const song = await good('alice',{action:'collection_create',kind:'song',title:'Skladba odkazu'});
    const otherSong = await good('alice',{action:'collection_create',kind:'song',title:'Jiná skladba'});
    const rehearsal = await good('alice',{action:'collection_create',kind:'rehearsal',title:'Zkouška odkazu'});
    const recording = (await upload('alice',rehearsal.id,'Originál','single',['share.wav'],[wav(10)])).json().id;
    const mixer = (await upload('alice',rehearsal.id,'Sada','multitrack',['a.wav','b.wav'],[wav(10),wav(10)])).json().id;
    const catalog = await good('alice');
    const file = catalog.recordings.find(r=>r.id===recording).files[0];
    const fields = {recording_id:recording,file_id:file.id,sha256:file.sha256,source:'recording'};
    const timestamps = 'php/ajax/vz2_timestamps.php';
    const initial = (await request(clients.alice,timestamps+'?recording_id='+recording)).json();
    const saved = await request(clients.alice,timestamps,{action:'save_interval',recording_id:recording,kind:'song_start',
        timestamps_revision:initial.timestamps_revision,time_ms:2000,end_time_ms:6000,song_collection_id:song.id,body:'Zahrání odkazu'});
    assert.equal(saved.status,201,saved.text);
    const marker = saved.json().entries.find(entry=>entry.kind==='song_start');
    const play = marker.history_play_id;
    assert(play);
    const created = await request(clients.alice,'php/ajax/vz2_playlists.php',{
        action:'create',title:'Playlist odkazu',items:[{play_id:play},{play_id:play}]
    });
    assert.equal(created.status,200,created.text);
    const playlist = created.json().playlist;
    const occurrences = playlist.items.map(item=>item.id);
    const url = (page,target,params) => page+'?'+new URLSearchParams({share_v:'1',target,...params});
    const listen = url('index.php','time',{...fields,view:'looper',listen:1,time_ms:0});
    const segments = url('useky.php','segments',{recording_id:recording,segment_id:'t'+marker.id,
        file_id:file.id,sha256:file.sha256,time_ms:2000});
    const embedded = url('index.php','segments',{recording_id:recording,segment_id:'t'+marker.id,
        file_id:file.id,sha256:file.sha256,time_ms:2000,workspace:'segments'});
    const fieldsIndex = '/index.php?v=2&'+listen.split('?')[1];
    const visitor = {};
    const formToken = response => /name="share_return" value="([a-f0-9]+)"/.exec(response.text)?.[1];
    const first = await request(visitor,listen);
    const firstToken = formToken(first);
    const second = await request(visitor,segments);
    assert.equal(second.status,302);
    const secondForm = await request(visitor,second.headers.get('location'));
    const secondToken = formToken(secondForm);
    assert(firstToken && secondToken && firstToken !== secondToken);
    const credentials = {submit_single:'1',username:'alice',heslo:'alice-test'};
    const failed = await request(visitor,'index.php',{...credentials,heslo:'wrong',share_return:firstToken},{form:true});
    assert.equal(formToken(failed),firstToken);
    const firstLogin = await request(visitor,'index.php',{...credentials,share_return:firstToken},{form:true});
    assert.equal(firstLogin.headers.get('location'),fieldsIndex);
    const secondLogin = await request(visitor,'index.php',{...credentials,share_return:secondToken},{form:true});
    assert.equal(secondLogin.headers.get('location'),segments);
    const replay = await request(visitor,'index.php',{...credentials,share_return:firstToken},{form:true});
    assert.equal(replay.headers.get('location'),'/index.php');
    check(true,'T11a distinct form targets, failed password, complete return and one-shot token');
    const subdirVisitor = {};
    const nested = await request(subdirVisitor,'instalace/'+segments);
    const nestedLoginPath = 'instalace/'+nested.headers.get('location');
    const nestedLogin = await request(subdirVisitor,nestedLoginPath);
    assert.match(nestedLogin.text,/action="\/instalace\/index.php\?/);
    const nestedResult = await request(subdirVisitor,nestedLoginPath,
        {...credentials,share_return:formToken(nestedLogin)},{form:true});
    assert.equal(nestedResult.headers.get('location'),segments);
    assert.equal((await request(subdirVisitor,'instalace/'+segments)).status,200);
    check(true,'T11a standalone login and query round trip in an installation subdirectory');

    const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
        args:['--autoplay-policy=no-user-gesture-required']});
    try {
        const context = await browser.newContext();
        const [name,value] = clients.alice.cookie.split('=');
        await context.addCookies([{name,value,url:base}]);
        await context.addInitScript(() => {
            window.mediaStarts = 0;
            document.addEventListener('play',()=>window.mediaStarts++,true);
        });
        const page = await context.newPage();
        page.setDefaultTimeout(8000);
        const open = async path => {
            await page.goto(base+path);
            assert.equal(await page.evaluate(()=>window.mediaStarts),0);
        };
        async function reopenCarTime() {
            const before = await page.evaluate(()=>['car-name','car-caption'].map(id=>document.getElementById(id).textContent));
            await page.click('#car-share');
            await page.locator('#vz2-share-dialog').getByRole('button',{name:'Aktuální čas'}).click();
            const link = new URL(await page.getByRole('textbox',{name:'Odkaz'}).inputValue());
            assert.equal(link.searchParams.get('listen'),'1');
            await page.goto(link.href);
            await page.waitForFunction(()=>window.Vz2CarMode?.getState()?.phase==='ready');
            assert.deepEqual(await page.evaluate(()=>['car-name','car-caption'].map(id=>document.getElementById(id).textContent)),before);
            assert.equal(await page.evaluate(()=>window.mediaStarts),0);
            return link.searchParams;
        }
        async function keepSource() {
            await page.click('#car-keep:enabled');
            await page.waitForSelector('#car-keep[data-state=stored]');
            assert.equal(await page.evaluate(async()=> (await Vz2Downloads.inventory()).length),1);
            await page.evaluate(()=>Vz2Downloads.clear());
            await page.waitForSelector('#car-keep[data-state=missing]');
        }
        const position = async (ms,id=recording) => {
            await page.waitForFunction(([expected,time])=>{
                const state=window.Vz2Player?.getState();
                return state?.id===String(expected)&&state.phase==='ready'&&
                    !state.playing&&Math.abs(state.position-time/1000)<.05;
            },[id,ms],{timeout:8000});
            assert.equal(await page.evaluate(()=>window.mediaStarts),0);
        };
        await open(url('index.php','song',{kind:'song',collection_id:song.id}));
        await page.waitForFunction(()=>document.querySelector('#collection-title-name')?.textContent==='Skladba odkazu');
        await open(url('index.php','rehearsal',{kind:'rehearsal',collection_id:rehearsal.id}));
        await page.waitForFunction(()=>document.querySelector('#collection-title-name')?.textContent==='Zkouška odkazu');
        await open(url('index.php','time',{...fields,view:'looper',time_ms:5500}));
        await position(5500);
        await page.evaluate(()=>window.Vz2Player.closeLooper());
        await open(listen);
        await page.waitForFunction(()=>window.Vz2CarMode.getState()?.phase==="ready" && window.Vz2CarMode.getState().position===0);
        await page.locator('#car-mode').waitFor();
        await keepSource();
        await page.locator('#car-share').click();
        await page.locator('#vz2-share-dialog').getByRole('button',{name:'Celá nahrávka'}).click();
        const roundtrip = new URL(await page.getByRole('textbox',{name:'Odkaz'}).inputValue());
        assert.equal(roundtrip.searchParams.get('share_v'),'1');
        assert.equal(roundtrip.searchParams.get('time_ms'),'0');
        assert.equal(roundtrip.searchParams.get('listen'),'1');
        assert.equal(await page.evaluate(()=>window.mediaStarts),0);
        check(true,'T11a collection hosts, Looper explicit position, Listen zero over saved time and round trip');

        await open(url('index.php','time',{...fields,view:'looper',listen:1,time_ms:3250}));
        await page.locator('#car-chapter-list .is-current').waitFor();
        await page.click('#car-share');
        await page.getByRole('button',{name:'Aktuální kapitola'}).click();
        const chapter = new URL(await page.getByRole('textbox',{name:'Odkaz'}).inputValue());
        assert.equal(chapter.searchParams.get('timestamp_id'),String(marker.id));
        await page.goto(chapter.href);
        await page.locator('#car-chapter-list .is-current').waitFor();
        assert.equal(await page.evaluate(()=>Vz2CarMode.getState().position),2);
        assert.equal(await page.evaluate(()=>window.mediaStarts),0);
        check(true,'Listen chapter link opens the exact song start in the full rehearsal');

        for(const target of ['range','loop']) {
            await open(url('index.php',target,{...fields,view:'looper',start_ms:2000,end_ms:6000}));
            await position(2000);
            assert.deepEqual(await page.evaluate(()=>window.Vz2Player.getState().range),{start:2000,end:6000});
            await page.evaluate(()=>document.getElementById('looper-copy-link').click());
            assert.equal(await page.locator('#vz2-share-dialog').getByRole('button',{name:'Aktivní smyčka'}).count(),target==='loop'?1:0);
        }
        await open(url('index.php','timestamp',{...fields,view:'looper',timestamp_id:marker.id}));
        await position(2000);
        await open(url('index.php','time',{...fields,sha256:'f'.repeat(64),view:'looper',time_ms:4000}));
        await page.getByRole('dialog',{name:'Sdílený odkaz'}).getByText(/Verze zdroje se změnila/).waitFor();
        assert.equal(await page.locator('#looper-audio').count(),0);
        await page.getByRole('button',{name:'Otevřít dostupný cíl'}).click();
        await position(0);
        check(true,'T11b range, loop, live timestamp, version mismatch and zero automatic starts');

        for (const link of [segments,embedded]) {
            await open(link);
            await page.waitForFunction(()=>!document.getElementById('segments-selection').hidden);
            assert(await page.locator('#segments-audio').evaluate(audio=>audio.paused));
            assert.equal(await page.evaluate(()=>window.mediaStarts),0);
        }
        await open(url('useky.php','segments',{recording_id:recording,segment_id:'t99999'}));
        await page.getByRole('button',{name:'Otevřít dostupný cíl'}).waitFor();
        check(true,'T11a and T11b both segments hosts, paused source, missing marker offers manual context');

        const playFields = {...fields,source:'original',play_id:play};
        await open(url('index.php','time',{...playFields,view:'looper',listen:1,time_ms:3250}));
        await page.waitForFunction(()=>window.Vz2CarMode?.getState()?.phase==='ready');
        await keepSource();
        const sharedSegment = await reopenCarTime();
        assert.equal(sharedSegment.get('time_ms'),'3250');
        assert.equal(sharedSegment.get('play_id'),String(play));
        assert.deepEqual(await page.evaluate(()=>{
            const state = Vz2CarMode.getState();
            return [state.position,state.duration,state.item.sourceKey];
        }),[1.25,4,'original']);
        check(true,'Listen preserves the play, caption, segment bounds and physical time across re-sharing');
        await open(url('nahravky.php','time',{...playFields,view:'audio',time_ms:3000}));
        await page.locator('[data-item="play:'+play+'"] input[type=range]').waitFor();
        assert.equal(await page.locator('[data-item="play:'+play+'"] input[type=range]').inputValue(),'1000');
        await open(url('index.php','play',{...playFields,view:'audio',collection_id:song.id}));
        await page.locator('[data-item="play:'+play+'"] input[type=range]').waitFor();
        assert.equal(await page.locator('[data-item="play:'+play+'"] input[type=range]').inputValue(),'0');
        // Let the background matrix refresh finish while the link waits for its list.
        for (const [host,workspace] of [['index.php','history'],['matice.php',null]]) {
            if (workspace) await page.addInitScript(() => {
                if (new URLSearchParams(location.search).get('target') !== 'cell') return;
                const read = window.fetch;
                let release, delayed = false;
                const waiting = new Promise(resolve => { release = resolve; });
                window.fetch = async (input, options) => {
                    const path = String(input);
                    if (path.includes('vz2_history.php') && !delayed && !options?.signal) {
                        delayed = true;
                        const response = await read(input,options);
                        await waiting;
                        return response;
                    }
                    if (path.includes('vz2_plays.php') && path.includes('matrix')) {
                        release();
                        await new Promise(resolve => setTimeout(resolve,150));
                    }
                    return read(input,options);
                };
            });
            await open(url(host,'cell',{song_id:song.id,rehearsal_id:rehearsal.id,play_id:play,...(workspace?{workspace}:{})}));
            await page.locator('#history-list[open] [data-item="play:'+play+'"]').waitFor();
            assert.equal(await page.locator('#vz2-share-dialog[open]').count(),0,host);
            assert.equal(await page.evaluate(()=>document.activeElement.closest('[data-item]')?.dataset.item),'play:'+play);
            assert.equal(await page.evaluate(()=>window.mediaStarts),0);
            const row = page.locator('#history-list[open] [data-item="play:'+play+'"]');
            await row.locator('[aria-label="Akce nahrávky"]').click();
            await row.getByText('Sdílet zahrání',{exact:true}).click();
            const link = new URL(await page.getByRole('textbox',{name:'Odkaz'}).inputValue());
            assert(link.pathname.endsWith('/'+host));
            assert.equal(link.searchParams.get('target'),'cell');
            for (const [field,id] of [['song_id',song.id],['rehearsal_id',rehearsal.id],['play_id',play]])
                assert.equal(link.searchParams.get(field),String(id));
            // Exercise the generated query only against the isolated HTTP server.
            await open(host+link.search);
            await page.waitForFunction(id=>document.activeElement.closest('[data-item]')?.dataset.item==='play:'+id,play);
            assert.equal(await page.locator('#vz2-share-dialog[open]').count(),0);
            assert.equal(await page.evaluate(()=>window.mediaStarts),0);
        }
        check(true,'T11a exact play in both recordings hosts and matrix cell in both hosts');
        await open('matice.php');
        const hiddenCell = page.locator('#history-matrix [data-song-id="'+song.id+'"][data-rehearsal-id="'+rehearsal.id+'"]');
        await hiddenCell.waitFor();
        await page.locator('#history-song-filter input[value="'+song.id+'"]').evaluate(input=>input.click());
        await page.locator('#history-orientation').click();
        assert.equal(await hiddenCell.count(),0);
        await page.evaluate(path=>{
            history.pushState({},'',path);
            window.dispatchEvent(new PopStateEvent('popstate'));
        },url('matice.php','cell',{song_id:song.id,rehearsal_id:rehearsal.id,play_id:play}));
        await page.locator('#history-list[open] [data-item="play:'+play+'"]').waitFor();
        await hiddenCell.waitFor();
        await page.locator('#history-list [data-history-close]').click();
        assert.equal(await hiddenCell.count(),0);
        assert.equal(await page.locator('#history-orientation').getAttribute('aria-pressed'),'true');
        assert(await page.locator('#history-song-filter input[value="'+otherSong.id+'"]').isChecked());
        check(true,'T11a matrix deep link temporarily reveals a filtered cell without changing the transposed axes or filter');

        const updated=await request(clients.alice,'php/ajax/vz2_playlists.php',{action:'save',id:playlist.id,
            revision:playlist.revision,title:playlist.title,items:[{id:occurrences[1]},{id:occurrences[0]}]});
        assert.equal(updated.status,200,updated.text);
        // Let the background matrix refresh finish while the link waits for its list.
        for (const [host,workspace] of [['index.php','playlists'],['playlisty.php',null]]) {
            await open(url(host,'playlist_item',{playlist_id:playlist.id,playlist_item_id:occurrences[1],
                ...playFields,item_time_ms:1000,...(workspace?{workspace}:{})}));
            try {
                await page.waitForFunction(id=>document.querySelector('[data-item-id="'+id+'"][aria-current="true"]'),occurrences[1]);
            } catch (error) {
                console.error('Playlist link failed',host,await page.evaluate(()=>({
                    path:location.search, workspace:document.body.dataset.workspace,
                    message:document.querySelector('#vz2-share-dialog')?.textContent,
                    title:document.querySelector('#pl-title')?.textContent,
                    rows:[...document.querySelectorAll('[data-item-id]')].map(row=>[row.dataset.itemId,row.getAttribute('aria-current')])
                })));
                throw error;
            }
            await page.waitForFunction(()=>Number(document.getElementById('pl-seek').value)===1);
            await page.click('#pl-listen');
            const sharedItem = await reopenCarTime();
            assert.equal(sharedItem.get('playlist_item_id'),String(occurrences[1]));
            assert.equal(sharedItem.get('item_time_ms'),'1000');
            assert.equal(await page.evaluate(()=>Vz2CarMode.getState().position),1);
            await page.click('#car-keep');
            await page.click('#car-files-save:enabled');
            await page.waitForSelector('#car-keep[data-state=stored]');
            assert.equal(await page.evaluate(async()=> (await Vz2Downloads.inventory()).length),1);
            assert.equal(await page.locator('#car-chapter-list [data-device-source=offline]').count(),2);
            await page.evaluate(()=>Vz2Downloads.clear());
            await page.click('#car-up');
            await page.locator('#car-undo').waitFor();
            const ratings = await page.evaluate(()=>Vz2TimestampStore.peek(Vz2CarMode.getState().item.recording_id));
            const added = ratings.entries.find(row=>row.id===ratings.created_timestamp_id);
            assert.equal(added.time_ms,3000);
            assert.equal(added.body,'👍');
            const denied = await request(clients.bob,timestamps,{action:'delete',recording_id:recording,id:added.id,
                revision:added.revision,timestamps_revision:ratings.timestamps_revision});
            assert.equal(denied.status,403);
            await page.click('#car-undo');
            await page.waitForFunction(([recording,id])=>!Vz2TimestampStore.peek(recording).entries.some(r=>r.id===id),[recording,added.id]);
            await page.click('#car-close');
            assert.equal(await page.evaluate(()=>window.mediaStarts),0);
        }
        check(true,'T11a stable duplicate occurrence after reorder and relative position in both playlist hosts');
        const removed = await request(clients.alice,'php/ajax/vz2_playlists.php',{action:'save',id:playlist.id,
            revision:updated.json().playlist.revision,title:playlist.title,items:[{id:occurrences[0]}]});
        assert.equal(removed.status,200,removed.text);
        await open(url('playlisty.php','playlist_item',{playlist_id:playlist.id,playlist_item_id:occurrences[1]}));
        await page.getByText('Můžete otevřít celý playlist.').waitFor();
        assert.equal(await page.locator('audio[src]').count(),0);
        await page.getByRole('button',{name:'Otevřít dostupný cíl'}).click();
        await page.waitForFunction(()=>new URLSearchParams(location.search).get('target')==='playlist');
        assert.equal(await page.evaluate(()=>window.mediaStarts),0);
        check(true,'T11b removed playlist occurrence only opens the wider playlist by explicit choice');

        const hash = await page.evaluate(files=>window.Vz2Share.manifest(files),catalog.recordings.find(r=>r.id===mixer).files);
        await open(url('index.php','mixer',{recording_id:mixer,view:'mixer',manifest_sha256:hash,time_ms:1000}));
        await page.waitForFunction(id=>{
            const state=window.MultitrackApp?.getState();
            return state?.id===String(id)&&state.phase==='ready'&&!state.playing&&Math.abs(state.position-1)<.05;
        },mixer);
        await open(url('index.php','mixer',{recording_id:mixer,view:'mixer',manifest_sha256:'a'.repeat(64),time_ms:1000}));
        await page.getByRole('dialog',{name:'Sdílený odkaz'}).getByText(/Sada stop se změnila/).waitFor();
        await page.getByRole('button',{name:'Otevřít dostupný cíl'}).click();
        await page.waitForFunction(id=>{
            const state=window.MultitrackApp?.getState();
            return state?.id===String(id)&&state.phase==='ready'&&!state.playing&&state.position===0;
        },mixer);
        check(true,'T11b mixer manifest is matched before opening');
        await open(listen);
        await page.waitForFunction(()=>window.Vz2CarMode.getState()?.phase==="ready" && window.Vz2CarMode.getState().position===0);
        await page.evaluate(() => {
            Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('refused');}}});
            Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{
                window.shareCancelled = true;
                throw new DOMException('cancelled','AbortError');
            }});
        });
        await page.locator('#car-share').click();
        const dialog = page.getByRole('dialog',{name:'Sdílet',exact:true});
        await dialog.getByRole('button',{name:'Aktuální čas'}).click();
        await dialog.getByRole('button',{name:'Kopírovat odkaz'}).click();
        await dialog.getByText('Zkopírujte označený odkaz.').waitFor();
        await dialog.getByRole('button',{name:'Sdílet v systému'}).click();
        assert.equal(await page.evaluate(()=>window.shareCancelled),true);
        assert.equal(await page.evaluate(()=>window.mediaStarts),0);
        await dialog.getByRole('button',{name:'Zavřít'}).click();
        check(true,'T11b denied clipboard offers manual copy and cancelled system share does not play');
        await page.locator('#car-play').click();
        await page.waitForFunction(()=>window.Vz2CarMode.getState()?.playing && window.mediaStarts===1);
        await page.evaluate(()=>{
            navigator.clipboard.writeText = async value => { window.copiedShare = value; };
        });
        await page.locator('#car-share').click();
        await dialog.getByRole('button',{name:'Celá nahrávka'}).click();
        await dialog.getByRole('button',{name:'Kopírovat odkaz'}).click();
        await dialog.getByText('Odkaz zkopírován.').waitFor();
        assert.equal(new URL(await page.evaluate(()=>window.copiedShare)).searchParams.get('time_ms'),'0');
        await dialog.getByRole('button',{name:'Zavřít'}).click();
        assert(await page.evaluate(()=>window.Vz2CarMode.getState().playing && window.mediaStarts === 1));
        check(true,'T11b copying and closing the share menu preserve active Listen playback');

        const at = ms => url('index.php','time',{...fields,view:'looper',time_ms:ms});
        await open(at(1000));
        await position(1000);
        let release, observed;
        const held = new Promise(resolve=>{ release=resolve; });
        const requested = new Promise(resolve=>{ observed=resolve; });
        await page.route('**/vz2.php?action=catalog',async route=>{
            observed();
            await held;
            await route.continue().catch(()=>{});
        },{times:1});
        await page.evaluate(path=>{
            history.pushState({},'',path);
            window.dispatchEvent(new PopStateEvent('popstate'));
        },at(4000));
        await requested;
        await page.evaluate(path=>{
            history.pushState({},'',path);
            window.dispatchEvent(new PopStateEvent('popstate'));
        },at(6000));
        await position(6000);
        release();
        await page.goBack();
        await position(4000);
        await page.goForward();
        await position(6000);
        await page.locator('#recordings-reload').evaluate(button=>button.click());
        await page.waitForFunction(()=>!document.getElementById('recordings-reload').disabled);
        await position(6000);
        check(true,'T11a history and reload, T11b latest navigation supersedes a held catalogue response');

        await page.locator('#looper-action-row').getByRole('button',{name:'poznámka',exact:true}).click();
        const draft = page.locator('#looper-timestamps [name=label]');
        await draft.fill('Rozepsaný text');
        await page.evaluate(path=>{
            history.pushState({},'',path);
            window.dispatchEvent(new PopStateEvent('popstate'));
        },url('index.php','range',{...fields,view:'looper',start_ms:2000,end_ms:6000}));
        await page.locator('.draft-guard [value=stay]').click();
        assert.equal(await draft.inputValue(),'Rozepsaný text');
        await position(6000);
        check(true,'T11b clicking Stay preserves the Looper draft and current position');

        await open(at(1000));
        await position(1000);
        await page.evaluate(file=>Vz2Downloads.enqueue(file),file);
        await page.route('**/vz2.php?action=catalog',route=>route.abort('internetdisconnected'));
        await page.evaluate(path=>{
            history.pushState({},'',path);
            window.dispatchEvent(new PopStateEvent('popstate'));
        },at(5000));
        await position(5000);
        await page.unroute('**/vz2.php?action=catalog');
        await page.route('**/vz2.php?action=catalog',route=>route.fulfill({status:403,json:{ok:false,error:'Odepřeno'}}));
        await page.evaluate(path=>{
            history.pushState({},'',path);
            window.dispatchEvent(new PopStateEvent('popstate'));
        },at(2000));
        await page.waitForFunction(()=>!document.getElementById('looper-audio'));
        assert.equal(await page.evaluate(()=>window.mediaStarts),0);
        check(true,'T11b existing permitted offline copy works and a subsequent explicit denial disconnects it');
        await page.unroute('**/vz2.php?action=catalog');
        const clip = (await upload('alice',song.id,'Výstřižek','single',['clip.wav'],[wav(6)])).json().id;
        db('UPDATE vz2_rehearsal_plays SET clip_recording_id=? WHERE id=?',[clip,play]);
        const clipFile = (await good('alice')).recordings.find(r=>r.id===clip).files[0];
        for (const host of ['index.php','nahravky.php']) {
            const embedded = host === 'index.php';
            await open(url(host,'time',{...playFields,view:'audio',time_ms:3250,...(embedded?{collection_id:song.id}:{})}));
            const row = page.locator('[data-item="play:'+play+'"]');
            await row.locator('input[type=range]').waitFor();
            const send = row.locator('[aria-label="Sdílet"]');
            if (!await send.isVisible()) await row.locator('[aria-label="Akce nahrávky"]').click();
            await send.click();
            await page.getByRole('button',{name:'Aktuální čas',exact:true}).click();
            const shared = new URL(await page.getByRole('textbox',{name:'Odkaz'}).inputValue());
            assert.equal(shared.searchParams.get('source'),'original');
            assert.equal(shared.searchParams.get('time_ms'),'3250');
            await page.goto(shared.href);
            await row.locator('input[type=range]').waitFor();
            assert.equal(await row.locator('input[type=range]').inputValue(),'1250');
            if (embedded) {
                await row.locator('[aria-label="Akce nahrávky"]').click();
                await row.getByRole('button',{name:'Rychlý poslech',exact:true}).click();
                await page.waitForFunction(()=>window.Vz2CarMode?.getState()?.phase==='ready');
                assert.equal(await page.evaluate(()=>Vz2CarMode.getState().item.sourceKey),'original');
            }
        }
        check(true,'Both recording hosts preserve the selected original when a clip also exists');
        await open(url('nahravky.php','time',{recording_id:clip,file_id:clipFile.id,sha256:'f'.repeat(64),
            view:'audio',source:'clip',play_id:play,time_ms:3000}));
        const fallback = page.getByRole('dialog',{name:'Sdílený odkaz'});
        await fallback.getByText(/Původní čas nelze přesně obnovit/).waitFor();
        assert.equal(await page.locator('#recordings-header audio').count(),0);
        await fallback.getByRole('button',{name:'Otevřít dostupný cíl'}).click();
        const item = page.locator('[data-item="play:'+play+'"] input[type=range]');
        await item.waitFor();
        assert.equal(await item.inputValue(),'0');
        assert.equal(await page.evaluate(()=>window.mediaStarts),0);
        check(true,'T11b versioned clip with no verified map requires a manual opening at the beginning');
    } finally { await browser.close(); }
};
