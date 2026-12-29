'use strict';
const assert = require('node:assert/strict');

module.exports = async ({ base, clients, good, request, db, check, upload }) => {
    const read = (params, who = 'admin') => request(clients[who], 'php/ajax/vz2.php?action=log&' + new URLSearchParams(params));
    async function page(params) {
        const response = await read(params);
        assert.equal(response.status, 200, response.text);
        return response.json();
    }
    for (const who of ['guest','alice','anon']) {
        assert.equal((await read({ options: 1 }, who)).status, who === 'anon' ? 401 : 403);
    }
    check(true, 'only admins can read log entries and filter options');
    const insert = "INSERT INTO vz2_activity_log (actor_id,actor_name,occurred_at,environment,action,target_type,target_id,target_title,detail,operation_id) VALUES ";
    function seed(rows) {
        db(insert + rows.map(() => "(?,?,?,'beta',?,?,?,?,?,?)").join(','), rows.flat());
    }
    const change = (time, title) => [2,'Petr',time,'recording.updated','recording',999,title,'',null];
    seed([
        [1,'Správce','2024-01-01 20:00:00','legacy.test','legacy',77,'Původní','Text <b>100%_</b>',null],
        ...['2024-03-30 22:59:59','2024-03-30 23:00:00','2024-03-31 21:59:59','2024-03-31 22:00:00'].map(t => change(t,'Jaro')),
        ...Array.from({length:105}, (_,i) => change('2024-04-04 10:00:00','Sestup '+i))
    ]);
    const filter = { actor:2, object:'recording', category:'edit', period:'custom', from:'2024-04-04', to:'2024-04-04', q:'sestup' };
    const first = await page({ ...filter, options:1 });
    assert.equal(first.entries.length, 50);
    assert(first.options.category.some(([key]) => key === 'other'));
    seed([change('2024-04-04 09:00:00','Sestup nový')]);
    const next = last => page({ ...filter, before:last.before, snapshot:first.snapshot, day:first.today });
    const second = await next(first), third = await next(second);
    assert.equal(third.before, null);
    assert.deepEqual([...first.entries,...second.entries,...third.entries].map(e => e.target_title),
        Array.from({length:105}, (_,i) => 'Sestup '+(104-i)));
    check(true, 'combined filters and stable pages despite time ties and a concurrent insert');
    const old = await page({ q:'100%_', category:'other' });
    assert.equal(old.entries[0].action,'legacy.test');
    assert.equal((await page({ q:'Správce' })).entries.length,1);
    assert.equal((await page({ q:"' OR 1=1 --" })).entries.length,0);
    for (const bad of [{ actor:'-1' },{ category:'invalid' },{ period:'custom', from:'2024-02-31', to:'2024-05-01' },{ before:'1a' }]) {
        assert.equal((await read(bad)).status,400);
    }
    check(true, 'literal search in old details and actor names, unknown actions, invalid parameters');
    for (const [period,count] of [['today',2],['yesterday',1],['week',3],['month',3]]) {
        const result = await page({ day:'2024-03-31',period,q:'Jaro' });
        assert.equal(result.entries.length,count);
    }
    const spring = await page({period:'custom', from:'2024-03-31', to:'2024-03-31'});
    assert.deepEqual(spring.entries.map(e => e.time),['23:59','00:00']);
    check(true,'Prague midnight and daylight saving, inclusive day range and presets');

    const op = db("INSERT INTO vz2_file_operations(request_key,action,target_type,target_id,target_title,actor_id,environment,created_at,updated_at) VALUES (REPEAT('b',32),'delete_recording','recording',999,'Sada',2,'beta',UTC_TIMESTAMP(),UTC_TIMESTAMP())").id;
    seed([
        ...Array.from({length:53}, (_,i) => [2,'Petr','2024-04-04 09:00:00','audio.removed','audio',i+1,'Stopa '+i,'',op]),
        [2,'Petr','2024-04-05 09:00:00','delete_recording.completed','recording',999,'Sada','',op]
    ]);
    const main = await page({}), head = main.entries[0];
    assert.equal(head.group_size,54);
    const group = { operation:op, group_actor:2, snapshot:main.snapshot };
    const part = await page(group), rest = await page({ ...group, before:part.before });
    assert.equal(new Set([...part.entries,...rest.entries].map(e=>e.id)).size,54);
    assert.equal(rest.before,null);
    assert.equal((await page({ object:'audio' })).entries[0].group_size,53);
    assert.equal((await page({ ...group, q:'Stopa 5' })).entries.length,4);
    assert.equal((await page({ q:'Sada' })).entries[0].group_size,1);
    let cursor = main.before;
    while (cursor) {
        const batch = await page({ before:cursor, snapshot:main.snapshot });
        assert(!batch.entries.some(e => e.operation_id === op));
        cursor = batch.before;
    }
    check(true,'group spans dates and pages, filter before grouping, each original available once');
};
