// ==========================================
// Phase 4: Canvas Initialization & 2D Context
// ==========================================
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const CANVAS_WIDTH = 1100;
const CANVAS_HEIGHT = 580;
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;
const W = CANVAS_WIDTH;
const H = CANVAS_HEIGHT;

// UI refs
const uiLevel = document.getElementById("ui-level");
const uiScore = document.getElementById("ui-score");
const uiHeat = document.getElementById("ui-heat");
const uiMomentum = document.getElementById("ui-momentum");
const uiQuota = document.getElementById("ui-quota");
const uiDefects = document.getElementById("ui-defects");
const uiIntegrity = document.getElementById("ui-integrity");
const uiTime = document.getElementById("ui-time");
const overlay = document.getElementById("start-screen");
const overlayTitle = document.getElementById("overlay-title");
const overlayDesc = document.getElementById("overlay-desc");
const btnStart = document.getElementById("btn-start");
const btnVent = document.getElementById("btn-vent");
const btnRestart = document.getElementById("btn-restart");
const btnSound = document.getElementById("btn-sound");

// Level 1 constants (from Phase 1 spec)
const QUOTA = 5;
const MAX_DEFECTS = 3;
const LEVEL_TIME = 90; // seconds
const OPT_MIN = 55;
const OPT_MAX = 75;
const CRIT_TEMP = 85;
const CRIT_PRESSURE = 85;

// Layout coordinates
const CRANK = { x: 155, y: 310, r: 92 };
const FLASK = { x: 430, y: 315, r: 78 };
const NOZZLE = { x: 760, y: 300 };
const BELT = { y: 455, startX: 280, endX: 965, h: 24 };
const BAY = { x: 965, y: 390, w: 95, h: 90 };

// Background stars
const stars = Array.from({ length: 110 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  r: Math.random() * 1.6 + 0.4,
  a: Math.random() * 0.7 + 0.25,
  twinkle: Math.random() * Math.PI * 2,
}));

// Input state
const keys = {};
let draggingCrank = false;
let lastDragAngle = 0;
let crankInputDir = 0; // -1 CCW/brake, 0 idle, +1 CW/spin

// Game state
let state = "title"; // "title" | "playing" | "win" | "loss"
let lossReason = "";
let rpm = 0; // 0..120 (allows slight negative reverse briefly)
let crankAngle = 0;
let heat = 28; // 0..100
let pressure = 20; // 0..100
let integrity = 100; // 0..100
let pureCount = 0;
let defectCount = 0;
let level = 1;
let score = 0;
let soundEnabled = true;
let timeLeft = LEVEL_TIME;
let ventCooldown = 0;
let spawnTimer = 0;
let lastFrame = performance.now();

let vapours = [];
let ventPuffs = [];
let vials = [];
let beltOffset = 0;

function resetGame() {
  rpm = 0;
  crankAngle = 0;
  heat = 30;
  pressure = 20;
  integrity = 100;
  pureCount = 0;
  defectCount = 0;
  score = 0;
  timeLeft = LEVEL_TIME;
  ventCooldown = 0;
  spawnTimer = 1.0;
  vapours = [];
  ventPuffs = [];
  vials = [];
  beltOffset = 0;
  lossReason = "";
  spawnVial(BELT.startX + 120);
  updateHUD();
}

function startGame() {
  resetGame();
  state = "playing";
  overlay.classList.add("hidden");
}

function endGame(result, reason = "") {
  state = result;
  lossReason = reason;
  overlay.classList.remove("hidden");
  if (result === "win") {
    overlayTitle.textContent = "Quota Complete!";
    overlayDesc.innerHTML =
      `You distilled <strong class="cyan">${pureCount} Pure Elixirs</strong> with ` +
      `<strong>${defectCount}</strong> defect(s) and <strong>${Math.ceil(timeLeft)}s</strong> remaining.`;
    btnStart.textContent = "Play Again";
  } else {
    overlayTitle.textContent = "Distillation Failed";
    overlayDesc.innerHTML = `<span class="red">${reason}</span><br/>Adjust your crank momentum and vent pressure spikes early.`;
    btnStart.textContent = "Retry Level";
  }
}

function triggerVent() {
  if (state !== "playing" || ventCooldown > 0) return;
  ventCooldown = 0.35;
  pressure = Math.max(0, pressure - 20);
  heat = Math.max(10, heat - 6);
  for (let i = 0; i < 14; i++) {
    ventPuffs.push({
      x: 560,
      y: 165,
      vx: (Math.random() - 0.5) * 90,
      vy: -80 - Math.random() * 120,
      r: 5 + Math.random() * 9,
      life: 0.7 + Math.random() * 0.4,
      maxLife: 1.1,
    });
  }
}

function spawnVial(x = BELT.startX + 10) {
  vials.push({
    x,
    fill: 0, // 0..100
    pureScore: 0,
    impureScore: 0,
    classified: false,
    quality: "empty", // "empty" | "pure" | "impure"
  });
}

function formatTime(s) {
  const sec = Math.max(0, Math.ceil(s));
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const r = String(sec % 60).padStart(2, "0");
  return `${m}:${r}`;
}

function updateHUD() {
  uiLevel.textContent = String(level);
  uiScore.textContent = String(score);
  uiHeat.textContent = `${Math.round(heat)}%`;
  uiHeat.className = "value " + (heat > CRIT_TEMP ? "red" : heat >= OPT_MIN && heat <= OPT_MAX ? "cyan" : "amber");
  uiMomentum.textContent = `${Math.round(rpm)} RPM`;
  uiQuota.textContent = `${pureCount} / ${QUOTA}`;
  uiDefects.textContent = `${defectCount} / ${MAX_DEFECTS}`;
  uiIntegrity.textContent = `${Math.max(0, Math.round(integrity))}%`;
  uiIntegrity.className = "value " + (integrity > 50 ? "green" : integrity > 25 ? "amber" : "red");
  uiTime.textContent = formatTime(timeLeft);
}

// Event listeners
window.addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (e.code === "Space" || e.code === "KeyW") {
    e.preventDefault();
    triggerVent();
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

function getCanvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (W / rect.width),
    y: (e.clientY - rect.top) * (H / rect.height),
  };
}

canvas.addEventListener("pointerdown", (e) => {
  const p = getCanvasPoint(e);
  const dx = p.x - CRANK.x;
  const dy = p.y - CRANK.y;
  if (Math.hypot(dx, dy) <= CRANK.r + 35) {
    draggingCrank = true;
    lastDragAngle = Math.atan2(dy, dx);
    canvas.setPointerCapture(e.pointerId);
  }
});

canvas.addEventListener("pointermove", (e) => {
  if (!draggingCrank || state !== "playing") return;
  const p = getCanvasPoint(e);
  const angle = Math.atan2(p.y - CRANK.y, p.x - CRANK.x);
  let delta = angle - lastDragAngle;
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  lastDragAngle = angle;
  rpm = Math.max(-25, Math.min(120, rpm + delta * 42));
  crankAngle += delta;
});

canvas.addEventListener("pointerup", () => {
  draggingCrank = false;
});

btnStart.addEventListener("click", startGame);
btnVent.addEventListener("click", triggerVent);
btnRestart.addEventListener("click", startGame);
btnSound.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  btnSound.textContent = `Sound: ${soundEnabled ? "ON" : "OFF"}`;
});

function update(dt) {
  if (state !== "playing") return;

  timeLeft -= dt;
  if (timeLeft <= 0) {
    timeLeft = 0;
    updateHUD();
    endGame("loss", "Orbital window closed — time depleted.");
    return;
  }

  ventCooldown = Math.max(0, ventCooldown - dt);

  // Crank momentum & inertia (keyboard A/D or ArrowLeft/ArrowRight)
  if (keys["KeyD"] || keys["ArrowRight"]) {
    rpm = Math.min(120, rpm + 82 * dt);
    crankInputDir = 1;
  } else if (keys["KeyA"] || keys["ArrowLeft"]) {
    rpm = Math.max(-25, rpm - 105 * dt);
    crankInputDir = -1;
  } else if (!draggingCrank) {
    // 3–4s coast-down friction
    rpm *= Math.pow(0.45, dt);
    if (Math.abs(rpm) < 0.2) rpm = 0;
    crankInputDir = 0;
  }

  crankAngle += (rpm * 0.085) * dt;

  // Flask heating & cooling
  const heatInput = Math.max(0, rpm) * 0.23;
  const coolRate = 11.5;
  heat = Math.max(5, Math.min(100, heat + (heatInput - coolRate) * dt));

  // Pressure tracks heat and RPM
  const pressureTarget = Math.min(100, heat * 0.92 + Math.max(0, rpm) * 0.22);
  pressure += (pressureTarget - pressure) * 0.9 * dt;
  pressure = Math.max(0, Math.min(100, pressure));

  // Integrity damage in critical zone
  if (heat > CRIT_TEMP || pressure > CRIT_PRESSURE) {
    const severity = Math.max(heat - CRIT_TEMP, pressure - CRIT_PRESSURE) / 15;
    integrity = Math.max(0, integrity - (9 + severity * 14) * dt);
    if (integrity <= 0) {
      updateHUD();
      endGame("loss", "Flask ruptured from critical heat/pressure!");
      return;
    }
  } else if (integrity < 100 && heat < OPT_MAX) {
    integrity = Math.min(100, integrity + 1.2 * dt);
  }

  // Vapour particle spawning
  const flowRate = Math.max(0, heat - 15) * 0.35 + Math.max(0, rpm) * 0.2;
  if (Math.random() < flowRate * dt * 1.4) {
    let color = "#9cd8ff"; // cool
    if (heat >= OPT_MIN && heat <= OPT_MAX) color = "#4ef2ff"; // pure
    else if (heat > OPT_MAX) color = "#ff683b"; // volatile
    vapours.push({ t: 0, speed: 0.38 + (Math.max(0, rpm) / 120) * 0.55, color, r: 4 + Math.random() * 4 });
  }

  for (let i = vapours.length - 1; i >= 0; i--) {
    vapours[i].t += vapours[i].speed * dt;
    if (vapours[i].t >= 1) vapours.splice(i, 1);
  }

  for (let i = ventPuffs.length - 1; i >= 0; i--) {
    const p = ventPuffs[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.r += 10 * dt;
    p.life -= dt;
    if (p.life <= 0) ventPuffs.splice(i, 1);
  }

  // Conveyor belt driven by flywheel RPM
  const beltSpeed = rpm * 1.35; // px/s
  beltOffset = (beltOffset + beltSpeed * dt) % 36;

  spawnTimer -= dt;
  const lastVial = vials[vials.length - 1];
  if (spawnTimer <= 0 && (!lastVial || lastVial.x > BELT.startX + 150)) {
    spawnVial(BELT.startX + 10);
    spawnTimer = 1.6;
  }

  const isOptimal = heat >= OPT_MIN && heat <= OPT_MAX;

  for (let i = vials.length - 1; i >= 0; i--) {
    const v = vials[i];
    v.x += beltSpeed * dt;
    if (v.x < BELT.startX) v.x = BELT.startX;

    // Fill when directly under condenser nozzle
    if (Math.abs(v.x - NOZZLE.x) < 38 && rpm > 5 && heat > 25) {
      const fillAmt = (28 + Math.max(0, rpm) * 0.4) * dt;
      v.fill = Math.min(100, v.fill + fillAmt);
      if (isOptimal) v.pureScore += fillAmt;
      else v.impureScore += fillAmt;
    }

    // Reached collection bay
    if (v.x >= BAY.x + 15) {
      const total = v.pureScore + v.impureScore;
      const purity = total > 0 ? v.pureScore / total : 0;
      if (v.fill >= 70 && purity >= 0.65) {
        pureCount++;
        score += 100;
        if (pureCount >= QUOTA) {
          updateHUD();
          endGame("win");
          return;
        }
      } else {
        defectCount++;
        if (defectCount >= MAX_DEFECTS) {
          updateHUD();
          endGame("loss", "Contamination limit reached — too many impure vials.");
          return;
        }
      }
      vials.splice(i, 1);
    }
  }

  updateHUD();
}

// ==========================================
// Reusable Drawing Functions
// ==========================================
function drawLaboratory() {
  // Subtle perspective grid floor
  ctx.save();
  ctx.strokeStyle = "rgba(56, 242, 255, 0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 55) {
    ctx.beginPath();
    ctx.moveTo(x, BELT.y + BELT.h);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = BELT.y + BELT.h; y <= H; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Lab platform deck under conveyor & flask
  ctx.fillStyle = "rgba(18, 22, 48, 0.85)";
  ctx.fillRect(0, BELT.y + BELT.h, W, H - (BELT.y + BELT.h));
  ctx.strokeStyle = "rgba(168, 85, 247, 0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, BELT.y + BELT.h);
  ctx.lineTo(W, BELT.y + BELT.h);
  ctx.stroke();

  // Overhead station truss bar
  ctx.fillStyle = "rgba(16, 22, 46, 0.9)";
  ctx.fillRect(0, 0, W, 24);
  ctx.strokeStyle = "rgba(56, 242, 255, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 24);
  ctx.lineTo(W, 24);
  ctx.stroke();
  ctx.restore();
}

function drawBackground(time) {
  ctx.fillStyle = "#060912";
  ctx.fillRect(0, 0, W, H);

  // Subtle cosmic nebula glows (cyan & purple)
  const g1 = ctx.createRadialGradient(240, 140, 20, 240, 140, 340);
  g1.addColorStop(0, "rgba(168, 85, 247, 0.16)");
  g1.addColorStop(1, "rgba(6, 9, 18, 0)");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(840, 180, 30, 840, 180, 300);
  g2.addColorStop(0, "rgba(56, 242, 255, 0.11)");
  g2.addColorStop(1, "rgba(6, 9, 18, 0)");
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Stars
  for (const s of stars) {
    const a = s.a * (0.7 + 0.3 * Math.sin(time * 0.002 + s.twinkle));
    ctx.fillStyle = `rgba(220, 235, 255, ${a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPipeAndVapour() {
  // Alembic glass tubing: flask top -> arch -> vent T -> condenser nozzle
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.strokeStyle = "rgba(180, 220, 255, 0.25)";
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(FLASK.x, FLASK.y - FLASK.r - 20);
  ctx.lineTo(FLASK.x, 175);
  ctx.lineTo(NOZZLE.x, 175);
  ctx.lineTo(NOZZLE.x, NOZZLE.y);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Vent pipe stub
  ctx.fillStyle = "#8a6729";
  ctx.fillRect(548, 148, 24, 24);
  ctx.fillStyle = ventCooldown > 0 ? "#ff4f5e" : "#d4a44d";
  ctx.fillRect(542, 142, 36, 8);

  // Vapour particles along the pipe
  for (const v of vapours) {
    let x, y;
    if (v.t < 0.25) {
      const k = v.t / 0.25;
      x = FLASK.x;
      y = FLASK.y - FLASK.r - 20 - k * (FLASK.y - FLASK.r - 20 - 175);
    } else if (v.t < 0.78) {
      const k = (v.t - 0.25) / 0.53;
      x = FLASK.x + k * (NOZZLE.x - FLASK.x);
      y = 175;
    } else {
      const k = (v.t - 0.78) / 0.22;
      x = NOZZLE.x;
      y = 175 + k * (NOZZLE.y - 175);
    }
    ctx.fillStyle = v.color;
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.arc(x, y, v.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Vent puffs
  for (const p of ventPuffs) {
    ctx.fillStyle = `rgba(255, 190, 150, ${(p.life / p.maxLife) * 0.7})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Condenser nozzle
  ctx.fillStyle = "#b98a3b";
  ctx.fillRect(NOZZLE.x - 16, NOZZLE.y - 6, 32, 18);
  if (rpm > 5 && heat > 25) {
    const col = heat >= OPT_MIN && heat <= OPT_MAX ? "#4ef2ff" : heat > OPT_MAX ? "#ff5c47" : "#89b7ff";
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(NOZZLE.x - 3, NOZZLE.y + 12, 6, BELT.y - NOZZLE.y - 36);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

function drawCrank() {
  // Drive chain linking crank to flask/belt
  ctx.strokeStyle = "rgba(212, 164, 77, 0.35)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(CRANK.x, CRANK.y - CRANK.r);
  ctx.lineTo(FLASK.x - 50, FLASK.y + 85);
  ctx.stroke();

  ctx.save();
  ctx.translate(CRANK.x, CRANK.y);
  ctx.rotate(crankAngle);

  // Outer brass flywheel with active glow feedback
  if (crankInputDir !== 0 || Math.abs(rpm) > 10) {
    ctx.save();
    ctx.shadowColor = crankInputDir === -1 ? "#ff4d6d" : "#38f2ff";
    ctx.shadowBlur = crankInputDir !== 0 ? 22 : 10;
    ctx.strokeStyle = crankInputDir === -1 ? "#ff6b81" : crankInputDir === 1 ? "#38f2ff" : "#d4a44d";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, CRANK.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.strokeStyle = "#d4a44d";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, CRANK.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Spokes
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#8a6729";
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * CRANK.r, Math.sin(a) * CRANK.r);
    ctx.stroke();
  }

  // Handle knob
  ctx.fillStyle = "#ffcf70";
  ctx.beginPath();
  ctx.arc(CRANK.r - 12, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#5c3f14";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Center hub
  ctx.fillStyle = "#2b2010";
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#d4a44d";
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.restore();

  // Directional rotation feedback arc & label
  if (crankInputDir !== 0) {
    ctx.save();
    ctx.strokeStyle = crankInputDir === 1 ? "#38f2ff" : "#ff4d6d";
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (crankInputDir === 1) {
      ctx.arc(CRANK.x, CRANK.y, CRANK.r + 14, -Math.PI * 0.75, -Math.PI * 0.15);
    } else {
      ctx.arc(CRANK.x, CRANK.y, CRANK.r + 14, -Math.PI * 0.85, -Math.PI * 0.25, true);
    }
    ctx.stroke();
    ctx.restore();
  }

  // RPM & direction readout
  ctx.fillStyle = crankInputDir === 1 ? "#38f2ff" : crankInputDir === -1 ? "#ff6b81" : "#eef3ff";
  ctx.font = "700 14px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  const dirText = crankInputDir === 1 ? "CW ▲" : crankInputDir === -1 ? "CCW ▼" : "COAST";
  ctx.fillText(`CRANK: ${Math.round(rpm)} RPM  [${dirText}]`, CRANK.x, CRANK.y + CRANK.r + 30);
}

function drawFlaskAndGauges() {
  // Burner base
  ctx.fillStyle = "#3a2c1a";
  ctx.fillRect(FLASK.x - 56, FLASK.y + FLASK.r + 4, 112, 22);

  // Liquid color by heat zone
  let liqColor = "#3c8ce7";
  let zoneLabel = "COLD";
  if (heat >= OPT_MIN && heat <= OPT_MAX) {
    liqColor = "#4ef2ff";
    zoneLabel = "PURE ZONE";
  } else if (heat > OPT_MAX) {
    liqColor = "#ff5a3c";
    zoneLabel = "CRITICAL!";
  }

  // Flask neck
  ctx.fillStyle = "rgba(180, 220, 255, 0.14)";
  ctx.fillRect(FLASK.x - 18, FLASK.y - FLASK.r - 24, 36, 30);

  // Flask body clip
  ctx.save();
  ctx.beginPath();
  ctx.arc(FLASK.x, FLASK.y, FLASK.r, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = "rgba(16, 26, 48, 0.78)";
  ctx.fillRect(FLASK.x - FLASK.r, FLASK.y - FLASK.r, FLASK.r * 2, FLASK.r * 2);

  const liquidTop = FLASK.y + FLASK.r - 85;
  ctx.fillStyle = liqColor;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(FLASK.x - FLASK.r, liquidTop, FLASK.r * 2, 100);
  ctx.globalAlpha = 1;
  ctx.restore();

  // Flask glass rim
  ctx.strokeStyle = "rgba(210, 238, 255, 0.7)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(FLASK.x, FLASK.y, FLASK.r, 0, Math.PI * 2);
  ctx.stroke();

  // Zone label
  ctx.fillStyle = liqColor;
  ctx.font = "700 13px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(zoneLabel, FLASK.x, FLASK.y + 8);

  // Vertical Heat & Pressure gauges beside flask
  drawGauge(FLASK.x - 122, 235, 18, 160, heat, "HEAT", true);
  drawGauge(FLASK.x - 94, 235, 14, 160, pressure, "PRES", false);
}

function drawGauge(x, y, w, h, value, label, showOptimalBand) {
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(x, y, w, h);

  if (showOptimalBand) {
    const oy = y + h * (1 - OPT_MAX / 100);
    const oh = h * ((OPT_MAX - OPT_MIN) / 100);
    ctx.fillStyle = "rgba(78, 242, 255, 0.25)";
    ctx.fillRect(x - 3, oy, w + 6, oh);
    ctx.strokeStyle = "#4ef2ff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 3, oy, w + 6, oh);
  }

  const fh = h * (value / 100);
  ctx.fillStyle = value > CRIT_TEMP ? "#ff4f5e" : value >= OPT_MIN && value <= OPT_MAX ? "#4ef2ff" : "#5ea8ff";
  ctx.fillRect(x, y + h - fh, w, fh);

  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = "#8e9bb8";
  ctx.font = "700 10px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x + w / 2, y + h + 14);
}

function drawConveyorAndVials() {
  // Belt rail
  ctx.fillStyle = "#22293d";
  ctx.fillRect(BELT.startX, BELT.y, BELT.endX - BELT.startX, BELT.h);
  ctx.strokeStyle = "#d4a44d";
  ctx.lineWidth = 2;
  ctx.strokeRect(BELT.startX, BELT.y, BELT.endX - BELT.startX, BELT.h);

  // Moving cleats
  ctx.fillStyle = "rgba(212, 164, 77, 0.45)";
  for (let x = BELT.startX + ((beltOffset % 36) + 36) % 36; x < BELT.endX - 6; x += 36) {
    ctx.fillRect(x, BELT.y + 4, 6, BELT.h - 8);
  }

  // Vials
  for (const v of vials) {
    const vx = v.x - 16;
    const vy = BELT.y - 46;
    ctx.fillStyle = "rgba(200, 230, 255, 0.14)";
    ctx.fillRect(vx, vy, 32, 44);

    if (v.fill > 0) {
      const total = v.pureScore + v.impureScore;
      const purity = total > 0 ? v.pureScore / total : 0;
      ctx.fillStyle = purity >= 0.65 ? "#4ef2ff" : "#ff9d3b";
      const fh = 40 * (v.fill / 100);
      ctx.fillRect(vx + 2, vy + 42 - fh, 28, fh);
    }

    ctx.strokeStyle = "rgba(220, 240, 255, 0.75)";
    ctx.lineWidth = 2;
    ctx.strokeRect(vx, vy, 32, 44);
  }

  // Collection Bay
  ctx.fillStyle = "rgba(20, 32, 54, 0.9)";
  ctx.fillRect(BAY.x, BAY.y, BAY.w, BAY.h);
  ctx.strokeStyle = "#4ef2ff";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(BAY.x, BAY.y, BAY.w, BAY.h);

  ctx.fillStyle = "#4ef2ff";
  ctx.font = "700 11px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("COLLECTION", BAY.x + BAY.w / 2, BAY.y + 24);
  ctx.fillText("BAY", BAY.x + BAY.w / 2, BAY.y + 39);
  ctx.fillStyle = "#eef3ff";
  ctx.font = "700 16px Segoe UI, sans-serif";
  ctx.fillText(`${pureCount}/${QUOTA}`, BAY.x + BAY.w / 2, BAY.y + 66);
}

// ==========================================
// Main Animation Loop (requestAnimationFrame)
// ==========================================
function loop(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  update(dt);
  drawBackground(now);
  drawLaboratory();
  drawPipeAndVapour();
  drawCrank();
  drawFlaskAndGauges();
  drawConveyorAndVials();

  requestAnimationFrame(loop);
}

resetGame();
requestAnimationFrame(loop);
