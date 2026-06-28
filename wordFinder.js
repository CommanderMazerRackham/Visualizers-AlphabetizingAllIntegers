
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

function getShortestUnfinishedWordIndex(wordPool, goingDown) {
    let shortestWordIndex = -1;
    let shortestWord = null;
    
    for (let i = 0; i < wordPool.length; i++) {
        if (wordPool[i].isTerminated) continue;
        
        if (!shortestWord || 
            wordPool[i].numberText.length < shortestWord.numberText.length ||
            (wordPool[i].numberText.length === shortestWord.numberText.length &&
             ((wordPool[i].coord.gt(shortestWord.coord) && goingDown) ||
              (wordPool[i].coord.lt(shortestWord.coord) && !goingDown)))) {
            shortestWord = wordPool[i];
            shortestWordIndex = i;
        }
    }
    
    return shortestWordIndex;
}
function getClosestWord(wordPool, limit, goingDown) {
    if (wordPool.length === 0) { return null; }
    // Prefer words on the target side of the limit (<= when going down, >= when going up)
    // and, among those, the one nearest the limit. A pure absolute-distance pick would
    // commit the search to a branch on the wrong side of the limit that can never reach it
    // (e.g. going up it would lock onto a word just below the limit and dead-end).
    let onSide = null;
    for (let i = 0; i < wordPool.length; i++) {
        const w = wordPool[i];
        const isOnSide = goingDown ? w.coord.lte(limit) : w.coord.gte(limit);
        if (!isOnSide) { continue; }
        if (!onSide ||
            (goingDown ? w.coord.gt(onSide.coord) : w.coord.lt(onSide.coord))) {
            onSide = w;
        }
    }
    if (onSide) { return onSide; }
    // Nothing on the target side yet: expand the word nearest the limit so the search can
    // keep climbing (going up) or descending (going down) toward it.
    let closestWord = wordPool[0];
    for (let i = 1; i < wordPool.length; i++) {
        if (wordPool[i].coord.minus(limit).abs().lt(
        closestWord.coord.minus(limit).abs())) {
            closestWord = wordPool[i];
        }
    }
    return closestWord;
}

function isValidTextExtension(wordStr, checkStr, goingDown) {
    for (let i = 0; i < Math.min(wordStr.length, checkStr.length); i++) {
        if (wordStr[i] === checkStr[i]) { continue; }
        return (letterRank[wordStr[i]] > letterRank[checkStr[i]]) == goingDown;
    }
    return true;
}

function getExtensions(word, closestWord, limit, goingDown) {
    const extensions = [];
    const agreementText = closestWord.numberText.substring(word.numberText.length);
    const validNexts = word.getValidNexts();
    for (let i = 0; i < validNexts.length; i++) {
        if (isValidTextExtension(validNexts[i].text, agreementText, goingDown)) {
            const newWord = extendWord(word, validNexts[i]);
            // Appending segments only ever increases a word's coordinate, so a prefix is a
            // lower bound on everything it can become. Going down, any word already past the
            // limit (and all of its completions) overshoots, so drop it. Going up, we must
            // keep unterminated words below the limit since they can still grow past it;
            // only a finished word that falls short is useless.
            if (goingDown) {
                if (newWord.coord.gt(limit)) continue;
            } else if (newWord.isTerminated && newWord.coord.lt(limit)) {
                continue;
            }
            extensions.push(newWord);
        }
    }
    return extensions;
}

function getWordedNumber(limit, goingDown = true) {
    let wordPool = [new WordedNumber()];
    wordPool[0].coord = new Decimal(0);
    let searching = true;
    let searchCount = 0;
    while (searching && searchCount < 100) {
        searchCount++;
        if (wordPool.length === 0) { return null; }
        const closestWord = getClosestWord(wordPool, limit, goingDown);
        const newWordPool = [];
        for (let i = 0; i < wordPool.length; i++) {
            const textIndex = Math.min(closestWord.numberText.length, wordPool[i].numberText.length);
            if (closestWord.numberText.substring(0, textIndex) === wordPool[i].numberText.substring(0, textIndex)) {
                newWordPool.push(wordPool[i]);
            }
        }
        wordPool = newWordPool;
        const shortestWordIndex = getShortestUnfinishedWordIndex(wordPool, goingDown);
        // console.log("closestWord", closestWord)
        // console.log("wordPool", wordPool)
        // console.log("shortestWordIndex", shortestWordIndex)
        if (shortestWordIndex === -1) { break; }
        const shortestWord = wordPool.splice(shortestWordIndex, 1)[0];
        // console.log("shortestWord", shortestWord)
        const extensions = getExtensions(shortestWord, closestWord, limit, goingDown);
        // console.log("extensions", extensions)
        for (let i = 0; i < extensions.length; i++) {
            wordPool.push(extensions[i]);
        }
        // console.log("new wordPool", wordPool)
        searching = false;
        for (let i = 0; i < wordPool.length; i++) {
            if (!wordPool[i].isTerminated && !isTooLong(wordPool[i])) {
                searching = true;
                break;
            }
        }
    }
    // console.log("return")
    if (wordPool.length === 0) { return null; }
    // Pick the surviving word nearest the limit on the correct side; if none reached the
    // target side, there is no word past the limit in that direction, so report none.
    const bestWord = getClosestWord(wordPool, limit, goingDown);
    if ((goingDown && bestWord.coord.gt(limit)) ||
        (!goingDown && bestWord.coord.lt(limit))) {
        return null;
    }
    return [bestWord.numberText, bestWord.coord, !bestWord.isTerminated];
}

const title = "Integers:"
const drawBottom = new Decimal(1);

function calcWords() {
    const words = [];
    let lowerLimit = trueTop;
    let upperLimit = trueBottom;
    while (true) {
        // Locate the cluster nearest below the limit: largest word <= upperLimit.
        // (This jumps efficiently across the big empty gaps in the number line.)
        const anchor = getWordedNumber(upperLimit, true);
        if (!anchor) { break; }
        // Within the anchor's one-pixel bucket, display the *simplest* landmark: the
        // smallest-coordinate (leftmost / shortest-rooted) word in that pixel. Using the
        // largest word <= limit instead means that whenever several numbers crowd into one
        // pixel, the visible label is whatever long compound happens to sort last but still
        // fit (e.g. "thirty four vigintitrecentilli..." instead of "thirty"). That choice
        // shifts every time the view moves, so a word you zoom in on appears to vanish and
        // get replaced by longer neighbors. The leftmost word in a pixel is stable across
        // zooms, so it stays put as you zoom into it.
        const bucketBottom = anchor[1].minus(minCoordHeight);
        const simplest = getWordedNumber(bucketBottom, false);
        const nextWord = (simplest && simplest[1].lte(anchor[1])) ? simplest : anchor;
        words.unshift(nextWord);
        upperLimit = nextWord[1].minus(minCoordHeight);
        if (nextWord[1].lt(lowerLimit)) break;
    }
    words.unshift([title, new Decimal(0), false]);
    lastWord = getWordedNumber(trueBottom, false);
    if (lastWord) { words.push(lastWord); }
    // console.log("words: ", trueWords.map(w => "-" + w[0].substring(0, 30) + " @ " + w[1].toString().substring(0, 30)).join(",\n"));

    return words;
}