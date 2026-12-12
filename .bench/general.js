// Generality check: zoom (mouse at visible-band center) into several different target words
// and confirm each stays present and readable across many zoom steps. Mirrors the viewer.
const h = require('./harness.js');
const Decimal = require('decimal.js');
const H = 1080, ZF = 1.4;

function calc(top, bottom) { h.setView(top, bottom); return h.calcWords(); }
const pixelToCoord = (top, bottom, py) => top.plus(bottom.minus(top).times(py / H));
const topPixelOf  = (top, bottom, c) => H * (c.minus(top).div(bottom.minus(top)).toNumber());

function zoomInto(target, steps) {
    let top = new Decimal(0), bottom = new Decimal(1);
    let words = calc(top, bottom);
    let worst = 0, lostAt = -1, sawChild = false;
    for (let step = 0; step <= steps; step++) {
        const idx = words.findIndex(w => w[0] === target);
        if (idx < 0) { lostAt = step; break; }
        if (words.length > idx + 1 && words[idx + 1][0] !== target &&
            words[idx + 1][0].startsWith(target.slice(0, 2)) && words[idx + 1][0] !== 'eleven') sawChild = true;
        const tp = topPixelOf(top, bottom, words[idx][1]);
        const bp = topPixelOf(top, bottom, words[idx + 1][1]);
        const visTop = Math.max(0, tp), visBot = Math.min(H, bp);
        const mouseY = Math.max(0, Math.min(H, (visTop + visBot) / 2));
        const mouseCoord = pixelToCoord(top, bottom, mouseY);
        const range = bottom.minus(top), newRange = range.div(ZF);
        const rel = mouseCoord.minus(top).div(range);
        const newTop = mouseCoord.minus(newRange.times(rel));
        top = newTop; bottom = newTop.plus(newRange);
        const t0 = process.hrtime.bigint();
        words = calc(top, bottom);
        worst = Math.max(worst, Number(process.hrtime.bigint() - t0) / 1e6);
    }
    console.log(target.padEnd(10),
        lostAt < 0 ? 'KEPT all ' + steps + ' steps' : '>>> LOST at step ' + lostAt,
        '  worstFrame', worst.toFixed(1) + 'ms');
}

for (const t of ['eight', 'nine', 'seven', 'six', 'four', 'forty', 'twelve', 'twenty', 'ten', 'thirteen']) {
    zoomInto(t, 28);
}
