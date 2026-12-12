const canvas = document.getElementById('alphabetizerCanvas');
const txtColor = "#FF8C28";
const bkgColor = "#0C0C0C";
const grdColor = "#AAAAAA";
const lineColor = "#8B4000"; // dark orange: bounds the top/bottom of each drawn word
document.body.style.margin = '0';
document.body.style.padding = '0';
document.body.style.overflow = 'hidden';
canvas.style.display = 'block';
canvas.style.margin = '0';
canvas.style.padding = '0';
const ctx = canvas.getContext('2d');
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;
function fillBackground() {
    ctx.fillStyle = bkgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const lineExp = - trueBottom.minus(trueTop).minus(minCoordHeight).e;
    let lineLevel = trueTop.toDecimalPlaces(lineExp, Decimal.ROUND_DOWN);
    let lineInc = canvas.height * getTenPower(lineExp).div(trueBottom.minus(trueTop)).toNumber();
    while (lineLevel.lt(trueTop)) {
        lineLevel = lineLevel.plus(getTenPower(lineExp));
    }
    let lineRow = canvas.height * (lineLevel.minus(trueTop).div(trueBottom.minus(trueTop)).toNumber());
    ctx.strokeStyle = grdColor;
    ctx.lineWidth = 0.1;
    while (lineRow < canvas.height) {
        ctx.beginPath();
        ctx.moveTo(0, lineRow);
        ctx.lineTo(canvas.width, lineRow);
        ctx.stroke();
        lineRow += lineInc;
    }
    let lineCol = lineInc;
    while (lineCol < canvas.width) {
        ctx.beginPath();
        ctx.moveTo(lineCol, 0);
        ctx.lineTo(lineCol, canvas.height);
        ctx.stroke();
        lineCol += lineInc;
    }
}
let trueTop = new Decimal(0);
let trueBottom = new Decimal(1);
const minPixelHeight = 1.0;
let minCoordHeight = new Decimal(0);
let strictness = 0.25; //0.5 seems to be good
function calcViewDependentVars() {
    const denominator = trueBottom.minus(trueTop);
    minCoordHeight = denominator.times(minPixelHeight).div(canvas.height);
    // Precision (decimal digits) and search depth both scale with the canvas WIDTH: a wider canvas
    // fits a longer name and warrants more arithmetic precision to place it. The search-depth cap
    // (max name length) follows precision: each name character is ~1 base-25 place ~= log10(25)
    // ~= 1.4 decimal digits, so maxWordChars = precision / 1.4 is the longest name our digits can
    // actually distinguish. (The real stopping rule is still resolution -- subPixel -- this is only
    // the ceiling that keeps the search inside the precision we have.)
    const precision = Math.ceil(strictness * canvas.width / minPixelHeight);
    Decimal.set({ precision });
    setMaxWordChars(Math.ceil(precision / 1.4));
}
const fontScale = 1.15;
function drawLeftAlignedText(text, topHeight, bottomHeight, leftMargin = 0, fontFamily = "monospace", color = txtColor, drawLine = false) {
    if (bottomHeight.minus(topHeight).lessThan(minCoordHeight)) return; 
    const denominator = trueBottom.minus(trueTop);
    const topPixel = canvas.height * (topHeight.minus(trueTop).div(denominator).toNumber());
    const bottomPixel = canvas.height * (bottomHeight.minus(trueTop).div(denominator).toNumber());
    const availableHeight = bottomPixel - topPixel;
    let fontSize = availableHeight * fontScale;
    let font = `${fontSize}px ${fontFamily}`;
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.shadowColor = color;
    // ctx.shadowBlur = fontSize * 0.5;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = color;
    ctx.fillText(text, leftMargin, topPixel);
    ctx.shadowBlur = 0;
    // Dark orange lines bounding the top and bottom of the drawn word's band.
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, topPixel);
    ctx.lineTo(canvas.width, topPixel);
    ctx.moveTo(0, bottomPixel);
    ctx.lineTo(canvas.width, bottomPixel);
    ctx.stroke();
}

let trueWords = [];

function draw() {
    fillBackground();
    for (let i = 0; i < trueWords.length - 1; i++) {
        const shouldDrawLine = trueWords[i].length > 2 && trueWords[i][2] === true;
        drawLeftAlignedText(trueWords[i][0], trueWords[i][1], trueWords[i+1][1], 0, "monospace", txtColor, shouldDrawLine);
    }
    if (trueWords.length > 1 && trueWords[trueWords.length - 1][0] == "zero") {
        const shouldDrawLine = trueWords[trueWords.length - 1].length > 2 && trueWords[trueWords.length - 1][2] === true;
        drawLeftAlignedText(trueWords[trueWords.length - 1][0], trueWords[trueWords.length - 1][1], drawBottom, 0, "monospace", txtColor, shouldDrawLine);
    }
}

// Update canvas size when window is resized. Width is left alone once the user has pinned a custom
// width via the width control (see below), so resizing the window doesn't clobber their precision.
let widthLocked = false;
window.addEventListener('resize', () => {
    if (!widthLocked) { canvas.width = window.innerWidth; }
    canvas.height = window.innerHeight;
    calcViewDependentVars();
    trueWords = calcWords();
    draw();
});

function normalizeBounds() {
    if (trueTop.lt(0)) {
        trueBottom = trueBottom.minus(trueTop);
        trueTop = new Decimal(0);
        if (trueBottom.gt(1)) trueBottom = new Decimal(1);
    } else if (trueBottom.gt(1)) {
        trueTop = trueTop.minus(trueBottom);
        trueBottom = new Decimal(1);
        if (trueTop.lt(0)) trueTop = new Decimal(0);
    }
}
function zoom(lowerLimit, upperLimit, recordZoom = true) {
    trueTop = lowerLimit;
    trueBottom = upperLimit;
    if (recordZoom) {
        histZoomTop.push(trueTop);
        histZoomBottom.push(trueBottom);
    }
    normalizeBounds();
    calcViewDependentVars();
    trueWords = calcWords();
    draw();
}
function pixelToCoord(pixelY) {
    const denominator = trueBottom.minus(trueTop);
    const relativeY = pixelY / canvas.height;
    return trueTop.plus(denominator.times(relativeY));
}
let isDragging = false;
let dragStartY = 0;
let dragStartCoord = null;
let dragIgnoreWidth = 10; // Pixels
canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    isDragging = true;
    dragStartY = e.offsetY;
    dragStartCoord = pixelToCoord(dragStartY);
});
canvas.addEventListener('mousemove', (e) => {
    if (!isDragging) { return; }
    draw();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 1;
    ctx.strokeRect(0, Math.min(dragStartY, e.offsetY), (Math.abs(e.offsetY - dragStartY)*canvas.width/canvas.height), Math.abs(e.offsetY - dragStartY));
});
canvas.addEventListener('mouseup', (e) => {
    if (!isDragging) { return; }
    isDragging = false;
    const dragEndY = e.offsetY;
    if (Math.abs(dragEndY - dragStartY) < dragIgnoreWidth) {
        draw();
        return;
    }
    const dragEndCoord = pixelToCoord(dragEndY);
    const topCoord = dragStartCoord.lt(dragEndCoord) ? dragStartCoord : dragEndCoord;
    const bottomCoord = dragStartCoord.gt(dragEndCoord) ? dragStartCoord : dragEndCoord;
    zoom(topCoord, bottomCoord);
});
canvas.addEventListener('mouseleave', (e) => {
    if (isDragging) {
        isDragging = false;
        draw(); // Redraw to remove selection rectangle
    }
});

const zoomWheelFactor = 1.4; // Zoom in/out factor per wheel event
canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const mouseY = e.offsetY;
    const mouseCoord = pixelToCoord(mouseY);
    const zoomFactor = e.deltaY > 0 ? zoomWheelFactor : 1 / zoomWheelFactor;
    const currentRange = trueBottom.minus(trueTop);
    const newRange = currentRange.times(zoomFactor);
    const mouseRelativePosition = mouseCoord.minus(trueTop).div(currentRange);
    const newTop = mouseCoord.minus(newRange.times(mouseRelativePosition));
    const newBottom = newTop.plus(newRange);
    zoom(newTop, newBottom, false);
});
function zoomToWord(word) {
    const wordTop = getCoord(word);
    const wordBottom = wordTop.plus(getBasePower(word.length + 1));
    zoom(wordTop, wordBottom);
}

// Ctrl+Z to undo zoom
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'z' && histZoomTop.length > 1) {
        e.preventDefault();
        histZoomTop.pop();
        histZoomBottom.pop();
        const prevTop = histZoomTop[histZoomTop.length - 1];
        const prevBottom = histZoomBottom[histZoomBottom.length - 1];
        zoom(prevTop, prevBottom, false);
    }
});

const startTop = new Decimal(0) 
    // new Decimal("0.3117108853300605457130859349360471833532425609697088177919451673740825169883367752926928174086872039538151736902273444055539819878298438045862730336928253350940773142579067810020102958598201296721363796327365095739181827229684490643159821376432614865299394455875267398961597167303839272547210464128115223588823199334886961002700752491556175574137936373568602218596031187536756682522624");
const startBottom = new Decimal(1) 
    // new Decimal("0.4401752804118130780191373194736594203767532508900088085674557666154373513966332469213585452870185375013207361087058030195134552354774061899105675583872023228491713625328206746836800572559272373645541769851335943756427903351118539967781431415272374938035758153218242739876825519147264612774272672134132053022753028057133273081009649908640263883529244552745507588660943571536756682522624");
const histZoomTop = [startTop];
const histZoomBottom = [startBottom];


calcViewDependentVars();
draw();
zoom(startTop, startBottom);

// Editable canvas width (top-left overlay). Width drives Decimal precision and the search-depth
// ceiling (see calcViewDependentVars), so this is a live knob on how deep names may resolve. Setting
// it pins the width so window resizes won't override it.
const widthInput = document.createElement('input');
widthInput.type = 'number';
widthInput.min = '100';
widthInput.step = '10';
widthInput.value = canvas.width;
widthInput.title = 'canvas width (px) - controls precision and search depth';
widthInput.style.cssText = 'position:fixed;top:6px;left:6px;width:80px;z-index:10;' +
    'background:#1a1a1a;color:' + txtColor + ';border:1px solid ' + lineColor + ';' +
    'padding:2px 4px;font:12px monospace;';
document.body.appendChild(widthInput);
widthInput.addEventListener('change', () => {
    const w = parseInt(widthInput.value, 10);
    if (!Number.isFinite(w) || w < 100) { widthInput.value = canvas.width; return; }
    widthLocked = true;
    canvas.width = w;
    calcViewDependentVars();
    trueWords = calcWords();
    draw();
});