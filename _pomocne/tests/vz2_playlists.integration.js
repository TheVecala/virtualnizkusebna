'use strict';
const assert = require('node:assert/strict');
module.exports = async function (ctx) {
    const { clients, request, good, upload, wav, db, check, web } = ctx;
    const endpoint = 'php/ajax/vz2_playlists.php';
    const call = (who, fields, suffix = '', options) => request(clients[who], endpoint + suffix, fields, options);
    async function ok(who, fields, suffix = '') {
        const r = await call(who, fields, suffix); assert.equal(r.status,200,r.text); return r.json();
    }
    assert.equal((await call('anon')).status,401);
    assert.equal((await call('guest',{action:'create',title:'Host'})).status,403);
    assert.equal((await call('alice',{action:'create',title:'CSRF'},'',{noCsrf:true})).status,403);
    assert.equal((await ok('guest')).can_edit,false);
    const song = await good('admin',{action:'collection_create',kind:'song',title:'Písně kapely'});
    const rehearsal = await good('admin',{action:'collection_create',kind:'rehearsal',title:'Páteční zkouška'});
    async function recording(collection,title,kind='single') {
        const r = await upload('alice',collection.id,title,kind,[title+'.wav'],[wav(4)]);
        assert.equal(r.status,201,r.text); return r.json().id;
    }
    const first = await recording(song,'První nahrávka'), second = await recording(rehearsal,'Druhá nahrávka');
    const mix = await recording(song,'Více stop','multitrack');
    const sources = (await ok('alice',null,'?view=sources')).recordings;
    assert.deepEqual(sources.map(r=>r.recording_id).sort((a,b)=>a-b),[first,second]);
    assert.equal((await call('alice',{action:'create',title:'Mix',items:[{recording_id:mix}]})).status,422);
    assert.equal((await call('alice',{action:'create',title:'Chybí',items:[{recording_id:4294967295}]})).status,422);
    check(true,'playlists: authentication, CSRF, host permissions and server-side single-only validation');
    let p = (await ok('alice',{action:'create',title:'Cesta na zkoušku',description:'Společný poslech',items:[{recording_id:first},{recording_id:second}]})).playlist;
    assert.equal(p.revision,1); assert.equal(p.author,'Alice');
    assert.equal((await ok('guest',null,'?id='+p.id)).playlist.items.length,2);
    const original = p;
    p = (await ok('bob',{action:'save',id:p.id,revision:p.revision,title:p.title,description:p.description,items:p.items.slice().reverse().map(i=>({id:i.id}))})).playlist;
    assert.equal(p.revision,2); assert.equal(p.editor,'Bob');
    assert.deepEqual(p.items.map(i=>i.id),original.items.map(i=>i.id).reverse());
    assert.equal((await call('alice',{action:'save',id:p.id,revision:1,title:'Stará změna',items:[]})).status,409);
    assert.equal((await ok('alice',null,'?id='+p.id)).playlist.title,p.title);
    assert.equal((await call('alice',{action:'save',id:p.id,revision:2,title:p.title,items:[{id:p.items[0].id},{id:p.items[0].id}]})).status,409);
    const other = (await ok('bob',{action:'create',title:'Jiný playlist',items:[]})).playlist;
    assert.equal((await call('bob',{action:'save',id:other.id,revision:1,title:other.title,items:[{id:p.items[0].id}]})).status,409);
    check(true,'playlists: shared persistence, stable item IDs, atomic revision conflicts and foreign-item rejection');
    // Real login redirect and form preserve the intended playlist, including after a failed password.
    const visitor = {};
    let response = await request(visitor,'playlisty.php?playlist_id='+p.id);
    assert.equal(response.status,302); const login = response.headers.get('location');
    assert.match(login,/continue=playlisty/); assert.match(login,/playlist_id=/);
    response = await request(visitor,login); assert.match(response.text,/continue=playlisty/);
    response = await request(visitor,login,{submit_single:'1',username:'alice',heslo:'wrong'},{form:true});
    assert.match(response.text,/continue=playlisty/);
    response = await request(visitor,login,{submit_single:'1',username:'alice',heslo:'alice-test'},{form:true});
    assert.equal(response.status,302); assert.equal(response.headers.get('location'),'playlisty.php?playlist_id='+p.id);
    assert.equal((await request(visitor,response.headers.get('location'))).status,200);
    const file = p.items[0].file;
    assert.equal((await request(clients.anon,file.url)).status,401);
    check(true,'playlists: shared link survives login and failed login; audio remains protected');
    if (process.env.VZ2_TEST_BROWSER === 'playlists') await require('./vz2_playlists.browser')({ ...ctx, playlist:p, first, second });
    const source = db('SELECT revision,title FROM vz2_recordings WHERE id=?',[second])[0];
    await good('alice',{action:'delete_recording',id:second,revision:source.revision,confirm:source.title,request_key:require('node:crypto').randomBytes(16).toString('hex')});
    p = (await ok('alice',null,'?id='+p.id)).playlist;
    const unavailable = p.items.find(i=>i.recording_id===null);
    assert(unavailable); assert.equal(unavailable.available,false); assert.equal(unavailable.title,'Druhá nahrávka');
    p = (await ok('alice',{action:'save',id:p.id,revision:p.revision,title:p.title,items:p.items.map(i=>({id:i.id}))})).playlist;
    assert(p.items.some(i=>i.recording_id===null));
    assert.equal((await call('guest',{action:'delete',id:p.id,revision:p.revision})).status,403);
    await ok('alice',{action:'delete',id:p.id,revision:p.revision});
    assert.equal((await call('alice',null,'?id='+p.id)).status,404);
    assert.equal(db('SELECT id FROM vz2_recordings WHERE id=?',[first]).length,1);
    assert.equal(db('SELECT id FROM vz2_playlist_items WHERE playlist_id=?',[p.id]).length,0);
    check(true,'playlists: source deletion retains an unavailable item; deleting playlist preserves audio');
    const fs = require('node:fs'), path = require('node:path');
    const configPath = path.join(web,'config.php'), before = fs.readFileSync(configPath,'utf8');
    try {
        fs.writeFileSync(configPath,before.replace("define('VZ2_WRITES_ENABLED',true)","define('VZ2_WRITES_ENABLED',false)"));
        assert.equal((await ok('alice')).can_edit,false);
        assert.equal((await call('admin',{action:'create',title:'Read only'})).status,403);
    } finally { fs.writeFileSync(configPath,before); }
    check(true,'playlists: read-only deployment rejects mutations even for administrator');
    await require('./vz2_playlist_plays.integration')(ctx);
};
