const h = require('./harness.js');
const Decimal = require('decimal.js');

const eight = h.getCoord('eight');

function run(label, top, bottom, dump) {
    h.setView(new Decimal(top), new Decimal(bottom));
    const t0 = process.hrtime.bigint();
    const words = h.calcWords();
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    const hasEight = words.some(w => w[0] === 'eight');
    console.log(label.padEnd(14), ms.toFixed(1).padStart(7) + 'ms', 'words', String(words.length).padStart(4),
        'eight?', hasEight ? 'YES' : 'no');
    if (dump) for (const w of words.slice(0, dump)) console.log('   ', JSON.stringify(w[0]).slice(0, 50));
}

run('full', 0, 1, 6);
console.log();
let half = new Decimal('0.02');
for (let i = 0; i < 9; i++) { half = half.div(6); run('eight z-' + (i+1), eight.minus(half), eight.plus(half)); }
