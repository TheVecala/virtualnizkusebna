'use strict';
const assert = require('node:assert/strict');
const Model = require('../../js/vz2-song-map-model');
const Score = require('../../js/vz2-beat-score');
const { meters } = require('../../js/vz2-bar-detail');
const { id, v1, mixed } = require('./vz2_tv21.fixture');

const rates = { eighth:8, triplet:0, sixteenth:16, sextuplet:0, thirtySecond:32 };
assert.deepEqual(Object.keys(Score.subdivisions), Object.keys(rates));
const grids = meters.flatMap(key => Object.keys(rates).map(subdivision => {
    const meter = Score.meterFor(key);
    const rate = rates[subdivision] || (subdivision === 'triplet' ? 3 : 6) * meter.denominator;
    return { meter, subdivision, rate, count:meter.numerator * rate / meter.denominator };
}));
let conversions = 0;
for (const before of grids) {
    const blank = Score.create(before.meter);
    assert.deepEqual(blank.rows.map(row => row.instrument), ['HH','SD','BD']);
    assert.equal(blank.grid.subdivision, 'sixteenth');
    assert.equal(Model.hasHits(blank), false);
    const source = Score.convert(blank, before.meter, before.subdivision).score;
    source.rows[0].cells.fill('ghost');
    const original = JSON.stringify(source);
    for (const after of grids) {
        const { score, lost } = Score.convert(source, after.meter, after.subdivision);
        Model.validateCatalog([score]);
        assert.equal(score.rows[0].cells.length, after.count);
        assert.equal(score.rows[0].id, source.rows[0].id);
        assert.equal(score.id, source.id);
        const back = Score.convert(score, before.meter, before.subdivision);
        assert.equal(back.lost.length, 0);
        const missing = [];
        for (let i = 0; i < before.count; i++) {
            const fits = i * after.rate % before.rate === 0 && i * after.rate < after.count * before.rate;
            if (!fits) missing.push(i + 1);
            assert.equal(back.score.rows[0].cells[i], fits ? 'ghost' : null);
        }
        assert.deepEqual(lost.map(hit => hit.position), missing);
        conversions++;
    }
    assert.equal(JSON.stringify(source), original);
}

const draft = new Model.Draft(v1);
const bar = { ...draft.find(id(2)).bar, detail:'' };
const score = Score.create(bar.meter);
score.rows.push(Score.newRow(score));
score.rows[3].cells[4] = 'flam';
const inserted = draft.insertBar(id(1), 1, bar, score);
assert.equal(draft.find(inserted).bar.detail.ref, score.id);
score.rows[3].label = 'Změna';
assert.equal(draft.map.details[0].rows[3].label, '');
draft.replaceBar(inserted, draft.find(inserted).bar, score);
assert.deepEqual(draft.map.details, [score]);
draft.undo();
assert.equal(draft.map.details[0].rows[3].label, '');
draft.undo();
assert.deepEqual(draft.map, v1);
assert.equal(draft.dirty, false);
assert.throws(() => draft.replaceBar(id(2), bar, score));
assert.deepEqual(draft.map, v1);
const shared = new Model.Draft(mixed);
assert.throws(() => shared.replaceBar(id(3), shared.find(id(3)).bar, mixed.details[0]), /Sdílený/);
assert.throws(() => shared.insertBar(id(1), 0, bar, mixed.details[0]));
assert.throws(() => shared.insertBar(id(1), 0, bar, { ...score, rows:[...score.rows, ...score.rows] }));
assert.deepEqual(shared.map, mixed);
assert.equal(shared.history.length, 0);

// A full map can exceed 1 MiB even when the new score itself is valid.
const large = structuredClone(v1);
large.sections[0].bars = Array.from({length:16}, (_, i) => ({...bar, id:id(i+2), detail:'a'.repeat(65000)}));
const full = new Model.Draft(large);
const extra = Score.create(bar.meter);
extra.rows = Array.from({length:60}, () => Score.newRow(extra));
Model.validateCatalog([extra]);
assert.throws(() => full.insertBar(id(1), 0, bar, extra), /1 MiB/);
assert.equal(full.history.length, 0);
assert.deepEqual(full.map, large);
console.log('PASS TV2.2: ' + conversions + ' grid conversions, identity, atomic catalog updates, guards and undo');
