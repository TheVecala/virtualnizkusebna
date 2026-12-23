'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const schema = require('../../js/vz2-share-contract.json');
const root = path.resolve(__dirname,'../..');
const source = fs.readFileSync(path.join(root,'js/vz2-share.js'),'utf8');
const dataset = require('node:crypto').createHash('sha256').update('test-dataset').digest('hex');
const hash = 'a'.repeat(64);

function load(config) {
    const global = {document:{getElementById:()=>({textContent:JSON.stringify({schema,dataset,...config})}),
        addEventListener() {}}, location:new URL('https://localhost/beta/index.php'),
        URL,URLSearchParams,addEventListener() {},AbortController};
    global.window = global;
    vm.runInNewContext(source,global);
    return global.Vz2Share;
}
const share = load();
const medium = {recording_id:2,file_id:5,sha256:hash,source:'recording',view:'looper'};
const links = [
    {target:'song',kind:'song',collection_id:3},
    {target:'rehearsal',kind:'rehearsal',collection_id:4},
    {target:'recording',...medium},
    {target:'play',...medium,source:'original',play_id:1,page:'nahravky.php',view:'audio'},
    {target:'time',...medium,listen:'1',time_ms:0},
    {target:'range',...medium,start_ms:1,end_ms:100},
    {target:'loop',...medium,start_ms:10,end_ms:20},
    {target:'timestamp',...medium,timestamp_id:4},
    {target:'playlist',page:'playlisty.php',playlist_id:12},
    {target:'playlist_item',workspace:'playlists',playlist_id:12,playlist_item_id:7,item_time_ms:0,...medium,view:undefined},
    {target:'cell',page:'matice.php',song_id:1,rehearsal_id:2,play_id:3},
    {target:'segments',page:'useky.php',recording_id:2,segment_id:'t12',time_ms:0,file_id:5,sha256:hash},
    {target:'timestamp',...medium,listen:'1',timestamp_id:5},
    {target:'time',...medium,listen:'1',time_ms:1234,play_id:3,source:'clip'},
    {target:'time',...medium,listen:'1',time_ms:5678,play_id:4,source:'original'},
    {target:'playlist',page:'playlisty.php',playlist_id:12,listen:'1'},
    {target:'playlist_item',workspace:'playlists',playlist_id:12,playlist_item_id:7,listen:'1'},
    {target:'mixer',view:'mixer',recording_id:7,manifest_sha256:hash,time_ms:0}
];
for (const [page,rules] of Object.entries(schema)) {
    for (const [target,rule] of Object.entries(rules)) {
        const fields = Object.fromEntries(rule.split(' ').map(field=>[field.replace(/^\?/,''),!field.startsWith('?')]));
        const candidate = {...links.find(link=>link.target===target),page};
        for (const key of Object.keys(candidate)) {
            if (key !== 'page' && key !== 'target' && !(key in fields)) delete candidate[key];
        }
        if (fields.workspace) candidate.workspace = {cell:'history',segments:'segments'}[target] || 'playlists';
        if (page === 'nahravky.php') {
            candidate.view = 'audio';
            delete candidate.listen;
        }
        links.push(candidate);
    }
}
const queries = links.map(link=>{
    const encoded = new URL(share.encode(link));
    assert.equal(encoded.pathname,'/beta/'+(link.page || 'index.php'));
    const parsed = share.parse(encoded.href);
    assert.equal(parsed.target,link.target);
    for (const [k,v] of Object.entries(link)) if(v!==undefined) assert.equal(parsed[k],v);
    return [parsed.page,encoded.search.slice(1),true];
});
const valid = new URL(share.encode(links[4]));
const invalidQueries = [
    valid.search.slice(1)+'&time_ms=12',
    valid.search.slice(1)+'&time_ms%5B%5D=0',
    valid.search.slice(1)+'&other=1',
    'share_v=1&target=playlist&playlist_id=12&workspace=playlists&listen=0',
    valid.search.slice(1).replace('share_v=1','share_v=2'),
    valid.search.slice(1).replace('time_ms=0','time_ms=-1'),
    valid.search.slice(1).replace('time_ms=0','time_ms=9007199254740992'),
    valid.search.slice(1).replace('file_id=5','file_id=4294967296'),
    valid.search.slice(1).replace('view=looper','view=audio'),
    valid.search.slice(1).replace(dataset,'b'.repeat(64)),
    valid.search.slice(1).replace('recording_id=2','recording_id=%ZZ'),
    'share_v=1&target=cell&song_id=1&rehearsal_id=2',
    new URL(share.encode(links[5])).search.slice(1).replace('start_ms=1','start_ms=100'),
    'share_v=1&target=playlist_item&playlist_id=1&playlist_item_id=2&workspace=playlists&item_time_ms=0'
];
for(const query of invalidQueries) {
    assert.throws(()=>share.parse('https://localhost/beta/index.php?'+query));
    queries.push(['index.php',query,false]);
}
assert.throws(()=>share.parse('https://elsewhere.test/beta/index.php'+valid.search));
assert.throws(()=>share.parse('https://localhost/other/index.php'+valid.search));
assert.equal(share.parse(valid.href+'&time_ms=0').time_ms,0);
assert.equal(share.parse('https://localhost/beta/index.php?recording_id=2&time_ms=0'),null);
assert.equal(new URL(load({base:'https://remote.test/install'}).encode(links[4])).pathname,'/install/index.php');
assert.equal(new URL(load({base:'https://remote.test/install'}).encode(links[4],true)).pathname,'/beta/index.php');

if (process.env.PHP_BIN) {
    const php = `define('VZ2_DATASET_KEY','test-dataset');
require 'php/inc/vz2_share.php';
foreach(json_decode(stream_get_contents(STDIN),true) as [$page,$query,$valid])
 if((vz2_share_query($page,$query)!==null)!==$valid)throw new RuntimeException($page.'?'.$query);
if(vz2_share_query('useky.php','continue=//example.test&recording_id=1',true)!==null)exit(1);
if(vz2_share_query('index.php','workspace=segments&keep_collection=1&edit_timestamps=1&segment_id=t24&time_ms=0')['time_ms']!=='0')exit(1);
`;
    execFileSync(process.env.PHP_BIN,['-r',php],{cwd:root,input:JSON.stringify(queries)});
}
const playback = {document:{addEventListener() {}}};
playback.window = playback;
vm.runInNewContext(fs.readFileSync(path.join(root,'js/vz2-play-source.js'),'utf8'),playback);
const {convert,version} = playback.Vz2PlaySource;
const original = {id:'play:1',sourceKey:'original',file:{id:5,sha256:hash,byte_size:60000},
    source:{recording_id:2,duration_ms:300000,start_ms:120000,end_ms:155000}};
const clip = {id:original.id,sourceKey:'clip',file:{id:6,sha256:'b'.repeat(64),byte_size:15000},
    source:{recording_id:3,duration_ms:35000}};
const map = {original:version(original),clip:version(clip),original_ms:120000,clip_ms:0};
assert.equal(convert(clip,original,7250,map).position_ms,127250);
assert.equal(convert(original,clip,120000,map).position_ms,0);
assert.equal(convert(original,clip,155000,map).position_ms,35000);
assert.equal(convert(original,clip,127250).exact,false);
assert.equal(convert(original,{...clip,file:{...clip.file,sha256:'c'.repeat(64)}},127250,map).exact,false);
console.log('PASS T11a–b codec, validation parity, historical query, explicit zero, subdirectory and configured destination');
