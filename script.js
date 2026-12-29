(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const gameShell = document.querySelector(".game-shell");

  // UI Elements
  const levelDisplay = document.getElementById("level-display");
  const coresDisplay = document.getElementById("cores-display");
  const phaseIndicator = document.getElementById("phase-indicator");
  const phaseLabel = document.getElementById("phase-label");
  const timerDisplay = document.getElementById("timer-display");
  const deathsDisplay = document.getElementById("deaths-display");

  const startOverlay = document.getElementById("start-overlay");
  const levelsOverlay = document.getElementById("levels-overlay");
  const howtoOverlay = document.getElementById("howto-overlay");
  const settingsOverlay = document.getElementById("settings-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const levelOverlay = document.getElementById("level-overlay");
  const victoryOverlay = document.getElementById("victory-overlay");
  const levelStats = document.getElementById("level-stats");
  const finalStats = document.getElementById("final-stats");
  const levelsList = document.getElementById("levels-list");
  const scoreboardTotal = document.getElementById("scoreboard-total");

  const startBtn = document.getElementById("start-btn");
  const levelsBtn = document.getElementById("levels-btn");
  const howtoBtn = document.getElementById("howto-btn");
  const settingsBtn = document.getElementById("settings-btn");
  const levelsBackBtn = document.getElementById("levels-back-btn");
  const howtoBackBtn = document.getElementById("howto-back-btn");
  const settingsBackBtn = document.getElementById("settings-back-btn");
  const settingsSoundBtn = document.getElementById("settings-sound-btn");
  const settingsTimeBtn = document.getElementById("settings-time-btn");
  const settingsTouchBtn = document.getElementById("settings-touch-btn");
  const unlockAllBtn = document.getElementById("unlock-all-btn");
  const resetScoresBtn = document.getElementById("reset-scores-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const pauseRestartBtn = document.getElementById("pause-restart-btn");
  const retryBtn = document.getElementById("retry-btn");
  const nextLevelBtn = document.getElementById("next-level-btn");
  const playAgainBtn = document.getElementById("play-again-btn");
  const muteBtn = document.getElementById("mute-btn");
  const restartBtn = document.getElementById("restart-btn");
  const pauseBtn = document.getElementById("pause-btn");

  const touchLeft = document.getElementById("touch-left");
  const touchRight = document.getElementById("touch-right");
  const touchJump = document.getElementById("touch-jump");
  const touchSwap = document.getElementById("touch-swap");

  // Constants
  const WIDTH = canvas.width;   // 960
  const HEIGHT = canvas.height; // 540
  const GRAVITY = 1550;
  const MAX_FALL_SPEED = 780;
  const MOVE_ACCEL = 2600;
  const MOVE_DECEL = 2800;
  const MAX_RUN_SPEED = 290;
  const JUMP_VELOCITY = -560;
  const WALL_SLIDE_SPEED = 140;
  const WALL_JUMP_VX = 340;
  const WALL_JUMP_VY = -540;
  const COYOTE_TIME = 0.11;
  const JUMP_BUFFER_TIME = 0.12;

  // Web Audio Synthesizer
  const Sound = {
    ctx: null,
    muted: false,
    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume();
      }
    },
    play(freq, type, duration, volume = 0.12, slideTo = null) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, this.ctx.currentTime + duration);
      }

      gain.gain.setValueAtTime(volume, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    },
    jump() { this.play(280, "square", 0.12, 0.08, 520); },
    wallJump() { this.play(340, "triangle", 0.14, 0.11, 640); },
    swap(isA) { this.play(isA ? 440 : 330, "sine", 0.14, 0.12, isA ? 660 : 220); },
    collect() { this.play(660, "sine", 0.18, 0.12, 990); },
    death() { this.play(200, "sawtooth", 0.28, 0.14, 55); },
    win() {
      this.play(523.25, "triangle", 0.15, 0.12, 659.25);
      setTimeout(() => this.play(783.99, "triangle", 0.25, 0.12, 1046.5), 110);
    }
  };

  // Reusable Level Object Builders
  // layer: "front" (Phase A / Cyan), "back" (Phase B / Orange), "shared" (always active)
  function createFloor(x, y, w, h = 24, layer = "shared") {
    return { kind: "floor", x, y, w, h, layer };
  }

  function createWall(x, y, w = 24, h = 140, layer = "shared") {
    return { kind: "wall", x, y, w, h, layer };
  }

  function createSpike(x, y, w, h = 16, layer = "shared") {
    return { kind: "spike", x, y, w, h, layer };
  }

  function createMovingPlatform(x, y, w, h, endX, endY, speed = 80, layer = "shared") {
    return {
      kind: "moving",
      x,
      y,
      w,
      h,
      startX: x,
      startY: y,
      endX,
      endY,
      speed,
      progress: 0,
      dir: 1,
      dx: 0,
      dy: 0,
      layer
    };
  }

  function createCrusher(x, y, w, h, endY, speed = 150, layer = "shared") {
    return {
      kind: "crusher",
      x,
      y,
      w,
      h,
      startX: x,
      startY: y,
      endX: x,
      endY,
      speed,
      progress: 0,
      dir: 1,
      dx: 0,
      dy: 0,
      layer
    };
  }

  // Level Definitions
  // types: 'solid' (always solid), 'A' (solid in Phase A), 'B' (solid in Phase B), 'spike'
  const LEVELS = [
    {
      name: "First Shift",
      hint: "Press SPACE / SWAP to switch between Cyan (Front) & Orange (Back) paths",
      spawn: { x: 50, y: 340 },
      goal: { x: 730, y: 155, r: 22 },
      platforms: [
        createFloor(0, 390, 220, 60, "shared"),
        createFloor(240, 340, 130, 22, "front"),
        createWall(350, 240, 22, 100, "back"),
        createFloor(400, 275, 130, 22, "back"),
        createFloor(550, 210, 120, 22, "front"),
        createFloor(680, 195, 120, 30, "shared")
      ],
      cores: [
        { x: 305, y: 305 },
        { x: 465, y: 240 },
        { x: 610, y: 175 }
      ],
      spikes: [
        createSpike(220, 434, 580, 16, "shared")
      ]
    },
    {
      name: "Timed Shifts",
      spawn: { x: 45, y: 340 },
      goal: { x: 740, y: 155, r: 22 },
      platforms: [
        createFloor(0, 390, 150, 60, "shared"),
        createMovingPlatform(170, 355, 110, 20, 270, 355, 85, "front"),
        createCrusher(285, 140, 28, 70, 310, 140, "shared"),
        createFloor(380, 310, 110, 22, "back"),
        createMovingPlatform(510, 270, 100, 20, 510, 175, 75, "front"),
        createWall(630, 155, 22, 130, "back"),
        createFloor(675, 195, 125, 30, "shared")
      ],
      cores: [
        { x: 245, y: 315 },
        { x: 435, y: 270 },
        { x: 560, y: 145 }
      ],
      spikes: [
        createSpike(150, 434, 650, 16, "shared")
      ]
    },
    {
      name: "Dual Paths",
      spawn: { x: 45, y: 340 },
      goal: { x: 740, y: 200, r: 22 },
      platforms: [
        createFloor(0, 390, 140, 60, "shared"),
        // Front path (Cyan) - upper route with a gap & wall
        createFloor(165, 315, 130, 22, "front"),
        createWall(295, 210, 22, 105, "back"),
        createFloor(335, 255, 135, 22, "front"),
        // Back path (Orange) - lower route with a gap & wall
        createFloor(175, 385, 140, 22, "back"),
        createWall(390, 290, 22, 110, "front"),
        createFloor(465, 345, 140, 22, "back"),
        // Final convergence
        createFloor(550, 240, 110, 22, "front"),
        createFloor(680, 240, 120, 30, "shared")
      ],
      cores: [
        { x: 230, y: 275 },
        { x: 400, y: 215 },
        { x: 535, y: 305 }
      ],
      spikes: [
        createSpike(140, 434, 660, 16, "shared")
      ]
    },
    {
      name: "Crusher Gauntlet",
      spawn: { x: 45, y: 340 },
      goal: { x: 740, y: 155, r: 22 },
      platforms: [
        createFloor(0, 390, 140, 60, "shared"),
        createFloor(165, 360, 150, 22, "front"),
        createCrusher(225, 150, 30, 65, 295, 165, "shared"),
        createFloor(345, 310, 150, 22, "back"),
        createCrusher(405, 110, 30, 65, 245, 185, "shared"),
        createFloor(525, 250, 130, 22, "front"),
        createCrusher(575, 70, 28, 60, 190, 175, "shared"),
        createFloor(680, 195, 120, 30, "shared")
      ],
      cores: [
        { x: 240, y: 325 },
        { x: 420, y: 275 },
        { x: 590, y: 215 }
      ],
      spikes: [
        createSpike(140, 434, 660, 16, "shared")
      ]
    },
    {
      name: "Final Convergence",
      spawn: { x: 40, y: 200 },
      goal: { x: 745, y: 150, r: 22 },
      platforms: [
        createFloor(0, 250, 110, 24, "shared"),
        createMovingPlatform(130, 290, 95, 20, 215, 290, 90, "front"),
        createWall(270, 170, 22, 130, "back"),
        createFloor(310, 345, 115, 22, "back"),
        createCrusher(355, 135, 28, 60, 285, 180, "shared"),
        createMovingPlatform(455, 310, 95, 20, 455, 200, 85, "front"),
        createWall(575, 120, 22, 140, "front"),
        createFloor(575, 260, 90, 22, "back"),
        createFloor(685, 190, 115, 26, "shared")
      ],
      cores: [
        { x: 205, y: 245 },
        { x: 368, y: 310 },
        { x: 502, y: 165 }
      ],
      spikes: [
        createSpike(0, 434, 800, 16, "shared")
      ]
    }
  ];

  // Game State
  let gameState = "start"; // 'start', 'playing', 'paused', 'level_complete', 'victory'
  let currentLevelIdx = 0;
  let activePhase = "A"; // 'A' or 'B'
  let deaths = 0;
  let totalTime = 0;
  let levelTime = 0;
  let levelTimeRemaining = 40;
  let screenShake = 0;
  let particles = [];
  let levelCores = [];
  const BEST_SCORES_KEY = "wallSwapBestScores";
  const UNLOCKED_KEY = "wallSwapUnlockedLevel";
  const SETTINGS_KEY = "wallSwapSettings";
  let bestScores = {};
  let unlockedLevel = 0;
  let settings = { sound: true, extraTime: false, touch: true };
  try {
    bestScores = JSON.parse(localStorage.getItem(BEST_SCORES_KEY) || "{}");
    unlockedLevel = parseInt(localStorage.getItem(UNLOCKED_KEY) || "0", 10) || 0;
    const savedSettings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    settings = { ...settings, ...savedSettings };
  } catch {
    bestScores = {};
    unlockedLevel = 0;
  }
  Sound.muted = !settings.sound;

  const keys = {
    left: false,
    right: false,
    jumpHeld: false
  };

  const player = {
    x: 0,
    y: 0,
    w: 24,
    h: 34,
    vx: 0,
    vy: 0,
    moveSpeed: MAX_RUN_SPEED,
    jumpForce: JUMP_VELOCITY,
    currentPath: "front", // "front" (Phase A / Cyan) or "back" (Phase B / Orange)
    onGround: false,
    wallDir: 0, // -1 left wall, 1 right wall, 0 none
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    facing: 1
  };

  // Helpers
  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function isLayerActive(layer) {
    if (layer === "shared" || layer === "solid") return true;
    if (layer === "front" || layer === "A") return activePhase === "A";
    if (layer === "back" || layer === "B") return activePhase === "B";
    return false;
  }

  function isPlatformSolid(p) {
    return isLayerActive(p.layer || p.type || "shared");
  }

  function spawnParticles(x, y, color, count = 14, speed = 220) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: 2 + Math.random() * 3.5,
        color
      });
    }
  }

  function loadLevel(idx) {
    currentLevelIdx = idx;
    const lvl = LEVELS[idx];
    player.x = lvl.spawn.x;
    player.y = lvl.spawn.y;
    player.vx = 0;
    player.vy = 0;
    player.onGround = false;
    player.wallDir = 0;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    activePhase = "A";
    player.currentPath = "front";
    levelTime = 0;
    levelTimeRemaining = (lvl.timeLimit || 45) + (settings.extraTime ? 15 : 0);
    particles = [];
    levelCores = lvl.cores.map((c) => ({ x: c.x, y: c.y, collected: false }));
    updateHUD();
  }

  function updateHUD() {
    levelDisplay.textContent = `LEVEL ${currentLevelIdx + 1} / ${LEVELS.length}`;
    const collected = levelCores.filter((c) => c.collected).length;
    coresDisplay.textContent = `CORES: ${collected} / ${levelCores.length}`;
    deathsDisplay.textContent = `DEATHS: ${deaths}`;
    timerDisplay.textContent = `TIME: ${Math.max(0, levelTimeRemaining).toFixed(1)}s`;

    if (activePhase === "A") {
      phaseIndicator.className = "phase-indicator phase-a";
      phaseLabel.textContent = "PHASE A (CYAN)";
    } else {
      phaseIndicator.className = "phase-indicator phase-b";
      phaseLabel.textContent = "PHASE B (ORANGE)";
    }
  }

  function swapPhase() {
    if (gameState !== "playing") return;
    const nextPhase = activePhase === "A" ? "B" : "A";
    const targetLayer = nextPhase === "A" ? "front" : "back";
    const lvl = LEVELS[currentLevelIdx];

    // Prevent swapping if the target path has a blocking object overlapping the player
    const blocked = lvl.platforms.some((p) => {
      const layer = p.layer || p.type || "shared";
      const matchesTarget =
        (targetLayer === "front" && (layer === "front" || layer === "A")) ||
        (targetLayer === "back" && (layer === "back" || layer === "B"));
      return matchesTarget && rectsOverlap(player, p);
    });

    if (blocked) {
      screenShake = 0.06;
      Sound.play(150, "sawtooth", 0.08, 0.08, 120);
      return;
    }

    activePhase = nextPhase;
    player.currentPath = targetLayer;
    const color = activePhase === "A" ? "#00f0ff" : "#ff8c00";
    spawnParticles(player.x + player.w / 2, player.y + player.h / 2, color, 16, 200);
    screenShake = 0.08;
    Sound.swap(activePhase === "A");
    updateHUD();
  }

  function killPlayer() {
    deaths++;
    screenShake = 0.22;
    spawnParticles(player.x + player.w / 2, player.y + player.h / 2, "#ff4d6d", 26, 300);
    Sound.death();
    updateHUD();
    setOverlay("gameover");
  }

  function setOverlay(state) {
    gameState = state;
    if (gameShell) {
      gameShell.classList.toggle("is-playing", state === "playing");
    }
    startOverlay.classList.toggle("active", state === "start");
    levelsOverlay.classList.toggle("active", state === "levels");
    howtoOverlay.classList.toggle("active", state === "howto");
    settingsOverlay.classList.toggle("active", state === "settings");
    pauseOverlay.classList.toggle("active", state === "paused");
    gameoverOverlay.classList.toggle("active", state === "gameover");
    levelOverlay.classList.toggle("active", state === "level_complete");
    victoryOverlay.classList.toggle("active", state === "victory");
  }

  // Input Handling
  window.addEventListener("keydown", (e) => {
    const code = e.code;

    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) {
      e.preventDefault();
    }

    if (code === "KeyA" || code === "ArrowLeft") keys.left = true;
    if (code === "KeyD" || code === "ArrowRight") keys.right = true;

    if (code === "KeyW" || code === "ArrowUp" || code === "KeyZ") {
      if (!keys.jumpHeld) {
        player.jumpBufferTimer = JUMP_BUFFER_TIME;
      }
      keys.jumpHeld = true;
    }

    if ((code === "Space" || code === "ShiftLeft" || code === "ShiftRight" || code === "KeyX") && !e.repeat) {
      swapPhase();
    }

    if (code === "KeyR" && !e.repeat && (gameState === "playing" || gameState === "gameover")) {
      loadLevel(currentLevelIdx);
      setOverlay("playing");
    }

    if ((code === "KeyP" || code === "Escape") && !e.repeat) {
      if (gameState === "playing") setOverlay("paused");
      else if (gameState === "paused") setOverlay("playing");
    }

    if (code === "KeyM" && !e.repeat) {
      toggleMute();
    }
  });

  window.addEventListener("keyup", (e) => {
    const code = e.code;
    if (code === "KeyA" || code === "ArrowLeft") keys.left = false;
    if (code === "KeyD" || code === "ArrowRight") keys.right = false;
    if (code === "KeyW" || code === "ArrowUp" || code === "KeyZ") {
      keys.jumpHeld = false;
      if (player.vy < -180) {
        player.vy *= 0.55; // Variable jump height
      }
    }
  });

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }

  function applySettingsUI() {
    Sound.muted = !settings.sound;
    muteBtn.textContent = Sound.muted ? "🔇" : "🔊";
    if (settingsSoundBtn) settingsSoundBtn.textContent = settings.sound ? "ON" : "OFF";
    if (settingsTimeBtn) settingsTimeBtn.textContent = settings.extraTime ? "ON" : "OFF";
    if (settingsTouchBtn) settingsTouchBtn.textContent = settings.touch ? "ON" : "OFF";
    if (gameShell) gameShell.classList.toggle("hide-touch", !settings.touch);
  }

  function toggleMute() {
    settings.sound = !settings.sound;
    saveSettings();
    applySettingsUI();
  }

  function renderLevelsMenu() {
    if (!levelsList) return;
    levelsList.innerHTML = "";
    let totalScore = 0;

    LEVELS.forEach((lvl, idx) => {
      const btn = document.createElement("button");
      btn.className = "level-item-btn";
      const unlocked = idx <= unlockedLevel;
      const best = bestScores[idx] || 0;
      totalScore += best;

      if (unlocked) {
        btn.innerHTML = `<span>${idx + 1}. ${lvl.name}</span><span>Best: ${best}</span>`;
        btn.addEventListener("click", () => {
          Sound.init();
          deaths = 0;
          totalTime = 0;
          loadLevel(idx);
          setOverlay("playing");
        });
      } else {
        btn.disabled = true;
        btn.innerHTML = `<span>${idx + 1}. ${lvl.name}</span><span>🔒 Locked</span>`;
      }
      levelsList.appendChild(btn);
    });

    if (scoreboardTotal) {
      scoreboardTotal.textContent = `TOTAL SCORE: ${totalScore}`;
    }
  }

  // Button Listeners
  startBtn.addEventListener("click", () => {
    Sound.init();
    deaths = 0;
    totalTime = 0;
    loadLevel(0);
    setOverlay("playing");
  });

  levelsBtn.addEventListener("click", () => {
    renderLevelsMenu();
    setOverlay("levels");
  });
  howtoBtn.addEventListener("click", () => setOverlay("howto"));
  settingsBtn.addEventListener("click", () => setOverlay("settings"));
  levelsBackBtn.addEventListener("click", () => setOverlay("start"));
  howtoBackBtn.addEventListener("click", () => setOverlay("start"));
  settingsBackBtn.addEventListener("click", () => setOverlay("start"));
  settingsSoundBtn.addEventListener("click", toggleMute);
  settingsTimeBtn.addEventListener("click", () => {
    settings.extraTime = !settings.extraTime;
    saveSettings();
    applySettingsUI();
  });
  settingsTouchBtn.addEventListener("click", () => {
    settings.touch = !settings.touch;
    saveSettings();
    applySettingsUI();
  });
  unlockAllBtn.addEventListener("click", () => {
    unlockedLevel = LEVELS.length - 1;
    try {
      localStorage.setItem(UNLOCKED_KEY, String(unlockedLevel));
    } catch {
      // Ignore storage errors
    }
    unlockAllBtn.textContent = "UNLOCKED!";
    setTimeout(() => {
      unlockAllBtn.textContent = "UNLOCK";
    }, 1000);
  });
  resetScoresBtn.addEventListener("click", () => {
    bestScores = {};
    unlockedLevel = 0;
    try {
      localStorage.removeItem(BEST_SCORES_KEY);
      localStorage.removeItem(UNLOCKED_KEY);
    } catch {
      // Ignore storage errors
    }
    resetScoresBtn.textContent = "CLEARED!";
    setTimeout(() => {
      resetScoresBtn.textContent = "RESET";
    }, 1000);
  });

  resumeBtn.addEventListener("click", () => setOverlay("playing"));
  pauseRestartBtn.addEventListener("click", () => {
    loadLevel(currentLevelIdx);
    setOverlay("playing");
  });
  retryBtn.addEventListener("click", () => {
    loadLevel(currentLevelIdx);
    setOverlay("playing");
  });

  nextLevelBtn.addEventListener("click", () => {
    if (currentLevelIdx + 1 < LEVELS.length) {
      loadLevel(currentLevelIdx + 1);
      setOverlay("playing");
    } else {
      finalStats.textContent = `Total Time: ${totalTime.toFixed(1)}s | Deaths: ${deaths}`;
      setOverlay("victory");
    }
  });

  playAgainBtn.addEventListener("click", () => {
    deaths = 0;
    totalTime = 0;
    loadLevel(0);
    setOverlay("playing");
  });

  muteBtn.addEventListener("click", toggleMute);
  restartBtn.addEventListener("click", () => {
    if (gameState === "playing" || gameState === "paused") {
      loadLevel(currentLevelIdx);
      setOverlay("playing");
    }
  });
  pauseBtn.addEventListener("click", () => {
    if (gameState === "playing") setOverlay("paused");
    else if (gameState === "paused") setOverlay("playing");
  });

  // Touch & Mouse Controls
  function bindHoldButton(el, onDown, onUp) {
    if (!el) return;
    const start = (e) => {
      e.preventDefault();
      onDown();
    };
    const end = (e) => {
      e.preventDefault();
      onUp();
    };
    el.addEventListener("touchstart", start, { passive: false });
    el.addEventListener("touchend", end, { passive: false });
    el.addEventListener("touchcancel", end, { passive: false });
    el.addEventListener("mousedown", start);
    el.addEventListener("mouseup", end);
    el.addEventListener("mouseleave", end);
  }

  bindHoldButton(touchLeft, () => { keys.left = true; }, () => { keys.left = false; });
  bindHoldButton(touchRight, () => { keys.right = true; }, () => { keys.right = false; });
  bindHoldButton(
    touchJump,
    () => {
      if (!keys.jumpHeld) player.jumpBufferTimer = JUMP_BUFFER_TIME;
      keys.jumpHeld = true;
    },
    () => {
      keys.jumpHeld = false;
      if (player.vy < -180) player.vy *= 0.55;
    }
  );
  if (touchSwap) {
    touchSwap.addEventListener("touchstart", (e) => {
      e.preventDefault();
      swapPhase();
    }, { passive: false });
    touchSwap.addEventListener("mousedown", (e) => {
      e.preventDefault();
      swapPhase();
    });
  }

  // Physics & Update
  function update(dt) {
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt);

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (gameState !== "playing") return;

    totalTime += dt;
    levelTime += dt;
    levelTimeRemaining -= dt;
    timerDisplay.textContent = `TIME: ${Math.max(0, levelTimeRemaining).toFixed(1)}s`;

    if (levelTimeRemaining <= 0) {
      killPlayer();
      return;
    }

    const lvl = LEVELS[currentLevelIdx];

    // Update moving platforms & crushers
    for (const p of lvl.platforms) {
      if (p.kind === "moving" || p.kind === "crusher") {
        const dist = Math.hypot(p.endX - p.startX, p.endY - p.startY) || 1;
        const prevX = p.x;
        const prevY = p.y;
        p.progress += (p.speed / dist) * p.dir * dt;
        if (p.progress >= 1) {
          p.progress = 1;
          p.dir = -1;
        } else if (p.progress <= 0) {
          p.progress = 0;
          p.dir = 1;
        }
        const eased = 0.5 - 0.5 * Math.cos(p.progress * Math.PI);
        p.x = p.startX + (p.endX - p.startX) * eased;
        p.y = p.startY + (p.endY - p.startY) * eased;
        p.dx = p.x - prevX;
        p.dy = p.y - prevY;
      }
    }

    // Carry player if standing on a moving platform
    if (player.onGround) {
      const footProbe = { x: player.x, y: player.y + player.h, w: player.w, h: 3 };
      for (const p of lvl.platforms) {
        if (p.kind === "moving" && isPlatformSolid(p) && rectsOverlap(footProbe, p)) {
          player.x += p.dx;
          player.y += p.dy;
          break;
        }
      }
    }

    // Horizontal movement
    let moveDir = 0;
    if (keys.left) moveDir -= 1;
    if (keys.right) moveDir += 1;

    if (moveDir !== 0) {
      player.facing = moveDir;
      player.vx += moveDir * MOVE_ACCEL * dt;
      if (Math.abs(player.vx) > MAX_RUN_SPEED) {
        player.vx = moveDir * MAX_RUN_SPEED;
      }
    } else {
      const decel = MOVE_DECEL * dt;
      if (Math.abs(player.vx) <= decel) player.vx = 0;
      else player.vx -= Math.sign(player.vx) * decel;
    }

    // Gravity & Wall Slide
    player.vy += GRAVITY * dt;
    if (player.wallDir !== 0 && !player.onGround && player.vy > WALL_SLIDE_SPEED) {
      player.vy = WALL_SLIDE_SPEED;
    } else if (player.vy > MAX_FALL_SPEED) {
      player.vy = MAX_FALL_SPEED;
    }

    // Timers
    if (player.onGround) player.coyoteTimer = COYOTE_TIME;
    else player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);

    if (player.jumpBufferTimer > 0) {
      player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
    }

    // Jump & Wall Jump
    if (player.jumpBufferTimer > 0) {
      if (player.coyoteTimer > 0) {
        player.vy = JUMP_VELOCITY;
        player.onGround = false;
        player.coyoteTimer = 0;
        player.jumpBufferTimer = 0;
        spawnParticles(player.x + player.w / 2, player.y + player.h, "#ffffff", 7, 110);
        Sound.jump();
      } else if (player.wallDir !== 0) {
        player.vy = WALL_JUMP_VY;
        player.vx = -player.wallDir * WALL_JUMP_VX;
        player.facing = -player.wallDir;
        player.jumpBufferTimer = 0;
        spawnParticles(
          player.wallDir === 1 ? player.x + player.w : player.x,
          player.y + player.h / 2,
          "#ffffff",
          10,
          150
        );
        Sound.wallJump();
      }
    }

    // Move X & Resolve Collisions
    player.x += player.vx * dt;
    player.wallDir = 0;

    if (player.x < 0) {
      player.x = 0;
      player.vx = 0;
    } else if (player.x + player.w > WIDTH) {
      player.x = WIDTH - player.w;
      player.vx = 0;
    }

    for (const p of lvl.platforms) {
      if (!isPlatformSolid(p)) continue;
      if (rectsOverlap(player, p)) {
        if (player.vx > 0) {
          player.x = p.x - player.w;
          player.vx = 0;
          player.wallDir = 1;
        } else if (player.vx < 0) {
          player.x = p.x + p.w;
          player.vx = 0;
          player.wallDir = -1;
        }
      }
    }

    // Also detect wall adjacency for wall-sliding when pressing into a wall
    if (!player.onGround && player.wallDir === 0) {
      const probe = { x: player.x + (keys.right ? 2 : -2), y: player.y + 4, w: player.w, h: player.h - 8 };
      for (const p of lvl.platforms) {
        if (!isPlatformSolid(p)) continue;
        if (rectsOverlap(probe, p)) {
          if (keys.right) player.wallDir = 1;
          else if (keys.left) player.wallDir = -1;
        }
      }
    }

    // Move Y & Resolve Collisions
    player.y += player.vy * dt;
    player.onGround = false;

    for (const p of lvl.platforms) {
      if (!isPlatformSolid(p)) continue;
      if (rectsOverlap(player, p)) {
        if (player.vy > 0) {
          player.y = p.y - player.h;
          player.vy = 0;
          player.onGround = true;
        } else if (player.vy < 0) {
          player.y = p.y + p.h;
          player.vy = 0;
        }
      }
    }

    // Fall out of bounds
    if (player.y > HEIGHT + 40) {
      killPlayer();
      return;
    }

    // Spike & Crusher collisions
    for (const s of lvl.spikes) {
      if (!isLayerActive(s.layer || "shared")) continue;
      if (rectsOverlap(player, s)) {
        killPlayer();
        return;
      }
    }
    for (const p of lvl.platforms) {
      if (p.kind === "crusher" && isPlatformSolid(p) && rectsOverlap(player, p)) {
        killPlayer();
        return;
      }
    }

    // Collectibles
    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;
    for (const c of levelCores) {
      if (!c.collected && Math.hypot(px - c.x, py - c.y) < 22) {
        c.collected = true;
        spawnParticles(c.x, c.y, "#ffd166", 14, 180);
        Sound.collect();
        updateHUD();
      }
    }

    // Goal Portal
    if (Math.hypot(px - lvl.goal.x, py - lvl.goal.y) < lvl.goal.r + 14) {
      Sound.win();
      const collected = levelCores.filter((c) => c.collected).length;
      const score = collected * 500 + Math.round(Math.max(0, levelTimeRemaining) * 20);
      const prevBest = bestScores[currentLevelIdx] || 0;
      if (score > prevBest) {
        bestScores[currentLevelIdx] = score;
        try {
          localStorage.setItem(BEST_SCORES_KEY, JSON.stringify(bestScores));
        } catch {
          // Ignore storage quota errors
        }
      }
      if (currentLevelIdx + 1 > unlockedLevel && currentLevelIdx + 1 < LEVELS.length) {
        unlockedLevel = currentLevelIdx + 1;
        try {
          localStorage.setItem(UNLOCKED_KEY, String(unlockedLevel));
        } catch {
          // Ignore storage quota errors
        }
      }
      const best = bestScores[currentLevelIdx];

      if (currentLevelIdx + 1 < LEVELS.length) {
        levelStats.textContent = `Stars: ${collected}/3 | Score: ${score} | Best: ${best}`;
        setOverlay("level_complete");
      } else {
        finalStats.textContent = `Total Time: ${totalTime.toFixed(1)}s | Deaths: ${deaths} | Final Score: ${score}`;
        setOverlay("victory");
      }
    }
  }

  // Rendering
  function drawBackground() {
    const isFront = activePhase === "A";
    ctx.fillStyle = isFront ? "#0d1428" : "#1c0d24";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle phase-tinted grid
    ctx.strokeStyle = isFront ? "rgba(0, 240, 255, 0.06)" : "rgba(255, 140, 0, 0.06)";
    ctx.lineWidth = 1;
    const step = 40;
    for (let x = 0; x <= WIDTH; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= HEIGHT; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }
  }

  function drawPlatforms(lvl) {
    for (const p of lvl.platforms) {
      const layer = p.layer || p.type || "shared";
      const solid = isLayerActive(layer);
      if (p.kind === "crusher") {
        ctx.save();
        ctx.globalAlpha = solid ? 1 : 0.25;
        ctx.shadowColor = "#ff2e4c";
        ctx.shadowBlur = solid ? 14 : 0;
        ctx.fillStyle = "#3a0e24";
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeStyle = "#ff2e4c";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
        ctx.restore();
      } else if (layer === "shared" || layer === "solid") {
        ctx.fillStyle = "#222b45";
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeStyle = "#3c4b75";
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
      } else {
        const isA = layer === "front" || layer === "A";
        const baseColor = isA ? "#00f0ff" : "#ff8c00";
        if (solid) {
          ctx.save();
          ctx.shadowColor = baseColor;
          ctx.shadowBlur = 14;
          ctx.fillStyle = isA ? "rgba(0, 240, 255, 0.28)" : "rgba(255, 140, 0, 0.28)";
          ctx.fillRect(p.x, p.y, p.w, p.h);
          ctx.strokeStyle = baseColor;
          ctx.lineWidth = 2.5;
          ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
          ctx.restore();
        } else {
          ctx.save();
          ctx.setLineDash([6, 6]);
          ctx.strokeStyle = isA ? "rgba(0, 240, 255, 0.3)" : "rgba(255, 140, 0, 0.3)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
          ctx.restore();
        }
      }
    }
  }

  function drawSpikes(lvl) {
    ctx.save();
    ctx.shadowColor = "#ff2e4c";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#ff2e4c";
    for (const s of lvl.spikes) {
      const toothW = 14;
      const count = Math.max(1, Math.floor(s.w / toothW));
      const actualW = s.w / count;
      for (let i = 0; i < count; i++) {
        const sx = s.x + i * actualW;
        ctx.beginPath();
        ctx.moveTo(sx, s.y + s.h);
        ctx.lineTo(sx + actualW / 2, s.y);
        ctx.lineTo(sx + actualW, s.y + s.h);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawStar(cx, cy, spikes, outerR, innerR) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }

  function drawCores(time) {
    for (const c of levelCores) {
      if (c.collected) continue;
      const bob = Math.sin(time * 4 + c.x) * 4;
      ctx.save();
      ctx.shadowColor = "#ffd166";
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#ffd166";
      drawStar(c.x, c.y + bob, 5, 10, 4.5);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawGoal(lvl, time) {
    const { x, y, r } = lvl.goal;
    const doorW = 34;
    const doorH = 48;
    const dx = x - doorW / 2;
    const dy = y - doorH / 2;
    const pulse = 0.75 + Math.sin(time * 5) * 0.25;

    ctx.save();
    ctx.shadowColor = "#4ade80";
    ctx.shadowBlur = 18 * pulse;

    // Door frame
    ctx.fillStyle = "rgba(74, 222, 128, 0.18)";
    ctx.fillRect(dx, dy, doorW, doorH);
    ctx.strokeStyle = "#4ade80";
    ctx.lineWidth = 3;
    ctx.strokeRect(dx, dy, doorW, doorH);

    // Door arch/inner glow & handle
    ctx.fillStyle = "rgba(74, 222, 128, 0.35)";
    ctx.fillRect(dx + 5, dy + 6, doorW - 10, doorH - 10);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(dx + doorW - 9, dy + doorH / 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlayer() {
    const color = activePhase === "A" ? "#00f0ff" : "#ff8c00";
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(player.x, player.y, player.w, player.h);

    // Inner visor
    ctx.fillStyle = color;
    const visorX = player.facing === 1 ? player.x + 12 : player.x + 3;
    ctx.fillRect(visorX, player.y + 7, 9, 6);
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function render(time) {
    ctx.save();
    if (screenShake > 0) {
      const mag = screenShake * 28;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    drawBackground();
    const lvl = LEVELS[currentLevelIdx];

    // Update moving platforms & crushers
    for (const p of lvl.platforms) {
      if (p.kind === "moving" || p.kind === "crusher") {
        const dist = Math.hypot(p.endX - p.startX, p.endY - p.startY) || 1;
        const prevX = p.x;
        const prevY = p.y;
        p.progress += (p.speed / dist) * p.dir * dt;
        if (p.progress >= 1) {
          p.progress = 1;
          p.dir = -1;
        } else if (p.progress <= 0) {
          p.progress = 0;
          p.dir = 1;
        }
        const eased = 0.5 - 0.5 * Math.cos(p.progress * Math.PI);
        p.x = p.startX + (p.endX - p.startX) * eased;
        p.y = p.startY + (p.endY - p.startY) * eased;
        p.dx = p.x - prevX;
        p.dy = p.y - prevY;
      }
    }

    // Carry player if standing on a moving platform
    if (player.onGround) {
      const footProbe = { x: player.x, y: player.y + player.h, w: player.w, h: 3 };
      for (const p of lvl.platforms) {
        if (p.kind === "moving" && isPlatformSolid(p) && rectsOverlap(footProbe, p)) {
          player.x += p.dx;
          player.y += p.dy;
          break;
        }
      }
    }
    drawPlatforms(lvl);
    drawSpikes(lvl);
    drawCores(time);
    drawGoal(lvl, time);
    drawPlayer();
    drawParticles();

    ctx.restore();
  }

  // Main Loop (Fixed 60 FPS simulation with accumulator)
  const FIXED_DT = 1 / 60;
  let lastTime = performance.now();
  let accumulator = 0;

  function loop(now) {
    const frameTime = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += frameTime;

    while (accumulator >= FIXED_DT) {
      update(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    render(now / 1000);
    requestAnimationFrame(loop);
  }

  applySettingsUI();
  loadLevel(0);
  requestAnimationFrame(loop);
})();
