/* One snapshot queue, independent of page markup. Never writes a saved playlist. */
(function (root) {
    'use strict';
    class PlaylistQueue {
        constructor({ host, resolve, source, onChange = () => {} }) {
            Object.assign(this, { host, resolve, source, onChange });
            this.items = []; this.index = -1; this.serial = 0;
            this.phase = 'empty'; this.message = ''; this.wantsPlay = false;
        }
        state() {
            return { items: this.items, index: this.index, item: this.items[this.index], phase: this.phase,
                playing: !!this.audio && !this.audio.paused && !this.audio.ended, wantsPlay: this.wantsPlay,
                source: this.audioSource ? this.audioSource.local ? 'offline' : 'web' : null,
                position: this.audio?.currentTime || 0,
                duration: Number.isFinite(this.audio?.duration) ? this.audio.duration : (this.items[this.index]?.duration_ms || 0) / 1000,
                message: this.message };
        }
        notify() { this.onChange(this.state()); }
        release() {
            ++this.serial; this.abort?.abort();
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
                this.message = skipped ? 'Žádná další dostupná nahrávka.' : 'Playlist dohrál.'; this.notify(); return;
            }
            this.phase = 'loading'; this.notify();
            const serial = this.serial, controller = new AbortController(); this.abort = controller;
            const live = () => serial === this.serial;
            try {
                const item = this.items[index];
                const resolved = item.recording_id ? await this.resolve(item.recording_id, controller.signal) : null;
                if (!live()) return;
                if (!resolved?.available || !resolved.file?.url) {
                    this.items[index] = { ...item, available: false, file: null };
                    return this.select(index + direction, this.wantsPlay, direction, skipped + 1);
                }
                this.items[index] = { ...item, ...resolved };
                const resource = await this.source(resolved.file, { signal: controller.signal });
                if (!live()) { resource.release(); return; }
                this.audioSource = resource;
                const audio = document.createElement('audio');
                this.audio = audio; audio.preload = 'auto'; audio.setAttribute('playsinline', '');
                this.host.append(audio);
                audio.addEventListener('loadedmetadata', () => {
                    if (!live()) return;
                    this.phase = 'ready'; this.notify();
                    if (this.wantsPlay) void this.play();
                });
                audio.addEventListener('ended', () => {
                    if (!live()) return;
                    if (index + 1 < this.items.length) void this.select(index + 1, true);
                    else { this.phase = 'ended'; this.wantsPlay = false; this.message = 'Playlist dohrál.'; this.notify(); }
                });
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
        seek(seconds) { if (this.audio && Number.isFinite(this.audio.duration)) this.audio.currentTime = Math.max(0, Math.min(this.audio.duration, seconds)); }
        destroy() { this.release(); this.items = []; this.index = -1; this.phase = 'empty'; }
    }
    root.Vz2PlaylistQueue = PlaylistQueue;
})(window);
