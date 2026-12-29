(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const names = { recordings: 'Nahrávky', lyrics: 'Text a akordy', tablature: 'Tabelatura', discussion: 'Diskuse' };
    const ids = Object.keys(names), prefix = window.VZ2.cachePrefix + 'layout:';
    const coarse = matchMedia('(pointer: coarse)'), hover = matchMedia('(hover: hover)');
    const touchAvailable = matchMedia('(any-pointer: coarse)');
    function measure(previous) {
        const width = document.documentElement.clientWidth, height = window.innerHeight;
        const touch = coarse.matches || (!hover.matches && (touchAvailable.matches || navigator.maxTouchPoints > 0));
        // A keyboard or browser toolbar can shrink the height without a rotation.
        if (previous && touch === previous.touch && width === previous.width &&
            document.activeElement?.matches('input, textarea, [contenteditable=true]')) return previous;
        const landscape = width > height;
        const phone = touch && Math.min(width, height) < 600;
        const mode = touch ? (phone ? 'mobile' : 'tablet')
            : width >= 1200 ? 'desktop' : width < 768 ? 'mobile' : 'tablet';
        const side = touch && (!phone || landscape);
        const rail = side ? Math.max(190, Math.min(350, Math.round(width / (phone ? 3 : 4)))) : 0;
        const limit = mode === 'desktop' ? 4 : mode === 'mobile' || (side && (!landscape || width - rail < 704)) ? 1 : 2;
        return { width, touch, mode, side, rail, limit };
    }
    let viewport = measure();
    const drawer = () => viewport.mode === 'mobile' && !viewport.side;
    const fixedSidebar = () => viewport.mode === 'desktop' || viewport.side;
    function read(key, fallback, valid) {
        try { const value = JSON.parse(localStorage.getItem(prefix + key)); return valid(value) ? value : fallback; }
        catch (_) { return fallback; }
    }
    const validId = id => ids.includes(id);
    const validSet = a => Array.isArray(a) && a.length > 0 && a.length <= 4 && a.every(validId) && new Set(a).size === a.length;
    let ideasOpen = false, activeWorkspace = 'songs', fullscreenPanel = null, collectionKind = 'song';
    let ideaSection = read('ideas:section', 'write', value => ['write', 'draw', 'speak'].includes(value));
    const isCollection = () => ['songs', 'rehearsals'].includes(activeWorkspace);
    const availableIds = () => ids;
    const panelName = id => collectionKind === 'rehearsal' && id === 'lyrics' ? 'Zápis ze zkoušky'
        : collectionKind === 'rehearsal' && id === 'tablature' ? 'Časové značky' : names[id];
    const surfaces = new Map([...document.querySelectorAll('[data-workspace]')].map(panel => [panel.dataset.workspace, panel]));
    const isAuxiliaryWorkspace = key => key !== 'panels' && surfaces.has(key);
    const fullscreenHandlers = new WeakMap();
    const player = $('player-shell'), workspace = $('workspace');
    const sidebar = $('sidebar-slot'), catalogDialog = $('catalog-dialog'), dialogSlot = $('catalog-dialog-slot');
    const catalogOpeners = [$('catalog-picker'), $('sidebar-open')];
    const playerPositions = player.querySelectorAll('.player-position-button');
    let playerPosition = workspace.dataset.playerPosition;
    let coveredPanel = null;
    function setPanelFullscreen(panel) {
        const previous = fullscreenPanel;
        if (previous === panel) panel = null;
        if (previous === player) {
            if (!panel) panel = coveredPanel;
            coveredPanel = null;
        } else if (panel === player && viewport.side) {
            coveredPanel = previous;
        }
        if (fullscreenPanel) {
            fullscreenPanel.classList.remove('panel-fullscreen');
            updateFullscreenButton(fullscreenPanel, false);
            fullscreenHandlers.get(fullscreenPanel)?.exit?.();
        }
        fullscreenPanel = panel;
        if (panel) {
            document.querySelectorAll('#looper-options[open], .shell-menu[open], .actions-menu[open], .collection-menu[open]').forEach(menu => menu.open = false);
            panel.classList.add('panel-fullscreen');
            updateFullscreenButton(panel, true);
            fullscreenHandlers.get(panel)?.enter?.();
        }
        apply();
        if (document.querySelector('dialog[open]') || document.body.classList.contains('mix-workspace')) return;
        if (panel === player && viewport.side && (!player.contains(document.activeElement) ||
            !document.activeElement.getClientRects().length)) $('player-fullscreen').focus({ preventScroll: true });
        if (previous === player && viewport.side) {
            const target = panel?.querySelector('.panel-fullscreen-button') || $('player-collapse');
            target.focus({ preventScroll: true });
        }
    }
    function updateFullscreenButton(panel, active) {
        const control = panel.querySelector('.panel-fullscreen-button');
        if (!control) return;
        const label = active ? 'Ukončit celou obrazovku' : 'Celá obrazovka';
        const name = panel.getAttribute('aria-label') || $(panel.getAttribute('aria-labelledby'))?.textContent;
        control.setAttribute('aria-label', name ? label + ': ' + name : label);
        control.setAttribute('aria-pressed', String(active));
        control.title = label;
        control.firstElementChild.className = active ? 'ti ti-arrow-left' : 'ti ti-maximize';
        control.classList.toggle('workspace-back', active);
    }
    function addFullscreenButton(panel) {
        const header = panel.querySelector(':scope > .panel-header, :scope > .player-header, :scope > #pl-player .pl-playlist-heading');
        if (!header) return;
        const existing = header.querySelector('.panel-fullscreen-button');
        if (existing?.dataset.fullscreenBound) return existing;
        const control = existing || document.createElement('button');
        control.type = 'button'; control.className = 'panel-fullscreen-button';
        const icon = document.createElement('i'); icon.className = 'ti ti-maximize'; icon.setAttribute('aria-hidden', 'true');
        if (!existing) control.append(icon);
        control.dataset.fullscreenBound = 'true';
        control.addEventListener('click', () => {
            setPanelFullscreen(panel);
            if (control.getClientRects().length) control.focus({ preventScroll:true });
        });
        if (!existing) {
            header.append(control);
        }
        updateFullscreenButton(panel, false);
        return control;
    }
    function addPanelControls(panel, key) {
        const fullscreen = addFullscreenButton(panel);
        const reload = document.createElement('button');
        reload.id = key + '-reload';
        reload.type = 'button';
        reload.className = 'panel-refresh-button';
        reload.title = 'Obnovit data';
        reload.setAttribute('aria-label', reload.title);
        reload.innerHTML = '<svg class="section-icon" aria-hidden="true"><use href="#section-icon-refresh"/></svg>';
        const group = document.createElement('div');
        group.className = 'panel-view-controls';
        fullscreen.before(group);
        group.append(reload, fullscreen);
        if (key === 'history') fullscreen.before($('history-orientation'));
        return group;
    }
    const states = {
        song: {
            desktop: read('song:desktop', read('desktop', ids.slice(0, 3), validSet), validSet),
            tablet: read('song:tablet', read('tablet', ['recordings', 'lyrics'], a => validSet(a) && a.length <= 2), a => validSet(a) && a.length <= 2),
            mobile: read('song:mobile', read('mobile', 'recordings', validId), validId)
        },
        rehearsal: {
            desktop: read('rehearsal:desktop', ['recordings', 'lyrics', 'tablature', 'discussion'], validSet),
            tablet: read('rehearsal:tablet', ['recordings', 'lyrics'], a => validSet(a) && a.length <= 2),
            mobile: read('rehearsal:mobile', 'recordings', validId)
        }
    };
    let state = states.song;
    function save(mode) { try { localStorage.setItem(prefix + collectionKind + ':' + mode, JSON.stringify(state[mode])); } catch (_) { /* Keep the in-memory choice. */ } }
    function visiblePanels() {
        const { mode, limit } = viewport;
        const selected = mode === 'mobile' ? [state.mobile] : state[mode];
        const shown = limit === 1 && mode === 'tablet' ? [state.last || selected[0]] : selected.slice();
        const full = fullscreenPanel?.dataset.panel;
        if (full && !shown.includes(full)) shown.splice(0, 1, full);
        return shown;
    }
    function chooseTablet(id) {
        const pair = state.tablet;
        if (!pair.includes(id)) {
            if (viewport.limit === 1) pair[Math.max(0, pair.indexOf(state.last))] = id;
            else if (pair.length < 2) pair.push(id);
            else pair[pair[0] === (state.last || pair[0]) ? 1 : 0] = id;
        } else if (viewport.limit === 2 && pair.length > 1) {
            pair.splice(pair.indexOf(id), 1);
        }
        state.last = pair.includes(id) ? id : pair[0];
        save('tablet');
    }
    function rememberPanel(event) {
        const id = event.target.closest('#content-area > [data-panel]')?.dataset.panel;
        if (viewport.mode === 'tablet' && state.tablet.includes(id)) state.last = id;
    }
    document.addEventListener('focusin', rememberPanel);
    document.addEventListener('pointerdown', rememberPanel);
    function setCatalogExpanded(open) {
        catalogOpeners.forEach(control => control.setAttribute('aria-expanded', String(open)));
    }
    function closeCatalog() {
        if (catalogDialog.open) catalogDialog.close();
        setCatalogExpanded(false);
    }
    function placeCatalog() {
        if (!catalogDialog.open || drawer()) return;
        const anchor = $('catalog-picker').getBoundingClientRect();
        const viewportTop = window.visualViewport?.offsetTop || 0;
        const height = window.visualViewport?.height || innerHeight;
        const lower = viewportTop + height - 8;
        const top = Math.max(viewportTop + 8, Math.min(anchor.bottom + 6, lower - 120));
        const available = Math.max(40, lower - top);
        catalogDialog.style.setProperty('--catalog-top', top + 'px');
        catalogDialog.style.setProperty('--catalog-height', available + 'px');
        catalogDialog.style.setProperty('--catalog-left', Math.max(8, Math.min(anchor.left, innerWidth - 428)) + 'px');
    }
    function openCatalog() {
        if (fixedSidebar() || (!drawer() && !isCollection())) return;
        if (catalogDialog.open) { closeCatalog(); return; }
        catalogDialog.showModal();
        setCatalogExpanded(true);
        placeCatalog();
        const focus = drawer() ? $('sidebar-close')
            : $('collections').querySelector('.collection > button') || $('create-collection-open') || $('catalog-close');
        focus.focus({ preventScroll: true });
    }
    function moveControls(id, slot) {
        const control = $(id), target = $(slot);
        if (control && control.parentElement !== target) target.append(control);
    }
    function selectSidebarTab(tabList, selected) {
        for (const tab of tabList.querySelectorAll('[role=tab]')) {
            const active = tab === selected;
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
            $(tab.getAttribute('aria-controls')).hidden = !active;
        }
        $('tool-sidebar-slot').scrollTop = 0;
    }
    function setSidebarTabs(tabList, enabled) {
        for (const tab of tabList.querySelectorAll('[role=tab]')) {
            const panel = $(tab.getAttribute('aria-controls'));
            if (enabled) {
                panel.setAttribute('role', 'tabpanel');
                panel.setAttribute('aria-labelledby', tab.id);
            } else {
                panel.removeAttribute('role');
                panel.removeAttribute('aria-labelledby');
                panel.hidden = false;
            }
        }
        if (enabled) selectSidebarTab(tabList, tabList.querySelector('[aria-selected=true]'));
        tabList.hidden = !enabled;
    }
    function placeSegmentsControls(inSidebar) {
        moveControls('segments-controls', inSidebar ? 'tool-sidebar-slot' : 'segments-controls-slot');
        const tabs = $('segments-tabs');
        if (tabs.hidden === !inSidebar) return;
        const recordings = $('segments-recordings-pane'), settings = $('segments-settings-pane');
        const toolbar = $('segments-toolbar'), options = $('segments-display-options');
        if (inSidebar) settings.append(toolbar, options);
        else {
            recordings.before(toolbar);
            recordings.after(options);
        }
        setSidebarTabs(tabs, inSidebar);
        if (!inSidebar) settings.hidden = true;
    }
    function placeOverviewControls(inSidebar) {
        moveControls('overview-controls', inSidebar ? 'tool-sidebar-slot' : 'overview-controls-slot');
        const tabs = $('overview-tabs');
        if (tabs.hidden === !inSidebar) return;
        $('overview-filters').open = inSidebar;
        setSidebarTabs(tabs, inSidebar);
    }
    function placeSidebar(landscapePhone, narrow) {
        if (drawer() && sidebar.parentElement !== dialogSlot) {
            closeCatalog();
            dialogSlot.append(sidebar);
        } else if (!drawer() && sidebar.parentElement === dialogSlot) {
            closeCatalog();
            workspace.before(sidebar);
        }
        const asideSlot = fixedSidebar() || drawer() ? sidebar : dialogSlot;
        if ($('sidebar').parentElement !== asideSlot) {
            closeCatalog();
            asideSlot.append($('sidebar'));
        }
        sidebar.hidden = !fixedSidebar() && !drawer();
        const catalogHeader = $('catalog-heading-mobile').parentElement;
        if (drawer() && catalogHeader.parentElement !== $('sidebar-drawer-header')) $('sidebar-close').before(catalogHeader);
        else if (!drawer() && catalogHeader.parentElement !== $('sidebar')) $('sidebar').prepend(catalogHeader);
        const navigation = $('workspace-navigation');
        if (fixedSidebar() || drawer()) {
            const menu = document.querySelector('.shell-menu > nav');
            const slot = drawer() ? $('mobile-dock') : narrow ? menu
                : landscapePhone ? sidebar.parentElement : sidebar;
            if (navigation.parentElement !== slot) slot.prepend(navigation);
        } else if (navigation.parentElement !== $('topbar')) {
            document.querySelector('.topbar-account').before(navigation);
        }
    }
    function updatePlayerPosition() {
        const full = fullscreenPanel === player;
        const position = viewport.mode === 'desktop' ? playerPosition : 'bottom';
        if (workspace.dataset.playerPosition !== position) workspace.dataset.playerPosition = position;
        updateFullscreenButton(player, full);
        playerPositions.forEach(button => button.setAttribute('aria-pressed',
            String(!full && button.dataset.playerPosition === workspace.dataset.playerPosition)));
    }
    function apply() {
        if (fixedSidebar() && catalogDialog.open) closeCatalog();
        const current = viewport.mode, shown = visiblePanels(), collection = isCollection();
        $('panel-lyrics').setAttribute('aria-label', panelName('lyrics'));
        $('panel-lyrics').querySelector('.panel-header h2').textContent = panelName('lyrics');
        $('panel-tablature').setAttribute('aria-label', panelName('tablature'));
        $('panel-tablature').querySelector('.panel-header h2').textContent = panelName('tablature');
        $('lyrics-help').hidden = $('songmap-help').hidden = collectionKind === 'rehearsal';
        window.Vz2CardHelp?.labelContext($('collection-help'), collectionKind === 'rehearsal' ? 'rehearsals' : 'songs');
        updateFullscreenButton($('panel-lyrics'), fullscreenPanel === $('panel-lyrics'));
        updateFullscreenButton($('panel-tablature'), fullscreenPanel === $('panel-tablature'));
        document.querySelectorAll('[data-desktop-panel="lyrics"], [data-mobile-panel="lyrics"]').forEach(control => {
            const label = collectionKind === 'rehearsal' ? 'Zápis' : 'Text';
            const text = control.querySelector('.section-button-label');
            if (text) text.textContent = label;
            control.setAttribute('aria-label', panelName('lyrics'));
            control.title = panelName('lyrics');
        });
        document.querySelectorAll('[data-desktop-panel="tablature"], [data-mobile-panel="tablature"]').forEach(control => {
            const label = collectionKind === 'rehearsal' ? 'Značky' : 'Tabelatura';
            const text = control.querySelector('.section-button-label');
            if (text) text.textContent = label;
            control.setAttribute('aria-label', panelName('tablature'));
            control.title = panelName('tablature');
        });
        if (fullscreenPanel && fullscreenPanel !== player) {
            const surface = fullscreenPanel.closest('[data-workspace]')?.dataset.workspace;
            if ((surface === 'panels' ? !collection : surface !== activeWorkspace) ||
                (fullscreenPanel.dataset.panel && !shown.includes(fullscreenPanel.dataset.panel))) setPanelFullscreen(null);
        }
        document.body.dataset.layout = current;
        document.body.toggleAttribute('data-side', viewport.side);
        document.body.toggleAttribute('data-touch', viewport.touch);
        document.body.style.setProperty('--rail-width', viewport.rail + 'px');
        document.body.dataset.workspace = activeWorkspace;
        document.body.dataset.collectionKind = collectionKind;
        surfaces.forEach((panel, key) => panel.hidden = key === 'panels' ? !collection : key !== activeWorkspace);
        const landscapePhone = viewport.side && current === 'mobile';
        const inlineTitle = landscapePhone && shown.includes('recordings');
        $('collection-header').hidden = !collection || inlineTitle;
        $('desktop-panels').hidden = !collection || drawer();
        $('sidebar').hidden = !collection;
        $('pl-sidebar').hidden = activeWorkspace !== 'playlists';
        $('song-workspace').setAttribute('aria-label', collectionKind === 'rehearsal' ? 'Pracovní plocha zkoušky' : 'Pracovní plocha skladby');
        syncNavigation();
        const label = collectionKind === 'rehearsal' ? 'Zkoušky' : 'Skladby';
        $('catalog-heading').textContent = $('collection-kind-label').textContent = label;
        const surface = surfaces.get(activeWorkspace);
        $('catalog-heading-mobile').textContent = collection ? label : $(surface.getAttribute('aria-labelledby')).textContent;
        const create = $('create-collection-open');
        if (create) create.hidden = !collection;
        const opener = $('sidebar-open');
        const heading = collection ? document.querySelector('.collection-heading-row')
            : surface.querySelector('.workspace-header, .pl-playlist-heading');
        opener.hidden = ideasOpen;
        if (!ideasOpen && opener.parentElement !== heading) heading.prepend(opener);
        $('collection-kind-inline').textContent = collectionKind === 'rehearsal' ? 'Zkouška:' : 'Skladba:';
        $('collection-kind-icon').className = 'punk ' + (collectionKind === 'rehearsal' ? 'punk-zkousky' : 'punk-skladby');
        catalogDialog.setAttribute('aria-label', drawer() ? 'Levý panel' : label);
        const picker = $('catalog-picker'), titleName = $('collection-title-name');
        picker.title = collectionKind === 'rehearsal' ? 'Vybrat zkoušku' : 'Vybrat skladbu';
        picker.hidden = fixedSidebar();
        if (fixedSidebar() && titleName.parentElement === picker) picker.before(titleName);
        else if (!fixedSidebar() && titleName.parentElement !== picker) picker.querySelector('.catalog-chevron').before(titleName);
        const mobilePanels = $('mobile-panels');
        mobilePanels.hidden = !collection || !drawer();
        $('mobile-sections-dock').hidden = mobilePanels.hidden;
        const collectionHeader = $('collection-header');
        const collectionHeading = $('collection-title').closest('.workspace-heading');
        const narrow = landscapePhone && viewport.width < 720;
        document.body.toggleAttribute('data-nav-strip', landscapePhone && !narrow);
        placeSidebar(landscapePhone, narrow);
        const activePanel = $('panel-' + state.mobile);
        const activeHeader = activePanel.querySelector('.panel-header');
        const panelButtons = $('desktop-panels');
        // On small landscape phones keep the collection name and its actions
        // above the catalogue so the panel switcher never crowds out controls.
        const headingSlot = collection && narrow && fullscreenPanel !== activePanel ? sidebar
            : collection && (drawer() || inlineTitle) ? activeHeader : collectionHeader;
        if (collectionHeading.parentElement !== headingSlot) headingSlot.prepend(collectionHeading);
        if (landscapePhone && collection) {
            const target = inlineTitle ? activeHeader : collectionHeader;
            if (panelButtons.parentElement !== target) target.append(panelButtons);
        } else if (viewport.side && !landscapePhone) {
            if (panelButtons.parentElement !== sidebar) $('workspace-navigation').after(panelButtons);
        } else if (panelButtons.parentElement !== collectionHeader) collectionHeader.append(panelButtons);
        // Keep the live player in its original parent. Only the status text moves.
        const notices = $('workspace-notices');
        const status = $('readonly-status');
        const statusSlot = landscapePhone ? document.querySelector('.topbar-account') : notices;
        if (status && status.parentElement !== statusSlot) statusSlot.append(status);
        if (viewport.side && notices.parentElement === workspace) $('workspace-frame').prepend(notices);
        else if (!viewport.side && notices.parentElement !== workspace) player.before(notices);
        updatePlayerPosition();
        const historyInSidebar = (fixedSidebar() || drawer()) && fullscreenPanel !== $('history-workspace');
        const historySlot = historyInSidebar ? 'history-sidebar-slot' : 'history-controls-slot';
        if ($('history-controls').parentElement !== $(historySlot)) {
            moveControls('history-controls', historySlot);
            $('history-filter').open = historyInSidebar;
        }
        $('history-sidebar-slot').hidden = !historyInSidebar || activeWorkspace !== 'history';
        const toolInSidebar = (fixedSidebar() || drawer()) && ['segments', 'overview'].includes(activeWorkspace)
            && fullscreenPanel !== surfaces.get(activeWorkspace);
        placeSegmentsControls(toolInSidebar && activeWorkspace === 'segments');
        placeOverviewControls(toolInSidebar && activeWorkspace === 'overview');
        $('tool-sidebar-slot').hidden = !toolInSidebar;
        document.querySelectorAll('[data-idea-section]').forEach(control => control.setAttribute('aria-pressed', String(control.dataset.ideaSection === ideaSection)));
        document.querySelectorAll('[data-idea-panel]').forEach(panel => panel.hidden = panel.dataset.ideaPanel !== ideaSection);
        ids.forEach(id => {
            const panel = $('panel-' + id);
            panel.hidden = !shown.includes(id) || !availableIds().includes(id);
            panel.style.order = String(current === 'tablet' ? shown.indexOf(id) : ids.indexOf(id));
        });
        document.querySelectorAll('[data-desktop-panel]').forEach(b => {
            const selected = shown.includes(b.dataset.desktopPanel);
            b.setAttribute('aria-pressed', String(selected));
            b.disabled = selected && shown.length === 1;
        });
        document.querySelectorAll('[data-mobile-panel]').forEach(b => {
            b.hidden = !availableIds().includes(b.dataset.mobilePanel);
            b.setAttribute('aria-pressed', String(b.dataset.mobilePanel === state.mobile));
        });
        placeCatalog();
    }
    playerPositions.forEach(button => button.addEventListener('click', () => {
        playerPosition = button.dataset.playerPosition;
        if (fullscreenPanel === player) setPanelFullscreen(null);
        else updatePlayerPosition();
    }));
    ids.forEach(id => addPanelControls($('panel-' + id), id));
    document.querySelectorAll('[data-desktop-panel]').forEach(b => b.addEventListener('click', async () => {
        const id = b.dataset.desktopPanel;
        if (viewport.mode === 'tablet') { chooseTablet(id); apply(); return; }
        if (viewport.mode === 'mobile') { state.mobile = id; save('mobile'); apply(); return; }
        if (state.desktop.includes(id)) { if (state.desktop.length > 1) state.desktop = state.desktop.filter(x => x !== id); }
        else state.desktop.push(id);
        save('desktop'); apply();
    }));
    document.querySelectorAll('[data-mobile-panel]').forEach(b => b.addEventListener('click', async () => {
        state.mobile = b.dataset.mobilePanel; save('mobile'); apply();
        b.focus({ preventScroll: true });
    }));
    catalogOpeners.forEach(control => control.addEventListener('click', openCatalog));
    $('catalog-close').addEventListener('click', closeCatalog);
    $('sidebar-close').addEventListener('click', closeCatalog);
    for (const tabList of document.querySelectorAll('.sidebar-tabs')) {
        const tabs = [...tabList.querySelectorAll('[role=tab]')];
        tabs.forEach((tab, index) => {
            tab.addEventListener('click', () => selectSidebarTab(tabList, tab));
            tab.addEventListener('keydown', e => {
                let target;
                if (e.key === 'Home') target = tabs[0];
                else if (e.key === 'End') target = tabs.at(-1);
                else if (e.key === 'ArrowLeft') target = tabs[(index + tabs.length - 1) % tabs.length];
                else if (e.key === 'ArrowRight') target = tabs[(index + 1) % tabs.length];
                else return;
                e.preventDefault();
                selectSidebarTab(tabList, target);
                target.focus({ preventScroll: true });
            });
        });
    }
    catalogDialog.addEventListener('click', e => {
        if (e.target !== catalogDialog) return;
        const rect = e.target.getBoundingClientRect();
        if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) closeCatalog();
    });
    catalogDialog.addEventListener('close', () => { if (!catalogDialog.open) setCatalogExpanded(false); });
    $('create-collection-open')?.addEventListener('click', () => {
        const rehearsal = collectionKind === 'rehearsal';
        $('create-collection-title').textContent = rehearsal ? 'Nová zkouška' : 'Nová skladba';
        $('create-collection').querySelector('.edit-error').textContent = '';
        $('create-collection-dialog').showModal();
    });
    $('create-collection-cancel')?.addEventListener('click', () => $('create-collection-dialog').close());
    document.querySelectorAll('[data-close-utility]').forEach(b => b.addEventListener('click', () => {
        $(b.dataset.closeUtility).hidden = true;
        $(b.dataset.closeUtility === 'activity' ? 'show-log' : 'show-offline')?.focus();
    }));
    const shellMenu = document.querySelector('.shell-menu');
    const pages = shellMenu.querySelector('.shell-pages');
    $('shell-pages-back').onclick = event => {
        event.stopPropagation();
        pages.open = false;
        pages.querySelector('summary').focus();
    };
    shellMenu.addEventListener('toggle', () => { if (!shellMenu.open) pages.open = false; });
    shellMenu.addEventListener('click', e => {
        if (e.target.closest('button,a')) shellMenu.open = false;
        if (!pages.contains(e.target)) pages.open = false;
    });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || !shellMenu.open) return;
        const target = pages.open ? pages : shellMenu;
        target.open = false;
        target.querySelector('summary').focus();
    });
    document.addEventListener('click', e => { if (!shellMenu.contains(e.target)) shellMenu.open = false; });
    const menuSelector = '.actions-menu, .collection-menu';
    function placeCollectionMenu(menu) {
        const popover = menu.querySelector('.collection-menu-popover');
        if (!popover || !menu.open) return;
        const anchor = menu.querySelector('summary').getBoundingClientRect();
        const width = popover.getBoundingClientRect().width;
        const viewportTop = window.visualViewport?.offsetTop || 0;
        const viewportBottom = viewportTop + (window.visualViewport?.height || innerHeight);
        const panel = menu.closest('dialog')?.getBoundingClientRect();
        const upper = Math.max(viewportTop + 8, panel ? panel.top + 8 : viewportTop + 8);
        const lower = Math.min(viewportBottom - 8, panel ? panel.bottom - 8 : viewportBottom - 8);
        popover.style.maxHeight = Math.max(80, lower - upper) + 'px';
        const height = popover.getBoundingClientRect().height;
        const left = Math.max(8, Math.min(anchor.right - width, innerWidth - width - 8));
        const below = anchor.bottom + 6;
        const above = anchor.top - height - 6;
        let top = Math.max(upper, Math.min(anchor.top, lower - height));
        if (below + height <= lower) top = below;
        else if (above >= upper) top = above;
        popover.style.left = left + 'px';
        popover.style.top = top + 'px';
    }
    document.addEventListener('toggle', e => {
        if (!e.target.matches(menuSelector) || !e.target.open) return;
        document.querySelectorAll(menuSelector).forEach(menu => { if (menu !== e.target) menu.open = false; });
        if (e.target.matches('.collection-menu')) placeCollectionMenu(e.target);
    }, true);
    $('collections').addEventListener('scroll', () => {
        document.querySelectorAll('.collection-menu[open]').forEach(menu => menu.open = false);
    });
    window.addEventListener('resize', () => {
        document.querySelectorAll('.collection-menu[open]').forEach(placeCollectionMenu);
    });
    window.visualViewport?.addEventListener('resize', () => {
        document.querySelectorAll('.collection-menu[open]').forEach(placeCollectionMenu);
    });
    catalogDialog.addEventListener('animationend', () => {
        document.querySelectorAll('.collection-menu[open]').forEach(placeCollectionMenu);
    });
    document.addEventListener('click', e => {
        document.querySelectorAll(menuSelector).forEach(menu => { if (!menu.contains(e.target)) menu.open = false; });
    });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || document.querySelector('dialog[open]') || document.querySelector('.player-fullscreen')) return;
        const menu = document.querySelector('.actions-menu[open], .collection-menu[open]');
        if (menu) { menu.open = false; menu.querySelector('summary').focus(); e.preventDefault(); }
    });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || e.defaultPrevented || !fullscreenPanel || document.querySelector('dialog[open], body.mix-workspace')) return;
        const menu = fullscreenPanel.querySelector('details[open]:not(.vz2-timestamps, #segments-sources)');
        if (menu) { menu.open = false; menu.querySelector('summary').focus(); e.preventDefault(); return; }
        const control = fullscreenPanel.querySelector('.panel-fullscreen-button');
        const leavingSidePlayer = fullscreenPanel === player && viewport.side;
        setPanelFullscreen(null);
        if (!leavingSidePlayer) control.focus({ preventScroll: true });
        e.preventDefault();
    });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Tab' || !fullscreenPanel || document.querySelector('dialog[open], body.mix-workspace')) return;
        const controls = [...fullscreenPanel.querySelectorAll('button, input, select, textarea, a[href], summary, [tabindex]')]
            .filter(control => !control.disabled && control.tabIndex >= 0 && control.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (e.shiftKey && document.activeElement === first) { last?.focus(); e.preventDefault(); }
        else if (!e.shiftKey && document.activeElement === last) { first?.focus(); e.preventDefault(); }
    });
    let scheduled = false;
    function scheduleLayout() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => {
            scheduled = false;
            const next = measure(viewport);
            if (next.mode === viewport.mode && next.side === viewport.side && next.limit === viewport.limit &&
                next.rail === viewport.rail && next.touch === viewport.touch) { viewport = next; return; }
            const focus = document.activeElement;
            viewport = next;
            apply();
            document.dispatchEvent(new CustomEvent('vz2:layout-changed'));
            if (focus !== document.body && document.activeElement === document.body && focus.getClientRects().length)
                focus.focus({ preventScroll:true });
        });
    }
    for (const media of [coarse, hover, touchAvailable]) media.addEventListener('change', scheduleLayout);
    window.addEventListener('resize', scheduleLayout);
    window.visualViewport?.addEventListener('resize', scheduleLayout);
    function showWorkspace(key) {
        if (key === 'panels') key = collectionKind === 'rehearsal' ? 'rehearsals' : 'songs';
        if (!['songs', 'rehearsals'].includes(key) && !isAuxiliaryWorkspace(key)) return;
        const changed = key !== activeWorkspace;
        if (changed) coveredPanel = null;
        activeWorkspace = key; ideasOpen = key === 'ideas';
        if (changed || !drawer()) closeCatalog();
        apply();
        if (changed) document.dispatchEvent(new CustomEvent('vz2:workspace-changed', { detail: { workspace: key } }));
    }
    function syncNavigation() {
        const current = document.body.classList.contains('mix-workspace') ? 'mixer' : activeWorkspace;
        document.querySelectorAll('[data-workspace-target]').forEach(control =>
            control.setAttribute('aria-pressed', String(control.dataset.workspaceTarget === current)));
    }
    function requestWorkspace(workspace, collapsePlayer = false) {
        document.dispatchEvent(new CustomEvent('vz2:workspace-request', { detail: { workspace, collapsePlayer } }));
    }
    function hideIdeas() { requestWorkspace(collectionKind === 'rehearsal' ? 'rehearsals' : 'songs'); }
    document.querySelectorAll('[data-workspace-target]').forEach(control => control.addEventListener('click', () => {
        const workspace = control.dataset.workspaceTarget;
        if (workspace !== 'mixer') requestWorkspace(workspace, workspace !== 'ideas');
    }));
    document.querySelectorAll('[data-idea-section]').forEach(control => control.addEventListener('click', () => {
        ideaSection = control.dataset.ideaSection;
        try { localStorage.setItem(prefix + 'ideas:section', JSON.stringify(ideaSection)); } catch (_) { /* Keep the in-memory choice. */ }
        apply();
    }));
    window.addEventListener('resize', placeCatalog);
    window.visualViewport?.addEventListener('resize', placeCatalog);
    for (const key of ['history', 'ideas', 'segments', 'overview']) addPanelControls(surfaces.get(key), key);
    window.Vz2Layout = {
        syncNavigation, closeCatalog, hideIdeas, showWorkspace, isAuxiliaryWorkspace, updatePlayerPosition,
        getWorkspace: () => activeWorkspace,
        usesSidePanel: () => viewport.side,
        maximizePlayer() { if (fullscreenPanel !== player) setPanelFullscreen(player); },
        setCollectionKind(kind) { collectionKind = kind === 'rehearsal' ? 'rehearsal' : 'song'; state = states[collectionKind]; apply(); },
        registerFullscreen(panel, handlers = {}) { fullscreenHandlers.set(panel, handlers); addFullscreenButton(panel); },
        exitFullscreen(panel) { if (fullscreenPanel === panel) setPanelFullscreen(null); },
        showIdeas() { showWorkspace('ideas'); },
        revealRecording() { window.Vz2Layout.revealPanel('recordings'); },
        revealPanel(id) {
            if (!ids.includes(id)) return;
            if (fixedSidebar() && fullscreenPanel === player) {
                coveredPanel = null;
                setPanelFullscreen(null);
            }
            showWorkspace(collectionKind === 'rehearsal' ? 'rehearsals' : 'songs');
            const current = viewport.mode;
            if (current === 'mobile') state.mobile = id;
            else if (!state[current].includes(id)) {
                if (current === 'tablet') state.tablet[0] = id; else state.desktop.push(id);
            }
            if (current === 'tablet') state.last = id;
            save(current); apply();
        }
    };
    addFullscreenButton(surfaces.get('playlists'));
    apply();
}());
