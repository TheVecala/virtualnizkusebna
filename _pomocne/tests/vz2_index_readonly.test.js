'use strict';
// Run the real catalogue POST dispatcher and vz2_ready() with a private bootstrap.
// Never load the deployment configuration, sessions, database or media storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vz2-index-'));
try {
    for (const dir of ['php/inc','php/ajax']) fs.mkdirSync(path.join(temp,dir),{recursive:true});
    const endpoint = path.join(temp,'php/ajax/vz2.php');
    fs.copyFileSync(path.join(root,'php/ajax/vz2.php'),endpoint);
    fs.writeFileSync(path.join(temp,'php/inc/session.php'), '<?php function app_session_start() {}');
    fs.writeFileSync(path.join(temp,'php/inc/vz2_catalog.php'),
        '<?php require ' + JSON.stringify(path.join(root,'php/inc/vz2_catalog.php')) + ';');
    fs.writeFileSync(path.join(temp,'config.php'), `<?php
        const VZ2_ENVIRONMENT = 'beta', VZ2_ENABLED = true, VZ2_DATASET_KEY = 'test_only', VZ2_WRITES_ENABLED = false;
        function auth_refresh_session() {}
        function auth_check_csrf($data) {
            if ($data['csrf'] !== 'test') throw new InvalidArgumentException();
        }
        $_SESSION = ['role'=>$argv[1],'logged_in_single'=>true,'user_id'=>1];
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST = ['action'=>$argv[2],'csrf'=>$argv[3]];
        register_shutdown_function(function () { echo "\\n", http_response_code(); });
    `);
    function deny(role,action,token,message) {
        const [body,status] = execFileSync(process.env.PHP_BIN || 'php', [endpoint,role,action,token], {encoding:'utf8'}).trim().split('\n');
        assert.equal(status,'403');
        assert.equal(JSON.parse(body).ok,false);
        assert.match(JSON.parse(body).error,message);
    }
    for (const role of ['admin','muzikant','host']) {
        for (const action of ['upload','reorder','move','prepare_audio_replacement','replace_audio',
            'remove_audio','remove_attachment','delete_recording','delete_collection']) deny(role,action,'test',/pouze pro čtení/);
        deny(role,'reorder','invalid',/token/);
    }
    console.log('PASS T6: 27 read-only and 3 invalid CSRF POST refusals, synthetic session');
} finally { fs.rmSync(temp,{recursive:true,force:true}); }
