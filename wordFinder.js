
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

// Hard ceiling on search depth. This is NOT the real stopping rule anymore -- the real rule is the
// display resolution (subPixel below): we stop refining once a subtree is smaller than a pixel. But
// we still need a ceiling so the search can never run past the arithmetic precision we actually have.
// That ceiling tracks the canvas width (which also sets Decimal precision) and is pushed in by the
// viewer via setMaxWordChars(); it defaults high so Node/bench use without the viewer still works.
let maxWordChars = 1000;
function setMaxWordChars(n) { maxWordChars = n; }
function isTooLong(word) {
    return word.numberText.length > maxWordChars;
}

// A subtree is "sub-pixel" when everything inside it lies within one screen pixel (minCoordHeight) of
// its floor coordinate, so descending deeper cannot change what's drawn. getBasePower(textLength) is
// a cheap, tight-enough upper bound on a subtree's vertical span (appending letters adds at most
// ~getBasePower(len)). This is the dynamic, resolution-derived depth cap that replaces the old fixed
// nesting limit: zoom out and a whole word is sub-pixel (stop early, short readable name); zoom in
// and the cap deepens so more nesting resolves.
function subPixel(node) {
    return getBasePower(node.numberText.length).lt(minCoordHeight);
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

// The word to draw at the very TOP of the view. draw() draws each word from its own coordinate
// DOWN to the next word's coordinate, so the band that contains the top edge is owned by the
// largest-coordinate displayed word whose coord <= trueTop. That word's coord can be far above the
// screen (its band spilling down into the view): e.g. at full view "one" owns the whole empty gap
// from one's coord down to "seven". So the top word is a PREDECESSOR by band, NOT "earliest word
// in the whole tree" (that returns "eight" and sends collectBelow off to the wrong region -- the
// bug behind "zoom into the top of seven goes haywire").
//
// We find it by a directed descent (no backtracking, no slow predecessor branch-and-bound). At each
// node take the largest-coordinate child whose floor is <= limit. The trie's child coordinate ranges
// are disjoint and ordered, so that child is either the one straddling the edge (descend into it) or,
// if its whole subtree is below the edge, the last subtree before an empty gap -- and the edge's band
// is owned by that subtree's floor word (its earliestWord). We also stop once a subtree is sub-pixel,
// so a word like "seven" stays anchored and merely grows/refines as you zoom instead of flickering
// through the dense nested names just below it. Returns null when the edge is above the first word's
// floor (e.g. the full view), so calcWords just starts the downward walk at the edge.
function findTopWord(limit) {
    let node = new WordedNumber();
    node.coord = new Decimal(0);
    let guard = 0;
    while (guard++ < 5000) {
        if (isTooLong(node) || node.isTerminated || subPixel(node)) { break; }
        const nexts = node.getValidNexts();
        let pick = null; // largest-coordinate child whose floor is still at/above the edge
        for (let i = 0; i < nexts.length; i++) {
            const child = extendWord(node, nexts[i]);
            if (child.coord.lte(limit) && (!pick || child.coord.gt(pick.coord))) { pick = child; }
        }
        if (!pick) { break; }                          // no child at/below the edge
        node = pick;
        if (maxReachable(pick).lte(limit)) { break; }  // pick is the last subtree before a gap: it owns the edge
        // else pick straddles the edge -> keep descending into it
    }
    const w = earliestWord(node); // floor word of the owning region, resolved to the pixel
    if (!w || w.coord.gt(limit)) { return null; } // edge is above the first word -> no top word
    return [w.numberText, w.coord, !w.isTerminated];
}

// The alphabetically EARLIEST name to draw for a subtree, resolved only as deep as the screen can
// honestly show. Alphabetically-earliest = smallest coordinate = the subtree FLOOR, which is the
// limit of nesting the smallest segment forever (each extra -illi- is strictly smaller). We can't
// and needn't nest forever: follow the smallest-coordinate child until the remaining subtree is
// sub-pixel (or we hit the precision ceiling), THEN close the prefix into a valid complete name. The
// closing word sits within one pixel of the true floor, so it is the earliest name distinguishable
// at this zoom. Zooming in deepens the cap, so the name gains nesting (refines) rather than jumping
// to a different number -- this is the fix for "the word keeps changing when I zoom into its top".
//
// NOTE the smallest-coordinate child is the one whose segment text is smallest (cmpSegmentText); for
// a power that is powerPseudoStart (empty text -> nest deeper), so this descent naturally walks into
// the nested -illi- names, exactly the genuinely-earliest direction.
function earliestWord(node) {
    let w = node;
    let guard = 0;
    while (!w.isTerminated && !subPixel(w) && !isTooLong(w) && guard++ < 5000) {
        const nexts = w.getValidNexts();
        if (nexts.length === 0) { break; }
        let smallest = nexts[0];
        for (let i = 1; i < nexts.length; i++) {
            if (cmpSegmentText(nexts[i].text, smallest.text) < 0) { smallest = nexts[i]; }
        }
        w = extendWord(w, smallest);
    }
    return shallowWord(w); // close the (now sub-pixel) prefix into a valid complete name
}

// Close a prefix into a valid complete word as soon as possible (no backtracking). This is ONLY the
// final "terminate the number" step for earliestWord, called once the prefix is already sub-pixel --
// so the exact completion is within a pixel of the floor and any valid ending is faithful. It is NOT
// a stand-alone representative: used directly on a non-sub-pixel node it would return a too-shallow
// (alphabetically-too-late) word and misrepresent the band. We bias toward ending the number
// (integerEnd, then coeff/power enders) and otherwise take the shortest non-nesting segment.
function shallowWord(node) {
    let w = node;
    let guard = 0;
    while (!w.isTerminated && guard++ < 400) {
        const nexts = w.getValidNexts();
        if (nexts.length === 0) { break; }
        let pick = null;
        for (let i = 0; i < nexts.length; i++) { if (nexts[i].id === 'integerEnd') { pick = nexts[i]; break; } }
        if (!pick) {
            for (let i = 0; i < nexts.length; i++) {
                const id = nexts[i].id;
                if (id === 'coeffEnd' || id === 'powerEnd' || id === 'powerPseudoEnd') { pick = nexts[i]; break; }
            }
        }
        if (!pick) {
            for (let i = 0; i < nexts.length; i++) {
                if (nexts[i].id === 'powerPseudoStart') { continue; } // avoid deeper nesting
                if (!pick || nexts[i].text.length < pick.text.length) { pick = nexts[i]; }
            }
        }
        if (!pick) { pick = nexts[0]; }
        w = extendWord(w, pick);
    }
    return w;
}

// Emit the displayed words at/below startCoord, top to bottom, in a SINGLE in-order descent of
// the word tree -- no per-word branch-and-bound restart from the root (that was the old hot path:
// one full searchWord per visible word, ~20k word-objects each => ~80k per frame for ~4 words).
//
// The tree is a trie of number-name prefixes. A prefix's coordinate is the SMALLEST coordinate in
// its subtree, and appending letters only increases the coordinate, so visiting a node before its
// children -- children ordered by coordinate -- yields complete words in strictly ascending
// coordinate order (an in-order walk). We subsample that walk to one word per pixel and prune two
// ways so only on-screen, pixel-sized subtrees are ever touched:
//   * hi < need  -> the whole subtree lies above the next word we still need: skip it.
//   * lo > trueBottom -> past the bottom edge: take one word to anchor the last band, then stop.
//   * (hi - lo) < minCoordHeight -> the whole subtree is thinner than a pixel: collapse it to its
//     smallest complete word (its readable representative) instead of descending into the dense
//     nest of -illi- names crammed inside it.
// lo = node.coord (subtree floor); hi = maxReachable(node) (tight subtree ceiling).
function collectBelow(startCoord, out) {
    const root = new WordedNumber();
    root.coord = new Decimal(0);
    let lastCoord = startCoord.minus(minCoordHeight); // first emitted word may be >= startCoord
    let stop = false;
    function dfs(node) {
        if (stop || isTooLong(node)) { return; }
        const lo = node.coord;
        const need = lastCoord.plus(minCoordHeight); // next word must be at least a pixel down
        const hi = maxReachable(node);
        if (hi.lt(need)) { return; } // entire subtree is above the next word we need
        if (node.isTerminated) {
            if (lo.gte(need)) {
                out.push([node.numberText, lo, false]);
                lastCoord = lo;
                if (lo.gt(trueBottom)) { stop = true; } // first word past the bottom anchors, then stop
            }
            return;
        }
        if (hi.minus(lo).lt(minCoordHeight)) { // subtree thinner than a pixel: collapse it
            const rep = earliestWord(node); // genuinely earliest name in this sub-pixel band
            if (rep && rep.coord.gte(need)) {
                out.push([rep.numberText, rep.coord, false]);
                lastCoord = rep.coord;
                if (rep.coord.gt(trueBottom)) { stop = true; }
            }
            return;
        }
        const nexts = node.getValidNexts();
        const children = [];
        for (let i = 0; i < nexts.length; i++) { children.push(extendWord(node, nexts[i])); }
        children.sort((a, b) => a.coord.cmp(b.coord)); // ascending coordinate = in-order
        for (let i = 0; i < children.length && !stop; i++) { dfs(children[i]); }
    }
    dfs(root);
}

// Build the visible word list, top to bottom. The first entry is the straddling top word (see
// findTopWord) so the word you zoomed into stays anchored and grows; everything below it comes
// from collectBelow's single in-order descent. Between two displayed words there may be infinitely
// many others (the nested -illi- names pile up densely), but they're sub-pixel and would just
// overdraw, so collapsing/ignoring them is correct.
function calcWords() {
    const words = [];
    const top = findTopWord(trueTop); // shallowest word whose band straddles the top edge
    let startCoord;
    if (top) {
        words.push(top);
        startCoord = top[1].plus(minCoordHeight);
    } else {
        startCoord = trueTop; // no straddling word (e.g. full view): start the walk at the edge
    }
    collectBelow(startCoord, words);
    words.unshift([title, new Decimal(0), false]);
    return words;
}