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
const lineH = 140;        // spacing between trees
const barH = 14;
const nameX = pad;
const barLeftOffset = 20; // bar starts ~20px left of label
const barYOffset = 34;    // bar underneath label

// Soft RGB colors for progress bars
const BAR_COLORS = [
  [155, 143, 207], // soft purple
  [207, 143, 197], // soft magenta
  [143, 199, 232], // light blue
  [213, 143, 114], // orange-red 
  [144, 183, 159]  // sage
];

function preload() {
  // Create synths with default per-synth speed = 200 r/s
  dataSynths = [
    new DataSynth('alder.csv').SetFreqRange(10, 500).SetVelocity(0.3).SetDuration(0.4),
    new DataSynth('aspen.csv').SetFreqRange(400, 300).SetVelocity(0.3).SetDuration(0.4),
    new DataSynth('maple.csv').SetFreqRange(200, 1600).SetVelocity(0.3).SetDuration(0.4),
    new DataSynth('cedar.csv').SetFreqRange(600, 500).SetVelocity(0.3).SetDuration(0.4),
    new DataSynth('tulip.csv').SetFreqRange(800, 1000).SetVelocity(0.3).SetDuration(0.4),
  ];
  for (let ds of dataSynths) ds.Load();
}

function setup() {
  createCanvas(W, H);
  textFont('monospace');
  textAlign(LEFT, CENTER);
  for (let ds of dataSynths) ds.initSynth();
}

function draw() {
  background(0);

  // Per-synth time stepping
  if (playing) {
    const now = millis();
    for (let ds of dataSynths) ds.Update(now); // advances at its own speed
  }

  // Title
  fill(255);
  textSize(56);
  textAlign(LEFT, CENTER);
  text('BioSymphonic TreeSynth', pad, pad + 8);

  // Dataset rows with progress bars
  textSize(36);
  const startY = pad + 8 + 90;
  for (let i = 0; i < dataSynths.length; i++) {
    const ds = dataSynths[i];
    const y = startY + i * lineH;

    // label
    fill(200);
    text(ds.displayName(), nameX, y);

    // progress bar under label
    const progress = ds.progressRatio(); // 0..1
    const barX = Math.max(0, nameX - barLeftOffset);
    const barW = width - barX - pad;
    drawProgressBar(barX, y + barYOffset - barH / 2, barW, barH, progress, BAR_COLORS[i % BAR_COLORS.length]);

    // speed text: integer, aligned with label line (higher)
    textAlign(RIGHT, CENTER);
    fill(230);
    textSize(28);
    text(`Speed = ${Math.round(ds.speed)}`, barX + barW, y);
    textAlign(LEFT, CENTER);
  }

  // Held-key speed adjust
  handleHeldSpeedKeys();

  // Start prompt (no stop message)
  if (!playing) {
    textAlign(CENTER, CENTER);
    textSize(48);
    fill(220);
    text('Press mouse to play', width / 2, height / 2 + 80);
  }
}

function drawProgressBar(x, y, w, h, t, rgb) {
  noFill();
  stroke(255);
  rect(x, y, w, h, 4);
  noStroke();
  fill(rgb[0], rgb[1], rgb[2]);
  const fw = constrain(t, 0, 1) * w;
  rect(x, y, fw, h, 4);
}

// Click once to start (no toggle stop)
function mousePressed() {
  if (!playing) {
    userStartAudio();                    // ensure audio context is running
    const now = millis();
    for (let ds of dataSynths) ds.primeClock(now);
    lastRepeatMs = now;
    playing = true;
  }
}

// Single-tap adjustments
function keyPressed() {
  // Alder (index 0): 1/2
  if (key === '1') adjustSynthSpeed(0, -SPEED_STEP);
  if (key === '2') adjustSynthSpeed(0,  +SPEED_STEP);

  // Aspen (index 1): 3/4
  if (key === '3') adjustSynthSpeed(1, -SPEED_STEP);
  if (key === '4') adjustSynthSpeed(1,  +SPEED_STEP);

  // Maple (index 2): 5/6
  if (key === '5') adjustSynthSpeed(2, -SPEED_STEP);
  if (key === '6') adjustSynthSpeed(2,  +SPEED_STEP);

  // Cedar (index 3): 7/8
  if (key === '7') adjustSynthSpeed(3, -SPEED_STEP);
  if (key === '8') adjustSynthSpeed(3,  +SPEED_STEP);

  // Tulip (index 4): 9/0
  if (key === '9') adjustSynthSpeed(4, -SPEED_STEP);
  if (key === '0') adjustSynthSpeed(4,  +SPEED_STEP);
}

// Held repeat adjustments (every REPEAT_INTERVAL_MS)
function handleHeldSpeedKeys() {
  const now = millis();
  if (now - lastRepeatMs < REPEAT_INTERVAL_MS) return;

  let adjusted = false;

  if (keyIsDown(49)) { adjustSynthSpeed(0, -SPEED_STEP); adjusted = true; } // '1'
  if (keyIsDown(50)) { adjustSynthSpeed(0,  +SPEED_STEP); adjusted = true; } // '2'

  if (keyIsDown(51)) { adjustSynthSpeed(1, -SPEED_STEP); adjusted = true; } // '3'
  if (keyIsDown(52)) { adjustSynthSpeed(1,  +SPEED_STEP); adjusted = true; } // '4'

  if (keyIsDown(53)) { adjustSynthSpeed(2, -SPEED_STEP); adjusted = true; } // '5'
  if (keyIsDown(54)) { adjustSynthSpeed(2,  +SPEED_STEP); adjusted = true; } // '6'

  if (keyIsDown(55)) { adjustSynthSpeed(3, -SPEED_STEP); adjusted = true; } // '7'
  if (keyIsDown(56)) { adjustSynthSpeed(3,  +SPEED_STEP); adjusted = true; } // '8'

  if (keyIsDown(57)) { adjustSynthSpeed(4, -SPEED_STEP); adjusted = true; } // '9'
  if (keyIsDown(48)) { adjustSynthSpeed(4,  +SPEED_STEP); adjusted = true; } // '0'

  if (adjusted) lastRepeatMs = now;
}

function adjustSynthSpeed(index, delta) {
  const ds = dataSynths[index];
  if (!ds) return;
  ds.speed = Math.max(SPEED_MIN, ds.speed + delta);
}

// ===================== DataSynth =====================
class DataSynth {
  constructor(csvPath) {
    this.srcPath = csvPath;
    this.table = null;         // p5.Table
    this.synth = null;         // p5.MonoSynth

    this.minVal = null;
    this.maxVal = null;
    this.dataColIdx = -1;

    this.fOutLo = 200;
    this.fOutHi = 800;
    this.velocity = 0.3;
    this.duration = 0.4;

    this.rowIdx = 0;

    // Per-synth timing
    this.speed = 200.0;        // rows/sec default for all
    this._lastStepMs = 0;
    this._carryMs = 0;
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

  primeClock(nowMs) {
    this._lastStepMs = nowMs;
    this._carryMs = 0;
  }

  Update(nowMs) {
    if (!this.table || this.dataColIdx === -1) return;

    const rps = Math.max(this.speed, SPEED_MIN);
    const interval = 1000 / rps; // ms per row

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
      const inMin = (this.minVal != null) ? this.minVal : 0;
      const inMax = (this.maxVal != null && this.maxVal !== this.minVal)
        ? this.maxVal
        : (inMin + 1e-6);
      const freq = map(v, inMin, inMax, this.fOutLo, this.fOutHi);
      this.synth.play(freq, this.velocity, 0, this.duration);
    }

    this.rowIdx = (this.rowIdx + 1) % n; // loop
  }
}
