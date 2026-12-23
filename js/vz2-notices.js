// Each status slot owns one event. Dismissal never changes playback or data.
(function (root) {
    'use strict';
    const slots = new WeakMap();
    function mount(host, anchor) {
        let stack = anchor.querySelector(':scope > .vz2-notices');
        if (!stack) {
            stack = document.createElement('div');
            stack.className = 'vz2-notices';
            if (getComputedStyle(anchor).position === 'static') anchor.classList.add('vz2-notice-anchor');
            anchor.append(stack);
        }
        if (host.parentElement !== stack) stack.append(host);
    }
    function button(label, cls) {
        const control = document.createElement('button');
        control.type = 'button';
        control.className = cls;
        control.title = label;
        control.setAttribute('aria-label', label);
        return control;
    }
    function show(host, text, level = 'info', anchor, context) {
        const previous = slots.get(host);
        if (text) {
            // Moving a live slot (e.g. filtered row → summary) keeps dismissal and animation state.
            const parent = host.parentElement;
            const mounted = parent?.classList.contains('vz2-notices');
            if (!mounted || anchor && parent.parentElement !== anchor) mount(host, anchor || parent);
        }
        if (previous && previous.text === text && previous.level === level && previous.context === context) return;
        previous?.clear();
        if (!text) {
            slots.delete(host);
            host.hidden = true;
            if (host.firstChild) host.replaceChildren();
            return;
        }
        const copy = document.createElement('span');
        copy.className = 'vz2-notice-text';
        copy.setAttribute('role', 'status');
        copy.setAttribute('aria-atomic', 'true');
        const more = button('Podrobnosti hlášení', 'message-more');
        const close = button('Zavřít hlášení', 'message-close');
        const origin = document.activeElement;
        let timer;
        const resize = new ResizeObserver(() => {
            if (!host.hidden && !host.classList.contains('is-expanded'))
                more.hidden = copy.scrollWidth <= copy.clientWidth + (more.hidden ? 0 : more.offsetWidth);
        });
        function clear() {
            clearTimeout(timer);
            resize.disconnect();
            host.getAnimations?.().forEach(animation => animation.cancel());
            host.hidden = true;
            host.onkeydown = null;
            host.classList.remove('is-expanded');
            host.replaceChildren();
        }
        function dismiss() {
            const focused = host.contains(document.activeElement);
            clear();
            if (focused && origin?.isConnected && !origin.closest('[hidden]')) origin.focus({preventScroll:true});
        }
        function expand(value) {
            host.classList.toggle('is-expanded', value);
            more.setAttribute('aria-expanded', String(value));
            copy.tabIndex = value ? 0 : -1;
            if (value) copy.focus({preventScroll:true});
        }
        slots.set(host, { text, level, context, clear });
        host.removeAttribute('role');
        host.removeAttribute('aria-live');
        host.classList.add('vz2-notice');
        host.dataset.level = level;
        host.hidden = false;
        more.hidden = true;
        more.setAttribute('aria-expanded', 'false');
        more.onclick = () => expand(!host.classList.contains('is-expanded'));
        close.onclick = dismiss;
        host.onkeydown = event => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            event.preventDefault();
            if (host.classList.contains('is-expanded')) { expand(false); more.focus(); }
            else dismiss();
        };
        host.replaceChildren(copy, more, close);
        copy.textContent = text;
        resize.observe(copy);
        if (level === 'error' && host.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            host.animate([{backgroundColor:'var(--color-panel)'}, {backgroundColor:'var(--color-danger-bg)'},
                {backgroundColor:'var(--color-panel)'}], {duration:900, iterations:2});
        }
        if (level === 'success') {
            const expire = () => {
                if (host.contains(document.activeElement) || host.classList.contains('is-expanded'))
                    timer = setTimeout(expire, 1000);
                else clear();
            };
            timer = setTimeout(expire, 4500);
        }
    }
    function retry(host, text, anchor, action) {
        show(host, text, 'error', anchor);
        if (host.hidden || host.querySelector('.message-retry')) return;
        const again = button('Zkusit znovu', 'message-retry');
        again.textContent = again.title;
        again.onclick = () => {
            show(host, '');
            action();
        };
        host.append(again);
    }
    root.Vz2Notices = { show, retry };
})(window);
