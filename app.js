// =========================
// Constants
// =========================
const COLS = 10;
const ROWS = 20;
const LEVEL_UP_LINES = 10;
const BASE_DROP_INTERVAL = 1000;
const SOFT_DROP_INTERVAL = 50;
const LINE_SCORES = [0, 100, 300, 500, 800];
const WALL_KICK_OFFSETS = [0, -1, 1, -2, 2];

const COLORS = {
  I: "#5ee7ff",
  O: "#ffd66e",
  T: "#b37bff",
  S: "#7bffb3",
  Z: "#ff7b7b",
  J: "#7ba9ff",
  L: "#ffb97b",
};

const SHAPES = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
};

const I18N = {
  en: {
    start: "START",
    settings: "SETTINGS",
    language: "LANGUAGE",
    back: "BACK",
    score: "SCORE",
    level: "LEVEL",
    lines: "LINES",
    next: "NEXT",
    paused: "PAUSED",
    gameOver: "GAME OVER",
    restart: "RESTART",
    menu: "MENU",
  },
  ru: {
    start: "НАЧАТЬ",
    settings: "НАСТРОЙКИ",
    language: "ЯЗЫК",
    back: "НАЗАД",
    score: "СЧЁТ",
    level: "УРОВЕНЬ",
    lines: "ЛИНИИ",
    next: "СЛЕДУЮЩАЯ",
    paused: "ПАУЗА",
    gameOver: "ИГРА ОКОНЧЕНА",
    restart: "ПЕРЕЗАПУСК",
    menu: "МЕНЮ",
  },
};

const STORAGE_KEY = "tetrisGPT_lang";

// =========================
// DOM Elements
// =========================
const screens = {
  menu: document.getElementById("screen-menu"),
  settings: document.getElementById("screen-settings"),
  playing: document.getElementById("screen-game"),
};

const languageSelect = document.getElementById("language-select");
const pauseOverlay = document.getElementById("pause-overlay");
const gameOverOverlay = document.getElementById("gameover-overlay");
const scoreValue = document.getElementById("score-value");
const levelValue = document.getElementById("level-value");
const linesValue = document.getElementById("lines-value");
const boardCanvas = document.getElementById("board");
const nextCanvas = document.getElementById("next");
const gameArea = document.getElementById("game-area");

const boardCtx = boardCanvas.getContext("2d");
const nextCtx = nextCanvas.getContext("2d");

// =========================
// State
// =========================
let currentScreen = "menu";
let board = [];
let currentPiece = null;
let nextPiece = null;
let bag = [];
let score = 0;
let level = 1;
let lines = 0;
let isPaused = false;
let isGameOver = false;
let dropCounter = 0;
let lastTime = 0;
let softDropActive = false;
let softDropTimeout = null;

let cellSize = 30;
let boardScale = 1;

// =========================
// i18n
// =========================
function setLanguage(lang) {
  const strings = I18N[lang] || I18N.en;
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.dataset.i18n;
    if (strings[key]) {
      element.textContent = strings[key];
    }
  });
  languageSelect.value = lang;
  localStorage.setItem(STORAGE_KEY, lang);
}

function initLanguage() {
  const saved = localStorage.getItem(STORAGE_KEY) || "en";
  setLanguage(saved);
}

// =========================
// UI State Manager
// =========================
function setScreen(screen) {
  currentScreen = screen;
  Object.values(screens).forEach((el) => el.classList.remove("active"));
  screens[screen].classList.add("active");
  if (screen === "playing") {
    requestAnimationFrame(() => resizeCanvases());
  }
  if (screen !== "playing") {
    pauseOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
  }
}

// =========================
// Board Logic
// =========================
function createMatrix(rows, cols) {
  return Array.from({ length: rows }, () => Array(cols).fill(0));
}

function resetBoard() {
  board = createMatrix(ROWS, COLS);
}

function collide(piece, offsetX = 0, offsetY = 0) {
  const { matrix, pos } = piece;
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < matrix[y].length; x++) {
      if (matrix[y][x] !== 0) {
        const newX = x + pos.x + offsetX;
        const newY = y + pos.y + offsetY;
        if (
          newX < 0 ||
          newX >= COLS ||
          newY >= ROWS ||
          (newY >= 0 && board[newY][newX] !== 0)
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

function merge(piece) {
  piece.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value !== 0) {
        board[y + piece.pos.y][x + piece.pos.x] = value;
      }
    });
  });
}

function clearLines() {
  let cleared = 0;
  for (let y = ROWS - 1; y >= 0; y--) {
    if (board[y].every((value) => value !== 0)) {
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(0));
      cleared++;
      y++;
    }
  }
  if (cleared > 0) {
    score += LINE_SCORES[cleared] * level;
    lines += cleared;
    level = Math.floor(lines / LEVEL_UP_LINES) + 1;
  }
}

// =========================
// Piece Logic
// =========================
function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function refillBag() {
  bag = shuffle(Object.keys(SHAPES));
}

function getNextFromBag() {
  if (bag.length === 0) {
    refillBag();
  }
  return bag.pop();
}

function createPiece(type) {
  return {
    type,
    matrix: SHAPES[type].map((row) =>
      row.map((value) => (value === 0 ? 0 : type))
    ),
    pos: { x: 0, y: 0 },
  };
}

function spawnPiece() {
  if (!nextPiece) {
    nextPiece = createPiece(getNextFromBag());
  }
  currentPiece = nextPiece;
  nextPiece = createPiece(getNextFromBag());
  currentPiece.pos.y = -1;
  currentPiece.pos.x = Math.floor((COLS - currentPiece.matrix[0].length) / 2);
  if (collide(currentPiece)) {
    handleGameOver();
  }
}

function rotateMatrix(matrix) {
  const rotated = matrix.map((row) => row.slice());
  for (let y = 0; y < rotated.length; y++) {
    for (let x = 0; x < y; x++) {
      [rotated[x][y], rotated[y][x]] = [rotated[y][x], rotated[x][y]];
    }
  }
  rotated.forEach((row) => row.reverse());
  return rotated;
}

function rotatePiece() {
  if (!currentPiece || isPaused || isGameOver) return;
  const original = currentPiece.matrix;
  const rotated = rotateMatrix(currentPiece.matrix);
  currentPiece.matrix = rotated;
  for (const offset of WALL_KICK_OFFSETS) {
    if (!collide(currentPiece, offset, 0)) {
      currentPiece.pos.x += offset;
      return;
    }
  }
  currentPiece.matrix = original;
}

function movePiece(direction) {
  if (!currentPiece || isPaused || isGameOver) return;
  if (!collide(currentPiece, direction, 0)) {
    currentPiece.pos.x += direction;
  }
}

function dropPiece() {
  if (!currentPiece || isPaused || isGameOver) return;
  if (!collide(currentPiece, 0, 1)) {
    currentPiece.pos.y += 1;
  } else {
    merge(currentPiece);
    clearLines();
    spawnPiece();
  }
  dropCounter = 0;
}

function hardDrop() {
  if (!currentPiece || isPaused || isGameOver) return;
  let dropDistance = 0;
  while (!collide(currentPiece, 0, 1)) {
    currentPiece.pos.y += 1;
    dropDistance++;
  }
  score += dropDistance * 2;
  merge(currentPiece);
  clearLines();
  spawnPiece();
  dropCounter = 0;
}

function softDrop() {
  if (!currentPiece || isPaused || isGameOver) return;
  if (!collide(currentPiece, 0, 1)) {
    currentPiece.pos.y += 1;
    score += 1;
  } else {
    merge(currentPiece);
    clearLines();
    spawnPiece();
  }
  dropCounter = 0;
}

// =========================
// Rendering
// =========================
function resizeCanvases() {
  const wrapperWidth = boardCanvas.parentElement.clientWidth - 32;
  cellSize = Math.max(18, Math.floor(wrapperWidth / COLS));
  const pixelRatio = window.devicePixelRatio || 1;
  boardCanvas.width = COLS * cellSize * pixelRatio;
  boardCanvas.height = ROWS * cellSize * pixelRatio;
  boardCanvas.style.width = `${COLS * cellSize}px`;
  boardCanvas.style.height = `${ROWS * cellSize}px`;
  boardScale = cellSize * pixelRatio;
  boardCtx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  boardCtx.scale(cellSize, cellSize);

  const nextSize = Math.floor(cellSize * 4);
  nextCanvas.width = nextSize * pixelRatio;
  nextCanvas.height = nextSize * pixelRatio;
  nextCanvas.style.width = `${nextSize}px`;
  nextCanvas.style.height = `${nextSize}px`;
  nextCtx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function drawBlock(ctx, x, y, color) {
  const gradient = ctx.createLinearGradient(x, y, x + 1, y + 1);
  gradient.addColorStop(0, "#ffffff44");
  gradient.addColorStop(0.3, color);
  gradient.addColorStop(1, "#00000066");
  ctx.fillStyle = gradient;
  const radius = 0.15;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + 1 - radius, y);
  ctx.quadraticCurveTo(x + 1, y, x + 1, y + radius);
  ctx.lineTo(x + 1, y + 1 - radius);
  ctx.quadraticCurveTo(x + 1, y + 1, x + 1 - radius, y + 1);
  ctx.lineTo(x + radius, y + 1);
  ctx.quadraticCurveTo(x, y + 1, x, y + 1 - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.lineWidth = 0.05;
  ctx.stroke();
}

function drawMatrix(ctx, matrix, offset) {
  matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value !== 0) {
        drawBlock(ctx, x + offset.x, y + offset.y, COLORS[value]);
      }
    });
  });
}

function drawBoard() {
  boardCtx.clearRect(0, 0, COLS, ROWS);
  drawMatrix(boardCtx, board, { x: 0, y: 0 });
  if (currentPiece) {
    drawMatrix(boardCtx, currentPiece.matrix, currentPiece.pos);
  }
}

function drawNext() {
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  if (!nextPiece) return;
  const matrix = nextPiece.matrix;
  const offset = {
    x: Math.floor((4 - matrix[0].length) / 2),
    y: Math.floor((4 - matrix.length) / 2),
  };
  nextCtx.save();
  nextCtx.scale(cellSize / 2, cellSize / 2);
  drawMatrix(nextCtx, matrix, offset);
  nextCtx.restore();
}

function updateHud() {
  scoreValue.textContent = score;
  levelValue.textContent = level;
  linesValue.textContent = lines;
}

// =========================
// Input
// =========================
function handleKeydown(event) {
  if (currentScreen !== "playing") return;
  const { key } = event;
  if (key === "ArrowLeft") {
    movePiece(-1);
  } else if (key === "ArrowRight") {
    movePiece(1);
  } else if (key === "ArrowDown") {
    softDropActive = true;
  } else if (key === "ArrowUp") {
    rotatePiece();
  } else if (key === " ") {
    event.preventDefault();
    hardDrop();
  } else if (key.toLowerCase() === "p" || key === "Escape") {
    togglePause();
  }
}

function handleKeyup(event) {
  if (event.key === "ArrowDown") {
    softDropActive = false;
  }
}

let touchStart = null;

function handleTouchStart(event) {
  if (currentScreen !== "playing") return;
  if (event.touches.length > 1) return;
  const touch = event.touches[0];
  touchStart = { x: touch.clientX, y: touch.clientY, time: Date.now() };
}

function handleTouchEnd(event) {
  if (currentScreen !== "playing" || !touchStart) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - touchStart.x;
  const dy = touch.clientY - touchStart.y;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  const threshold = 30;

  if (absX < threshold && absY < threshold) {
    hardDrop();
  } else if (absX > absY) {
    if (dx > 0) {
      movePiece(1);
    } else {
      movePiece(-1);
    }
  } else {
    if (dy > 0) {
      softDrop();
      softDropActive = true;
      clearTimeout(softDropTimeout);
      softDropTimeout = setTimeout(() => {
        softDropActive = false;
      }, 300);
    } else {
      rotatePiece();
    }
  }
  touchStart = null;
}

function handleTouchMove(event) {
  if (currentScreen === "playing") {
    event.preventDefault();
  }
}

// =========================
// Game Loop
// =========================
function getDropInterval() {
  return Math.max(120, BASE_DROP_INTERVAL - (level - 1) * 60);
}

function update(time = 0) {
  const delta = time - lastTime;
  lastTime = time;

  if (currentScreen === "playing" && !isPaused && !isGameOver) {
    dropCounter += delta;
    const interval = softDropActive ? SOFT_DROP_INTERVAL : getDropInterval();
    if (dropCounter > interval) {
      dropPiece();
    }
  }

  drawBoard();
  drawNext();
  updateHud();
  requestAnimationFrame(update);
}

// =========================
// Overlays & Game State
// =========================
function togglePause() {
  if (currentScreen !== "playing" || isGameOver) return;
  isPaused = !isPaused;
  pauseOverlay.classList.toggle("hidden", !isPaused);
}

function handleGameOver() {
  isGameOver = true;
  gameOverOverlay.classList.remove("hidden");
}

function startGame() {
  resetBoard();
  score = 0;
  level = 1;
  lines = 0;
  isPaused = false;
  isGameOver = false;
  dropCounter = 0;
  currentPiece = null;
  nextPiece = null;
  bag = [];
  pauseOverlay.classList.add("hidden");
  gameOverOverlay.classList.add("hidden");
  setScreen("playing");
  spawnPiece();
}

// =========================
// UI Events
// =========================
document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.action;
    if (action === "start" || action === "restart") {
      startGame();
    } else if (action === "settings") {
      setScreen("settings");
    } else if (action === "back" || action === "menu") {
      setScreen("menu");
    }
  });
});

languageSelect.addEventListener("change", (event) => {
  setLanguage(event.target.value);
});

window.addEventListener("keydown", handleKeydown);
window.addEventListener("keyup", handleKeyup);
window.addEventListener("resize", resizeCanvases);

gameArea.addEventListener("touchstart", handleTouchStart, { passive: false });
gameArea.addEventListener("touchend", handleTouchEnd, { passive: false });
gameArea.addEventListener("touchmove", handleTouchMove, { passive: false });

document.addEventListener("visibilitychange", () => {
  if (document.hidden && currentScreen === "playing" && !isGameOver) {
    isPaused = true;
    pauseOverlay.classList.remove("hidden");
  }
});

// =========================
// Init
// =========================
initLanguage();
resizeCanvases();
requestAnimationFrame(update);
