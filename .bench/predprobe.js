// Measure predecessor (getWordedNumber(limit,true)) cost at void points near "eight",
// the case findTopWord can't cover. One such call per frame would be the cost of covering it.
const h = require('./harness.js');
const Decimal = require('decimal.js');

const eight = h.getCoord('eight');
const eleven = h.getCoord('eleven');
console.log('eight ', eight.toString().slice(0, 16));
console.log('eleven', eleven.toString().slice(0, 16));
console.log('void width ~', eleven.minus(eight).toString().slice(0, 12), '\n');

// Simulate progressively deeper views centered on a fixed void point between eight and eleven.
const voidPoint = eight.plus(eleven.minus(eight).times(0.5)); // middle of the void
for (let i = 1; i <= 12; i++) {
    const range = eleven.minus(eight).div(Decimal.pow(1.4, i)); // shrinking view
    const top = voidPoint.minus(range.div(2));
    h.setView(top, top.plus(range));
    const t0 = process.hrtime.bigint();
    const w = h.getWordedNumber(top, true); // predecessor of the top edge
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    console.log('depth', String(i).padStart(2),
        'pred(top)', ms.toFixed(1).padStart(9) + 'ms',
        w ? '  ' + JSON.stringify(w[0]).slice(0, 50) + ' (len ' + w[0].length + ')' : '  null');
}
