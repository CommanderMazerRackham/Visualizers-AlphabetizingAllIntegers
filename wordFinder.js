
const base = 25;
const letters = " abcdefghilmnopqrstuvwxyz";
const letterRank = {
    " ": 0, "a": 1, "b": 2, "c": 3, "d": 4, "e": 5, "f": 6, "g": 7, "h": 8, "i": 9, "l": 10, 
    "m": 11, "n": 12, "o": 13, "p": 14, "q": 15, "r": 16, "s": 17, "t": 18, "u": 19, "v": 20, 
    "w": 21, "x": 22, "y": 23, "z": 24
}
const basePow = [new Decimal(1)]; 
const tenPow = [new Decimal(1)];
const digitDict = [[]];
function getBasePower(position) {
    while (basePow.length <= position) {
        basePow.push(basePow[basePow.length - 1].div(base));
    }
    return basePow[position];
}
function getTenPower(position) {
    while (tenPow.length <= position) {
        tenPow.push(tenPow[tenPow.length - 1].div(10));
    }
    return tenPow[position];
}
function getDigit(letter, position) {
    // Guard on digitDict (what this loop builds), not basePow: getBasePower may have been
    // advanced independently (e.g. by zoomToWord), which would otherwise leave digitDict[position]
    // undefined and crash the lookup below.
    while (digitDict.length <= position) {
        digitDict.push([]);
        for (let i = 0; i < base; i++) {
            digitDict[digitDict.length - 1].push(getBasePower(digitDict.length - 1).times(i));
        }
    }
    return digitDict[position][letterRank[letter] || 0];
}
function getCoord(word) {
    let coord = new Decimal(0);
    for (let i = 0; i < word.length; i++) {
        coord = coord.plus(getDigit(word[i].toLowerCase(), i+1));
    }
    return coord;
}
function extendWord(wordNumber, segment) {
    const extendedWord = wordNumber.extend(segment);
    let newCoord = wordNumber.coord;
    for (let i = 0; i < segment.text.length; i++) {
        newCoord = newCoord.plus(getDigit(segment.text[i], wordNumber.numberText.length + i + 1));
    }
    extendedWord.coord = newCoord;
    return extendedWord;
}

function isTooLong(word) {
    return word.numberText.length > 300;
}

// Coordinate ordering of two candidate continuations appended at the SAME position. Every child
// of a node appends its segment text starting at the same place, and appended letters contribute
// in positional (base-25) order, so a child's coordinate is ordered purely by its segment text:
// compare letter ranks left to right, and on a shared prefix the shorter text is smaller (it adds
// fewer non-negative digits). Lets the greedy descents pick the extreme child without building and
// comparing every child's full coordinate.
function cmpSegmentText(a, b) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) {
        const d = (letterRank[a[i]] || 0) - (letterRank[b[i]] || 0);
        if (d !== 0) { return d; }
    }
    return a.length - b.length;
}

// Largest coordinate any word in this prefix's subtree can reach. Appending letters only ever
// increases a word's coordinate, and the highest-order place dominates (base-25, positional),
// so greedily taking the highest-coordinate child each step walks the maximal branch. After a
// few dozen steps the unexplored tail is at most getBasePower(textLength), which is negligible,
// giving a TIGHT upper bound. (The naive bound coord + getBasePower(textLength) at the current
// node is correct but far too loose: a subtree whose words all fall just short of the limit
// would not be pruned, so the search would explore it all the way down -- exponentially.)
function maxReachable(word) {
    let cur = word;
    for (let steps = 0; steps < 24 && !cur.isTerminated && !isTooLong(cur); steps++) {
        const nexts = cur.getValidNexts();
        if (nexts.length === 0) { break; }
        let biggest = nexts[0];
        for (let i = 1; i < nexts.length; i++) {
            if (cmpSegmentText(nexts[i].text, biggest.text) > 0) { biggest = nexts[i]; }
        }
        cur = extendWord(cur, biggest);
    }
    return cur.coord.plus(getBasePower(cur.numberText.length));
}

// Smallest terminated word in this prefix's subtree. Used as a fast path: once a subtree lies
// entirely at/above the limit, its smallest word is the answer for that whole subtree, so there
// is no need to enumerate the rest of it.
//
// This CANNOT be a plain greedy descent. Appending the smallest segment is usually to nest a
// power deeper ("billion" -> "billibillion" -> ...), and because the new power's first letter
// beats the terminating "on", each nesting yields a STRICTLY smaller coordinate. So the smallest
// word is the most deeply nested name that still fits within isTooLong -- a greedy descent would
// nest forever and run off the length cap without ever terminating. Instead this is a smallest-
// first depth-first search that backtracks: at the length cap the over-long branch dies and we
// fall back to the next-smallest segment (terminating), which gives exactly the deepest-fitting
// word. `best`-bound pruning keeps it cheap: once a word is found, any subtree whose floor
// coordinate already meets or exceeds it is skipped, so only the single winning descent and a
// few rejected siblings are ever explored.
function minReachableWord(word) {
    let best = null;
    function dfs(w) {
        if (best && w.coord.gte(best.coord)) { return; } // can't contain anything smaller
        if (w.isTerminated) { best = w; return; }        // reachable only if < best, so it wins
        if (isTooLong(w)) { return; }
        const segs = w.getValidNexts().slice();
        segs.sort((a, b) => cmpSegmentText(a.text, b.text)); // smallest coordinate first
        for (let i = 0; i < segs.length; i++) { dfs(extendWord(w, segs[i])); }
    }
    dfs(word);
    return best;
}

// Branch-and-bound over the word tree. goingDown=true finds the LATEST word <= limit
// (predecessor); goingDown=false finds the EARLIEST word >= limit (successor). Returns the
// matching WordedNumber, or null if none exists / the answer is longer than isTooLong allows.
//
// The earlier greedy search committed to a single prefix branch and capped its iterations, so
// it missed deep words -- e.g. searching up from just above "thirty" it returned "three"
// instead of "thirty billion...". This explores every branch that could contain the answer but
// prunes whole subtrees using the coordinate bounds: a subtree's words all lie in
// [coord, maxReachable]. Only subtrees that actually straddle the limit get recursed into, so
// the work stays proportional to the answer's length rather than blowing up.
function searchWord(limit, goingDown) {
    let best = null;
    function consider(word) {
        const onSide = goingDown ? word.coord.lte(limit) : word.coord.gte(limit);
        if (onSide && (!best ||
            (goingDown ? word.coord.gt(best.coord) : word.coord.lt(best.coord)))) {
            best = word;
        }
    }
    function recurse(word) {
        if (isTooLong(word)) { return; }
        if (word.isTerminated) { consider(word); return; }
        const low = word.coord; // no word in this subtree is below this
        // Loose upper bound, cheap to compute: a subtree of a prefix of text-length L can add at
        // most getBasePower(L). Use it to prune far-away subtrees instantly; only fall back to
        // the expensive tight bound (maxReachable) for subtrees close to the limit, which is also
        // exactly where the tight bound is needed to avoid exploring dead subtrees deeply.
        const looseHigh = low.plus(getBasePower(word.numberText.length));
        if (goingDown) {
            if (low.gt(limit)) { return; }                  // whole subtree overshoots the limit
            if (best && looseHigh.lte(best.coord)) { return; }          // cheaply can't beat best
            if (best && maxReachable(word).lte(best.coord)) { return; } // tightly can't beat best
        } else {
            if (best && low.gte(best.coord)) { return; }    // can't beat the current best
            if (low.gte(limit)) {                           // whole subtree is >= limit:
                const m = minReachableWord(word);           // its smallest word is the answer here
                if (m) { consider(m); }
                return;
            }
            if (looseHigh.lt(limit)) { return; }            // cheaply falls short
            if (maxReachable(word).lt(limit)) { return; }   // tightly falls short
        }
        const nexts = word.getValidNexts();
        const children = [];
        for (let i = 0; i < nexts.length; i++) { children.push(extendWord(word, nexts[i])); }
        children.sort((a, b) => a.coord.cmp(b.coord));
        // Explore toward the limit first (largest-coord first going down, smallest first going
        // up) so `best` tightens early and prunes the rest.
        if (goingDown) {
            for (let i = children.length - 1; i >= 0; i--) { recurse(children[i]); }
        } else {
            for (let i = 0; i < children.length; i++) { recurse(children[i]); }
        }
    }
    const start = new WordedNumber();
    start.coord = new Decimal(0);
    recurse(start);
    return best;
}

function getWordedNumber(limit, goingDown = true) {
    const best = searchWord(limit, goingDown);
    if (!best) { return null; }
    return [best.numberText, best.coord, !best.isTerminated];
}

const title = "Integers:"
const drawBottom = new Decimal(1);
const HALF = new Decimal(0.5);

// Smallest power-of-two-sized cell that is still at least one pixel (minCoordHeight) tall.
// This is the spatial grid the visible words are bucketed into. Two properties matter:
//  - It is anchored to coordinate 0, NOT to the current view, so panning never changes
//    which words appear (a word "owns" a fixed slot on the number line).
//  - Its size is always a power of two, so when you zoom in the cells split cleanly in
//    half and nest inside the old ones. A word shown at one zoom level is therefore still
//    shown as you zoom into it -- it never vanishes and gets replaced by neighbors.
// Powers of two (rather than powers of the base) keep the cells close to one pixel, so the
// display stays as dense as before instead of thinning out.
function getCellSize(minHeight) {
    let cell = new Decimal(1);
    while (cell.times(HALF).gte(minHeight)) { cell = cell.times(HALF); }
    return cell;
}

function calcWords() {
    const words = [];
    const cellSize = getCellSize(minCoordHeight);
    // Walk the visible range from the top down. In each grid cell that contains any words,
    // show the EARLIEST one (smallest coordinate = first alphabetically). getWordedNumber
    // up-search jumps straight to the next word at/after a position, so empty cells (the big
    // gaps in the number line) are skipped for free.
    let pos = trueTop.div(cellSize).floor().times(cellSize); // grid line at/above the top edge
    let guard = 0;
    while (guard++ < 200000) {
        const word = getWordedNumber(pos, false); // earliest word with coord >= pos
        if (!word) { break; }
        words.push(word);
        if (word[1].gt(trueBottom)) { break; } // first word past the bottom edge anchors the draw, then stop
        pos = word[1].div(cellSize).floor().plus(1).times(cellSize); // jump to the cell after this word
    }
    words.unshift([title, new Decimal(0), false]);
    return words;
}