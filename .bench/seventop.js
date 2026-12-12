// Zoom into the TOP of "seven" (mouse parked just below seven's top edge) and watch the
// top-of-view word across steps. Before the fix it churned through deep -illi- monsters.
// We want: a stable, smoothly-refining sequence (seven -> seven + nesting...), never flicker.
const h = require('./harness.js');
const Decimal = require('decimal.js');

const H = 1080, ZF = 1.4;
const pixelToCoord = (top, bottom, py) => top.plus(bottom.minus(top).times(py / H));
const topPixelOf = (top, bottom, c) => H * (c.minus(top).div(bottom.minus(top)).toNumber());

function calc(top, bottom) {
    h.setView(top, bottom);
    const t0 = process.hrtime.bigint();
    const words = h.calcWords();
    return { words, ms: Number(process.hrtime.bigint() - t0) / 1e6 };
}

let top = new Decimal(0), bottom = new Decimal(1);
let words = calc(top, bottom).words;

// Aim the mouse at seven's coordinate (the top of its glyphs).
const target = 'seven';
let prevTopWord = null;
console.log('step  frame(ms)   topWord');
for (let step = 0; step <= 45; step++) {
    // top word is words[1] (words[0] is the "Integers:" title)
    const topWord = words[1] ? words[1][0] : '(none)';
    const flag = (prevTopWord !== null && topWord !== prevTopWord) ? '   <-- CHANGED' : '';
    const r0 = calc(top, bottom);
    console.log(String(step).padStart(4), r0.ms.toFixed(1).padStart(9), '  ',
        JSON.stringify(topWord).slice(0, 60), flag);
    prevTopWord = topWord;

    // park mouse at seven's coord if visible, else just below the top edge
    const sevenCoord = new Decimal(h.getCoord(target));
    let mouseY = topPixelOf(top, bottom, sevenCoord);
    if (mouseY < 0 || mouseY > H) mouseY = 8; // seven off-screen: point near very top
    mouseY = Math.max(0, Math.min(H, mouseY + 4));
    const mouseCoord = pixelToCoord(top, bottom, mouseY);

    const range = bottom.minus(top);
    const newRange = range.div(ZF);
    const rel = mouseCoord.minus(top).div(range);
    top = mouseCoord.minus(newRange.times(rel));
    bottom = top.plus(newRange);
    words = calc(top, bottom).words;
}
