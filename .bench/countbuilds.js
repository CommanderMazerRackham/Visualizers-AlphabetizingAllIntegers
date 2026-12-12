// Count grammar-object builds during the slow frames, to prove search-vs-grammar.
const fs = require('fs');
const path = require('path');
const Decimal = require('decimal.js');

const root = path.join(__dirname, '..');
const wnSrc = fs.readFileSync(path.join(root, 'wordedNumber.js'), 'utf8');
const wfSrc = fs.readFileSync(path.join(root, 'wordFinder.js'), 'utf8');
const CANVAS_W = 1920, CANVAS_H = 1080, minPixelHeight = 1.0, strictness = 0.25;

// Instrument: a global counter the grammar bumps in its constructor.
let BUILDS = 0;
const factory = new Function('Decimal', 'bump', `
    let trueTop = new Decimal(0), trueBottom = new Decimal(1), minCoordHeight = new Decimal(0);
    ${wnSrc.replace('constructor(', 'constructor(/*c*/')}
    const _O = WordedNumber; // wrap to count instantiations
    ${wfSrc}
    function setView(top, bottom) {
        trueTop = new Decimal(top); trueBottom = new Decimal(bottom);
        minCoordHeight = trueBottom.minus(trueTop).times(${minPixelHeight}).div(${CANVAS_H});
        Decimal.set({ precision: Math.ceil(${strictness} * ${CANVAS_W} / ${minPixelHeight}) });
    }
    // patch extend to bump
    const _ext = WordedNumber.prototype.extend;
    WordedNumber.prototype.extend = function (s) { bump(); return _ext.call(this, s); };
    return { calcWords, setView };
`);
const api = factory(Decimal, () => { BUILDS++; });

const H = 1080, ZF = 1.4;
const pixelToCoord = (top, bottom, py) => top.plus(bottom.minus(top).times(py / H));
const topPixelOf = (top, bottom, c) => H * (c.minus(top).div(bottom.minus(top)).toNumber());
const ms = t0 => Number(process.hrtime.bigint() - t0) / 1e6;

for (const target of ['ten', 'thirteen', 'twelve', 'six']) {
    let top = new Decimal(0), bottom = new Decimal(1);
    api.setView(top, bottom);
    let words = api.calcWords();
    let worstMs = 0, worstBuilds = 0, worstStep = -1;
    for (let step = 0; step <= 28; step++) {
        const idx = words.findIndex(w => w[0] === target);
        if (idx < 0) break;
        api.setView(top, bottom);
        BUILDS = 0;
        const t = process.hrtime.bigint();
        words = api.calcWords();
        const dt = ms(t);
        if (dt > worstMs) { worstMs = dt; worstBuilds = BUILDS; worstStep = step; }
        const tp = topPixelOf(top, bottom, words[idx][1]);
        const bp = topPixelOf(top, bottom, words[idx + 1] ? words[idx + 1][1] : bottom);
        const mouseY = Math.max(0, Math.min(H, (Math.max(0, tp) + Math.min(H, bp)) / 2));
        const mc = pixelToCoord(top, bottom, mouseY);
        const range = bottom.minus(top), nr = range.div(ZF), rel = mc.minus(top).div(range);
        top = mc.minus(nr.times(rel)); bottom = top.plus(nr);
    }
    console.log(`${target.padEnd(9)} worst ${worstMs.toFixed(0).padStart(4)}ms @step${worstStep}  builds=${worstBuilds}  => ${(worstMs*1000/Math.max(1,worstBuilds)).toFixed(2)}us/build`);
}
