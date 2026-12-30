(function (root) {
    'use strict';
    const node = typeof module !== 'undefined' && module.exports;
    const Model = node ? require('./vz2-song-map-model') : root.Vz2SongMapModel;
    const Detail = node ? require('./vz2-bar-detail') : root.Vz2BarDetail;
    const symbols = new Map(Detail.strokes.map(symbol => [symbol.kind, symbol]));
    const subdivisions = {
        eighth: 'Osminy', triplet: 'Trioly', sixteenth: 'Šestnáctiny',
        sextuplet: 'Sextoly', thirtySecond: 'Dvaatřicetiny'
    };
    const meterKey = meter => meter.numerator + '/' + meter.denominator;
    function meterFor(key) {
        if (key === '3/8' || key === '12/8') {
            const numerator = Number(key.split('/')[0]);
            return { numerator, denominator: 8, groups: Array(numerator / 3).fill(3) };
        }
        return Model.meterFor(key);
    }
    function newRow(score, instrument = null) {
        return { id: Model.id(), instrument, label: '', cells: Array(Model.positions(score.meter, score.grid)).fill(null) };
    }
    const builtins = [
        ['Základ', ['HH', 'SD', 'BD']],
        ['Rock', ['CR', 'RD', 'HH', 'SD', 'T1', 'T2', 'FT', 'BD']],
        ['Jazz', ['RD', 'HH', 'SD', 'BD', 'HF']]
    ].map(([name, instruments]) => ({ name, rows: instruments.map(instrument => ({ instrument, label: '' })) }));
    function create(meter) {
        const score = { id: Model.id(), version: 2, meter: structuredClone(meter), grid: { subdivision: 'sixteenth' } };
        score.rows = builtins[0].rows.map(row => newRow(score, row.instrument));
        return score;
    }
    const rowName = (row, index) => row.label.trim() || row.instrument || 'Řádek ' + (index + 1);

    function templateRows(score) {
        return score.rows.map(({ instrument, label }) => ({ instrument, label }));
    }

    function applyTemplate(score, template) {
        Model.validateTemplateRows(template.rows);
        const remaining = [...score.rows];
        const rows = template.rows.map(({ instrument, label }) => {
            // Match repeated instruments one-to-one, preserving identity and timing.
            const index = remaining.findIndex(row => row.instrument === instrument && row.label === label);
            if (index < 0) return { ...newRow(score, instrument), label };
            const [row] = remaining.splice(index, 1);
            return row;
        });
        const kept = remaining.filter(row => row.cells.some(Boolean));
        const next = { ...score, rows: rows.concat(kept) };
        Model.validateCatalog([next]);
        return { score: next, kept: kept.length };
    }

    function textPreview(score) {
        const perBeat = Model.positions(score.meter, score.grid) / score.meter.numerator;
        const labels = score.rows.map(rowName);
        const width = Math.max(0, ...labels.map(name => Detail.graphemes(name).length));
        // A ghost note occupies one column. Only widen columns which need it.
        const sizes = Array(Model.positions(score.meter, score.grid)).fill(1);
        const lines = score.rows.map(row => row.cells.map((kind, i) => {
            const glyph = symbols.get(kind).glyph;
            sizes[i] = Math.max(sizes[i], glyph.length);
            return glyph;
        }));
        return [meterKey(score.meter) + ' · ' + subdivisions[score.grid.subdivision], ...lines.map((line, index) => {
            const name = labels[index];
            const prefix = name + ' '.repeat(width - Detail.graphemes(name).length);
            return prefix + ' ' + line.map((glyph, i) =>
                (i % perBeat === 0 ? '| ' : '') + glyph.padEnd(sizes[i]) + ' ').join('') + '|';
        })].join('\n');
    }

    // Compare time from the start in whole-note units, including denominator changes.
    function convert(score, meter, subdivision) {
        const grid = { subdivision }, lost = [];
        const count = Model.positions(meter, grid);
        const before = Model.positions(score.meter, score.grid) / score.meter.numerator * score.meter.denominator;
        const after = count / meter.numerator * meter.denominator;
        const rows = score.rows.map((row, index) => {
            const cells = Array(count).fill(null);
            row.cells.forEach((kind, i) => {
                if (kind === null) return;
                const target = i * after / before;
                if (Number.isInteger(target) && target < count) cells[target] = kind;
                else lost.push({ name: rowName(row, index), position: i + 1, glyph: symbols.get(kind).glyph });
            });
            return { ...row, cells };
        });
        return { score: { ...score, rows, meter, grid }, lost };
    }

    function paint(cell, kind, name, position) {
        const symbol = symbols.get(kind);
        cell.textContent = symbol.glyph;
        cell.dataset.empty = String(kind === null);
        cell.dataset.wide = String(symbol.glyph.length > 1);
        cell.setAttribute('aria-label', name + ', pozice ' + (position + 1) + ', ' + symbol.title);
    }
    // A reader uses the same notation without controls, pointer handlers or keyboard.
    function render(score, editor) {
        const grid = document.createElement('div');
        grid.className = 'beat-grid beat-score';
        const count = Model.positions(score.meter, score.grid);
        const perBeat = count / score.meter.numerator;
        grid.style.setProperty('--positions', count);
        grid.style.setProperty('--instruments', score.rows.length);
        if (!score.rows.length) {
            grid.classList.add('beat-no-rows');
            grid.textContent = editor ? 'Přidej první nástroj tlačítkem + Řádek.' : 'Bez nástrojů';
            return grid;
        }
        function item(tag, className, text) {
            const element = document.createElement(tag);
            if (tag === 'button') element.type = 'button';
            element.className = className;
            element.textContent = text;
            grid.append(element);
            return element;
        }
        score.rows.forEach((row, index) => {
            const name = rowName(row, index);
            const header = item(editor ? 'button' : 'span', 'beat-name', name);
            header.title = [name, Detail.instruments[row.instrument]].filter(Boolean).join(' · ');
            if (editor) editor.row(header, index);
            row.cells.forEach((kind, i) => {
                const cell = item(editor ? 'button' : 'span', 'beat-hit', '');
                if (i % perBeat === 0) cell.classList.add('beat-start');
                paint(cell, kind, name, i);
                if (editor) cell.addEventListener('click', () => editor.write(index, i, cell));
            });
        });
        item('strong', 'beat-meter', meterKey(score.meter));
        for (let i = 0; i < count; i++) item('small', '', i % perBeat === 0 ? i / perBeat + 1 : '');
        return grid;
    }
    function reader(score) {
        const view = document.createElement('div');
        view.className = 'beat-reader';
        view.setAttribute('role', 'group');
        view.setAttribute('aria-label', meterKey(score.meter) + ' · ' + subdivisions[score.grid.subdivision]);
        const grid = render(score);
        grid.dataset.scoreId = score.id;
        grid.toggleAttribute('data-dense', Model.positions(score.meter, score.grid) > 16);
        view.append(grid);
        return view;
    }

    // Shared scores can occur thousands of times. Limit the initial DOM of long lists.
    function listReader(catalog = []) {
        const scores = new Map(catalog.map(score => [score.id, score]));
        let cells = 0;
        return ref => {
            const score = scores.get(ref);
            if (!score) return null;
            cells += score.rows.length * Model.positions(score.meter, score.grid);
            if (cells <= 12000) return reader(score);
            const block = document.createElement('details');
            const title = document.createElement('summary');
            title.textContent = 'Detail taktu · ' + meterKey(score.meter) + ' · ' + subdivisions[score.grid.subdivision];
            block.append(title);
            block.addEventListener('toggle', () => {
                if (block.open) block.append(reader(score));
                else block.replaceChildren(title);
            });
            return block;
        };
    }

    // Technical previews retain the complete original for diagnostics and unknown versions.
    function mapPreview(body) {
        const source = document.createElement('pre');
        source.className = 'content-preview';
        source.textContent = body;
        let map;
        try { map = Model.parse(body); } catch (_) { return source; }
        const entries = Model.collectDetails(map.sections, map.details);
        if (!entries.size) return source;
        const preview = document.createElement('div');
        const read = listReader(map.details);
        for (const [detail, links] of entries) {
            const title = document.createElement('h3');
            title.textContent = links.map(link => link.section + ' · takt ' + link.number).join(', ');
            const notation = typeof detail === 'string' ? document.createElement('pre') : read(detail.id);
            if (typeof detail === 'string') notation.textContent = detail;
            preview.append(title, notation);
        }
        const raw = document.createElement('details');
        const title = document.createElement('summary');
        title.textContent = 'Zdrojová data mapy';
        raw.append(title, source);
        preview.append(raw);
        return preview;
    }

    const api = { create, meterFor, meterKey, subdivisions, newRow, rowName, convert, render, paint, reader,
        listReader, mapPreview, builtins, templateRows, applyTemplate, textPreview };
    if (node) module.exports = api;
    else root.Vz2BeatScore = api;
}(typeof window === 'undefined' ? globalThis : window));
