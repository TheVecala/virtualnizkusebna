/* One playback intent per document. Source lifetimes belong to the adapters. */
(function (root) {
    'use strict';
    if (root.Vz2Playback) return;
    const spaces = new Map(), elements = new WeakMap(), media = new WeakMap(), outputs = new WeakMap();
    const ownerListeners = new Set();
    let active = null, sequence = 0, revoked = false;

    function register(id, adapter) {
        const registry = typeof id === 'object' && id !== null ? elements : spaces;
        if (registry.has(id)) throw Error('Duplicate playback space');
        const instance = Symbol('playback');
        let disposed = false;
        function current() { return active?.ticket.instance === instance ? active.ticket : null; }
        function finish(ticket, reason) {
            if (!ticket || ticket !== current()) return;
            if (reason === 'ended' && (active.continueAtEnd?.() || !ticket.current())) return;
            const previous = active;
            active = null;
            previous.controller.abort();
        }
        function pause(reason = 'pause') {
            if (disposed) return;
            const previous = current() ? active : null;
            if (previous) active = null;
            try { adapter.pause(reason); }
            finally { previous?.controller.abort(); }
        }
        function request() {
            if (disposed || revoked) return null;
            const previous = active, controller = new AbortController();
            const ticket = {
                instance, sequence: ++sequence, signal: controller.signal,
                current: () => active?.ticket === ticket && !disposed
            };
            active = { ticket, controller, pause };
            try {
                // Silence the previous output before abort handlers can issue another Play.
                if (previous && previous.ticket.instance !== instance) previous.pause('interrupted');
            } catch (error) {
                finish(ticket);
                throw error;
            } finally { previous?.controller.abort(); }
            if (ticket.current()) ownerListeners.forEach(listener => listener(id, ticket));
            return ticket.current() ? ticket : null;
        }
        async function play(intent) {
            const ticket = request();
            if (!ticket) return 'cancelled';
            try {
                await adapter.start(intent, ticket);
                return ticket.current() ? 'started' : 'cancelled';
            } catch (error) {
                if (!ticket.current()) return 'cancelled';
                pause('failed');
                throw error;
            }
        }
        function dispose() {
            if (disposed) return;
            const previous = current() ? active : null;
            if (previous) active = null;
            disposed = true;
            registry.delete(id);
            try { adapter.pause('dispose'); }
            finally {
                previous?.controller.abort();
                adapter.destroy?.();
            }
        }
        const handle = { request, current, play, pause, finish, dispose };
        registry.set(id, handle);
        return handle;
    }

    // Only the owner may continue an earlier operation, including a URL swap.
    async function startMedia(audio, ticket) {
        if (!ticket?.current()) return false;
        const live = () => outputs.get(audio) === ticket && ticket.current();
        outputs.set(audio, ticket);
        try { await audio.play(); }
        catch (error) {
            if (!live()) return false;
            throw error;
        }
        if (!live() && !outputs.get(audio)?.current()) audio.pause();
        return live();
    }

    function forMedia(audio) {
        let handle = media.get(audio);
        if (handle) return handle;
        handle = register(audio, {
            pause: () => audio.pause(),
            async start(prepare, ticket) {
                if (prepare && await prepare(ticket) === false) {
                    handle.finish(ticket);
                    return;
                }
                await startMedia(audio, ticket);
            },
            destroy() { outputs.delete(audio); media.delete(audio); }
        });
        media.set(audio, handle);
        return handle;
    }

    // A native notification is never a new Play command.
    document.addEventListener('play', event => {
        const audio = event.target;
        if (audio instanceof HTMLAudioElement && !outputs.get(audio)?.current()) {
            audio.pause();
            event.stopImmediatePropagation();
        }
    }, true);
    document.addEventListener('pause', event => {
        const audio = event.target;
        if (audio instanceof HTMLAudioElement && audio.paused && !audio.ended &&
            !audio.dataset.sourceSwitching && outputs.get(audio)?.current()) {
            active.pause('native');
        }
    }, true);
    for (const name of ['ended', 'error']) document.addEventListener(name, event => {
        const audio = event.target, handle = media.get(audio);
        if (handle && (name === 'ended' ? audio.ended : audio.error)) handle.finish(outputs.get(audio), name);
    }, true);
    root.addEventListener('pagehide', () => active?.pause('pagehide'));
    root.Vz2Playback = {
        onOwnerChange(listener) {
            ownerListeners.add(listener);
            return () => ownerListeners.delete(listener);
        },
        register, forMedia, startMedia, sequence: () => sequence,
        revoke() { revoked = true; active?.pause('revoked'); },
        pauseActive: () => active?.pause('workspace'),
        detach: audio => outputs.delete(audio),
        continueAtEnd(ticket, predicate) {
            if (ticket?.current()) active.continueAtEnd = predicate;
        },
        current: () => active?.ticket || null,
        play: (audio, prepare) => forMedia(audio).play(prepare),
        pause(audio) { const handle = media.get(audio); if (handle) handle.pause(); else audio.pause(); },
        release(audio) { media.get(audio)?.dispose(); }
    };
})(window);
