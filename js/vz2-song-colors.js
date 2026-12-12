(function (root) {
    'use strict';
    // Shared catalog palette. Keep the existing bright colors for recording mode.
    const recording = ['#43c58a', '#6b9df5', '#e7bc67', '#c596ed', '#e88789', '#6fc7ce', '#b4c76e'];
    const songs = [
        '#83ac82', '#819fbd', '#c6a365', '#aa91bc', '#c88879', '#77a9aa', '#a7ad70',
        '#b89d79', '#8ca58c', '#9d9cbd', '#91a5a9', '#b7956a', '#bf977f', '#9aaf78',
        '#87aa9b', '#a2a27e', '#9c89a5', '#7b99a5', '#b6a48b', '#b18b87',
        '#91a4bc', '#8fa391', '#ad91a4', '#b1a369'
    ];
    function color(key, palette) {
        let hash = 0;
        for (const c of key) hash = ((hash << 5) - hash + c.charCodeAt(0)) | 0;
        return palette[Math.abs(hash) % palette.length];
    }
    const api = {
        song: id => id == null ? '#9ba9a1' : color('song:' + id, songs),
        recording: id => color(String(id), recording)
    };
    if (typeof module !== 'undefined') module.exports = api;
    root.Vz2SongColors = api;
})(typeof window === 'undefined' ? globalThis : window);
