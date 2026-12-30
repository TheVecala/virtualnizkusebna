'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {Draft, collectDetails, validate, parse, positions, hasHits} = require('../../js/vz2-song-map-model');
const {instruments, strokes} = require('../../js/vz2-bar-detail');
const {id,text,legacy,v1,v2,mixed,broken,unknown} = require('./vz2_tv21.fixture');

const accepted = [legacy,v1,v2,mixed].map(value=>JSON.stringify(value));
const rejected = [JSON.stringify(broken),JSON.stringify(unknown),'{','null','[]',
    '{"schema_version":1,"schema_version":2,"sections":[]}', '{"schema_version":2,"sections":{}}'];
rejected.push(JSON.stringify(v2).replace('"schema_version":3','"schema_version":3.0'),
    JSON.stringify(v2).replace('"version":2','"version":2e0'),
    JSON.stringify(v2).replace('"numerator":4','"numerator":4.0000000000000001'));
accepted.push(JSON.stringify(v1).replace('Tip:', '3.0: 2e0, 4.0000000000000001'));
const invalid = mutate => {
    const map = structuredClone(mixed);
    mutate(map,map.details[0],map.details[0].rows[0],map.sections[0].bars[1]);
    rejected.push(JSON.stringify(map));
};
invalid(m=>delete m.details);
invalid(m=>m.schema_version=2);
invalid(m=>m.details.push(m.details[0]));
invalid(m=>m.sections[1].id=m.sections[0].bars[0].id);
invalid((m,s)=>s.id='invalid');
invalid((m,s)=>s.version=3);
invalid((m,s)=>s.notes=[]);
invalid((m,s)=>s.grid.subdivision='dotted');
invalid((m,s)=>s.meter.groups=[3,1]);
invalid((m,s)=>s.meter.denominator='4');
invalid((m,s)=>s.meter.numerator=0);
invalid((m,s)=>s.rows.push(s.rows[0]));
invalid((m,s,r)=>r.id='');
invalid((m,s,r)=>r.instrument='XY');
invalid((m,s,r)=>r.label='a\nb');
invalid((m,s,r)=>r.cells.pop());
invalid((m,s,r)=>r.cells.push(null));
for (const value of ['(o)','-','x',false,0,{},['ghost']]) invalid((m,s,r)=>r.cells[0]=value);
invalid((m,s,r,b)=>b.detail=null);
invalid((m,s,r,b)=>b.detail={ref:s.id, text:'x'});
invalid((m,s,r,b)=>b.meter.groups=[]);
invalid((m,s,r,b)=>b.marks=[{unit:5,state:'fill',crash:false}]);
invalid((m,s,r,b)=>b.detail='ě'.repeat(32769));
invalid((m,s)=>s.rows=Array.from({length:200},(_,i)=>({...s.rows[0],id:id(i),label:'🥁'.repeat(100)})));
accepted.push(JSON.stringify(v1).replace('Tip:', 'Tip\\u003a'));
const exact = structuredClone(v1);
exact.sections[0].bars[0].detail='ě'.repeat(32768);
accepted.push(JSON.stringify(exact));
// Reach the V2 and document limits with real data, without padding the JSON envelope.
const full = structuredClone(v2);
const fullScore = full.details[0];
fullScore.rows = Array.from({length:210},(_,i)=>({...fullScore.rows[0],id:id(i),label:''}));
let remaining = 65536 - Buffer.byteLength(JSON.stringify(fullScore));
assert(remaining > 0);
for (const row of fullScore.rows) {
    row.label = 'a'.repeat(Math.min(remaining,200));
    remaining -= row.label.length;
}
assert.equal(remaining,0);
accepted.push(JSON.stringify(full));
fullScore.rows.at(-1).label += 'x';
rejected.push(JSON.stringify(full));
const many = structuredClone(v1);
many.sections[0].bars = Array.from({length:16},(_,i)=>({...many.sections[0].bars[0],id:id(i+2),detail:'x'.repeat(65536)}));
const overflow = Buffer.byteLength(JSON.stringify(many))-1048576;
many.sections[0].bars[0].detail = many.sections[0].bars[0].detail.slice(overflow);
assert.equal(Buffer.byteLength(JSON.stringify(many)),1048576);
accepted.push(JSON.stringify(many));
many.sections[0].bars[0].detail += 'x';
rejected.push(JSON.stringify(many));
const small = JSON.stringify(v2);
accepted.push(small+' '.repeat(1048576-Buffer.byteLength(small)));
rejected.push(small+' '.repeat(1048577-Buffer.byteLength(small)));
const meters = [[4,4],[3,4],[5,4],[3,8],[6,8],[7,8],[9,8],[12,8]];
for (const [numerator,denominator] of meters) {
    for (const [subdivision,units] of Object.entries({eighth:8/denominator,triplet:3,sixteenth:16/denominator,sextuplet:6,thirtySecond:32/denominator})) {
        const map = structuredClone(v2), detail = map.details[0];
        detail.meter = {numerator,denominator,groups:[numerator]};
        detail.grid.subdivision = subdivision;
        const length = numerator*units;
        assert.equal(positions(detail.meter,detail.grid),length);
        detail.rows = Object.keys(instruments).map((instrument,i)=>({instrument,id:id(i),label:'',cells:Array(length).fill(null)}));
        assert(!hasHits(detail));
        accepted.push(JSON.stringify(map));
    }
}
assert.deepEqual(strokes.map(s=>s.kind),['cymbal','cymbalAccent','drum','drumAccent','ghost','flam',null,'dot']);
for (const body of accepted) assert.deepEqual(parse(body),JSON.parse(body));
for (const body of rejected) assert.throws(()=>parse(body), undefined,body.slice(0,100));
const results = JSON.parse(execFileSync(process.env.PHP_BIN || 'php',['-r',
    'require "php/inc/vz2_song_map.php"; foreach(json_decode(stream_get_contents(STDIN)) as $body){'
    + 'try{$result[]=vz2_song_map_body($body);}catch(Vz2Error $e){$result[]=false;}} echo json_encode($result);'
],{cwd:path.resolve(__dirname,'../..'),input:JSON.stringify([...accepted,...rejected]),maxBuffer:8000000}));
for (const [i,body] of accepted.entries()) assert.equal(results[i],validate(JSON.parse(body)),'PHP round trip '+i);
for (const [i,body] of rejected.entries()) assert.equal(results[accepted.length+i],false,'PHP must reject '+body.slice(0,100));
console.log('PASS PHP/JS: '+accepted.length+' valid, '+rejected.length+' rejected, UTF-8 limits and exact positions');
const draft = new Draft(mixed);
assert.throws(()=>draft.reset(unknown));
assert.deepEqual(draft.map,mixed);
draft.rename(id(1),'Jiný název');
assert.deepEqual(draft.map.details,mixed.details);
draft.setDetail(id(3),'');
draft.copyDetail(id(2),[id(3)]);
assert.deepEqual(draft.find(id(3)).bar.detail,{ref:id(10)});
draft.setDetail(id(2),'Upraveno');
assert.equal(draft.find(id(2)).bar.detail,'Upraveno');
draft.undo();
assert.equal(draft.find(id(2)).bar.detail,text);
draft.undo();
assert(!draft.dirty);
const entries = collectDetails(draft.sections,draft.map.details);
assert.equal(entries.size,3);
assert.deepEqual(entries.get(draft.map.details[0]).map(b=>b.id),[id(3),id(5)]);
assert.equal(entries.get(draft.map.details[1]).length,1);
for (const run of [()=>draft.copyBar(id(3),id(1),0),()=>draft.duplicate(id(1)),
    ()=>draft.placeBars([draft.find(id(3)).bar],id(4),id(5),'before'),
    ()=>draft.placeSection(draft.sections[0],draft.sections[1],'after'),
    ()=>draft.moveSection(id(1),1),()=>draft.splitSection(id(3)),()=>draft.mergeSections(draft.sections[0],1),
    ()=>draft.removeRange([draft.find(id(3)).bar])]) {
    run();
    assert(draft.dirty);
    assert.deepEqual(parse(validate(draft.map)).details,mixed.details);
    draft.undo();
    assert.deepEqual(draft.map,mixed);
}
console.log('PASS mixed map: reference identity, V1 edit, copy/move, sections, atomic reset and undo');
