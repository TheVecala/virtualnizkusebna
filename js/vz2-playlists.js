(function () {
    'use strict';
    window.Vz2PlaylistWorkspace.mount(document, {
        openLooper:window.Vz2LocalPlayer.editorBridge(text => {
            document.getElementById('pl-status').textContent = text;
        })
    });
})();
