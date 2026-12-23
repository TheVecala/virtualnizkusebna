'use strict';
// Entirely intercepted requests. The mock server below owns all playlist writes.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const config={userId:17,csrf:'test',write:true,admin:true,cachePrefix:'playlist-test:'};
const offlineTest=process.argv.includes('--car-offline');
const share=offlineTest && require('node:child_process').execFileSync(process.env.PHP_BIN || 'php',[
    '-r','define("VZ2_DATASET_KEY", "playlist-test"); require "php/inc/vz2_share.php"; vz2_share_assets();'
],{cwd:root,encoding:'utf8'});
const index=require('./vz2_index_fixture')(config,{share});
function wav(seconds) {
    const b = Buffer.alloc(44 + 16000 * seconds);
    b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
    b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28);
    b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40);
    return b;
}

const bytes=wav(60);
const collections=['Kapela','Zkouška'].map((title,i)=>({id:i+1,title,kind:i?'rehearsal':'song',lifecycle:'active',author:'Tester',recordings_revision:1}));
const recordings=[1,2].map(id=>({
    id,collection_id:id,kind:'single',title:'Zvuk '+id,duration_ms:60000,revision:1,lifecycle:'active',
    audio_state:'available',timestamps_revision:1,files:[{id,url:'/sound/'+id,display_name:id+'.wav',original_name:id+'.wav',
        format:'wav',duration_ms:60000,state:'available',sha256:createHash('sha256').update(bytes).digest('hex'),byte_size:bytes.length}]
}));
const catalog={ok:true,userId:17,collections,recordings,recording_links:[],attachments:[],operations:[],
    orders:['song','rehearsal'].map(kind=>({kind,revision:1}))};
const item=(id,recording_id)=>({id,recording_id,item_kind:'recording',play_id:null,title:'Zvuk '+recording_id,
    file:recordings[recording_id-1].files[0],file_name:recording_id+'.wav',playback_kind:'file',
    available:true,status:'available',start_ms:0,end_ms:null,duration_ms:60000});
const playlist={id:9,title:'Kapela',description:'Test',author:'Tester',revision:1,items:[item(10,1),item(11,2)]};
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    let server;
    try {
        const page=await browser.newPage({viewport:{width:1440,height:940}});
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        let reject=false, pendingSave;
        const network={offline:false,fail:0,requests:[]};
        if (offlineTest) {
            // A real, paced response lets Chromium generate intermediate XHR progress events.
            server=require('node:http').createServer(async (req,res)=>{
                if (req.url!=='/sound/1') return res.writeHead(404).end();
                res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':bytes.length});
                res.write(bytes.subarray(0,bytes.length/2));
                await network.wait;
                res.end(bytes.subarray(bytes.length/2));
            });
            await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
            network.origin='http://127.0.0.1:'+server.address().port;
        }
        await page.route('**/*',async route=>{
            const req=route.request(), url=new URL(req.url()), p=url.pathname;
            if(network.offline) return route.continue();
            if(url.origin!==(network.origin || 'http://playlist.test'))return route.abort();
            if(p==='/php/ajax/vz2_playlists.php') {
                const data={ok:true,userId:17,can_edit:true};
                if(req.method()==='POST') {
                    const body=req.postDataJSON();
                    assert.equal(req.headers()['x-csrf-token'],'test');
                    assert.equal(body.revision,playlist.revision);
                    if(reject)return route.fulfill({status:409,json:{error:'Konflikt'}});
                    if(pendingSave)await pendingSave;
                    playlist.items=body.items.map(x=>x.id?playlist.items.find(y=>y.id===x.id):item(20+playlist.revision,x.recording_id));
                    playlist.revision++;
                    data.playlist=playlist;
                } else if(url.searchParams.get('view')==='source') {
                    const sourceId=Number(url.searchParams.get('id'));
                    const {id,...recording}=url.searchParams.get('type')==='play'
                        ? playlist.items.find(i=>i.play_id===sourceId) : item(0,sourceId);
                    data.recording=recording;
                } else if(url.searchParams.has('id')) data.playlist=playlist;
                else data.playlists=[{...playlist,item_count:playlist.items.length}];
                return route.fulfill({json:data});
            }
            if(req.method()!=='GET')return route.abort();
            if(p==='/index.php')return route.fulfill({contentType:'text/html',body:index});
            if(/^\/(js|css|meat)\//.test(p))return route.fulfill({contentType:p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'image/png',body:fs.readFileSync(path.join(root,p))});
            if(p==='/php/ajax/vz2_timestamps.php') return route.fulfill({json:{ok:true,
                recording_id:Number(url.searchParams.get('recording_id')),
                entries:offlineTest && url.searchParams.get('recording_id')==='2'
                    ? [{id:15,kind:'song_start',time_ms:5000,body:'Labyrint'}] : [],
                timestamps_revision:1,can_create:true}});
            if(p==='/php/ajax/vz2.php')return route.fulfill({json:catalog});
            if(p==='/php/ajax/vz2_content.php')return route.fulfill({json:{ok:true,map:null,document:null,posts:[],thread:{id:1}}});
            if(p==='/php/ajax/vz2_plays.php') {
                const data=require('./vz2_index_plays_fixture')(url,catalog,config);
                for(const it of Object.values(data.items||{}))it.actions.add_to_playlist=it.actions.play;
                return route.fulfill({json:data});
            }
            if(p.startsWith('/sound/')) {
                if(req.resourceType()==='xhr') {
                    const id=Number(p.split('/').pop());
                    network.requests.push(id);
                    if(network.fail===id) return route.fulfill({status:503,body:''});
                    if(network.wait && id===1) return route.continue();
                }
                // Chromium needs byte ranges for currentTime seeks on this intercepted WAV.
                const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers().range||'');
                const start=range?Number(range[1]):0;
                const end=range?.[2]?Math.min(Number(range[2]),bytes.length-1):bytes.length-1;
                if(start>end)return route.fulfill({status:416,headers:{'content-range':'bytes */'+bytes.length}});
                return route.fulfill({status:range?206:200,contentType:'audio/wav',body:bytes.subarray(start,end+1),
                    headers:{'accept-ranges':'bytes',...(range?{'content-range':'bytes '+start+'-'+end+'/'+bytes.length}:{})}});
            }
            return route.fulfill({status:404,body:''});
        });
        if(offlineTest) {
            await require('./vz2_car_downloads.browser')({page,network,playlist,item,recordings,bytes});
            assert.deepEqual(errors,[]);
            return;
        }
        await page.goto('http://playlist.test/index.php?v=2&workspace=playlists');
        await page.waitForSelector('#pl-playlists .pl-playlist-choice');
        assert.equal(await page.textContent('#pl-title'),'');
        const headphones=page.locator('#car-mode-menu-open .punk');
        assert.deepEqual(await headphones.evaluate(i=>[getComputedStyle(i).width,getComputedStyle(i).color]),['28px','rgb(255, 255, 255)']);
        if(process.env.CAR_SHOTS) await page.locator('#topbar').screenshot({path:path.join(process.env.CAR_SHOTS,'topbar.png')});
        await page.click('#pl-playlists .pl-playlist-choice');
        await page.waitForFunction(()=>document.querySelector('#pl-audio-host audio')?.readyState>=1);
        assert(await page.evaluate(()=>{
            const a=document.querySelector('#pl-audio-host audio');
            return a.paused && a.currentTime===0;
        }));
        await page.click('#pl-play');
        const playing=()=>page.waitForFunction(()=>document.querySelector('#pl-audio-host audio')?.paused===false);
        await playing();
        assert(await page.locator('#song-workspace').isHidden());
        await page.evaluate(()=>{window.original=document.querySelector('#pl-audio-host audio');original.currentTime=5;});
        await page.waitForFunction(()=>!original.seeking && original.currentTime>=5);
        await page.click('#pl-listen');
        assert.equal(await page.locator('#car-chapter-list button').count(),2);
        assert.deepEqual(await page.locator('.car-item-copy strong').allTextContents(),['1.wav','2.wav']);
        assert.deepEqual(await page.locator('.car-item-copy small').allTextContents(),['Zvuk 1','Zvuk 2']);
        assert.equal(await page.textContent('#car-name'),'1.wav');
        assert.equal(await page.textContent('#car-caption'),'Zvuk 1');
        assert(await page.evaluate(()=>Vz2CarMode.getState().playing && original===document.querySelector('#pl-audio-host audio')));
        await page.click('#car-forward');
        assert(await page.evaluate(()=>original.currentTime>=15));
        await page.waitForSelector('#car-up:enabled');
        if(process.env.VZ2_SCREENSHOTS) await page.locator('#car-mode').screenshot({path:path.join(root,'_pomocne/docs/vz2/bod26/playlist.png')});
        await page.click('#car-close');
        assert(await page.evaluate(()=>!original.paused && original===document.querySelector('#pl-audio-host audio')));
        await page.click('[aria-label="Upravit playlist: Kapela"]');
        await page.locator('#pl-draft li').first().getByRole('button',{name:/Posunout níže/}).click();
        reject=true;
        await page.click('#pl-save');
        await page.locator('#pl-editor-status').filter({hasText:'Konflikt'}).waitFor();
        assert.equal(await page.locator('#pl-queue button').first().getAttribute('data-item-id'),'10');
        reject=false;
        await page.click('#pl-compare');
        await page.click('#pl-rebase');
        await page.locator('#pl-editor [data-close="pl-editor"]').first().click();
        await page.locator('.draft-guard').waitFor();
        await page.keyboard.press('Escape');
        assert(await page.locator('#pl-editor').isVisible());
        await page.locator('#pl-editor [data-close="pl-editor"]').first().click();
        await page.locator('.draft-guard [value=save]').click();
        await page.locator('#pl-queue li:nth-child(2) [aria-current=true]').waitFor();
        assert(await page.evaluate(()=>original===document.querySelector('#pl-audio-host audio')&&!original.paused&&original.currentTime>=5));
        for(const [mode,id] of [['songs',1],['rehearsals',2]]) {
            await page.click('[data-workspace-target="'+mode+'"]');
            await page.waitForFunction(()=>original.paused);
            if (mode === 'songs') {
                await page.click('#song-files > summary');
                await page.click('#recording-1 .vz2-local-play');
                await page.waitForFunction(()=>Array.from(document.querySelectorAll('audio')).some(a=>!a.paused));
                const row = page.locator('#recording-1 .vz2-plays-line');
                const add = row.getByRole('button',{name:'Přidat do playlistu'});
                if (!await add.isVisible()) await row.getByRole('button',{name:'Akce nahrávky'}).click();
                await add.click();
            } else {
                await page.click('#recording-' + id + ' .recording-menu-toggle');
                await page.click('#recording-actions-' + id + ' .recording-playlist');
            }
            await page.click('#pl-add-options button:first-child');
            await page.locator('#pl-add').waitFor({state:'hidden'});
            assert.equal(playlist.items.at(-1).recording_id,id);
            assert.equal(await page.getAttribute('body','data-workspace'),mode);
            if (mode === 'songs') assert(await page.evaluate(()=>Array.from(document.querySelectorAll('audio')).some(a=>!a.paused)));
            await page.click('[data-workspace-target=playlists]');
            assert(await page.evaluate(()=>original.paused && original.currentTime>=5));
            await page.click('#pl-play'); await playing();
        }
        await page.evaluate(()=>{ original.currentTime=59.95; });
        await page.locator('#pl-queue li:nth-child(3) [aria-current=true]').waitFor();
        await playing();
        // Save is still pending when the third occurrence finishes. Use the old
        // order until the response, then move the playing fourth occurrence.
        const fourth=String(playlist.items[3].id);
        await page.click('[aria-label="Upravit playlist: Kapela"]');
        await page.locator('#pl-draft li').last().getByRole('button',{name:/Posunout výše/}).click();
        let release;
        pendingSave=new Promise(resolve=>{release=resolve;});
        const posted=page.waitForRequest(r=>r.method()==='POST' && r.url().includes('vz2_playlists.php'));
        await page.click('#pl-save');
        await posted;
        await page.evaluate(()=>{ document.querySelector('#pl-audio-host audio').currentTime=59.95; });
        await page.locator('#pl-queue li:nth-child(4) [aria-current=true]').waitFor();
        await playing();
        await page.evaluate(()=>{window.nextAudio=document.querySelector('#pl-audio-host audio');nextAudio.currentTime=7;});
        await page.waitForFunction(()=>!nextAudio.seeking && nextAudio.currentTime>=7);
        release();
        await page.locator('#pl-queue li:nth-child(3) [aria-current=true]').waitFor();
        assert.equal(await page.locator('#pl-queue [aria-current=true]').getAttribute('data-item-id'),fourth);
        assert(await page.evaluate(()=>nextAudio===document.querySelector('#pl-audio-host audio') &&
            !nextAudio.paused && nextAudio.currentTime>=7));
        const input = await page.context().newCDPSession(page);
        await input.send('Emulation.setTouchEmulationEnabled', {enabled:true, maxTouchPoints:3});
        for (const [width,height] of [[1024,768],[768,1024],[390,844],[844,390]]) {
            await page.setViewportSize({width,height});
            await page.waitForFunction(side=>document.body.hasAttribute('data-side')===side,width!==390);
            if (width!==390) {
                await page.locator('#pl-sidebar #pl-picker-content').waitFor();
                await page.locator('#playlists-workspace .panel-fullscreen-button').click();
                assert.deepEqual(await page.locator('#playlists-workspace').boundingBox(),{x:0,y:0,width,height});
                await page.keyboard.press('Escape');
            }
            assert(await page.evaluate(()=>nextAudio===document.querySelector('#pl-audio-host audio') &&
                !nextAudio.paused && nextAudio.currentTime>=7));
        }
        await input.send('Emulation.setTouchEmulationEnabled', {enabled:false});
        await page.locator('body:not([data-side])').waitFor();
        for(const width of [1440,820,390,320]) {
            await page.setViewportSize({width,height:820});
            assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        }
        // A narrow viewport must still expose the transport to keyboard and pointer.
        for(const id of ['pl-play','pl-seek']) {
            const control=page.locator('#'+id);
            await control.focus();
            assert(await control.evaluate(el=>document.activeElement===el && el.getBoundingClientRect().left>=0 &&
                el.getBoundingClientRect().right<=innerWidth+1));
            await control.click({trial:true});
        }
        await page.click('#pl-queue [aria-current=true] + .pl-open-editor');
        await page.waitForFunction(()=>nextAudio.paused && window.Vz2Player.getState()?.phase==='ready');
        const state=await page.evaluate(()=>window.Vz2Player.getState());
        assert.equal(state.id,'2');
        assert.equal(state.playing,false);
        assert.equal(await page.getAttribute('#looper-loop','aria-pressed'),'false');
        assert(Math.abs(state.position-await page.evaluate(()=>nextAudio.currentTime))<0.5);
        assert.deepEqual(errors,[]);
        console.log('PASS T8 index, live edit, 409, both contexts, auto-next during save, mobile controls and Looper transfer');
    } finally {await browser.close(); server?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
