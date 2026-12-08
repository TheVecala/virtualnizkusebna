'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
module.exports = async function (ctx) {
    const { clients, request, good, upload, wav, db, check } = ctx;
    async function api(endpoint, fields) {
        const r = await request(clients.alice, endpoint, fields);
        assert(r.status >= 200 && r.status < 300, r.text); return r.json();
    }
    const ep = 'php/ajax/vz2_playlists.php', ts = 'php/ajax/vz2_timestamps.php', history = 'php/ajax/vz2_history.php';
    const song = await good('admin',{action:'collection_create',kind:'song',title:'Píseň s úsekem'});
    const rehearsal = await good('admin',{action:'collection_create',kind:'rehearsal',title:'Zkouška s úseky'});
    async function add(collection, title, seconds, kind='single') {
        const r = await upload('alice', collection.id, title, kind, [title+'.wav'], [wav(seconds)]);
        assert.equal(r.status,201,r.text); return r.json().id;
    }
    const source = await add(rehearsal,'Zdroj zkoušky',12), clip = await add(song,'Výstřižek písně',3);
    async function interval(recording, start, end, label) {
        const list = await api(ts+'?recording_id='+recording);
        await api(ts,{action:'save_interval',recording_id:recording,timestamps_revision:list.timestamps_revision,
            kind:'song_start',time_ms:start,end_time_ms:end,body:label,song_collection_id:song.id});
        return db('SELECT p.* FROM vz2_rehearsal_plays p JOIN vz2_timestamps t ON t.id=p.start_timestamp_id WHERE p.source_recording_id=? AND t.time_ms=?',[recording,start])[0];
    }
    let play = await interval(source,2000,6000,'První pokus');
    const secondPlay = await interval(source,7000,9000,'Druhý pokus');
    const mix = await add(rehearsal,'Multitrack',12,'multitrack');
    const mixPlay = await interval(mix,1000,5000,'Mix');
    const denied = await request(clients.alice,ep,{action:'create',title:'Zakázaný mix',items:[{play_id:mixPlay.id}]});
    assert.equal(denied.status,422);
    let playlist = (await api(ep,{action:'create',title:'Úseky a výstřižky',items:[{play_id:play.id},{recording_id:clip}]})).playlist;
    const itemId=playlist.items[0].id;
    const read = async () => (await api(ep+'?id='+playlist.id)).playlist;
    let item=playlist.items[0];
    assert.equal(item.play_id,Number(play.id)); assert.equal(item.playback_kind,'segment');
    assert.deepEqual([item.start_ms,item.end_ms,item.duration_ms],[2000,6000,4000]);
    assert.equal(item.file.duration_ms,12000); assert.match(item.file_name,/Zdroj zkoušky/);
    // Boundary changes and replacement durations resolve live without rewriting the playlist.
    db('UPDATE vz2_audio_files SET duration_ms=5000 WHERE recording_id=?',[source]);
    assert.equal((await read()).items[0].duration_ms,3000);
    db('UPDATE vz2_audio_files SET duration_ms=1000 WHERE recording_id=?',[source]);
    assert.equal((await read()).items[0].status,'unavailable');
    db('UPDATE vz2_audio_files SET duration_ms=12000 WHERE recording_id=?',[source]);
    check(true,'playlist plays: stable matrix reference, interval boundaries, duration clipping and multitrack rejection');
    if(process.env.VZ2_TEST_BROWSER==='playlists') await require('./vz2_playlist_plays.browser')({...ctx,playlist,phase:'segment'});
    async function attach(clipId) {
        play = db('SELECT * FROM vz2_rehearsal_plays WHERE id=?',[play.id])[0];
        await api(history,{action:'update',id:play.id,revision:play.revision,song_collection_id:song.id,rehearsal_collection_id:rehearsal.id,clip_recording_id:clipId});
    }
    await attach(clip);
    item=(await read()).items[0];
    assert.equal(item.id,itemId); assert.equal(item.playback_kind,'clip');
    assert.deepEqual([item.recording_id,item.start_ms,item.end_ms,item.duration_ms],[clip,0,null,3000]);
    const resolved = (await api(ep+'?view=source&type=play&id='+play.id)).recording;
    assert.equal(resolved.recording_id,clip);
    db("UPDATE vz2_audio_files SET state='pending' WHERE recording_id=?",[clip]);
    assert.equal((await read()).items[0].playback_kind,'segment');
    db("UPDATE vz2_audio_files SET state='available' WHERE recording_id=?",[clip]);
    check(true,'playlist plays: attaching a clip changes playback variant, and an unavailable clip falls back to the source interval');
    async function removeAudio(id) {
        const r=db('SELECT * FROM vz2_recordings WHERE id=?',[id])[0];
        await good('alice',{action:'remove_audio',id,revision:r.revision,confirm:r.title,request_key:crypto.randomBytes(16).toString('hex')});
    }
    await removeAudio(source);
    item=(await read()).items[0];assert.equal(item.id,itemId);assert(item.available);assert.equal(item.recording_id,clip);
    // Removing the interval retains the same matrix play when it has a clip.
    const r=db('SELECT timestamps_revision FROM vz2_recordings WHERE id=?',[source])[0];
    const t=db('SELECT revision FROM vz2_timestamps WHERE id=?',[play.start_timestamp_id])[0];
    await api(ts,{action:'delete_interval',recording_id:source,id:play.start_timestamp_id,revision:t.revision,timestamps_revision:r.timestamps_revision,remove_history_links:true});
    item=(await read()).items[0];assert.equal(item.id,itemId);assert.equal(item.play_id,Number(play.id));assert(item.available);
    const r2=db('SELECT timestamps_revision FROM vz2_recordings WHERE id=?',[source])[0];
    const t2=db('SELECT revision FROM vz2_timestamps WHERE id=?',[secondPlay.start_timestamp_id])[0];
    await api(ts,{action:'delete_interval',recording_id:source,id:secondPlay.start_timestamp_id,revision:t2.revision,timestamps_revision:r2.timestamps_revision,remove_history_links:true});
    const deletedSource=db('SELECT revision,title FROM vz2_recordings WHERE id=?',[source])[0];
    await good('alice',{action:'delete_recording',id:source,revision:deletedSource.revision,confirm:deletedSource.title,request_key:crypto.randomBytes(16).toString('hex')});
    item=(await read()).items[0];assert(item.available);assert.equal(item.play_id,Number(play.id));assert.equal(item.id,itemId);
    db("UPDATE vz2_collections SET lifecycle='archived' WHERE id=?",[song.id]);
    assert((await read()).items[0].available);
    db("UPDATE vz2_collections SET lifecycle='active' WHERE id=?",[song.id]);
    if(process.env.VZ2_TEST_BROWSER==='playlists') await require('./vz2_playlist_plays.browser')({...ctx,playlist,phase:'clip'});
    check(true,'playlist plays: removing rehearsal audio and then its interval preserves the clip, play ID and playlist item');
    await removeAudio(clip);
    playlist=await read();assert.equal(playlist.items.length,process.env.VZ2_TEST_BROWSER === 'playlists' ? 3 : 2);
    assert(playlist.items.every(i=>i.status==='deleted' && !i.available));
    if(process.env.VZ2_TEST_BROWSER==='playlists') await require('./vz2_playlist_plays.browser')({...ctx,playlist,phase:'deleted'});
    // A vanished matrix row must never silently become a full recording.
    db('DELETE FROM vz2_rehearsal_plays WHERE id=?',[play.id]);
    item=(await read()).items[0];assert.equal(item.play_id,null);assert.equal(item.item_kind,'play');assert.equal(item.status,'deleted');
    playlist=(await api(ep,{action:'save',id:playlist.id,revision:playlist.revision,title:playlist.title,items:playlist.items.map(i=>({id:i.id}))})).playlist;
    assert.equal(playlist.items[0].id,itemId);assert.equal(playlist.items[0].status,'deleted');
    check(true,'playlist plays: deleted sources remain in order, and deleted matrix rows retain a tombstone without identity confusion');
};
