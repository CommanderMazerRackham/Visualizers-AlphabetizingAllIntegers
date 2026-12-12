// Throwaway benchmark harness. Loads wordedNumber.js + wordFinder.js in one scope
// with the view globals they expect, exposing the search primitives for timing.
const fs = require('fs');
const path = require('path');
const Decimal = require('decimal.js');

const root = path.join(__dirname, '..');
const wnSrc = fs.readFileSync(path.join(root, 'wordedNumber.js'), 'utf8');
const wfSrc = fs.readFileSync(path.join(root, 'wordFinder.js'), 'utf8');

// Fake canvas dims (1920x1080) so we mirror calcViewDependentVars precision math.
const CANVAS_W = 1920, CANVAS_H = 1080;
const minPixelHeight = 1.0;
const strictness = 0.25;

const factory = new Function('Decimal', 'module', `
    let trueTop = new Decimal(0);
    let trueBottom = new Decimal(1);
    let minCoordHeight = new Decimal(0);
    ${wnSrc}
    ${wfSrc}
    function setView(top, bottom) {
        trueTop = new Decimal(top);
        trueBottom = new Decimal(bottom);
        const denom = trueBottom.minus(trueTop);
        minCoordHeight = denom.times(${minPixelHeight}).div(${CANVAS_H});
        const precision = Math.ceil(${strictness} * ${CANVAS_W} / ${minPixelHeight});
        Decimal.set({ precision });
        setMaxWordChars(Math.ceil(precision / 1.4));
    }
    function getMinCoord() { return minCoordHeight; }
    return { getWordedNumber, getCoord, getBasePower, calcWords, setView, getMinCoord,
             getTop: () => trueTop, getBottom: () => trueBottom };
`);

module.exports = factory(Decimal, {});
