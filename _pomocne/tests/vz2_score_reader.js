'use strict';
const assert = require('node:assert/strict');
const { strokes } = require('../../js/vz2-bar-detail');
const glyphs = new Map(strokes.map(symbol => [symbol.kind, symbol.glyph]));

module.exports = async function checkScore(parent, score) {
    const grid = parent.locator('.beat-reader .beat-score');
    await grid.waitFor({state:'attached'});
    assert.equal(await grid.getAttribute('data-score-id'), score.id);
    assert.deepEqual(await grid.locator('.beat-name').allTextContents(),
        score.rows.map((row,i) => row.label.trim() || row.instrument || 'Řádek ' + (i+1)));
    assert.deepEqual(await grid.locator('.beat-hit').allTextContents(),
        score.rows.flatMap(row => row.cells.map(kind => glyphs.get(kind))));
    assert.equal(await grid.locator('.beat-start').count(), score.meter.numerator * score.rows.length);
    assert.equal(await grid.locator('button, input, select, textarea, .beat-keys').count(), 0);
    if (score.rows.length) {
        assert.equal(await grid.locator('.beat-meter').textContent(), score.meter.numerator+'/'+score.meter.denominator);
        assert.deepEqual((await grid.locator('small').allTextContents()).filter(Boolean),
            Array.from({length:score.meter.numerator},(_,i) => String(i+1)));
    }
};
