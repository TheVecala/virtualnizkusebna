/* A queue of saved occurrences, independent of page markup. Never writes a saved playlist. */
(function (root) {
    'use strict';
    class PlaylistQueue {
        constructor({ host, resolve, source, revalidate = false, onChange = () => {}, endMessage = 'Playlist dohrál.' }) {
            Object.assign(this, { host, resolve, source, revalidate, onChange, endMessage });
            this.items = []; this.index = -1; this.serial = 0;
            this.phase = 'empty'; this.message = ''; this.wantsPlay = false;
        }
        get item() { return this.removed || this.items[this.index]; }
        get nextIndex() { return this.removed ? this.gap : this.index + 1; }
        bounds() {
            const item = this.item;
            const start = (item?.start_ms || 0) / 1000;
            const full = Number.isFinite(this.audio?.duration) ? this.audio.duration : (item?.file?.duration_ms ?? item?.duration_ms ?? 0) / 1000;
            const end = item?.end_ms == null ? full : Math.min(full, item.end_ms / 1000);
            return { start, end, duration: Math.max(0, end - start) };
        }
        state() {
            const bounds = this.bounds();
            return { items: this.items, index: this.index, item: this.item, removed:!!this.removed, nextIndex:this.nextIndex, phase: this.phase,
                playing: !!this.audio && !this.audio.paused && !this.audio.ended, wantsPlay: this.wantsPlay,
                source: this.audioSource ? this.audioSource.local ? 'offline' : 'web' : null,
                position: Math.max(0, Math.min(bounds.duration, (this.audio?.currentTime || 0) - bounds.start)),
                duration: bounds.duration,
                message: this.message };
        }
        notify() { this.onChange(this.state()); }
        release() {
            ++this.serial;
            this.removed = this.transition = null;
            this.check?.abort();
            this.verifying = null;
            this.abort?.abort();
            clearInterval(this.boundaryTimer);
            const audio = this.audio; this.audio = null;
            if (audio) { root.Vz2Playback.detach(audio); audio.pause(); audio.removeAttribute('src'); audio.load(); audio.remove(); }
            this.audioSource?.release(); this.audioSource = null;
        }
        request() {
            if (!this.transport) this.transport = root.Vz2Playback.register(this.host, {
                pause: reason => {
                    this.wantsPlay = false;
                    this.audio?.pause();
                    if (reason !== 'dispose') this.notify();
                }
            });
            return this.transport.request();
        }
        finish() {
            this.transport?.finish(this.transport.current());
            this.wantsPlay = false;
        }
        replace(items) {
            this.finish();
            this.release(); this.items = structuredClone(items); this.index = -1;
            this.phase = 'empty'; this.message = ''; this.wantsPlay = false; this.notify();
        }
        sameSource(a, b) {
            return b?.available && b.file?.url && a.recording_id === b.recording_id && a.play_id === b.play_id &&
                a.file?.id === b.file.id && a.file?.sha256 === b.file.sha256 && a.file?.byte_size === b.file.byte_size &&
                a.start_ms === b.start_ms && a.end_ms === b.end_ms;
        }
        invalidate(message = 'Zdroj se změnil nebo už není dostupný. Vyber nahrávku znovu.') {
            this.finish();
            this.release();
            this.phase = 'error';
            this.message = message;
            this.notify();
        }
        // Only a confirmed server version, never a draft. The current row can move during any await.
        update(items) {
            const current = this.item, slot = this.removed ? this.gap : this.index;
            this.items = structuredClone(items);
            if (!current) { this.notify(); return; }
            const ticket = this.transport?.current();
            if (this.transition && this.phase === 'loading' && ticket && this.wantsPlay) {
                const {after, gap} = this.transition;
                const previous = this.items.findIndex(i => i.id === after);
                const next = previous >= 0 ? previous + 1 : gap;
                if (items[next]?.id !== current.id)
                    return this.select(next, true, 1, 0, ticket, this.transition);
            }
            this.index = this.items.findIndex(i => i.id === current.id);
            if (this.index >= 0) {
                this.removed = null;
                if (!this.sameSource(current, this.item)) return this.invalidate();
            } else if (this.phase === 'ready' && this.audio) {
                this.removed = current;
                this.gap = Math.min(slot, items.length);
                void this.verify();
            } else {
                // A pending transition has no audible item to finish.
                if (ticket && this.wantsPlay) return this.select(slot, true, 1, 0, ticket);
                return this.replace(items);
            }
            this.notify();
        }
        async verify() {
            if (!this.revalidate || !this.item || this.phase !== 'ready') return true;
            if (this.verifying) return this.verifying;
            const item = this.item, serial = this.serial;
            const check = this.check = new AbortController();
            this.verifying = (async () => {
                try {
                    const fresh = await this.resolve(item, check.signal);
                    if (check.signal.aborted || serial !== this.serial) return false;
                    if (this.sameSource(item, fresh)) return true;
                    this.invalidate();
                } catch (error) {
                    if (check.signal.aborted || serial !== this.serial) return false;
                    if (error.refused || [401,403,404].includes(error.status)) this.invalidate(error.message);
                    else { this.message = error.message; this.notify(); }
                }
                return false;
            })();
            try { return await this.verifying; }
            finally { if (this.check === check) this.verifying = null; }
        }
        async select(index, autoplay = false, direction = 1, skipped = 0, continuation = null, transition = null, shared = null) {
            if (shared?.signal.aborted) return;
            if (continuation && !continuation.current()) return;
            if (autoplay && !continuation && !this.request()) return;
            if (!autoplay) this.finish();
            this.release();
            this.transition = transition;
            this.index = index; this.wantsPlay = autoplay; this.message = '';
            if (index < 0 || index >= this.items.length) {
                this.index = Math.min(Math.max(0, index), this.items.length - 1);
                this.phase = 'ended'; this.finish();
                this.message = skipped ? 'Žádná další dostupná nahrávka.' : this.endMessage; this.notify(); return;
            }
            const serial = this.serial, controller = new AbortController(); this.abort = controller;
            const live = () => serial === this.serial && !shared?.signal.aborted;
            shared?.signal.addEventListener('abort', () => {
                if (serial === this.serial && this.phase === 'loading') {
                    this.release();
                    this.phase = 'empty';
                    this.notify();
                }
            },{once:true,signal:controller.signal});
            this.phase = 'loading'; this.notify();
            if (!live()) return;
            try {
                const item = this.item;
                const resolved = await this.resolve(item, controller.signal);
                if (!live()) return;
                if (shared && !this.sameSource(item,resolved)) throw Error('Zdroj položky se změnil.');
                if (!resolved?.available || !resolved.file?.url) {
                    this.items[this.index] = { ...item, ...resolved, status: resolved?.status || 'deleted', available: false, file: null };
                    return this.select(this.index + direction, this.wantsPlay, direction, skipped + 1, this.transport?.current(), transition);
                }
                this.items[this.index] = { ...item, ...resolved, localOnly:!!resolved.localOnly };
                const resource = await this.source(resolved.file, { signal: controller.signal });
                if (!live()) { resource.release(); return; }
                if (resolved.localOnly && !resource.local) {
                    resource.release();
                    throw Error('Nahrávka již není v zařízení.');
                }
                this.audioSource = resource;
                const audio = document.createElement('audio');
                this.audio = audio; audio.preload = 'auto'; audio.setAttribute('playsinline', '');
                this.host.append(audio);
                let finished = false;
                const finish = () => {
                    const ticket = this.transport?.current();
                    if (!ticket || !live() || finished || this.phase !== 'ready') return;
                    finished = true; clearInterval(this.boundaryTimer); audio.pause();
                    if (this.nextIndex < this.items.length) {
                        const anchor = {after:this.item.id, gap:this.removed ? this.gap : this.index};
                        void this.select(this.nextIndex, true, 1, 0, ticket, anchor);
                    } else {
                        this.phase = 'ended'; this.finish();
                        if (this.removed) this.release();
                        this.message = this.endMessage; this.notify();
                    }
                };
                const boundary = () => {
                    if (!live() || this.phase !== 'ready' || !this.wantsPlay || audio.seeking) return;
                    const { end } = this.bounds();
                    if (audio.ended || audio.currentTime >= end) finish();
                };
                audio.addEventListener('loadedmetadata', () => {
                    if (!live() || this.phase !== 'loading') return;
                    const bounds = this.bounds();
                    if (shared && (bounds.duration <= 0 || shared.at > bounds.duration)) {
                        this.invalidate('Čas je mimo dostupnou položku playlistu.');
                        return;
                    }
                    if (bounds.duration <= 0) {
                        this.items[this.index] = { ...this.item, available: false, status: 'unavailable' };
                        void this.select(this.index + direction, this.wantsPlay, direction, skipped + 1, this.transport?.current(), transition); return;
                    }
                    this.transition = null;
                    audio.currentTime = bounds.start + (shared?.at ?? 0);
                    this.phase = 'ready'; this.notify();
                    if (!live()) return;
                    this.boundaryTimer = setInterval(boundary, 25);
                    if (this.wantsPlay && this.transport?.current()) void this.start(this.transport.current());
                });
                audio.addEventListener('ended', boundary);
                audio.addEventListener('timeupdate', boundary);
                audio.addEventListener('error', () => {
                    if (!live()) return;
                    this.phase = 'error'; this.finish();
                    this.message = 'Audio nelze načíst. Zkus Play znovu nebo přejdi na další nahrávku.'; this.notify();
                });
                ['timeupdate','durationchange','play','pause','seeked'].forEach(event => audio.addEventListener(event, () => { if (live()) this.notify(); }));
                if (shared) {
                    const ready = new Promise(resolve => {
                        const listeners = new AbortController();
                        const complete = () => {
                            listeners.abort();
                            resolve();
                        };
                        for (const [target,event] of [[audio,'loadedmetadata'],[audio,'error'],[shared.signal,'abort'],[controller.signal,'abort']])
                            target.addEventListener(event,complete,{signal:listeners.signal});
                    });
                    audio.src = resource.url;
                    audio.load();
                    await ready;
                } else {
                    audio.src = resource.url;
                    audio.load();
                }
                if (skipped) { this.message = 'Nedostupné nahrávky byly přeskočeny.'; this.notify(); }
            } catch (error) {
                if (!live() || error.name === 'AbortError') return;
                this.phase = 'error'; this.finish();
                this.message = error.status === 401 ? 'Přihlášení vypršelo. Obnov stránku a přihlas se.' : error.message;
                this.notify();
            }
        }
        async play() {
            if (!this.items.length && !this.removed) return;
            if (!this.item || ['error','ended','empty'].includes(this.phase)) return this.select(Math.max(0, this.index), true);
            const ticket = this.request();
            if (!ticket) return;
            this.wantsPlay = true;
            if (this.phase === 'loading') { this.notify(); return; }
            if (this.revalidate) {
                this.notify();
                const ok = await this.verify();
                if (!ticket.current()) return;
                if (!ok) { this.finish(); this.notify(); return; }
            }
            return this.start(ticket);
        }
        async start(ticket) {
            const serial = this.serial;
            try {
                if (!await root.Vz2Playback.startMedia(this.audio, ticket)) return;
                if (serial === this.serial) { this.message = ''; this.notify(); }
            }
            catch (error) {
                if (serial !== this.serial || !this.wantsPlay || !ticket.current()) return;
                this.finish();
                this.message = error.name === 'NotAllowedError' ? 'Pro pokračování stiskni Play.' : 'Přehrávání se nezdařilo. Zkus Play znovu.';
                this.notify();
            }
        }
        pause() { this.transport?.pause(); }
        toggle() { if (this.wantsPlay || this.state().playing) this.pause(); else void this.play(); }
        next() { if (this.nextIndex < this.items.length) return this.select(this.nextIndex, this.wantsPlay || this.state().playing); }
        previous() { const pos = this.removed ? this.gap : this.index; if (pos > 0) return this.select(pos - 1, this.wantsPlay || this.state().playing, -1); }
        seek(seconds) {
            if (this.audio && Number.isFinite(this.audio.duration)) {
                const { start, duration } = this.bounds();
                this.audio.currentTime = start + Math.max(0, Math.min(duration, seconds));
                this.notify();
            }
        }
        destroy() { this.finish(); this.transport?.dispose(); this.transport = null; this.release(); this.items = []; this.index = -1; this.phase = 'empty'; }
    }
    root.Vz2PlaylistQueue = PlaylistQueue;
})(window);
