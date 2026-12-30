'use strict';
const assert = require('node:assert/strict');
const { Draft, hasHits, sharedColors, collectDetails, validate } = require('../../js/vz2-song-map-model');
const { mixed, id, v1, text } = require('./vz2_tv21.fixture');
const { create } = require('../../js/vz2-beat-score');

assert.equal(sharedColors(null).size,0);
assert.equal(sharedColors(v1).size,0);
const draft = new Draft(mixed), cache = new Map();
const colors = () => sharedColors(draft.map,cache);
const original = colors();
assert.equal(original.size,1);
const originalColor = original.get(id(10));
assert.match(originalColor,/^#[0-9a-f]{6}$/i);
const stale = new Map([[id(10),'unknown'],[id(11),originalColor]]);
assert.deepEqual(sharedColors(draft.map,stale),original);
assert.deepEqual(stale,original);
const move = draft.find(id(3)).bar;
draft.placeBars([move],id(4),id(6),'after',{move:true});
assert.deepEqual(colors(),original);
draft.copyBar(id(6),id(1),0);
assert.equal(colors().get(id(10)),originalColor);
assert.notEqual(colors().get(id(11)),originalColor);
assert.deepEqual(sharedColors(draft.map),colors());
draft.duplicate(id(4));
assert.equal(colors().get(id(10)),originalColor);
assert(colors().has(id(12)));
assert.equal(hasHits(draft.map.details[2]),false);
const groups = collectDetails(draft.sections,draft.map.details);
assert.equal(groups.size,3);
assert.equal(groups.get(text).length,1);
assert(!groups.has(draft.map.details[2]));
for (const score of draft.map.details.slice(0,2)) {
    assert.equal(groups.get(score).length, draft.usage(score.id));
}
draft.undo(); draft.undo(); draft.undo();
assert.deepEqual(colors(),original);
assert.deepEqual(draft.map,mixed);
const empty = create(mixed.details[0].meter);
assert(!hasHits(empty));
empty.rows[0].label = 'Pouze název';
assert(!hasHits(empty));
empty.rows[1].cells[0] = 'dot';
assert(hasHits(empty));
draft.replaceBar(id(3),draft.find(id(3)).bar,draft.map.details[0],'detach');
assert.equal(colors().size,0);
draft.undo();
assert.equal(colors().get(id(10)),originalColor);

// Exercise collisions and palette reuse without merging equal scores.
const large = structuredClone(mixed);
for (let i=0; i<30; i++) {
    const ref = id(100+i*12);
    large.details.push({...large.details[0],id:ref});
    for (let j=0; j<2; j++) large.sections[0].bars.push({...move,id:id(1000+i*2+j),detail:{ref}});
}
const before = validate(large);
const many = sharedColors(large);
assert.equal(many.size,31);
assert.equal(new Set(many.values()).size,12);
assert.equal(validate(large),before);
large.sections.reverse();
for (const section of large.sections) section.bars.reverse();
assert.deepEqual(sharedColors(large),many);
console.log('PASS TV2.4: frames by identity, stability, selection-independent content, 31 groups and palette reuse');
