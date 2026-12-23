'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
module.exports=async function({page,network,playlist,item,recordings,bytes}) {
    page.setDefaultTimeout(6000);
    const shot=async name=>{
        if(process.env.CAR_SHOTS) await page.screenshot({path:path.join(process.env.CAR_SHOTS,name+'.png')});
    };
    const connect=async offline=>{
        network.offline=offline;
        await page.context().setOffline(offline);
    };
    const state=key=>page.waitForSelector('#car-keep[data-state="'+key+'"]');
    const ready=()=>page.waitForFunction(()=>window.Vz2CarMode?.getState()?.phase==='ready');
    const source=()=>page.evaluate(()=>Vz2CarMode.getState().source);
    const press=()=>page.click('#car-keep');
    const save=()=>page.click('#car-files-save');
    const rows=page.locator('#car-files-list input');
    const close=()=>page.click('#car-files-close');
    const base=network.origin+'/index.php?v=2&share_v=1&listen=1&';
    const link=base+'target=playlist&workspace=playlists&playlist_id=9';
    const single=id=>base+'target=time&view=looper&source=recording&time_ms=2500&recording_id='+id+
        '&file_id='+id+'&sha256='+recordings[id-1].files[0].sha256;
    const segment=(id,start)=>({...item(id,2),item_kind:'play',playback_kind:'segment',play_id:id,
        start_ms:start,end_ms:start+8000,duration_ms:8000,title:id===11?'Labyrint':'Oči'});
    recordings.push({...recordings[0],id:3,files:[{...recordings[0].files[0],id:3,url:'/sound/3',display_name:'3.wav'}]});
    playlist.items=[item(10,1),segment(11,5000),segment(12,18000),item(13,3)];
    await page.setViewportSize({width:320,height:680});
    await page.goto(single(1));
    await ready();
    await page.waitForSelector('#car-keep:enabled');
    const header=page.locator('.car-header');
    const capture=async (name,label)=>{
        assert.equal(await page.textContent('.car-keep-label'),label);
        const boxes=await header.evaluate(h=>{
            if(h.scrollWidth>h.clientWidth || h.clientHeight>66) throw Error('Header overflow');
            return [...h.querySelectorAll('button:not([hidden])')].map(b=>{
                const r=b.getBoundingClientRect();
                if (b.scrollWidth>b.clientWidth+1 || b.scrollHeight>b.clientHeight+1 || r.width<44 || r.height<44) throw Error(b.id+' overflow');
                return [r.x,r.y,r.width,r.height];
            });
        });
        const icon=header.locator('.car-keep-icon [data-icon]:visible');
        const status=await page.getAttribute('#car-keep','data-state');
        if (status==='saving') assert.equal(await icon.count(),0);
        else assert.equal(await icon.getAttribute('data-icon'),status==='stored'?'check':'wifi-off');
        if(process.env.CAR_SHOTS) {
            const {x,y,width,height}=await header.boundingBox();
            await page.screenshot({path:path.join(process.env.CAR_SHOTS,name+'.png'),
                clip:{x:x-6,y:y-6,width:width+12,height:height+12}});
        }
        return boxes;
    };
    assert.equal(await header.locator('strong').count(),0);
    assert.deepEqual(await header.locator('button').evaluateAll(bs=>bs.map(b=>b.id)),['car-recording','car-keep','car-share','car-close']);
    for (const [width,height] of [[1440,900],[820,1180],[1180,820],[844,390],[568,320],[390,844],[320,680]]) {
        await page.setViewportSize({width,height});
        await capture('header-'+width,'Podržet v zařízení');
    }
    const before=await capture('missing','Podržet v zařízení');
    await shot('recording');
    await page.click('#car-play');
    await page.waitForFunction(()=>Vz2CarMode.getState().playing);
    await page.evaluate(()=>{
        window.firstAudio=document.querySelector('#car-audio audio');
        window.startTime=firstAudio.currentTime;
        window.interrupted=false;
        for(const e of ['pause','seeking','emptied']) firstAudio.addEventListener(e,()=>window.interrupted=true);
    });
    let release;
    network.wait=new Promise(resolve=>release=resolve);
    await press();
    await state('saving');
    await page.waitForFunction(()=>document.querySelector('#car-keep small').textContent==='50 %');
    assert.deepEqual(await capture('saving','Ukládání…'),before);
    release(); network.wait=null;
    await state('stored');
    assert.deepEqual(await capture('stored','V zařízení'),before);
    assert(await page.evaluate(()=>!interrupted && !firstAudio.paused && firstAudio.currentTime>startTime &&
        Vz2CarMode.getState().item.recording_id===1 && !Vz2Player.getState()));
    assert.deepEqual(network.requests,[1]);
    await connect(true);
    await page.waitForFunction(()=>firstAudio.currentTime>startTime+.5);
    await page.click('#car-close');
    await page.evaluate(()=>Vz2CarMode.openRecording(Vz2App.getCarContext().recordings.find(r=>r.id===1)));
    await ready();
    assert.equal(await source(),'offline');
    assert(await page.locator('#car-audio audio').evaluate(a=>a.src.startsWith('blob:')));
    await connect(false);
    console.log('PASS shared recording, uninterrupted playback, reopen in loaded page from IndexedDB');

    await page.goto(link);
    await ready();
    await state('partial');
    assert(await page.locator('#car-recording').isHidden());
    await capture('partial-mobile','Částečně v zařízení');
    await press();
    await page.waitForFunction(()=>document.querySelectorAll('#car-files-list input:enabled').length===3);
    assert.deepEqual(await rows.evaluateAll(nodes=>nodes.map(n=>[n.checked,n.disabled])),
        [[true,true],[true,false],[true,false],[true,false]]);
    const total=()=>page.textContent('#car-files-summary');
    assert.match(await total(),/3 položky · 1,8 MB/);
    await page.uncheck('#car-files-all');
    assert(await page.isDisabled('#car-files-save'));
    await page.check('#car-files-all');
    await rows.nth(3).uncheck();
    assert.match(await total(),/2 položky · 0,9 MB/);
    assert.deepEqual(network.requests,[1]);
    for(const [width,height] of [[320,680],[390,844],[844,390],[820,1180],[1180,820],[1440,940]]) {
        await page.setViewportSize({width,height});
        assert(await page.locator('#car-files').evaluate(d=>d.scrollWidth<=d.clientWidth &&
            d.querySelector('#car-files-save').getBoundingClientRect().bottom<=innerHeight));
        await shot('files-'+width);
    }
    await save();
    await page.waitForFunction(()=>Vz2Downloads.snapshot().some(t=>t.file.id===2 && t.state==='complete'));
    assert.deepEqual(network.requests,[1,2]);
    await press();
    await page.waitForFunction(()=>document.querySelectorAll('#car-files-list input:disabled:checked').length===3);
    assert.match(await total(),/1 položka · 0,9 MB/);
    await close();
    await shot('partial');
    const playlistBoxes=await capture('partial-header','Částečně v zařízení');
    await connect(true);
    const select=async i=>page.locator('#car-chapter-list button').nth(i).click();
    await select(1);
    await ready();
    assert.equal(await source(),'offline');
    await page.click('#car-play');
    await page.waitForFunction(()=>Vz2CarMode.getState().playing && Vz2CarMode.getState().position>.2);
    await page.locator('#pl-audio-host audio').evaluate(a=>{a.currentTime=12.8;});
    await page.waitForFunction(()=>Vz2CarMode.getState().playing && Vz2CarMode.getState().index===2);
    assert.equal(await source(),'offline');
    await select(3);
    await page.waitForFunction(()=>Vz2CarMode.getState().phase==='error');
    assert.match(await page.textContent('#car-status'),/není v zařízení/);
    await select(0);
    await ready();
    assert.equal(await source(),'offline');
    await connect(false);
    console.log('PASS selected segments, unique sizes and requests, offline switching and missing file');
    network.fail=3;
    await press(); await save(); await state('failed');
    assert.deepEqual(await capture('failed','Zkusit znovu'),playlistBoxes);
    network.fail=0;
    await press(); await save(); await state('stored');
    assert.deepEqual(await capture('complete','V zařízení'),playlistBoxes);
    assert.deepEqual(network.requests,[1,2,3,3]);
    await press();
    assert.equal(await page.locator('#car-files-list input:checked:disabled').count(),4);
    assert(await page.isDisabled('#car-files-save'));
    await close();
    await page.evaluate(()=>Vz2Downloads.clear());
    await state('missing');
    await press(); await save(); await state('stored');
    assert.deepEqual(network.requests,[1,2,3,3,1,2,3]);
    await page.goto(link);
    await ready();
    await state('stored');
    assert.equal(await source(),'offline');
    assert.equal(await page.evaluate(async()=> (await Vz2Downloads.inventory()).reduce((n,r)=>n+r.size,0)),3*bytes.length);
    await page.evaluate(()=>Vz2Downloads.clear());
    playlist.items=[segment(11,5000)];
    await page.goto(link);
    await ready();
    await press();
    await state('stored');
    assert(!await page.locator('#car-files').isVisible());
    assert.equal(await page.evaluate(()=>Vz2CarMode.getState().duration),8);
    assert.deepEqual(network.requests,[1,2,3,3,1,2,3,2]);
    await page.goto(single(2));
    await ready();
    await page.waitForSelector('#car-chapter-list .car-chapter');
    await page.click('#car-close');
    await connect(true);
    await page.evaluate(()=>Vz2CarMode.openRecording(Vz2App.getCarContext().recordings.find(r=>r.id===2)));
    await ready();
    await page.locator('#car-chapter-list .car-chapter').click();
    assert.deepEqual(await page.evaluate(()=>{
        const s=Vz2CarMode.getState();
        return [s.source,s.position,s.duration];
    }),['offline',5,60]);
    await connect(false);
    console.log('PASS saved rehearsal, in-memory chapter navigation offline, single-item segment');
    playlist.items=[...Array.from({length:40},(_,i)=>item(20+i,1)),segment(11,5000)];
    await page.goto(link);
    await ready();
    await state('partial');
    await press();
    await page.waitForSelector('#car-files-save:enabled');
    assert.match(await total(),/40 položek · 0,9 MB/);
    const y=await page.locator('#car-files-save').boundingBox();
    await rows.last().scrollIntoViewIfNeeded();
    assert(await page.locator('#car-files-list').evaluate(list=>list.scrollTop>0));
    assert.deepEqual(await page.locator('#car-files-save').boundingBox(),y);
    await close();
    await connect(true);
    await assert.rejects(page.reload({timeout:5000}),/ERR_INTERNET_DISCONNECTED/);
    console.log('PASS retry without duplicates, all stored, whole playlist, offline reload requires network');
};
