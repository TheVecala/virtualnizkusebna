/* Local, feature-detected shims. Build with: node _pomocne/tools/browser-compat/build.js */
if (!Array.prototype.at) require('core-js/actual/array/at');
if (!window.structuredClone) require('core-js/actual/structured-clone');
if (window.Promise && !Promise.allSettled) require('core-js/actual/promise/all-settled');
var dialogPolyfill = require('dialog-polyfill');

(function () {
    'use strict';
    var root = document.documentElement;
    var compat = window.Vz2Compat = {};
    function define(target, name, value) {
        Object.defineProperty(target, name, { configurable: true, writable: true, value: value });
    }

    // Collect nodes before removing children: callers can pass existing children.
    [Element.prototype, Document.prototype, DocumentFragment.prototype].forEach(function (proto) {
        if (!proto.replaceChildren) define(proto, 'replaceChildren', function () {
            var fragment = document.createDocumentFragment();
            for (var i = 0; i < arguments.length; i++) {
                var item = arguments[i];
                fragment.appendChild(item instanceof Node ? item : document.createTextNode(String(item)));
            }
            while (this.firstChild) this.removeChild(this.firstChild);
            this.appendChild(fragment);
        });
    });

    // Safari's older MediaQueryList has addListener/removeListener only.
    var originalMatchMedia = window.matchMedia;
    if (originalMatchMedia && !originalMatchMedia.call(window, 'all').addEventListener) {
        window.matchMedia = function (query) {
            var media = originalMatchMedia.call(window, query);
            media.addEventListener = function (type, listener) { if (type === 'change') media.addListener(listener); };
            media.removeEventListener = function (type, listener) { if (type === 'change') media.removeListener(listener); };
            return media;
        };
    }

    // Old engines silently ignore {signal}. Keep gesture listeners disposable.
    if (window.AbortController && window.EventTarget) {
        var probe = new AbortController(), target = document.createElement('span'), called = false;
        target.addEventListener('vz2-probe', function () { called = true; }, { signal: probe.signal });
        probe.abort(); target.dispatchEvent(new Event('vz2-probe'));
        if (called) {
            var add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener;
            var records = new WeakMap();
            define(EventTarget.prototype, 'addEventListener', function (type, listener, options) {
                var signal = options && options.signal, self = this;
                if (!signal || !listener) return add.call(self, type, listener, options);
                if (signal.aborted) return;
                var capture = !!options.capture, list = records.get(self) || [];
                if (list.some(function (r) { return r.type === type && r.listener === listener && r.capture === capture; })) return;
                var record = { type: type, listener: listener, capture: capture };
                record.abort = function () { self.removeEventListener(type, listener, capture); };
                record.signal = signal;
                record.wrapped = function (event) {
                    if (options.once) self.removeEventListener(type, listener, capture);
                    if (typeof listener === 'function') listener.call(self, event);
                    else listener.handleEvent(event);
                };
                list.push(record); records.set(self, list);
                add.call(signal, 'abort', record.abort, { once: true });
                add.call(self, type, record.wrapped, { capture: capture, passive: !!options.passive });
            });
            define(EventTarget.prototype, 'removeEventListener', function (type, listener, options) {
                var capture = typeof options === 'boolean' ? options : !!(options && options.capture);
                var list = records.get(this) || [];
                for (var i = list.length - 1; i >= 0; i--) {
                    var record = list[i];
                    if (record.type === type && record.listener === listener && record.capture === capture) {
                        remove.call(this, type, record.wrapped, capture);
                        remove.call(record.signal, 'abort', record.abort);
                        list.splice(i, 1);
                    }
                }
                return remove.call(this, type, listener, options);
            });
        }
    }

    var testDialog = document.createElement('dialog');
    var nativeDialog = typeof testDialog.showModal === 'function';
    var modalSelector = false;
    try { testDialog.matches(':modal'); modalSelector = true; } catch (ignore) {}
    compat.isModal = function (dialog) {
        return !!dialog && dialog.open && (modalSelector && nativeDialog ? dialog.matches(':modal') : dialog.hasAttribute('data-vz2-modal'));
    };
    function trackDialog(dialog) {
        if (dialog.__vz2Dialog) return;
        dialog.__vz2Dialog = true;
        var showModal = dialog.showModal, close = dialog.close, previous = null, placeholder = null;
        dialog.showModal = function () {
            if (dialog.open) return showModal.call(dialog);
            previous = document.activeElement;
            // Polyfilled modals cannot escape an ancestor's stacking context.
            if (!nativeDialog && dialog.parentNode && dialog.parentNode !== document.body) {
                placeholder = document.createComment('dialog');
                dialog.parentNode.insertBefore(placeholder, dialog);
                document.body.appendChild(dialog);
            }
            try { showModal.call(dialog); } catch (error) { restore(); throw error; }
            dialog.setAttribute('data-vz2-modal', '');
            if (!nativeDialog) dialog.setAttribute('aria-modal', 'true');
        };
        function restore() {
            if (placeholder && placeholder.parentNode) {
                if (dialog.parentNode === document.body) placeholder.parentNode.replaceChild(dialog, placeholder);
                else placeholder.parentNode.removeChild(placeholder);
            }
            placeholder = null;
        }
        dialog.close = function () {
            var wasModal = dialog.hasAttribute('data-vz2-modal');
            var result = close.apply(dialog, arguments);
            dialog.removeAttribute('data-vz2-modal');
            if (!nativeDialog) {
                dialog.removeAttribute('aria-modal'); restore();
                if (wasModal && previous && previous.isConnected) previous.focus();
            }
            return result;
        };
    }
    if (!nativeDialog) {
        root.classList.add('vz2-dialog-polyfill');
        var dialogStyle = document.getElementById('vz2-dialog-polyfill-style');
        if (dialogStyle) dialogStyle.media = 'all';
        var proto = Object.getPrototypeOf(testDialog);
        // Lazy registration also covers innerHTML and same-tick dynamic dialogs.
        ['show', 'showModal', 'close'].forEach(function (method) {
            Object.defineProperty(proto, method, { configurable: true, get: function () {
                if (this.localName !== 'dialog') return undefined;
                define(this, 'showModal', undefined);
                dialogPolyfill.registerDialog(this);
                trackDialog(this);
                return this[method];
            }, set: function (value) { define(this, method, value); } });
        });
        if (!('open' in testDialog)) Object.defineProperty(proto, 'open', { configurable: true,
            get: function () { return this.localName === 'dialog' ? this.hasAttribute('open') : undefined; },
            set: function (value) { if (value) this.setAttribute('open', ''); else this.removeAttribute('open'); }
        });
    } else if (!modalSelector) {
        var nativeShowModal = HTMLDialogElement.prototype.showModal, nativeClose = HTMLDialogElement.prototype.close;
        define(HTMLDialogElement.prototype, 'showModal', function () { nativeShowModal.call(this); this.setAttribute('data-vz2-modal', ''); });
        define(HTMLDialogElement.prototype, 'close', function () { nativeClose.apply(this, arguments); this.removeAttribute('data-vz2-modal'); });
    }

    // CSS uses the same viewport unit on every page, including var() fallbacks.
    if (!window.CSS || !CSS.supports('height', '1dvh')) {
        var viewport = function () { root.style.setProperty('--vz2-vh', window.innerHeight / 100 + 'px'); };
        viewport(); window.addEventListener('resize', viewport);
        window.addEventListener('orientationchange', viewport);
    }

    // Syntax cannot be polyfilled. This ES5 bootstrap still explains the failure.
    var supported = false;
    try {
        supported = !!new Function('var x = {a: 1}; return x?.a ?? 0;')() &&
            !!window.fetch && !!window.AbortController && !!window.ResizeObserver;
    } catch (ignore) {}
    compat.supported = supported;
    function ready() {
        if (document.body.classList.contains('segments-page')) root.classList.add('vz2-standalone-scroll');
        if (supported) return;
        var notice = document.createElement('div'); notice.id = 'vz2-browser-notice'; notice.setAttribute('role', 'alert');
        notice.textContent = 'Tento prohlížeč je příliš starý pro všechny funkce zkušebny. Aktualizujte prosím prohlížeč nebo systém zařízení a stránku znovu otevřete.';
        root.classList.add('vz2-browser-unsupported');
        document.body.insertBefore(notice, document.body.firstChild);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
    else ready();
}());
