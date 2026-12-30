'use strict';
const assert = require('node:assert/strict');
const Model = require('../../js/vz2-song-map-model');
const Score = require('../../js/vz2-beat-score');
const { meters, strokes } = require('../../js/vz2-bar-detail');
const { id, mixed, v1, text } = require('./vz2_tv21.fixture');

for (const key of meters) for (const division of Object.keys(Score.subdivisions)) {
    const meter = Score.meterFor(key);
    const score = Score.convert(Score.create(meter),meter,division).score;
    for (const [i,row] of score.rows.entries()) {
        row.cells = row.cells.map((_,j)=>strokes[(j+i)%strokes.length].kind);
    }
    const before = structuredClone(score);
    const [title,...lines] = Score.textPreview(score).split('\n');
    assert.equal(title,key+' · '+Score.subdivisions[division]);
    assert.equal(lines.length,score.rows.length);
    for (const [i,line] of lines.entries()) {
        assert.equal(line.split('|').length,meter.numerator+2);
        assert.equal(line.length,lines[0].length);
        const glyphs = line.split('|').slice(1,-1).flatMap(beat=>beat.trim().split(/\s+/));
        assert.deepEqual(glyphs,score.rows[i].cells.map(kind=>strokes.find(s=>s.kind===kind).glyph));
    }
    for (const template of Score.builtins) {
        const {score:next,kept} = Score.applyTemplate(score,template);
        assert.equal(kept,0);
        assert.deepEqual(Score.templateRows(next),template.rows);
        for (const row of score.rows) assert.deepEqual(next.rows.find(item=>item.id===row.id),row);
    }
    assert.deepEqual(score,before);
}
const original = structuredClone(mixed.details[0]);
const template = {rows:Score.templateRows(original)};
assert.deepEqual(template.rows,original.rows.map(({instrument,label})=>({instrument,label})));
const applied = Score.applyTemplate(Score.create(original.meter),template).score;
assert(!Model.hasHits(applied));
assert.deepEqual(Score.templateRows(applied),template.rows);
assert.notEqual(applied.rows[0].id,original.rows[0].id);
template.rows[0].label = 'Změna šablony';
assert.equal(applied.rows[0].label,original.rows[0].label);
original.rows[1].label = original.rows[0].label;
original.rows[1].cells[0] = 'flam';
const twice = Score.applyTemplate(original,{rows:Score.templateRows(original).slice(0,1)});
assert.equal(twice.kept,1);
assert.deepEqual(twice.score.rows,original.rows.slice(0,2));
assert.equal(Score.applyTemplate(original,Score.builtins[0]).kept,2);
assert.throws(()=>Score.applyTemplate(original,{rows:[{instrument:'bad',label:''}]}));
for (const rows of [[],[{instrument:'HH',label:'',cells:[]}],[{instrument:'SD',label:'x'.repeat(201)}],
    [{instrument:null,label:'x',id:id(2)}],Array(500).fill({instrument:'HH',label:'x'.repeat(180)})]) {
    assert.throws(()=>Score.applyTemplate(original,{rows}));
}
const draft = new Model.Draft(v1);
const bar = draft.find(id(2)).bar;
assert.throws(()=>draft.replaceBar(bar.id,bar,applied));
assert.deepEqual(draft.map,v1);
draft.replaceBar(bar.id,bar,applied,'replace');
assert.equal(draft.find(bar.id).bar.detail.ref,applied.id);
assert.deepEqual(draft.map.details,[applied]);
draft.undo();
assert.deepEqual(draft.map,v1);
assert.equal(draft.find(bar.id).bar.detail,text);
draft.replaceBar(bar.id,{...bar,detail:'Neuložený text V1'});
assert.throws(()=>draft.replaceBar(bar.id,bar,applied,'replace'),/historii/);
assert.equal(draft.find(bar.id).bar.detail,'Neuložený text V1');
const shared = new Model.Draft(mixed);
assert.throws(()=>shared.replaceBar(id(2),shared.find(id(2)).bar,original,'replace'));
assert.deepEqual(shared.map,mixed);
console.log('PASS TV2.5: 50 grids, 3 instrument sets, independent rows, duplicate hits, explicit replacement and undo');
