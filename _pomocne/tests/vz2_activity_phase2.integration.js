'use strict';
const assert = require('node:assert/strict');

module.exports = async ({page,read,db,good,upload,check,wav,clients,request,song,rehearsal}) => {
    for (const mode of ['timeline','table','summary','charts']) {
        for (const who of ['guest','alice','anon']) {
            assert.equal((await read({mode,options:1},who)).status,who==='anon'?401:403);
        }
    }
    for (const invalid of [{mode:'bad'},{environment:'both'},{song:-1},{rehearsal:'x'},{batch:'fake'},{mode:'table',offset:-1}])
        assert.equal((await read(invalid)).status,400);
    const map = (await page({song:song.id,object:'document'})).entries[0];
    assert.equal(map.properties.Dokument,'Mapa skladby');
    assert.equal(map.properties.Revize,1);
    assert(!JSON.stringify(map).includes('Sloka'));
    const recording = (await page({rehearsal:rehearsal.id,object:'timestamp'})).entries[0];
    assert.equal(recording.properties.Nahrávka,'Závěr zkoušky (#'+recording.target.recording_id+')');
    assert(!JSON.stringify(recording).includes('Sloka'));
    check(true,'admin checks for every view and safe document/marker snapshots');

    const start = () => good('alice',{action:'prepare_batch',operation:'upload_recording',count:2});
    const [a,b]=await Promise.all([start(),good('bob',{action:'prepare_batch',operation:'upload_recording',count:2})]);
    assert.notEqual(a.batch_id,b.batch_id);
    const send=(who,key,bodies=[wav()])=>upload(who,rehearsal.id,'DZ2 společný název','single',['same.wav'],bodies,key);
    const [one,two] = await Promise.all([send('alice',a.request_keys[0]),send('bob',b.request_keys[0])]);
    assert.equal(one.status,201,one.text);
    assert.equal(two.status,201,two.text);
    assert((await send('alice',a.request_keys[1],[Buffer.from('bad')])).status>=400);
    const query={q:'DZ2 společný',rehearsal:rehearsal.id,environment:'beta'};
    const counts=async()=> (await page({...query,mode:'summary'})).summary;
    const partial=await counts();
    assert.deepEqual([partial.events,partial.operations,partial.batches,partial.files],[4,2,2,2]);
    assert.equal((await send('alice',a.request_keys[0])).status,201);
    assert.equal((await send('alice',a.request_keys[1])).status,201);
    const done=await counts();
    assert.deepEqual([done.events,done.operations,done.batches,done.files],[6,3,2,3]);
    const grouped=await page({...query,mode:'table',sort:'actor'});
    assert.deepEqual(grouped.entries.map(e=>e.group_size).sort(),[2,4]);
    const children=await page({...query,batch:a.batch_id,group_actor:2,group_env:'beta'});
    assert.equal(children.entries.length,4);
    assert(!children.entries.some(e=>JSON.stringify(e).includes(a.request_keys[0])));
    assert.equal((await page({batch:a.batch_id,group_actor:3,group_env:'beta'})).entries.length,0);
    const multi=await upload('alice',song.id,'DZ2 stopy','multitrack',['a.wav','b.wav'],[wav(),wav()]);
    assert.equal(multi.status,201,multi.text);
    const mix=(await page({mode:'summary',q:'DZ2 stopy'})).summary;
    assert.deepEqual([mix.events,mix.operations,mix.batches,mix.files],[2,1,1,2]);
    check(true,'separate simultaneous queues, failed item, replay, continuation and automatic multitrack batch');

    const id=one.json().id;
    const revision=()=>db('SELECT revision FROM vz2_recordings WHERE id=?',[id])[0].revision;
    await good('alice',{action:'recording_update',id,revision:revision(),title:'DZ2 společný název',summary:'nikdy-neukládat-tělo'});
    await good('alice',{action:'recording_move',id,revision:revision(),collection_id:song.id});
    const update=(await page(query)).entries.find(e=>e.action==='recording.updated');
    assert.equal(update.properties['Změněná pole'],'popisek');
    assert.equal(update.target.collection_id,song.id);
    assert(!JSON.stringify(update).includes('nikdy-neukládat-tělo'));
    const move=(await page({song:song.id,q:'DZ2 společný'})).entries[0];
    assert.match(move.properties.Odkud,/Čtvrtek/);
    await good('admin',{action:'collection_rename',id:song.id,revision:1,title:'DZ2 změněná'});
    assert.equal((await page({song:song.id,object:'document'})).entries[0].collection_title_snapshot,'Modrá');
    await good('admin',{action:'delete_recording',id,revision:revision(),confirm:'DZ2 společný název',request_key:'d'.repeat(32)});
    assert.equal((await page({target:update.id})).target,null);
    assert.equal((await page(query)).entries.find(e=>e.id===update.id).collection_title_snapshot,'Čtvrtek');
    check(true,'actual diff, current target after move, historical names after rename and removal');

    const ids=db('SELECT id FROM vz2_recordings WHERE collection_id=? ORDER BY id',[rehearsal.id]).map(r=>r.id);
    assert(ids.length>1);
    for(const [order,label] of [[[...ids].reverse(),'pořadí'],[[...ids].reverse(),'Bez změny sledovaných polí'],[ids,'pořadí']]){
        const rev=db('SELECT recordings_revision FROM vz2_collections WHERE id=?',[rehearsal.id])[0].recordings_revision;
        await good('admin',{action:'reorder',scope:'recordings',collection_id:rehearsal.id,revision:rev,ids:order});
        const latest=(await page({rehearsal:rehearsal.id,object:'recordings'})).entries[0];
        assert.equal(latest.properties['Změněná pole'],label);
    }
    check(true,'reordering compares actual positions even when returning to ascending IDs');

    const seed="INSERT INTO vz2_activity_log (actor_id,actor_name,occurred_at,environment,action,target_type,target_id,target_title,detail,metadata_json) ";
    for (const raw of ['{','{"v":99,"token":"hidden"}','{"v":1,"changed":[{}],"password":"hidden"}']) {
        db(seed+"VALUES(1,'Test','2025-10-26 01:10:00','alpha','recording.updated','recording',999,'DZ2 fallback','původní text',?)",[raw]);
    }
    const fallback=await page({q:'DZ2 fallback',environment:'alpha'});
    assert.equal(fallback.entries.length,3);
    assert(fallback.entries.every(e=>e.detail==='původní text' && !Object.keys(e.properties).length));
    assert(!JSON.stringify(fallback).includes('hidden'));
    const fall=await page({mode:'charts',period:'custom',from:'2025-10-26',to:'2025-10-26',environment:'alpha'});
    assert.equal(fall.summary.values[0].count,3);
    check(true,'malformed and unknown extensions retain text, Prague autumn day and Alpha filter');

    db(seed+"SELECT 1,'Větší vzorek',DATE_ADD('2022-01-01',INTERVAL seq HOUR),IF(seq%2,'alpha','beta'),'recording.updated','recording',seq,CONCAT('DZ2 vzorek ',seq),'',NULL FROM seq_1_to_12000");
    for (const mode of ['timeline','table','summary','charts']){
        const start=Date.now();
        const data=await page({q:'DZ2 vzorek',mode,sort:'title'});
        if(data.summary)assert.equal(data.summary.events,12000);
        else assert.equal(data.entries.length,50);
        console.log('DZ2 12000',mode,Date.now()-start,'ms',Buffer.byteLength(JSON.stringify(data)),'B');
    }
    const plan=db("EXPLAIN SELECT id FROM vz2_activity_log WHERE occurred_at>='2022-03-01' AND occurred_at<'2022-03-02'");
    console.log('DZ2 EXPLAIN',plan[0].key,plan[0].type,plan[0].rows);
    check(true,'12000 synthetic rows, bounded pages, complete aggregates');
};
