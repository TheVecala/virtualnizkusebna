(function (root) {
    'use strict';
    const clone = value => JSON.parse(JSON.stringify(value));
    const id = () => Array.from(root.crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    const meters = {
        '2/4': [1, 1], '3/4': [1, 1, 1], '4/4': [1, 1, 1, 1],
        '5/4': [1, 1, 1, 1, 1], '6/4': [1, 1, 1, 1, 1, 1],
        '6/8': [3, 3], '7/8': [2, 2, 3], '9/8': [3, 3, 3]
    };
    function meterFor(key) {
        const [numerator, denominator] = key.split('/').map(Number);
        return { numerator, denominator, groups: [...meters[key]] };
    }
    const bytes = text => new TextEncoder().encode(text).length;
    const maxBytes = 1048576;
    // Match JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES on the server.
    const encode = value => JSON.stringify(value).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    function check(ok, message = 'Neplatná struktura Tabelatury.') {
        if (!ok) throw new Error(message);
    }
    function keys(value, names) {
        check(value && typeof value === 'object' && !Array.isArray(value)
            && Object.keys(value).length === names.length && names.every(k => Object.hasOwn(value, k)));
    }
    function uniqueId(value, seen) {
        check(typeof value === 'string' && /^[a-f0-9]{32}$/.test(value) && !seen.has(value), 'Neplatné nebo opakované ID.');
        seen.add(value);
    }
    const validText = text => typeof text === 'string' && !/[\uD800-\uDFFF]/u.test(text);
    function validateMeter(meter, detail = false) {
        keys(meter, ['numerator','denominator','groups']);
        const { numerator: n, denominator: d, groups } = meter;
        check(Number.isInteger(n) && Number.isInteger(d) && (Object.hasOwn(meters, n + '/' + d)
            || detail && d === 8 && [3,12].includes(n)), 'Neplatné metrum.');
        check(Array.isArray(groups) && groups.every(g => Number.isInteger(g) && g > 0 && g <= n)
            && groups.reduce((a,b) => a + b, 0) === n, 'Neplatné členění metra.');
    }
    function positions(meter, grid) {
        validateMeter(meter, true);
        keys(grid, ['subdivision']);
        const d = meter.denominator;
        const steps = { eighth: 8/d, triplet: 3, sixteenth: 16/d, sextuplet: 6, thirtySecond: 32/d };
        check(typeof grid.subdivision === 'string' && Object.hasOwn(steps, grid.subdivision), 'Neplatné rytmické členění detailu.');
        return meter.numerator * steps[grid.subdivision];
    }
    function validateInstrument(row, instruments) {
        check(row.instrument === null || typeof row.instrument === 'string' && Object.hasOwn(instruments, row.instrument));
        check(validText(row.label) && !/[\x00-\x1f\x7f]/.test(row.label) && [...row.label].length <= 200);
    }
    function validateTemplateRows(rows) {
        check(Array.isArray(rows) && rows.length > 0, 'Šablona musí mít alespoň jeden řádek.');
        check(bytes(encode({version:1, rows})) <= 65536, 'Šablona může mít nejvýše 64 KiB.');
        const notation = typeof module !== 'undefined' && module.exports ? require('./vz2-bar-detail') : root.Vz2BarDetail;
        for (const row of rows) {
            keys(row, ['instrument','label']);
            validateInstrument(row, notation.instruments);
        }
    }
    function validateCatalog(details) {
        check(Array.isArray(details) && details.length <= 8192);
        const ids = new Set();
        const notation = typeof module !== 'undefined' && module.exports ? require('./vz2-bar-detail') : root.Vz2BarDetail;
        const hits = new Set(notation.strokes.map(s => s.kind));
        for (const detail of details) {
            keys(detail, ['id','version','meter','grid','rows']);
            uniqueId(detail.id, ids);
            check(detail.version === 2 && Array.isArray(detail.rows), 'Neplatná verze nebo řádky detailu.');
            check(bytes(encode(detail)) <= 65536, 'Detail V2 může mít nejvýše 64 KiB.');
            const count = positions(detail.meter, detail.grid), rows = new Set();
            for (const row of detail.rows) {
                keys(row, ['id','instrument','label','cells']);
                uniqueId(row.id, rows);
                validateInstrument(row, notation.instruments);
                check(Array.isArray(row.cells) && row.cells.length === count, 'Nesprávný počet pozic v řádku.');
                for (const hit of row.cells) check(hits.has(hit), 'Neplatný úder v detailu.');
            }
        }
        return ids;
    }
    function validateRhythm(bar) {
        keys(bar, ['id','kind','base','meter','marks','unresolved_fill','detail']);
        const { kind, base, meter, marks, unresolved_fill: fill } = bar;
        check(['rhythm','unknown','pause','stop'].includes(kind) && [null,'hihat','ride'].includes(base)
            && [null,1,2,3,4].includes(fill) && Array.isArray(marks));
        check(kind === 'rhythm' ? base !== null || fill === 4 : base === null && !marks.length && fill === null);
        if (meter !== null) validateMeter(meter);
        let previous = 0;
        for (const mark of marks) {
            keys(mark, ['unit','state','crash']);
            check(Number.isInteger(mark.unit) && mark.unit > previous && mark.unit <= (meter?.numerator ?? 1)
                && [null,'fill','pause'].includes(mark.state) && typeof mark.crash === 'boolean'
                && (mark.state === null ? mark.crash : meter !== null));
            previous = mark.unit;
        }
    }
    function validateLegacy(bar) {
        keys(bar, ['id','base','fill','crash','special','detail']);
        const { base, fill, crash, special } = bar;
        check([null,'hihat','ride'].includes(base) && [0,1,2,3,4].includes(fill) && typeof crash === 'boolean'
            && [null,'unknown','pause','stop'].includes(special));
        if (special !== null) check(base === null && fill === 0 && !crash);
        else if (fill === 4) check(base === null && !crash);
        else check(base !== null && (!crash || fill === 0));
    }
    function validate(map) {
        const version = map?.schema_version;
        check([1,2,3].includes(version), 'Nepodporovaná verze Tabelatury.');
        keys(map, version === 3 ? ['schema_version','sections','details'] : ['schema_version','sections']);
        check(Array.isArray(map.sections) && map.sections.length <= 200);
        const catalog = version === 3 ? validateCatalog(map.details) : null, seen = new Set();
        let count = 0;
        for (const section of map.sections) {
            keys(section, ['id','name','bars']);
            uniqueId(section.id, seen);
            check(validText(section.name));
            const name = section.name.replace(/^[ \t\n\r\v\0]+|[ \t\n\r\v\0]+$/g, '');
            check(name && [...name].length <= 200 && Array.isArray(section.bars) && (version !== 1 || section.bars.length));
            for (const bar of section.bars) {
                check(++count <= 8192);
                if (version === 1) validateLegacy(bar);
                else validateRhythm(bar);
                uniqueId(bar.id, seen);
                if (typeof bar.detail === 'string') {
                    check(validText(bar.detail) && bytes(bar.detail) <= 65536, 'Neplatný text detailu nebo velikost nad 64 KiB.');
                } else {
                    keys(bar.detail, ['ref']);
                    check(catalog?.has(bar.detail.ref), 'Takt odkazuje na neexistující detail.');
                }
            }
        }
        const body = encode(map);
        check(bytes(body) <= maxBytes, 'Tabelatura může mít nejvýše 1 MiB v UTF-8.');
        return body;
    }
    function parse(body) {
        check(typeof body === 'string' && bytes(body) <= maxBytes);
        const map = JSON.parse(body);
        const keyCount = text => {
            const structure = text.replace(/\\["\\]/g, '').replace(/"[^"]*"/g, '');
            // PHP accepts integer tokens only. JSON.parse alone silently rounds
            // some decimals and loses the distinction between 3, 3.0 and 3e0.
            check(!/\d[.eE]/.test(structure), 'Číselná pole Tabelatury vyžadují celá čísla.');
            return structure.split(':').length - 1;
        };
        check(keyCount(body) === keyCount(validate(map)), 'Opakované pole Tabelatury.');
        return map;
    }
    function hasHits(score) {
        return score.rows.some(row => row.cells.some(hit => hit !== null));
    }
    // A genuinely new bar starts as a rhythm. Copies and loaded bars keep their type.
    function newRhythmBar(base = 'hihat', meter = null) {
        return { kind: 'rhythm', base, meter: clone(meter), marks: [], unresolved_fill: null, detail: '' };
    }
    function fromLegacy(bar) {
        if (bar.kind) return bar;
        return {
            id: bar.id, kind: bar.special || 'rhythm', base: bar.base,
            meter: null, marks: bar.crash ? [{ unit: 1, state: null, crash: true }] : [],
            unresolved_fill: bar.fill || null, detail: bar.detail
        };
    }
    function label(bar) {
        const { kind, base, meter, marks, unresolved_fill } = fromLegacy(bar);
        if (kind !== 'rhythm') return { unknown: 'Neurčený takt', pause: 'Pauza', stop: 'Stop' }[kind];
        return [
            base === 'ride' ? 'Ride' : base === 'hihat' ? 'Hi-hat' : 'Přechod',
            meter && meter.numerator + '/' + meter.denominator,
            unresolved_fill && 'F' + unresolved_fill,
            ...marks.map(({ unit, state, crash }) => unit + '. pozice: ' +
                [state === 'fill' ? 'přechod' : state === 'pause' ? 'pauza' : '', crash ? 'crash' : ''].filter(Boolean).join(' + '))
        ].filter(Boolean).join(', ');
    }
    // Keep references and literal V1 strings in separate namespaces, scoped to one song.
    function groupEntries(entries) {
        const texts = new Map(), refs = new Map(), result = [];
        for (const entry of entries) {
            if (entry.type !== 'map_detail') {
                result.push(entry);
                continue;
            }
            const index = entry.detail_ref ? refs : texts;
            const key = entry.detail_ref || entry.body;
            if (!index.has(key)) {
                const group = { ...entry, occurrences: [] };
                result.push(group);
                index.set(key, group);
            }
            index.get(key).occurrences.push(entry);
        }
        return result;
    }
    function collectDetails(sections, catalog = []) {
        const scores = new Map(catalog.filter(hasHits).map(score => [score.id, score]));
        const details = new Map();
        let number = 0;
        for (const section of sections) {
            for (const bar of section.bars) {
                number++;
                const key = typeof bar.detail === 'string' ? bar.detail : scores.get(bar.detail.ref);
                if (!key || typeof key === 'string' && !key.trim()) continue;
                if (!details.has(key)) details.set(key, []);
                details.get(key).push({ id: bar.id, number, section: section.name });
            }
        }
        return details;
    }
    const palette = ['#4899dc', '#d78b30', '#9d78db', '#27ab96', '#e26a82', '#97b43c',
        '#bd78a7', '#40b4ce', '#be6943', '#6484d3', '#58a563', '#c4a036'];
    function sharedColors(map, assigned = new Map()) {
        const shared = new Map();
        if (!map?.details?.length) return shared;
        const seen = new Set();
        for (const section of map.sections) for (const bar of section.bars) {
            const ref = bar.detail.ref;
            if (!ref) continue;
            if (seen.has(ref)) shared.set(ref, palette.includes(assigned.get(ref)) ? assigned.get(ref) : undefined);
            seen.add(ref);
        }
        // Keep active assignments when moving or copying bars. Single-use scores
        // never consume a palette slot. Allocate in catalog order, not bar order.
        const use = new Map(palette.map(color => [color, 0]));
        for (const key of assigned.keys()) if (!shared.has(key)) assigned.delete(key);
        for (const color of shared.values()) if (color) use.set(color, use.get(color) + 1);
        for (const { id } of map.details) {
            if (!shared.has(id) || shared.get(id)) continue;
            let hash = 0;
            for (const digit of id) hash = (Math.imul(hash, 31) + parseInt(digit, 16)) >>> 0;
            const minimum = Math.min(...use.values());
            let index = hash % palette.length;
            while (use.get(palette[index]) > minimum) index = (index + 1) % palette.length;
            const color = palette[index];
            shared.set(id, color);
            assigned.set(id, color);
            use.set(color, minimum + 1);
        }
        return shared;
    }
    function references(map) {
        const used = new Set();
        for (const section of map.sections) for (const bar of section.bars) {
            if (typeof bar.detail !== 'string') used.add(bar.detail.ref);
        }
        return used;
    }
    // Only collect entries that lost their last reference in this operation.
    // Previously unreferenced data in a loaded snapshot must survive unrelated edits.
    function collectUnused(previous, next) {
        if (!previous.details?.length) return;
        const before = references(previous), after = references(next);
        next.details = next.details.filter(score => !before.has(score.id) || after.has(score.id));
    }
    function meterMismatch(bar, score) {
        return !!bar.meter && (bar.meter.numerator !== score.meter.numerator ||
            bar.meter.denominator !== score.meter.denominator);
    }
    class Draft {
        constructor(map = null) { this.reset(map); }
        reset(map) {
            if (typeof map === 'string') this.map = parse(map);
            else this.map = map === null ? null : JSON.parse(validate(map));
            if (this.map?.schema_version === 1) {
                this.map.schema_version = 2;
                this.map.sections.forEach(section => { section.bars = section.bars.map(fromLegacy); });
            }
            this.saved = JSON.stringify(this.map);
            this.history = []; this.selected = null;
        }
        get dirty() { return JSON.stringify(this.map) !== this.saved; }
        get sections() { return this.map?.sections || []; }
        find(barId = this.selected) {
            for (const section of this.sections) {
                const index = section.bars.findIndex(bar => bar.id === barId);
                if (index >= 0) return { section, bar: section.bars[index], index };
            }
            return null;
        }
        change(fn) {
            const snapshot = { map: clone(this.map), selected: this.selected };
            fn();
            collectUnused(snapshot.map, this.map);
            if (JSON.stringify(snapshot.map) !== JSON.stringify(this.map)) {
                this.history.push(snapshot); if (this.history.length > 100) this.history.shift();
            }
        }
        create() {
            if (!this.map) this.reset({ schema_version: 2, sections: [] });
        }
        nextName(name, sections = this.sections) {
            const base = name.trim().replace(/\s+\d+$/, '');
            const characters = [...base];
            const withNumber = number => {
                const suffix = ' ' + number;
                return characters.slice(0, 200 - suffix.length).join('').trimEnd() + suffix;
            };
            const matching = sections.map(section => {
                if (section.name === base) return 1;
                const number = Number(section.name.match(/\s+(\d+)$/)?.[1]);
                return number && section.name === withNumber(number) ? number : 0;
            });
            const last = Math.max(0, ...matching);
            if (last || ['Sloka', 'Refrén'].includes(base)) return withNumber(last + 1);
            return characters.slice(0, 200).join('');
        }
        recordBar(base, sectionName) {
            if (!this.map || this.barCount >= 8192 || ((sectionName || !this.sections.length) && this.sections.length >= 200)) return false;
            this.change(() => {
                let section = this.sections.at(-1);
                if (sectionName || !section) {
                    section = { id: id(), name: sectionName ? this.nextName(sectionName) : 'Bez sekce', bars: [] };
                    this.sections.push(section);
                }
                const bar = { id: id(), ...newRhythmBar(base) };
                section.bars.push(bar);
                this.selected = bar.id;
            });
            return true;
        }
        addSection(name) {
            if (this.sections.length >= 200) return;
            const section = { id: id(), name: this.nextName(name), bars: [] };
            this.change(() => this.sections.push(section));
            return section.id;
        }
        usage(ref) {
            let count = 0;
            for (const section of this.sections) for (const bar of section.bars) {
                if (bar.detail.ref === ref) count++;
            }
            return count;
        }
        scoreFor(bar) {
            return typeof bar.detail === 'string' ? null : this.map.details.find(item => item.id === bar.detail.ref);
        }
        hasSavedText(bar) {
            return typeof bar.detail === 'string' && JSON.parse(this.saved)?.sections.some(group =>
                group.bars.some(item => item.id === bar.id && item.detail === bar.detail));
        }
        // Validate the complete candidate before changing either the bar or the catalog.
        saveScore(section, index, bar, score, inserting, scope) {
            const previous = inserting ? '' : section.bars[index].detail;
            const details = [...(this.map.details || [])];
            const at = details.findIndex(item => item.id === score.id);
            if (typeof previous === 'string') {
                check(at < 0 && (previous === '' ? !scope : scope === 'replace'));
                if (scope === 'replace') {
                    check(this.hasSavedText(section.bars[index]), 'Nejprve uložte tabelaturu, aby text V1 zůstal v historii.');
                }
                details.push(clone(score));
            } else {
                check(scope !== 'replace' && previous.ref === score.id && at >= 0);
                if (scope === 'detach') {
                    score = { ...score, id: id() };
                    details.push(clone(score));
                } else {
                    check(scope === 'all' || this.usage(score.id) === 1,
                        'Sdílený detail vyžaduje volbu rozsahu úpravy.');
                    details[at] = clone(score);
                }
            }
            bar.detail = { ref: score.id };
            const bars = [...section.bars];
            bars.splice(index, inserting ? 0 : 1, bar);
            const sections = this.sections.map(item => item === section ? { ...section, bars } : item);
            validate({ schema_version: 3, sections, details });
            this.change(() => {
                this.map.schema_version = 3;
                this.map.details = details;
                section.bars = bars;
                if (inserting) this.selected = bar.id;
            });
        }
        insertBar(sectionId, index, value, score) {
            const section = this.sections.find(item => item.id === sectionId);
            if (!section || index < 0 || index > section.bars.length || this.barCount >= 8192) return;
            const bar = { ...clone(value), id: id() };
            if (score) this.saveScore(section, index, bar, score, true);
            else this.change(() => {
                section.bars.splice(index, 0, bar);
                this.selected = bar.id;
            });
            return bar.id;
        }
        replaceBar(barId, value, score, scope) {
            const found = this.find(barId);
            if (!found) return;
            const bar = { ...clone(value), id: barId };
            if (scope === 'unlink') {
                check(typeof found.bar.detail !== 'string');
                bar.detail = '';
                this.change(() => { found.section.bars[found.index] = bar; });
            } else if (score) this.saveScore(found.section, found.index, bar, score, false, scope);
            else this.change(() => { found.section.bars[found.index] = bar; });
        }
        copyBar(sourceId, sectionId, index, count = 1) {
            const source = this.find(sourceId);
            const section = this.sections.find(item => item.id === sectionId);
            if (!source || !section || index < 0 || index > section.bars.length || !Number.isInteger(count) || count < 1) return;
            if (count > this.copyLimit({ bars: [source.bar] }, section)) return;
            const copies = Array.from({ length: count }, () => ({ ...clone(source.bar), id: id() }));
            this.change(() => {
                section.bars.splice(index, 0, ...copies);
                this.selected = copies[copies.length - 1].id;
            });
            return this.selected;
        }
        removeBar() {
            const found = this.find(); if (!found) return;
            this.change(() => {
                found.section.bars.splice(found.index, 1);
                this.selected = found.section.bars[Math.min(found.index, found.section.bars.length - 1)]?.id || null;
            });
        }
        moveBar(delta) {
            const found = this.find(); if (!found) return;
            const target = found.index + delta; if (target < 0 || target >= found.section.bars.length) return;
            this.change(() => { const [bar] = found.section.bars.splice(found.index, 1); found.section.bars.splice(target, 0, bar); });
        }
        moveSection(sectionId, delta) {
            const index = this.sections.findIndex(s => s.id === sectionId), target = index + delta;
            if (index < 0 || target < 0 || target >= this.sections.length) return;
            this.change(() => { const [section] = this.sections.splice(index, 1); this.sections.splice(target, 0, section); });
        }
        range(firstId, lastId) {
            const bars = this.sections.flatMap(section => section.bars);
            const first = bars.findIndex(bar => bar.id === firstId);
            const last = bars.findIndex(bar => bar.id === lastId);
            return first < 0 || last < 0 ? [] : bars.slice(Math.min(first, last), Math.max(first, last) + 1);
        }
        get barCount() {
            return this.sections.reduce((total, section) => total + section.bars.length, 0);
        }
        copyLimit(source, destination) {
            const bars = source.section ? source.section.bars : source.bars;
            const barLimit = bars.length ? Math.floor((8192 - this.barCount) / bars.length) : Infinity;
            // IDs have fixed width. Budget for commas, escaped UTF-8 and generated
            // section names before allocating potentially thousands of copies.
            let free = maxBytes - bytes(encode(this.map));
            if (!source.section) {
                if (!bars.length) return 0;
                if (destination?.bars.length === 0) free++;
                return Math.max(0, Math.min(barLimit, Math.floor(free / (bytes(encode(bars)) - 1))));
            }
            const limit = Math.min(barLimit, 200 - this.sections.length);
            const cost = bytes(encode({ ...source.section, name: '' })) + 1;
            if (free >= limit * (cost + 200 * 6)) return limit;
            const sections = this.sections.slice();
            for (let i = 0; i < limit; i++) {
                const name = this.nextName(source.section.name, sections);
                free -= cost + bytes(encode(name)) - 2;
                if (free < 0) return i;
                sections.push({ name });
            }
            return limit;
        }
        fitsReplacement(sections) {
            const next = { ...this.map, sections };
            collectUnused(this.map, next);
            return bytes(encode(next)) <= maxBytes;
        }
        removeRange(bars) {
            const ids = new Set(bars.map(bar => bar.id));
            this.change(() => {
                for (const section of this.sections) section.bars = section.bars.filter(bar => !ids.has(bar.id));
                if (ids.has(this.selected)) this.selected = null;
            });
        }
        placeBars(bars, sectionId, barId, placement, { move = false, count = 1 } = {}) {
            const section = this.sections.find(item => item.id === sectionId);
            const anchor = barId ? this.find(barId) : null;
            if (!bars.length || !section || (barId && anchor?.section !== section)) return false;
            if (placement === 'into') {
                if (!anchor || move) return false;
                const all = this.sections.flatMap(item => item.bars);
                const start = all.indexOf(anchor.bar);
                const targets = all.slice(start, start + bars.length);
                if (targets.length !== bars.length) return false;
                const copies = new Map(bars.map((bar, index) => [targets[index].id, { ...clone(bar), id: targets[index].id }]));
                const sections = this.sections.map(item => ({ ...item, bars: item.bars.map(bar => copies.get(bar.id) || bar) }));
                if (!this.fitsReplacement(sections)) return false;
                this.change(() => {
                    sections.forEach((item, index) => { this.sections[index].bars = item.bars; });
                    this.selected = barId;
                });
                return true;
            }
            const ids = new Set(bars.map(bar => bar.id));
            if (move && ids.has(barId)) return false;
            if (!move && (!Number.isInteger(count) || count < 1 || count > this.copyLimit({ bars }, section))) return false;
            const insert = move ? bars : Array.from({ length: count }, () =>
                bars.map(bar => ({ ...clone(bar), id: id() }))).flat();
            this.change(() => {
                if (move) for (const item of this.sections) item.bars = item.bars.filter(bar => !ids.has(bar.id));
                const index = barId ? this.find(barId).index + Number(placement === 'after') : section.bars.length;
                section.bars.splice(index, 0, ...insert);
                this.selected = insert[0].id;
            });
            return true;
        }
        placeSection(source, target, placement, { move = false, count = 1 } = {}) {
            if (!this.sections.includes(source) || !this.sections.includes(target)) return false;
            const copyBars = () => source.bars.map(bar => ({ ...clone(bar), id: id() }));
            if (placement === 'into') {
                if (move || source === target || this.barCount - target.bars.length + source.bars.length > 8192) return false;
                if (!this.fitsReplacement(this.sections.map(item => item === target ? { ...item, bars: source.bars } : item))) return false;
                this.change(() => { target.bars = copyBars(); this.selected = null; });
                return true;
            }
            if (move && source === target) return false;
            if (!move && (!Number.isInteger(count) || count < 1 || count > this.copyLimit({ section: source }))) return false;
            this.change(() => {
                if (move) this.sections.splice(this.sections.indexOf(source), 1);
                const index = this.sections.indexOf(target) + Number(placement === 'after');
                for (let offset = 0; offset < count; offset++) {
                    const section = move ? source : { id: id(), name: this.nextName(source.name), bars: copyBars() };
                    this.sections.splice(index + offset, 0, section);
                }
                this.selected = null;
            });
            return true;
        }
        splitSection(barId) {
            const found = this.find(barId);
            if (!found?.index || this.sections.length >= 200) return false;
            const { section, index } = found;
            const name = this.nextName(section.name);
            this.change(() => {
                const newSection = { id: id(), name, bars: section.bars.splice(index) };
                this.sections.splice(this.sections.indexOf(section) + 1, 0, newSection);
            });
            return true;
        }
        mergeSections(section, direction) {
            const index = this.sections.indexOf(section);
            const other = this.sections[index + direction];
            if (index < 0 || !other) return false;
            const [first, second] = direction < 0 ? [other, section] : [section, other];
            this.change(() => {
                first.bars.push(...second.bars);
                this.sections.splice(this.sections.indexOf(second), 1);
            });
            return true;
        }
        rename(sectionId, name) {
            const section = this.sections.find(s => s.id === sectionId); if (section) this.change(() => { section.name = name; });
        }
        duplicate(sectionId) {
            const index = this.sections.findIndex(s => s.id === sectionId);
            if (index < 0 || !this.copyLimit({ section: this.sections[index] })) return false;
            this.change(() => {
                const copy = clone(this.sections[index]); copy.id = id(); copy.name = this.nextName(copy.name);
                copy.bars.forEach(bar => { bar.id = id(); }); this.sections.splice(index + 1, 0, copy);
            });
            return true;
        }
        removeSection(sectionId) {
            this.change(() => { this.map.sections = this.sections.filter(s => s.id !== sectionId); if (!this.find()) this.selected = null; });
        }
        setDetail(barId, text) { const found = this.find(barId); if (typeof found?.bar.detail === 'string' && typeof text === 'string') this.change(() => { found.bar.detail = text; }); }
        copyDetail(sourceId, targets) {
            const source = this.find(sourceId);
            if (!source) return false;
            const text = source.bar.detail;
            if (typeof text !== 'string') return this.attachScore(this.scoreFor(source.bar), targets);
            const selected = new Set(targets);
            const bars = this.sections.flatMap(section => section.bars).filter(bar => selected.has(bar.id));
            if (bars.length !== selected.size || bars.some(bar => typeof bar.detail !== 'string')) return false;
            const delta = bars.length * bytes(encode(text)) - bars.reduce((size, bar) => size + bytes(encode(bar.detail)), 0);
            check(bytes(encode(this.map)) + delta <= maxBytes, 'Tabelatura může mít nejvýše 1 MiB v UTF-8.');
            this.change(() => bars.forEach(bar => { bar.detail = text; }));
            return true;
        }
        // A cross-song paste gets a fresh identity, even if an equal score is already present.
        importScore(score, targets) {
            return this.attachScore({ ...clone(score), id: id() }, targets, true);
        }
        attachScore(score, targets, imported = false) {
            const selected = new Set(targets);
            if (!score || !selected.size || (!imported && !this.map.details?.includes(score))) return false;
            const sections = this.sections.map(section => ({
                ...section,
                bars: section.bars.map(bar => {
                    if (!selected.has(bar.id) || (typeof bar.detail === 'string' && bar.detail !== '')) return bar;
                    selected.delete(bar.id);
                    return { ...bar, detail: { ref: score.id } };
                })
            }));
            if (selected.size) return false;
            const details = [...(this.map.details || [])];
            if (imported) details.push(score);
            const next = { schema_version: 3, sections, details };
            collectUnused(this.map, next);
            validate(next);
            this.change(() => { this.map = next; });
            return true;
        }
        undo() {
            const snapshot = this.history.pop(); if (!snapshot) return;
            this.map = snapshot.map; this.selected = snapshot.selected;
        }
    }
    const exported = { id, newRhythmBar, parse, validate, validateCatalog, validateTemplateRows, positions, hasHits, meterMismatch, sharedColors, Draft, meters, meterFor, fromLegacy, label, collectDetails, groupEntries };
    if (typeof module !== 'undefined' && module.exports) module.exports = exported;
    else root.Vz2SongMapModel = exported;
}(typeof window === 'undefined' ? globalThis : window));
