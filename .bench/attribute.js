// Attribute extend() calls to the function that triggered them, for one worst frame.
const fs = require('fs');
const path = require('path');
const Decimal = require('decimal.js');

const root = path.join(__dirname, '..');
const wnSrc = fs.readFileSync(path.join(root, 'wordedNumber.js'), 'utf8');
const wfSrc = fs.readFileSync(path.join(root, 'wordFinder.js'), 'utf8');
const CANVAS_W = 1920, CANVAS_H = 1080, minPixelHeight = 1.0, strictness = 0.25;

let TAG = 'other';
const counts = {};
const factory = new Function('Decimal', 'tag', 'bump', `
    let trueTop = new Decimal(0), trueBottom = new Decimal(1), minCoordHeight = new Decimal(0);
    ${wnSrc}
    ${wfSrc}
    const _ext = WordedNumber.prototype.extend;
    WordedNumber.prototype.extend = function (s) { bump(); return _ext.call(this, s); };
    // wrap the suspects so we know who's spending
    const _max = maxReachable, _min = minReachableWord, _ftw = findTopWord,
          _cb = collectBelow, _gwn = getWordedNumber;
    maxReachable = function(w){ const p=tag('maxReachable'); try { return _max(w); } finally { tag(p); } };
    minReachableWord = function(w){ const p=tag('minReachableWord'); try { return _min(w); } finally { tag(p); } };
    getWordedNumber = function(a,b){ const p=tag('getWordedNumber'); try { return _gwn(a,b); } finally { tag(p); } };
    findTopWord = function(l){ const p=tag('findTopWord'); try { return _ftw(l); } finally { tag(p); } };
    collectBelow = function(s,o){ const p=tag('collectBelow'); try { return _cb(s,o); } finally { tag(p); } };
    function setView(top, bottom) {
        trueTop = new Decimal(top); trueBottom = new Decimal(bottom);
        minCoordHeight = trueBottom.minus(trueTop).times(${minPixelHeight}).div(${CANVAS_H});
        Decimal.set({ precision: Math.ceil(${strictness} * ${CANVAS_W} / ${minPixelHeight}) });
    }
    return { calcWords, setView };
`);
const api = factory(Decimal,
    (t) => { const prev = TAG; if (t !== undefined) TAG = t; return prev; },
    () => { counts[TAG] = (counts[TAG] || 0) + 1; });

const H = 1080, ZF = 1.4;
const pixelToCoord = (top, bottom, py) => top.plus(bottom.minus(top).times(py / H));
const topPixelOf = (top, bottom, c) => H * (c.minus(top).div(bottom.minus(top)).toNumber());
const ms = t0 => Number(process.hrtime.bigint() - t0) / 1e6;

// zoom into "thirteen" to its worst frame, then attribute that single frame
const target = 'thirteen';
let top = new Decimal(0), bottom = new Decimal(1);
api.setView(top, bottom); let words = api.calcWords();
for (let step = 0; step < 28; step++) {
    const idx = words.findIndex(w => w[0] === target); if (idx < 0) break;
    const tp = topPixelOf(top, bottom, words[idx][1]);
    const bp = topPixelOf(top, bottom, words[idx + 1] ? words[idx + 1][1] : bottom);
    const mouseY = Math.max(0, Math.min(H, (Math.max(0, tp) + Math.min(H, bp)) / 2));
    const mc = pixelToCoord(top, bottom, mouseY);
    const range = bottom.minus(top), nr = range.div(ZF), rel = mc.minus(top).div(range);
    top = mc.minus(nr.times(rel)); bottom = top.plus(nr);
    api.setView(top, bottom); words = api.calcWords();
}
// now measure+attribute one frame at this depth
for (const k in counts) delete counts[k];
TAG = 'other';
api.setView(top, bottom);
const t = process.hrtime.bigint();
api.calcWords();
const dt = ms(t);
console.log(`${target} frame: ${dt.toFixed(0)}ms`);
const total = Object.values(counts).reduce((a, b) => a + b, 0);
console.log(`total extend() = ${total}`);
for (const [k, v] of Object.entries(counts).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${k.padEnd(16)} ${String(v).padStart(7)}  ${(100 * v / total).toFixed(1)}%`);
}
