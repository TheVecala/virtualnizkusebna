'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
exports.head = '<style>' + fs.readFileSync(path.join(root, 'css/browser-compat.css'), 'utf8') + '</style>' +
    '<link id="vz2-dialog-polyfill-style" rel="stylesheet" media="not all" href="css/dialog-polyfill.css">' +
    '<script defer src="js/browser-compat.js"></script>';
// Remove actual APIs, rather than only changing the user-agent string.
exports.legacy = function () {
    delete Array.prototype.at;
    delete window.structuredClone;
    delete Promise.allSettled;
    [Element.prototype, Document.prototype, DocumentFragment.prototype].forEach(proto => delete proto.replaceChildren);
    const dialog = HTMLDialogElement.prototype;
    ['show', 'showModal', 'close'].forEach(method => delete dialog[method]);
    window.HTMLDialogElement = undefined;
    const matchMedia = window.matchMedia;
    window.matchMedia = query => {
        const media = matchMedia(query);
        Object.defineProperty(media, 'addEventListener', { configurable: true, writable: true, value: undefined });
        Object.defineProperty(media, 'removeEventListener', { configurable: true, writable: true, value: undefined });
        return media;
    };
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
        if (options && typeof options === 'object') { options = { ...options }; delete options.signal; }
        return add.call(this, type, listener, options);
    };
    const supports = CSS.supports;
    CSS.supports = function (prop, value) { return value === '1dvh' ? false : supports.apply(CSS, arguments); };
};
