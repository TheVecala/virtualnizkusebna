/* One snapshot queue, independent of page markup. Never writes a saved playlist. */
(function (root) {
    'use strict';
    class PlaylistQueue {
        constructor({ host, resolve, source, onChange = () => {}, endMessage = 'Playlist dohrál.' }) {
            Object.assign(this, { host, resolve, source, onChange, endMessage });
            this.items = []; this.index = -1; this.serial = 0;
            this.phase = 'empty'; this.message = ''; this.wantsPlay = false;
        }
        bounds() {
            const item = this.items[this.index];
            const start = (item?.start_ms || 0) / 1000;
            const full = Number.isFinite(this.audio?.duration) ? this.audio.duration : (item?.file?.duration_ms ?? item?.duration_ms ?? 0) / 1000;
            const end = item?.end_ms == null ? full : Math.min(full, item.end_ms / 1000);
            return { start, end, duration: Math.max(0, end - start) };
        }
        state() {
            const bounds = this.bounds();
            return { items: this.items, index: this.index, item: this.items[this.index], phase: this.phase,
                playing: !!this.audio && !this.audio.paused && !this.audio.ended, wantsPlay: this.wantsPlay,
                source: this.audioSource ? this.audioSource.local ? 'offline' : 'web' : null,
                position: Math.max(0, Math.min(bounds.duration, (this.audio?.currentTime || 0) - bounds.start)),
                duration: bounds.duration,
                message: this.message };
        }
        notify() { this.onChange(this.state()); }
        release() {
            ++this.serial; this.abort?.abort(); clearInterval(this.boundaryTimer);
            const audio = this.audio; this.audio = null;
            if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); audio.remove(); }
            this.audioSource?.release(); this.audioSource = null;
        }
        replace(items) {
            this.release(); this.items = structuredClone(items); this.index = -1;
            this.phase = 'empty'; this.message = ''; this.wantsPlay = false; this.notify();
        }
        async select(index, autoplay = false, direction = 1, skipped = 0) {
            this.release();
            this.index = index; this.wantsPlay = autoplay; this.message = '';
            if (index < 0 || index >= this.items.length) {
                this.index = Math.min(Math.max(0, index), this.items.length - 1);
                this.phase = 'ended'; this.wantsPlay = false;
                this.message = skipped ? 'Žádná další dostupná nahrávka.' : this.endMessage; this.notify(); return;
            }
            this.phase = 'loading'; this.notify();
            const serial = this.serial, controller = new AbortController(); this.abort = controller;
            const live = () => serial === this.serial;
            try {
                const item = this.items[index];
                const resolved = await this.resolve(item, controller.signal);
                if (!live()) return;
                if (!resolved?.available || !resolved.file?.url) {
                    this.items[index] = { ...item, ...resolved, status: resolved?.status || 'deleted', available: false, file: null };
                    return this.select(index + direction, this.wantsPlay, direction, skipped + 1);
                }
                this.items[index] = { ...item, ...resolved };
                const resource = await this.source(resolved.file, { signal: controller.signal });
                if (!live()) { resource.release(); return; }
                this.audioSource = resource;
                const audio = document.createElement('audio');
                this.audio = audio; audio.preload = 'auto'; audio.setAttribute('playsinline', '');
                this.host.append(audio);
                let finished = false;
                const finish = () => {
                    if (!live() || finished || this.phase !== 'ready') return;
                    finished = true; clearInterval(this.boundaryTimer); audio.pause();
                    if (index + 1 < this.items.length) void this.select(index + 1, true);
                    else { this.phase = 'ended'; this.wantsPlay = false; this.message = this.endMessage; this.notify(); }
                };
                const boundary = () => {
                    if (!live() || this.phase !== 'ready' || !this.wantsPlay || audio.seeking) return;
                    const { end } = this.bounds();
                    if (audio.ended || audio.currentTime >= end) finish();
                };
                audio.addEventListener('loadedmetadata', () => {
                    if (!live()) return;
                    const bounds = this.bounds();
                    if (bounds.duration <= 0) {
                        this.items[index] = { ...this.items[index], available: false, status: 'unavailable' };
                        void this.select(index + direction, this.wantsPlay, direction, skipped + 1); return;
                    }
                    audio.currentTime = bounds.start;
                    this.phase = 'ready'; this.notify();
                    this.boundaryTimer = setInterval(boundary, 25);
                    if (this.wantsPlay) void this.play();
                });
                audio.addEventListener('ended', boundary);
                audio.addEventListener('timeupdate', boundary);
                audio.addEventListener('error', () => {
                    if (!live()) return;
                    this.phase = 'error'; this.wantsPlay = false;
                    this.message = 'Audio nelze načíst. Zkus Play znovu nebo přejdi na další nahrávku.'; this.notify();
                });
                ['timeupdate','durationchange','play','pause','seeked'].forEach(event => audio.addEventListener(event, () => { if (live()) this.notify(); }));
                audio.src = resource.url; audio.load();
                if (skipped) { this.message = 'Nedostupné nahrávky byly přeskočeny.'; this.notify(); }
            } catch (error) {
                if (!live() || error.name === 'AbortError') return;
                this.phase = 'error'; this.wantsPlay = false;
                this.message = error.status === 401 ? 'Přihlášení vypršelo. Obnov stránku a přihlas se.' : error.message;
                this.notify();
            }
        }
        async play() {
            if (!this.items.length) return;
            if (this.index < 0 || ['error','ended','empty'].includes(this.phase)) return this.select(Math.max(0, this.index), true);
            this.wantsPlay = true;
            if (this.phase === 'loading') { this.notify(); return; }
            const serial = this.serial;
            try { await this.audio.play(); if (serial === this.serial) { this.message = ''; this.notify(); } }
            catch (error) {
                if (serial !== this.serial || !this.wantsPlay) return;
                this.wantsPlay = false;
                this.message = error.name === 'NotAllowedError' ? 'Pro pokračování stiskni Play.' : 'Přehrávání se nezdařilo. Zkus Play znovu.';
                this.notify();
            }
        }
        pause() { this.wantsPlay = false; this.audio?.pause(); this.notify(); }
        toggle() { if (this.wantsPlay || this.state().playing) this.pause(); else void this.play(); }
        next() { if (this.index + 1 < this.items.length) return this.select(this.index + 1, this.wantsPlay || this.state().playing); }
        previous() { if (this.index > 0) return this.select(this.index - 1, this.wantsPlay || this.state().playing, -1); }
        seek(seconds) {
            if (this.audio && Number.isFinite(this.audio.duration)) {
                const { start, duration } = this.bounds();
                this.audio.currentTime = start + Math.max(0, Math.min(duration, seconds));
                this.notify();
            }
        }
        destroy() { this.release(); this.items = []; this.index = -1; this.phase = 'empty'; }
    }
    root.Vz2PlaylistQueue = PlaylistQueue;
})(window);
