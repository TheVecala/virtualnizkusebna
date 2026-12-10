(function () {
    'use strict';
    const button = document.querySelector('.standalone-options-open');
    if (!button) return;
    const drawer = document.getElementById(button.getAttribute('aria-controls'));
    const sidebar = document.querySelector('.standalone-options-sidebar');
    const controls = sidebar.querySelector('[data-standalone-options]');
    const slot = drawer.querySelector('.standalone-options-slot');
    const mobile = matchMedia('(max-width: 767px)');

    function placeControls() {
        const focused = document.activeElement;
        const wasOpen = drawer.open;
        if (!mobile.matches && wasOpen) {
            drawer.close();
            button.setAttribute('aria-expanded', 'false');
        }
        const target = mobile.matches ? slot : sidebar;
        if (controls.parentElement !== target) target.append(controls);
        if (!mobile.matches && wasOpen) {
            const firstControl = [...controls.querySelectorAll('button, select, input, summary')]
                .find(control => !control.disabled && control.getClientRects().length);
            (controls.contains(focused) ? focused : firstControl)?.focus();
        } else if (mobile.matches && controls.contains(focused)) {
            button.focus();
        }
    }

    mobile.addEventListener('change', placeControls);
    placeControls();
    button.addEventListener('click', () => {
        if (!mobile.matches || drawer.open) return;
        drawer.showModal();
        button.setAttribute('aria-expanded', 'true');
    });
    drawer.addEventListener('close', () => {
        if (drawer.open) return;
        button.setAttribute('aria-expanded', 'false');
        if (mobile.matches) button.focus();
    });
    drawer.addEventListener('click', event => {
        if (event.target !== drawer) return;
        const bounds = drawer.getBoundingClientRect();
        if (event.clientX > bounds.right || event.clientX < bounds.left ||
            event.clientY > bounds.bottom || event.clientY < bounds.top) drawer.close();
    });
})();
