const h = require('./harness.js');
const Decimal = require('decimal.js');

// Simulate one frame of the proposed bottom-up pixel walk and time it.
function frame(top, bottom) {
    h.setView(top, bottom);
    const trueTop = h.getTop(), trueBottom = h.getBottom();
    const minCoord = h.getMinCoord();
    let calls = 0;
    const words = [];
    const t0 = process.hrtime.bigint();

    calls++; const anchor = h.getWordedNumber(trueBottom, false); // first word below bottom
    calls++; let cur = h.getWordedNumber(trueBottom, true);       // first word on screen (latest <= bottom)
    let guard = 0;
    let worstCall = 0;
    while (cur && guard++ < 5000) {
        if (new Decimal(cur[1]).lt(trueTop)) break;
        words.push(cur);
        const c0 = process.hrtime.bigint();
        calls++;
        const next = h.getWordedNumber(new Decimal(cur[1]).minus(minCoord), true);
        const c1 = process.hrtime.bigint();
        worstCall = Math.max(worstCall, Number(c1 - c0) / 1e6);
        if (!next) break;
        if (new Decimal(next[1]).gte(cur[1])) break; // safety: must strictly ascend
        cur = next;
    }
    const t1 = process.hrtime.bigint();
    const ms = Number(t1 - t0) / 1e6;
    return { ms, calls, worstCall, count: words.length,
             top: words[words.length-1], bottom: words[0] };
}

function show(label, top, bottom) {
    const r = frame(top, bottom);
    console.log(
        label.padEnd(28),
        'frame', r.ms.toFixed(1).padStart(7) + 'ms',
        'calls', String(r.calls).padStart(5),
        'worst', r.worstCall.toFixed(2).padStart(6) + 'ms',
        'words', String(r.count).padStart(5));
    if (r.bottom) console.log('     bottom:', JSON.stringify(r.bottom[0]).slice(0, 60));
    if (r.top)    console.log('     top:   ', JSON.stringify(r.top[0]).slice(0, 60));
}

const eight = h.getCoord('eight');
console.log('eight coord ~', eight.toString().slice(0, 12));

show('full [0,1]', new Decimal(0), new Decimal(1));
show('mid zoom 0.2-0.3', new Decimal('0.2'), new Decimal('0.3'));

// Progressive zoom into "eight": narrow window centered on eight's coord.
let half = new Decimal('0.05');
for (let i = 0; i < 8; i++) {
    half = half.div(8);
    const top = eight.minus(half);
    const bottom = eight.plus(half);
    show('zoom into eight e-' + (i+1), top, bottom);
}

// Deep zoom into an accumulation zone: just above eight, where nested monsters pile up.
let lo = eight, hi = eight.plus(h.getBasePower(6));
for (let i = 0; i < 6; i++) {
    const mid = lo.plus(hi).div(2);
    hi = mid; // keep shrinking toward eight from above (accumulation side)
    show('accum above eight d-' + (i+1), lo, hi);
}
