(function () {
    'use strict';
    window.Vz2PlaylistWorkspace.mount(document, {
        openLooper:window.Vz2LocalPlayer.editorBridge(text => {
            window.Vz2Notices.show(document.getElementById('pl-status'), text);
        })
    });
})();
