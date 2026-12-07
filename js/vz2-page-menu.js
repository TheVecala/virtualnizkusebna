(function () {
    'use strict';
    const menu = document.querySelector('.standalone-menu');
    const toggle = menu.querySelector('summary');

    document.addEventListener('click', event => {
        if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || !menu.open) return;
        event.preventDefault();
        menu.open = false;
        toggle.focus();
    });
})();
