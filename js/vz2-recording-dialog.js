// A file browser can supply just links and local actions. The catalogue also
// supplies editing controls and their existing permission checks.
window.Vz2RecordingDialog = {
    create({id, name, description, helpKey = 'recording_management'}) {
        const dialog = document.createElement('dialog');
        dialog.className = 'recording-actions-dialog audio-management';
        dialog.id = id;
        dialog.setAttribute('aria-labelledby', id + '-title');
        dialog.innerHTML = '<header><strong></strong><button type="button" class="modal-close" aria-label="Zavřít"><svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>';
        const header = dialog.firstElementChild, close = header.lastElementChild;
        header.firstElementChild.id = id + '-title';
        header.firstElementChild.textContent = name;
        if (description) dialog.append(description);
        const help = window.Vz2CardHelp?.createTrigger(helpKey);
        if (help) close.before(help);
        close.onclick = () => dialog.close();
        function group(label, tag = 'section') {
            const section = document.createElement(tag);
            section.setAttribute('aria-label', label);
            if (tag === 'details') {
                const toggle = document.createElement('summary');
                toggle.textContent = 'Další možnosti';
                section.append(toggle);
            }
            const actions = document.createElement('div');
            actions.className = 'management-actions';
            section.append(actions);
            dialog.append(section);
            return actions;
        }
        const work = group('Práce s nahrávkou');
        const access = group('Dostupnost a sdílení');
        const technical = group('Technická správa souboru', 'details');
        const danger = group('Odstranění');
        danger.parentNode.className = 'management-danger';
        function add(group, control, icon, label = control.textContent) {
            const symbol = document.createElement('i');
            symbol.className = icon === 'looper' ? 'action-looper' : 'ti ti-' + icon;
            symbol.setAttribute('aria-hidden', 'true');
            const caption = document.createElement('span');
            caption.textContent = label;
            control.replaceChildren(symbol, caption);
            group.append(control);
            return caption;
        }
        function open() {
            for (const actions of [work, access, technical, danger])
                actions.parentNode.hidden = !actions.querySelector(':scope > :not([hidden])');
            const details = technical.parentNode;
            const toggle = details.firstElementChild;
            toggle.hidden = true;
            details.open = true;
            dialog.showModal();
            if (dialog.scrollHeight > dialog.clientHeight || dialog.scrollWidth > dialog.clientWidth) {
                toggle.hidden = false;
                details.open = false;
            }
            dialog.scrollTop = 0;
            close.focus({preventScroll:true});
        }
        dialog.addEventListener('click', event => {
            const target = event.target.closest('.management-actions > :is(button,a)');
            if (target && !target.disabled && !target.hasAttribute('data-stay')) {
                dialog.close();
                if (technical.contains(target)) queueMicrotask(() => {
                    const child = document.querySelector('dialog[open]');
                    if (!child) return;
                    function restore() {
                        if (child.open) return child.addEventListener('close', restore, {once:true});
                        if (!document.querySelector('dialog[open]')) document.getElementById(id)?.openManagement();
                    }
                    child.addEventListener('close', restore, {once:true});
                });
            } else if (event.target === dialog) {
                const box = dialog.getBoundingClientRect();
                if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
            }
        }, true);
        dialog.openManagement = open;
        document.body.append(dialog);
        return {dialog, open, add, work, access, technical, danger};
    }
};
