'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const M = require('../../js/vz2-song-map-model');
const Score = require('../../js/vz2-beat-score');
const { mixed, legacy, v1, text } = require('./vz2_tv21.fixture');
const meter = M.customMeter;
const yes = () => true;
const doc = draft => M.parse(M.serialize(draft.map));
const accepted = [], invalid = [];
for (const source of [legacy,v1,mixed]) {
    const d = new M.Draft(source);
    if (source === mixed) {
        assert.throws(() => d.upgrade(meter('4/4')), /rozdílnému/);
        assert.deepEqual(d.map,mixed);
    }
    d.upgrade(meter('4/4'), () => 'detail');
    const data = doc(d);
    assert.equal(data.sections[0].bars[0].parts[0].detail,text);
    assert.equal(data.sections[0].bars[0].parts[0].overview.unresolved_fill,source === legacy ? 1 : null);
    assert.deepEqual(doc(new M.Draft(data)),data);
    accepted.push(data);
}
const d = new M.Draft(accepted.at(-1)), first = d.sections[0].bars[1].id;
const ref = d.find(first).bar.detail.ref;
assert.deepEqual(d.map.details.map(s => s.rows),mixed.details.map(s => s.rows));
assert.equal(d.usage(ref),2);
const marks = [{ unit:2,state:'fill',crash:true }];
d.find(first).bar.marks = marks;
const snapshot = doc(d);
const odd = meter('7/8','3+2+2');
assert.equal(d.changeMeter([first],odd,() => null,yes),false);
assert.equal(d.changeMeter([first],odd,() => 'all',() => false),false);
assert.deepEqual(doc(d),snapshot);
assert.throws(() => d.changeMeter([first],meter('1/4'),() => 'detach',yes), /Údery|Značka/);
assert.deepEqual(doc(d),snapshot);
for (const scope of ['all','detach']) {
    assert(d.changeMeter([first],odd,() => scope,yes));
    const b = d.find(first).bar;
    assert.equal(b.marks[0].unit,3);
    assert.equal(d.scoreFor(b).rows[0].cells[2],'ghost');
    assert.equal(d.usage(ref),scope === 'all' ? 2 : 1);
    assert.equal(d.sections[1].bars[0].meter.numerator,scope === 'all' ? 7 : 3);
    accepted.push(doc(d));
    d.undo();
    assert.deepEqual(doc(d),snapshot);
}
d.setDefault(null,meter('17/16'));
d.setDefault(d.sections[1],meter('11/8'));
d.recordBar('ride');
assert.equal(d.find().bar.meter.numerator,11);
d.recordBar('hihat','B');
assert.equal(d.find().bar.meter.numerator,17);
d.insertBar(d.sections[1].id,0,M.newRhythmBar());
assert.equal(d.find().bar.meter.numerator,11);
assert.equal(d.find(first).bar.meter.numerator,3);
assert.throws(() => d.copyDetail(first,[d.selected]));
assert.equal(d.find().bar.detail,'');
assert.throws(() => meter('7/8','2+2+2'));
assert.throws(() => meter('7/8','2+0+5'));
for (const name of Object.keys(M.presets).concat(['32/64','1/1'])) {
    const m = meter(name);
    for (let n = 1; n <= 16; n++) {
        const score = Score.convert(Score.create(m,true), m, { positions_per_unit:n }).score;
        assert.equal(score.rows[0].cells.length, m.numerator * n);
        M.validateCatalog([score]);
    }
}
const data = doc(d);
data.parts.push(...['guitar','guitar','drums'].map((type,i) => ({id:M.id(), type, name:'Part ' + i})));
const extra = structuredClone(data.details[0]);
extra.id = M.id();
extra.part_id = data.parts.at(-1).id;
data.details.push(extra);
const target = data.sections[0].bars[1];
target.parts.push({...structuredClone(target.parts[0]),part_id:extra.part_id,detail:{ref:extra.id}});
accepted.push(data);
const multi = new M.Draft(data);
assert.deepEqual(doc(multi),data);
multi.changeMeter([first],odd,() => 'detach',yes);
assert.equal(doc(multi).details.find(s=>s.id===extra.id).meter_ref,doc(multi).sections[0].bars[1].meter_ref);
multi.selected = first;
multi.removeBar();
assert(!doc(multi).details.some(s=>s.id===extra.id));
multi.undo();
assert.equal(doc(multi).sections[0].bars[1].parts.length,2);
assert(Score.detailExport(multi.map,'Test',1,true).size > 0);
for (const change of [
    m=>m.parts[1].id=m.parts[0].id, m=>m.parts[1].type='BAD', m=>m.meters[0].groups=[0],
    m=>m.meters.push({...m.meters[0],id:M.id()}), m=>m.default_meter_ref=M.id(),
    (m,b)=>b.meter_ref=m.default_meter_ref, (m,b)=>b.parts.push(b.parts[1]),
    (m,b)=>b.parts[0].detail.ref=extra.id, (m,b)=>b.parts[1].part_id=m.parts[2].id,
    (m,b)=>b.parts[0].overview.type='guitar', (m,b)=>b.parts[1].overview.marks[0].unit=25,
    m=>m.details[0].data.grid.positions_per_unit=0, m=>m.details[0].data.rows[0].cells.pop(),
    m=>m.details[0].type='future', m=>m.details[0].id=m.sections[0].id,
    m=>m.details[0].part_id=m.parts[1].id, m=>m.sections[0].default_meter_ref='x'
]) {
    const bad = structuredClone(data);
    change(bad,bad.sections[0].bars[1]);
    assert.throws(()=>M.parse(JSON.stringify(bad)));
    invalid.push(bad);
}
const result = execFileSync(process.env.PHP_BIN || 'php', ['-r', `
require 'php/inc/vz2_song_map.php';
foreach (json_decode(stream_get_contents(STDIN)) as $map) {
    try { vz2_song_map_decode(json_encode($map)); echo '1'; }
    catch (Vz2Error $e) { echo '0'; }
}`], { cwd:require('node:path').resolve(__dirname,'../..'), input:JSON.stringify([...accepted,...invalid]) });
assert.equal(result.toString(),'1'.repeat(accepted.length)+'0'.repeat(invalid.length));
console.log('PASS V4 structural conversion, timing, defaults, sharing, multipart undo and JS/PHP parity');
