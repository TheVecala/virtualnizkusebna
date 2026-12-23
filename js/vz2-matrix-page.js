(function () {
    'use strict';
    const standalone = document.body.classList.contains('matrix-page');
    const $ = id => document.getElementById(id);
    const host = standalone ? {
        active:() => true,
        openLooper:window.Vz2LocalPlayer.editorBridge(text => { window.Vz2Notices.show($('history-download-status'), text); })
    } : {
        active:() => window.Vz2Layout.getWorkspace() === 'history',
        refreshRecording:id => window.Vz2Timestamps.reload(id).catch(() => {}),
        openMixer:(recording,start) => window.Vz2App.openRecording(recording.id,start),
        openLooper:job => window.Vz2App.receivePlay(job)
    };
    window.VZ2_HISTORY_HOST = window.Vz2MatrixCell.mount({...host, clock:window.Vz2TimestampModel.format});
    if (standalone) document.addEventListener('vz2:session-revoked', () => {
        window.Vz2Playback.revoke();
        window.Vz2Downloads.revoke();
        document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
        const message = document.createElement('p');
        message.textContent = 'Přihlášení vypršelo nebo se změnil účet. Obnovte stránku.';
        $('history-workspace').hidden = true;
        document.querySelector('.matrix-main').append(message);
    }, {once:true});
})();
