const h = require('./harness.js');
const Decimal = require('decimal.js');

function timeCall(label, limit, goingDown) {
    const t0 = process.hrtime.bigint();
    const r = h.getWordedNumber(new Decimal(limit), goingDown);
    const t1 = process.hrtime.bigint();
    console.log(label.padEnd(40), (Number(t1 - t0) / 1e6).toFixed(2) + 'ms',
        r ? JSON.stringify(r[0]).slice(0, 50) : 'null');
}

h.setView(new Decimal(0), new Decimal(1));
console.log('--- full view, successor (known fast) ---');
timeCall('successor @0.5', '0.5', false);
timeCall('successor @0.2148', '0.2148', false);

console.log('--- full view, predecessor (suspect) ---');
timeCall('predecessor @0.9', '0.9', true);
