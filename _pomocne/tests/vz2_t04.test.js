'use strict';
const assert = require('node:assert/strict');
const Model = require('../../js/vz2-song-map-model');
const Score = require('../../js/vz2-beat-score');
const { mixed, legacy, text, id, broken, unknown } = require('./vz2_tv21.fixture');

const detail = (body, detail_ref) => ({type:'map_detail', body, detail_ref});
const entries = [{type:'map'}, detail(text), detail('same',id(10)), detail('same',id(11)),
    detail(id(10)), detail(text), detail('different summary',id(10)), detail(text+' '), detail(text.replace(/\r/g,''))];
const before = structuredClone(entries);
const groups = Model.groupEntries(entries);
assert.deepEqual(groups.map(e=>e.occurrences?.length),[undefined,2,2,1,1,1,1]);
assert.deepEqual(entries,before);
assert.equal(Model.groupEntries(entries.slice(1,2))[0].occurrences.length,1);

const map = structuredClone(mixed);
map.sections[1].name = map.sections[0].name;
map.sections[1].bars.push({...map.sections[0].bars[0],id:id(70)});
const original = structuredClone(map);
for (const unique of [true,false]) {
    const file = Score.detailExport(map,'Píseň / Č. 1',null,unique);
    const output = file.parts.join('');
    assert.equal(file.size,Buffer.byteLength(output));
    assert.equal(file.filename,'Pisen-C-1-detaily-'+(unique?'unikatni':'vse')+'.txt');
    assert(output.includes('neuložený koncept'));
    assert(output.includes('Počet výskytů 5 · počet skupin 3'));
    assert(output.includes('Sloka (sekce 1)') && output.includes('Sloka (sekce 2)'));
    assert(output.includes('Takt 2 · 4/4 · jiné metrum než detail'));
    assert.equal(output.split(text).length-1,unique?1:2);
    assert.equal(output.split(Score.textPreview(map.details[0])).length-1,unique?2:3);
    assert(!output.includes('Takt 5'));
    assert.deepEqual(map,original);
}
assert(Score.detailExport(legacy,'V1',1,true).parts.join('').includes('Takt 1 · neuvedeno'));
for (const invalid of [broken,unknown,{schema_version:2,sections:[]}]) {
    assert.throws(()=>Score.detailExport(invalid,'Chyba',1,false));
}
const large = structuredClone(mixed);
const source = large.sections[0].bars[1];
large.sections[0].bars = Array.from({length:2000},(_,i)=>({...source,id:id(1000+i)}));
large.details[0].rows = Array.from({length:40},(_,i)=>({
    ...large.details[0].rows[0], id:id(4000+i), label:'Ž'.repeat(100)
}));
assert(Score.detailExport(large,'Velká',1,false).size > 8 * 1024 * 1024);
assert(Score.detailExport(large,'Velká',1,true).size < 1024 * 1024);
console.log('PASS T04: exact text, identities, order, repeated sections, meters, UTF-8 size, invalid maps and immutability');
