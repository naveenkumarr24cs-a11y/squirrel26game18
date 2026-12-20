/**
 * SQUIRREL GAME — Complete 2D Endless Runner Game Engine
 * Pixel-perfect retro arcade style with dynamic scaling.
 * Built with HTML5 Canvas, Web Audio API, and vanilla JavaScript.
 */

// ═══════════════════════════════════════════════════
// CANVAS SETUP & DYNAMIC SIZING
// ═══════════════════════════════════════════════════
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let GROUND_Y = 0;
let DYNAMIC_SCALE = 3;

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    GROUND_Y = canvas.height * 0.80;
    // Mobile boost: slightly larger sprites on small screens
    const baseScale = Math.min(canvas.width / 800, canvas.height / 300) * 3;
    const isMobile = canvas.width < 768;
    DYNAMIC_SCALE = isMobile ? baseScale * 1.35 : baseScale;

    // Recalculate player size and ground snap position on resize
    try {
        if (typeof player !== 'undefined' && player && player.recalcSize) {
            player.recalcSize();
            if (player.isGrounded) {
                player.y = GROUND_Y - player.drawH;
            }
        }
    } catch (e) {
        // Safe swallow if player is not yet initialized during initial script execution
    }
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ═══════════════════════════════════════════════════
// GAME STATES
// ═══════════════════════════════════════════════════
const STATES = {
    INTRO: 'INTRO',
    HOME: 'HOME',
    PLAYING: 'PLAYING',
    DEATH_ANIMATION: 'DEATH_ANIMATION',
    GAME_OVER: 'GAME_OVER'
};
let currentState = STATES.INTRO;

// Persistent Shop & Wallet
let walletAcorns = parseInt(localStorage.getItem('squirrelgame_wallet') || '0');
let unlockedHats = JSON.parse(localStorage.getItem('squirrelgame_unlocked_hats') || '["none"]');
let selectedHat = localStorage.getItem('squirrelgame_selected_hat') || 'none';
let shopOpen = false;
let shopBtn = { x: 0, y: 0, w: 0, h: 0 };
let shopCloseBtn = { x: 0, y: 0, w: 0, h: 0 };
// Real-Time Leaderboard UI State
let leaderboardOpen = false;
let leaderboardTab = 'all'; // 'all' | 'today'
let leaderboardBtn = { x: 0, y: 0, w: 0, h: 0 };
let leaderboardCloseBtn = { x: 0, y: 0, w: 0, h: 0 };
let leaderboardTabAllBtn = { x: 0, y: 0, w: 0, h: 0 };
let leaderboardTabTodayBtn = { x: 0, y: 0, w: 0, h: 0 };
let leaderboardEditNameBtn = { x: 0, y: 0, w: 0, h: 0 };
let miniBoardRect = null;
let nameModalOpen = false;
let lastRunRankInfo = null;
let isPaused = false;
let pauseBtn = { x: 0, y: 0, w: 0, h: 0 };
const HATS_LIST = [
    { id: 'none', name: 'NO HAT', cost: 0 },
    { id: 'top_hat', name: 'TOP HAT', cost: 20 },
    { id: 'aviators', name: 'AVIATORS', cost: 50 },
    { id: 'crown', name: 'ROYAL CROWN', cost: 100 },
    { id: 'heart_upgrade', name: '+1 HEART', cost: 30 }
];

// Combo Multiplier
let comboCount = 0;
let comboMultiplier = 1;
let comboTimer = 0;

// Particle Systems
let jumpDustParticles = [];
let stars = [];
let fireflies = [];


const IMPROVEMENT_TIPS = [
    "TIP: Double jump over tall enemies!",
    "TIP: Collect acorns for bonus score!",
    "TIP: Speed increases over time — stay sharp!",
    "TIP: Watch for flying enemies at mid-height!",
    "TIP: Time your jumps early — don't wait!",
    "TIP: Acorns give +5 bonus — worth grabbing!",
    "TIP: Stomp frogs and bees from above for +50!",
    "TIP: How far can you run? Beat your high score!",
    "TIP: Shields protect you from one hit!",
    "TIP: Speed boosts help you outrun danger!"
];
let currentTipIndex = 0;

// ═══════════════════════════════════════════════════
// ASSETS
// ═══════════════════════════════════════════════════
const assets = {
    bgLayer1: new Image(),
    bgLayer2: new Image(),
    bgLayer3: new Image(),
    tileset: new Image(),
    props: new Image(),
    player: new Image(),
    frog: new Image(),
    opossum: new Image(),
    bee: new Image(),
    acorn: new Image()
};

assets.bgLayer1.src = 'assets/background/layer-1.png';
assets.bgLayer2.src = 'assets/background/layer-2.png';
assets.bgLayer3.src = 'assets/background/layer-3.png';
assets.bgLayer4 = undefined; // compatibility fallback if referenced
assets.tileset.src = 'assets/tileset.png';
assets.props.src = 'assets/props.png';
assets.player.src = 'assets/player.png';
assets.frog.src = 'assets/enemies/frog.png';
assets.opossum.src = 'assets/enemies/opossum.png';
assets.bee.src = 'assets/enemies/bee.png';
assets.acorn.src = 'assets/acorn.png';

let assetsLoaded = 0;
const totalAssets = Object.values(assets).filter(img => img instanceof Image).length;
let isGameReady = false;

Object.values(assets).forEach(img => {
    if (!(img instanceof Image)) return;
    img.onload = () => {
        assetsLoaded++;
    };
    img.onerror = () => {
        console.error('Failed to load asset:', img.src);
        assetsLoaded++;
    };
});

// ═══════════════════════════════════════════════════
// AUDIO
// ═══════════════════════════════════════════════════
let audioCtx = null;

function getMusicAudio() { return document.getElementById('bgMusic'); }

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function playMusic(volume) {
    initAudio();
    const music = getMusicAudio();
    if (music) {
        music.volume = volume || 0.35;
        music.play().catch(() => {});
    }
}

function stopMusic() {
    const music = getMusicAudio();
    if (music) {
        music.pause();
        music.currentTime = 0;
    }
}

function pauseMusic() {
    const music = getMusicAudio();
    if (music) music.pause();
}

function playJumpSound(isSecond) {
    if (!audioCtx) return;
    initAudio();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'square';
    const startFreq = isSecond ? 420 : 300;
    const endFreq = isSecond ? 700 : 550;
    osc.frequency.setValueAtTime(startFreq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, audioCtx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.18);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.18);
}

function playCollectSound() {
    if (!audioCtx) return;
    initAudio();
    const osc1 = audioCtx.createOscillator();
    const g1 = audioCtx.createGain();
    osc1.connect(g1); g1.connect(audioCtx.destination);
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(800, audioCtx.currentTime);
    g1.gain.setValueAtTime(0.2, audioCtx.currentTime);
    g1.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08);
    osc1.start(); osc1.stop(audioCtx.currentTime + 0.08);

    const osc2 = audioCtx.createOscillator();
    const g2 = audioCtx.createGain();
    osc2.connect(g2); g2.connect(audioCtx.destination);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1200, audioCtx.currentTime + 0.06);
    g2.gain.setValueAtTime(0.2, audioCtx.currentTime + 0.06);
    g2.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.21);
    osc2.start(audioCtx.currentTime + 0.06);
    osc2.stop(audioCtx.currentTime + 0.21);
}

function playDeathSound() {
    if (!audioCtx) return;
    initAudio();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();
    osc.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, audioCtx.currentTime);
    osc.frequency.linearRampToValueAtTime(50, audioCtx.currentTime + 0.6);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, audioCtx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(80, audioCtx.currentTime + 0.6);
    gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.6);
    osc.start(); osc.stop(audioCtx.currentTime + 0.6);
}

// ═══════════════════════════════════════════════════
// GAME STATE VARIABLES
// ═══════════════════════════════════════════════════
const GRAVITY = 0.6;
const JUMP_VELOCITY = -12.0;
// Endless runner — no winning score, game runs forever!

let gameSpeed = 3.0;
let score = 0;
let highScore = parseInt(localStorage.getItem('squirrelgame_hi') || '0', 10);
let frameCount = 0;
let flashTimer = 0;
let currentStage = 1;
let stageBannerTimer = 0;
let stageBannerText = '';

// Background positions
let bgX1 = 0, bgX2 = 0, bgX3 = 0, groundScrollX = 0;

// Spawn timers
let nextEnemySpawnTime = 0;
let nextAcornSpawnTime = 0;
let nextPropSpawnTime = 0;

// Entity lists
let enemies = [];
let acorns = [];
let propDecorations = [];
let scoreFloaters = [];
let shakeTimer = 0;
let shakeMagnitude = 0;
function playScreenShake(magnitude, duration = 12) {
    shakeTimer = duration;
    shakeMagnitude = magnitude;
}
let powerups = [];
let nextPowerupSpawnTime = 0;
let weatherParticles = [];
let maxLives = parseInt(localStorage.getItem('squirrelgame_maxlives') || '3');
let lives = maxLives;
let livesLostFlashTimer = 0;

// Home screen squirrel animation state (8-phase tree story)
let homeSquirrelPhase = 'in_tree';
let homeSquirrelTimer = 0;
let homeSquirrelX = 0;
let homeSquirrelVelY = 0;
let homeSquirrelY = 0;       // dynamic Y (for jumps)
let homeSquirrelOnGround = true;
let homeSquirrelJumpsLeft = 2;
let homeAcorn1Collected = false;
let homeAcorn2Collected = false;
let homeAcorn3Collected = false;
let homeCollectBurst = [];
let homeTreeX = 0;           // set in goToHome

// ═══════════════════════════════════════════════════
// INTRO STATE
// ═══════════════════════════════════════════════════
let introStartTime = 0;
const INTRO_DURATION = 22.0;
let introPlayerX = -100;
let introLetters = [];
let introSkipped = false;

function initIntro() {
    introStartTime = performance.now() / 1000;
    introPlayerX = -100;
    introSkipped = false;
    introLetters = [];
    const title = "SQUIRREL GAME";
    for (let i = 0; i < title.length; i++) {
        introLetters.push({ char: title[i], y: -100, targetY: 0, arrived: false, delay: i * 0.08 });
    }
    // Play music during intro at soft volume
    const music = getMusicAudio();
    if (music) {
        music.volume = 0.15;
        music.play().catch(() => {});
    }
}

// ═══════════════════════════════════════════════════
// HOME SCREEN STATE
// ═══════════════════════════════════════════════════
let homeParticles = [];
let gameLeaves = [];   // leaves during gameplay
let homeTime = 0;
let homeFadeIn = 0;
let homeTransitioning = false;
let homeTransitionAlpha = 0;

class LeafParticle {
    constructor() {
        this.x = Math.random() * canvas.width;
        this.y = -10;
        this.vx = 0;
        this.vy = 0.5 + Math.random() * 0.8;          // slower = more floaty
        this.rotation = Math.random() * Math.PI * 2;
        this.rotSpeed = (Math.random() - 0.5) * 0.06; // some rotate clockwise, some counter
        this.alpha = 0.5 + Math.random() * 0.5;
        this.size = 2 + Math.random() * 5;            // more size variety (tiny to big)
        const colorRoll = Math.random();
        this.color = colorRoll < 0.35 ? '#f0a500'     // amber/gold
                   : colorRoll < 0.65 ? '#7ec850'     // green
                   : colorRoll < 0.82 ? '#e8570a'     // orange-red autumn
                   : '#c8e050';                        // yellow-green
        this.phaseOffset = Math.random() * Math.PI * 2;
    }
    update(t) {
        this.x += Math.sin(t * 1.5 + this.phaseOffset) * 0.8;  // wider sway
        this.y += this.vy;
        this.rotation += this.rotSpeed;
        if (this.y > GROUND_Y) this.alpha -= 0.03;
    }
    draw() {
        if (this.alpha <= 0) return;
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.moveTo(0, -this.size);
        ctx.lineTo(this.size * 0.6, 0);
        ctx.lineTo(0, this.size);
        ctx.lineTo(-this.size * 0.6, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }
}

class RainDrop {
    constructor() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * -canvas.height;
        this.vy = 14 + Math.random() * 6;
        this.length = 12 + Math.random() * 10;
        this.alpha = 0.3 + Math.random() * 0.4;
    }
    update() { this.y += this.vy; }
    draw() {
        if (this.y > canvas.height) { this.y = Math.random() * -200; this.x = Math.random() * canvas.width; }
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.strokeStyle = '#a8d8f0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.x - 2, this.y + this.length);
        ctx.stroke();
        ctx.restore();
    }
}

class SnowFlake {
    constructor() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * -canvas.height;
        this.vy = 1.5 + Math.random() * 2;
        this.vx = (Math.random() - 0.5) * 1.2;
        this.size = 2 + Math.random() * 3;
        this.alpha = 0.5 + Math.random() * 0.5;
        this.phase = Math.random() * Math.PI * 2;
    }
    update() {
        this.y += this.vy;
        this.x += Math.sin(performance.now() / 800 + this.phase) * 0.6 + this.vx;
        if (this.y > canvas.height) { this.y = -10; this.x = Math.random() * canvas.width; }
    }
    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.fillStyle = '#e8f4ff';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// ═══════════════════════════════════════════════════
// GAME OVER STATE
// ═══════════════════════════════════════════════════
let gameOverTime = 0;
let gameOverTitleY = -100;
let gameOverSaved = false;
let gameOverMouseX = 0;
let gameOverMouseY = 0;
let newHighScore = false;

// ═══════════════════════════════════════════════════
// PLAYER
// ═══════════════════════════════════════════════════
const player = {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    drawW: 0,
    drawH: 0,
    velY: 0,
    isGrounded: true,
    jumpsLeft: 2,
    animState: 'idle',
    animFrame: 0,
    animTimer: 0,
    deathTimer: 0,
    hasShield: false,
    shieldTimer: 0,
    speedBoost: false,
    speedBoostTimer: 0,
    squashStretchX: 1,
    squashStretchY: 1,
    squashStretchTimer: 0,

    recalcSize() {
        this.drawW = 90 * (DYNAMIC_SCALE / 3);
        this.drawH = 58 * (DYNAMIC_SCALE / 3);
        this.width = 14 * DYNAMIC_SCALE;
        this.height = 19 * DYNAMIC_SCALE;
        this.x = canvas.width * 0.12;
    },

    reset() {
        this.recalcSize();
        this.y = GROUND_Y - this.drawH;
        this.velY = 0;
        this.isGrounded = true;
        this.jumpsLeft = 2;
        this.animState = 'run';
        this.animFrame = 0;
        this.animTimer = 0;
        this.deathTimer = 0;
        this.hasShield = false;
        this.shieldTimer = 0;
        this.speedBoost = false;
        this.speedBoostTimer = 0;
        this.squashStretchX = 1;
        this.squashStretchY = 1;
        this.squashStretchTimer = 0;
    },

    jump() {
        if (this.jumpsLeft <= 0 || currentState === STATES.DEATH_ANIMATION) return;
        const isSecond = (this.jumpsLeft === 1);
        this.velY = isSecond ? JUMP_VELOCITY * 0.85 : JUMP_VELOCITY;
        this.jumpsLeft--;

        // Stretch on jump
        this.squashStretchY = 1.25;
        this.squashStretchX = 0.8;
        this.squashStretchTimer = 12;

        // Double jump dust ring
        if (isSecond) {
            for (let i = 0; i < 8; i++) {
                jumpDustParticles.push(new JumpDustParticle(this.x + this.drawW * 0.45, this.y + this.drawH));
            }
        }

        this.isGrounded = false;
        playJumpSound(isSecond);
    },

    update(speed) {
        // Gravity
        this.velY += GRAVITY;
        this.y += this.velY;

        let hitGround = false;
        if (this.y + this.drawH >= GROUND_Y) {
            this.y = GROUND_Y - this.drawH;
            this.velY = 0;
            if (!this.isGrounded) {
                hitGround = true;
            }
            this.isGrounded = true;
            this.jumpsLeft = 2;
        }

        // Squash on landing
        if (hitGround) {
            this.squashStretchY = 0.75;
            this.squashStretchX = 1.25;
            this.squashStretchTimer = 15;
            playLandingDust(this.x + this.drawW * 0.45, GROUND_Y);
        }

        // Decay squash & stretch
        if (this.squashStretchTimer > 0) {
            this.squashStretchTimer--;
            this.squashStretchX += (1 - this.squashStretchX) * 0.15;
            this.squashStretchY += (1 - this.squashStretchY) * 0.15;
        } else {
            this.squashStretchX = 1;
            this.squashStretchY = 1;
        }

        // Animation state
        if (currentState === STATES.DEATH_ANIMATION) {
            this.animState = 'death';
        } else if (!this.isGrounded) {
            this.animState = this.velY < 0 ? 'jump' : 'fall';
        } else {
            this.animState = 'run';
        }

        // Animation timing
        this.animTimer++;
        if (this.animState === 'run') {
            if (this.animTimer >= 6) {
                this.animFrame = (this.animFrame + 1) % 6;
                this.animTimer = 0;
            }
        } else if (this.animState === 'jump' || this.animState === 'fall') {
            this.animFrame = 0;
        } else if (this.animState === 'death') {
            if (this.animTimer >= 8) {
                this.animFrame = (this.animFrame + 1) % 6;
                this.animTimer = 0;
            }
        } else { // idle
            if (this.animTimer >= 10) {
                this.animFrame = (this.animFrame + 1) % 4;
                this.animTimer = 0;
            }
        }
    },

    draw(overrideState, overrideX, overrideY, scaleMultiplier) {
        ctx.imageSmoothingEnabled = false;
        const state = overrideState || this.animState;
        let spriteIndex = 0;
        if (state === 'run') spriteIndex = 4 + this.animFrame;
        else if (state === 'jump') spriteIndex = 10;
        else if (state === 'fall') spriteIndex = 11;
        else if (state === 'death') spriteIndex = 12 + this.animFrame;
        else spriteIndex = this.animFrame % 4; // idle

        const frameW = 90, frameH = 58;
        const sx = spriteIndex * frameW;
        const scale = DYNAMIC_SCALE * (scaleMultiplier || 1);

        const dw = frameW * (scale / 3);
        const dh = frameH * (scale / 3);
        const drawBaseX = (overrideX !== undefined ? overrideX : this.x);
        const drawBaseY = (overrideY !== undefined ? overrideY : this.y);

        ctx.save();
        // Set pivot point at bottom center of feet for proper squash scaling
        const pivotX = drawBaseX + dw / 2;
        const pivotY = drawBaseY + dh;
        ctx.translate(pivotX, pivotY);
        ctx.scale(this.squashStretchX, this.squashStretchY);

        ctx.drawImage(assets.player, sx, 0, frameW, frameH, -dw / 2, -dh, dw, dh);
        ctx.restore();

        // Draw Selected Hat on player's head
        if (selectedHat !== 'none') {
            drawHat(ctx, drawBaseX, drawBaseY, state, this.animFrame, scaleMultiplier || 1);
        }
    }
};

// ═══════════════════════════════════════════════════
// UPGRADE HELPERS & DECORATIONS
// ═══════════════════════════════════════════════════
class JumpDustParticle {
    constructor(x, y) {
        this.x = x + (Math.random() - 0.5) * 20;
        this.y = y + (Math.random() - 0.5) * 5;
        this.vx = (Math.random() - 0.5) * 3;
        this.vy = -0.5 - Math.random() * 1.5;
        this.life = 15 + Math.random() * 10;
        this.maxLife = this.life;
        this.size = 2 + Math.random() * 4;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life--;
    }
    draw() {
        ctx.save();
        ctx.globalAlpha = this.life / this.maxLife;
        ctx.fillStyle = 'rgba(230, 240, 255, 0.75)';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

function playLandingDust(x, y) {
    for (let i = 0; i < 8; i++) {
        jumpDustParticles.push(new JumpDustParticle(x, y));
    }
}

function drawHat(ctx, px, py, state, frame, scaleMultiplier, isShopPreview = false) {
    const scale = isShopPreview ? (scaleMultiplier || 1.8) : DYNAMIC_SCALE * (scaleMultiplier || 1);
    const dw = 90 * (scale / 3);
    const dh = 58 * (scale / 3);

    let runBounce = 0;
    if (state === 'run') {
        runBounce = (frame === 1 || frame === 4) ? 2 : (frame === 2 || frame === 3) ? -1 : 0;
        runBounce *= (scale / 3);
    } else if (state === 'idle') {
        runBounce = Math.sin(performance.now() * 0.008) * 1.2 * (scale / 3);
    }

    // Head center position relative to player draw coordinates
    const hx = px + dw * 0.44;
    const hy = py + dh * 0.28 + runBounce;

    ctx.save();
    ctx.shadowBlur = 4;
    ctx.shadowColor = '#000';

    if (selectedHat === 'top_hat') {
        const hatW = 24 * (scale / 3);
        const hatH = 20 * (scale / 3);
        const hX = isShopPreview ? px - hatW / 2 : hx - hatW / 2;
        const hY = isShopPreview ? py - hatH / 2 : hy - hatH;

        ctx.fillStyle = '#1e1e1e';
        ctx.fillRect(hX, hY, hatW, hatH);
        ctx.fillStyle = '#ff3333';
        ctx.fillRect(hX, hY + hatH - 5 * (scale/3), hatW, 5 * (scale/3));
        
        ctx.fillStyle = '#1e1e1e';
        ctx.fillRect(hX - 4 * (scale/3), hY + hatH - 2 * (scale/3), hatW + 8 * (scale/3), 3 * (scale/3));

    } else if (selectedHat === 'aviators') {
        const glassW = 20 * (scale / 3);
        const glassH = 6 * (scale / 3);
        const gX = isShopPreview ? px - glassW / 2 : hx + 1 * (scale / 3);
        const gY = isShopPreview ? py - glassH / 2 : hy + 4 * (scale / 3);

        ctx.fillStyle = '#111';
        ctx.strokeStyle = '#ffcc00';
        ctx.lineWidth = 1;
        
        ctx.fillRect(gX, gY, glassW, glassH);
        ctx.strokeRect(gX, gY, glassW, glassH);
        
        ctx.beginPath();
        ctx.moveTo(gX + glassW/2, gY);
        ctx.lineTo(gX + glassW/2, gY + glassH);
        ctx.stroke();

    } else if (selectedHat === 'crown') {
        const crownW = 24 * (scale / 3);
        const crownH = 14 * (scale / 3);
        const cX = isShopPreview ? px - crownW / 2 : hx - crownW / 2;
        const cY = isShopPreview ? py - crownH / 2 : hy - crownH;

        ctx.fillStyle = '#ffcc00';
        ctx.beginPath();
        ctx.moveTo(cX, cY + crownH);
        ctx.lineTo(cX, cY);
        ctx.lineTo(cX + crownW * 0.25, cY + crownH * 0.45);
        ctx.lineTo(cX + crownW * 0.5, cY);
        ctx.lineTo(cX + crownW * 0.75, cY + crownH * 0.45);
        ctx.lineTo(cX + crownW, cY);
        ctx.lineTo(cX + crownW, cY + crownH);
        ctx.closePath();
        ctx.fill();
        
        ctx.strokeStyle = '#e69900';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#ff3333';
        ctx.beginPath();
        ctx.arc(cX + crownW * 0.5, cY + crownH * 0.75, 2 * (scale/3), 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#33ccff';
        ctx.beginPath();
        ctx.arc(cX + crownW * 0.25, cY + crownH * 0.75, 1.5 * (scale/3), 0, Math.PI * 2);
        ctx.arc(cX + crownW * 0.75, cY + crownH * 0.75, 1.5 * (scale/3), 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

function getSkyColor(currentScore) {
    if (currentScore < 150) {
        const t = currentScore / 150;
        return lerpHexColor('#ffb085', '#87CEEB', t);
    } else if (currentScore < 300) {
        return '#87CEEB';
    } else if (currentScore < 600) {
        const t = (currentScore - 300) / 300;
        return lerpHexColor('#87CEEB', '#ff7e5f', t);
    } else if (currentScore < 900) {
        const t = (currentScore - 600) / 300;
        return lerpHexColor('#ff7e5f', '#0f0c1b', t);
    } else {
        return '#0c192c';
    }
}

function lerpHexColor(color1, color2, t) {
    const c1 = parseHex(color1);
    const c2 = parseHex(color2);
    const r = Math.round(c1.r + (c2.r - c1.r) * t);
    const g = Math.round(c1.g + (c2.g - c1.g) * t);
    const b = Math.round(c1.b + (c2.b - c1.b) * t);
    return `rgb(${r}, ${g}, ${b})`;
}

function parseHex(hex) {
    const h = hex.replace('#', '');
    return {
        r: parseInt(h.substring(0, 2), 16),
        g: parseInt(h.substring(2, 4), 16),
        b: parseInt(h.substring(4, 6), 16)
    };
}

function drawTimeOfDayOverlay() {
    if (currentState !== STATES.PLAYING && currentState !== STATES.DEATH_ANIMATION) return;
    const w = canvas.width, h = canvas.height;
    
    if (score < 150) {
        const t = score / 150;
        ctx.fillStyle = `rgba(255, 120, 80, ${0.12 * (1 - t)})`;
        ctx.fillRect(0, 0, w, h);
    } else if (score >= 300 && score < 600) {
        const t = (score - 300) / 300;
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, `rgba(120, 20, 100, ${0.25 * t})`);
        grad.addColorStop(1, `rgba(255, 80, 20, ${0.12 * t})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
    } else if (score >= 600) {
        const t = Math.min(1, (score - 600) / 300);
        ctx.fillStyle = `rgba(10, 8, 25, ${0.52 * t})`;
        ctx.fillRect(0, 0, w, h);
        drawStarsAndFireflies(t);
    }
}

function drawStarsAndFireflies(intensity) {
    const w = canvas.width, h = canvas.height;
    if (stars.length === 0) {
        for (let i = 0; i < 40; i++) {
            stars.push({
                x: Math.random() * w,
                y: Math.random() * h * 0.45,
                size: 0.8 + Math.random() * 1.5,
                phase: Math.random() * Math.PI
            });
        }
    }
    if (fireflies.length === 0) {
        for (let i = 0; i < 15; i++) {
            fireflies.push({
                x: Math.random() * w,
                y: h * 0.35 + Math.random() * h * 0.45,
                size: 1.5 + Math.random() * 2,
                phase: Math.random() * Math.PI * 2,
                speed: 0.5 + Math.random() * 0.5
            });
        }
    }

    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * intensity})`;
    for (const star of stars) {
        const alpha = 0.3 + Math.sin(performance.now() * 0.003 + star.phase) * 0.7;
        ctx.globalAlpha = Math.max(0, alpha * intensity);
        ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    
    ctx.shadowBlur = 6;
    ctx.shadowColor = '#ffffaa';
    for (const ff of fireflies) {
        ff.phase += 0.02;
        ff.x -= ff.speed;
        ff.y += Math.sin(ff.phase) * 0.25;
        if (ff.x < -20) ff.x = w + 20;

        const pulse = 0.4 + Math.sin(ff.phase) * 0.6;
        ctx.globalAlpha = pulse * intensity;
        ctx.fillStyle = '#fffa88';
        ctx.beginPath();
        ctx.arc(ff.x, ff.y, ff.size, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

// ═══════════════════════════════════════════════════
// ENEMY CLASS
// ═══════════════════════════════════════════════════
class Enemy {
    constructor(type, x) {
        this.type = type;
        this.x = x;
        this.animFrame = 0;
        this.animTimer = 0;
        this.speedOffset = 0;

        if (type === 'frog') {
            this.frameWidth = 52;
            this.frameHeight = 45;
            this.drawH = this.frameHeight * (DYNAMIC_SCALE / 3);  // actual draw height
            this.drawW = this.frameWidth * (DYNAMIC_SCALE / 3);
            this.width = this.drawW * 0.55;   // used directly for AABB from this.x
            this.height = this.drawH * 0.80;  // full draw height for ground contact
            this.y = GROUND_Y - this.drawH;   // snap DRAW bottom to ground, not hitbox bottom
            this.frameCount = 8;
            this.sheet = assets.frog;
            this.offsetX = 21;
            this.offsetY = 18;
            this.animState = 'idle';
            this.velY = 0;
            this.isGrounded = true;
            this.speedOffset = -0.5;
            this._hopT = 0;
        } else if (type === 'opossum') {
            this.frameWidth = 37;
            this.frameHeight = 31;
            this.drawH = this.frameHeight * (DYNAMIC_SCALE / 3);
            this.drawW = this.frameWidth * (DYNAMIC_SCALE / 3);
            this.width = this.drawW * 0.60;
            this.height = this.drawH * 0.85;
            this.y = GROUND_Y - this.drawH;   // snap DRAW bottom to ground, not hitbox bottom
            this.frameCount = 8;
            this.sheet = assets.opossum;
            this.offsetX = 13;
            this.offsetY = 17;
            this.speedOffset = 0.8;
        } else if (type === 'bee') {
            this.frameWidth = 46;
            this.frameHeight = 49;
            this.drawH = this.frameHeight * (DYNAMIC_SCALE / 3);
            this.drawW = this.frameWidth * (DYNAMIC_SCALE / 3);
            this.width = this.drawW * 0.65;
            this.height = this.drawH * 0.70;
            
            // Constrain flight heights using absolute pixels matching player's jump height (120-207px)
            // This ensures bees are always either dodgeable (run under) or reachable (to stomp/jump over)
            const isLow = Math.random() < 0.5;
            const minBeeH = isLow ? 35 : 90;
            const maxBeeH = isLow ? 70 : 130;
            const calcY = GROUND_Y - this.drawH - minBeeH - Math.random() * (maxBeeH - minBeeH);
            
            this.y = calcY;
            this.frameCount = 4;
            this.sheet = assets.bee;
            this.offsetX = 15;
            this.offsetY = 20;
            this.speedOffset = 0.2;
            this.sineTimer = Math.random() * Math.PI * 2;
            this.baseY = calcY;
        }
    }

    update(speed) {
        this.x -= (speed + this.speedOffset);

        if (this.type === 'frog') {
            this._hopT += 0.05;
            const hopOffset = Math.abs(Math.sin(this._hopT * 3)) * 20;
            this.y = (GROUND_Y - this.drawH) - hopOffset;

            const sinVal = Math.sin(this._hopT * 3);
            if (Math.abs(sinVal) < 0.15) {
                this.animState = 'idle';
            } else if (sinVal > 0) {
                this.animState = 'jump';
            } else {
                this.animState = 'fall';
            }

            this.animTimer++;
            if (this.animState === 'idle') {
                if (this.animTimer % 8 === 0) this.animFrame = (this.animFrame + 1) % 4;
            } else if (this.animState === 'jump') {
                this.animFrame = 4 + (Math.floor(this.animTimer / 6) % 2);
            } else if (this.animState === 'fall') {
                this.animFrame = 6 + (Math.floor(this.animTimer / 6) % 2);
            }
        } else if (this.type === 'opossum') {
            this.animTimer++;
            if (this.animTimer >= 6) {
                this.animFrame = (this.animFrame + 1) % 8;
                this.animTimer = 0;
            }
        } else if (this.type === 'bee') {
            this.sineTimer += 0.03;
            this.y = this.baseY + Math.sin(this.sineTimer) * 20;
            this.animTimer++;
            if (this.animTimer >= 8) {
                this.animFrame = (this.animFrame + 1) % 4;
                this.animTimer = 0;
            }
        }
    }

    draw() {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        
        const scale = DYNAMIC_SCALE / 3;
        const dw = this.frameWidth * scale;
        const dh = this.frameHeight * scale;
        const sx = this.animFrame * this.frameWidth;
        
        // this.y = GROUND_Y - this.drawH for ground enemies — draw directly
        const drawX = this.x;
        const drawY = this.y;
        
        ctx.drawImage(
            this.sheet,
            sx, 0, this.frameWidth, this.frameHeight,
            drawX, drawY, dw, dh
        );
        ctx.restore();
    }
}




// ═══════════════════════════════════════════════════
// ACORN CLASS
// ═══════════════════════════════════════════════════
class Acorn {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 16 * DYNAMIC_SCALE / 3;
        this.height = 14 * DYNAMIC_SCALE / 3;
        this.animFrame = 0;
        this.animTimer = 0;
        this.baseY = y;
        this.phaseOffset = Math.random() * Math.PI * 2;
    }

    update(speed) {
        this.x -= speed;
        this.y = this.baseY + Math.sin(performance.now() / 400 + this.phaseOffset) * 6;
        this.animTimer++;
        if (this.animTimer >= 8) {
            this.animFrame = (this.animFrame + 1) % 3;
            this.animTimer = 0;
        }
    }

    draw() {
        ctx.imageSmoothingEnabled = false;
        const sx = this.animFrame * 16;
        const scale = DYNAMIC_SCALE / 3;
        const dw = 16 * scale;
        const dh = 14 * scale;

        // Golden glow
        ctx.save();
        ctx.shadowBlur = 8;
        ctx.shadowColor = '#f0a500';
        ctx.drawImage(assets.acorn, sx, 0, 16, 14, this.x, this.y, dw, dh);
        ctx.restore();
    }
}

class PowerUp {
    constructor(type, x, y) {
        this.type = type;
        this.x = x;
        this.y = y;
        this.baseY = y;
        this.width = 24 * DYNAMIC_SCALE / 3;
        this.height = 24 * DYNAMIC_SCALE / 3;
        this.phaseOffset = Math.random() * Math.PI * 2;
    }

    update(speed) {
        this.x -= speed;
        this.y = this.baseY + Math.sin(performance.now() / 300 + this.phaseOffset) * 8;
    }

    draw() {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        
        if (this.type === 'shield') {
            ctx.shadowBlur = 10;
            ctx.shadowColor = '#7ec850';
            ctx.fillStyle = '#7ec850';
            ctx.strokeStyle = '#4a8a20';
            ctx.lineWidth = 2;
            
            const rx = this.width / 2;
            const ry = this.height / 2;
            const cx = this.x + rx;
            const cy = this.y + ry;
            
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#ffffff';
            ctx.font = `${Math.max(10, DYNAMIC_SCALE * 4)}px serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('★', cx, cy);
            
        } else if (this.type === 'boost') {
            ctx.shadowBlur = 12;
            ctx.shadowColor = '#f0a500';
            ctx.fillStyle = '#f0a500';
            
            const w = this.width;
            const h = this.height;
            const x = this.x;
            const y = this.y;
            
            ctx.beginPath();
            ctx.moveTo(x + w * 0.6, y);
            ctx.lineTo(x + w * 0.1, y + h * 0.55);
            ctx.lineTo(x + w * 0.5, y + h * 0.55);
            ctx.lineTo(x + w * 0.4, y + h);
            ctx.lineTo(x + w * 0.9, y + h * 0.45);
            ctx.lineTo(x + w * 0.5, y + h * 0.45);
            ctx.closePath();
            ctx.fill();
        }
        
        ctx.restore();
    }
}

// ═══════════════════════════════════════════════════
// PROP DECORATION CLASS
// ═══════════════════════════════════════════════════
class PropDecoration {
    constructor(type, x) {
        this.type = type;
        this.x = x;
        const propSheets = {
            'branch-01': { sx: 2, sy: 2, sw: 54, sh: 56 },
            'branch-02': { sx: 58, sy: 2, sw: 80, sh: 51 },
            'branch-03': { sx: 140, sy: 2, sw: 94, sh: 53 },
            'branch-04': { sx: 236, sy: 2, sw: 136, sh: 88 },
            'branch-05': { sx: 374, sy: 2, sw: 130, sh: 37 },
            'leaves': { sx: 506, sy: 2, sw: 150, sh: 103 }
        };
        const p = propSheets[type];
        this.sx = p.sx; this.sy = p.sy; this.sw = p.sw; this.sh = p.sh;
        const scale = DYNAMIC_SCALE / 3;
        this.width = this.sw * scale;
        this.height = this.sh * scale;
        if (type === 'leaves') {
            this.y = canvas.height * 0.05 + Math.random() * canvas.height * 0.1;
        } else {
            this.y = GROUND_Y - this.height + 6;
        }
    }

    update(speed) { this.x -= speed; }

    draw() {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(assets.props, this.sx, this.sy, this.sw, this.sh, this.x, this.y, this.width, this.height);
    }
}

// ═══════════════════════════════════════════════════
// SCORE FLOATER
// ═══════════════════════════════════════════════════
class ScoreFloater {
    constructor(x, y, text, color = '#f0a500') {
        this.x = x; this.y = y; this.text = text;
        this.color = color;
        this.life = 60; this.maxLife = 60;
    }
    update() { this.y -= 1; this.life--; }
    draw() {
        const alpha = this.life / this.maxLife;
        const fontSize = Math.max(10, DYNAMIC_SCALE * 4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `${fontSize}px "Press Start 2P"`;
        ctx.fillStyle = this.color;
        ctx.textAlign = 'center';
        ctx.shadowBlur = 4;
        ctx.shadowColor = '#000';
        ctx.fillText(this.text, this.x, this.y);
        ctx.restore();
    }
}

// ═══════════════════════════════════════════════════
// COLLISION
// ═══════════════════════════════════════════════════
function checkAABB(a, b) {
    return a.x < b.x + b.width && a.x + a.width > b.x &&
           a.y < b.y + b.height && a.y + a.height > b.y;
}

function checkCollisions() {
    for (let i = acorns.length - 1; i >= 0; i--) {
        if (checkAABB(player, acorns[i])) {
            // Increment persistent wallet
            walletAcorns += 1;
            localStorage.setItem('squirrelgame_wallet', walletAcorns.toString());

            // Combo Multiplier
            comboCount++;
            comboTimer = 120;
            comboMultiplier = Math.min(5, Math.floor(comboCount / 3) + 1);

            const addedScore = 5 * comboMultiplier;
            score += addedScore;

            let floaterText = `+${addedScore}`;
            let floaterColor = '#fff';
            if (comboMultiplier > 1) {
                floaterText = `+${addedScore} (${comboMultiplier}x!)`;
                floaterColor = comboMultiplier === 5 ? '#ff3333' : comboMultiplier >= 3 ? '#ffcc00' : '#7ec850';
            }
            scoreFloaters.push(new ScoreFloater(acorns[i].x, acorns[i].y, floaterText, floaterColor));

            acorns.splice(i, 1);
            playCollectSound();
            flashTimer = 8;
        }
    }
    for (let i = powerups.length - 1; i >= 0; i--) {
        if (checkAABB(player, powerups[i])) {
            const p = powerups[i];
            if (p.type === 'shield') {
                player.hasShield = true;
                player.shieldTimer = 300;
                scoreFloaters.push(new ScoreFloater(player.x + player.width / 2, player.y, 'SHIELD!', '#7ec850'));
            } else if (p.type === 'boost') {
                if (!player.speedBoost) {
                    gameSpeed += 2.5;
                }
                player.speedBoost = true;
                player.speedBoostTimer = 240;
                scoreFloaters.push(new ScoreFloater(player.x + player.width / 2, player.y, 'FAST!', '#f0a500'));
            }
            playCollectSound();
            powerups.splice(i, 1);
        }
    }
    for (let i = enemies.length - 1; i >= 0; i--) {
        if (checkAABB(player, enemies[i])) {
            // Check if player is landing on top of the enemy's head to stomp them
            const isFallingOnTop = (player.velY > 0 && player.y + player.height <= enemies[i].y + enemies[i].height * 0.6);
            if (isFallingOnTop) {
                // Stomp/defeat the enemy (Frog, Bee, etc.) successfully!
                enemies.splice(i, 1);
                player.velY = -7.0; // Satisfying bounce up!
                player.squashStretchY = 1.3;
                player.squashStretchX = 0.7;
                player.squashStretchTimer = 12;
                
                score += 50;
                scoreFloaters.push(new ScoreFloater(player.x, player.y, '+50 STOMP!', '#ffcc00'));
                playJumpSound(true);
            } else {
                // Reset combo on hit
                comboCount = 0;
                comboMultiplier = 1;
                comboTimer = 0;

                if (player.hasShield) {
                    player.hasShield = false;
                    player.shieldTimer = 0;
                    enemies.splice(i, 1);
                } else {
                    triggerDeathState();
                    break;
                }
            }
        }
    }


}

function triggerDeathState() {
    currentState = STATES.DEATH_ANIMATION;
    player.animState = 'death';
    player.animFrame = 0;
    player.animTimer = 0;
    player.deathTimer = 0;
    lives--;
    livesLostFlashTimer = 40;
    pauseMusic();
    playDeathSound();
    currentTipIndex = Math.floor(Math.random() * IMPROVEMENT_TIPS.length);
    shakeTimer = 18;
    shakeMagnitude = 10;
    if (lives > 0) {
        scoreFloaters.push(new ScoreFloater(player.x + player.width / 2, player.y - 20, `♥ ${lives} LEFT`, '#ff4060'));
    }
}

// ═══════════════════════════════════════════════════
// GAME INIT & RESET
// ═══════════════════════════════════════════════════
function resetGame() {
    gameSpeed = 3.0;
    score = 0;
    frameCount = 0;
    flashTimer = 0;
    currentStage = 1;
    stageBannerTimer = 180;
    stageBannerText = "STAGE 1: SUNSET VALLEY";
    bgX1 = 0; bgX2 = 0; bgX3 = 0; groundScrollX = 0;
    enemies = [];
    acorns = [];
    powerups = [];
    weatherParticles = [];
    propDecorations = [];
    scoreFloaters = [];
    gameLeaves = [];
    shakeTimer = 0;
    shakeMagnitude = 0;
    lives = maxLives;
    livesLostFlashTimer = 0;

    // Reset Upgrades & Modal States
    shopOpen = false;
    leaderboardOpen = false;
    nameModalOpen = false;
    lastRunRankInfo = null;
    gameOverRestartBtn = null;
    gameOverHomeBtn = null;
    gameOverRankBtn = null;
    isPaused = false;
    comboCount = 0;
    comboMultiplier = 1;
    comboTimer = 0;
    jumpDustParticles = [];


    propDecorations.push(new PropDecoration('branch-01', canvas.width * 0.35));
    propDecorations.push(new PropDecoration('branch-05', canvas.width * 0.7));

    player.reset();

    const now = performance.now();
    nextEnemySpawnTime = now + 1500;
    nextAcornSpawnTime = now + 2000;
    nextPropSpawnTime = now + 1000;
    nextPowerupSpawnTime = now + 8000;

    playMusic();
}

function startGame() {
    currentState = STATES.PLAYING;
    resetGame();
}

// ═══════════════════════════════════════════════════
// SPAWNS
// ═══════════════════════════════════════════════════
function handleSpawns(now) {
    if (now >= nextEnemySpawnTime) {
        const minI = 800, maxI = 2000;
        const diff = Math.max(0.4, 3.0 / gameSpeed);
        nextEnemySpawnTime = now + minI + Math.random() * (maxI - minI) * diff;
        const r = Math.random();
        let type = 'opossum';
        if (r < 0.30) type = 'frog';
        // Increase Bee population probability from 25% (0.35-0.60) to 40% (0.30-0.70)
        else if (r < 0.70) type = 'bee';
        enemies.push(new Enemy(type, canvas.width + 100));
    }
    if (now >= nextAcornSpawnTime) {
        nextAcornSpawnTime = now + 2500 + Math.random() * 3000;
        // Bounded absolute heights to ensure they are 100% reachable within player's fixed jump height (207px)
        const minH = 20;
        const maxH = 160;
        const acornY = GROUND_Y - minH - Math.random() * (maxH - minH);
        acorns.push(new Acorn(canvas.width + 50, acornY));
    }
    if (now >= nextPropSpawnTime) {
        nextPropSpawnTime = now + 3000 + Math.random() * 5000;
        const types = ['branch-01', 'branch-02', 'branch-03', 'branch-04', 'branch-05', 'leaves'];
        propDecorations.push(new PropDecoration(types[Math.floor(Math.random() * types.length)], canvas.width + 200));
    }
    if (now >= nextPowerupSpawnTime) {
        nextPowerupSpawnTime = now + 8000 + Math.random() * 6000;
        const type = Math.random() < 0.5 ? 'shield' : 'boost';
        // Bounded absolute heights to ensure they are 100% reachable within player's fixed jump height (207px)
        const minP = 30;
        const maxP = 130;
        const powerupY = GROUND_Y - minP - Math.random() * (maxP - minP);
        powerups.push(new PowerUp(type, canvas.width + 50, powerupY));
    }
}

// ═══════════════════════════════════════════════════
// DRAWING HELPERS
// ═══════════════════════════════════════════════════
function drawBackground(speedMultiplier) {
    ctx.imageSmoothingEnabled = false;
    const w = canvas.width, h = canvas.height;

    // Sky fallback
    if (currentState === STATES.PLAYING || currentState === STATES.DEATH_ANIMATION || currentState === STATES.GAME_OVER) {
        ctx.fillStyle = getSkyColor(score);
    } else {
        ctx.fillStyle = '#87CEEB';
    }
    ctx.fillRect(0, 0, w, GROUND_Y);

    // Layer 1
    if (assets.bgLayer1.complete && assets.bgLayer1.naturalWidth) {
        ctx.drawImage(assets.bgLayer1, bgX1, 0, w, GROUND_Y);
        ctx.drawImage(assets.bgLayer1, bgX1 + w, 0, w, GROUND_Y);
    }
    // Layer 2
    if (assets.bgLayer2.complete && assets.bgLayer2.naturalWidth) {
        ctx.drawImage(assets.bgLayer2, bgX2, 0, w, GROUND_Y);
        ctx.drawImage(assets.bgLayer2, bgX2 + w, 0, w, GROUND_Y);
    }
    // Layer 3
    if (assets.bgLayer3.complete && assets.bgLayer3.naturalWidth) {
        ctx.drawImage(assets.bgLayer3, bgX3, 0, w, GROUND_Y);
        ctx.drawImage(assets.bgLayer3, bgX3 + w, 0, w, GROUND_Y);
    }
}

function drawGroundTiles() {
    // Solid layered earth fill below GROUND_Y so trees never show through on Desktop or Mobile
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(0, GROUND_Y, canvas.width, canvas.height - GROUND_Y);
    ctx.fillStyle = '#472c13';
    ctx.fillRect(0, GROUND_Y + 26, canvas.width, Math.max(0, canvas.height - GROUND_Y - 26));
    ctx.fillStyle = '#36200d';
    ctx.fillRect(0, GROUND_Y + 64, canvas.width, Math.max(0, canvas.height - GROUND_Y - 64));
    ctx.fillStyle = '#3d2610';
    ctx.fillRect(0, GROUND_Y, canvas.width, 2);

    if (!assets.tileset || !assets.tileset.complete || !assets.tileset.naturalWidth) return;
    ctx.imageSmoothingEnabled = false;
    const tileW = 16, tileH = 16;
    const upscaledSize = tileW * (DYNAMIC_SCALE / 3);
    if (upscaledSize <= 0) return;
    const startX = ((groundScrollX % upscaledSize) + upscaledSize) % upscaledSize - upscaledSize;
    const numTiles = Math.ceil(canvas.width / upscaledSize) + 2;

    for (let i = 0; i < numTiles; i++) {
        const dx = startX + (i * upscaledSize);
        ctx.drawImage(assets.tileset, 384, 96, tileW, tileH, dx, GROUND_Y, upscaledSize, upscaledSize);
        ctx.drawImage(assets.tileset, 384, 112, tileW, tileH, dx, GROUND_Y + upscaledSize, upscaledSize, upscaledSize);
        // Fill remaining below
        if (GROUND_Y + upscaledSize * 2 < canvas.height) {
            ctx.drawImage(assets.tileset, 384, 112, tileW, tileH, dx, GROUND_Y + upscaledSize * 2, upscaledSize, canvas.height - GROUND_Y - upscaledSize * 2);
        }
    }
}

function drawVignette() {
    const cx = canvas.width / 2, cy = canvas.height / 2;
    const outerR = Math.max(canvas.width, canvas.height) * 0.75;
    const innerR = outerR * 0.35;
    const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawHUD() {
    const fontSize = Math.max(8, Math.min(canvas.width * 0.015, 16));
    ctx.save();
    ctx.font = `${fontSize}px "Press Start 2P"`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';

    const rx = canvas.width - 20;
    const ry = 16;

    ctx.fillStyle = '#66fcf1';
    ctx.shadowBlur = 5;
    ctx.shadowColor = 'rgba(102,252,241,0.4)';
    ctx.fillText('SCORE', rx - fontSize * 9, ry);
    ctx.fillStyle = '#f5e6c8';
    ctx.shadowBlur = 2;
    ctx.shadowColor = '#000';
    ctx.fillText(score.toString().padStart(6, '0'), rx, ry);

    ctx.fillStyle = '#66fcf1';
    ctx.shadowBlur = 5;
    ctx.shadowColor = 'rgba(102,252,241,0.4)';
    ctx.fillText('BEST', rx - fontSize * 9, ry + fontSize + 8);
    ctx.fillStyle = '#f5e6c8';
    ctx.shadowBlur = 2;
    ctx.shadowColor = '#000';
    ctx.fillText(highScore.toString().padStart(6, '0'), rx, ry + fontSize + 8);

    // Hearts (lives) display
    const heartSize = Math.max(12, fontSize * 1.2);
    const heartStartX = 20;
    const heartY = 16;
    for (let i = 0; i < maxLives; i++) {
        const hx = heartStartX + i * (heartSize + 6);
        ctx.save();
        if (i < lives) {
            // Filled heart with pulse when recently lost a life
            const pulse = livesLostFlashTimer > 0 ? 1 + Math.sin(livesLostFlashTimer * 0.5) * 0.15 : 1;
            ctx.fillStyle = '#ff4060';
            ctx.shadowBlur = 6;
            ctx.shadowColor = '#ff4060';
            drawHeart(hx, heartY, heartSize * pulse);
            ctx.fill();
        } else {
            // Empty heart outline
            ctx.strokeStyle = '#555';
            ctx.lineWidth = 1.5;
            drawHeart(hx, heartY, heartSize);
            ctx.stroke();
        }
        ctx.restore();
    }

    // Wallet Acorns display below hearts
    ctx.save();
    ctx.font = `${fontSize * 0.9}px "Press Start 2P"`;
    ctx.fillStyle = '#ffcc00';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.shadowBlur = 4;
    ctx.shadowColor = '#ffcc00';
    ctx.fillText(`🌰 ${walletAcorns}`, heartStartX, heartY + heartSize + 10);
    ctx.restore();

    // Combo Multiplier display below Score
    if (comboMultiplier > 1 && comboTimer > 0) {
        ctx.save();
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        
        const comboColor = comboMultiplier === 5 ? '#ff3333' : comboMultiplier >= 3 ? '#ffcc00' : '#7ec850';
        ctx.fillStyle = comboColor;
        ctx.shadowBlur = 8;
        ctx.shadowColor = comboColor;
        
        const pulse = 1 + Math.sin(performance.now() * 0.015) * 0.08;
        const fontSz = Math.max(9, fontSize * 1.1 * pulse);
        ctx.font = `${fontSz}px "Press Start 2P"`;
        
        ctx.fillText(`${comboMultiplier}x COMBO!`, rx, ry + fontSize * 2 + 16);
        ctx.restore();
    }

    // Pause button in top center
    const btnSize = Math.max(32, fontSize * 2.2);
    pauseBtn = {
        x: canvas.width / 2 - btnSize / 2,
        y: 12,
        w: btnSize,
        h: btnSize
    };

    ctx.save();
    ctx.shadowBlur = 4;
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 2;

    ctx.fillStyle = '#ffcc00';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pauseBtn.x + btnSize / 2, pauseBtn.y + btnSize / 2, btnSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2c1e13';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    if (isPaused) {
        ctx.beginPath();
        const startX = pauseBtn.x + btnSize * 0.38;
        const startY = pauseBtn.y + btnSize * 0.28;
        ctx.moveTo(startX, startY);
        ctx.lineTo(pauseBtn.x + btnSize * 0.72, pauseBtn.y + btnSize * 0.5);
        ctx.lineTo(startX, pauseBtn.y + btnSize * 0.72);
        ctx.closePath();
        ctx.fill();
    } else {
        const barW = btnSize * 0.12;
        const barH = btnSize * 0.44;
        const gap = btnSize * 0.12;
        const leftX = pauseBtn.x + btnSize * 0.38 - barW / 2;
        const rightX = leftX + barW + gap;
        const barY = pauseBtn.y + btnSize * 0.28;
        
        ctx.fillRect(leftX, barY, barW, barH);
        ctx.fillRect(rightX, barY, barW, barH);
    }
    ctx.restore();

    ctx.restore();
}

// Helper: draw a heart path
function drawHeart(x, y, size) {
    const s = size / 2;
    ctx.beginPath();
    ctx.moveTo(x + s, y + s * 0.4);
    ctx.bezierCurveTo(x + s, y, x + s * 2, y, x + s * 2, y + s * 0.4);
    ctx.bezierCurveTo(x + s * 2, y + s, x + s, y + s * 1.5, x + s, y + s * 1.8);
    ctx.bezierCurveTo(x + s, y + s * 1.5, x, y + s, x, y + s * 0.4);
    ctx.bezierCurveTo(x, y, x + s, y, x + s, y + s * 0.4);
    ctx.closePath();
}

function clampFont(min, vw, max) {
    const vwPx = canvas.width * vw / 100;
    return Math.max(min, Math.min(vwPx, max));
}

// ═══════════════════════════════════════════════════
// BOUNCE EASING
// ═══════════════════════════════════════════════════
function bounceEase(t) {
    if (t < 0) return 0;
    if (t > 1) return 1;
    if (t < 1 / 2.75) return 7.5625 * t * t;
    if (t < 2 / 2.75) { t -= 1.5 / 2.75; return 7.5625 * t * t + 0.75; }
    if (t < 2.5 / 2.75) { t -= 2.25 / 2.75; return 7.5625 * t * t + 0.9375; }
    t -= 2.625 / 2.75;
    return 7.5625 * t * t + 0.984375;
}

// ═══════════════════════════════════════════════════
// UPDATE
// ═══════════════════════════════════════════════════
function update(now) {
    if (currentState === STATES.PLAYING) {
        if (isPaused) return;
        frameCount++;
        if (frameCount % 10 === 0) score += 1;
        if (gameSpeed < 12.0) gameSpeed += 0.0005;

        // Update combo timer
        if (comboTimer > 0) {
            comboTimer--;
        } else {
            comboCount = 0;
            comboMultiplier = 1;
        }

        // Update jump dust particles
        for (let i = jumpDustParticles.length - 1; i >= 0; i--) {
            jumpDustParticles[i].update();
            if (jumpDustParticles[i].life <= 0) {
                jumpDustParticles.splice(i, 1);
            }
        }

        bgX1 -= (gameSpeed * 0.2);
        if (bgX1 <= -canvas.width) bgX1 += canvas.width;
        bgX2 -= (gameSpeed * 0.5);
        if (bgX2 <= -canvas.width) bgX2 += canvas.width;
        bgX3 -= gameSpeed;
        if (bgX3 <= -canvas.width) bgX3 += canvas.width;

        const tileSize = 16 * (DYNAMIC_SCALE / 3);
        groundScrollX -= gameSpeed;
        if (tileSize > 0) {
            while (groundScrollX <= -tileSize) groundScrollX += tileSize;
        }

        handleSpawns(now);
        // Spawn gameplay leaves — dense at start, then occasional
        const gameLeafRate = frameCount < 180 ? 8 : 35;  // fast first 3s, then sparse
        if (frameCount % gameLeafRate === 0) {
            const leaf = new LeafParticle();
            leaf.vy = 0.6 + Math.random() * 0.5;          // slightly slower than home
            leaf.size = 2 + Math.random() * 4;
            gameLeaves.push(leaf);
        }
        
        // Stage 2: rain
        if (currentStage === 2) {
            if (weatherParticles.length === 0 || weatherParticles[0] instanceof SnowFlake) weatherParticles = [];
            if (weatherParticles.length < 120) weatherParticles.push(new RainDrop());
            for (const r of weatherParticles) r.update();
        }
        // Stage 3: snow
        if (currentStage === 3) {
            if (weatherParticles.length === 0 || weatherParticles[0] instanceof RainDrop) weatherParticles = [];
            if (weatherParticles.length < 80) weatherParticles.push(new SnowFlake());
            for (const s of weatherParticles) s.update();
        }

        // Also spawn burst at game start (frameCount === 1)
        if (frameCount === 1) {
            for (let i = 0; i < 25; i++) {
                const leaf = new LeafParticle();
                leaf.y = Math.random() * GROUND_Y * 0.7;  // pre-scattered heights
                leaf.vy = 0.4 + Math.random() * 0.6;
                gameLeaves.push(leaf);
            }
        }
        // Update and cull game leaves
        for (let i = gameLeaves.length - 1; i >= 0; i--) {
            gameLeaves[i].update(frameCount / 60);
            if (gameLeaves[i].alpha <= 0) gameLeaves.splice(i, 1);
        }
        if (gameLeaves.length > 80) gameLeaves.splice(0, gameLeaves.length - 80);
        player.update(gameSpeed);

        // Powerup timers decrement
        if (player.hasShield) {
            if (player.shieldTimer > 0) {
                player.shieldTimer--;
                if (player.shieldTimer === 0) {
                    player.hasShield = false;
                }
            }
        }
        if (player.speedBoost) {
            if (player.speedBoostTimer > 0) {
                player.speedBoostTimer--;
                if (player.speedBoostTimer === 0) {
                    player.speedBoost = false;
                    gameSpeed -= 2.5;
                }
            }
        }

        for (let i = propDecorations.length - 1; i >= 0; i--) {
            propDecorations[i].update(gameSpeed);
            if (propDecorations[i].x < -propDecorations[i].width) propDecorations.splice(i, 1);
        }
        for (let i = enemies.length - 1; i >= 0; i--) {
            enemies[i].update(gameSpeed);
            if (enemies[i].x < -200) enemies.splice(i, 1);
        }
        for (let i = acorns.length - 1; i >= 0; i--) {
            acorns[i].update(gameSpeed);
            if (acorns[i].x < -100) acorns.splice(i, 1);
        }
        for (let i = powerups.length - 1; i >= 0; i--) {
            powerups[i].update(gameSpeed);
            if (powerups[i].x < -100) powerups.splice(i, 1);
        }
        for (let i = scoreFloaters.length - 1; i >= 0; i--) {
            scoreFloaters[i].update();
            if (scoreFloaters[i].life <= 0) scoreFloaters.splice(i, 1);
        }

        checkCollisions();

        // Endless stage cycling every 500 points for visual variety
        const stageFromScore = Math.floor(score / 500) % 3 + 1;
        if (stageFromScore !== currentStage) {
            currentStage = stageFromScore;
            if (currentStage === 1) {
                stageBannerTimer = 180;
                stageBannerText = "SUNSET VALLEY";
            } else if (currentStage === 2) {
                stageBannerTimer = 180;
                stageBannerText = "MIDNIGHT RAIN";
            } else {
                stageBannerTimer = 180;
                stageBannerText = "WINTER RUN";
            }
            gameSpeed += 0.3;
            playCollectSound();
        }

        // Save high score continuously
        if (score > highScore) {
            highScore = score;
            localStorage.setItem('squirrelgame_hi', highScore.toString());
        }

        if (stageBannerTimer > 0) stageBannerTimer--;
        if (flashTimer > 0) flashTimer--;

    } else if (currentState === STATES.DEATH_ANIMATION) {
        player.update(0);
        // Update and cull game leaves during death animation
        for (let i = gameLeaves.length - 1; i >= 0; i--) {
            gameLeaves[i].update(frameCount / 60);
            if (gameLeaves[i].alpha <= 0) gameLeaves.splice(i, 1);
        }
        for (const wp of weatherParticles) wp.update();
        player.deathTimer++;
        // Update score floaters during death
        for (let i = scoreFloaters.length - 1; i >= 0; i--) {
            scoreFloaters[i].update();
            if (scoreFloaters[i].life <= 0) scoreFloaters.splice(i, 1);
        }
        if (livesLostFlashTimer > 0) livesLostFlashTimer--;
        if (player.deathTimer >= 90) {
            if (lives > 0) {
                // Auto-continue: reset player position, clear nearby enemies, resume
                currentState = STATES.PLAYING;
                player.y = GROUND_Y - player.drawH;
                player.velY = 0;
                player.isGrounded = true;
                player.jumpsLeft = 2;
                player.animState = 'run';
                player.animFrame = 0;
                player.animTimer = 0;
                player.deathTimer = 0;
                player.hasShield = true;
                player.shieldTimer = 180; // 3 seconds of invincibility after revive
                // Clear enemies near the player so they don't instantly die again
                enemies = enemies.filter(e => e.x > player.x + canvas.width * 0.4);
                playMusic();
            } else {
                currentState = STATES.GAME_OVER;
                gameOverTime = performance.now();
                gameOverTitleY = -100;
                gameOverSaved = false;
                newHighScore = false;
                if (score > highScore) {
                    highScore = score;
                    localStorage.setItem('squirrelgame_hi', highScore.toString());
                    newHighScore = true;
                }
                if (!gameOverSaved && window.LeaderboardService) {
                    gameOverSaved = true;
                    lastRunRankInfo = null;
                    window.LeaderboardService.submitScore(score, selectedHat).then((info) => {
                        lastRunRankInfo = info;
                    }).catch(() => {});
                }
            }
        }
    } else if (currentState === STATES.HOME) {
        homeTime += 1 / 60;
        if (homeFadeIn < 1) homeFadeIn += 0.02;

        // Slow background scroll
        bgX1 -= 0.6;
        if (bgX1 <= -canvas.width) bgX1 += canvas.width;
        bgX2 -= 1.5;
        if (bgX2 <= -canvas.width) bgX2 += canvas.width;
        bgX3 -= 3.0;
        if (bgX3 <= -canvas.width) bgX3 += canvas.width;
        const tileSize = 16 * (DYNAMIC_SCALE / 3);
        groundScrollX -= 3.0;
        if (tileSize > 0) {
            while (groundScrollX <= -tileSize) groundScrollX += tileSize;
        }

        // Particles
        // Spawn 3 leaves every 12 frames for a dense cinematic rainfall
        if (frameCount % 12 === 0) {
            for (let i = 0; i < 3; i++) {
                homeParticles.push(new LeafParticle());
            }
        }
        // Cap particle count to avoid performance issues
        if (homeParticles.length > 120) {
            homeParticles.splice(0, homeParticles.length - 120);
        }
        for (let i = homeParticles.length - 1; i >= 0; i--) {
            homeParticles[i].update(homeTime);
            if (homeParticles[i].alpha <= 0) homeParticles.splice(i, 1);
        }

        // ── 8-phase squirrel-in-tree story animation ──
        homeSquirrelTimer++;
        const HGRAV = 0.45;
        const homeGroundY = GROUND_Y - player.drawH;
        const nut1X = canvas.width * 0.40;
        const nut2X = canvas.width * 0.58;
        const nut3X = canvas.width * 0.72;
        const nut1Y = homeGroundY;                          // ground level
        const nut2Y = GROUND_Y - player.drawH * 1.8;       // mid-air
        const nut3Y = GROUND_Y - player.drawH * 3.0;       // high in air

        // Apply gravity when not on ground
        if (!homeSquirrelOnGround) {
            homeSquirrelVelY += HGRAV;
            homeSquirrelY += homeSquirrelVelY;
            if (homeSquirrelY >= homeGroundY) {
                homeSquirrelY = homeGroundY;
                homeSquirrelVelY = 0;
                homeSquirrelOnGround = true;
            }
        }

        function homeCollectBurstAt(bx, by) {
            playCollectSound();
            for (let i = 0; i < 6; i++) {
                homeCollectBurst.push({
                    x: bx, y: by,
                    vx: (Math.random() - 0.5) * 4,
                    vy: -2 - Math.random() * 3,
                    life: 30,
                    size: 3 + Math.random() * 3,
                    color: Math.random() < 0.5 ? '#f0a500' : '#7ec850'
                });
            }
        }

        if (homeSquirrelPhase === 'in_tree') {
            // Hidden inside tree — not drawn
            player.animState = 'idle';
            if (homeSquirrelTimer > 80) {
                homeSquirrelPhase = 'exit_tree';
                homeSquirrelTimer = 0;
                homeSquirrelX = homeTreeX + player.drawW * 0.3;
                homeSquirrelY = homeGroundY;
                homeSquirrelOnGround = true;
                homeAcorn1Collected = false;
                homeAcorn2Collected = false;
                homeAcorn3Collected = false;
            }
        } else if (homeSquirrelPhase === 'exit_tree') {
            player.animState = 'run';
            homeSquirrelX += 2.0;
            if (homeSquirrelX >= homeTreeX + player.drawW * 1.2) {
                homeSquirrelPhase = 'run_to_nut1';
                homeSquirrelTimer = 0;
            }
        } else if (homeSquirrelPhase === 'run_to_nut1') {
            player.animState = 'run';
            homeSquirrelX += 2.0;
            if (homeSquirrelX >= nut1X) {
                homeSquirrelX = nut1X;
                homeSquirrelPhase = 'collect_nut1';
                homeSquirrelTimer = 0;
                homeAcorn1Collected = true;
                homeCollectBurstAt(homeSquirrelX + player.drawW / 2, homeGroundY);
            }
        } else if (homeSquirrelPhase === 'collect_nut1') {
            player.animState = 'idle';
            if (homeSquirrelTimer > 30) {
                homeSquirrelPhase = 'jump_to_nut2';
                homeSquirrelTimer = 0;
                homeSquirrelJumpsLeft = 2;
            }
        } else if (homeSquirrelPhase === 'jump_to_nut2') {
            player.animState = homeSquirrelOnGround ? 'run' : (homeSquirrelVelY < 0 ? 'jump' : 'fall');
            homeSquirrelX += 1.8;
            // Single jump when near nut2
            if (homeSquirrelX >= nut2X - player.drawW * 2 && homeSquirrelOnGround && homeSquirrelJumpsLeft === 2) {
                homeSquirrelVelY = -10;
                homeSquirrelOnGround = false;
                homeSquirrelJumpsLeft--;
                playJumpSound(false);
            }
            // Collect when close enough vertically
            if (!homeAcorn2Collected && homeSquirrelX >= nut2X - player.drawW * 0.5 && homeSquirrelY <= nut2Y + player.drawH * 0.5) {
                homeAcorn2Collected = true;
                homeCollectBurstAt(homeSquirrelX + player.drawW / 2, homeSquirrelY);
            }
            if (homeSquirrelX >= nut2X && homeSquirrelOnGround) {
                homeSquirrelPhase = 'jump2_to_nut3';
                homeSquirrelTimer = 0;
                homeSquirrelJumpsLeft = 2;
            }
        } else if (homeSquirrelPhase === 'jump2_to_nut3') {
            player.animState = homeSquirrelOnGround ? 'run' : (homeSquirrelVelY < 0 ? 'jump' : 'fall');
            homeSquirrelX += 1.8;
            // First jump
            if (homeSquirrelX >= nut3X - player.drawW * 3 && homeSquirrelOnGround && homeSquirrelJumpsLeft === 2) {
                homeSquirrelVelY = -10;
                homeSquirrelOnGround = false;
                homeSquirrelJumpsLeft--;
                playJumpSound(false);
            }
            // Double jump (mid-air)
            if (homeSquirrelJumpsLeft === 1 && !homeSquirrelOnGround && homeSquirrelVelY > -2) {
                homeSquirrelVelY = -9;
                homeSquirrelJumpsLeft--;
                playJumpSound(true);
                // Dust ring
                for (let i = 0; i < 8; i++) {
                    jumpDustParticles.push(new JumpDustParticle(homeSquirrelX + player.drawW * 0.45, homeSquirrelY + player.drawH));
                }
            }
            // Collect when close enough vertically
            if (!homeAcorn3Collected && homeSquirrelX >= nut3X - player.drawW * 0.5 && homeSquirrelY <= nut3Y + player.drawH * 0.5) {
                homeAcorn3Collected = true;
                homeCollectBurstAt(homeSquirrelX + player.drawW / 2, homeSquirrelY);
            }
            if (homeSquirrelX >= nut3X && homeSquirrelOnGround) {
                homeSquirrelPhase = 'return_tree';
                homeSquirrelTimer = 0;
            }
        } else if (homeSquirrelPhase === 'return_tree') {
            player.animState = 'run';
            homeSquirrelX -= 2.5;
            if (homeSquirrelX <= homeTreeX + player.drawW * 0.3) {
                homeSquirrelPhase = 'in_tree';
                homeSquirrelTimer = 0;
            }
        }

        // Update burst particles
        for (let i = homeCollectBurst.length - 1; i >= 0; i--) {
            homeCollectBurst[i].x += homeCollectBurst[i].vx;
            homeCollectBurst[i].y += homeCollectBurst[i].vy;
            homeCollectBurst[i].vy += 0.15;
            homeCollectBurst[i].life--;
            if (homeCollectBurst[i].life <= 0) homeCollectBurst.splice(i, 1);
        }

        // Update jump dust particles on home screen
        for (let i = jumpDustParticles.length - 1; i >= 0; i--) {
            jumpDustParticles[i].update();
            if (jumpDustParticles[i].life <= 0) jumpDustParticles.splice(i, 1);
        }

        player.animTimer++;
        if (player.animState === 'run') {
            if (player.animTimer >= 6) {
                player.animFrame = (player.animFrame + 1) % 6;
                player.animTimer = 0;
            }
        } else if (player.animState === 'jump' || player.animState === 'fall') {
            // Static frame for jump/fall
        } else {
            if (player.animTimer >= 10) {
                player.animFrame = (player.animFrame + 1) % 4;
                player.animTimer = 0;
            }
        }

        frameCount++;

        // Transition
        if (homeTransitioning) {
            homeTransitionAlpha += 0.025;
            if (homeTransitionAlpha >= 1) {
                homeTransitioning = false;
                homeTransitionAlpha = 0;
                startGame();
            }
        }
    } else if (currentState === STATES.INTRO) {
        const elapsed = performance.now() / 1000 - introStartTime;

        // Slow scroll for intro backgrounds
        bgX1 -= 2.4;
        if (bgX1 <= -canvas.width) bgX1 += canvas.width;
        bgX2 -= 6.0;
        if (bgX2 <= -canvas.width) bgX2 += canvas.width;
        bgX3 -= 12.0;
        if (bgX3 <= -canvas.width) bgX3 += canvas.width;
        const tileSize = 16 * (DYNAMIC_SCALE / 3);
        groundScrollX -= 12.0;
        if (tileSize > 0) {
            while (groundScrollX <= -tileSize) groundScrollX += tileSize;
        }

        // Scene 3: Player runs in (synced with drawIntro 9.0s – 14.5s)
        if (elapsed >= 9.0 && elapsed < 12.0) {
            const sceneT = (elapsed - 9.0) / 3.0;
            introPlayerX = -100 + (canvas.width * 0.25 + 100) * Math.min(1, sceneT);
        } else if (elapsed < 9.0) {
            introPlayerX = -100;
        }

        // Player idle anim during intro
        player.animTimer++;
        if (player.animTimer >= 6) {
            player.animFrame = (player.animFrame + 1) % 6;
            player.animTimer = 0;
        }

        if (elapsed >= INTRO_DURATION) {
            goToHome();
        }

        frameCount++;
    }
}

// ═══════════════════════════════════════════════════
// DRAW
// ═══════════════════════════════════════════════════
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);  // reset any leftover transforms
    ctx.lineWidth = 1;
    ctx.imageSmoothingEnabled = false;

    let shakeX = 0, shakeY = 0;
    if (shakeTimer > 0) {
        shakeTimer--;
        shakeMagnitude *= 0.85;
        shakeX = (Math.random() - 0.5) * shakeMagnitude * 2;
        shakeY = (Math.random() - 0.5) * shakeMagnitude * 2;
        ctx.save();
        ctx.translate(shakeX, shakeY);
    }

    if (currentState === STATES.INTRO) {
        drawIntro();
    } else if (currentState === STATES.HOME) {
        drawHome();
    } else if (currentState === STATES.PLAYING || currentState === STATES.DEATH_ANIMATION) {
        drawGameplay();
    } else if (currentState === STATES.GAME_OVER) {
        drawGameplay(); // Keep last frame visible
        drawGameOver();
    }

    if (shakeX !== 0 || shakeY !== 0) ctx.restore();
}

function drawIntro() {
    const elapsed = performance.now() / 1000 - introStartTime;
    const w = canvas.width, h = canvas.height;

    // SCENE 1: 0.0 – 3.5s — Sun rising + text
    if (elapsed < 5.0) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);

        const fadeIn = Math.min(1, elapsed / 1.2);
        ctx.globalAlpha = fadeIn;

        // Draw pixel sun
        const sunY = h * 0.7 - (elapsed / 2.0) * h * 0.3;
        const sunR = Math.min(w, h) * 0.12;
        ctx.fillStyle = '#f0a500';
        ctx.beginPath();
        ctx.arc(w / 2, sunY, sunR, 0, Math.PI * 2);
        ctx.fill();

        // Sun rays
        ctx.strokeStyle = '#f0a500';
        ctx.lineWidth = 3;
        for (let i = 0; i < 12; i++) {
            const angle = (Math.PI * 2 / 12) * i + elapsed * 0.5;
            ctx.beginPath();
            ctx.moveTo(w / 2 + Math.cos(angle) * (sunR + 8), sunY + Math.sin(angle) * (sunR + 8));
            ctx.lineTo(w / 2 + Math.cos(angle) * (sunR + 25), sunY + Math.sin(angle) * (sunR + 25));
            ctx.stroke();
        }

        // Text
        if (elapsed > 0.5) {
            const textAlpha = Math.min(1, (elapsed - 0.5) / 0.8);
            ctx.globalAlpha = textAlpha;
            ctx.font = `${clampFont(14, 2, 22)}px "Press Start 2P"`;
            ctx.fillStyle = '#f0a500';
            ctx.textAlign = 'center';
            ctx.shadowBlur = 6;
            ctx.shadowColor = '#f0a500';
            ctx.fillText('A squirrel adventure...', w / 2, h * 0.85);
            ctx.shadowBlur = 0;
        }

        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.lineWidth = 1;

    // Cross-fade transition 1→2
    } else if (elapsed < 5.0) {
        // handled by overlap

    // SCENE 2: 3.5 – 6.5s — Fast parallax scroll
    } else if (elapsed < 9.0) {
        const sceneAlpha = elapsed < 5.3 ? (elapsed - 5.0) / 0.5 : (elapsed > 8.5 ? Math.max(0, 1 - (elapsed - 8.5) / 0.5) : 1);
        ctx.globalAlpha = Math.min(1, sceneAlpha);

        drawBackground(4);
        drawGroundTiles();

        // Vignette
        drawVignette();

        // Text
        ctx.font = `${clampFont(12, 1.5, 18)}px "Press Start 2P"`;
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.shadowBlur = 4;
        ctx.shadowColor = '#000';
        ctx.fillText('The forest awakens...', w / 2, h * 0.76);
        ctx.shadowBlur = 0;

        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';

    // SCENE 3: 6.5 – 10.5s — Squirrel runs in
    } else if (elapsed < 14.5) {
        const sceneAlpha = elapsed < 9.4 ? (elapsed - 9.0) / 0.4 : 1;
        ctx.globalAlpha = Math.min(1, sceneAlpha);

        drawBackground(1);
        drawGroundTiles();

        // Draw player running in
        player.recalcSize();
        const playerY = GROUND_Y - player.drawH;

        // Camera shake on arrival
        let shakeX = 0;
        const arrivalT = (elapsed - 9.0) / 3.0;
        if (arrivalT > 0.8 && arrivalT < 1.2) {
            const shakeMag = Math.max(0, (1.2 - arrivalT) * 8);
            shakeX = Math.sin(elapsed * 30) * shakeMag;
        }

        ctx.save();
        ctx.translate(shakeX, 0);
        player.draw('run', introPlayerX, playerY);
        ctx.restore();

        // Text
        if (elapsed > 11.5) {
            const textAlpha = Math.min(1, (elapsed - 11.5) / 0.5);
            ctx.globalAlpha = textAlpha;
            ctx.font = `${clampFont(14, 2, 22)}px "Press Start 2P"`;
            ctx.fillStyle = '#f5e6c8';
            ctx.textAlign = 'center';
            ctx.shadowBlur = 4;
            ctx.shadowColor = '#000';
            ctx.fillText('A squirrel on the run!', w / 2, h * 0.12);
            ctx.shadowBlur = 0;
        }

        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

    // SCENE 4: 10.5 – 16.0s — Logo reveal
    } else {
        drawBackground(0.3);
        drawGroundTiles();

        // Title letters drop in
        const titleFontSize = clampFont(28, 5, 56);
        ctx.font = `${titleFontSize}px "Press Start 2P"`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const title = "SQUIRREL GAME";
        const totalW = ctx.measureText(title).width;
        let startX = (w - totalW) / 2;

        for (let i = 0; i < introLetters.length; i++) {
            const letter = introLetters[i];
            const letterT = (elapsed - 14.5 - letter.delay) / 0.4;
            const bounce = bounceEase(Math.min(1, Math.max(0, letterT)));
            const letterY = -titleFontSize + (h * 0.35 + titleFontSize) * bounce;

            const charW = ctx.measureText(letter.char).width;
            ctx.save();
            ctx.shadowBlur = 6;
            ctx.shadowColor = '#000';
            ctx.shadowOffsetX = 3;
            ctx.shadowOffsetY = 3;
            ctx.fillStyle = '#f0a500';
            ctx.fillText(letter.char, startX + charW / 2, letterY);
            ctx.restore();
            startX += charW;
        }

        // Blink subtitle
        if (elapsed > 17.0) {
            const blinkOn = Math.floor(elapsed / 0.4) % 2 === 0;
            if (blinkOn) {
                ctx.font = `${clampFont(8, 1.2, 14)}px "Press Start 2P"`;
                ctx.fillStyle = '#66fcf1';
                ctx.textAlign = 'center';
                ctx.shadowBlur = 4;
                ctx.shadowColor = '#66fcf1';
                ctx.fillText('Press SPACE or TAP to begin', w / 2, h * 0.55);
                ctx.shadowBlur = 0;
            }
        }

        drawVignette();

        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.textBaseline = 'alphabetic';
        ctx.lineWidth = 1;
    }
}

function drawShopModal() {
    const w = canvas.width, h = canvas.height;
    
    ctx.fillStyle = 'rgba(10, 10, 20, 0.85)';
    ctx.fillRect(0, 0, w, h);
    
    const isMob = canvas.width < 768 || canvas.height < 600;
    const boxW = isMob ? Math.min(w * 0.94, 460) : Math.min(w * 0.80, 480);
    const boxH = isMob ? Math.min(h * 0.92, 430) : Math.min(h * 0.85, 460);
    const boxX = (w - boxW) / 2;
    const boxY = (h - boxH) / 2;
    
    ctx.fillStyle = '#2c1e13';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    
    ctx.strokeStyle = '#f0a500';
    ctx.lineWidth = 4;
    ctx.strokeRect(boxX, boxY, boxW, boxH);
    
    ctx.font = `${clampFont(10, 2.2, 20)}px "Press Start 2P"`;
    ctx.fillStyle = '#f0a500';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SQUIRREL SHOP', w / 2, boxY + (isMob ? 22 : 30));
    
    ctx.font = `${clampFont(8, 1, 10)}px "Press Start 2P"`;
    ctx.fillStyle = '#ffcc00';
    ctx.fillText(`YOUR ACORNS: ${walletAcorns} 🌰`, w / 2, boxY + (isMob ? 42 : 55));
    
    ctx.strokeStyle = '#4e3621';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(boxX + 20, boxY + (isMob ? 50 : 70));
    ctx.lineTo(boxX + boxW - 20, boxY + (isMob ? 50 : 70));
    ctx.stroke();

    const headerH = isMob ? 52 : 72;
    const footerH = isMob ? 45 : 55;
    const availableH = boxH - headerH - footerH;
    const gap = isMob ? 4 : 8;
    const itemH = Math.min(isMob ? 60 : 48, Math.floor((availableH - (HATS_LIST.length - 1) * gap) / HATS_LIST.length));
    const startY = boxY + headerH;
    
    for (let i = 0; i < HATS_LIST.length; i++) {
        const item = HATS_LIST[i];
        const itemY = startY + i * (itemH + gap);
        
        ctx.fillStyle = '#4e3621';
        ctx.fillRect(boxX + 20, itemY, boxW - 40, itemH);
        
        ctx.strokeStyle = (selectedHat === item.id) ? '#ffcc00' : '#2c1e13';
        ctx.lineWidth = 2;
        ctx.strokeRect(boxX + 20, itemY, boxW - 40, itemH);
        
        const px = boxX + (isMob ? 35 : 45);
        const py = itemY + itemH / 2;
        
        if (item.id === 'heart_upgrade') {
            ctx.save();
            ctx.fillStyle = '#ff4060';
            ctx.shadowBlur = 6;
            ctx.shadowColor = '#ff4060';
            drawHeart(px - 8, py - 8, 16);
            ctx.fill();
            ctx.restore();
        } else {
            ctx.save();
            const prevHat = selectedHat;
            selectedHat = item.id;
            drawHat(ctx, px, py, 'idle', 0, 1.8, true);
            selectedHat = prevHat;
            ctx.restore();
        }
        
        ctx.fillStyle = '#fff';
        ctx.font = `${clampFont(8, 1.1, 12)}px "Press Start 2P"`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const labelX = boxX + (isMob ? 65 : 90);
        ctx.fillText(item.name, labelX, itemY + itemH / 2);
        
        const btnW = isMob ? Math.min(100, boxW * 0.3) : 110;
        const btnH = isMob ? Math.round(itemH * 0.65) : 30;
        const btnX = boxX + boxW - btnW - (isMob ? 25 : 35);
        const btnY = itemY + (itemH - btnH) / 2;
        
        item.btnX = btnX;
        item.btnY = btnY;
        item.btnW = btnW;
        item.btnH = btnH;
        
        if (item.id === 'heart_upgrade') {
            if (maxLives >= 5) {
                ctx.fillStyle = '#555';
                ctx.fillRect(btnX, btnY, btnW, btnH);
                ctx.fillStyle = '#888';
                ctx.font = `${clampFont(6, 0.9, 10)}px "Press Start 2P"`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('MAXED', btnX + btnW / 2, btnY + btnH / 2);
            } else {
                const canAfford = walletAcorns >= item.cost;
                ctx.fillStyle = canAfford ? '#ffb085' : '#888';
                ctx.fillRect(btnX, btnY, btnW, btnH);
                ctx.fillStyle = '#2c1e13';
                ctx.font = `${clampFont(6, 0.8, 9)}px "Press Start 2P"`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(`BUY: ${item.cost}🌰`, btnX + btnW / 2, btnY + btnH / 2);
            }
        } else {
            const isUnlocked = unlockedHats.includes(item.id);
            const isSelected = selectedHat === item.id;
            
            if (isSelected) {
                ctx.fillStyle = '#7ec850';
                ctx.fillRect(btnX, btnY, btnW, btnH);
                ctx.fillStyle = '#fff';
                ctx.font = `${clampFont(6, 0.9, 10)}px "Press Start 2P"`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('EQUIPPED', btnX + btnW / 2, btnY + btnH / 2);
            } else if (isUnlocked) {
                ctx.fillStyle = '#5c6b73';
                ctx.fillRect(btnX, btnY, btnW, btnH);
                ctx.fillStyle = '#fff';
                ctx.font = `${clampFont(6, 0.9, 10)}px "Press Start 2P"`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('EQUIP', btnX + btnW / 2, btnY + btnH / 2);
            } else {
                const canAfford = walletAcorns >= item.cost;
                ctx.fillStyle = canAfford ? '#ffb085' : '#888';
                ctx.fillRect(btnX, btnY, btnW, btnH);
                ctx.fillStyle = '#2c1e13';
                ctx.font = `${clampFont(6, 0.8, 9)}px "Press Start 2P"`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(`BUY: ${item.cost}🌰`, btnX + btnW / 2, btnY + btnH / 2);
            }
        }
    }
    
    const closeBtnW = isMob ? boxW * 0.5 : 120;
    const closeBtnH = isMob ? Math.round(h * 0.065) : 34;
    shopCloseBtn = {
        x: w / 2 - closeBtnW / 2,
        y: boxY + boxH - closeBtnH - (isMob ? 10 : 15),
        w: closeBtnW,
        h: closeBtnH
    };
    
    ctx.fillStyle = '#ff4060';
    ctx.fillRect(shopCloseBtn.x, shopCloseBtn.y, shopCloseBtn.w, shopCloseBtn.h);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.strokeRect(shopCloseBtn.x, shopCloseBtn.y, shopCloseBtn.w, shopCloseBtn.h);
    
    ctx.fillStyle = '#fff';
    ctx.font = `${clampFont(8, 1, 10)}px "Press Start 2P"`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CLOSE', shopCloseBtn.x + shopCloseBtn.w / 2, shopCloseBtn.y + shopCloseBtn.h / 2);
}

// ═══════════════════════════════════════════════════
// LEADERBOARD UI HELPERS & MODAL
// ═══════════════════════════════════════════════════
function formatLbScore(val) {
    const n = Math.max(0, Math.floor(Number(val) || 0));
    const padded = n.toString().padStart(6, '0');
    return `${padded.slice(0, 3)},${padded.slice(3)}`;
}

function fitTextToWidth(text, maxWidth) {
    const str = String(text || '');
    if (ctx.measureText(str).width <= maxWidth) return str;
    let out = str;
    while (out.length > 1 && ctx.measureText(out + '..').width > maxWidth) {
        out = out.slice(0, -1);
    }
    return out + '..';
}

function drawTrophyIcon(cx, cy, size) {
    const s = size / 16;
    ctx.save();
    ctx.translate(cx, cy);
    // Cup
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(-5 * s, -6 * s, 10 * s, 6 * s);
    ctx.fillRect(-4 * s, 0, 8 * s, 2 * s);
    // Handles
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.strokeRect(-7 * s, -5 * s, 2 * s, 4 * s);
    ctx.strokeRect(5 * s, -5 * s, 2 * s, 4 * s);
    // Stem & base
    ctx.fillStyle = '#f0a500';
    ctx.fillRect(-1.5 * s, 2 * s, 3 * s, 3 * s);
    ctx.fillRect(-4 * s, 5 * s, 8 * s, 2 * s);
    // Shine
    ctx.fillStyle = '#fff5b0';
    ctx.fillRect(-3 * s, -5 * s, 1.5 * s, 4 * s);
    ctx.restore();
}

function drawMedalIcon(cx, cy, rank, size) {
    const s = size / 16;
    const palette = rank === 1
        ? { main: '#ffd700', edge: '#b8860b', ribbon: '#ff4060' }
        : rank === 2
        ? { main: '#d8dee9', edge: '#6f7c8c', ribbon: '#3399ff' }
        : { main: '#cd7f32', edge: '#7a4618', ribbon: '#7ec850' };

    ctx.save();
    ctx.translate(cx, cy);
    // Ribbon
    ctx.fillStyle = palette.ribbon;
    ctx.fillRect(-3 * s, -7 * s, 2.2 * s, 5 * s);
    ctx.fillRect(0.8 * s, -7 * s, 2.2 * s, 5 * s);
    // Coin
    ctx.fillStyle = palette.main;
    ctx.beginPath();
    ctx.arc(0, 1.5 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.edge;
    ctx.lineWidth = Math.max(1, 1.2 * s);
    ctx.stroke();
    ctx.restore();
}

function drawMiniHatIcon(cx, cy, hatId, scaleMult) {
    if (!hatId || hatId === 'none') return;
    ctx.save();
    const prevHat = selectedHat;
    try {
        selectedHat = hatId;
        drawHat(ctx, cx, cy, 'idle', 0, scaleMult || 0.72, true);
    } finally {
        selectedHat = prevHat;
    }
    ctx.restore();
}

function drawLiveBadge(x, y, h, t) {
    const lbMode = window.LeaderboardService ? window.LeaderboardService.getMode() : 'local';
    const isLive = lbMode === 'live';
    const isSync = lbMode === 'connecting';
    const label = isLive ? 'LIVE' : isSync ? 'SYNC' : 'LOCAL';
    const dotColor = isLive ? '#55ff77' : isSync ? '#ffcc00' : '#f0a500';
    const bg = isLive ? 'rgba(20, 70, 30, 0.9)' : 'rgba(65, 42, 16, 0.9)';
    const border = isLive ? '#55ff77' : '#f0a500';

    ctx.save();
    const fontSz = Math.max(6, Math.min(8, Math.round(h * 0.42)));
    ctx.font = `${fontSz}px "Press Start 2P"`;
    const w = Math.ceil(ctx.measureText(label).width + 20);
    const rx = x - w;

    ctx.fillStyle = bg;
    ctx.fillRect(rx, y, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(rx, y, w, h);

    // Subtle pulsing indicator dot
    const pulse = isLive ? (0.65 + 0.35 * Math.sin(t * 5)) : 0.9;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(rx + 8, y + h / 2, Math.max(2.5, h * 0.17), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = dotColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rx + 14, y + h / 2 + 0.5);
    ctx.restore();
}

function drawPixelCorners(x, y, w, h, color, len) {
    const l = len || 8;
    ctx.fillStyle = color;
    ctx.fillRect(x - 2, y - 2, l, 4);
    ctx.fillRect(x - 2, y - 2, 4, l);
    ctx.fillRect(x + w - l + 2, y - 2, l, 4);
    ctx.fillRect(x + w - 2, y - 2, 4, l);
    ctx.fillRect(x - 2, y + h - 2, l, 4);
    ctx.fillRect(x - 2, y + h - l + 2, 4, l);
    ctx.fillRect(x + w - l + 2, y + h - 2, l, 4);
    ctx.fillRect(x + w - 2, y + h - l + 2, 4, l);
}

function drawMiniLeaderboardCard(x, y, cardW, cardH, t) {
    const entries = window.LeaderboardService ? window.LeaderboardService.getEntries('all').slice(0, 5) : [];
    const hover = isPointInRect(gameOverMouseX, gameOverMouseY, x, y, cardW, cardH);

    ctx.save();
    // Panel backdrop
    ctx.fillStyle = 'rgba(44, 30, 19, 0.94)';
    ctx.shadowBlur = hover ? 16 : 8;
    ctx.shadowColor = hover ? 'rgba(102, 252, 241, 0.45)' : 'rgba(0, 0, 0, 0.65)';
    ctx.fillRect(x, y, cardW, cardH);
    ctx.shadowBlur = 0;

    // Outer amber border & corner brackets
    ctx.strokeStyle = hover ? '#66fcf1' : '#f0a500';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, cardW, cardH);
    drawPixelCorners(x, y, cardW, cardH, '#ffd700', 7);

    // Header bar
    const headerH = 30;
    ctx.fillStyle = 'rgba(26, 18, 11, 0.85)';
    ctx.fillRect(x + 2, y + 2, cardW - 4, headerH);
    ctx.font = `10px "Press Start 2P"`;
    ctx.fillStyle = '#f0a500';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('TOP 5', x + 10, y + headerH / 2 + 1);
    drawLiveBadge(x + cardW - 8, y + 7, 18, t);

    // Divider
    ctx.fillStyle = '#f0a500';
    ctx.fillRect(x + 8, y + headerH + 2, cardW - 16, 1);

    // Rows
    const footerH = 24;
    const listTop = y + headerH + 8;
    const gap = 4;
    const rowH = Math.floor((cardH - headerH - footerH - 12 - gap * 4) / 5);

    if (entries.length === 0) {
        ctx.font = `7px "Press Start 2P"`;
        ctx.fillStyle = '#f5e6c8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PLAY TO SET #1!', x + cardW / 2, listTop + (cardH - headerH - footerH - 16) / 2);
    } else {
        for (let i = 0; i < Math.min(5, entries.length); i++) {
            const entry = entries[i];
            const ry = listTop + i * (rowH + gap);
            const recent = window.LeaderboardService && window.LeaderboardService.isRecentUpdate(entry.uid);
            const pulseAlpha = recent ? (0.45 + 0.45 * Math.sin(t * 14)) : 0;

            ctx.fillStyle = entry.isMe ? 'rgba(24, 62, 68, 0.92)' : '#4e3621';
            ctx.fillRect(x + 8, ry, cardW - 16, rowH);

            if (entry.isMe) {
                ctx.strokeStyle = '#66fcf1';
                ctx.lineWidth = 1.5;
                ctx.strokeRect(x + 8, ry, cardW - 16, rowH);
            } else if (recent) {
                ctx.strokeStyle = `rgba(255, 215, 0, ${pulseAlpha})`;
                ctx.lineWidth = 1.5;
                ctx.strokeRect(x + 8, ry, cardW - 16, rowH);
            }

            // Rank number
            ctx.font = `8px "Press Start 2P"`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = i === 0 ? '#ffd700' : i === 1 ? '#d8dee9' : i === 2 ? '#cd7f32' : '#f5e6c8';
            ctx.fillText(`${entry.rank}`, x + 14, ry + rowH / 2 + 0.5);

            // Tiny hat icon if equipped
            let nameX = x + 32;
            if (entry.hat && entry.hat !== 'none') {
                drawMiniHatIcon(x + 40, ry + rowH / 2, entry.hat, 1.35);
                nameX = x + 55;
            }

            // Score on right
            const scoreStr = formatLbScore(entry.score);
            ctx.font = `7px "Press Start 2P"`;
            ctx.textAlign = 'right';
            ctx.fillStyle = entry.isMe ? '#66fcf1' : '#f5e6c8';
            ctx.fillText(scoreStr, x + cardW - 14, ry + rowH / 2 + 0.5);
            const scoreW = ctx.measureText(scoreStr).width;

            // Name on left (safe truncation)
            const rawLabel = entry.isMe ? `YOU(${entry.name})` : entry.name;
            const maxNameW = Math.max(40, (x + cardW - 14 - scoreW - 8) - nameX);
            ctx.textAlign = 'left';
            ctx.fillStyle = entry.isMe ? '#66fcf1' : '#fff';
            ctx.fillText(fitTextToWidth(rawLabel, maxNameW), nameX, ry + rowH / 2 + 0.5);
        }
    }

    // Footer CTA
    ctx.font = `7px "Press Start 2P"`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = hover ? '#66fcf1' : '#f0a500';
    ctx.fillText('[ TAP TO VIEW ALL ]', x + cardW / 2, y + cardH - footerH / 2);

    ctx.restore();
}

function drawLeaderboardModal() {
    const w = canvas.width, h = canvas.height;
    const t = homeTime || performance.now() / 1000;
    const isMob = w < 768 || h < 600;

    // Dim overlay
    ctx.fillStyle = 'rgba(10, 10, 20, 0.86)';
    ctx.fillRect(0, 0, w, h);

    const boxW = isMob ? Math.min(w * 0.94, 460) : Math.min(w * 0.84, 540);
    const boxH = isMob ? Math.min(h * 0.92, 560) : Math.min(h * 0.88, 520);
    const boxX = (w - boxW) / 2;
    const boxY = (h - boxH) / 2;

    // Main wood container
    ctx.save();
    ctx.fillStyle = '#2c1e13';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = '#f0a500';
    ctx.lineWidth = 4;
    ctx.strokeRect(boxX, boxY, boxW, boxH);
    drawPixelCorners(boxX, boxY, boxW, boxH, '#ffd700', 10);

    const padX = isMob ? 12 : 20;
    const innerW = boxW - padX * 2;

    // Header: Trophy + LEADERBOARD + LIVE badge
    const headerTop = boxY + (isMob ? 14 : 18);
    const titleSz = clampFont(isMob ? 10 : 14, isMob ? 3.2 : 2.2, 18);
    drawTrophyIcon(boxX + padX + (isMob ? 10 : 14), headerTop + 10, isMob ? 18 : 22);

    ctx.font = `${titleSz}px "Press Start 2P"`;
    ctx.fillStyle = '#f0a500';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('LEADERBOARD', boxX + padX + (isMob ? 26 : 34), headerTop + 11);

    drawLiveBadge(boxX + boxW - padX, headerTop + 1, isMob ? 18 : 20, t);

    // Player name chip + [EDIT]
    const playerName = window.LeaderboardService ? window.LeaderboardService.getPlayerName() : 'SQUIRREL';
    const nameRowY = headerTop + (isMob ? 32 : 36);
    const nameFontSz = clampFont(6, isMob ? 1.8 : 1.0, 8);
    ctx.font = `${nameFontSz}px "Press Start 2P"`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const prefixText = `PLAYING AS: `;
    ctx.fillStyle = '#f5e6c8';
    ctx.fillText(prefixText, boxX + padX, nameRowY);
    const prefixW = ctx.measureText(prefixText).width;
    ctx.fillStyle = '#66fcf1';
    const dispName = fitTextToWidth(playerName, innerW - prefixW - 64);
    ctx.fillText(dispName, boxX + padX + prefixW, nameRowY);
    const dispNameW = ctx.measureText(dispName).width;

    // [EDIT] button hitbox
    const editLabel = '[EDIT]';
    const editW = Math.ceil(ctx.measureText(editLabel).width + 10);
    const editH = isMob ? 22 : 20;
    const editX = Math.min(boxX + boxW - padX - editW, boxX + padX + prefixW + dispNameW + 8);
    const editY = nameRowY - editH / 2;
    leaderboardEditNameBtn = { x: editX, y: editY, w: editW, h: editH };

    const editHover = isPointInRect(gameOverMouseX, gameOverMouseY, editX, editY, editW, editH);
    ctx.fillStyle = editHover ? '#f0a500' : 'rgba(26, 18, 11, 0.9)';
    ctx.fillRect(editX, editY, editW, editH);
    ctx.strokeStyle = editHover ? '#fff' : 'rgba(240, 165, 0, 0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(editX, editY, editW, editH);
    ctx.fillStyle = editHover ? '#1a120b' : '#ffd700';
    ctx.textAlign = 'center';
    ctx.fillText(editLabel, editX + editW / 2, nameRowY + 0.5);

    // Tabs: ALL-TIME | TODAY
    const tabY = nameRowY + (isMob ? 18 : 20);
    const tabH = isMob ? 28 : 32;
    const tabGap = 6;
    const tabW = (innerW - tabGap) / 2;

    leaderboardTabAllBtn = { x: boxX + padX, y: tabY, w: tabW, h: tabH };
    leaderboardTabTodayBtn = { x: boxX + padX + tabW + tabGap, y: tabY, w: tabW, h: tabH };

    const tabs = [
        { key: 'all', label: 'ALL-TIME', rect: leaderboardTabAllBtn },
        { key: 'today', label: 'TODAY', rect: leaderboardTabTodayBtn }
    ];
    for (const tab of tabs) {
        const active = leaderboardTab === tab.key;
        const thover = isPointInRect(gameOverMouseX, gameOverMouseY, tab.rect.x, tab.rect.y, tab.rect.w, tab.rect.h);
        ctx.fillStyle = active ? '#f0a500' : thover ? '#5d4128' : '#4e3621';
        ctx.fillRect(tab.rect.x, tab.rect.y, tab.rect.w, tab.rect.h);
        ctx.strokeStyle = active ? '#ffd700' : '#1a120b';
        ctx.lineWidth = 2;
        ctx.strokeRect(tab.rect.x, tab.rect.y, tab.rect.w, tab.rect.h);

        ctx.font = `${clampFont(7, isMob ? 2.1 : 1.1, 10)}px "Press Start 2P"`;
        ctx.fillStyle = active ? '#1a120b' : '#f5e6c8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tab.label, tab.rect.x + tab.rect.w / 2, tab.rect.y + tab.rect.h / 2 + 0.5);
    }

    // Reserve footer heights for "Your Best" strip + CLOSE button
    const closeBtnW = isMob ? innerW * 0.92 : 150;
    const closeBtnH = isMob ? Math.min(40, Math.round(boxH * 0.085)) : 36;
    const closeBtnY = boxY + boxH - closeBtnH - (isMob ? 12 : 15);
    leaderboardCloseBtn = { x: w / 2 - closeBtnW / 2, y: closeBtnY, w: closeBtnW, h: closeBtnH };

    const stripH = isMob ? 30 : 34;
    const stripY = closeBtnY - stripH - (isMob ? 10 : 12);

    // Ranked rows area
    const listTop = tabY + tabH + 10;
    const listH = Math.max(80, stripY - listTop - 10);
    const rowGap = isMob ? 5 : 6;
    const minRowH = isMob ? 32 : 34;
    const maxVisible = Math.max(3, Math.min(isMob ? 6 : 7, Math.floor((listH + rowGap) / (minRowH + rowGap))));
    const rowH = Math.min(46, Math.floor((listH - (maxVisible - 1) * rowGap) / maxVisible));

    const entries = window.LeaderboardService ? window.LeaderboardService.getEntries(leaderboardTab) : [];
    const myStatus = window.LeaderboardService
        ? window.LeaderboardService.getMyStatus(leaderboardTab)
        : { rank: null, score: 0, total: 0, nextGap: 0, name: playerName };

    if (entries.length === 0) {
        ctx.fillStyle = 'rgba(26, 18, 11, 0.75)';
        ctx.fillRect(boxX + padX, listTop, innerW, listH);
        ctx.strokeStyle = 'rgba(240, 165, 0, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(boxX + padX, listTop, innerW, listH);

        ctx.font = `${clampFont(8, isMob ? 2.4 : 1.2, 11)}px "Press Start 2P"`;
        ctx.fillStyle = '#f0a500';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('NO SCORES YET', w / 2, listTop + listH * 0.42);
        ctx.font = `${clampFont(6, isMob ? 1.8 : 0.9, 8)}px "Press Start 2P"`;
        ctx.fillStyle = '#f5e6c8';
        ctx.fillText('Play a run to claim #1!', w / 2, listTop + listH * 0.58);
    } else {
        const displayRows = entries.slice(0, maxVisible);
        for (let i = 0; i < displayRows.length; i++) {
            const entry = displayRows[i];
            const ry = listTop + i * (rowH + rowGap);
            const recent = window.LeaderboardService && window.LeaderboardService.isRecentUpdate(entry.uid);
            const pulseAlpha = recent ? (0.4 + 0.5 * Math.sin(t * 14)) : 0;

            // Row fill & rank tint
            if (entry.isMe) {
                ctx.fillStyle = 'rgba(22, 68, 74, 0.94)';
            } else if (entry.rank === 1) {
                ctx.fillStyle = '#5a4320';
            } else if (entry.rank === 2) {
                ctx.fillStyle = '#474c54';
            } else if (entry.rank === 3) {
                ctx.fillStyle = '#523823';
            } else {
                ctx.fillStyle = '#4e3621';
            }
            ctx.fillRect(boxX + padX, ry, innerW, rowH);

            // Row border
            if (entry.isMe) {
                ctx.shadowBlur = 10;
                ctx.shadowColor = 'rgba(102, 252, 241, 0.6)';
                ctx.strokeStyle = '#66fcf1';
                ctx.lineWidth = 2;
                ctx.strokeRect(boxX + padX, ry, innerW, rowH);
                ctx.shadowBlur = 0;
            } else if (recent) {
                ctx.strokeStyle = `rgba(255, 215, 0, ${pulseAlpha})`;
                ctx.lineWidth = 2;
                ctx.strokeRect(boxX + padX, ry, innerW, rowH);
            } else {
                ctx.strokeStyle = entry.rank === 1 ? '#ffd700' : entry.rank === 2 ? '#c0c8d0' : entry.rank === 3 ? '#cd7f32' : '#2c1e13';
                ctx.lineWidth = 1.5;
                ctx.strokeRect(boxX + padX, ry, innerW, rowH);
            }

            const midY = ry + rowH / 2 + 0.5;
            const rowFont = clampFont(isMob ? 7 : 8, isMob ? 2.1 : 1.1, 10);

            // Medal icon for top 3
            if (entry.rank <= 3) {
                drawMedalIcon(boxX + padX + (isMob ? 15 : 18), midY - 0.5, entry.rank, isMob ? 16 : 18);
            }

            // Rank label
            ctx.font = `${rowFont}px "Press Start 2P"`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = entry.isMe ? '#66fcf1' : entry.rank === 1 ? '#ffd700' : entry.rank === 2 ? '#d8dee9' : entry.rank === 3 ? '#cd7f32' : '#f5e6c8';
            const rankX = boxX + padX + (isMob ? 28 : 34);
            ctx.fillText(`#${entry.rank}`, rankX, midY);

            // Player equipped hat icon
            let nameX = rankX + (isMob ? 30 : 38);
            if (entry.hat && entry.hat !== 'none') {
                drawMiniHatIcon(nameX + (isMob ? 8 : 10), midY, entry.hat, isMob ? 1.5 : 1.75);
                nameX += isMob ? 24 : 30;
            }

            // Score right-aligned
            const scoreText = formatLbScore(entry.score);
            ctx.textAlign = 'right';
            ctx.fillStyle = entry.isMe ? '#66fcf1' : '#f5e6c8';
            ctx.fillText(scoreText, boxX + padX + innerW - 10, midY);
            const scoreW = ctx.measureText(scoreText).width;

            // Name left-aligned with safe truncation
            const displayName = entry.isMe ? `${entry.name} [YOU]` : entry.name;
            const maxNameW = Math.max(48, (boxX + padX + innerW - 10 - scoreW - 10) - nameX);
            ctx.textAlign = 'left';
            ctx.fillStyle = entry.isMe ? '#66fcf1' : '#ffffff';
            ctx.fillText(fitTextToWidth(displayName, maxNameW), nameX, midY);
        }
    }

    // Pinned "Your Best" summary strip
    ctx.fillStyle = '#1a120b';
    ctx.fillRect(boxX + padX, stripY, innerW, stripH);
    ctx.strokeStyle = 'rgba(240, 165, 0, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(boxX + padX, stripY, innerW, stripH);

    let stripText = 'PLAY A RUN TO GET RANKED!';
    if (myStatus.rank) {
        if (isMob) {
            stripText = `YOUR RANK: #${myStatus.rank} - ${formatLbScore(myStatus.score)}`;
        } else if (myStatus.rank === 1) {
            stripText = `YOUR BEST: #1  |  ${formatLbScore(myStatus.score)} PTS  |  CHAMPION!`;
        } else {
            stripText = `YOUR BEST: #${myStatus.rank}  |  ${formatLbScore(myStatus.score)} PTS  |  +${myStatus.nextGap} TO #${myStatus.rank - 1}`;
        }
    }
    ctx.font = `${clampFont(6, isMob ? 1.85 : 0.95, 8.5)}px "Press Start 2P"`;
    ctx.fillStyle = myStatus.rank === 1 ? '#ffd700' : '#f0a500';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitTextToWidth(stripText, innerW - 16), w / 2, stripY + stripH / 2 + 0.5);

    // Close button
    const cHover = isPointInRect(gameOverMouseX, gameOverMouseY, leaderboardCloseBtn.x, leaderboardCloseBtn.y, leaderboardCloseBtn.w, leaderboardCloseBtn.h);
    ctx.fillStyle = cHover ? '#ff607d' : '#ff4060';
    ctx.fillRect(leaderboardCloseBtn.x, leaderboardCloseBtn.y, leaderboardCloseBtn.w, leaderboardCloseBtn.h);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(leaderboardCloseBtn.x, leaderboardCloseBtn.y, leaderboardCloseBtn.w, leaderboardCloseBtn.h);

    ctx.fillStyle = '#fff';
    ctx.font = `${clampFont(8, isMob ? 2.4 : 1.1, 11)}px "Press Start 2P"`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CLOSE', leaderboardCloseBtn.x + leaderboardCloseBtn.w / 2, leaderboardCloseBtn.y + leaderboardCloseBtn.h / 2 + 0.5);

    ctx.restore();
}

function drawHome() {
    const w = canvas.width, h = canvas.height;
    const t = homeTime;

    // Layer 1: Background
    drawBackground(0.3);

    // Draw RANKS (Leaderboard) Button in top left corner
    const rankW = 108;
    const rankH = 34;
    leaderboardBtn = {
        x: 20,
        y: 20,
        w: rankW,
        h: rankH
    };
    const rBtnHover = isPointInRect(gameOverMouseX, gameOverMouseY, leaderboardBtn.x, leaderboardBtn.y, leaderboardBtn.w, leaderboardBtn.h);

    ctx.save();
    ctx.fillStyle = rBtnHover ? '#4e3621' : '#2c1e13';
    ctx.fillRect(leaderboardBtn.x, leaderboardBtn.y, leaderboardBtn.w, leaderboardBtn.h);
    ctx.strokeStyle = rBtnHover ? '#66fcf1' : '#f0a500';
    ctx.lineWidth = 2;
    ctx.strokeRect(leaderboardBtn.x, leaderboardBtn.y, leaderboardBtn.w, leaderboardBtn.h);

    drawTrophyIcon(leaderboardBtn.x + 17, leaderboardBtn.y + rankH / 2, 16);
    ctx.fillStyle = '#ffd700';
    ctx.font = `${clampFont(7, 0.9, 9)}px "Press Start 2P"`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('RANKS', leaderboardBtn.x + 31, leaderboardBtn.y + rankH / 2 + 0.5);
    ctx.restore();

    // Draw HATS SHOP Button in top right corner
    const shopW = 100;
    const shopH = 34;
    shopBtn = {
        x: w - shopW - 20,
        y: 20,
        w: shopW,
        h: shopH
    };
    
    ctx.save();
    ctx.fillStyle = '#ffcc00';
    ctx.fillRect(shopBtn.x, shopBtn.y, shopBtn.w, shopBtn.h);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.strokeRect(shopBtn.x, shopBtn.y, shopBtn.w, shopBtn.h);
    
    ctx.fillStyle = '#2c1e13';
    ctx.font = `${clampFont(7, 0.9, 9)}px "Press Start 2P"`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HATS 🎩', shopBtn.x + shopBtn.w / 2, shopBtn.y + shopBtn.h / 2);
    ctx.restore();

    // Layer 5: Props (home screen decorative)
    // Draw some static props near ground

    // Layer 6: Ground tiles
    drawGroundTiles();

    player.recalcSize();
    const homeGroundY = GROUND_Y - player.drawH;
    const breathScale = 1 + Math.sin(t * 2) * 0.02;

    // ── 3 COLLECTIBLE ACORNS with height-hint dashed lines ──
    const nut1X = w * 0.40;
    const nut2X = w * 0.58;
    const nut3X = w * 0.72;
    const nut1Y = homeGroundY;
    const nut2Y = GROUND_Y - player.drawH * 1.8;
    const nut3Y = GROUND_Y - player.drawH * 3.0;
    const acornScale = DYNAMIC_SCALE / 3;
    const acornDrawW = 16 * acornScale * 1.2;
    const acornDrawH = 14 * acornScale * 1.2;

    // Acorn 1 — ground level
    if (!homeAcorn1Collected && assets.acorn.complete) {
        const bob1 = Math.sin(t * 3) * 3;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#f0a500';
        const frame1 = Math.floor(t * 5) % 3;
        ctx.drawImage(assets.acorn, frame1 * 16, 0, 16, 14, nut1X + player.drawW * 0.3, nut1Y + bob1, acornDrawW, acornDrawH);
        ctx.restore();
    }

    // Acorn 2 — mid-air with dashed height hint line
    if (!homeAcorn2Collected && assets.acorn.complete) {
        const bob2 = Math.sin(t * 3 + 1) * 3;
        // Height hint dashed line
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(240,165,0,0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(nut2X + player.drawW * 0.3 + acornDrawW / 2, GROUND_Y);
        ctx.lineTo(nut2X + player.drawW * 0.3 + acornDrawW / 2, nut2Y + bob2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        // Acorn
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#f0a500';
        const frame2 = Math.floor(t * 5 + 1) % 3;
        ctx.drawImage(assets.acorn, frame2 * 16, 0, 16, 14, nut2X + player.drawW * 0.3, nut2Y + bob2, acornDrawW, acornDrawH);
        ctx.restore();
    }

    // Acorn 3 — high in air with dashed height hint line
    if (!homeAcorn3Collected && assets.acorn.complete) {
        const bob3 = Math.sin(t * 3 + 2) * 3;
        // Height hint dashed line
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(240,165,0,0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(nut3X + player.drawW * 0.3 + acornDrawW / 2, GROUND_Y);
        ctx.lineTo(nut3X + player.drawW * 0.3 + acornDrawW / 2, nut3Y + bob3);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        // Acorn
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#f0a500';
        const frame3 = Math.floor(t * 5 + 2) % 3;
        ctx.drawImage(assets.acorn, frame3 * 16, 0, 16, 14, nut3X + player.drawW * 0.3, nut3Y + bob3, acornDrawW, acornDrawH);
        ctx.restore();
    }

    // ── SQUIRREL (only visible when NOT in_tree) ──
    if (homeSquirrelPhase !== 'in_tree') {
        const squirrelDrawY = homeSquirrelOnGround ? homeGroundY : homeSquirrelY;
        ctx.save();
        if (homeSquirrelPhase === 'return_tree') {
            // Flip horizontally for running left
            ctx.translate(homeSquirrelX + player.drawW, 0);
            ctx.scale(-1, 1);
            player.draw(player.animState, 0, squirrelDrawY, breathScale);
        } else {
            player.draw(player.animState, homeSquirrelX, squirrelDrawY, breathScale);
        }
        ctx.restore();
    }

    // Draw jump dust particles
    for (const dp of jumpDustParticles) dp.draw();

    // Draw collect burst particles
    for (const bp of homeCollectBurst) {
        ctx.save();
        ctx.globalAlpha = bp.life / 30;
        ctx.fillStyle = bp.color;
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, bp.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // Layer 4: Title Card
    const isMobileLayout = w < 768;
    const boxW = isMobileLayout ? w * 0.85 : w * 0.55;
    const boxH = isMobileLayout ? h * 0.24 : h * 0.28;
    const boxX = (w - boxW) / 2;
    const boxY = isMobileLayout ? h * 0.14 : h * 0.12;

    ctx.fillStyle = 'rgba(10,10,20,0.75)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = '#f0a500';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    // Spinning sun icon
    const sunCx = w / 2;
    const sunCy = boxY + boxH * 0.18;
    const sunR = Math.min(boxW, boxH) * 0.08;
    ctx.save();
    ctx.translate(sunCx, sunCy);
    ctx.rotate(t * 0.5);
    ctx.fillStyle = '#f0a500';
    ctx.beginPath();
    ctx.arc(0, 0, sunR, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 / 8) * i;
        ctx.strokeStyle = '#f0a500';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * (sunR + 2), Math.sin(angle) * (sunR + 2));
        ctx.lineTo(Math.cos(angle) * (sunR + 8), Math.sin(angle) * (sunR + 8));
        ctx.stroke();
    }
    ctx.restore();

    // "SQUIRREL" text
    const titleSize1 = clampFont(20, 3.5, 42);
    ctx.font = `${titleSize1}px "Press Start 2P"`;
    ctx.fillStyle = '#f0a500';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowBlur = 0;
    ctx.shadowColor = '#000';
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 3;
    ctx.fillText('SQUIRREL', w / 2, boxY + boxH * 0.42);

    // Divider line
    ctx.strokeStyle = '#f0a500';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(boxX + boxW * 0.2, boxY + boxH * 0.55);
    ctx.lineTo(boxX + boxW * 0.8, boxY + boxH * 0.55);
    ctx.stroke();

    // "GAME" text
    ctx.fillText('GAME', w / 2, boxY + boxH * 0.72);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    // Layer 5: Control hints
    const hintBoxW = isMobileLayout ? w * 0.88 : w * 0.45;
    const hintBoxH = isMobileLayout ? h * 0.11 : h * 0.12;
    const hintBoxX = (w - hintBoxW) / 2;
    const hintBoxY = boxY + boxH + h * 0.03;

    ctx.fillStyle = 'rgba(10,10,20,0.6)';
    ctx.fillRect(hintBoxX, hintBoxY, hintBoxW, hintBoxH);
    ctx.strokeStyle = 'rgba(240,165,0,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(hintBoxX, hintBoxY, hintBoxW, hintBoxH);

    const hintSize = isMobileLayout ? Math.min(8, w * 0.024) : clampFont(7, 1, 11);
    ctx.font = `${hintSize}px "Press Start 2P"`;
    ctx.fillStyle = '#f5e6c8';
    ctx.textAlign = 'center';
    ctx.fillText('[ SPACE ]  or  [ TAP ]  →  JUMP / START', w / 2, hintBoxY + hintBoxH * 0.4);
    ctx.fillStyle = '#99ddb8';
    ctx.fillText('Double jump supported!', w / 2, hintBoxY + hintBoxH * 0.75);

    // Layer 5.5: Live Mini-Leaderboard (Desktop floating card / Mobile compact pill)
    miniBoardRect = null;
    if (!shopOpen && !leaderboardOpen) {
        const cardW = Math.min(265, Math.max(220, Math.round(w * 0.21)));
        const cardH = 228;
        const cardX = w - cardW - 20;
        const clearsCenterUI = w >= 1100 && cardX >= hintBoxX + hintBoxW + 12;

        if (clearsCenterUI && GROUND_Y > cardH + 92) {
            const minCardY = boxY + boxH + 14;
            const maxCardY = GROUND_Y - cardH - 16;
            const cardY = Math.max(76, Math.min(maxCardY, Math.max(h * 0.42, minCardY)));
            miniBoardRect = { x: cardX, y: cardY, w: cardW, h: cardH };
            drawMiniLeaderboardCard(cardX, cardY, cardW, cardH, t);
        } else {
            const pillW = Math.min(w * 0.88, 350);
            const pillH = 34;
            const pillX = (w - pillW) / 2;
            const pillY = hintBoxY + hintBoxH + 12;
            if (pillY + pillH < GROUND_Y - 12) {
                miniBoardRect = { x: pillX, y: pillY, w: pillW, h: pillH };
                const st = window.LeaderboardService
                    ? window.LeaderboardService.getMyStatus('all')
                    : { rank: null, score: 0 };
                const lbMode = window.LeaderboardService ? window.LeaderboardService.getMode() : 'local';
                const pHover = isPointInRect(gameOverMouseX, gameOverMouseY, pillX, pillY, pillW, pillH);

                ctx.save();
                ctx.fillStyle = pHover ? '#4e3621' : 'rgba(44, 30, 19, 0.92)';
                ctx.fillRect(pillX, pillY, pillW, pillH);
                ctx.strokeStyle = pHover ? '#66fcf1' : '#f0a500';
                ctx.lineWidth = 2;
                ctx.strokeRect(pillX, pillY, pillW, pillH);

                const dotColor = lbMode === 'live' ? '#55ff77' : '#f0a500';
                ctx.fillStyle = dotColor;
                ctx.beginPath();
                ctx.arc(pillX + 14, pillY + pillH / 2, 4, 0, Math.PI * 2);
                ctx.fill();

                const pillText = st.rank
                    ? `#${st.rank} YOU · ${formatLbScore(st.score)}  [TOP 10]`
                    : 'LIVE LEADERBOARD  [TOP 10]';
                ctx.font = `${clampFont(6, isMobileLayout ? 1.9 : 0.95, 9)}px "Press Start 2P"`;
                ctx.fillStyle = st.rank ? '#66fcf1' : '#ffd700';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(fitTextToWidth(pillText, pillW - 34), pillX + pillW / 2 + 6, pillY + pillH / 2 + 0.5);
                ctx.restore();
            }
        }
    }

    // Layer 6: Score ticker at bottom
    const tickerY = h * 0.90;
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, tickerY, w, h * 0.06);
    const tickerSize = clampFont(7, 1, 11);
    ctx.font = `${tickerSize}px "Press Start 2P"`;
    ctx.fillStyle = '#f0a500';
    ctx.textAlign = 'left';
    const tickerStatus = window.LeaderboardService ? window.LeaderboardService.getMyStatus('all') : null;
    const rankSegment = tickerStatus && tickerStatus.rank ? `  ·  RANK: #${tickerStatus.rank}` : '';
    const tickerText = `BEST: ${highScore.toString().padStart(6, '0')}${rankSegment}     ★     Squirrel Game     ★     `;
    const tickerW = ctx.measureText(tickerText).width;
    const tickerOffset = (t * 60) % (tickerW + w);
    ctx.fillText(tickerText, w - tickerOffset, tickerY + h * 0.035);
    ctx.fillText(tickerText, w - tickerOffset + tickerW, tickerY + h * 0.035);

    // Layer 7: Particles
    for (const p of homeParticles) p.draw();

    // Layer 8: Vignette
    drawVignette();

    if (shopOpen) {
        drawShopModal();
    } else if (leaderboardOpen) {
        drawLeaderboardModal();
    }

    // Fade-to-black transition with "The adventure begins!" text
    if (homeTransitioning) {
        ctx.fillStyle = `rgba(0,0,0,${homeTransitionAlpha})`;
        ctx.fillRect(0, 0, w, h);
        // Show "The adventure begins!" text during transition
        if (homeTransitionAlpha > 0.3) {
            ctx.globalAlpha = Math.min(1, (homeTransitionAlpha - 0.3) / 0.4);
            ctx.font = `${clampFont(14, 2, 22)}px "Press Start 2P"`;
            ctx.fillStyle = '#f0a500';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.shadowBlur = 8;
            ctx.shadowColor = '#f0a500';
            ctx.fillText('The adventure begins!', w / 2, h / 2);
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 1;
        }
    }
}

function drawGameplay() {
    const w = canvas.width, h = canvas.height;

    // 1-3: Background layers
    drawBackground(1);

    // Apply Time of Day overlay tints + background stars/fireflies
    drawTimeOfDayOverlay();

    // 4: Props
    for (const p of propDecorations) p.draw();

    // 5: Acorns
    for (const a of acorns) a.draw();

    // 5.5: Powerups
    for (const p of powerups) p.draw();

    // 6: Ground tiles
    drawGroundTiles();

    // Draw jump dust particles
    for (const dp of jumpDustParticles) dp.draw();


    // 7: Enemies
    for (const e of enemies) e.draw();

    // Ground enemy shadows
    for (const e of enemies) {
        if (e.type === 'bee') continue;  // no shadow for flying enemy
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = '#000';
        ctx.beginPath();
        const shadowW = (e.drawW || e.frameWidth * DYNAMIC_SCALE / 3) * 0.55;
        ctx.ellipse(
            e.x + (e.width / 2),
            GROUND_Y + 3,
            shadowW, 5,
            0, 0, Math.PI * 2
        );
        ctx.fill();
        ctx.closePath();
        ctx.restore();
    }

    // Player shadow
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(
        player.x + player.width / 2,
        GROUND_Y + 3,
        player.width * 0.45, 5,
        0, 0, Math.PI * 2
    );
    ctx.fill();
    ctx.closePath();
    ctx.restore();

    // 7.5: Player Shield Ring
    if (player.hasShield) {
        ctx.save();
        ctx.beginPath();
        const pulse = 1.0 + Math.sin(performance.now() / 150) * 0.1;
        const rx = player.width / 2;
        const ry = player.height / 2;
        const cx = player.x + rx;
        const cy = player.y + ry;
        ctx.arc(cx, cy, Math.max(player.width, player.height) * 0.85 * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = '#7ec850';
        ctx.lineWidth = 3;
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#7ec850';
        ctx.stroke();
        ctx.restore();
    }

    // 8: Player
    player.draw();

    // 9: Score floaters
    for (const f of scoreFloaters) f.draw();

    // Gameplay falling leaves (drawn above ground, below HUD)
    for (const leaf of gameLeaves) leaf.draw();

    // Stage weather overlay
    for (const wp of weatherParticles) wp.draw();

    // Stage tints
    if (currentState === STATES.PLAYING || currentState === STATES.DEATH_ANIMATION || currentState === STATES.GAME_OVER) {
        if (currentStage === 2) {
            ctx.fillStyle = 'rgba(10,15,60,0.35)';
            ctx.fillRect(0, 0, w, h);
        } else if (currentStage === 3) {
            ctx.fillStyle = 'rgba(255,170,0,0.18)';
            ctx.fillRect(0, 0, w, h);
        }
    }

    // Stage banner
    if (stageBannerTimer > 0) {
        ctx.save();
        
        // Fully fluid width and height based on screen size (no strict 768px break)
        const bannerW = Math.min(w * 0.90, 480);
        const bannerH = Math.min(h * 0.12, 70);
        const bannerX = (w - bannerW) / 2;
        const bannerY = h * 0.35;
        
        // Premium glassmorphism retro gradient background
        const grad = ctx.createLinearGradient(bannerX, bannerY, bannerX, bannerY + bannerH);
        grad.addColorStop(0, 'rgba(18, 18, 36, 0.92)');
        grad.addColorStop(1, 'rgba(8, 8, 16, 0.96)');
        ctx.fillStyle = grad;
        
        // Box drop shadow glow
        ctx.shadowBlur = 15;
        ctx.shadowColor = currentStage === 3 ? 'rgba(255, 215, 0, 0.5)' : 'rgba(102, 252, 241, 0.5)';
        
        // Fill main panel
        ctx.fillRect(bannerX, bannerY, bannerW, bannerH);
        
        // Disable shadow for borders and text to keep them sharp
        ctx.shadowBlur = 0;
        
        // Outer neon border
        ctx.strokeStyle = currentStage === 3 ? '#ffd700' : '#66fcf1';
        ctx.lineWidth = 3;
        ctx.strokeRect(bannerX, bannerY, bannerW, bannerH);
        
        // Inner accent border
        ctx.strokeStyle = currentStage === 3 ? 'rgba(255, 170, 0, 0.5)' : 'rgba(102, 252, 241, 0.4)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bannerX + 4, bannerY + 4, bannerW - 8, bannerH - 8);
        
        // Premium retro pixel-art corners
        const clen = 8; // corner line length
        ctx.fillStyle = currentStage === 3 ? '#ffd700' : '#66fcf1';
        // Top-left corner
        ctx.fillRect(bannerX - 2, bannerY - 2, clen, 4);
        ctx.fillRect(bannerX - 2, bannerY - 2, 4, clen);
        // Top-right corner
        ctx.fillRect(bannerX + bannerW - clen + 2, bannerY - 2, clen, 4);
        ctx.fillRect(bannerX + bannerW - 2, bannerY - 2, 4, clen);
        // Bottom-left corner
        ctx.fillRect(bannerX - 2, bannerY + bannerH - 2, clen, 4);
        ctx.fillRect(bannerX - 2, bannerY + bannerH - clen + 2, 4, clen);
        // Bottom-right corner
        ctx.fillRect(bannerX + bannerW - clen + 2, bannerY + bannerH - 2, clen, 4);
        ctx.fillRect(bannerX + bannerW - 2, bannerY + bannerH - clen + 2, 4, clen);
        
        // Dynamically scale font size to guarantee 100% fit with NO boundary overflow
        const charCount = stageBannerText.length || 23;
        const fontSize = Math.min(16, Math.max(9, (bannerW * 0.82) / charCount));
        
        ctx.font = `${fontSize}px "Press Start 2P"`;
        ctx.fillStyle = currentStage === 3 ? '#ffd700' : '#66fcf1';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        // Subtle drop shadow behind text for premium look
        ctx.shadowBlur = 4;
        ctx.shadowColor = '#000000';
        ctx.fillText(stageBannerText, w / 2, bannerY + bannerH / 2);
        
        ctx.restore();
    }

    // Flash
    if (flashTimer > 0) {
        ctx.fillStyle = `rgba(102,252,241,${flashTimer * 0.04})`;
        ctx.fillRect(0, 0, w, h);
    }

    // HUD
    drawHUD();

    // Vignette
    drawVignette();

    // Paused overlay
    if (isPaused) {
        ctx.fillStyle = 'rgba(10, 10, 20, 0.75)';
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = '#f0a500';
        ctx.font = `${clampFont(18, 3.5, 36)}px "Press Start 2P"`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowBlur = 8;
        ctx.shadowColor = '#f0a500';
        ctx.fillText('GAME PAUSED', w / 2, h * 0.45);
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#fff';
        ctx.font = `${clampFont(8, 1.2, 14)}px "Press Start 2P"`;
        ctx.fillText('Tap Play button or press P to resume', w / 2, h * 0.55);
    }
}

function drawGameOver() {
    const w = canvas.width, h = canvas.height;
    const elapsed = (performance.now() - gameOverTime) / 1000;

    // Dim overlay
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, w, h);

    // Keep player death sprite visible (already drawn in drawGameplay)

    // "GAME OVER" text drops from top with bounce
    const dropT = Math.min(1, elapsed / 0.5);
    const titleTargetY = h * 0.19;
    gameOverTitleY = -h * 0.15 + (titleTargetY + h * 0.15) * bounceEase(dropT);

    const goFontSize = clampFont(22, 4, 48);
    ctx.font = `${goFontSize}px "Press Start 2P"`;
    ctx.fillStyle = '#ff007f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowBlur = 20;
    ctx.shadowColor = '#ff007f';
    ctx.fillText('GAME OVER', w / 2, gameOverTitleY);
    ctx.shadowBlur = 0;

    // Score panel (fluid sizing for both mobile portrait and PC)
    if (elapsed > 0.5) {
        const panelW = Math.min(w * 0.88, 440);
        const panelH = Math.min(h * 0.30, 195);
        const panelX = (w - panelW) / 2;
        const panelY = h * 0.30;

        ctx.fillStyle = 'rgba(10,10,20,0.85)';
        ctx.fillRect(panelX, panelY, panelW, panelH);
        ctx.strokeStyle = '#f0a500';
        ctx.lineWidth = 2;
        ctx.strokeRect(panelX, panelY, panelW, panelH);

        const scoreFontSize = clampFont(9, 1.8, 15);
        ctx.font = `${scoreFontSize}px "Press Start 2P"`;
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText(`SCORE: ${formatLbScore(score)}`, w / 2, panelY + panelH * 0.24);

        // High score (flashes amber if beaten)
        if (newHighScore) {
            const flash = Math.floor(elapsed * 4) % 2 === 0;
            ctx.fillStyle = flash ? '#f0a500' : '#ffd700';
        } else {
            ctx.fillStyle = '#ffd700';
        }
        ctx.fillText(`BEST:  ${formatLbScore(highScore)}`, w / 2, panelY + panelH * 0.46);

        // Live Leaderboard Rank inside the Score Panel
        const liveSt = window.LeaderboardService ? window.LeaderboardService.getMyStatus('all') : null;
        const rankVal = (lastRunRankInfo && lastRunRankInfo.rank) || (liveSt && liveSt.rank) || null;
        const totalVal = (lastRunRankInfo && lastRunRankInfo.total) || (liveSt && liveSt.total) || 0;
        const rankFont = clampFont(8, 1.4, 12);
        ctx.font = `${rankFont}px "Press Start 2P"`;
        if (rankVal) {
            ctx.fillStyle = rankVal <= 3 ? '#ffd700' : '#66fcf1';
            ctx.fillText(`RANK: #${rankVal}${totalVal > 0 ? ` OF ${totalVal}` : ''}`, w / 2, panelY + panelH * 0.67);
        } else if (score <= 0) {
            ctx.fillStyle = '#aaa';
            ctx.fillText('RANK: UNRANKED', w / 2, panelY + panelH * 0.67);
        } else {
            ctx.fillStyle = '#66fcf1';
            ctx.fillText('RANK: SYNCING...', w / 2, panelY + panelH * 0.67);
        }

        if (newHighScore) {
            ctx.font = `${clampFont(6, 0.9, 9.5)}px "Press Start 2P"`;
            ctx.fillStyle = '#66fcf1';
            ctx.fillText('★ NEW HIGH SCORE! ★', w / 2, panelY + panelH * 0.85);
        } else if (lastRunRankInfo && lastRunRankInfo.isTop5) {
            ctx.font = `${clampFont(6, 0.9, 9.5)}px "Press Start 2P"`;
            ctx.fillStyle = '#ffd700';
            ctx.fillText('★ TOP 5 LEADERBOARD! ★', w / 2, panelY + panelH * 0.85);
        }

        // Buttons row (RESTART / HOME)
        const btnGap = 14;
        const btnW = (panelW - btnGap) / 2;
        const btnH = Math.min(h * 0.068, 44);
        const btnY = panelY + panelH + 14;
        const restartBtnX = panelX;
        const homeBtnX = panelX + btnW + btnGap;

        // Store button positions for click detection
        gameOverRestartBtn = { x: restartBtnX, y: btnY, w: btnW, h: btnH };
        gameOverHomeBtn = { x: homeBtnX, y: btnY, w: btnW, h: btnH };

        // Restart button
        const rHover = isPointInRect(gameOverMouseX, gameOverMouseY, restartBtnX, btnY, btnW, btnH);
        ctx.fillStyle = rHover ? '#66fcf1' : 'rgba(10,10,20,0.85)';
        ctx.fillRect(restartBtnX, btnY, btnW, btnH);
        ctx.strokeStyle = '#66fcf1';
        ctx.lineWidth = 2;
        ctx.strokeRect(restartBtnX, btnY, btnW, btnH);
        ctx.font = `${clampFont(8, 1.3, 12)}px "Press Start 2P"`;
        ctx.fillStyle = rHover ? '#0b0c10' : '#66fcf1';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('RESTART', restartBtnX + btnW / 2, btnY + btnH / 2);

        // Home button
        const hHover = isPointInRect(gameOverMouseX, gameOverMouseY, homeBtnX, btnY, btnW, btnH);
        ctx.fillStyle = hHover ? '#ff007f' : 'rgba(10,10,20,0.85)';
        ctx.fillRect(homeBtnX, btnY, btnW, btnH);
        ctx.strokeStyle = '#ff007f';
        ctx.lineWidth = 2;
        ctx.strokeRect(homeBtnX, btnY, btnW, btnH);
        ctx.fillStyle = hHover ? '#fff' : '#ff007f';
        ctx.fillText('HOME', homeBtnX + btnW / 2, btnY + btnH / 2);

        // View Leaderboard button
        const rankBtnH = Math.min(h * 0.06, 38);
        const rankBtnY = btnY + btnH + 10;
        gameOverRankBtn = { x: panelX, y: rankBtnY, w: panelW, h: rankBtnH };
        const rkHover = isPointInRect(gameOverMouseX, gameOverMouseY, panelX, rankBtnY, panelW, rankBtnH);
        ctx.fillStyle = rkHover ? '#f0a500' : 'rgba(44, 30, 19, 0.92)';
        ctx.fillRect(panelX, rankBtnY, panelW, rankBtnH);
        ctx.strokeStyle = '#f0a500';
        ctx.lineWidth = 2;
        ctx.strokeRect(panelX, rankBtnY, panelW, rankBtnH);
        const viewLbLabel = 'VIEW LEADERBOARD';
        ctx.font = `${clampFont(7, 1.2, 11)}px "Press Start 2P"`;
        const viewLbW = ctx.measureText(viewLbLabel).width;
        drawTrophyIcon(w / 2 - viewLbW / 2 - 12, rankBtnY + rankBtnH / 2, 15);
        ctx.fillStyle = rkHover ? '#1a120b' : '#ffd700';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(viewLbLabel, w / 2 + 10, rankBtnY + rankBtnH / 2 + 0.5);

        // Blink text
        const blinkY = rankBtnY + rankBtnH + Math.min(26, h * 0.036);
        const blinkOn = Math.floor(elapsed / 0.4) % 2 === 0;
        if (blinkOn && blinkY + 12 < h) {
            ctx.font = `${clampFont(6.5, 1, 10)}px "Press Start 2P"`;
            ctx.fillStyle = '#66fcf1';
            ctx.shadowBlur = 4;
            ctx.shadowColor = '#66fcf1';
            ctx.fillText('Press SPACE to Restart', w / 2, blinkY);
            ctx.shadowBlur = 0;
        }

        // Improvement tip panel
        const tipBoxW = Math.min(w * 0.90, 520);
        const tipBoxH = Math.min(h * 0.068, 44);
        const tipBoxX = (w - tipBoxW) / 2;
        const tipBoxY = blinkY + Math.min(20, h * 0.03);
        if (elapsed > 1.2 && tipBoxY + tipBoxH < h - 8) {
            const tipAlpha = Math.min(1, (elapsed - 1.2) / 0.5);
            ctx.save();
            ctx.globalAlpha = tipAlpha;
            ctx.fillStyle = 'rgba(240, 165, 0, 0.08)';
            ctx.fillRect(tipBoxX, tipBoxY, tipBoxW, tipBoxH);
            ctx.strokeStyle = 'rgba(240, 165, 0, 0.35)';
            ctx.lineWidth = 1;
            ctx.strokeRect(tipBoxX, tipBoxY, tipBoxW, tipBoxH);

            ctx.font = `${clampFont(6, 0.85, 9.5)}px "Press Start 2P"`;
            ctx.fillStyle = '#f0a500';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.shadowBlur = 0;
            ctx.fillText(fitTextToWidth(IMPROVEMENT_TIPS[currentTipIndex], tipBoxW - 18), w / 2, tipBoxY + tipBoxH / 2);
            ctx.restore();
        }
    }
}


// ═══════════════════════════════════════════════════
// BUTTON HIT TEST
// ═══════════════════════════════════════════════════
let gameOverRestartBtn = null;
let gameOverHomeBtn = null;
let gameOverRankBtn = null;

function isPointInRect(px, py, rx, ry, rw, rh) {
    return px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
}

// ═══════════════════════════════════════════════════
// GAME LOOP
// ═══════════════════════════════════════════════════
function gameLoop(now) {
    // Ensure all assets are loaded and display the loading screen for a minimum of 3.0 seconds (3000ms)
    if (!isGameReady) {
        if (assetsLoaded === totalAssets && now >= 3000) {
            isGameReady = true;
        }
    }

    if (!isGameReady) {
        ctx.fillStyle = '#100a05';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        ctx.font = `${clampFont(10, 2, 16)}px "Press Start 2P"`;
        ctx.fillStyle = '#f0a500';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('LOADING ADVENTURE...', canvas.width / 2, canvas.height / 2);
        
        requestAnimationFrame(gameLoop);
        return;
    }

    if (introStartTime === 0) {
        initIntro();
    }

    update(now);
    draw();
    requestAnimationFrame(gameLoop);
}

function togglePause() {
    isPaused = !isPaused;
    const music = getMusicAudio();
    if (music) {
        if (isPaused) {
            music.volume = 0.08;
        } else {
            music.volume = 0.35;
        }
    }
    playCollectSound();
}

// ═══════════════════════════════════════════════════
// STATE TRANSITIONS
// ═══════════════════════════════════════════════════
function goToHome(openLeaderboard) {
    currentState = STATES.HOME;
    homeTime = 0;
    homeFadeIn = 0;
    homeTransitioning = false;
    homeTransitionAlpha = 0;
    shopOpen = false;
    leaderboardOpen = Boolean(openLeaderboard);
    gameOverRestartBtn = null;
    gameOverHomeBtn = null;
    gameOverRankBtn = null;
    homeParticles = [];
    // Pre-populate with 30 leaves so screen isn't empty at home screen start
    for (let i = 0; i < 30; i++) {
        const p = new LeafParticle();
        p.y = Math.random() * GROUND_Y;   // scattered at random heights already
        homeParticles.push(p);
    }
    frameCount = 0;
    bgX1 = 0; bgX2 = 0; bgX3 = 0; groundScrollX = 0;

    // Initialize home squirrel tree animation (8-phase)
    player.recalcSize();
    homeTreeX = canvas.width * 0.06;
    homeSquirrelPhase = 'in_tree';
    homeSquirrelTimer = 0;
    homeSquirrelX = homeTreeX + player.drawW * 0.3;
    homeSquirrelY = GROUND_Y - player.drawH;
    homeSquirrelVelY = 0;
    homeSquirrelOnGround = true;
    homeSquirrelJumpsLeft = 2;
    homeAcorn1Collected = false;
    homeAcorn2Collected = false;
    homeAcorn3Collected = false;
    homeCollectBurst = [];
    jumpDustParticles = [];

    player.animState = 'idle';
    player.animFrame = 0;
    player.animTimer = 0;
    player.y = GROUND_Y - player.drawH;

    // Play music on home screen at softer volume
    const music = getMusicAudio();
    if (music) {
        music.volume = 0.20;   // softer on home screen
        music.play().catch(() => {});
    }
}

function handleHomeStart() {
    initAudio();
    if (!homeTransitioning) {
        homeTransitioning = true;
        homeTransitionAlpha = 0;
        // Ramp up music volume as game starts
        const music = getMusicAudio();
        if (music) music.volume = 0.35;
    }
}

// ═══════════════════════════════════════════════════
// INPUT
// ═══════════════════════════════════════════════════
function handleActionInput(e) {
    initAudio();

    if (currentState === STATES.INTRO) {
        // Allow skipping only after the "Press SPACE or TAP to begin" prompt is visible (elapsed >= 17.0)
        const elapsed = performance.now() / 1000 - introStartTime;
        if (elapsed >= 17.0) {
            introSkipped = true;
            goToHome();
        }
    } else if (currentState === STATES.HOME) {
        handleHomeStart();
    } else if (currentState === STATES.PLAYING) {
        player.jump();
    } else if (currentState === STATES.GAME_OVER) {
        // SPACE restarts
        currentState = STATES.PLAYING;
        resetGame();
    }
}

function handleShopClicks(mx, my) {
    if (isPointInRect(mx, my, shopCloseBtn.x, shopCloseBtn.y, shopCloseBtn.w, shopCloseBtn.h)) {
        shopOpen = false;
        playCollectSound();
        return true;
    }
    
    for (const item of HATS_LIST) {
        if (item.btnX && isPointInRect(mx, my, item.btnX, item.btnY, item.btnW, item.btnH)) {
            if (item.id === 'heart_upgrade') {
                if (maxLives < 5) {
                    if (walletAcorns >= item.cost) {
                        walletAcorns -= item.cost;
                        localStorage.setItem('squirrelgame_wallet', walletAcorns.toString());
                        
                        maxLives++;
                        localStorage.setItem('squirrelgame_maxlives', maxLives.toString());
                        lives = maxLives;
                        
                        playCollectSound();
                    } else {
                        if (audioCtx) {
                            const osc = audioCtx.createOscillator();
                            const gain = audioCtx.createGain();
                            osc.connect(gain);
                            gain.connect(audioCtx.destination);
                            osc.frequency.setValueAtTime(120, audioCtx.currentTime);
                            gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
                            gain.gain.linearRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
                            osc.start();
                            osc.stop(audioCtx.currentTime + 0.15);
                        }
                    }
                }
                return true;
            }

            const isUnlocked = unlockedHats.includes(item.id);
            if (isUnlocked) {
                selectedHat = item.id;
                localStorage.setItem('squirrelgame_selected_hat', selectedHat);
                playJumpSound(false);
            } else {
                if (walletAcorns >= item.cost) {
                    walletAcorns -= item.cost;
                    localStorage.setItem('squirrelgame_wallet', walletAcorns.toString());
                    
                    unlockedHats.push(item.id);
                    localStorage.setItem('squirrelgame_unlocked_hats', JSON.stringify(unlockedHats));
                    
                    selectedHat = item.id;
                    localStorage.setItem('squirrelgame_selected_hat', selectedHat);
                    playCollectSound();
                } else {
                    if (audioCtx) {
                        const osc = audioCtx.createOscillator();
                        const gain = audioCtx.createGain();
                        osc.connect(gain);
                        gain.connect(audioCtx.destination);
                        osc.frequency.setValueAtTime(120, audioCtx.currentTime);
                        gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
                        gain.gain.linearRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
                        osc.start();
                        osc.stop(audioCtx.currentTime + 0.15);
                    }
                }
            }
            return true;
        }
    }
    return true;
}

// ─── Player Name HTML Modal Helpers ──────────────────────────────────────────
function openNameModal() {
    const modal = document.getElementById('nameModal');
    const input = document.getElementById('playerNameInput');
    const errEl = document.getElementById('nameModalError');
    if (!modal || !input) return;
    nameModalOpen = true;
    input.value = window.LeaderboardService ? window.LeaderboardService.getPlayerName() : '';
    if (errEl) {
        errEl.textContent = '';
        errEl.classList.add('hidden');
    }
    modal.classList.remove('hidden');
    setTimeout(() => {
        input.focus();
        input.select();
    }, 30);
}

function closeNameModal() {
    const modal = document.getElementById('nameModal');
    const input = document.getElementById('playerNameInput');
    if (input) input.blur();
    if (modal) modal.classList.add('hidden');
    nameModalOpen = false;
}

function initNameModalListeners() {
    const saveBtn = document.getElementById('saveNameBtn');
    const cancelBtn = document.getElementById('cancelNameBtn');
    const input = document.getElementById('playerNameInput');
    const errEl = document.getElementById('nameModalError');
    if (!saveBtn || !cancelBtn || !input) return;

    const commitName = () => {
        const clean = window.LeaderboardService
            ? window.LeaderboardService.sanitizeName(input.value)
            : input.value.trim().toUpperCase().slice(0, 12);
        if (!clean) {
            if (errEl) {
                errEl.textContent = 'Use 1-12 letters or numbers';
                errEl.classList.remove('hidden');
            }
            return;
        }
        if (window.LeaderboardService) {
            window.LeaderboardService.updateName(clean);
        }
        playCollectSound();
        closeNameModal();
    };

    saveBtn.addEventListener('click', commitName);
    cancelBtn.addEventListener('click', () => {
        closeNameModal();
    });
    input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.code === 'Enter') {
            e.preventDefault();
            commitName();
        } else if (e.code === 'Escape') {
            e.preventDefault();
            closeNameModal();
        }
    });
}

function handleLeaderboardClicks(mx, my) {
    if (isPointInRect(mx, my, leaderboardCloseBtn.x, leaderboardCloseBtn.y, leaderboardCloseBtn.w, leaderboardCloseBtn.h)) {
        leaderboardOpen = false;
        playCollectSound();
        return true;
    }
    if (isPointInRect(mx, my, leaderboardTabAllBtn.x, leaderboardTabAllBtn.y, leaderboardTabAllBtn.w, leaderboardTabAllBtn.h)) {
        leaderboardTab = 'all';
        playJumpSound(false);
        return true;
    }
    if (isPointInRect(mx, my, leaderboardTabTodayBtn.x, leaderboardTabTodayBtn.y, leaderboardTabTodayBtn.w, leaderboardTabTodayBtn.h)) {
        leaderboardTab = 'today';
        playJumpSound(false);
        return true;
    }
    if (isPointInRect(mx, my, leaderboardEditNameBtn.x, leaderboardEditNameBtn.y, leaderboardEditNameBtn.w, leaderboardEditNameBtn.h)) {
        openNameModal();
        return true;
    }
    return true;
}

// Keyboard
window.addEventListener('keydown', (e) => {
    if (nameModalOpen) return;
    if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        if (currentState === STATES.HOME && (shopOpen || leaderboardOpen)) return;
        handleActionInput(e);
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (currentState === STATES.PLAYING) {
            e.preventDefault();
            togglePause();
        } else if (currentState === STATES.HOME && leaderboardOpen && e.code === 'Escape') {
            e.preventDefault();
            leaderboardOpen = false;
        } else if (currentState === STATES.HOME && shopOpen && e.code === 'Escape') {
            e.preventDefault();
            shopOpen = false;
        }
    }
});

// Mouse tracking for hover on game over buttons
canvas.addEventListener('mousemove', (e) => {
    gameOverMouseX = e.clientX;
    gameOverMouseY = e.clientY;
});

// Canvas click
canvas.addEventListener('mousedown', (e) => {
    if (nameModalOpen) return;
    e.preventDefault();
    const mx = e.clientX;
    const my = e.clientY;

    if (currentState === STATES.GAME_OVER) {
        if (gameOverRestartBtn && isPointInRect(mx, my, gameOverRestartBtn.x, gameOverRestartBtn.y, gameOverRestartBtn.w, gameOverRestartBtn.h)) {
            currentState = STATES.PLAYING;
            resetGame();
            return;
        }
        if (gameOverHomeBtn && isPointInRect(mx, my, gameOverHomeBtn.x, gameOverHomeBtn.y, gameOverHomeBtn.w, gameOverHomeBtn.h)) {
            goToHome();
            return;
        }
        if (gameOverRankBtn && isPointInRect(mx, my, gameOverRankBtn.x, gameOverRankBtn.y, gameOverRankBtn.w, gameOverRankBtn.h)) {
            goToHome(true);
            playCollectSound();
            return;
        }
        handleActionInput(e);
    } else if (currentState === STATES.HOME) {
        if (leaderboardOpen) {
            handleLeaderboardClicks(mx, my);
        } else if (shopOpen) {
            handleShopClicks(mx, my);
        } else if (leaderboardBtn && isPointInRect(mx, my, leaderboardBtn.x, leaderboardBtn.y, leaderboardBtn.w, leaderboardBtn.h)) {
            leaderboardOpen = true;
            playCollectSound();
        } else if (miniBoardRect && isPointInRect(mx, my, miniBoardRect.x, miniBoardRect.y, miniBoardRect.w, miniBoardRect.h)) {
            leaderboardOpen = true;
            playCollectSound();
        } else if (shopBtn && isPointInRect(mx, my, shopBtn.x, shopBtn.y, shopBtn.w, shopBtn.h)) {
            shopOpen = true;
            playCollectSound();
        } else {
            handleActionInput(e);
        }
    } else if (currentState === STATES.PLAYING) {
        if (pauseBtn && isPointInRect(mx, my, pauseBtn.x, pauseBtn.y, pauseBtn.w, pauseBtn.h)) {
            togglePause();
            return;
        }
        if (isPaused) {
            togglePause();
            return;
        }
        handleActionInput(e);
    } else {
        handleActionInput(e);
    }
});

canvas.addEventListener('touchstart', (e) => {
    if (nameModalOpen) return;
    e.preventDefault();
    const touch = e.touches[0];
    const mx = touch.clientX;
    const my = touch.clientY;
    gameOverMouseX = mx;
    gameOverMouseY = my;

    if (currentState === STATES.GAME_OVER) {
        if (gameOverRestartBtn && isPointInRect(mx, my, gameOverRestartBtn.x, gameOverRestartBtn.y, gameOverRestartBtn.w, gameOverRestartBtn.h)) {
            currentState = STATES.PLAYING;
            resetGame();
            return;
        }
        if (gameOverHomeBtn && isPointInRect(mx, my, gameOverHomeBtn.x, gameOverHomeBtn.y, gameOverHomeBtn.w, gameOverHomeBtn.h)) {
            goToHome();
            return;
        }
        if (gameOverRankBtn && isPointInRect(mx, my, gameOverRankBtn.x, gameOverRankBtn.y, gameOverRankBtn.w, gameOverRankBtn.h)) {
            goToHome(true);
            playCollectSound();
            return;
        }
        handleActionInput(e);
    } else if (currentState === STATES.HOME) {
        if (leaderboardOpen) {
            handleLeaderboardClicks(mx, my);
        } else if (shopOpen) {
            handleShopClicks(mx, my);
        } else if (leaderboardBtn && isPointInRect(mx, my, leaderboardBtn.x, leaderboardBtn.y, leaderboardBtn.w, leaderboardBtn.h)) {
            leaderboardOpen = true;
            playCollectSound();
        } else if (miniBoardRect && isPointInRect(mx, my, miniBoardRect.x, miniBoardRect.y, miniBoardRect.w, miniBoardRect.h)) {
            leaderboardOpen = true;
            playCollectSound();
        } else if (shopBtn && isPointInRect(mx, my, shopBtn.x, shopBtn.y, shopBtn.w, shopBtn.h)) {
            shopOpen = true;
            playCollectSound();
        } else {
            handleActionInput(e);
        }
    } else if (currentState === STATES.PLAYING) {
        if (pauseBtn && isPointInRect(mx, my, pauseBtn.x, pauseBtn.y, pauseBtn.w, pauseBtn.h)) {
            togglePause();
            return;
        }
        if (isPaused) {
            togglePause();
            return;
        }
        handleActionInput(e);
    } else {
        handleActionInput(e);
    }
}, { passive: false });

// ═══════════════════════════════════════════════════
// BOOT
// ═══════════════════════════════════════════════════
initNameModalListeners();
if (window.LeaderboardService) {
    window.LeaderboardService.init(() => {
        // Canvas redraws via requestAnimationFrame, so pushed updates appear on the next frame.
    });
}
requestAnimationFrame(gameLoop);