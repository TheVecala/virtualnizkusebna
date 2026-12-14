/* A transport adapter supplies canPlay/currentTimeMs/playRange/pause. */
(function (root) {
    'use strict';
    let active = null, serial = 0;
    const notify = () => document.dispatchEvent(new Event('vz2:timestamp-playback'));
    function bounds(adapter, item) {
        const duration = adapter.durationMs?.();
        if (duration != null && item.start_ms >= duration) throw Error('Značka je mimo délku nahrávky.');
        return item.end_ms === null ? null : duration == null ? item.end_ms : Math.min(item.end_ms, duration);
    }
    const api = root.Vz2TimestampPlayback = {
        state: () => active,
        stop() { serial++; active = null; notify(); },
        async play(adapter, item, { repeat = false, owner = null, onError = () => {}, ticket = null } = {}) {
            if (repeat && item.end_ms === null) throw Error('Nejprve doplňte konec úseku.');
            api.stop(); const token = serial;
            root.Vz2TimestampStore.select({ recording_id: item.recording_id, item_id: item.id });
            const end = bounds(adapter, item);
            const start = adapter.playRange(item.start_ms, end, ticket);
            ticket = ticket || root.Vz2Playback?.current();
            await start;
            if (ticket && !ticket.current()) return;
            if (token !== serial || owner?.dead) return;
            const state = active = { adapter, item, owner, repeat, onError, ticket };
            // EOF can arrive before the next range timer tick.
            if (ticket) root.Vz2Playback.continueAtEnd(ticket, () => {
                if (active !== state || !state.repeat) return false;
                void repeatRange(state);
                return true;
            });
            notify();
        }
    };
    root.Vz2TimestampStore.subscribe(list => {
        if (!active || Number(list.recording_id) !== Number(active.item.recording_id)) return;
        const next = root.Vz2TimestampModel.items(list).find(i => i.id === active.item.id);
        if (!next || active.repeat && next.end_ms === null) api.stop();
        else active.item = next;
    });
    async function repeatRange(state) {
        if (state.busy || state.ticket && !state.ticket.current()) return;
        state.busy = true;
        try { await state.adapter.playRange(state.item.start_ms, bounds(state.adapter, state.item), state.ticket); }
        catch (e) {
            if (active === state && (!state.ticket || state.ticket.current())) {
                state.adapter.pause?.();
                api.stop();
                state.onError(e.message);
            }
        } finally { state.busy = false; }
    }
    setInterval(async () => {
        const state = active;
        if (state?.ticket && !state.ticket.current()) { api.stop(); return; }
        if (!state || state.busy || state.adapter.isLoading?.()) return;
        if (!state.adapter.canPlay()) { api.stop(); return; }
        let end;
        try { end = bounds(state.adapter, state.item); }
        catch (e) { api.stop(); state.onError(e.message); return; }
        if (end === null || state.adapter.currentTimeMs() < end) return;
        if (!state.repeat) { state.adapter.pause?.(); api.stop(); return; }
        await repeatRange(state);
    }, 25);
})(window);
