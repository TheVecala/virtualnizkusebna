(function (root) {
    'use strict';
    const M = root.Vz2SegmentsModel;
    const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
    const rangeText = s => M.format(s.start_ms) + (s.end_ms === null ? (s.status === 'open' ? ' · doplnit konec' : ' · bod') : ' – ' + M.format(s.end_ms));
    // Embeddable view: receives data, reports selections; owns neither fetch nor playback.
    function mount(host, config = {}) {
        let models = [], options = { color: 'type', scale: 'shared', wave: false, labels: true, compact: false, zoom: 1, takes: true, passages: true, notes: true, ...config.options };
        let selected = null, playhead = null, draftRange = null, viewportRange = root.Vz2Timeline.clamp({ start: 0, end: 1 / Math.max(1, options.zoom) });
        const content = el('div', undefined, 'segment-content'); host.append(content);
        const waves = new Map();
        host.classList.add('segment-panel');
        function choose(model, s, notify = true) {
            selected = { recording_id: model.id, segment: s };
            host.querySelectorAll('[data-segment-id]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.segmentId === s.id && b.dataset.recordingId === String(model.id))));
            if (notify) config.onSelect?.({ ...selected, recording: model.recording });
        }
        function segment(model, s, view) {
            const b = el('button', undefined, 'segment-item ' + (s.end_ms === null ? 'segment-point' : 'segment-range') + ' segment-' + (s.kind === 'recording' ? 'whole' : s.kind));
            if (config.matchesPick?.(model, s)) b.classList.add('is-picked');
            b.type = 'button'; b.dataset.segmentId = s.id; b.dataset.recordingId = model.id;
            const title = root.Vz2TimestampModel.timelineLabel(s) + ' · ' + rangeText(s) + (s.boundary === 'open' ? ' · chybí konec' : '');
            b.title = title; b.setAttribute('aria-label', title);
            b.setAttribute('aria-pressed', String(String(selected?.recording_id) === String(model.id) && selected?.segment.id === s.id));
            const start = Math.max(view.start, s.start_ms), span = view.end - view.start;
            b.style.left = ((start - view.start) / span * 100) + '%';
            if ((start - view.start) / span > .8) b.classList.add('segment-near-end');
            if (s.end_ms !== null) b.style.width = ((Math.min(view.end, s.end_ms) - start) / span * 100) + '%';
            b.style.setProperty('--segment-color', M.color(s, model.id, options.color));
            const label = el('span', root.Vz2TimestampModel.timelineLabel(s), 'segment-label'); label.hidden = !options.labels; b.append(label);
            b.onclick = () => choose(model, s);
            b.ondblclick = () => config.onActivate?.({ recording_id: model.id, recording: model.recording, segment: s });
            return b;
        }
        function renderWave(model, plot, view) {
            const data = waves.get(String(model.id));
            if (!options.wave) return;
            if (!data?.peaks?.length) {
                const message = el('span', data?.message || 'Křivka není načtená', 'segment-wave-message');
                if (data?.retry) {
                    const retry = el('button', 'Zkusit znovu');
                    retry.type = 'button';
                    retry.onclick = e => { e.stopPropagation(); data.retry(); };
                    message.append(' ', retry);
                }
                plot.prepend(message);
                return;
            }
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.classList.add('segment-wave'); svg.setAttribute('viewBox', '0 0 1000 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
            svg.style.width = '100%';
            const path = document.createElementNS(svg.namespaceURI, 'path');
            path.setAttribute('d', data.peaks.map((v, i) => {
                const x = (i / data.peaks.length * data.duration_ms - view.start) / (view.end - view.start) * 1000;
                return x < 0 || x > 1000 ? '' : 'M' + x.toFixed(2) + ',' + (50 - v * 47).toFixed(2) + 'v' + (v * 94).toFixed(2);
            }).join(' '));
            svg.append(path); plot.prepend(svg);
        }
        const ratingTracks = [];
        function clearRatings() { ratingTracks.splice(0).forEach(track => track.destroy()); }
        function render() {
            clearRatings();
            const focus = host.contains(document.activeElement) ? { ...document.activeElement.dataset } : null;
            content.replaceChildren(); host.classList.toggle('segment-compact', options.compact);
            if (!models.length) { content.append(el('p', config.emptyMessage ?? 'Vyberte alespoň jednu nahrávku.', 'segment-empty')); return; }
            const viewport = el('div', undefined, 'segment-scroll'); viewport.tabIndex = 0; viewport.setAttribute('aria-label', 'Časový přehled nahrávek');
            const surface = el('div', undefined, 'segment-surface'); viewport.append(surface); content.append(viewport);
            const commonDuration = Math.max(...models.map(m => m.extent_ms));
            for (const model of models) {
                const duration = Math.max(1, options.scale === 'shared' ? commonDuration : model.extent_ms);
                const range = getViewport();
                const view = options.viewRange && options.viewRange.start < duration && options.viewRange.end > options.viewRange.start ? { start: Math.max(0, options.viewRange.start), end: Math.min(duration, options.viewRange.end) }
                    : { start: range.start * duration, end: range.end * duration };
                const card = el('section', undefined, 'segment-recording'); card.dataset.recordingId = model.id;
                const header = el('header', undefined, 'segment-recording-header');
                const title = el(config.onResume ? 'button' : 'strong', model.name);
                if (config.onResume) {
                    title.type = 'button';
                    title.title = 'Přejít na poslední pozici';
                    title.onclick = () => config.onResume(model.recording);
                }
                if (!options.compact) window.Vz2Downloads?.markLocal(title, model.recording.files || []);
                header.append(title, el('span', (model.collection?.title || '') + ' · ' + (model.duration_ms === null ? 'Délka neznámá; osa po poslední značku' : M.format(model.duration_ms))));
                card.append(header);
                const ruler = el('div', undefined, 'segment-ruler');
                for (let i = 0; i <= 8; i++) { const tick = el('span', M.format(view.start + (view.end - view.start) * i / 8)); tick.style.left = (i * 12.5) + '%'; ruler.append(tick); }
                card.append(ruler);
                const plot = el('div', undefined, 'segment-plot'); plot.dataset.recordingId = model.id; plot.dataset.duration = duration; plot.dataset.viewStart = view.start; plot.dataset.viewEnd = view.end;
                plot.tabIndex = 0; plot.setAttribute('role', 'slider'); plot.setAttribute('aria-label', 'Pozice v nahrávce ' + model.name);
                plot.setAttribute('aria-valuemin', '0'); plot.setAttribute('aria-valuemax', String(model.duration_ms || model.extent_ms));
                const seek = (time_ms, segment_id = null) => {
                    time_ms = Math.round(Math.max(0, Math.min(model.duration_ms || model.extent_ms, time_ms)));
                    setPlayhead(model.id, time_ms); config.onSeek?.({ recording_id: model.id, recording: model.recording, time_ms, segment_id });
                };
                if (config.touchSeek) plot.beginScrub = () => {
                    const previous = playhead;
                    return (fraction, commit) => {
                        if (fraction == null) return setPlayhead(previous?.recording_id, previous?.time_ms ?? null);
                        const ms = view.start + fraction * (view.end - view.start);
                        if (commit) seek(ms);
                        else setPlayhead(model.id, ms);
                    };
                };
                plot.onclick = e => {
                    if (e.detail === 0) {
                        const button = e.target.closest('[data-segment-id]');
                        if (button) seek(model.segments.find(s => s.id === button.dataset.segmentId)?.start_ms || 0, button.dataset.segmentId);
                        return;
                    }
                    const box = plot.getBoundingClientRect();
                    seek(view.start + (e.clientX - box.left) / box.width * (view.end - view.start), e.target.closest('[data-segment-id]')?.dataset.segmentId);
                };
                plot.onkeydown = e => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
                    e.preventDefault();
                    const at = String(playhead?.recording_id) === String(model.id) ? playhead.time_ms : view.start;
                    seek(e.key === 'Home' ? view.start : e.key === 'End' ? view.end : at + (e.key === 'ArrowLeft' ? -1000 : 1000));
                };
                renderWave(model, plot, view);
                const visible = model.segments.filter(s => (s.end_ms == null ? s.start_ms >= view.start && s.start_ms <= view.end : s.start_ms < view.end && s.end_ms > view.start)
                    && (s.kind === 'take' ? options.takes : s.kind === 'passage' ? options.passages : options.notes));
                const takes = visible.filter(s => s.kind === 'take');
                // Keep passages below their take; overlapping takes receive separate rows.
                const rows = [];
                for (const takeRow of M.lanes(takes)) {
                    rows.push(takeRow);
                    const ids = new Set(takeRow.map(s => s.id));
                    rows.push(...M.lanes(visible.filter(s => s.kind === 'passage' && ids.has(s.parent_id))));
                }
                rows.push(...M.lanes(visible.filter(s => s.kind === 'passage' && (!s.parent_id || !takes.some(t => t.id === s.parent_id)))));
                // Point markers use lanes as well, keeping coincident annotations selectable.
                const pointSpacing = (view.end - view.start) * (options.labels ? options.compact ? 115 : 155 : 24) / Math.max(200, viewport.clientWidth - 48);
                const points = [], ratings = [];
                for (const point of visible) {
                    if (point.kind !== 'note' && point.kind !== 'boundary') continue;
                    if (config.expandableRatings && root.Vz2Ratings.isRating(point.source)) ratings.push(point.source);
                    else points.push(point);
                }
                rows.push(...M.lanes(points, pointSpacing));
                if (!rows.length && !ratings.length) plot.append(el('p', model.segments.length ? 'Tento výběr neobsahuje viditelné úseky.' : 'Nahrávka zatím nemá časové značky.', 'segment-empty'));
                for (const row of rows) { const lane = el('div', undefined, 'segment-lane'); for (const s of row) lane.append(segment(model, s, view)); plot.append(lane); }
                if (config.followTake) {
                    const buttons = new Map(Array.from(plot.querySelectorAll('.segment-take'), b => [b.dataset.segmentId, b]));
                    let current;
                    plot.follow = ms => {
                        const next = ms == null ? null : takes.find(s => s.start_ms <= ms && ms < s.end_ms);
                        if (next === current) return;
                        buttons.get(current?.id)?.classList.remove('at-cursor');
                        buttons.get(next?.id)?.classList.add('at-cursor');
                        current = next;
                    };
                }
                const baseline = el('div', undefined, 'segment-lane segment-baseline');
                if (model.duration_ms > 0) baseline.append(segment(model, M.wholeRecording(model.duration_ms), view));
                else baseline.append(el('span', 'Konec nahrávky není známý', 'segment-unknown-end'));
                plot.append(baseline);
                const cursor = el('div', undefined, 'segment-playhead'); cursor.hidden = true; plot.append(cursor);
                if (options.ratings && model.recording.ratings?.length) {
                    const overlay = el('div');
                    plot.append(overlay);
                    const track = window.Vz2Ratings.mount(overlay, {mode:'integrated'});
                    track.update(model.recording.ratings, view.start, view.end);
                    ratingTracks.push(track);
                }
                card.append(plot);
                if (ratings.length) {
                    const host = el('div');
                    card.append(host);
                    const track = root.Vz2Ratings.mount(host, { mode: 'expandable', seek, ...config.expandableRatings(model.id) });
                    track.update(ratings, view.start, view.end);
                    plot.ratingTrack = track;
                    ratingTracks.push(track);
                }
                if (model.incomplete || model.omitted) card.append(el('p', [model.incomplete ? 'Neúplné úseky a hranice: ' + model.incomplete : '', model.omitted ? 'Značky mimo délku nahrávky: ' + model.omitted : ''].filter(Boolean).join(' · '), 'segment-warning'));
                surface.append(card);
            }
            setDraftRange(draftRange);
            if (playhead) setPlayhead(playhead.recording_id, playhead.time_ms);
            if (focus?.segmentId) [...host.querySelectorAll('[data-segment-id]')].find(b => b.dataset.segmentId === focus.segmentId && b.dataset.recordingId === focus.recordingId)?.focus({ preventScroll: true });
        }
        function setPlayhead(id, ms) {
            playhead = { recording_id: id, time_ms: ms };
            for (const plot of host.querySelectorAll('.segment-plot')) {
                if (config.onResume) plot.closest('.segment-recording').classList.toggle('is-current', String(id) === plot.dataset.recordingId);
                const cursor = plot.querySelector('.segment-playhead');
                const from = Number(plot.dataset.viewStart), to = Number(plot.dataset.viewEnd);
                cursor.hidden = String(id) !== plot.dataset.recordingId || ms === null || ms < from || ms > to;
                if (!cursor.hidden) plot.ratingTrack?.move(ms);
                plot.follow?.(!cursor.hidden && config.followTake() ? ms : null);
                cursor.style.left = Math.max(0, Math.min(100, ((ms || 0) - from) / (to - from) * 100)) + '%';
                plot.setAttribute('aria-valuenow', String(String(id) === plot.dataset.recordingId ? ms || 0 : 0));
                plot.setAttribute('aria-valuetext', M.format(String(id) === plot.dataset.recordingId ? ms || 0 : 0));
            }
        }
        function setDraftRange(range) {
            draftRange = range;
            host.querySelectorAll('.segment-draft-edge').forEach(e => e.remove());
            for (const plot of host.querySelectorAll('.segment-plot')) {
                const from = Number(plot.dataset.viewStart), to = Number(plot.dataset.viewEnd);
                for (const [edge, ms] of Object.entries(range || {})) {
                    if (ms == null || ms < from || ms > to) continue;
                    const marker = el('span', edge === 'start' ? 'A' : 'B', 'segment-draft-edge');
                    marker.style.left = 'clamp(0px, ' + ((ms - from) / (to - from) * 100) + '%, calc(100% - 2px))'; marker.setAttribute('aria-hidden', 'true'); plot.append(marker);
                }
            }
        }
        function getViewport() {
            if (options.viewRange) {
                const total = Math.max(1, ...models.map(m => m.extent_ms));
                return { start: options.viewRange.start / total, end: options.viewRange.end / total };
            }
            return viewportRange;
        }
        const timeline = root.Vz2Timeline.mount(host, {
            accepts: target => !!target.closest('.segment-plot, .segment-ruler'),
            touchSeek: config.touchSeek ? target => target.closest('.segment-plot')?.beginScrub() : null,
            getRect: () => host.querySelector('.segment-plot')?.getBoundingClientRect(),
            getRange: getViewport,
            setRange(range) {
                if (config.onViewportChange) { config.onViewportChange(range); return; }
                viewportRange = range; options.zoom = 1 / (range.end - range.start);
                render();
            }
        });
        if (config.controls !== false) host.append(root.Vz2Timeline.controls(timeline));
        return {
            viewport: () => ({...viewportRange}),
            restoreViewport(range) {
                viewportRange = root.Vz2Timeline.clamp(range);
                options.zoom = 1 / (viewportRange.end - viewportRange.start);
                render();
            },
            setDraftRange,
            setData(recordings, context = {}) { models = recordings.map(r => M.build(r, context)); render(); },
            setOptions(next) {
                if ('zoom' in next && next.zoom !== options.zoom && !config.onViewportChange) {
                    const center = (viewportRange.start + viewportRange.end) / 2, span = 1 / Math.max(1, next.zoom);
                    viewportRange = root.Vz2Timeline.clamp({ start: center - span / 2, end: center + span / 2 });
                }
                options = { ...options, ...next }; render();
            },
            setWaveform(id, data) {
                waves.set(String(id), data);
                const plot = host.querySelector('.segment-plot[data-recording-id="' + CSS.escape(String(id)) + '"]');
                if (!plot) return;
                plot.querySelector('.segment-wave, .segment-wave-message')?.remove();
                renderWave({id}, plot, {start:Number(plot.dataset.viewStart), end:Number(plot.dataset.viewEnd)});
            },
            clearWaveform(id) { waves.delete(String(id)); },
            clearWaveforms() { waves.clear(); },
            clearSelection() { selected = null; host.querySelectorAll('[aria-pressed]').forEach(b => b.setAttribute('aria-pressed', 'false')); setPlayhead(null, null); },
            select(id, segmentId, notify = true) {
                const model = models.find(m => String(m.id) === String(id));
                if (!model) return false;
                const s = segmentId === 'recording' ? M.wholeRecording(model.duration_ms) : model.segments.find(s => s.id === segmentId);
                if (!s) return false;
                choose(model, s, notify);
                return true;
            },
            setPlayhead,
            destroy() { clearRatings(); timeline.destroy(); host.replaceChildren(); host.classList.remove('segment-panel', 'segment-compact'); waves.clear(); }
        };
    }
    root.Vz2SegmentsPanel = { mount };
})(window);
