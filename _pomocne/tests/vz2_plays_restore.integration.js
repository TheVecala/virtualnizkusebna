'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// This operates on one test-created database and a second scratch database in a
// dedicated container. The logical dump never enters the worktree.
module.exports = ({ container, database, root, check }) => (verify) => {
    assert.match(container, /^[A-Za-z0-9][A-Za-z0-9_.-]*$/);
    assert.match(database, /^vz2_test_[a-f0-9]{12}$/);
    const restored = database + '_restore';
    const docker = (args, input) => execFileSync('docker', ['exec', '-i', container, ...args],
        { input, maxBuffer:16 * 1024 * 1024, timeout:30000 });
    const sql = (input, db) => docker(['mariadb','--batch','--raw','--default-character-set=utf8mb4', ...(db ? [db] : [])], input).toString();
    const dump = db => docker(['mariadb-dump','--single-transaction','--skip-comments','--skip-dump-date','--order-by-primary',db]);
    const diagnostic = fs.readFileSync(path.join(root, '_pomocne/sql/seznam-zahrani-kontrola.sql'));
    const migration = fs.readFileSync(path.join(root, '_pomocne/migrations/016_vz2_play_identity.sql'));
    const backup = dump(database);
    assert(backup.includes('CREATE TABLE `vz2_rehearsal_plays`'));
    const baseline = sql(diagnostic, database);
    assert.match(baseline, /uq_vz2_play_interval/);
    let created = false;
    try {
        sql('CREATE DATABASE `' + restored + '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;');
        created = true;
        sql(backup, restored);
        assert.deepEqual(dump(restored), backup);
        assert.equal(sql(diagnostic, restored).replace(restored, database), baseline);
        const split = migration.indexOf('START TRANSACTION;');
        assert(split > 0);
        const ddl = migration.slice(0, split);
        const backfill = migration.subarray(split).toString();
        sql(ddl, restored);
        assert.match(sql(backfill.replace(/COMMIT;\s*$/, 'ROLLBACK;'), restored), /inserted_plays\n3(?:\n|$)/);
        // DDL survives a lost connection while the uncommitted backfill does not.
        assert.equal(sql('SELECT COUNT(*) FROM vz2_rehearsal_plays;', restored),
            sql('SELECT COUNT(*) FROM vz2_rehearsal_plays;', database));
        assert.match(sql(backfill, restored), /inserted_plays\n3(?:\n|$)/);
        assert.match(sql(backfill, restored), /inserted_plays\n0(?:\n|$)/);
        const after = sql(diagnostic, restored);
        assert.match(after, /uq_vz2_play_start/);
        verify(query => sql(query, restored));
        check(true, 'pre-016 dump restored into a separate DB, identical DDL and diagnostics, then recovered from an interrupted backfill after implicit DDL commit');
    } finally {
        if (created) sql('DROP DATABASE `' + restored + '`;');
    }
};
