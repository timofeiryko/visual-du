/* eslint-disable no-undef */
// =====================================================
// Plot utilities — общие функции для всех визуализаций
// =====================================================

// --- transform world <-> screen ---
function makeTransform({ xMin, xMax, yMin, yMax, W, H, pad = 36 }) {
  const sx = (W - 2 * pad) / (xMax - xMin);
  const sy = (H - 2 * pad) / (yMax - yMin);
  return {
    W, H, pad, xMin, xMax, yMin, yMax,
    X: (x) => pad + (x - xMin) * sx,
    Y: (y) => H - pad - (y - yMin) * sy,
    dxToPx: (dx) => dx * sx,
    dyToPx: (dy) => dy * sy,
    pxToDx: (px) => px / sx,
    pxToDy: (py) => py / sy,
  };
}

// --- DPR canvas ---
function setupCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const W = Math.max(1, Math.floor(rect.width));
  const H = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, W, H };
}

// --- grid + axes ---
function drawAxes(ctx, T, opts = {}) {
  const {
    showGrid = true,
    showTicks = true,
    xLabel = 'x',
    yLabel = 'y',
    tickStep = 1,
    gridColor = 'rgba(28,24,16,0.06)',
    axisColor = 'rgba(28,24,16,0.4)',
    labelColor = 'rgba(28,24,16,0.55)',
    bgColor = '#fbf6e9',
    xTickFormatter = null,
    yTickFormatter = null,
  } = opts;

  ctx.save();
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, T.W, T.H);

  if (showGrid) {
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    for (let x = Math.ceil(T.xMin / tickStep) * tickStep; x <= T.xMax + 1e-9; x += tickStep) {
      ctx.beginPath();
      ctx.moveTo(T.X(x), T.Y(T.yMin));
      ctx.lineTo(T.X(x), T.Y(T.yMax));
      ctx.stroke();
    }
    for (let y = Math.ceil(T.yMin / tickStep) * tickStep; y <= T.yMax + 1e-9; y += tickStep) {
      ctx.beginPath();
      ctx.moveTo(T.X(T.xMin), T.Y(y));
      ctx.lineTo(T.X(T.xMax), T.Y(y));
      ctx.stroke();
    }
  }

  // axes through 0
  ctx.strokeStyle = axisColor;
  ctx.lineWidth = 1;
  if (T.yMin < 0 && T.yMax > 0) {
    ctx.beginPath();
    ctx.moveTo(T.X(T.xMin), T.Y(0));
    ctx.lineTo(T.X(T.xMax), T.Y(0));
    ctx.stroke();
  }
  if (T.xMin < 0 && T.xMax > 0) {
    ctx.beginPath();
    ctx.moveTo(T.X(0), T.Y(T.yMin));
    ctx.lineTo(T.X(0), T.Y(T.yMax));
    ctx.stroke();
  }

  // ticks
  if (showTicks) {
    ctx.fillStyle = labelColor;
    ctx.font = '11px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const y0 = T.yMin < 0 && T.yMax > 0 ? 0 : T.yMin;
    for (let x = Math.ceil(T.xMin / tickStep) * tickStep; x <= T.xMax + 1e-9; x += tickStep) {
      if (Math.abs(x) < 1e-9 && T.xMin < 0 && T.xMax > 0) continue;
      const label = xTickFormatter ? xTickFormatter(x) : Number(x.toFixed(2)).toString();
      ctx.fillText(label, T.X(x), T.Y(y0) + 4);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const x0 = T.xMin < 0 && T.xMax > 0 ? 0 : T.xMin;
    for (let y = Math.ceil(T.yMin / tickStep) * tickStep; y <= T.yMax + 1e-9; y += tickStep) {
      if (Math.abs(y) < 1e-9 && T.yMin < 0 && T.yMax > 0) continue;
      const label = yTickFormatter ? yTickFormatter(y) : Number(y.toFixed(2)).toString();
      ctx.fillText(label, T.X(x0) - 5, T.Y(y));
    }
    // axis labels
    ctx.fillStyle = 'rgba(28,24,16,0.7)';
    ctx.font = 'italic 13px Source Serif Pro, serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(xLabel, T.W - T.pad / 2, T.H - 4);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(yLabel, 6, 6);
  }

  ctx.restore();
}

// --- ODE integration: RK4 step (scalar or vector) ---
function rk4Step(f, t, y, h) {
  // f(t, y) -> dy, y can be number or array
  if (typeof y === 'number') {
    const k1 = f(t, y);
    const k2 = f(t + h / 2, y + (h / 2) * k1);
    const k3 = f(t + h / 2, y + (h / 2) * k2);
    const k4 = f(t + h, y + h * k3);
    return y + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
  } else {
    const k1 = f(t, y);
    const y2 = y.map((yi, i) => yi + (h / 2) * k1[i]);
    const k2 = f(t + h / 2, y2);
    const y3 = y.map((yi, i) => yi + (h / 2) * k2[i]);
    const k3 = f(t + h / 2, y3);
    const y4 = y.map((yi, i) => yi + h * k3[i]);
    const k4 = f(t + h, y4);
    return y.map((yi, i) => yi + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
  }
}

// integrate scalar y' = f(x,y) from x0 to xEnd
function integrateScalar(f, x0, y0, xEnd, h, opts = {}) {
  const { yBound = 1e6, stopOnNaN = true } = opts;
  const pts = [[x0, y0]];
  let x = x0, y = y0;
  const dir = Math.sign(xEnd - x0) || 1;
  const hh = Math.abs(h) * dir;
  while ((dir > 0 ? x < xEnd - 1e-12 : x > xEnd + 1e-12)) {
    const step = dir > 0 ? Math.min(hh, xEnd - x) : Math.max(hh, xEnd - x);
    y = rk4Step(f, x, y, step);
    x += step;
    if (stopOnNaN && (!isFinite(y) || Math.abs(y) > yBound)) {
      pts.push([x, y]);
      break;
    }
    pts.push([x, y]);
  }
  return pts;
}

// integrate vector ODE dy/dt = F(y), returns array of [t, y[]]
function integrateVector(F, t0, y0, tEnd, h, opts = {}) {
  const { yBound = 1e6, maxSteps = 20000 } = opts;
  const pts = [{ t: t0, y: y0.slice() }];
  let t = t0, y = y0.slice();
  const dir = Math.sign(tEnd - t0) || 1;
  const hh = Math.abs(h) * dir;
  let i = 0;
  while ((dir > 0 ? t < tEnd - 1e-12 : t > tEnd + 1e-12) && i < maxSteps) {
    const f = (tt, yy) => F(yy);
    const step = dir > 0 ? Math.min(hh, tEnd - t) : Math.max(hh, tEnd - t);
    y = rk4Step(f, t, y, step);
    t += step;
    let bad = false;
    for (const v of y) if (!isFinite(v) || Math.abs(v) > yBound) bad = true;
    if (bad) { pts.push({ t, y: y.slice() }); break; }
    pts.push({ t, y: y.slice() });
    i++;
  }
  return pts;
}

// --- direction field (short dashes/arrows) ---
function drawDirectionField(ctx, T, slopeFn, opts = {}) {
  const {
    nx = 22,
    ny = 16,
    color = 'rgba(60,55,40,0.45)',
    lineWidth = 1,
    length = 16, // px
    arrow = false,
  } = opts;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= ny; j++) {
      const x = T.xMin + (i / nx) * (T.xMax - T.xMin);
      const y = T.yMin + (j / ny) * (T.yMax - T.yMin);
      const m = slopeFn(x, y);
      if (!isFinite(m)) continue;
      const ang = Math.atan2(m, 1);
      const cx = T.X(x), cy = T.Y(y);
      const dx = (length / 2) * Math.cos(ang);
      const dy = -(length / 2) * Math.sin(ang); // canvas y is flipped
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy - dy);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();
      if (arrow) {
        const ah = 4;
        const ang2 = Math.atan2(dy, dx);
        ctx.beginPath();
        ctx.moveTo(cx + dx, cy + dy);
        ctx.lineTo(cx + dx - ah * Math.cos(ang2 - 0.4), cy + dy - ah * Math.sin(ang2 - 0.4));
        ctx.lineTo(cx + dx - ah * Math.cos(ang2 + 0.4), cy + dy - ah * Math.sin(ang2 + 0.4));
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// --- vector field for autonomous system: F(x,y) = [u, v] ---
function drawVectorField(ctx, T, F, opts = {}) {
  const {
    nx = 22, ny = 22,
    color = 'rgba(60,55,40,0.45)',
    length = 14,
    minMag = 1e-3,
  } = opts;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1;
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= ny; j++) {
      const x = T.xMin + (i / nx) * (T.xMax - T.xMin);
      const y = T.yMin + (j / ny) * (T.yMax - T.yMin);
      const [u, v] = F([x, y]);
      const mag = Math.hypot(u, v);
      if (!isFinite(mag) || mag < minMag) continue;
      const ang = Math.atan2(v, u);
      const cx = T.X(x), cy = T.Y(y);
      const dx = (length / 2) * Math.cos(ang);
      const dy = -(length / 2) * Math.sin(ang);
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy - dy);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();
      // arrow head
      const ah = 4;
      const a = Math.atan2(dy, dx);
      ctx.beginPath();
      ctx.moveTo(cx + dx, cy + dy);
      ctx.lineTo(cx + dx - ah * Math.cos(a - 0.45), cy + dy - ah * Math.sin(a - 0.45));
      ctx.lineTo(cx + dx - ah * Math.cos(a + 0.45), cy + dy - ah * Math.sin(a + 0.45));
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// --- streamlines (subtle gray background lines) ---
function drawStreamlines(ctx, T, F, opts = {}) {
  const {
    seeds = 40,
    color = 'rgba(80,70,50,0.28)',
    lineWidth = 1.0,
    steps = 80,
    h = 0.04,
    arrowEvery = 25,
    arrowSize = 3.5,
  } = opts;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;

  const xRange = T.xMax - T.xMin;
  const yRange = T.yMax - T.yMin;
  const seedPoints = [];
  const N = Math.ceil(Math.sqrt(seeds));
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      seedPoints.push([
        T.xMin + ((i + 0.5) / N) * xRange,
        T.yMin + ((j + 0.5) / N) * yRange,
      ]);
    }
  }
  // small jitter
  seedPoints.forEach(p => { p[0] += (Math.random() - 0.5) * xRange / N * 0.4; p[1] += (Math.random() - 0.5) * yRange / N * 0.4; });

  const inBox = ([x, y]) => x > T.xMin - 0.1 && x < T.xMax + 0.1 && y > T.yMin - 0.1 && y < T.yMax + 0.1;

  for (const seed of seedPoints) {
    // forward
    let p = seed.slice();
    const fwd = [p.slice()];
    for (let k = 0; k < steps && inBox(p); k++) {
      p = rk4Step((t, y) => F(y), 0, p, h);
      if (!isFinite(p[0]) || !isFinite(p[1])) break;
      fwd.push(p.slice());
    }
    // backward
    p = seed.slice();
    const bwd = [p.slice()];
    for (let k = 0; k < steps && inBox(p); k++) {
      p = rk4Step((t, y) => F(y), 0, p, -h);
      if (!isFinite(p[0]) || !isFinite(p[1])) break;
      bwd.push(p.slice());
    }
    const full = bwd.slice().reverse().concat(fwd.slice(1));
    if (full.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(T.X(full[0][0]), T.Y(full[0][1]));
    for (let k = 1; k < full.length; k++) {
      ctx.lineTo(T.X(full[k][0]), T.Y(full[k][1]));
    }
    ctx.stroke();
    // small arrowhead at mid
    const mid = Math.floor(full.length / 2);
    if (mid + 1 < full.length) {
      const a = full[mid], b = full[mid + 1];
      const ax = T.X(a[0]), ay = T.Y(a[1]);
      const bx = T.X(b[0]), by = T.Y(b[1]);
      const ang = Math.atan2(by - ay, bx - ax);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - arrowSize * Math.cos(ang - 0.5), by - arrowSize * Math.sin(ang - 0.5));
      ctx.lineTo(bx - arrowSize * Math.cos(ang + 0.5), by - arrowSize * Math.sin(ang + 0.5));
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// --- draw smooth path ---
function drawPath(ctx, T, points, opts = {}) {
  const {
    color = '#2a5e9e',
    lineWidth = 2.2,
    dashed = false,
    glow = false,
    clip = true,
  } = opts;
  ctx.save();
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 4;
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dashed) ctx.setLineDash([6, 5]);
  ctx.beginPath();
  let started = false;
  for (const [x, y] of points) {
    if (!isFinite(x) || !isFinite(y)) { started = false; continue; }
    if (clip && (y < T.yMin - 2 || y > T.yMax + 2 || x < T.xMin - 2 || x > T.xMax + 2)) {
      // still draw to keep continuity but lineTo to clipped pos
      if (!started) { ctx.moveTo(T.X(x), T.Y(y)); started = true; }
      else ctx.lineTo(T.X(x), T.Y(y));
      continue;
    }
    if (!started) { ctx.moveTo(T.X(x), T.Y(y)); started = true; }
    else ctx.lineTo(T.X(x), T.Y(y));
  }
  ctx.stroke();
  ctx.restore();
}

// arrow head on trajectory
function drawArrowHeadAt(ctx, T, points, frac, opts = {}) {
  const { color = '#5fa8d9', size = 8 } = opts;
  if (points.length < 2) return;
  const idx = Math.max(1, Math.min(points.length - 1, Math.floor(points.length * frac)));
  const [px, py] = points[idx - 1];
  const [cx, cy] = points[idx];
  if (![px, py, cx, cy].every(isFinite)) return;
  const ax = T.X(cx), ay = T.Y(cy);
  const ang = Math.atan2(T.Y(cy) - T.Y(py), T.X(cx) - T.X(px));
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax - size * Math.cos(ang - 0.45), ay - size * Math.sin(ang - 0.45));
  ctx.lineTo(ax - size * Math.cos(ang + 0.45), ay - size * Math.sin(ang + 0.45));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// dot/marker
function drawDot(ctx, T, x, y, opts = {}) {
  const { color = '#fbf6e9', stroke = '#1c1810', r = 5, lineWidth = 2 } = opts;
  ctx.save();
  ctx.beginPath();
  ctx.arc(T.X(x), T.Y(y), r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

// Trajectory palette — deep, distinguishable on cream paper
const TRAJ_COLORS = [
  '#2a5e9e', // blue
  '#a8392c', // brick red
  '#6b4290', // purple
  '#1f8a76', // teal
  '#b8581f', // burnt orange
  '#a8407d', // magenta
  '#3d8a4c', // green
  '#c19614', // gold
];

// expose globals (Babel scope sharing)
Object.assign(window, {
  makeTransform, setupCanvas, drawAxes,
  rk4Step, integrateScalar, integrateVector,
  drawDirectionField, drawVectorField, drawStreamlines,
  drawPath, drawArrowHeadAt, drawDot,
  TRAJ_COLORS,
});
