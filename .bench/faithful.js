// Faithful replay of the REAL browser interaction: wheel-zoom toward the mouse,
// with the mouse parked on the rendered "eight" glyphs. Mirrors alphabetizerViewer.js
// zoom()/pixelToCoord()/wheel math and draw()'s top-of-band text anchoring exactly.
const h = require('./harness.js');
const Decimal = require('decimal.js');

const H = 1080;                 // canvas.height (window.innerHeight)
const ZF = 1.4;                 // zoomWheelFactor; wheel-in uses 1/ZF

function calc(top, bottom) {
    h.setView(top, bottom);     // == calcViewDependentVars (sets minCoordHeight + precision)
    const t0 = process.hrtime.bigint();
    const words = h.calcWords();
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    return { words, ms };
}
const pixelToCoord = (top, bottom, py) => top.plus(bottom.minus(top).times(py / H));
const topPixelOf  = (top, bottom, c) => H * (c.minus(top).div(bottom.minus(top)).toNumber());

// mouseAt: 'center' parks the mouse at the vertical middle of eight's band (points at the
// gap toward the next word); 'top' parks it just inside the top of the glyphs (zoom into
// eight's own interior, so its children should fill in below).
function scenario(label, mouseAt, steps) {
    console.log('\n=== ' + label + ' ===');
    console.log('step  eightBand(px)   frame(ms)   wordsBelowEight');
    let top = new Decimal(0), bottom = new Decimal(1);
    let words = calc(top, bottom).words;
    for (let step = 0; step <= steps; step++) {
        const idx = words.findIndex(w => w[0] === 'eight');
        if (idx < 0) {
            console.log(String(step).padStart(4), '  >>> EIGHT IS GONE. top words:',
                words.slice(1, 5).map(w => JSON.stringify(w[0]).slice(0, 24)));
            return;
        }
        const coord = words[idx][1];
        const nextCoord = words[idx + 1][1];
        const tp = topPixelOf(top, bottom, coord);
        const bp = topPixelOf(top, bottom, nextCoord);
        // A real user points at the VISIBLE glyphs. Use the midpoint of the on-screen portion
        // of eight's band (clamped to [0,H]); when the band overflows the screen this is just
        // the middle of the screen -- where you'd naturally point at a screen-filling word.
        const visTop = Math.max(0, tp), visBot = Math.min(H, bp);
        const rawY = mouseAt === 'center' ? (visTop + visBot) / 2 : Math.min(tp + 8, (visTop + visBot) / 2);
        const mouseY = Math.max(0, Math.min(H, rawY));
        const mouseCoord = pixelToCoord(top, bottom, mouseY);

        const range = bottom.minus(top);
        const newRange = range.div(ZF);
        const rel = mouseCoord.minus(top).div(range);
        const newTop = mouseCoord.minus(newRange.times(rel));
        const newBottom = newTop.plus(newRange);

        const r = calc(newTop, newBottom);
        top = newTop; bottom = newBottom; words = r.words;
        const below = words.slice(idx + 1, idx + 4).map(w => JSON.stringify(w[0]).slice(0, 22)).join(' ');
        console.log(String(step).padStart(4),
            (bp - tp).toFixed(1).padStart(11),
            r.ms.toFixed(1).padStart(11), '   ', below);
    }
    console.log('  (eight still present after', steps, 'zoom steps)');
}

scenario('zoom on eight, mouse at band CENTER', 'center', 30);
scenario('zoom into eight INTERIOR, mouse near top of glyphs', 'top', 30);
