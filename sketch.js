// Requires p5.js + p5.sound
let dataSynths = [];
let playing = false;

// Key-repeat handling
const SPEED_STEP = 10;
const SPEED_MIN = 10;
const REPEAT_INTERVAL_MS = 120;
let lastRepeatMs = 0;

// Visual layout
const W = 1080, H = 1920;
const pad = 48;
const lineH = 140;
const barH = 14;
const nameX = pad;
const barLeftOffset = 20;
const barYOffset = 34;

// Soft RGB colors for progress bars
const BAR_COLORS = [
  [155, 143, 207],
  [207, 143, 197],
  [143, 199, 232],
  [213, 143, 114],
  [144, 183, 159]
];

// ---- Persistence ----
const STORE_KEY = 'TreeSynthSettings_v1';
function saveSettings() {
  const speeds = dataSynths.map(ds => Math.round(ds.speed));
  const mutes  = dataSynths.map(ds => !!ds.muted);
  const payload = { speeds, mutes };
  try { localStorage.setItem(STORE_KEY, JSON.stringify(payload)); } catch(e) {}
}
function loadSettings() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch(e) { return null; }
}

// ---- Image output state ----
let imageOutputEnable = true;       // if false, spacebar does nothing
let imageCaptureActive = false;     // currently capturing frames
let imageCaptureDone   = false;     // completed once (one-time only)
let captureFPS = 60;                // resolved at capture start
let captureTotalFrames = 0;
let captureFrameCount  = 0;

// Duration for capture (seconds)
const CAPTURE_SECONDS = 60;

function preload() {
  dataSynths = [
    new DataSynth('alder.csv').SetFreqRange(10, 300).SetVelocity(0.3).SetDuration(0.6),
    new DataSynth('aspen.csv').SetFreqRange(300, 100).SetVelocity(0.3).SetDuration(0.3),
    new DataSynth('maple.csv').SetFreqRange(300, 200).SetVelocity(0.5).SetDuration(0.4),
    new DataSynth('cedar.csv').SetFreqRange(150, 300).SetVelocity(0.4).SetDuration(0.4),
    new DataSynth('tulip.csv').SetFreqRange(100, 350).SetVelocity(0.3).SetDuration(0.3),
  ];
  for (let ds of dataSynths) ds.Load();
}

function setup() {
  createCanvas(W, H);
  textFont('monospace');
  textAlign(LEFT, CENTER);
  for (let ds of dataSynths) ds.initSynth();

  // Restore saved settings
  const s = loadSettings();
  if (s && Array.isArray(s.speeds) && Array.isArray(s.mutes)) {
    for (let i = 0; i < dataSynths.length; i++) {
      if (typeof s.speeds[i] === 'number') dataSynths[i].speed = Math.max(SPEED_MIN, s.speeds[i]);
      if (typeof s.mutes[i]  === 'boolean') dataSynths[i].muted = s.mutes[i];
    }
  }
}

function draw() {
  background(0);

  if (playing) {
    const now = millis();
    for (let ds of dataSynths) ds.Update(now);
  }

  // Title
  fill(255);
  textSize(56);
  textAlign(LEFT, CENTER);
  text('BioSymphonic TreeSynth', pad, pad + 8);

  // Tree rows
  textSize(36);
  const startY = pad + 8 + 90;
  for (let i = 0; i < dataSynths.length; i++) {
    const ds = dataSynths[i];
    const y = startY + i * lineH;

    fill(200);
    text(ds.displayName(), nameX, y);

    const progress = ds.progressRatio();
    const barX = Math.max(0, nameX - barLeftOffset);
    const barW = width - barX - pad;
    drawProgressBar(barX, y + barYOffset - barH / 2, barW, barH, progress, BAR_COLORS[i % BAR_COLORS.length]);

    // Speed label (+ mute mark)
    textAlign(RIGHT, CENTER);
    fill(230);
    textSize(28);
    const speedStr = `Speed = ${Math.round(ds.speed)}`;
    const rightX = barX + barW;
    if (ds.muted) text('M', rightX - textWidth(speedStr) - 28, y);
    text(speedStr, rightX, y);
    textAlign(LEFT, CENTER);
  }

  handleHeldSpeedKeys();

  // Messages
  textAlign(CENTER, CENTER);
  textSize(48);
  fill(220);
  if (!playing) {
    text('Press mouse to play', width / 2, height / 2 + 80);
  } else {
    if (imageOutputEnable && !imageCaptureActive && !imageCaptureDone) {
      text('Press SPACE to output images', width / 2, height / 2 + 80);
    }
    if (imageCaptureDone) {
      text('Output done', width / 2, height / 2 + 80);
    }
  }

  // If capturing, save one PNG per frame
  if (imageCaptureActive) {
    captureOneFramePNG();
  }
}

function drawProgressBar(x, y, w, h, t, rgb) {
  noFill();
  stroke(255);
  rect(x, y, w, h, 4);
  noStroke();
  fill(rgb[0], rgb[1], rgb[2]);
  rect(x, y, constrain(t, 0, 1) * w, h, 4);
}

// Click toggles Play/Pause
function mousePressed() {
  if (!playing) {
    userStartAudio();
    const now = millis();
    for (let ds of dataSynths) ds.primeClock(now);
    lastRepeatMs = now;
    playing = true;
  } else {
    playing = false;
  }
}

// Speed, mute, and spacebar capture
function keyPressed() {
  // Speed controls mapping
  const mapSpeed = [
    ['1','2'], ['3','4'], ['5','6'], ['7','8'], ['9','0']
  ];
  mapSpeed.forEach(([down, up], i) => {
    if (key === down) { adjustSynthSpeed(i, -SPEED_STEP); saveSettings(); }
    if (key === up)   { adjustSynthSpeed(i,  SPEED_STEP); saveSettings(); }
  });

  // Mute toggles: a,s,d,f,g
  const mKeys = ['a','s','d','f','g'];
  mKeys.forEach((k, i) => {
    if (key === k || key === k.toUpperCase()) { toggleMute(i); saveSettings(); }
  });

  // Spacebar: trigger per-frame PNG capture (only if allowed & playing)
  if ((key === ' ' || keyCode === 32) && playing && imageOutputEnable && !imageCaptureActive && !imageCaptureDone) {
    startImageCapturePNG();
  }
}

function handleHeldSpeedKeys() {
  const now = millis();
  if (now - lastRepeatMs < REPEAT_INTERVAL_MS) return;
  let adjusted = false;
  const keys = [
    [49,50],[51,52],[53,54],[55,56],[57,48]
  ];
  keys.forEach(([down, up], i) => {
    if (keyIsDown(down)) { adjustSynthSpeed(i, -SPEED_STEP); adjusted = true; }
    if (keyIsDown(up))   { adjustSynthSpeed(i,  SPEED_STEP); adjusted = true; }
  });
  if (adjusted) { lastRepeatMs = now; saveSettings(); }
}

function adjustSynthSpeed(i, d) {
  const ds = dataSynths[i];
  if (ds) ds.speed = Math.max(SPEED_MIN, ds.speed + d);
}

function toggleMute(i) {
  const ds = dataSynths[i];
  if (ds) ds.muted = !ds.muted;
}

// ---- Image capture: individual PNGs named TreeSynth_0001.png, ... ----
function startImageCapturePNG() {
  imageCaptureActive = true;
  imageCaptureDone = false;

  // Resolve capture FPS from current frameRate; fallback to 60
  let fr = Math.round(frameRate());
  if (!isFinite(fr) || fr <= 0) fr = 60;
  captureFPS = fr;

  captureTotalFrames = Math.max(1, Math.round(captureFPS * CAPTURE_SECONDS));
  captureFrameCount = 0;

  // Prevent multiple runs
  imageOutputEnable = false;
}

function captureOneFramePNG() {
  // Build filename with 4-digit padding
  const idx = captureFrameCount + 1;
  const name = `TreeSynth_${String(idx).padStart(4, '0')}`;
  // Save this frame as PNG
  saveCanvas(name, 'png');

  captureFrameCount++;

  if (captureFrameCount >= captureTotalFrames) {
    imageCaptureActive = false;
    imageCaptureDone   = true;
  }
}

// ===================== DataSynth =====================
class DataSynth {
  constructor(csvPath) {
    this.srcPath = csvPath;
    this.table = null;
    this.synth = null;
    this.minVal = null;
    this.maxVal = null;
    this.dataColIdx = -1;
    this.fOutLo = 200;
    this.fOutHi = 800;
    this.velocity = 0.3;
    this.duration = 0.4;
    this.rowIdx = 0;
    this.speed = 200.0;
    this._lastStepMs = 0;
    this._carryMs = 0;
    this.muted = false;
  }

  Load() {
    this.table = loadTable(this.srcPath, 'csv', 'header');
    return this;
  }

  initSynth() {
    if (!this.synth) this.synth = new p5.MonoSynth();
    if (this.table && this.table.getRowCount() > 0) {
      this.dataColIdx = this.table.columns.indexOf('data');
      if (this.dataColIdx === -1) {
        console.warn(`DataSynth: "data" column not found in ${this.srcPath}`);
        return;
      }
      let minV = Infinity, maxV = -Infinity;
      for (let r = 0; r < this.table.getRowCount(); r++) {
        const v = Number(this.table.get(r, this.dataColIdx));
        if (!isNaN(v)) {
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
      }
      this.minVal = isFinite(minV) ? minV : 0;
      this.maxVal = isFinite(maxV) ? maxV : 1;
      this.rowIdx = 0;
    }
  }

  primeClock(nowMs) { this._lastStepMs = nowMs; this._carryMs = 0; }

  Update(nowMs) {
    if (!this.table || this.dataColIdx === -1) return;
    const rps = Math.max(this.speed, SPEED_MIN);
    const interval = 1000 / rps;
    let elapsed = (this._lastStepMs === 0 ? 0 : nowMs - this._lastStepMs) + this._carryMs;
    while (elapsed >= interval) {
      this.StepAndPlay();
      elapsed -= interval;
      this._lastStepMs = nowMs;
    }
    this._carryMs = elapsed;
  }

  SetFreqRange(fLo, fHi) { this.fOutLo = fLo; this.fOutHi = fHi; return this; }
  SetVelocity(v) { this.velocity = v; return this; }
  SetDuration(d) { this.duration = d; return this; }

  rowCount() { return this.table ? this.table.getRowCount() : 0; }

  displayName() {
    const base = this.srcPath.split('/').pop();
    const stem = base.replace(/\.[^/.]+$/, '');
    return stem.charAt(0).toUpperCase() + stem.slice(1);
  }

  progressRatio() {
    const n = this.rowCount();
    if (n <= 0) return 0;
    return (this.rowIdx % n) / n;
  }

  StepAndPlay() {
    const n = this.rowCount();
    if (!this.table || n === 0 || this.dataColIdx === -1) return;
    if (this.rowIdx >= n) this.rowIdx = 0;
    const v = Number(this.table.get(this.rowIdx, this.dataColIdx));
    if (!isNaN(v)) {
      const inMin = this.minVal ?? 0;
      const inMax = (this.maxVal !== this.minVal) ? this.maxVal : (inMin + 1e-6);
      const freq = map(v, inMin, inMax, this.fOutLo, this.fOutHi);
      if (!this.muted) this.synth.play(freq, this.velocity, 0, this.duration);
    }
    this.rowIdx = (this.rowIdx + 1) % n;
  }
}
