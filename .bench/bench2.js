const h = require('./harness.js');
const Decimal = require('decimal.js');

// Top-down pixel walk using the FAST successor search (earliest word >= pos).
function frame(top, bottom) {
    h.setView(new Decimal(top), new Decimal(bottom));
    const trueTop = h.getTop(), trueBottom = h.getBottom();
    const minCoord = h.getMinCoord();
    let calls = 0, worstCall = 0;
    const words = [];
    const t0 = process.hrtime.bigint();

    let pos = trueTop;
    let guard = 0;
    while (guard++ < 5000) {
        const c0 = process.hrtime.bigint();
        calls++;
        const w = h.getWordedNumber(pos, false); // earliest word >= pos
        const c1 = process.hrtime.bigint();
        worstCall = Math.max(worstCall, Number(c1 - c0) / 1e6);
        if (!w) break;
        words.push(w);
        if (new Decimal(w[1]).gt(trueBottom)) break; // first word past bottom anchors draw, then stop
        pos = new Decimal(w[1]).plus(minCoord);      // next word at least one pixel down
    }
    const t1 = process.hrtime.bigint();
    return { ms: Number(t1 - t0) / 1e6, calls, worstCall, count: words.length, words };
}

function show(label, top, bottom, dump) {
    const r = frame(top, bottom);
    console.log(label.padEnd(26),
        'frame', r.ms.toFixed(1).padStart(7) + 'ms',
        'calls', String(r.calls).padStart(5),
        'worst', r.worstCall.toFixed(2).padStart(6) + 'ms',
        'words', String(r.count).padStart(5));
    if (dump) {
        for (const w of r.words.slice(0, dump)) {
            console.log('       ', JSON.stringify(w[0]).slice(0, 55), '@', w[1].toString().slice(0, 14));
        }
    }
    return r;
}

const eight = h.getCoord('eight');
console.log('eight coord ~', eight.toString().slice(0, 14), '\n');

show('full [0,1]', 0, 1, 12);
console.log();
show('mid 0.2-0.3', '0.2', '0.3');

// Progressive zoom into eight; show which words appear so we can check eight persists.
console.log('\n--- zoom into "eight", dump top 8 each ---');
let half = new Decimal('0.02');
for (let i = 0; i < 10; i++) {
    half = half.div(6);
    show('eight z-' + (i + 1), eight.minus(half), eight.plus(half), 8);
    console.log();
}
