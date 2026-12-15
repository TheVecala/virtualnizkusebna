'use strict';
// Deterministic transport test. No browser, network, account or database.
const fs = require('node:fs');
const path = require('node:path');
async function exercise(read) {
    class Events {
        constructor() { this.listeners = {}; }
        addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
        emit(type) { for (const fn of this.listeners[type] || []) fn({target:this}); }
    }
    class Media extends Events {
        constructor() { super(); this.duration = 20; this.paused = true; this.currentTime = 0; this.starts = 0; }
        setAttribute() {}
        removeAttribute() {}
        remove() {}
        async play() { this.paused = false; this.starts++; }
        pause() { this.paused = true; }
        load() {}
        finish() { this.currentTime = this.duration; this.emit('timeupdate'); this.emit('ended'); }
    }
    const root = new Events(), document = new Events();
    document.createElement = () => new Media();
    for (const file of ['vz2-playback','vz2-playlist-queue']) {
        Function('window','document','setInterval','clearInterval',read(file))(root,document,()=>1,()=>{});
    }
    const check = (v, label) => { if (!v) throw Error(label); };
    const flush = async () => { for (let i=0; i<15; ++i) await Promise.resolve(); };
    const entry = (id, recording_id=id) => ({ id, recording_id, available:true, start_ms:2000, end_ms:12000,
        file:{ id:recording_id, sha256:'version', url:'local.wav', byte_size:200 } });
    const a=entry(1), b=entry(2), again=entry(3,1), c=entry(4);
    let hold, denied=false, reads=0, releases=0, missing=false;
    const queue = new root.Vz2PlaylistQueue({host:{append(){}},revalidate:true,
        resolve:async item=>{
            if (hold) await hold;
            if (denied) throw Object.assign(Error('denied'),{status:403});
            return missing ? null : item;
        },
        source:async file=>{ reads++; return {url:file.url, release:()=>releases++}; }
    });
    const ready = async () => { await flush(); queue.audio.emit('loadedmetadata'); await flush(); };
    queue.replace([a,b,again]);
    await queue.select(2,true); await ready();
    queue.seek(3.125);
    const media=queue.audio, ticket=root.Vz2Playback.current();
    queue.update([again,a,b,c]);
    check(queue.index===0 && queue.item.id===3 && queue.audio===media && queue.state().position===3.125 &&
        media.starts===1 && !media.paused && reads===1 && root.Vz2Playback.current()===ticket, 'move duplicate + append');
    queue.update([b,again,c]);
    media.finish(); await ready();
    check(reads===2 && queue.item.id===4 && !queue.audio.paused, 'double boundary uses latest order once');
    queue.pause(); queue.seek(5);
    queue.update([a,c,b]);
    check(queue.item.id===4 && queue.state().position===5 && queue.audio.paused, 'move paused');
    await queue.play();
    const detached=queue.audio;
    queue.update([a,b]);
    await flush();
    check(queue.state().removed && queue.index===-1 && queue.audio===detached && !detached.paused, 'finish outside list');
    queue.update([a,again,b]);
    detached.finish(); await ready();
    check(queue.item.id===3 && !queue.audio.paused, 'continue at gap after second edit');
    queue.update([]);
    check(queue.state().playing, 'removing all does not stop current');
    queue.audio.finish(); await flush();
    check(!queue.item && queue.phase==='ended' && !root.Vz2Playback.current(), 'empty end');
    queue.replace([a,b,c]);
    await queue.select(0,true); await ready();
    let resume;
    hold=new Promise(r=>resume=r);
    queue.audio.finish();
    check(queue.index===1 && queue.phase==='loading', 'pending next');
    queue.update([a,c,b]);
    check(queue.item.id===4 && queue.phase==='loading','reorder pending next from preceding occurrence');
    queue.update([c,a,b]);
    const other=new Media();
    await root.Vz2Playback.play(other);
    resume(); hold=null; await ready();
    check(queue.index===2 && queue.item.id===2 && queue.audio.paused && !queue.wantsPlay && !other.paused, 'interrupted auto-next');
    await queue.select(0,true); await ready();
    hold=new Promise(r=>resume=r);
    queue.audio.finish();
    queue.pause(); resume(); hold=null; await ready();
    check(queue.audio.paused && !queue.wantsPlay && queue.index===1 && other.paused, 'leave during next');
    await queue.play();
    hold=new Promise(r=>resume=r);
    queue.audio.finish();
    queue.update([c,a,again]);
    const manual=queue.select(0,true);
    resume(); hold=null; await manual; await ready();
    check(queue.item.id===4 && queue.audio.starts===1 && !queue.audio.paused,'manual overrides obsolete auto-next and edit');
    queue.update([{...c,file:{...c.file,sha256:'replacement'}},a]);
    check(!queue.audio && !root.Vz2Playback.current(), 'changed version');
    await queue.select(1,true); await ready();
    denied=true;
    queue.update([b]);
    await flush();
    check(!queue.audio && queue.phase==='error', 'denied detached source');
    denied=false; missing=true;
    queue.replace([a,b,c]);
    await queue.play(); await flush();
    check(queue.phase==='ended' && !queue.wantsPlay && !queue.audio,'bounded skip');
    missing=false; queue.replace([a,b,c]);
    await queue.select(0,true); await ready();
    denied=true; queue.audio.finish(); await flush();
    check(queue.phase==='error' && !queue.wantsPlay && !queue.audio,'denied during next');
    queue.destroy();
    check(reads===releases, 'all source handles released');
}
exercise(name=>fs.readFileSync(path.resolve(__dirname,'../../js/'+name+'.js'),'utf8'))
    .then(()=>console.log('PASS T8b/c live queue, identity, interruption, boundaries, denial, release'))
    .catch(e=>{console.error(e);process.exitCode=1;});
