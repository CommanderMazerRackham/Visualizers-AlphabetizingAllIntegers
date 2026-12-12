// Where does the time actually go? Separate grammar-object cost from search cost.
const fs = require('fs');
const path = require('path');
const Decimal = require('decimal.js');
const h = require('./harness.js');

// --- Load WordedNumber standalone so we can poke at it directly ---
const root = path.join(__dirname, '..');
const wnSrc = fs.readFileSync(path.join(root, 'wordedNumber.js'), 'utf8');
const mod = { exports: {} };
new Function('module', wnSrc)(mod);
const WordedNumber = mod.exports.WordedNumber;

function ms(t0) { return Number(process.hrtime.bigint() - t0) / 1e6; }

// 1) Raw object cost: how expensive is extend() + getValidNexts() per node?
//    Walk many random valid paths and count constructions.
let builds = 0;
const origExtend = WordedNumber.prototype.extend;
WordedNumber.prototype.extend = function (s) { builds++; return origExtend.call(this, s); };

function randomWalk(maxLen) {
    let w = new WordedNumber();
    while (!w.isTerminated && w.numberText.length < maxLen) {
        const nexts = w.getValidNexts();
        if (nexts.length === 0) break;
        w = w.extend(nexts[(Math.random() * nexts.length) | 0]);
    }
    return w;
}

builds = 0;
let t0 = process.hrtime.bigint();
const N = 20000;
let totLen = 0;
for (let i = 0; i < N; i++) totLen += randomWalk(60).numberText.length;
const walkMs = ms(t0);
console.log(`Grammar object cost:`);
console.log(`  ${N} random walks, ${builds} extend() calls`);
console.log(`  ${walkMs.toFixed(1)}ms total => ${(walkMs / builds * 1000).toFixed(2)}us per extend()+getValidNexts()`);
console.log(`  avg final length ${(totLen / N).toFixed(1)} chars\n`);

// 2) calcWords cost at increasing zoom depth, zooming toward "eight" band-center.
const H = 1080, ZF = 1.4;
const pixelToCoord = (top, bottom, py) => top.plus(bottom.minus(top).times(py / H));
const topPixelOf = (top, bottom, c) => H * (c.minus(top).div(bottom.minus(top)).toNumber());

console.log(`calcWords cost zooming into "eight":`);
let top = new Decimal(0), bottom = new Decimal(1);
h.setView(top, bottom);
let words = h.calcWords();
for (let step = 0; step <= 30; step++) {
    const idx = words.findIndex(w => w[0] === 'eight');
    h.setView(top, bottom);
    const t = process.hrtime.bigint();
    words = h.calcWords();
    const dt = ms(t);
    if (step % 3 === 0 || dt > 50) {
        console.log(`  step ${String(step).padStart(2)}  ${dt.toFixed(1).padStart(8)}ms  words=${words.length}  eight@${idx}`);
    }
    if (idx < 0) break;
    const tp = topPixelOf(top, bottom, words[idx][1]);
    const bp = topPixelOf(top, bottom, words[idx + 1][1]);
    const visTop = Math.max(0, tp), visBot = Math.min(H, bp);
    const mouseY = Math.max(0, Math.min(H, (visTop + visBot) / 2));
    const mc = pixelToCoord(top, bottom, mouseY);
    const range = bottom.minus(top), nr = range.div(ZF);
    const rel = mc.minus(top).div(range);
    top = mc.minus(nr.times(rel)); bottom = top.plus(nr);
}
