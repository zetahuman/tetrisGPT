const COLS = 10, ROWS = 20, BLOCK_SIZE = 30;
const COLORS = [null, '#00f2ff', '#ff007f', '#bc13fe', '#7fff00', '#ffcf00', '#ff4d00', '#0055ff'];

const i18n = {
    en: { start: 'START', settings: 'SETTINGS', language: 'Language', back: 'BACK', next: 'NEXT', score: 'SCORE', paused: 'PAUSED', restart: 'RESTART', menu: 'MENU', gameOver: 'GAME OVER' },
    ru: { start: 'ИГРАТЬ', settings: 'ОПЦИИ', language: 'Язык', back: 'НАЗАД', next: 'СЛЕД.', score: 'СЧЕТ', paused: 'ПАУЗА', restart: 'ЗАНОВО', menu: 'МЕНЮ', gameOver: 'КОНЕЦ' }
};

// --- AUDIO ENGINE ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let musicStarted = false;
let currentLang = localStorage.getItem('lang') || 'en';

const theme = [
    {f: 659, d: 500}, {f: 493, d: 250}, {f: 523, d: 250}, {f: 587, d: 500}, {f: 523, d: 250}, {f: 493, d: 250},
    {f: 440, d: 500}, {f: 440, d: 250}, {f: 523, d: 250}, {f: 659, d: 500}, {f: 587, d: 250}, {f: 523, d: 250},
    {f: 493, d: 750}, {f: 523, d: 250}, {f: 587, d: 500}, {f: 659, d: 500}, {f: 523, d: 500}, {f: 440, d: 500}
];
let noteIdx = 0;

function playClassic() {
    // Only stop if paused AND in a game. Menu always plays.
    if (isPaused && gameActive) return;

    const note = theme[noteIdx];
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(note.f, audioCtx.currentTime);
    g.gain.setValueAtTime(0.05, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + (note.d / 1000));

    osc.connect(g);
    g.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + (note.d / 1000));

    noteIdx = (noteIdx + 1) % theme.length;
    // Store timeout ID to prevent overlap if needed, though simple recursion is fine here
    setTimeout(playClassic, note.d);
}

window.addEventListener('mousedown', () => {
    if (!musicStarted) {
        audioCtx.resume();
        playClassic();
        musicStarted = true;
    }
}, { once: true });

// --- GAME LOGIC ---
const canvas = document.getElementById('tetris'), ctx = canvas.getContext('2d');
const nCanvas = document.getElementById('next-piece'), nctx = nCanvas.getContext('2d');
canvas.width = COLS * BLOCK_SIZE; canvas.height = ROWS * BLOCK_SIZE;

let board = Array.from({length: ROWS}, () => Array(COLS).fill(0));
let player = { pos: {x: 0, y: 0}, matrix: null, next: null, score: 0 }, isPaused = false, gameActive = false, lastTime = 0, dropCounter = 0;

function drawBlock(c, x, y, color, s) {
    const px = x * s, py = y * s;

    // Outer Glow
    c.shadowBlur = 10;
    c.shadowColor = color;

    // Main Block
    c.fillStyle = color;
    c.fillRect(px + 1, py + 1, s - 2, s - 2);

    // Light "Reflections" for polygonal look
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(255, 255, 255, 0.4)'; // Top Light
    c.fillRect(px + 1, py + 1, s - 2, 4);
    c.fillStyle = 'rgba(255, 255, 255, 0.2)'; // Left Light
    c.fillRect(px + 1, py + 1, 4, s - 2);

    // Inner bevel
    c.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    c.strokeRect(px + 4, py + 4, s - 8, s - 8);
}

function drawMat(mat, off, c, s = BLOCK_SIZE) {
    mat?.forEach((row, y) => row.forEach((v, x) => {
        if(v) drawBlock(c, x + off.x, y + off.y, COLORS[v], s);
    }));
}

function collide(p, b, m) {
    for(let y=0; y<m.length; ++y) for(let x=0; x<m[y].length; ++x)
        if(m[y][x] !== 0 && (b[y + p.y] && b[y + p.y][x + p.x]) !== 0) return true;
    return false;
}

function rotate(m) {
    for(let y=0; y<m.length; ++y) for(let x=0; x<y; ++x) [m[x][y], m[y][x]] = [m[y][x], m[x][y]];
    m.forEach(row => row.reverse());
}

function playerReset() {
    const p = 'ILJOTSZ';
    player.matrix = player.next || createPiece(p[Math.random()*p.length|0]);
    player.next = createPiece(p[Math.random()*p.length|0]);
    player.pos = {x: 3, y: 0};
    if(collide(player.pos, board, player.matrix)) {
        gameActive = false;
        document.getElementById('gameover-overlay').classList.remove('hidden');
    }
    nctx.clearRect(0,0,100,100); drawMat(player.next, {x:1, y:1}, nctx, 25);
}

function update(time = 0) {
    if(!gameActive || isPaused) return;
    const dt = time - lastTime; lastTime = time;
    if((dropCounter += dt) > 800) {
        player.pos.y++;
        if(collide(player.pos, board, player.matrix)) {
            player.pos.y--;
            player.matrix.forEach((r,y)=>r.forEach((v,x)=>{if(v)board[y+player.pos.y][x+player.pos.x]=v;}));
            playerReset();
            board.forEach((r,y) => { if(r.every(v=>v)) { board.splice(y,1); board.unshift(new Array(COLS).fill(0)); player.score += 100; }});
            document.getElementById('score').innerText = player.score;
        }
        dropCounter = 0;
    }
    ctx.fillStyle = '#000'; ctx.fillRect(0,0,canvas.width,canvas.height);
    drawMat(board, {x:0, y:0}, ctx); drawMat(player.matrix, player.pos, ctx);
    requestAnimationFrame(update);
}

function createPiece(t){
    const pieces = {'I':[[0,1,0,0],[0,1,0,0],[0,1,0,0],[0,1,0,0]],'L':[[0,6,0],[0,6,0],[0,6,6]],'J':[[0,7,0],[0,7,0],[7,7,0]],'O':[[3,3],[3,3]],'Z':[[5,5,0],[0,5,5],[0,0,0]],'S':[[0,4,4],[4,4,0],[0,0,0]],'T':[[0,2,0],[2,2,2],[0,0,0]]};
    return pieces[t];
}

// --- CONTROLS ---
document.getElementById('btn-start').onclick = () => { gameActive = true; isPaused = false; board.forEach(r => r.fill(0)); player.score = 0; playerReset(); setScreen('game-screen'); update(); };
document.getElementById('btn-settings').onclick = () => setScreen('settings-screen');
document.getElementById('btn-back').onclick = () => setScreen('menu-screen');
document.getElementById('btn-resume').onclick = () => { isPaused = false; document.getElementById('pause-overlay').classList.add('hidden'); lastTime = performance.now(); update(); };

const restartGame = () => {
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('gameover-overlay').classList.add('hidden');
    gameActive = true; isPaused = false;
    board.forEach(r => r.fill(0));
    player.score = 0;
    document.getElementById('score').innerText = 0;
    playerReset();
    lastTime = performance.now();
    update();
};

document.getElementById('btn-restart-pause').onclick = restartGame;
document.getElementById('btn-restart-dead').onclick = restartGame;

document.getElementById('btn-menu-pause').onclick = document.getElementById('btn-menu-dead').onclick = () => {
    gameActive = false;
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('gameover-overlay').classList.add('hidden');
    setScreen('menu-screen');
};

function setScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    updateTexts();
}

function updateTexts() {
    document.querySelectorAll('[data-i18n]').forEach(el => el.innerText = i18n[currentLang][el.getAttribute('data-i18n')]);
}

document.getElementById('lang-select').onchange = (e) => { currentLang = e.target.value; localStorage.setItem('lang', currentLang); updateTexts(); };

window.onkeydown = e => {
    if(!gameActive) return;
    if(e.key === 'Escape') { isPaused = !isPaused; document.getElementById('pause-overlay').classList.toggle('hidden', !isPaused); if(!isPaused) { lastTime = performance.now(); update(); } }
    if(isPaused) return;
    if(e.key === 'ArrowLeft') { player.pos.x--; if(collide(player.pos, board, player.matrix)) player.pos.x++; }
    if(e.key === 'ArrowRight') { player.pos.x++; if(collide(player.pos, board, player.matrix)) player.pos.x--; }
    if(e.key === 'ArrowDown') { player.pos.y++; if(collide(player.pos, board, player.matrix)) player.pos.y--; }
    if(e.key === 'ArrowUp') { const old = JSON.parse(JSON.stringify(player.matrix)); rotate(player.matrix); if(collide(player.pos, board, player.matrix)) player.matrix = old; }
};

updateTexts();
