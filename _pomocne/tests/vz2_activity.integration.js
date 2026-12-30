'use strict';
const assert = require('node:assert/strict');

module.exports = async ({ base, clients, good, request, db, check, upload, wav }) => {
    const read = (params, who = 'admin') => request(clients[who], 'php/ajax/vz2.php?action=log&' + new URLSearchParams(params));
    async function page(params) {
        const response = await read(params);
        assert.equal(response.status, 200, response.text);
        return response.json();
    }
    for (const who of ['guest','alice','anon']) {
        assert.equal((await read({ options: 1 }, who)).status, who === 'anon' ? 401 : 403);
    }
    check(true, 'only admins can read log entries and filter options');
    const insert = "INSERT INTO vz2_activity_log (actor_id,actor_name,occurred_at,environment,action,target_type,target_id,target_title,detail,operation_id) VALUES ";
    function seed(rows) {
        db(insert + rows.map(() => "(?,?,?,'beta',?,?,?,?,?,?)").join(','), rows.flat());
    }
    const change = (time, title) => [2,'Petr',time,'recording.updated','recording',999,title,'',null];
    seed([
        [1,'Správce','2024-01-01 20:00:00','legacy.test','legacy',77,'Původní','Text <b>100%_</b>',null],
        ...['2024-03-30 22:59:59','2024-03-30 23:00:00','2024-03-31 21:59:59','2024-03-31 22:00:00'].map(t => change(t,'Jaro')),
        ...Array.from({length:105}, (_,i) => change('2024-04-04 10:00:00','Sestup '+i))
    ]);
    const filter = { actor:2, object:'recording', category:'edit', period:'custom', from:'2024-04-04', to:'2024-04-04', q:'sestup' };
    const first = await page({ ...filter, options:1 });
    assert.equal(first.entries.length, 50);
    const table = await page({...filter,mode:'table',sort:'title',direction:'asc',snapshot:first.snapshot});
    const sorted = [...table.entries];
    for (let offset = table.before; offset;) {
        const part = await page({...filter,mode:'table',sort:'title',direction:'asc',snapshot:first.snapshot,offset});
        sorted.push(...part.entries);
        offset = part.before;
    }
    assert.equal(new Set(sorted.map(e=>e.id)).size,105);
    assert.deepEqual(sorted.map(e=>e.target_title),sorted.map(e=>e.target_title).sort());
    assert.equal((await read({mode:'table',sort:'not-a-column'})).status,400);
    check(true,'server table order and pagination across all 105 hits');
    const stats = (await page({...filter,mode:'summary',snapshot:first.snapshot})).summary;
    assert.equal(stats.events,105);
    assert.deepEqual((await page({...filter,mode:'charts',snapshot:first.snapshot})).summary,stats);
    assert.equal(stats.values[0].from,'2024-04-04');
    assert.equal(stats.unit,'day');
    assert.equal((await page({mode:'charts',period:'custom',from:'2024-02-01',to:'2024-04-05'})).summary.unit,'week');
    assert.equal((await page({mode:'charts',period:'custom',from:'2024-01-01',to:'2024-12-31'})).summary.unit,'month');
    check(true,'same whole-period counts for summary and charts with calendar buckets');
    assert.equal(stats.files,null);
    assert.equal(stats.batches,null);
    assert.equal(stats.operations,null);
    for(const key of ['actor','category','object','song','rehearsal','environment','values'])
        assert.equal(stats[key].reduce((n,item)=>n+item.count,0),105,key);
    assert(first.options.category.some(([key]) => key === 'other'));
    seed([change('2024-04-04 09:00:00','Sestup nový')]);
    const next = last => page({ ...filter, before:last.before, snapshot:first.snapshot, day:first.today });
    const second = await next(first), third = await next(second);
    assert.equal(third.before, null);
    assert.deepEqual([...first.entries,...second.entries,...third.entries].map(e => e.target_title),
        Array.from({length:105}, (_,i) => 'Sestup '+(104-i)));
    check(true, 'combined filters and stable pages despite time ties and a concurrent insert');
    const old = await page({ q:'100%_', category:'other' });
    assert.equal(old.entries[0].action,'legacy.test');
    assert.equal((await page({ q:'Správce' })).entries.length,1);
    assert.equal((await page({ q:"' OR 1=1 --" })).entries.length,0);
    for (const bad of [{ actor:'-1' },{ category:'invalid' },{ period:'custom', from:'2024-02-31', to:'2024-05-01' },{ before:'1a' }]) {
        assert.equal((await read(bad)).status,400);
    }
    check(true, 'literal search in old details and actor names, unknown actions, invalid parameters');
    for (const [period,count] of [['today',2],['yesterday',1],['week',3],['month',3]]) {
        const result = await page({ day:'2024-03-31',period,q:'Jaro' });
        assert.equal(result.entries.length,count);
    }
    const spring = await page({period:'custom', from:'2024-03-31', to:'2024-03-31'});
    assert.deepEqual(spring.entries.map(e => e.time),['23:59','00:00']);
    seed(['2024-10-26 21:59:59','2024-10-26 22:00:00','2024-10-27 00:30:00','2024-10-27 01:30:00','2024-10-27 22:59:59','2024-10-27 23:00:00'].map(t => change(t,'Podzim')));
    const autumn = await page({day:'2024-10-27', period:'today'});
    assert.deepEqual(autumn.entries.map(e => e.time),['23:59','02:30','02:30','00:00']);
    assert.notEqual(autumn.entries[1].exact,autumn.entries[2].exact);
    check(true,'Prague midnight and daylight saving, inclusive day range and presets');

    const op = db("INSERT INTO vz2_file_operations(request_key,action,target_type,target_id,target_title,actor_id,environment,created_at,updated_at) VALUES (REPEAT('b',32),'delete_recording','recording',999,'Sada',2,'beta',UTC_TIMESTAMP(),UTC_TIMESTAMP())").id;
    seed([
        ...Array.from({length:53}, (_,i) => [2,'Petr','2024-04-04 09:00:00','audio.removed','audio',i+1,'Stopa '+i,'',op]),
        [2,'Petr','2024-04-05 09:00:00','delete_recording.completed','recording',999,'Sada','',op]
    ]);
    const main = await page({}), head = main.entries.find(e => e.operation_id === op);
    assert.equal(head.group_size,54);
    const group = { operation:op, group_actor:2, snapshot:main.snapshot };
    const part = await page(group), rest = await page({ ...group, before:part.before });
    assert.equal(new Set([...part.entries,...rest.entries].map(e=>e.id)).size,54);
    assert.equal(rest.before,null);
    assert.equal((await page({ object:'audio' })).entries[0].group_size,53);
    assert.equal((await page({ ...group, q:'Stopa 5' })).entries.length,4);
    assert.equal((await page({ q:'Sada' })).entries[0].group_size,1);
    let cursor = main.before;
    while (cursor) {
        const batch = await page({ before:cursor, snapshot:main.snapshot });
        assert(!batch.entries.some(e => e.operation_id === op));
        cursor = batch.before;
    }
    check(true,'group spans dates and pages, filter before grouping, each original available once');

    const song = await good('admin',{action:'collection_create',kind:'song',title:'Modrá'});
    const rehearsal = await good('admin',{action:'collection_create',kind:'rehearsal',title:'Čtvrtek'});
    const recording = await upload('alice',rehearsal.id,'Závěr zkoušky');
    assert.equal(recording.status,201,recording.text);
    const recordingId = recording.json().id;
    const mark = await request(clients.admin,'php/ajax/vz2_timestamps.php',{
        recording_id:recordingId,action:'create',timestamps_revision:1,kind:'passage',time_ms:100,end_time_ms:600,body:'Sloka'
    });
    assert.equal(mark.status,201,mark.text);
    const map = await request(clients.admin,'php/ajax/vz2_content.php',{
        action:'document_save', kind:'song_map', collection_id:song.id, document_id:null, current_revision:0,
        body:JSON.stringify({schema_version:1,sections:[{id:'a'.repeat(32),name:'Sloka',bars:[
            {id:'b'.repeat(32),base:'ride',fill:0,crash:false,special:null,detail:''}
        ]}]})
    });
    assert.equal(map.status,200,map.text);
    const createList = title => request(clients.admin,'php/ajax/vz2_playlists.php',{action:'create',title});
    const playlist = await createList('Na koncert');
    assert.equal(playlist.status,200,playlist.text);
    const live = (await page({})).entries;
    const event = action => live.find(e=>e.action===action);
    assert(live.some(e => e.verb === 'vytvořil skladbu' && e.icon === 'plus'));
    assert(live.some(e => e.verb === 'vytvořil zkoušku' && e.icon === 'plus'));
    assert.equal(event('document.version_created').target.panel,'tablature');
    assert.equal(event('timestamp.created').target.segment_id,'t'+mark.json().entries[0].id);
    assert.equal(event('upload_recording.completed').target.recording_id,recordingId);
    assert.equal(event('upload_recording.completed').group_size,2);
    assert.equal(event('collection.created').target.kind,'rehearsal');
    assert.equal(event('playlist.create').target.playlist_id,playlist.json().playlist.id);
    assert.equal((await read({target:event('playlist.create').id},'alice')).status,403);
    const obsolete = (await createList('Dočasný')).json().playlist;
    const oldList = (await page({q:'Dočasný'})).entries[0];
    const removeList = () => request(clients.admin,'php/ajax/vz2_playlists.php',{action:'delete',id:obsolete.id,revision:obsolete.revision});
    assert.equal((await removeList()).status,200);
    assert.equal((await page({target:oldList.id})).target,null);
    assert((await page({q:'Dočasný'})).entries.every(e=>!e.target && e.target_title==='Dočasný'));
    check(true,'context links for current objects, admin-only recheck and retained title after deletion');
    if (process.env.VZ2_TEST_BROWSER === 'activity') {
        const doomed = (await createList('K odstranění')).json().playlist;
        const remove = () => request(clients.admin,'php/ajax/vz2_playlists.php',{action:'delete',id:doomed.id,revision:doomed.revision});
        await require('./vz2_activity.browser')({base, clients, check, remove, recordingId, song, rehearsal, mark:mark.json().entries[0]});
    }
    await require("./vz2_activity_phase2.integration")({page,read,db,good,upload,check,wav,clients,request,song,rehearsal});
};
