'use strict';
// A controller test, not a browser or database test. IDs come from the shared template.
const fs = require('node:fs');
const path = require('node:path');
async function exercise(read, embedded, writable) {
    const check = (v, label) => { if (!v) throw Error(label); };
    const flush = async () => { for (let i=0; i<30; ++i) await Promise.resolve(); };
    class Element {
        constructor(tag='') {
            this.tag=tag; this.listeners={}; this.dataset={}; this.children=[]; this.classList={toggle(){}};
            this.paused=true; this.duration=60; this.attributes={};
        }
        append(...nodes) { this.children.push(...nodes); }
        replaceChildren(...nodes) { this.children=nodes; }
        setAttribute(k,v) { this.attributes[k]=v; }
        addEventListener(type, cb) { (this.listeners[type] ||= []).push(cb); }
        removeEventListener(type,cb) { this.listeners[type]=(this.listeners[type] || []).filter(f=>f!==cb); }
        async emit(type, detail) {
            for (const f of this.listeners[type] || []) await f({target:this, detail, preventDefault(){}});
            await flush();
        }
        focus() {}
        showModal() { this.open=true; }
        close() { this.open=false; }
        async click() { check(!this.disabled,'disabled '+this.id); await this.onclick(); await flush(); }
        querySelectorAll(selector) {
            return this.children.flatMap(n=>[...(selector==='button' && n.tag==='button' ||
                selector==='[data-playlist-id]' && n.dataset.playlistId ? [n] : []),...n.querySelectorAll(selector)]);
        }
        load() {}
        pause() { this.paused=true; }
        async play() { this.paused=false; }
        removeAttribute() {}
        remove() {}
        getBoundingClientRect() { return {top:0}; }
    }
    const root=new Element(), doc=new Element(), ids=new Map();
    const host=new Element();
    const include=read('php/inc/vz2_playlist_view.php');
    const page=read(embedded?'index.php':'playlisty.php');
    check(page.includes('/php/inc/vz2_playlist_view.php'),'shared template');
    for (const [,id] of (page+include).matchAll(/\bid="(pl-[\w-]+)"/g)) {
        check(!ids.has(id),'duplicate '+id);
        ids.set(id,Object.assign(new Element(),{id}));
    }
    const el=name=>ids.get('pl-'+name);
    doc.getElementById=id=>id==='playlists-workspace'?host:ids.get(id);
    host.querySelectorAll=doc.querySelectorAll=selector=>selector==='[id^="pl-"]'?[...ids.values()]:[];
    doc.createElement=tag=>new Element(tag);
    doc.querySelector=()=>new Element();
    const entry=id=>({id,item_kind:'recording',recording_id:id,title:'Item '+id,file_name:'test.wav',available:true,
        file:{id,url:'test.wav',sha256:'v1'},start_ms:0,end_ms:null,playback_kind:'file',duration_ms:60000});
    let access='ok';
    root.Vz2Notices={show(el,text){el.textContent=text;}};
    root.Vz2Controls={permit(el,allowed){el.disabled=!allowed;return el;}};
    root.VZ2={csrf:'token',userId:1};
    let picked, lost=false, conflict=false, writes=0, playlist={id:1,title:'První',revision:1,items:[entry(1),entry(2)]};
    root.Vz2Downloads={local:async()=>true,playSource(){},markLocal:()=>()=>{},watchFiles:()=>()=>{},
        source:async file=>({url:file.url,release(){}})};
    root.Vz2LocalPlayer={editorBridge:()=>()=>{}};
    root.Vz2PlaysList={create:(_,config)=>{picked=config; return {destroy(){},setAddedItems(){}};}};
    root.Vz2Layout={closeCatalog(){}};
    const fetch=async (url,options)=>{
        if (access==='offline') throw TypeError('network');
        if (access==='forbidden') return {ok:false,status:403,json:async()=>({error:'denied'})};
        const result={ok:true,can_edit:writable,userId:1};
        if (options.method==='POST') {
            check(writable && options.headers['X-CSRF-Token']==='token','authorised writer');
            const body=JSON.parse(options.body); writes++;
            if (body.id) check(body.revision===playlist.revision,'revision');
            if (conflict) return {status:409,ok:false,json:async()=>({error:'Konflikt'})};
            if (body.action==='delete') playlist=null;
            else {
                const items=body.items.map(x=>x.id?playlist.items.find(i=>i.id===x.id):entry(x.recording_id));
                playlist=result.playlist={...body,items,id:body.id||2,revision:(body.revision||0)+1};
                if (lost) throw TypeError('Lost response');
            }
        } else if (url.includes('view=source')) result.recording=entry(Number(/id=(\d+)/.exec(url)[1]));
        else if (url.includes('id=')) result.playlist=playlist;
        else result.playlists=playlist?[{...playlist,item_count:playlist.items.length}]:[];
        return {ok:true,status:200,json:async()=>structuredClone(result)};
    };
    const loc={search:'',href:'http://fixture.test/'};
    for (const name of ['playback','playlist-store','playlist-queue','playlist-workspace',embedded?'index-playlists':'playlists']) {
        Function('window','document','fetch','matchMedia','ResizeObserver','location','history','confirm','setInterval','clearInterval',
            read('js/vz2-'+name+'.js'))(root,doc,fetch,()=>new Element(),class {observe(){}},loc,
            {pushState(){},replaceState(){}},()=>true,()=>1,()=>{});
    }
    const resolve=()=>root.Vz2PlaylistStore.resolve(entry(1),new AbortController().signal);
    access='offline';
    check((await resolve()).id===1,'local fallback');
    access='forbidden';
    await resolve().then(()=>check(false,'403'),e=>check(e.status===403,'denial'));
    access='offline';
    await resolve().then(()=>check(false,'denied fallback'),e=>check(e instanceof TypeError,'offline after denial'));
    access='ok';
    const show=workspace=>doc.emit('vz2:workspace-changed',{workspace});
    if (embedded) await show('playlists');
    await flush();
    const list=()=>el('playlists').children[0].children;
    await list()[0].click();
    const media=el('audio-host').children[0];
    await media.emit('loadedmetadata'); await el('play').click();
    const order=()=>el('queue').children.map(li=>li.children[0].dataset.itemId).join(',');
    media.currentTime=12;
    check(!media.paused && order()==='1,2','initial playback');
    if (!writable) {
        check(el('new').disabled && list()[1].disabled && list().length===3 && !writes, 'guest');
        return;
    }
    await list()[1].click();
    const draftButtons=()=>el('draft').children[0].querySelectorAll('button');
    await draftButtons()[1].click();
    conflict=true; await el('form').emit('submit');
    check(el('editor').open && order()==='1,2' && !media.paused && el('editor-status').textContent.includes('Konflikt'),'409');
    const sent = writes;
    conflict=false; await el('form').emit('submit');
    check(sent===writes && el('editor').open,'no blind retry');
    await el('compare').click(); await el('rebase').click();
    lost=true; await el('form').emit('submit');
    check(writes===sent+1 && el('editor').open && order()==='1,2' && !media.paused,'draft after committed write without response');
    lost=false; await el('form').emit('submit');
    check(writes===sent+1,'no repeat after lost response');
    await el('compare').click();
    check(el('current').textContent.includes('1. Item 2'),'compare saved order');
    await el('rebase').click();
    await el('form').emit('submit');
    check(!el('editor').open && order()==='2,1' && media.currentTime===12 && !media.paused &&
        el('queue').children[1].children[0].attributes['aria-current']==='true','live edit');
    if (embedded) {
        for (const [mode,id] of [['songs',3],['rehearsals',4]]) {
            await show(mode);
            check(media.paused && media.currentTime===12,'leave');
            const other=new Element();
            await root.Vz2Playback.play(other);
            await root.Vz2IndexPlaylists.add({item:{kind:'recording'},rule:{allowed:true},source:{recording_id:id}});
            await el('add-options').children[0].click();
            check(!other.paused && media.paused && playlist.items.at(-1).recording_id===id,'quick addition');
            await show('playlists');
            check(!other.paused && media.paused && media.currentTime===12 && order().endsWith(String(id)),'resume without play');
            await el('play').click();
            check(other.paused && !media.paused,'coordinator');
        }
    }
    await list()[1].click();
    await draftButtons()[2].click(); await el('form').emit('submit');
    check(!order().startsWith('2') && !media.paused,'remove different item');
    if (embedded) {
        root.Vz2IndexPlaylists.checkRecording({files:[{id:1}]}, null);
        check(media.paused && el('player-status').textContent.includes('Zdroj'), 'catalogue denial');
    }
    await el('new').click();
    el('name').value='New';
    picked.onAction({name:'add_to_playlist',item:{id:'recording:5',kind:'recording'},rule:{allowed:true,source:'recording'},
        file:{url:'test.wav'},source:{recording_id:5}});
    await el('form').emit('submit');
    check(playlist.title==='New' && order()==='5' && media.paused,'create from picker');
    await list()[1].click(); await el('delete').click();
    check(!playlist && !order() && !el('editor').open,'delete');
}
(async()=>{
    for (const embedded of [false,true]) for (const edit of [false,true])
        await exercise(file=>fs.readFileSync(path.resolve(__dirname,'../..',file),'utf8'),embedded,edit);
    console.log('PASS T8a controller, both hosts and roles');
})().catch(error=>{console.error(error);process.exitCode=1;});
